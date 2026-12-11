/**
 * ============================================================
 * 一次交检问题明细解析器（完全数据驱动）
 * ============================================================
 * 数据来源：public/data/一次交检.json → sheets[0]「问题明细台账」
 *
 * 关键：Excel 源表存在【合并单元格】——
 *   「序号 / 统计周次 / 车间 / 线体 / 责任人 / 节点 / 问题描述 / 图片」等为
 *   问题级字段（同一问题跨多行时纵向合并，JSON 中每行都带填充值），
 *   而「原因分析 / 流出原因 / 临时措施 / 长期措施 / 措施标签 / 备注」为
 *   措施级字段（每条明细行各不相同）。
 *   因此 288 个数据行 ≠ 288 个问题：按“问题级字段”分组还原为 285 个问题，
 *   每个问题下挂 N 条措施，避免统计重复、明细表格错乱。
 *
 * 分组锚点优先级：
 *   1. sheet.merges 中纵向合并（rowspanEff>1）的列 → 这些列视为问题级；
 *      取序号列的合并区间作为分组边界（最稳）；
 *   2. 无 merges 时退化为按「序号」值分组；
 *   3. 再退化为逐行（每行一个问题）。
 *
 * 双维度：
 *   - 周度：统计周次归一为 W44 / W48
 *   - 月度：用 ISO 周历从周次推导（该周周四所在月），节点日期仅作展示
 */

import { normalizeWorkshop } from './workshop.js'
import { attachRich } from './richText.js'
import { normalizeWeek } from './weekKey.js'

const pad2 = n => String(n).padStart(2, '0')
const text = v => (v == null ? '' : String(v).trim())
const norm = v => text(v).replace(/\s+/g, '')
const toNum = v => {
  if (v == null || v === '' || v === '#VALUE!') return 0
  const n = Number(String(v).replace(/[^\d.\-]/g, ''))
  return Number.isFinite(n) ? n : 0
}
/** Excel 错误值 / 占位符不算有效文本 */
const validText = v => {
  const s = text(v)
  if (!s) return ''
  if (/^#(VALUE|N\/A|REF|DIV\/0|NAME|NUM|NULL)!?$/i.test(s)) return ''
  if (/^(null|undefined|nan|—|-)$/i.test(s)) return ''
  return s
}
const localDate = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const BASE = ((typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/').replace(/\/$/, '')

/* 列语义别名（仅用于识别列，不是取值白名单）。
 * 顺序有讲究：先匹配更具体的字段（如「流出原因」）再匹配泛指字段（如「原因」）。 */
const COLUMNS = {
  seq: ['序号', '问题编号', '编号', 'no'],
  week: ['统计周次', '周次', '周度', '统计周', '周期', '关联周期'],
  workshop: ['使用车间', '车间模块', '所属车间', '车间'],
  line: ['线体', '线别', '产线'],
  owner: ['责任人', '负责人', '主责人', '发起人', '责任部门'],
  dueDate: ['整改节点', '计划节点', '目标日期', '完成日期', '节点'],
  description: ['问题描述', '异常描述', '问题点', '描述'],
  outflow: ['流出原因分析', '流出原因'],
  cause: ['原因分析', '根因', '原因'],
  tempAction: ['临时措施', '临时对策'],
  longAction: ['长期措施', '长期对策', '整改措施', '永久措施'],
  tag: ['措施标签', '问题类别', '标签'],
  remark: ['备注', '说明'],
}

/** 图片列按表头语义动态识别，列数、名称变化均可适配 */
const IMAGE_HINT = /图片|照片|凭证|影像|image|photo|pic/i
const PROOF_HINT = /整改|改善|闭环|凭证/
const isImageHeader = raw => IMAGE_HINT.test(text(raw))
const imageKind = raw => (PROOF_HINT.test(text(raw)) ? 'proofs' : 'images')
const looksLikeSrc = v => /^(https?:)?\/\//i.test(v) || /\.(jpe?g|png|gif|webp|bmp)(\?|$)/i.test(v) || /[\\/]/.test(v)

/* 注意：JSON 的 rows 用「表头文字」作 key（非列字母），因此 colMap 存表头文字；
 * 只有 sheet.merges 里的列定位需要列字母，单独用 _letters 映射。 */
function pickColMap(headers) {
  const map = {}
  const used = new Set()
  for (const [key, aliases] of Object.entries(COLUMNS)) {
    for (const [letter, raw] of Object.entries(headers || {})) {
      if (used.has(letter)) continue
      const h = norm(raw)
      // 短别名（≤2字）要求精确匹配；长别名允许包含匹配，兼容「XX问题描述」等新表头
      const hit = aliases.find(a => {
        const na = norm(a)
        return na.length <= 2 ? h === na : h.includes(na)
      })
      if (hit) { map[key] = raw; used.add(letter); break }
    }
  }
  // 列字母映射：表头文字 → 列字母（给 merges 定位用）
  map._letters = {}
  for (const [letter, raw] of Object.entries(headers || {})) if (raw) map._letters[raw] = letter
  return map
}

/** 按表头语义选表：新增 sheet / 改名 / 顺序变化都不依赖写死名称或索引 */
function pickSheet(sheets) {
  const scored = sheets.map(s => {
    const heads = Object.values(s.headers || {}).map(norm).filter(Boolean)
    const aliases = Object.values(COLUMNS).flat()
    let score = heads.filter(h => aliases.some(a => {
      const na = norm(a)
      return na.length <= 2 ? h === na : h.includes(na)
    })).length
    if (/一次交检|问题明细/.test(s.name || '')) score += 3
    return { sheet: s, score, rows: (s.rows || []).length }
  }).filter(x => x.score > 0)
  if (!scored.length) return sheets[0]
  scored.sort((a, b) => b.score - a.score || b.rows - a.rows)
  return scored[0].sheet
}

/** 图片解析：与来料页面一致，兼容 cells[格].images + sheet.images 映射，也兼容单元格里的路径文本 */
function resolveImages(group, sheet, headers, kind) {
  const out = []
  const seen = new Set()
  const pool = Array.isArray(sheet?.images) ? sheet.images : []
  const byId = new Map(pool.map(i => [i.id, i]))
  for (const [letter, raw] of Object.entries(headers || {})) {
    if (!isImageHeader(raw) || imageKind(raw) !== kind) continue
    for (const r of group) {
      const refs = []
      const cell = sheet?.cells?.[`${letter}${r._row}`]
      if (Array.isArray(cell?.images)) refs.push(...cell.images)
      const direct = validText(r[raw])
      if (direct && looksLikeSrc(direct)) refs.push(direct)
      for (const ref of refs) {
        const img = byId.get(ref)
        const src = text(img?.src || img?.path || (byId.has(ref) ? '' : ref)).replace(/^\/+/, '')
        if (!src || seen.has(src)) continue
        seen.add(src)
        out.push({ src: `${BASE}/${normalizeImgSrc(src)}`, raw: ref, alt: text(img?.descr) || text(raw) })
      }
    }
  }
  return out
}

function excelSerialToDate(n) {
  const ms = Math.round((Number(n) - 25569) * 86400 * 1000)
  return new Date(ms)
}
function parseDate(v) {
  if (v == null || v === '') return null
  if (typeof v === 'number' || /^\d{5}(\.\d+)?$/.test(text(v))) {
    const d = excelSerialToDate(v)
    return Number.isNaN(d.getTime()) ? null : d
  }
  const s = text(v)
  const m = s.match(/(20\d{2})[.\-/年](\d{1,2})(?:[.\-/月](\d{1,2}))?/)
  if (m) {
    const d = new Date(+m[1], +m[2] - 1, m[3] ? +m[3] : 1)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}
function weekInfo(raw, date) {
  // 源数据周度已统一为 YYYY-Wxx；裸周号回退按该行日期年份推导
  const w = normalizeWeek(raw)
  if (w) return { key: w.key, label: w.key, no: w.no, year: w.year }
  const n = +(text(raw).toUpperCase().match(/(\d{1,2})/)?.[1] || 0)
  if (!n || n > 53) return { key: '', label: '', no: 0, year: 0 }
  const year = date?.getFullYear() || new Date().getFullYear()
  const key = `${year}-W${pad2(n)}`
  return { key, label: key, no: n, year }
}
function monthInfo(date) {
  if (!date) return { key: '', label: '', no: 0 }
  const month = date.getMonth() + 1
  return { key: `${date.getFullYear()}-${pad2(month)}`, label: `${month}月`, no: month }
}
/** ISO 周历 → 月份（以该周周四所在月为准） */
function weekMonthInfo(weekNo, year) {
  if (!weekNo) return { key: '', label: '', no: 0 }
  const jan4 = new Date(year, 0, 4)
  const jan4Day = (jan4.getDay() + 6) % 7
  const week1Mon = new Date(year, 0, 4 - jan4Day)
  const thursday = new Date(week1Mon.getTime() + (weekNo - 1) * 7 * 86400000 + 3 * 86400000)
  return monthInfo(thursday)
}

/** 数据基准年份：从节点日期取众数/最大值所在年 */
function detectBaseYear(rows, dueLetter) {
  const years = rows.map(r => parseDate(r[dueLetter])?.getFullYear()).filter(Boolean)
  if (!years.length) return new Date().getFullYear()
  const freq = new Map()
  years.forEach(y => freq.set(y, (freq.get(y) || 0) + 1))
  return [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0]
}

/* ============================================================
 * 主解析：JSON sheets → model
 * ============================================================ */
export function parseFirstInspection(sheets = []) {
  // 选表：按表头语义评分，兼容新增 sheet / 改名 / 顺序变化
  const sheet = pickSheet(sheets)
  if (!sheet) return emptyModel()

  const headers = sheet.headers || {}
  const colMap = pickColMap(headers)
  const rows = sheet.rows || []
  const baseYear = detectBaseYear(rows, colMap.dueDate)

  // 建立“行号 → 归属于哪个问题”的映射：优先用序号列的合并区间
  const groupByRow = buildMergeGroups(sheet, rows, colMap)

  const problems = []
  for (const group of groupByRow) {
    const head = group[0]
    const get = key => validText(head[colMap[key]])
    const due = parseDate(head[colMap.dueDate])
    const wk = weekInfo(head[colMap.week], due)
    const mo = wk.no ? weekMonthInfo(wk.no, wk.year || due?.getFullYear() || baseYear) : (due ? monthInfo(due) : { key: '', label: '', no: 0 })

    const measures = group.map((r, idx) => attachRich(sheet, {
      idx: idx + 1,
      cause: validText(r[colMap.cause]),
      outflow: validText(r[colMap.outflow]),
      tempAction: validText(r[colMap.tempAction]),
      longAction: validText(r[colMap.longAction]),
      tag: validText(r[colMap.tag]),
      remark: validText(r[colMap.remark]),
      row: r._row,
    }, r._row, colMap))
    // 合并行的标签去重（问题级聚合用）
    const tags = [...new Set(measures.map(m => m.tag).filter(Boolean))]

    problems.push(attachRich(sheet, {
      id: `FI-${get('seq') || head._row}`,
      seq: toNum(head[colMap.seq]) || head._row - 1,
      row: head._row,
      weekKey: wk.key, weekLabel: wk.label, weekNo: wk.no,
      monthKey: mo.key, monthLabel: mo.label, monthNo: mo.no,
      workshop: normalizeWorkshop(get('workshop')) || '未填写',
      line: get('line'),
      owner: get('owner'),
      dueDate: due ? localDate(due) : '',
      description: get('description') || '—',
      images: resolveImages(group, sheet, headers, 'images'),
      proofs: resolveImages(group, sheet, headers, 'proofs'),
      measures,
      measureCount: measures.length,
      tags,
      rowSpan: group.length,
    }, head._row, colMap))
  }

  return buildModel(problems)
}

function emptyModel() {
  return { problems: [], weeks: [], months: [], workshops: [], owners: [], tags: [], baseYear: new Date().getFullYear() }
}

/** 用 merges 还原分组：返回二维数组，每组属于同一问题 */
function buildMergeGroups(sheet, rows, colMap) {
  if (!rows.length) return []
  const merges = sheet.merges || []
  const seqLetter = colMap._letters?.[colMap.seq] || 'A'
  // 找序号列上的纵向合并，作为分组边界（rowspanEff>1）
  const seqMerges = merges
    .filter(m => m.from?.cell && m.from.cell.replace(/\d/g, '') === seqLetter && (m.rowspanEff ?? m.rowspan ?? 1) > 1)
    .map(m => ({ start: m.from.row, end: m.to?.row ?? (m.from.row + (m.rowspanEff ?? m.rowspan) - 1) }))
    .sort((a, b) => a.start - b.start)

  const byRow = new Map(rows.map(r => [r._row, r]))
  const groups = []
  const consumed = new Set()

  if (seqMerges.length) {
    for (const mg of seqMerges) {
      const g = []
      for (let rn = mg.start; rn <= mg.end; rn++) {
        if (byRow.has(rn)) { g.push(byRow.get(rn)); consumed.add(rn) }
      }
      if (g.length) groups.push(g)
    }
  }

  // 剩余行：按序号值分组（合并未覆盖的普通行）
  const rest = rows.filter(r => !consumed.has(r._row))
  const seqMap = new Map()
  for (const r of rest) {
    // rows 的 key 是表头文字；seqLetter 只用于定位 merges，不能用来取值
    const k = validText(r[colMap.seq]) || `row-${r._row}`
    if (!seqMap.has(k)) seqMap.set(k, [])
    seqMap.get(k).push(r)
  }
  for (const g of seqMap.values()) groups.push(g)

  // 按首行行号排序，保持 Excel 原始顺序
  groups.sort((a, b) => a[0]._row - b[0]._row)
  return groups
}

function normalizeImgSrc(raw) {
  let s = text(raw).replace(/\\/g, '/')
  s = s.replace(/^\/+/, '')
  if (/^https?:\/\//i.test(s)) return s
  return s
}

function buildModel(problems) {
  const weeksMap = new Map()
  const monthsMap = new Map()
  for (const p of problems) {
    if (p.weekKey) {
      const cur = weeksMap.get(p.weekKey) || { key: p.weekKey, label: p.weekLabel, no: p.weekNo, count: 0, measureRows: 0 }
      cur.count += 1; cur.measureRows += p.measureCount
      weeksMap.set(p.weekKey, cur)
    }
    if (p.monthKey) {
      const cur = monthsMap.get(p.monthKey) || { key: p.monthKey, label: p.monthLabel, no: p.monthNo, count: 0, measureRows: 0 }
      cur.count += 1; cur.measureRows += p.measureCount
      monthsMap.set(p.monthKey, cur)
    }
  }
  const cmp = (a, b) => (a.no || 0) - (b.no || 0)
  return {
    problems,
    weeks: [...weeksMap.values()].sort(cmp),
    months: [...monthsMap.values()].sort(cmp),
    workshops: [...new Set(problems.map(p => p.workshop).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true })),
    owners: [...new Set(problems.map(p => p.owner).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN')),
    tags: [...new Set(problems.flatMap(p => p.tags))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'zh-CN')),
    baseYear: new Date().getFullYear(),
    totalMeasureRows: problems.reduce((s, p) => s + p.measureCount, 0),
  }
}

/* ============================================================
 * 周期筛选与统计
 * ============================================================ */
export function periodProblems(model, dimension = 'week', key = 'all') {
  if (!model?.problems) return []
  if (key === 'all') return model.problems
  const field = dimension === 'month' ? 'monthKey' : 'weekKey'
  return model.problems.filter(p => p[field] === key)
}

export function statsForPeriod(model, dimension = 'week', key = 'all') {
  const list = periodProblems(model, dimension, key)
  const workshops = new Map()
  const lines = new Map()
  const owners = new Map()
  const tags = new Map()
  let measureRows = 0
  let imageCount = 0
  for (const p of list) {
    measureRows += p.measureCount
    imageCount += p.images.length + p.proofs.length
    workshops.set(p.workshop, (workshops.get(p.workshop) || 0) + 1)
    if (p.line) lines.set(p.line, (lines.get(p.line) || 0) + 1)
    if (p.owner) owners.set(p.owner, (owners.get(p.owner) || 0) + 1)
    for (const t of p.tags) tags.set(t, (tags.get(t) || 0) + 1)
  }
  const toDist = (m, limit) => [...m.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN', { numeric: true }))
    .slice(0, limit || undefined)
  const top = m => [...m.entries()].sort((a, b) => b[1] - a[1])[0] || ['—', 0]

  const topWorkshop = top(workshops)
  return {
    count: list.length,
    measureRows,
    avgMeasures: list.length ? +(measureRows / list.length).toFixed(2) : 0,
    workshopCount: workshops.size,
    lineCount: lines.size,
    ownerCount: owners.size,
    imageCount,
    multiMeasureCount: list.filter(p => p.measureCount > 1).length,
    workshopDist: toDist(workshops),
    lineDist: toDist(lines),
    ownerDist: toDist(owners, 10),
    tagDist: toDist(tags),
    topWorkshop: { name: topWorkshop[0], count: topWorkshop[1] },
  }
}

/** 趋势：全周期问题数 / 措施行数 */
export function trendSeries(model, dimension = 'week') {
  const periods = dimension === 'month' ? (model?.months || []) : (model?.weeks || [])
  return periods.map(p => ({
    key: p.key, label: p.label,
    count: p.count, measureRows: p.measureRows,
  }))
}

/** 车间 × 周期 矩阵（用于车间对比 / 热力） */
export function workshopPeriodMatrix(model, dimension = 'week') {
  const periods = dimension === 'month' ? (model?.months || []) : (model?.weeks || [])
  const workshops = model?.workshops || []
  const f = dimension === 'month' ? 'monthKey' : 'weekKey'
  return workshops.map(w => ({
    name: w,
    values: periods.map(p => (model.problems || []).filter(x => x.workshop === w && x[f] === p.key).length),
    total: (model.problems || []).filter(x => x.workshop === w).length,
  }))
}

/** 负责人排行（含措施数） */
export function ownerRanking(model, dimension = 'week', key = 'all') {
  const list = periodProblems(model, dimension, key)
  const m = new Map()
  for (const p of list) {
    if (!p.owner) continue
    const cur = m.get(p.owner) || { name: p.owner, count: 0, measures: 0 }
    cur.count += 1; cur.measures += p.measureCount
    m.set(p.owner, cur)
  }
  return [...m.values()].sort((a, b) => b.count - a.count || b.measures - a.measures)
}

/** 标签 × 车间 分布（用于措施类别分析） */
export function tagWorkshopMatrix(model, dimension = 'week', key = 'all') {
  const list = periodProblems(model, dimension, key)
  const workshops = model?.workshops || []
  const tags = model?.tags || []
  return tags.map(t => ({
    name: t,
    values: workshops.map(w => list.filter(p => p.workshop === w && p.tags.includes(t)).length),
    total: list.filter(p => p.tags.includes(t)).length,
  })).sort((a, b) => b.total - a.total)
}

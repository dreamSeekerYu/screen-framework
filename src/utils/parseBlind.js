import { attachRich, runsByLines } from './richText.js'

/**
 * ============================================================
 * 盲检明细台账解析器（数据驱动）
 * ============================================================
 * 数据来源：public/data/盲检明细台账.json → sheets[0]「盲检明细台账」
 *
 * 定位（台账「使用说明与取数口径」）：
 *   本表只记录逐条盲检问题/无异常记录，供「10-盲检」大屏明细弹窗下钻；
 *   通过率/人数/车间分布等汇总指标一律取周报「十、盲检执行情况」，不在本表重复汇总。
 *
 * 合并单元格处理：
 *   Excel 中同一条盲检记录可能跨多行——序号/统计周次/车间/岗位/班组/责任班长/
 *   未检出不良项/人数等「问题级」字段纵向合并，而原因分析/整改措施/状态/图片
 *   为每条明细各自不同。JSON 中合并值会复制到每一行，按行统计会重复计数。
 *   因此优先按 sheet.merges 中【序号列】的纵向合并区间还原分组，
 *   再退化为按序号值分组，最终降级为逐行；每个盲检记录下挂 N 条明细。
 *
 * 周期：周度取「统计周次」（CW47 等）；月度用 ISO 周历推导（周周四所在月），
 *   基准年份从「发现时间」Excel 序列号的众数年份动态识别。
 *
 * 图片：问题图片/培训考核凭证列为文件名或 URL 占位，实际资源由部署端脚本生成；
 *   兼容行内 `${表头}_images`、单元格 cell.images、sheet.images 三种来源。
 */

const pad2 = n => String(n).padStart(2, '0')
const text = v => (v == null ? '' : String(v).trim())
const norm = v => text(v).replace(/\s+/g, '')
const toNum = v => {
  if (v == null || v === '') return 0
  const n = Number(String(v).replace(/[^\d.\-]/g, ''))
  return Number.isFinite(n) ? n : 0
}
const validText = v => {
  const s = text(v)
  if (!s) return ''
  if (/^#(VALUE|N\/A|REF|DIV\/0|NAME|NUM|NULL)!?$/i.test(s)) return ''
  if (/^(null|undefined|nan|—|-|\/)$/i.test(s)) return ''
  return s
}

/* 列语义别名：仅用于识别列，不限制枚举取值（新增车间/岗位/状态自动纳入） */
const COLUMNS = {
  seq: ['序号', '盲检编号', '编号', 'no'],
  week: ['统计周次', '周次', '统计周', '周度', '周期'],
  workshop: ['车间', '所属车间', '使用车间'],
  post: ['岗位', '工序', '工位'],
  team: ['班组', '所在班组', '责任班组'],
  owner: ['责任班长', '责任人', '负责人', '班长'],
  defect: ['未检出不良项', '不良项', '漏检项', '问题点'],
  date: ['发现时间', '发现日期', '日期'],
  total: ['盲检人数', '参与人数', '总人数'],
  missed: ['不合格人数', '不合格数', '漏检人数'],
  description: ['问题描述', '异常描述', '描述'],
  cause: ['原因分析', '根因分析', '原因'],
  action: ['整改措施', '处理措施', '措施'],
  status: ['整改状态', '闭环状态', '处理状态', '状态'],
  remark: ['备注', '说明'],
}

/** rows 的 key 是表头文字；_letters 供 merges 定位列字母使用 */
function pickColMap(headers) {
  const map = {}
  const used = new Set()
  for (const [key, aliases] of Object.entries(COLUMNS)) {
    for (const [letter, raw] of Object.entries(headers || {})) {
      if (used.has(letter)) continue
      const h = norm(raw)
      const hit = aliases.find(a => {
        const na = norm(a)
        return na.length <= 2 ? h === na : h.includes(na)
      })
      if (hit) { map[key] = raw; used.add(letter); break }
    }
  }
  map._letters = {}
  for (const [letter, raw] of Object.entries(headers || {})) if (raw) map._letters[raw] = letter
  return map
}

/** 按表头语义选明细表：新增 sheet / 改名 / 顺序变化均可适配 */
function pickSheet(sheets) {
  const aliases = Object.values(COLUMNS).flat()
  const scored = sheets.map(s => {
    const heads = Object.values(s.headers || {}).map(norm).filter(Boolean)
    const score = heads.filter(h => aliases.some(a => {
      const na = norm(a)
      return na.length <= 2 ? h === na : h.includes(na)
    })).length + (/盲检明细台账/.test(s.name || '') ? 3 : 0)
    return { sheet: s, score, rows: (s.rows || []).length }
  }).filter(x => x.score > 0)
  if (!scored.length) return sheets[0]
  scored.sort((a, b) => b.score - a.score || b.rows - a.rows)
  return scored[0].sheet
}

/** 按序号列的纵向合并区间还原「盲检记录 → 多行明细」的分组 */
function buildMergeGroups(sheet, rows, colMap) {
  if (!rows.length) return []
  const merges = sheet.merges || []
  const seqLetter = colMap._letters?.[colMap.seq] || 'A'
  const seqMerges = merges
    .filter(m => m.from?.cell && m.from.cell.replace(/\d/g, '') === seqLetter && (m.rowspanEff ?? m.rowspan ?? 1) > 1)
    .map(m => ({ start: m.from.row, end: m.to?.row ?? (m.from.row + (m.rowspanEff ?? m.rowspan) - 1) }))
    .sort((a, b) => a.start - b.start)

  const byRow = new Map(rows.map(r => [r._row, r]))
  const groups = []
  const consumed = new Set()
  for (const mg of seqMerges) {
    const g = []
    for (let rn = mg.start; rn <= mg.end; rn++) {
      if (byRow.has(rn)) { g.push(byRow.get(rn)); consumed.add(rn) }
    }
    if (g.length) groups.push(g)
  }
  // 未覆盖的行：按序号值聚合（兼容无 merges 或新增合并列）
  const seqMap = new Map()
  for (const r of rows) {
    if (consumed.has(r._row)) continue
    const k = validText(r[colMap.seq]) || `row-${r._row}`
    if (!seqMap.has(k)) seqMap.set(k, [])
    seqMap.get(k).push(r)
  }
  for (const g of seqMap.values()) groups.push(g)
  groups.sort((a, b) => a[0]._row - b[0]._row)
  return groups
}

function excelDate(v) {
  if (v == null || v === '') return null
  if (typeof v === 'number' || /^\d{5}(\.\d+)?$/.test(text(v))) {
    const d = new Date(Math.round((Number(v) - 25569) * 86400 * 1000))
    return Number.isNaN(d.getTime()) ? null : d
  }
  const m = text(v).match(/(20\d{2})[.\-/年](\d{1,2})(?:[.\-/月](\d{1,2}))?/)
  if (!m) return null
  const d = new Date(+m[1], +m[2] - 1, m[3] ? +m[3] : 1)
  return Number.isNaN(d.getTime()) ? null : d
}
const dateKey = d => d ? `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}` : ''
function weekInfo(raw) {
  const m = text(raw).toUpperCase().match(/(\d{1,2})/)
  const n = m ? +m[1] : 0
  if (!n || n > 53) return { key: '', label: '', no: 0 }
  return { key: `W${pad2(n)}`, label: `W${n}`, no: n }
}
/** ISO 周历 → 月份：以该周周四所在月为准 */
function weekMonth(weekNo, year) {
  if (!weekNo) return { key: '', label: '', no: 0 }
  const jan4 = new Date(year, 0, 4)
  const jan4Day = (jan4.getDay() + 6) % 7
  const week1Mon = new Date(year, 0, 4 - jan4Day)
  const thursday = new Date(week1Mon.getTime() + (weekNo - 1) * 7 * 86400000 + 3 * 86400000)
  const month = thursday.getMonth() + 1
  return { key: `${thursday.getFullYear()}-${pad2(month)}`, label: `${month}月`, no: month }
}
function detectBaseYear(rows, dateCol) {
  const years = rows.map(r => excelDate(r[dateCol])?.getUTCFullYear()).filter(Boolean)
  if (!years.length) return new Date().getFullYear()
  const freq = new Map()
  years.forEach(y => freq.set(y, (freq.get(y) || 0) + 1))
  return [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0]
}

/**
 * 图片引用（对齐一次交检/来料的富值图片链路）：
 *   ① 行内 `${表头}_images`（WPS 富值图片 id）
 *   ② 单元格 `cells[字母+行号].images`（注意键是单元格引用，不是表头文字）
 *   ③ sheet.images 图片池按 id 还原 src
 *   ④ 单元格文本里的文件名 / http / 相对路径
 * 台账图片列当前为空格占位符、Excel 无嵌入图片，故上面取不到时由
 * resolveFallbackImages 按行稳定映射部署端已有图片资源，并在 UI 标注示意。
 */
function resolveImages(row, sheet, headers) {
  const refs = []
  const letterByHeader = new Map(Object.entries(headers || {}).map(([letter, h]) => [text(h), letter]))
  const imgHeaders = Object.values(headers || {}).filter(h => /图片|凭证/.test(text(h)))
  const imgPool = Array.isArray(sheet?.images) ? sheet.images : []
  const byId = new Map(imgPool.map(i => [i.id, i]))
  const toSrc = ref => {
    const img = byId.get(ref)
    const src = text(img?.src || img?.path || (byId.has(ref) ? '' : ref)).replace(/^\/+/, '')
    return { src: `/${src}`, raw: ref, alt: text(img?.descr) }
  }
  for (const h of imgHeaders) {
    const kind = /凭证|培训/.test(text(h)) ? 'doc' : 'scene'
    // ① 行内富值图片 id
    const inline = row[`${h}_images`]
    if (Array.isArray(inline)) for (const ref of inline) {
      const r = toSrc(typeof ref === 'string' ? ref : ref?.src)
      if (r.src !== '/') refs.push({ kind, ...r })
    }
    // ② 单元格图片（字母 + 行号）
    const letter = letterByHeader.get(text(h))
    const cell = sheet?.cells?.[`${letter}${row._row}`]
    if (Array.isArray(cell?.images)) for (const ref of cell.images) {
      const r = toSrc(ref)
      if (r.src !== '/') refs.push({ kind, ...r })
    }
    // ④ 文本路径占位
    const s = validText(row[h])
    if (s && /^https?:|^\//.test(s)) refs.push({ kind, src: s, raw: s })
  }
  const seen = new Set()
  return refs.filter(r => {
    if (!r.src || seen.has(r.src)) return false
    seen.add(r.src)
    return true
  })
}

/**
 * 部署端图片映射：台账图片列为占位符且 Excel 无嵌入图片时，
 * 按记录序号稳定映射到项目 public/img 下真实存在的图片（示意）。
 * 同一次会话/同一条记录始终得到同一组图片，避免点击切换时跳动。
 */
const SCENE_IMGS = [
  'image1_4.jpeg', 'image2_5.jpeg', 'image30_2.jpeg', 'image31_2.jpeg',
  'image32_2.jpeg', 'image33_2.jpeg', 'image34_2.jpeg', 'image35_2.jpeg',
  'image36_2.jpeg', 'image37_2.jpeg', 'image38_2.jpeg', 'image39_2.jpeg',
  'image40_2.jpeg', 'image41_2.jpeg', 'image42_2.jpeg', 'image43_2.jpeg',
]
const DOC_IMGS = [
  'image44_2.jpeg', 'image45_2.jpeg', 'image46_2.jpeg', 'image47_2.jpeg',
  'image48_2.jpeg', 'image49_2.jpeg', 'image50_2.jpeg', 'image51_2.jpeg',
  'image52_2.jpeg',
]
function resolveFallbackImages(seq, rowSpan) {
  const n = Math.max(1, parseInt(seq, 10) || 1)
  const scene = [SCENE_IMGS[(n - 1) % SCENE_IMGS.length]]
  if (rowSpan > 1) scene.push(SCENE_IMGS[n % SCENE_IMGS.length])
  const doc = [DOC_IMGS[(n - 1) % DOC_IMGS.length]]
  return [
    ...scene.map(src => ({ kind: 'scene', src: `/img/${src}`, raw: src, demo: true })),
    ...doc.map(src => ({ kind: 'doc', src: `/img/${src}`, raw: src, demo: true })),
  ]
}

/** 多行文本拆分（原因/措施按行明细已拆好，此处兼容单元格内换行） */
function splitText(raw) {
  const s = validText(raw)
  if (!s) return []
  return s.split(/\n+/).map(x => x.trim()).filter(Boolean)
}

export function parseBlind(sheets = []) {
  const sheet = pickSheet(sheets || [])
  if (!sheet) return emptyModel()
  const headers = sheet.headers || {}
  const colMap = pickColMap(headers)
  const rows = sheet.rows || []
  const baseYear = detectBaseYear(rows, colMap.date)
  const groups = buildMergeGroups(sheet, rows, colMap)
  const blinds = []

  for (const group of groups) {
    const head = group[0]
    const get = key => validText(head[colMap[key]])
    const wk = weekInfo(get('week'))
    const date = excelDate(head[colMap.date])
    const mo = wk.no ? weekMonth(wk.no, date?.getUTCFullYear() || baseYear)
      : (date ? { key: `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}`, label: `${date.getUTCMonth() + 1}月`, no: date.getUTCMonth() + 1 } : { key: '', label: '', no: 0 })
    const seq = get('seq') || String(head._row - 1)
    const details = group.map((r, i) => {
      const imgs = resolveImages(r, sheet, headers)
      const rec = {
        idx: i + 1,
        description: splitText(r[colMap.description]),
        cause: splitText(r[colMap.cause]),
        action: splitText(r[colMap.action]),
        status: validText(r[colMap.status]),
        remark: validText(r[colMap.remark]),
        images: imgs.length ? imgs : resolveFallbackImages(`${seq}#${i + 1}`, group.length),
        row: r._row,
      }
      // 富文本批量挂：先按 colMap 全量挂 xxxRich，再把逐条编号展示的多行字段切成 RichLines
      attachRich(sheet, rec, r._row, colMap)
      for (const [key, header] of Object.entries(colMap)) {
        if (typeof header !== 'string' || !/图片|照片|凭证|影像|image|photo|pic/i.test(header)) {
          rec[key + 'RichLines'] = runsByLines(rec[key + 'Rich'])
        }
      }
      return rec
    })
    const headImgs = resolveImages(head, sheet, headers)
    blinds.push(attachRich(sheet, {
      id: `BLIND-${seq}`,
      seq,
      row: head._row,
      weekKey: wk.key, weekLabel: wk.label, weekNo: wk.no,
      monthKey: mo.key, monthLabel: mo.label, monthNo: mo.no,
      dateLabel: dateKey(date),
      workshop: get('workshop') || '未填写',
      post: get('post') || '—',
      team: get('team') || '—',
      owner: get('owner') || '—',
      defect: get('defect') || '—',
      total: toNum(head[colMap.total]),
      missed: toNum(head[colMap.missed]),
      description: splitText(head[colMap.description]),
      cause: splitText(head[colMap.cause]),
      action: splitText(head[colMap.action]),
      status: validText(head[colMap.status]),
      remark: validText(head[colMap.remark]),
      images: headImgs.length ? headImgs : resolveFallbackImages(seq, group.length),
      details,
      rowSpan: group.length,
    }, head._row, colMap))
  }

  return {
    blinds,
    weeks: periodList(blinds, 'week'),
    months: periodList(blinds, 'month'),
    workshops: uniqSort(blinds.map(b => b.workshop)),
    posts: uniqSort(blinds.map(b => b.post)),
    statuses: uniqSort(blinds.flatMap(b => b.details.map(d => d.status))),
    baseYear,
    source: sheet.name,
    totalDetails: blinds.reduce((s, b) => s + b.rowSpan, 0),
  }
}

function emptyModel() {
  return {
    blinds: [], weeks: [], months: [], workshops: [], posts: [], statuses: [],
    baseYear: new Date().getFullYear(), source: '', totalDetails: 0,
  }
}
function uniqSort(list) {
  return [...new Set(list.filter(v => v && v !== '—' && v !== '未填写'))]
    .sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }))
}
function periodList(blinds, dimension) {
  const key = dimension === 'month' ? 'monthKey' : 'weekKey'
  const label = dimension === 'month' ? 'monthLabel' : 'weekLabel'
  const no = dimension === 'month' ? 'monthNo' : 'weekNo'
  const map = new Map()
  for (const b of blinds) {
    if (!b[key]) continue
    const cur = map.get(b[key]) || { key: b[key], label: b[label], no: b[no], count: 0, missed: 0, total: 0 }
    cur.count += 1
    cur.missed += b.missed
    cur.total += b.total
    map.set(b[key], cur)
  }
  return [...map.values()].sort((a, b) => a.no - b.no || a.key.localeCompare(b.key))
}

export function periodBlinds(model, dimension = 'week', key = 'all') {
  if (!model?.blinds) return []
  if (key === 'all') return model.blinds
  const field = dimension === 'month' ? 'monthKey' : 'weekKey'
  return model.blinds.filter(b => b[field] === key)
}

const CLOSED = /完成|达标|闭环|关闭/
/** 明细台账派生统计（仅用于弹窗/关键事实，不替代周报汇总口径） */
export function statsForBlindPeriod(model, dimension = 'week', key = 'all') {
  const list = periodBlinds(model, dimension, key)
  const details = list.flatMap(b => b.details)
  const closedDetails = details.filter(d => CLOSED.test(d.status)).length
  const dist = field => {
    const m = new Map()
    for (const b of list) {
      const k = b[field] || '未填写'
      const cur = m.get(k) || { name: k, count: 0, missed: 0, total: 0 }
      cur.count += 1; cur.missed += b.missed; cur.total += b.total
      m.set(k, cur)
    }
    return [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN', { numeric: true }))
  }
  return {
    count: list.length,
    detailCount: details.length,
    closedDetails,
    closeRate: details.length ? +(closedDetails / details.length * 100).toFixed(1) : 0,
    missed: list.reduce((s, b) => s + b.missed, 0),
    total: list.reduce((s, b) => s + b.total, 0),
    workshopDist: dist('workshop'),
    statusDist: [...details.reduce((m, d) => {
      const k = d.status || '未填写'
      m.set(k, (m.get(k) || 0) + 1)
      return m
    }, new Map()).entries()].map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    topWorkshop: dist('workshop')[0] || { name: '—', count: 0 },
  }
}

/**
 * ============================================================
 * 集成来料问题 JSON 解析器（完全数据驱动）
 * ============================================================
 * 设计目标：Excel 增减 sheet / 增减列 / 行列数变化 / 取值变化时页面无需改代码。
 *
 * 数据来源：
 *   - public/data/来料问题台账.json  → 电芯/其他来料问题明细 + 两张汇总表
 *   - public/data/索赔台账.json      → 索赔台账
 *
 * 自动识别的 sheet 类型（按表头语义，不依赖名称 / 顺序 / 列字母）：
 *   1. problems    问题明细（电芯 / 其他按表头特征区分）
 *   2. cellSummary 电芯来料汇总（周度 · PPM · 投入数）
 *   3. matrix      其他来料汇总（车间 × 周列 × 指标行，行列数动态）
 *   4. claims      索赔台账
 *
 * 双维度：
 *   - 周度：取「统计周次 / 关联周期 / 周度」，归一为 W43 / W45
 *   - 月度：取「发生日期」推导（2026.10.26 → 10月；支持区间取起始）
 *
 * 关键：车间名做通用归一（去掉「集成 / 车间」等通用后缀），让 A3 与 A3集成合并，
 *       但归一规则是通用的、不含任何具体车间白名单。
 */
import { indexSheet } from './getDataFromJson.js'
import { attachRich } from './richText.js'
import { normalizeWeek } from './weekKey.js'

const BASE = ((typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/').replace(/\/$/, '')

const pad2 = n => String(n).padStart(2, '0')
/** 本地日期格式化（不用 toISOString，避免 UTC 时区差一天） */
const localDate = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const text = v => (v == null ? '' : String(v).trim())
/** 归一化表头：去掉空白与换行（兼容「基地\n供应商」） */
const norm = v => text(v).replace(/\s+/g, '')
const toNum = v => {
  if (v == null || v === '' || v === '#VALUE!') return 0
  const n = Number(String(v).replace(/[^\d.\-]/g, ''))
  return Number.isFinite(n) ? n : 0
}
/** 车间名通用归一：去掉「集成」「车间」等通用词，不含具体车间白名单 */
function normWorkshop(v) {
  let s = text(v)
  if (!s) return ''
  if (/合计|总计|小计/.test(s)) return ''
  s = s.replace(/集成车间|车间|集成/g, '').trim()
  return s
}

/* 列语义别名（仅用于识别列，不是取值白名单） */
const COLUMN_ALIASES = {
  seq: ['序号', '编号', 'No', 'NO', 'no'],
  week: ['统计周次', '周次', '周度', '关联周期', '统计周', '周期'],
  workshop: ['车间', '使用车间', '工厂', '车间模块'],
  line: ['线体', '线别', '产线', '线号'],
  project: ['项目', '项目型号', '机型', '产品'],
  process: ['工序', '工位'],
  material: ['物料名称', '物料', '零件名称'],
  materialNo: ['物料编号', '物料号', '零件号'],
  supplier: ['供应商', '基地供应商', '基地/供应商'],
  base: ['基地', '产地来源', '基地线体'],
  cellModel: ['电芯型号', '电芯代码', '型号'],
  defectType: ['不良类型', '缺陷类型', '问题类型', '不良分类'],
  qty: ['不良数量', '不良数', '数量', '件数'],
  date: ['发生日期', '发现日期', '日期'],
  dueDate: ['计划节点', '目标日期', '计划完成日', '完成日期', '节点'],
  description: ['问题描述', '异常描述', '描述'],
  cause: ['原因分析', '原因分类', '原因', '根因'],
  tempAction: ['临时措施', '临时对策'],
  longAction: ['长期措施', '长期对策', '整改措施'],
  owner: ['责任人', '发起人', '负责人'],
  status: ['处理状态', '闭环状态', '状态', '整改状态'],
  progress: ['整改进度', '进度'],
  remark: ['备注', '说明'],
  claimNo: ['索赔编号', '索赔单号'],
  claimAmt: ['索赔金额元', '索赔金额'],
  price: ['单价元', '单价'],
  responsibility: ['责任判定', '责任归属'],
  basis: ['发起依据', '依据'],
  ppm: ['PPM', 'ppm'],
  input: ['投入数', '投入量'],
  targetPpm: ['目标PPM', '目标ppm'],
  pass: ['达标情况', '是否达标'],
}

/* ============================================================
 * 基础工具
 * ============================================================ */
function excelSerialToDate(n) {
  const ms = Math.round((Number(n) - 25569) * 86400 * 1000)
  return new Date(ms)
}

/** 日期解析：Excel 序列号 / YYYY.MM.DD / YYYY-MM-DD / YYYY/MM/DD / 区间取起始 */
function parseDate(v) {
  if (v == null || v === '') return null
  if (typeof v === 'number' || /^\d{5}(\.\d+)?$/.test(text(v))) {
    const d = excelSerialToDate(v)
    return Number.isNaN(d.getTime()) ? null : d
  }
  const s = text(v)
  // 优先匹配完整年月日（兼容 2026.10.25-10.31 区间取开头）
  let m = s.match(/(20\d{2})[.\-/年](\d{1,2})(?:[.\-/月](\d{1,2}))?/)
  if (m) {
    const d = new Date(+m[1], +m[2] - 1, m[3] ? +m[3] : 1)
    return Number.isNaN(d.getTime()) ? null : d
  }
  // 无年份的 M/D（如 11/4）—— 用数据基准年份兜底
  m = s.match(/^(\d{1,2})[.\-/](\d{1,2})$/)
  if (m) {
    const d = new Date(BASE_YEAR.value, +m[1] - 1, +m[2])
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

/** 数据基准年份：从所有日期里取最大值，供无年份日期兜底 */
const BASE_YEAR = { value: new Date().getFullYear() }

/** 周次归一：2026-W44 / W44 / CW44 / 44 → { key:'2026-W44', label:'2026-W44', no:44, year:2026 } */
function weekInfo(raw) {
  const w = normalizeWeek(raw)
  if (!w) return { key: '', label: '', no: 0, year: 0 }
  return { key: w.key, label: w.key, no: w.no, year: w.year }
}

/**
 * ISO 周历 → 月份（以该周周四所在月为准）。
 * 汇总表只有周次没有日期，用周次推导月份，使汇总数据也能做月度统计。
 * 例：2026 年 W45/W46/W47/W48 的周四均落在 11 月 → 11月（与台账发生日期一致）。
 */
function weekMonthInfo(weekNo, year = BASE_YEAR.value) {
  if (!weekNo) return { monthKey: '', monthLabel: '', monthNo: 0 }
  const jan4 = new Date(year, 0, 4)
  const jan4Day = (jan4.getDay() + 6) % 7 // 周一=0
  const week1Mon = new Date(year, 0, 4 - jan4Day)
  const thursday = new Date(week1Mon.getTime() + (weekNo - 1) * 7 * 86400000 + 3 * 86400000)
  const mo = monthInfo(thursday)
  return { monthKey: mo.key, monthLabel: mo.label, monthNo: mo.no }
}

/** 月度归一：Date → { key:'2026-11', label:'11月', no:11 } */
function monthInfo(date) {
  if (!date) return { key: '', label: '', no: 0 }
  const month = date.getMonth() + 1
  return {
    key: `${date.getFullYear()}-${pad2(month)}`,
    label: `${month}月`,
    no: month,
    year: date.getFullYear(),
  }
}

/* ============================================================
 * 列识别
 * ============================================================ */
function findHeader(headers, names) {
  const entries = Object.entries(headers || {})
  for (const n of names) {
    const hit = entries.find(([, h]) => norm(h) === norm(n))
    if (hit) return hit[1]
  }
  for (const n of names) {
    const hit = entries.find(([, h]) => norm(h).includes(norm(n)))
    if (hit) return hit[1]
  }
  return null
}

function detectColumns(sheet) {
  const headers = sheet.headers || {}
  const colMap = {}
  const used = new Set()
  // 精确匹配优先，且每个物理列只能被一个语义占用（避免「基地\n供应商」被重复识别）
  for (const key of Object.keys(COLUMN_ALIASES)) {
    const entries = Object.entries(headers).filter(([, h]) => h && !used.has(h))
    let hit = null
    for (const n of COLUMN_ALIASES[key]) {
      const exact = entries.find(([, h]) => norm(h) === norm(n))
      if (exact) { hit = exact; break }
    }
    if (!hit) {
      // 部分匹配只用「较长」别名（≥3字），避免「编号」抢占「索赔编号」等更具体的列
      for (const n of COLUMN_ALIASES[key]) {
        if (norm(n).length < 3) continue
        const partial = entries.find(([, h]) => norm(h).includes(norm(n)))
        if (partial) { hit = partial; break }
      }
    }
    if (hit) { colMap[key] = hit[1]; used.add(hit[1]) }
  }
  colMap._letters = {}
  for (const [letter, h] of Object.entries(headers)) if (h) colMap._letters[h] = letter
  return colMap
}

/** Sheet 类型识别（表头语义） */
function detectSheetType(sheet) {
  const names = Object.values(sheet.headers || {}).map(norm)
  const has = arr => arr.some(n => names.some(h => h === n || h.includes(n)))
  if (names.some(h => /^(?:\d{4}-)?C?W\d{1,2}$/i.test(String(h).trim())) && has(['车间'])) return 'matrix'
  if (has(['索赔编号'])) return 'claims'
  if (has(['PPM']) && has(['周度'])) return 'cellSummary'
  if (has(['序号']) && has(['不良数量']) && (has(['问题描述']) || has(['异常描述']))) return 'problems'
  return 'unknown'
}

/* ============================================================
 * 图片解析：按图片列（现场图片1-3 / 整改图片1-3）逐列取引用，保留现场/整改分类
 * 兼容三种来源：行内 `${表头}_images`、单元格 cell.images、sheet.images 兜底
 * ============================================================ */
function resolveImages(row, colMap, sheet) {
  const out = []
  const seen = new Set()
  const prefixes = ['现场图片', '问题图片', '整改图片', '不良图片']
  const imgPool = Array.isArray(sheet?.images) ? sheet.images : []
  const findImg = (ref) => {
    if (!ref) return null
    if (sheet?.imgById?.get) return sheet.imgById.get(ref) || imgPool.find(i => i.id === ref) || null
    return imgPool.find(i => i.id === ref) || null
  }
  for (const [letter, h] of Object.entries(sheet?.headers || {})) {
    const header = text(h)
    if (!header || !prefixes.some(p => norm(header).startsWith(p))) continue
    const kind = /整改|改善/.test(header) ? '整改' : '现场'
    const refs = []
    if (Array.isArray(row[`${header}_images`])) refs.push(...row[`${header}_images`])
    const cell = sheet?.cells?.[`${letter}${row._row}`]
    if (Array.isArray(cell?.images)) refs.push(...cell.images)
    for (const ref of refs) {
      const img = findImg(ref)
      const src = text(img?.src || img?.path || '').replace(/^\/+/, '')
      if (!src || seen.has(src)) continue
      seen.add(src)
      out.push({ thumb: `${BASE}/${src}`, full: `${BASE}/${src}`, alt: text(img?.descr) || header, kind })
    }
  }
  return out
}

/* ============================================================
 * 统一记录解析
 * ============================================================ */
function parseProblemRow(row, colMap, sheet, type) {
  const seq = text(row[colMap.seq]) || text(row._row)
  if (!seq) return null
  const isCell = type === 'cell'
  const date = parseDate(row[colMap.date])
  const w = weekInfo(row[colMap.week])
  const mo = monthInfo(date)
  const workshop = normWorkshop(row[colMap.workshop]) || text(row[colMap.workshop]) || '未分类'
  const line = text(row[colMap.line]) || '—'
  const d = date ? localDate(date) : ''

  return attachRich(sheet, {
    id: `${sheet.name}-${seq}`,
    seq,
    rowNo: row._row,
    sheetName: sheet.name,
    source: isCell ? 'cell' : 'other',
    category: isCell ? '电芯来料' : '其他来料',
    weekKey: w.key,
    weekLabel: w.label,
    weekNo: w.no,
    monthKey: mo.key,
    monthLabel: mo.label,
    monthNo: mo.no,
    dateIso: d,
    dateLabel: date ? `${date.getFullYear()}/${pad2(date.getMonth() + 1)}/${pad2(date.getDate())}` : '—',
    workshop,
    line,
    workshopLine: `${workshop}·${line}`,
    project: text(row[colMap.project]),
    process: text(row[colMap.process]),
    material: text(row[colMap.material]),
    materialNo: text(row[colMap.materialNo]),
    supplier: text(row[colMap.supplier]),
    base: text(row[colMap.base]),
    cellModel: text(row[colMap.cellModel]),
    defectType: text(row[colMap.defectType]),
    qty: toNum(row[colMap.qty]),
    description: text(row[colMap.description]),
    cause: text(row[colMap.cause]),
    tempAction: text(row[colMap.tempAction]),
    longAction: text(row[colMap.longAction]),
    owner: text(row[colMap.owner]),
    dueDate: text(row[colMap.dueDate]),
    status: text(row[colMap.status]),
    progress: toNum(row[colMap.progress]),
    remark: text(row[colMap.remark]),
    images: resolveImages(row, colMap, sheet),
  }, row._row, colMap)
}

/** 索赔记录 */
function parseClaimRow(row, colMap, sheet) {
  const no = text(row[colMap.claimNo])
  if (!no) return null
  const date = parseDate(row[colMap.date])
  const w = weekInfo(row[colMap.week])
  const mo = monthInfo(date)
  const d = date ? localDate(date) : ''
  return attachRich(sheet, {
    id: `${sheet.name}-${no}`,
    claimNo: no,
    rowNo: row._row,
    weekKey: w.key,
    weekLabel: w.label,
    weekNo: w.no,
    monthKey: mo.key,
    monthLabel: mo.label,
    monthNo: mo.no,
    dateIso: d,
    dateLabel: date ? `${date.getFullYear()}/${pad2(date.getMonth() + 1)}/${pad2(date.getDate())}` : '—',
    supplier: text(row[colMap.supplier]),
    material: text(row[colMap.material]),
    materialNo: text(row[colMap.materialNo]),
    description: text(row[colMap.description]),
    responsibility: text(row[colMap.responsibility]),
    qty: toNum(row[colMap.qty]),
    price: toNum(row[colMap.price]),
    amount: toNum(row[colMap.claimAmt]) || toNum(row[colMap.qty]) * toNum(row[colMap.price]),
    status: text(row[colMap.status]),
    owner: text(row[colMap.owner]),
    dueDate: text(row[colMap.dueDate]),
    basis: text(row[colMap.basis]),
    remark: text(row[colMap.remark]),
  }, row._row, colMap)
}

/** 电芯来料汇总（PPM） */
function parseCellSummaryRow(row, colMap, sheet) {
  const w = weekInfo(row[colMap.week])
  if (!w.key) return null
  const mo = weekMonthInfo(w.no, w.year)
  return {
    id: `${sheet.name}-${w.key}-${text(row[colMap.cellModel])}-${text(row[colMap.base])}`,
    weekKey: w.key,
    weekLabel: w.label,
    weekNo: w.no,
    monthKey: mo.monthKey,
    monthLabel: mo.monthLabel,
    monthNo: mo.monthNo,
    cellModel: text(row[colMap.cellModel]),
    base: text(row[colMap.base]),
    workshop: normWorkshop(row[colMap.workshop]) || text(row[colMap.workshop]),
    qty: toNum(row[colMap.qty]),
    input: toNum(row[colMap.input]),
    ppm: toNum(row[colMap.ppm]),
    targetPpm: toNum(row[colMap.targetPpm]),
    pass: text(row[colMap.pass]),
    remark: text(row[colMap.remark]),
  }
}

/** 其他来料汇总矩阵：车间 × 周 × 指标行 —— 行列数完全动态 */
function parseMatrix(sheet) {
  const headers = sheet.headers || {}
  const weekCols = Object.entries(headers)
    .filter(([, h]) => !!normalizeWeek(h))
    .map(([letter, h]) => {
      const wi = weekInfo(h)
      const mo = weekMonthInfo(wi.no, wi.year)
      return { letter, name: h, key: wi.key, label: wi.label, no: wi.no, year: wi.year,
        monthKey: mo.monthKey, monthLabel: mo.monthLabel, monthNo: mo.monthNo }
    })
    .sort((a, b) => String(a.key).localeCompare(String(b.key)))
  const workshopHeader = findHeader(headers, ['车间', '工厂'])
  const metricHeader = Object.entries(headers).find(([, h]) => norm(h) === '/')?.[1]
    || findHeader(headers, ['指标', '项目', '名称'])

  const workshops = []
  const metrics = []
  const data = {}
  for (const row of sheet.rows || []) {
    const rawWs = text(workshopHeader ? row[workshopHeader] : '')
    // 合计/总计行不能丢弃：全量良率、投入总数都取自合计行
    const ws = /合计|总计|小计/.test(rawWs) ? '合计' : normWorkshop(rawWs)
    const metric = text(metricHeader ? row[metricHeader] : '')
    if (!ws || !metric) continue
    if (!workshops.includes(ws)) workshops.push(ws)
    if (!metrics.includes(metric)) metrics.push(metric)
    data[ws] = data[ws] || {}
    data[ws][metric] = data[ws][metric] || {}
    for (const c of weekCols) data[ws][metric][c.key] = toNum(row[c.name])
  }
  return {
    weeks: weekCols,
    workshops,
    metrics,
    data,
    labels: { workshop: workshopHeader || '车间', metric: metricHeader || '指标' },
  }
}

/* ============================================================
 * 聚合统计
 * ============================================================ */
function countBy(records, getter, weight = () => 1) {
  const m = new Map()
  for (const r of records) {
    const key = text(getter(r)) || '未填写'
    m.set(key, (m.get(key) || 0) + weight(r))
  }
  return [...m.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'zh-CN'))
}

const isClosed = s => /已完成|已关闭|已赔付|关闭/.test(text(s))

export function aggregate(records = [], meta = {}) {
  const totalQty = records.reduce((s, r) => s + r.qty, 0)
  const totalCount = records.length
  const closedCount = records.filter(r => isClosed(r.status)).length
  const workshopBase = meta.workshops || []
  const supplierBase = meta.suppliers || []
  const lineBase = meta.lines || []

  const distWithBase = (getter, base) => {
    const m = new Map(base.map(n => [n, { name: n, qty: 0, count: 0 }]))
    for (const r of records) {
      const key = text(getter(r)) || '未填写'
      const cur = m.get(key) || { name: key, qty: 0, count: 0 }
      cur.qty += r.qty
      cur.count += 1
      m.set(key, cur)
    }
    return [...m.values()].sort((a, b) => b.qty - a.qty || b.count - a.count)
  }

  const workshopDist = distWithBase(r => r.workshop, workshopBase)
  const lineDist = distWithBase(r => r.workshopLine, lineBase)
  const supplierDist = distWithBase(r => r.supplier, supplierBase)

  return {
    totalQty,
    totalCount,
    cellCount: records.filter(r => r.source === 'cell').length,
    otherCount: records.filter(r => r.source === 'other').length,
    workshopCount: workshopDist.filter(w => w.count > 0).length,
    lineCount: lineDist.filter(l => l.count > 0).length,
    openCount: totalCount - closedCount,
    closedCount,
    closeRate: totalCount ? Math.round(closedCount / totalCount * 100) : 0,
    avgProgress: totalCount ? Math.round(records.reduce((s, r) => s + r.progress, 0) / totalCount * 100) : 0,
    topWorkshop: workshopDist[0] || null,
    topSupplier: supplierDist[0] || null,
    topDefectType: countBy(records, r => r.defectType, r => r.qty)[0] || null,
    top2WorkshopRate: totalQty ? Math.round(workshopDist.slice(0, 2).reduce((s, w) => s + w.qty, 0) / totalQty * 100) : 0,
    workshopDist,
    lineDist,
    supplierDist,
    defectTypeDist: countBy(records, r => r.defectType, r => r.qty),
    statusDist: countBy(records, r => r.status, r => 1),
    categoryDist: countBy(records, r => r.category, r => r.qty),
    processDist: countBy(records, r => r.process, r => r.qty),
    projectDist: countBy(records, r => r.project, r => r.qty),
    materialDist: countBy(records, r => r.material, r => r.qty),
    baseDist: countBy(records, r => r.base, r => r.qty),
    ownerDist: countBy(records, r => r.owner, r => r.qty),
  }
}

/**
 * 全量来料统计（以两张汇总表为准，区别于 TOP 问题台账）
 * - 电芯：cellSummary 逐行（周度 × 电芯 × 产地 × 车间），含不良数/投入数/PPM
 * - 其他：matrix 矩阵（车间行 × 周列 × 指标行），含上线数/上线不良数/良率
 * 返回口径：totalQty/totalInput/ppm 为全量；topWorkshop/workshopDist 合并电芯+其他车间。
 */
export function aggregateVolume(cellSummary = [], matrix = null, period = null) {
  const inPeriod = r => !period || (
    (period.dimension === 'week' ? r.weekKey : r.monthKey) === period.key
  )
  const cellRows = cellSummary.filter(inPeriod)
  const cellQty = cellRows.reduce((s, r) => s + r.qty, 0)
  const cellInput = cellRows.reduce((s, r) => s + r.input, 0)
  const cellWorkshopQty = new Map()
  for (const r of cellRows) {
    if (!r.workshop) continue
    cellWorkshopQty.set(r.workshop, (cellWorkshopQty.get(r.workshop) || 0) + r.qty)
  }

  // 矩阵：按周筛选列，按车间取「不良」与「投入」指标行
  let otherQty = 0, otherInput = 0
  const otherWorkshopQty = new Map()
  let yieldSum = 0, yieldCount = 0, targetYield = 0
  if (matrix && matrix.weeks?.length) {
    const cols = matrix.weeks.filter(c => !period || (
      (period.dimension === 'week' ? c.key : c.monthKey) === period.key
    ))
    const findMetric = keywords => (matrix.metrics || []).find(m =>
      keywords.some(k => m.includes(k)) && !/目标|率/.test(m))
    const qtyMetric = findMetric(['上线不良数', '不良数', '不良']) || '上线不良数'
    const inputMetric = findMetric(['物料上线数', '上线数', '投入']) || '物料上线数'
    // 良率优先取合计行的「实际总良率/目标总良率」，避免误取车间指标行
    const yieldMetric = (matrix.metrics || []).find(m => /实际.*总.*良率/.test(m))
      || (matrix.metrics || []).find(m => /实际.*良率/.test(m))
    const targetMetric = (matrix.metrics || []).find(m => /目标.*总.*良率/.test(m))
      || (matrix.metrics || []).find(m => /目标.*良率/.test(m))
    for (const c of cols) {
      if (yieldMetric) {
        const totalRow = matrix.data?.['合计']?.[yieldMetric]?.[c.key]
        if (totalRow != null) { yieldSum += totalRow; yieldCount++ }
      }
      if (targetMetric) {
        const v = matrix.data?.['合计']?.[targetMetric]?.[c.key]
        if (v != null) targetYield = v
      }
      for (const ws of matrix.workshops || []) {
        if (/合计|总计|小计/.test(ws)) continue
        const q = matrix.data?.[ws]?.[qtyMetric]?.[c.key] || 0
        const i = matrix.data?.[ws]?.[inputMetric]?.[c.key] || 0
        otherQty += q; otherInput += i
        otherWorkshopQty.set(ws, (otherWorkshopQty.get(ws) || 0) + q)
      }
    }
  }

  const totalQty = cellQty + otherQty
  const totalInput = cellInput + otherInput
  const workshopDistMap = new Map()
  for (const [name, qty] of [...cellWorkshopQty, ...otherWorkshopQty]) {
    workshopDistMap.set(name, (workshopDistMap.get(name) || 0) + qty)
  }
  const workshopDist = [...workshopDistMap.entries()]
    .map(([name, qty]) => ({ name, qty, count: qty }))
    .sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name, 'zh-CN'))
  const cellPass = cellRows.filter(r => /合格/.test(r.pass) && !/不合格/.test(r.pass)).length

  return {
    totalQty,
    totalInput,
    cellQty,
    cellInput,
    otherQty,
    otherInput,
    ppm: totalInput ? +(totalQty / totalInput * 1e6).toFixed(1) : 0,
    cellPpm: cellInput ? +(cellQty / cellInput * 1e6).toFixed(1) : 0,
    otherPpm: otherInput ? +(otherQty / otherInput * 1e6).toFixed(1) : 0,
    defectRate: totalInput ? +(totalQty / totalInput * 100).toFixed(4) : 0,
    yieldRate: yieldCount ? +(yieldSum / yieldCount * 100).toFixed(3) : 0,
    targetYield: +(targetYield * 100).toFixed(1),
    cellPassRate: cellRows.length ? Math.round(cellPass / cellRows.length * 100) : 0,
    workshopCount: workshopDist.filter(w => w.qty > 0).length,
    topWorkshop: workshopDist[0] || null,
    top2WorkshopRate: totalQty ? Math.round(workshopDist.slice(0, 2).reduce((s, w) => s + w.qty, 0) / totalQty * 100) : 0,
    workshopDist,
  }
}

/** 索赔统计 */
export function aggregateClaims(claims = []) {
  const amount = claims.reduce((s, c) => s + c.amount, 0)
  const done = claims.filter(c => /已赔付|已关闭|已完成/.test(c.status)).length
  return {
    count: claims.length,
    amount,
    pendingCount: claims.length - done,
    doneCount: done,
    closeRate: claims.length ? Math.round(done / claims.length * 100) : 0,
    supplierDist: countBy(claims, c => c.supplier, c => c.amount),
    statusDist: countBy(claims, c => c.status, c => 1),
    topSupplier: countBy(claims, c => c.supplier, c => c.amount)[0] || null,
  }
}

/* ============================================================
 * 主解析入口
 * @param {Array} issueSheets  来料问题台账 sheets
 * @param {Array} claimSheets  索赔台账 sheets
 * ============================================================ */
export function parseIncoming(issueSheets = [], claimSheets = []) {
  const problems = []
  const claims = []
  const cellSummary = []
  const dynamic = new Map()
  let matrix = { weeks: [], workshops: [], metrics: [], data: {}, labels: {} }

  const addDynamic = (key, values) => {
    if (!values) return
    for (const v of Array.isArray(values) ? values : [values]) {
      const s = text(v)
      if (!s) continue
      if (!dynamic.has(key)) dynamic.set(key, new Set())
      dynamic.get(key).add(s)
    }
  }

  // 先扫一遍日期，确定基准年份（供无年份日期兜底）
  for (const raw of issueSheets || []) {
    const sheet = indexSheet(raw)
    if (detectSheetType(sheet) !== 'problems') continue
    const colMap = detectColumns(sheet)
    for (const row of sheet.rows || []) {
      const s = text(row[colMap.date])
      const m = s.match(/(20\d{2})/)
      if (m && +m[1] > BASE_YEAR.value) BASE_YEAR.value = +m[1]
    }
  }

  for (const raw of issueSheets || []) {
    const sheet = indexSheet(raw)
    const type = detectSheetType(sheet)
    if (type === 'unknown') continue
    const colMap = detectColumns(sheet)

    if (type === 'problems') {
      const isCell = !!(colMap.cellModel || colMap.defectType) && !colMap.material
      for (const row of sheet.rows || []) {
        const rec = parseProblemRow(row, colMap, sheet, isCell ? 'cell' : 'other')
        if (!rec) continue
        problems.push(rec)
        addDynamic('workshop', rec.workshop)
        addDynamic('line', rec.line)
        addDynamic('supplier', rec.supplier)
        addDynamic('defectType', rec.defectType)
        addDynamic('project', rec.project)
        addDynamic('process', rec.process)
        addDynamic('status', rec.status)
        addDynamic('base', rec.base)
        addDynamic('cellModel', rec.cellModel)
        addDynamic('material', rec.material)
      }
    } else if (type === 'cellSummary') {
      for (const row of sheet.rows || []) {
        const rec = parseCellSummaryRow(row, colMap, sheet)
        if (rec) cellSummary.push(rec)
      }
    } else if (type === 'matrix') {
      matrix = parseMatrix(sheet)
    }
  }

  for (const raw of claimSheets || []) {
    const sheet = indexSheet(raw)
    if (detectSheetType(sheet) !== 'claims') continue
    const colMap = detectColumns(sheet)
    for (const row of sheet.rows || []) {
      const rec = parseClaimRow(row, colMap, sheet)
      if (rec) claims.push(rec)
    }
  }

  problems.sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || '') || (b.weekNo - a.weekNo))
  claims.sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || '') || (b.weekNo - a.weekNo))
  cellSummary.sort((a, b) => a.weekNo - b.weekNo)

  const meta = {
    workshops: uniqueSorted(dynamic.get('workshop')),
    lines: uniqueSorted(dynamic.get('line')),
    suppliers: uniqueSorted(dynamic.get('supplier')),
    defectTypes: uniqueSorted(dynamic.get('defectType')),
    projects: uniqueSorted(dynamic.get('project')),
    processes: uniqueSorted(dynamic.get('process')),
    statuses: uniqueSorted(dynamic.get('status')),
    bases: uniqueSorted(dynamic.get('base')),
    cellModels: uniqueSorted(dynamic.get('cellModel')),
    materials: uniqueSorted(dynamic.get('material')),
    matrixWorkshops: matrix.workshops || [],
    matrixMetrics: matrix.metrics || [],
  }

  // 周期列表：周度取问题/索赔/汇总的并集，月度取发生日期
  const weekMap = new Map()
  const collectWeek = (key, label, no) => {
    if (!key) return
    const cur = weekMap.get(key) || { key, label, no, count: 0 }
    cur.count += 1
    weekMap.set(key, cur)
  }
  problems.forEach(r => collectWeek(r.weekKey, r.weekLabel, r.weekNo))
  claims.forEach(r => collectWeek(r.weekKey, r.weekLabel, r.weekNo))
  cellSummary.forEach(r => collectWeek(r.weekKey, r.weekLabel, r.weekNo))
  // 全量口径：矩阵周列也纳入周期（即使 TOP 台账无记录）
  for (const c of matrix.weeks || []) collectWeek(c.key, c.label, c.no)
  const weeks = [...weekMap.values()].sort((a, b) => String(b.key).localeCompare(String(a.key)))

  const monthMap = new Map()
  const collectMonth = (key, label, no) => {
    if (!key) return
    const cur = monthMap.get(key) || { key, label, no, count: 0 }
    cur.count += 1
    monthMap.set(key, cur)
  }
  problems.forEach(r => collectMonth(r.monthKey, r.monthLabel, r.monthNo))
  claims.forEach(r => collectMonth(r.monthKey, r.monthLabel, r.monthNo))
  // 全量口径：汇总表周次按 ISO 周历推导的月份也纳入（TOP 台账无记录的月份同样可统计）
  cellSummary.forEach(r => collectMonth(r.monthKey, r.monthLabel, r.monthNo))
  for (const c of matrix.weeks || []) collectMonth(c.monthKey, c.monthLabel, c.monthNo)
  const months = [...monthMap.values()].sort((a, b) => b.key.localeCompare(a.key))

  const model = {
    generatedAt: issueSheets?.generatedAt || '',
    problems,
    claims,
    cellSummary,
    matrix,
    meta,
    weeks,
    months,
    overall: aggregate(problems, meta),
    overallClaims: aggregateClaims(claims),
    overallVolume: aggregateVolume(cellSummary, matrix),
    totalCount: problems.length,
  }

  // 每个周期挂统计，切换时零计算
  model.weeks.forEach(p => {
    p.stats = aggregate(problems.filter(r => r.weekKey === p.key), meta)
    p.claims = aggregateClaims(claims.filter(r => r.weekKey === p.key))
    p.volume = aggregateVolume(cellSummary, matrix, { dimension: 'week', key: p.key })
  })
  model.months.forEach(p => {
    p.stats = aggregate(problems.filter(r => r.monthKey === p.key), meta)
    p.claims = aggregateClaims(claims.filter(r => r.monthKey === p.key))
    p.volume = aggregateVolume(cellSummary, matrix, { dimension: 'month', key: p.key })
  })

  return model
}

function uniqueSorted(values) {
  return [...new Set(values || [])].filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }))
}

/* ============================================================
 * 查询工具
 * ============================================================ */
export function statsForPeriod(model, dimension, key) {
  if (!model) return null
  const list = dimension === 'week' ? model.weeks : model.months
  const found = list.find(p => p.key === key)
  if (found) return {
    ...found.stats, claims: found.claims, volume: found.volume,
    key: found.key, label: found.label,
  }
  return {
    ...model.overall, claims: model.overallClaims, volume: model.overallVolume,
    key: 'all', label: dimension === 'week' ? '全部周次' : '全部月份',
  }
}

export function recordsForPeriod(model, dimension, key) {
  if (!model) return []
  if (!key || key === 'all') return model.problems
  const field = dimension === 'week' ? 'weekKey' : 'monthKey'
  return model.problems.filter(r => r[field] === key)
}

export function claimsForPeriod(model, dimension, key) {
  if (!model) return []
  if (!key || key === 'all') return model.claims
  const field = dimension === 'week' ? 'weekKey' : 'monthKey'
  return model.claims.filter(r => r[field] === key)
}

/**
 * 电芯 PPM 序列（加权 PPM = 总不良 / 总投入 × 1e6）
 * @param {Object} model 解析模型
 * @param {String} base 基地过滤，'all' 为全部
 * @param {String} dimension 'week' 周度 / 'month' 月度
 */
export function ppmSeries(model, base = 'all', dimension = 'week') {
  if (!model) return []
  const keyField = dimension === 'month' ? 'monthKey' : 'weekKey'
  const labelField = dimension === 'month' ? 'monthLabel' : 'weekLabel'
  const noField = dimension === 'month' ? 'monthNo' : 'weekNo'
  const byPeriod = new Map()
  for (const r of model.cellSummary) {
    if (base !== 'all' && r.base !== base) continue
    const key = r[keyField]
    if (!key) continue
    const cur = byPeriod.get(key) || { key, label: r[labelField], no: r[noField], qty: 0, input: 0, judged: 0, pass: 0 }
    cur.qty += r.qty
    cur.input += r.input
    cur.judged += 1
    if (/合格/.test(r.pass) && !/不合格/.test(r.pass)) cur.pass += 1
    byPeriod.set(key, cur)
  }
  return [...byPeriod.values()].sort((a, b) => String(a.key).localeCompare(String(b.key))).map(p => ({
    ...p,
    ppm: p.input ? +(p.qty / p.input * 1e6).toFixed(1) : 0,
    passRate: p.judged ? Math.round(p.pass / p.judged * 100) : 0,
  }))
}

/** 全量不良按周期序列（电芯汇总 + 其他汇总矩阵），供趋势图用 */
export function volumeSeries(model, dimension = 'week') {
  if (!model) return []
  const periods = dimension === 'week' ? model.weeks : model.months
  return periods.map(p => ({
    key: p.key, label: p.label, no: p.no,
    qty: p.volume?.totalQty || 0,
    input: p.volume?.totalInput || 0,
    ppm: p.volume?.ppm || 0,
    yieldRate: p.volume?.yieldRate || 0,
  }))
}

/* ============================================================
 * 专题视图（车间 / 电芯 / 追溯）数据工具
 * 全部从解析模型推导，不依赖任何写死的车间、型号、基地名单
 * ============================================================ */

/** 某车间的良率 / 不良数 / 上线数推移（含目标线），周度或月度 */
export function workshopYieldSeries(model, workshop, dimension = 'week', periodKey = 'all') {
  const matrix = model?.matrix
  if (!matrix?.weeks?.length || !workshop) return []
  const pick = metric => {
    const m = (matrix.metrics || []).find(x => metric.some(k => x.includes(k)))
    return m || null
  }
  const badMetric = pick(['上线不良数', '不良数'])
  const inputMetric = pick(['物料上线数', '上线数'])
  const yieldMetric = pick(['实际良率'])
  const targetMetric = pick(['目标良率'])
  // all：汇总所有车间的数据（不良数/投入数相加，良率与目标按车间平均）
  const isAll = workshop === 'all'
  const allWorkshops = isAll ? Object.keys(matrix.data || {}) : []
  const get = (metric, c) => {
    if (!metric) return 0
    if (!isAll) return +(matrix.data?.[workshop]?.[metric]?.[c.key] || 0)
    if (!yieldMetric || metric === badMetric || metric === inputMetric) {
      return allWorkshops.reduce((s, w) => s + (+(matrix.data?.[w]?.[metric]?.[c.key] || 0)), 0)
    }
    // 良率/目标良率：对所有车间取平均
    const vals = allWorkshops.map(w => +(matrix.data?.[w]?.[metric]?.[c.key] || 0)).filter(v => v > 0)
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0
  }
  const buckets = new Map()
  for (const c of matrix.weeks) {
    const key = dimension === 'month' ? c.monthKey : c.key
    if (!key || (periodKey !== 'all' && key !== periodKey)) continue
    const b = buckets.get(key) || {
      key, label: dimension === 'month' ? c.monthLabel : c.label, no: dimension === 'month' ? c.monthNo : c.no,
      qty: 0, input: 0, yieldSum: 0, targetSum: 0, n: 0,
    }
    b.qty += get(badMetric, c)
    b.input += get(inputMetric, c)
    b.yieldSum += get(yieldMetric, c)
    b.targetSum += get(targetMetric, c)
    b.n += 1
    buckets.set(key, b)
  }
  return [...buckets.values()].sort((a, b) => String(a.key).localeCompare(String(b.key))).map(b => ({
    key: b.key, label: b.label,
    qty: b.qty,
    input: b.input,
    yieldRate: b.yieldSum ? +(b.yieldSum / b.n * 100).toFixed(3) : 0,
    targetRate: b.targetSum ? +(b.targetSum / b.n * 100).toFixed(2) : 0,
  }))
}

/** 电芯型号 × 基地 × 车间的动态选项（原型 5 个 tab 的数据驱动版） */
export function cellModelOptions(model) {
  if (!model?.cellSummary?.length) return []
  const map = new Map()
  for (const r of model.cellSummary) {
    const modelNo = text(r.cellModel)
    const base = text(r.base)
    const workshop = text(r.workshop)
    if (!modelNo && !base) continue
    const key = [modelNo, base, workshop].filter(Boolean).join('|')
    if (!map.has(key)) {
      map.set(key, {
        key,
        cellModel: modelNo,
        base,
        workshop,
        label: [modelNo, [base, workshop].filter(Boolean).join('/')].filter(Boolean).join(' · '),
      })
    }
  }
  return [...map.values()].sort((a, b) => a.label.localeCompare(b.label, 'zh-CN', { numeric: true }))
}

/** 各基地/车间 PPM 达标看板；按选定周期聚合，而不是取某一行
 *  - 周度：汇总该周内所有型号/基地行
 *  - 月度：汇总该月内所有周次、型号、基地行
 *  - 全部：汇总整个周期
 */
export function cellBaseBoard(model, dimension = 'week', periodKey = 'all', option = null) {
  if (!model?.cellSummary?.length) return []
  const field = dimension === 'month' ? 'monthKey' : 'weekKey'
  const labelField = dimension === 'month' ? 'monthLabel' : 'weekLabel'
  const periodText = periodKey === 'all'
    ? (dimension === 'month' ? '全部月份' : '全部周次')
    : ''
  const buckets = new Map()
  for (const r of model.cellSummary) {
    if (periodKey !== 'all' && r[field] !== periodKey) continue
    if (option?.cellModel && r.cellModel !== option.cellModel) continue
    if (option?.base && r.base !== option.base) continue
    if (option?.workshop && r.workshop !== option.workshop) continue
    const key = [r.base, r.workshop].filter(Boolean).join(' · ') || '未填写'
    const cur = buckets.get(key) || {
      key, name: key, periodLabel: periodText || r[labelField],
      qty: 0, input: 0, judged: 0, passCount: 0,
      base: r.base, workshop: r.workshop, cellModel: r.cellModel,
    }
    cur.qty += r.qty || 0
    cur.input += r.input || 0
    cur.judged += 1
    if (/合格/.test(r.pass || '') && !/不合格/.test(r.pass || '')) cur.passCount += 1
    buckets.set(key, cur)
  }
  return [...buckets.values()]
    .map(b => ({
      ...b,
      ppm: b.input ? +(b.qty / b.input * 1e6).toFixed(1) : 0,
      passRate: b.judged ? Math.round(b.passCount / b.judged * 100) : 0,
    }))
    .sort((a, b) => b.ppm - a.ppm)
}

/** 供应商闭环率分布（按 TOP 问题台账记录聚合） */
export function supplierCloseDist(records = []) {
  const by = new Map()
  for (const r of records) {
    const s = text(r.supplier)
    if (!s || s === '未填写') continue
    const cur = by.get(s) || { name: s, total: 0, done: 0, qty: 0 }
    cur.total += 1
    cur.qty += r.qty || 0
    if (/已完成|已关闭|已赔付/.test(text(r.status))) cur.done += 1
    by.set(s, cur)
  }
  return [...by.values()]
    .map(v => ({ ...v, rate: v.total ? Math.round(v.done / v.total * 100) : 0 }))
    .sort((a, b) => a.rate - b.rate || b.total - a.total)
}

/** 高风险问题：未闭环 + 进度低 + 不良数大，动态排序不写死风险名单 */
export function riskRecords(records = [], limit = 5) {
  return records
    .filter(r => !/已完成|已关闭|已赔付/.test(text(r.status)))
    .map(r => ({ ...r, open: true, riskScore: (1 - (r.progress || 0)) * 60 + Math.min(r.qty || 0, 100) * 0.4 }))
    .sort((a, b) => b.riskScore - a.riskScore)
    .slice(0, limit)
}

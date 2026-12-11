/**
 * ============================================================
 * 不合格品评审单明细解析器（数据驱动）
 * ============================================================
 * 数据来源：public/data/不合格品评审单明细.json → sheets[0]「评审单明细台账」
 *
 * 合并单元格处理：
 *   Excel 中同一张评审单可能跨多行——序号/周度/车间/线体/等级/问题标题
 *   等「问题级」字段纵向合并，而原因分析/评审意见/处理措施等为每条明细
 *   各自不同。JSON 中合并值会被复制到每一行，若按行统计会重复计数。
 *   因此优先按 sheet.merges 中【序号列】的纵向合并区间还原分组，
 *   再退化为按序号值分组，最终降级为逐行；每个评审单下挂 N 条明细。
 *
 * 周期：周度取「周度」列（W46 等）；月度用 ISO 周历推导（周周四所在月），
 *   基准年份从「发生时间」Excel 序列号的众数年份动态识别。
 */

import { attachRich, runsByLines } from './richText.js'
import { pad2, text, norm, toNum } from './parseBase.js'
import { normalizeWeek } from './weekKey.js'
const validText = v => {
  const s = text(v)
  if (!s) return ''
  if (/^#(VALUE|N\/A|REF|DIV\/0|NAME|NUM|NULL)!?$/i.test(s)) return ''
  if (/^(null|undefined|nan|—|-)$/i.test(s)) return ''
  return s
}

/* 列语义别名：仅用于识别列，不限制枚举取值（新增车间/等级/类型自动纳入） */
const COLUMNS = {
  seq: ['序号', '评审单号', '编号', 'no'],
  week: ['周度', '周次', '统计周次', '统计周', '周期'],
  workshop: ['车间', '所属车间', '使用车间', '工序'],
  line: ['线体', '线别', '产线'],
  level: ['等级', '严重等级', '评审等级'],
  type: ['不良类型', '缺陷类型', '问题类别'],
  title: ['问题标题', '标题', '问题点'],
  owner: ['责任人', '负责人', '主责人'],
  date: ['发生时间', '发生日期', '发现日期', '日期'],
  status: ['处理状态', '闭环状态', '状态'],
  qty: ['涉及数量', '数量', '件数'],
  scrap: ['报废支数', '报废数量', '报废数'],
  handle: ['处理方式', '处置方式'],
  hours: ['关闭时效(h)', '关闭时效', '处理时效'],
  timing: ['时效分档', '时效区间'],
  description: ['问题描述', '异常描述', '描述'],
  cause: ['原因分析', '根因分析', '原因'],
  opinion: ['评审意见', '评审结论', '意见'],
  action: ['处理措施', '整改措施', '措施'],
  follow: ['是否跟进', '跟进状态'],
  remark: ['备注', '说明'],
}

/** rows 的 key 是表头文字；colMap 存表头文字，_letters 供 merges 定位列字母使用 */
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
    let score = heads.filter(h => aliases.some(a => {
      const na = norm(a)
      return na.length <= 2 ? h === na : h.includes(na)
    })).length
    if (/评审单明细/.test(s.name || '')) score += 3
    return { sheet: s, score, rows: (s.rows || []).length }
  }).filter(x => x.score > 0)
  if (!scored.length) return sheets[0]
  scored.sort((a, b) => b.score - a.score || b.rows - a.rows)
  return scored[0].sheet
}

/** 按序号列的纵向合并区间还原“评审单 → 多行明细”的分组 */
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
function weekInfo(raw, date) {
  // 源数据周度已统一为 YYYY-Wxx；裸周号回退按该行日期年份推导
  const w = normalizeWeek(raw)
  if (w) return { key: w.key, label: w.key, no: w.no, year: w.year }
  const n = +(text(raw).toUpperCase().match(/(\d{1,2})/)?.[1] || 0)
  if (!n || n > 53) return { key: '', label: '', no: 0, year: 0 }
  const year = date?.getUTCFullYear() || new Date().getFullYear()
  const key = `${year}-W${pad2(n)}`
  return { key, label: key, no: n, year }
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

/** 明细表：把多行明细的编号列表按「1. 2. 3.」拆成条目，便于弹窗逐条展示 */
function splitDetail(raw) {
  const s = validText(raw)
  if (!s) return []
  const parts = s.split(/\n+/).map(x => x.trim()).filter(Boolean)
  if (parts.length > 1) return parts.map(x => x.replace(/^\d+[.、)]\s*/, '').trim()).filter(Boolean)
  return [s.replace(/^\d+[.、)]\s*/, '').trim()].filter(Boolean)
}

export function parseReview(sheets = []) {
  const sheet = pickSheet(sheets || [])
  if (!sheet) return emptyModel()
  const headers = sheet.headers || {}
  const colMap = pickColMap(headers)
  const rows = sheet.rows || []
  const baseYear = detectBaseYear(rows, colMap.date)
  const groups = buildMergeGroups(sheet, rows, colMap)
  const reviews = []

  for (const group of groups) {
    const head = group[0]
    const get = key => validText(head[colMap[key]])
    const date = excelDate(head[colMap.date])
    const wk = weekInfo(get('week'), date)
    const mo = wk.no ? weekMonth(wk.no, wk.year || date?.getUTCFullYear() || baseYear)
      : (date ? { key: `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}`, label: `${date.getUTCMonth() + 1}月`, no: date.getUTCMonth() + 1 } : { key: '', label: '', no: 0 })
    const seq = get('seq') || String(head._row - 1)
    const details = group.map((r, i) => {
      const rec = {
        idx: i + 1,
        description: splitDetail(r[colMap.description]),
        cause: splitDetail(r[colMap.cause]),
        opinion: splitDetail(r[colMap.opinion]),
        action: splitDetail(r[colMap.action]),
        row: r._row,
      }
      attachRich(sheet, rec, r._row, colMap)
      for (const key of ['description', 'cause', 'opinion', 'action']) {
        rec[key + 'RichLines'] = runsByLines(rec[key + 'Rich'])
      }
      return rec
    })
    reviews.push(attachRich(sheet, {
      id: `NCR-${seq}`,
      seq,
      row: head._row,
      weekKey: wk.key, weekLabel: wk.label, weekNo: wk.no,
      monthKey: mo.key, monthLabel: mo.label, monthNo: mo.no,
      dateLabel: dateKey(date),
      workshop: get('workshop') || '未填写',
      line: get('line'),
      level: get('level') || '未分级',
      type: get('type') || '未分类',
      title: get('title') || '未填写标题',
      owner: get('owner'),
      status: get('status') || '未填写',
      qty: toNum(head[colMap.qty]),
      scrap: toNum(head[colMap.scrap]),
      handle: get('handle'),
      hours: toNum(head[colMap.hours]),
      timing: get('timing') || '未分档',
      follow: get('follow'),
      remark: get('remark'),
      description: splitDetail(head[colMap.description]),
      cause: splitDetail(head[colMap.cause]),
      opinion: splitDetail(head[colMap.opinion]),
      action: splitDetail(head[colMap.action]),
      details,
      rowSpan: group.length,
    }, head._row, colMap))
  }

  return {
    reviews,
    weeks: periodList(reviews, 'week'),
    months: periodList(reviews, 'month'),
    workshops: uniqSort(reviews.map(r => r.workshop)),
    levels: uniqSort(reviews.map(r => r.level)),
    types: uniqSort(reviews.map(r => r.type)),
    statuses: uniqSort(reviews.map(r => r.status)),
    baseYear,
    totalScrap: reviews.reduce((s, r) => s + r.scrap, 0),
    totalQty: reviews.reduce((s, r) => s + r.qty, 0),
  }
}

function emptyModel() {
  return {
    reviews: [], weeks: [], months: [], workshops: [], levels: [], types: [], statuses: [],
    baseYear: new Date().getFullYear(), totalScrap: 0, totalQty: 0,
  }
}
function uniqSort(list) {
  return [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }))
}
function periodList(reviews, dimension) {
  const key = dimension === 'month' ? 'monthKey' : 'weekKey'
  const label = dimension === 'month' ? 'monthLabel' : 'weekLabel'
  const no = dimension === 'month' ? 'monthNo' : 'weekNo'
  const map = new Map()
  for (const r of reviews) {
    if (!r[key]) continue
    const cur = map.get(r[key]) || { key: r[key], label: r[label], no: r[no], count: 0, scrap: 0 }
    cur.count += 1; cur.scrap += r.scrap
    map.set(r[key], cur)
  }
  return [...map.values()].sort((a, b) => a.no - b.no || a.key.localeCompare(b.key))
}

const CLOSED = /闭环|完成|关闭/
export function periodReviews(model, dimension = 'week', key = 'all') {
  if (!model?.reviews) return []
  if (key === 'all') return model.reviews
  const field = dimension === 'month' ? 'monthKey' : 'weekKey'
  return model.reviews.filter(r => r[field] === key)
}

/** 动态聚合：车间/等级/类型/状态/时效/责任人 + 趋势，全部按当前周期实时计算 */
export function statsForPeriod(model, dimension = 'week', key = 'all') {
  const list = periodReviews(model, dimension, key)
  const dist = field => {
    const m = new Map()
    for (const r of list) {
      const k = r[field] || '未填写'
      const cur = m.get(k) || { name: k, count: 0, scrap: 0, closed: 0, qty: 0 }
      cur.count += 1; cur.scrap += r.scrap; cur.qty += r.qty
      if (CLOSED.test(r.status)) cur.closed += 1
      m.set(k, cur)
    }
    return [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN', { numeric: true }))
  }
  const count = list.length
  const closed = list.filter(r => CLOSED.test(r.status)).length
  const scrap = list.reduce((s, r) => s + r.scrap, 0)
  const qty = list.reduce((s, r) => s + r.qty, 0)
  const follow = list.filter(r => /^是$/.test(r.follow)).length
  const multi = list.filter(r => r.rowSpan > 1)
  return {
    count, closed, scrap, qty, follow,
    closeRate: count ? +(closed / count * 100).toFixed(1) : 0,
    scrapRate: qty ? +(scrap / qty * 100).toFixed(1) : 0,
    avgHours: count ? +(list.reduce((s, r) => s + r.hours, 0) / count).toFixed(1) : 0,
    workshopDist: dist('workshop'), levelDist: dist('level'), typeDist: dist('type'),
    statusDist: dist('status'), timingDist: dist('timing'), ownerDist: dist('owner'),
    multiCount: multi.length,
    multiRows: multi.reduce((s, r) => s + r.rowSpan, 0),
    topWorkshop: dist('workshop')[0] || { name: '—', count: 0, scrap: 0 },
    topType: dist('type')[0] || { name: '—', count: 0 },
  }
}

/** 周期趋势：评审单数 / 报废支数 / 已闭环数 */
export function reviewTrend(model, dimension = 'week', limit = 0) {
  const periods = dimension === 'month' ? (model?.months || []) : (model?.weeks || [])
  const rows = periods.map(p => {
    const list = periodReviews(model, dimension, p.key)
    return {
      key: p.key, label: p.label,
      count: list.length,
      scrap: list.reduce((s, r) => s + r.scrap, 0),
      closed: list.filter(r => CLOSED.test(r.status)).length,
    }
  })
  return limit > 0 ? rows.slice(-limit) : rows
}

/** 按车间 × 周期统计评审单数，供趋势对比 */
export function workshopPeriodMatrix(model, dimension = 'week') {
  const periods = dimension === 'month' ? (model?.months || []) : (model?.weeks || [])
  const field = dimension === 'month' ? 'monthKey' : 'weekKey'
  return (model?.workshops || []).map(w => ({
    name: w,
    values: periods.map(p => (model.reviews || []).filter(r => r.workshop === w && r[field] === p.key).length),
  }))
}

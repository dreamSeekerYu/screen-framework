/**
 * ============================================================
 * 盲检【全量汇总】解析器（数据源：周报源数据.json）
 * ============================================================
 * 周报 sheet「2026周报原始数据」中的「十、盲检执行情况」段：
 *   - 车间维度：A1 / A2 / A3 / M5 / M6 的「参与人数 / 合格人数 / 通过率」
 *   - 合计维度：合计的「总人数 / 合格人数 / 通过率」
 *   - 列维度：CW1 ~ CW53（自然周）
 *
 * 与「盲检明细台账.json」的区别（台账使用说明·勿重复造）：
 *   - 本文件提供【全量汇总】：盲检通过率 / 盲检人数 / 未检出不良项 / 车间分布 / 达标统计
 *   - 盲检明细台账只记录逐条问题与无异常记录，仅供详情弹窗下钻，不参与汇总
 *
 * 数据质量处理：
 *   - 表中通过率列存在大量 #DIV/0!（无参与人数时），一律按 合格人数/参与人数 重算
 *   - 周度只保留合计参与人数 > 0 的周（CW44+ 全为 0，不进趋势）
 *
 * 月度口径：ISO 周历，以该周周四所在月份归属（与明细台账保持一致）
 */

import { normalizeWorkshop } from './workshop.js'

const pad2 = n => String(n).padStart(2, '0')
const text = v => (v == null ? '' : String(v).trim())

/** Excel 错误值与非数值按无效处理，返回 NaN 由调用方归零 */
function num(v) {
  if (v == null || v === '') return 0
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN
  const s = text(v)
  if (/^#/.test(s)) return NaN
  const n = Number(s.replace(/[,，\s]/g, ''))
  return Number.isFinite(n) ? n : NaN
}
const validNum = v => { const n = num(v); return Number.isNaN(n) ? 0 : n }

/** ISO 周历 → 月份（以该周周四所在月为准） */
function weekMonthInfo(weekNo, year) {
  if (!weekNo) return { key: '', label: '', no: 0 }
  const jan4 = new Date(year, 0, 4)
  const jan4Day = (jan4.getDay() + 6) % 7
  const week1Mon = new Date(year, 0, 4 - jan4Day)
  const thursday = new Date(week1Mon.getTime() + (weekNo - 1) * 7 * 86400000 + 3 * 86400000)
  return {
    key: `${thursday.getFullYear()}-${pad2(thursday.getMonth() + 1)}`,
    label: `${thursday.getMonth() + 1}月`,
    no: thursday.getMonth() + 1,
  }
}

const rate = (qualified, total) => (total > 0 ? +(qualified / total).toFixed(6) : 0)

function emptyModel() {
  return {
    weeks: [], months: [], workshops: [], year: new Date().getFullYear(), source: '',
    weekMap: new Map(), monthMap: new Map(),
    total: { total: 0, qualified: 0 },
  }
}

/** 定位「十、盲检执行情况」段，返回 { start, end } */
function locateSection(rows) {
  const start = rows.findIndex(r => /盲检执行情况/.test(text(r['车间'])))
  if (start < 0) return null
  let end = rows.findIndex((r, i) => i > start + 2 && /^[一二三四五六七八九十百]+、/.test(text(r['车间'])))
  if (end < 0) end = rows.length
  return { start, end }
}

/**
 * 主解析：sheets → 全量盲检模型
 * @param {Array} sheets 周报源数据.json 的 sheets
 */
export function parseWeeklyBlind(sheets = []) {
  const sheet = (sheets || []).find(s => /周报原始数据/.test(s.name || '')) || sheets?.[0]
  if (!sheet) return emptyModel()
  const rows = sheet.rows || []
  const sec = locateSection(rows)
  if (!sec) return emptyModel()

  const yearMatch = (sheet.name || '').match(/20(\d{2})/)
  const year = yearMatch ? 2000 + +yearMatch[1] : new Date().getFullYear()
  const headers = sheet.headers || {}
  const weekHeaders = Object.values(headers).filter(h => /^CW\d{1,2}$/.test(text(h)))

  // 指标表：车间|指标 → { 周次: 数值 }；车间用「参与人数」，合计用「总人数」
  const metricMap = new Map()
  for (let i = sec.start + 1; i < sec.end; i++) {
    const r = rows[i]
    const workshop = normalizeWorkshop(r['车间'])
    const metric = text(r['/'])
    if (!workshop || workshop === '车间' || !/^(参与人数|总人数|合格人数)$/.test(metric)) continue
    const vals = {}
    for (const head of weekHeaders) vals[head] = num(r[head])
    metricMap.set(`${workshop}|${metric}`, vals)
  }

  const workshops = [...new Set([...metricMap.keys()]
    .map(k => k.split('|')[0])
    .filter(w => w && w !== '合计'))]
    .sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }))

  const get = (workshop, metric) => metricMap.get(`${workshop}|${metric}`) || {}
  const val = (workshop, metric, head) => validNum(get(workshop, metric)[head])

  // 周度：只保留合计实际有盲检人数的周
  const weeks = []
  for (let n = 1; n <= 53; n++) {
    const head = weekHeaders.find(h => new RegExp(`^CW0*${n}$`).test(text(h)))
    if (!head) continue
    const total = val('合计', '总人数', head) || workshops.reduce((s, w) => s + val(w, '参与人数', head), 0)
    if (!total) continue
    const qualified = val('合计', '合格人数', head) || workshops.reduce((s, w) => s + val(w, '合格人数', head), 0)
    const mo = weekMonthInfo(n, year)
    weeks.push({
      key: `W${pad2(n)}`, label: `W${n}`, no: n,
      monthKey: mo.key, monthLabel: mo.label, monthNo: mo.no,
      total, qualified, missed: Math.max(0, total - qualified), rate: rate(qualified, total),
      workshops: workshops.map(w => {
        const t = val(w, '参与人数', head)
        const q = val(w, '合格人数', head)
        return { name: w, total: t, qualified: q, missed: Math.max(0, t - q), rate: rate(q, t) }
      }),
    })
  }
  weeks.sort((a, b) => a.no - b.no)

  // 月度：按 ISO 周历把周度数据聚合到月份
  const monthsMap = new Map()
  for (const w of weeks) {
    const m = monthsMap.get(w.monthKey) || {
      key: w.monthKey, label: w.monthLabel, no: w.monthNo,
      total: 0, qualified: 0, weeks: [], workshopsMap: new Map(),
    }
    m.total += w.total
    m.qualified += w.qualified
    m.weeks.push(w.key)
    for (const ws of w.workshops) {
      const cur = m.workshopsMap.get(ws.name) || { name: ws.name, total: 0, qualified: 0 }
      cur.total += ws.total
      cur.qualified += ws.qualified
      m.workshopsMap.set(ws.name, cur)
    }
    monthsMap.set(w.monthKey, m)
  }
  const months = [...monthsMap.values()]
    .map(m => ({
      key: m.key, label: m.label, no: m.no,
      total: m.total, qualified: m.qualified,
      missed: Math.max(0, m.total - m.qualified), rate: rate(m.qualified, m.total), weeks: m.weeks,
      workshops: [...m.workshopsMap.values()]
        .map(ws => ({ ...ws, missed: Math.max(0, ws.total - ws.qualified), rate: rate(ws.qualified, ws.total) })),
    }))
    .sort((a, b) => a.key.localeCompare(b.key))

  return {
    weeks, months, workshops, year, source: sheet.name,
    weekMap: new Map(weeks.map(w => [w.key, w])),
    monthMap: new Map(months.map(m => [m.key, m])),
    total: {
      total: weeks.reduce((s, w) => s + w.total, 0),
      qualified: weeks.reduce((s, w) => s + w.qualified, 0),
    },
  }
}

export function weeklyBlindPeriods(model, dimension = 'week') {
  return dimension === 'month' ? (model?.months || []) : (model?.weeks || [])
}

/** 指定周期的汇总；key='all' 表示全部周期重新聚合 */
export function weeklyBlindStats(model, dimension = 'week', key = 'all') {
  const list = weeklyBlindPeriods(model, dimension)
  const target = key === 'all' ? list : list.filter(p => p.key === key)
  const sum = target.reduce((acc, p) => {
    acc.total += p.total
    acc.qualified += p.qualified
    for (const ws of p.workshops || []) {
      const cur = acc.workshopMap.get(ws.name) || { name: ws.name, total: 0, qualified: 0 }
      cur.total += ws.total
      cur.qualified += ws.qualified
      acc.workshopMap.set(ws.name, cur)
    }
    return acc
  }, { total: 0, qualified: 0, workshopMap: new Map() })

  const workshopDist = [...sum.workshopMap.values()]
    .map(ws => ({ ...ws, missed: Math.max(0, ws.total - ws.qualified), rate: rate(ws.qualified, ws.total) }))
    .filter(ws => ws.total > 0)
    .sort((a, b) => b.missed - a.missed || b.total - a.total || a.name.localeCompare(b.name, 'zh-CN', { numeric: true }))

  const idx = list.findIndex(p => p.key === key)
  const prev = key !== 'all' && idx > 0 ? list[idx - 1] : null

  return {
    total: sum.total,
    qualified: sum.qualified,
    missed: Math.max(0, sum.total - sum.qualified),
    rate: rate(sum.qualified, sum.total),
    periods: target.length,
    workshopDist,
    topWorkshop: [...workshopDist].sort((a, b) => b.total - a.total)[0] || null,
    worstWorkshop: [...workshopDist].sort((a, b) => a.rate - b.rate)[0] || null,
    bestWorkshop: [...workshopDist].sort((a, b) => b.rate - a.rate)[0] || null,
    prev: prev ? {
      key: prev.key, label: prev.label, total: prev.total, qualified: prev.qualified, rate: prev.rate,
    } : null,
  }
}

/** 趋势：盲检人数 / 合格人数 / 未检出不良项 / 通过率 */
export function weeklyBlindTrend(model, dimension = 'week') {
  return weeklyBlindPeriods(model, dimension).map(p => ({
    key: p.key, label: p.label, total: p.total, qualified: p.qualified,
    missed: p.missed, rate: p.rate,
  }))
}

/** 车间 × 周期矩阵：用于车间通过率趋势 / 人数对比 */
export function weeklyBlindWorkshopMatrix(model, dimension = 'week', field = 'rate') {
  const periods = weeklyBlindPeriods(model, dimension)
  return (model?.workshops || []).map(name => ({
    name,
    values: periods.map(p => p.workshops?.find(ws => ws.name === name)?.[field] ?? 0),
  }))
}

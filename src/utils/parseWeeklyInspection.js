/**
 * ============================================================
 * 一次交检【全量汇总】解析器（数据源：周报源数据.json）
 * ============================================================
 * 周报 sheet「2026周报原始数据」中的「八、一次交检率」段：
 *   - 车间维度：A1 / A2 / A3 / M5 / M6 的「检验数 / 合格数 / 合格率」
 *   - 合计维度：合计的「检验数 / 合格数 / 合格率」
 *   - 列维度：CW1 ~ CW53（自然周），数值为当周累计
 *
 * 与「一次交检.json」的区别：
 *   - 本文件提供【全量交检表现】（检验量、合格量、合格率）
 *   - 一次交检.json 只记录【重要问题 TOP 明细】，不能用于计算整体合格率
 *
 * 月度口径：ISO 周历，以该周周四所在月份归属（与 TOP 明细保持一致）
 */

import { normalizeWorkshop } from './workshop.js'

const pad2 = n => String(n).padStart(2, '0')
const text = v => (v == null ? '' : String(v).trim())

/** Excel 错误值（#DIV/0! 等）与非数值一律按 0 处理 */
function num(v) {
  if (v == null || v === '') return 0
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  const s = text(v)
  if (/^#/.test(s)) return 0
  const n = Number(s.replace(/[,，\s]/g, ''))
  return Number.isFinite(n) ? n : 0
}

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

function rate(pass, inspections) {
  return inspections > 0 ? +(pass / inspections).toFixed(6) : 0
}

function emptyModel() {
  return {
    weeks: [], months: [], workshops: [],
    weekMap: new Map(), monthMap: new Map(),
    year: new Date().getFullYear(), source: '',
  }
}

/** 定位「八、一次交检率」段，返回 { start, end }（end 为下一章节起始行） */
function locateSection(rows) {
  const start = rows.findIndex(r => /一次交检率/.test(text(r['车间'])))
  if (start < 0) return null
  let end = rows.findIndex((r, i) => i > start + 2 && /^[九十百]、/.test(text(r['车间'])))
  if (end < 0) end = rows.length
  return { start, end }
}

/**
 * 主解析：sheets → 全量交检模型
 * @param {Array} sheets 周报源数据.json 的 sheets
 */
export function parseWeeklyInspection(sheets = []) {
  const sheet = sheets.find(s => /周报原始数据/.test(s.name || '')) || sheets[0]
  if (!sheet) return emptyModel()
  const rows = sheet.rows || []
  const sec = locateSection(rows)
  if (!sec) return emptyModel()

  const yearMatch = (sheet.name || '').match(/20(\d{2})/)
  const year = yearMatch ? 2000 + +yearMatch[1] : new Date().getFullYear()
  const headers = sheet.headers || {}

  // 指标表：车间|指标 → { 周次: 数值 }
  const metricMap = new Map()
  for (let i = sec.start + 1; i < sec.end; i++) {
    const r = rows[i]
    const workshop = normalizeWorkshop(r['车间'])
    const metric = text(r['/'])
    if (!workshop || workshop === '车间' || !/^(检验数|合格数|合格率)$/.test(metric)) continue
    const vals = {}
    for (const head of Object.values(headers)) {
      const m = /^CW(\d{1,2})$/.exec(text(head))
      if (m) vals[+m[1]] = num(r[head])
    }
    metricMap.set(`${workshop}|${metric}`, vals)
  }

  const workshops = [...new Set([...metricMap.keys()]
    .map(k => k.split('|')[0])
    .filter(w => w && w !== '合计'))]
    .sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }))

  const val = (workshop, metric, n) => num(metricMap.get(`${workshop}|${metric}`)?.[n])

  // 周度：只保留实际有检验量的周（CW44+ 多为 0 / #DIV/0!，不应出现在趋势里）
  const weeks = []
  for (let n = 1; n <= 53; n++) {
    const inspections = val('合计', '检验数', n)
    const pass = val('合计', '合格数', n)
    if (!inspections) continue
    const mo = weekMonthInfo(n, year)
    weeks.push({
      key: `W${pad2(n)}`, label: `W${n}`, no: n,
      monthKey: mo.key, monthLabel: mo.label,
      inspections, pass, fail: Math.max(0, inspections - pass),
      rate: rate(pass, inspections),
      workshops: workshops.map(w => {
        const i = val(w, '检验数', n)
        const p = val(w, '合格数', n)
        return { name: w, inspections: i, pass: p, fail: Math.max(0, i - p), rate: rate(p, i) }
      }),
    })
  }
  weeks.sort((a, b) => a.no - b.no)

  // 月度：按 ISO 周历把周度数据聚合到月份
  const monthsMap = new Map()
  for (const w of weeks) {
    const m = monthsMap.get(w.monthKey) || {
      key: w.monthKey, label: w.monthLabel, no: w.monthNo,
      inspections: 0, pass: 0, fail: 0, weeks: [], workshopsMap: new Map(),
    }
    m.inspections += w.inspections
    m.pass += w.pass
    m.fail += w.fail
    m.weeks.push(w.key)
    for (const ws of w.workshops) {
      const cur = m.workshopsMap.get(ws.name) || { name: ws.name, inspections: 0, pass: 0, fail: 0 }
      cur.inspections += ws.inspections
      cur.pass += ws.pass
      cur.fail += ws.fail
      m.workshopsMap.set(ws.name, cur)
    }
    monthsMap.set(w.monthKey, m)
  }
  const months = [...monthsMap.values()]
    .map(m => ({
      key: m.key, label: m.label, no: m.no,
      inspections: m.inspections, pass: m.pass, fail: m.fail,
      rate: rate(m.pass, m.inspections), weeks: m.weeks,
      workshops: [...m.workshopsMap.values()].map(ws => ({ ...ws, rate: rate(ws.pass, ws.inspections) })),
    }))
    .sort((a, b) => a.key.localeCompare(b.key))

  return {
    weeks, months, workshops, year,
    weekMap: new Map(weeks.map(w => [w.key, w])),
    monthMap: new Map(months.map(m => [m.key, m])),
    source: sheet.name,
    total: {
      inspections: weeks.reduce((s, w) => s + w.inspections, 0),
      pass: weeks.reduce((s, w) => s + w.pass, 0),
    },
  }
}

export function weeklyPeriods(model, dimension = 'week') {
  return dimension === 'month' ? (model?.months || []) : (model?.weeks || [])
}

/** 指定周期的汇总；key='all' 表示全部周期重新聚合 */
export function weeklyStats(model, dimension = 'week', key = 'all') {
  const list = weeklyPeriods(model, dimension)
  const target = key === 'all' ? list : list.filter(p => p.key === key)
  const sum = target.reduce((acc, p) => {
    acc.inspections += p.inspections
    acc.pass += p.pass
    acc.fail += p.fail
    for (const ws of p.workshops || []) {
      const cur = acc.workshopMap.get(ws.name) || { name: ws.name, inspections: 0, pass: 0, fail: 0 }
      cur.inspections += ws.inspections
      cur.pass += ws.pass
      cur.fail += ws.fail
      acc.workshopMap.set(ws.name, cur)
    }
    return acc
  }, { inspections: 0, pass: 0, fail: 0, workshopMap: new Map() })

  const workshopDist = [...sum.workshopMap.values()]
    .map(ws => ({ ...ws, rate: rate(ws.pass, ws.inspections) }))
    .filter(ws => ws.inspections > 0)
    .sort((a, b) => b.inspections - a.inspections)

  const idx = list.findIndex(p => p.key === key)
  const prev = key !== 'all' && idx > 0 ? list[idx - 1] : null

  return {
    inspections: sum.inspections,
    pass: sum.pass,
    fail: sum.fail,
    rate: rate(sum.pass, sum.inspections),
    periods: target.length,
    workshopDist,
    bestWorkshop: [...workshopDist].sort((a, b) => b.rate - a.rate)[0] || null,
    worstWorkshop: [...workshopDist].sort((a, b) => a.rate - b.rate)[0] || null,
    prev: prev ? {
      key: prev.key, label: prev.label,
      inspections: prev.inspections, pass: prev.pass, fail: prev.fail, rate: prev.rate,
    } : null,
  }
}

/** 趋势：检验数 / 合格数 / 不良数 / 合格率 */
export function weeklyTrend(model, dimension = 'week') {
  return weeklyPeriods(model, dimension).map(p => ({
    key: p.key, label: p.label,
    inspections: p.inspections, pass: p.pass, fail: p.fail, rate: p.rate,
  }))
}

/** 车间 × 周期矩阵：用于车间对比与合格率热力 */
export function weeklyWorkshopMatrix(model, dimension = 'week', field = 'rate') {
  const periods = weeklyPeriods(model, dimension)
  return (model?.workshops || []).map(name => ({
    name,
    values: periods.map(p => p.workshops?.find(ws => ws.name === name)?.[field] ?? 0),
  }))
}

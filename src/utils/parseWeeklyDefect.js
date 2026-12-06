/**
 * ============================================================
 * 不合格品【全量汇总】解析器（数据源：周报源数据.json）
 * ============================================================
 * 周报 sheet「2026周报原始数据」中的「十二、不合格品开单数量」段：
 *   - 车间维度：A1 / A2 / A3 / M5 / M6 的「开单数 / 关闭数 / 关闭率」
 *   - 合计维度：合计的「开单数 / 关闭数 / 关闭率」
 *   - 列维度：CW1 ~ CW53（自然周）
 *
 * 与「不合格品评审单明细.json」的区别：
 *   - 本文件提供【全量开单汇总】（开单数 / 关闭数 / 关闭率）
 *   - 评审单明细只记录【重要问题 TOP 明细】，不能用于计算整体关闭率
 *
 * 数据质量处理：
 *   - 合计行个别周为 #REF!（如 CW40），按「各车间求和」回填，避免全量漏数
 *   - 关闭率一律由 closed/opened 重算，不取表中的 #DIV/0! 错误值
 *
 * 月度口径：ISO 周历，以该周周四所在月份归属（与 TOP 明细保持一致）
 */

import { normalizeWorkshop } from './workshop.js'

const pad2 = n => String(n).padStart(2, '0')
const text = v => (v == null ? '' : String(v).trim())

/** Excel 错误值（#REF! / #DIV/0! 等）与非数值一律按无效处理，返回 NaN 由调用方回填 */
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

const rate = (closed, opened) => (opened > 0 ? +(closed / opened).toFixed(6) : 0)

function emptyModel() {
  return {
    weeks: [], months: [], workshops: [], year: new Date().getFullYear(), source: '',
    weekMap: new Map(), monthMap: new Map(),
    fixedCells: [], total: { opened: 0, closed: 0 },
  }
}

/** 定位「十二、不合格品开单数量」段，返回 { start, end } */
function locateSection(rows) {
  const start = rows.findIndex(r => /不合格品开单数量/.test(text(r['车间'])))
  if (start < 0) return null
  let end = rows.findIndex((r, i) => i > start + 2 && /^[一二三四五六七八九十百]+、/.test(text(r['车间'])))
  if (end < 0) end = rows.length
  return { start, end }
}

/**
 * 主解析：sheets → 全量不合格品开单模型
 * @param {Array} sheets 周报源数据.json 的 sheets
 */
export function parseWeeklyDefect(sheets = []) {
  const sheet = (sheets || []).find(s => /周报原始数据/.test(s.name || '')) || sheets?.[0]
  if (!sheet) return emptyModel()
  const rows = sheet.rows || []
  const sec = locateSection(rows)
  if (!sec) return emptyModel()

  const yearMatch = (sheet.name || '').match(/20(\d{2})/)
  const year = yearMatch ? 2000 + +yearMatch[1] : new Date().getFullYear()
  const headers = sheet.headers || {}
  const weekHeaders = Object.values(headers).filter(h => /^CW\d{1,2}$/.test(text(h)))

  // 指标表：车间|指标 → { 周次: 数值 }
  const metricMap = new Map()
  for (let i = sec.start + 1; i < sec.end; i++) {
    const r = rows[i]
    const workshop = normalizeWorkshop(r['车间'])
    const metric = text(r['/'])
    if (!workshop || workshop === '车间' || !/^(开单数|关闭数)$/.test(metric)) continue
    const vals = {}
    for (const head of weekHeaders) vals[head] = num(r[head])
    metricMap.set(`${workshop}|${metric}`, vals)
  }

  const workshops = [...new Set([...metricMap.keys()]
    .map(k => k.split('|')[0])
    .filter(w => w && w !== '合计'))]
    .sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }))

  const get = (workshop, metric) => metricMap.get(`${workshop}|${metric}`) || {}
  const sumWorkshops = (metric, head) => workshops.reduce((s, w) => s + validNum(get(w, metric)[head]), 0)

  // 合计行 #REF! 等错误值：用各车间求和回填，并记录修复位置
  const fixedCells = []
  for (const metric of ['开单数', '关闭数']) {
    const totalVals = get('合计', metric)
    for (const head of weekHeaders) {
      if (Number.isNaN(totalVals[head])) {
        const fixed = sumWorkshops(metric, head)
        totalVals[head] = fixed
        fixedCells.push({ week: head, metric, value: fixed })
      }
    }
  }

  const val = (workshop, metric, head) => validNum(get(workshop, metric)[head])

  // 周度：只保留合计实际有开单数的周（CW44+ 全为 0，不应出现在趋势里）
  const weeks = []
  for (let n = 1; n <= 53; n++) {
    const head = weekHeaders.find(h => new RegExp(`^CW0*${n}$`).test(text(h)))
    if (!head) continue
    const opened = val('合计', '开单数', head)
    if (!opened) continue
    const closed = val('合计', '关闭数', head)
    const mo = weekMonthInfo(n, year)
    weeks.push({
      key: `W${pad2(n)}`, label: `W${n}`, no: n,
      monthKey: mo.key, monthLabel: mo.label,
      opened, closed, rate: rate(closed, opened),
      workshops: workshops.map(w => {
        const o = val(w, '开单数', head)
        const c = val(w, '关闭数', head)
        return { name: w, opened: o, closed: c, rate: rate(c, o) }
      }),
    })
  }
  weeks.sort((a, b) => a.no - b.no)

  // 月度：按 ISO 周历把周度数据聚合到月份
  const monthsMap = new Map()
  for (const w of weeks) {
    const m = monthsMap.get(w.monthKey) || {
      key: w.monthKey, label: w.monthLabel, no: w.monthNo,
      opened: 0, closed: 0, weeks: [], workshopsMap: new Map(),
    }
    m.opened += w.opened
    m.closed += w.closed
    m.weeks.push(w.key)
    for (const ws of w.workshops) {
      const cur = m.workshopsMap.get(ws.name) || { name: ws.name, opened: 0, closed: 0 }
      cur.opened += ws.opened
      cur.closed += ws.closed
      m.workshopsMap.set(ws.name, cur)
    }
    monthsMap.set(w.monthKey, m)
  }
  const months = [...monthsMap.values()]
    .map(m => ({
      key: m.key, label: m.label, no: m.no,
      opened: m.opened, closed: m.closed, rate: rate(m.closed, m.opened), weeks: m.weeks,
      workshops: [...m.workshopsMap.values()].map(ws => ({ ...ws, rate: rate(ws.closed, ws.opened) })),
    }))
    .sort((a, b) => a.key.localeCompare(b.key))

  return {
    weeks, months, workshops, year, source: sheet.name, fixedCells,
    weekMap: new Map(weeks.map(w => [w.key, w])),
    monthMap: new Map(months.map(m => [m.key, m])),
    total: {
      opened: weeks.reduce((s, w) => s + w.opened, 0),
      closed: weeks.reduce((s, w) => s + w.closed, 0),
    },
  }
}

export function weeklyDefectPeriods(model, dimension = 'week') {
  return dimension === 'month' ? (model?.months || []) : (model?.weeks || [])
}

/** 指定周期的汇总；key='all' 表示全部周期重新聚合 */
export function weeklyDefectStats(model, dimension = 'week', key = 'all') {
  const list = weeklyDefectPeriods(model, dimension)
  const target = key === 'all' ? list : list.filter(p => p.key === key)
  const sum = target.reduce((acc, p) => {
    acc.opened += p.opened
    acc.closed += p.closed
    for (const ws of p.workshops || []) {
      const cur = acc.workshopMap.get(ws.name) || { name: ws.name, opened: 0, closed: 0 }
      cur.opened += ws.opened
      cur.closed += ws.closed
      acc.workshopMap.set(ws.name, cur)
    }
    return acc
  }, { opened: 0, closed: 0, workshopMap: new Map() })

  const workshopDist = [...sum.workshopMap.values()]
    .map(ws => ({ ...ws, rate: rate(ws.closed, ws.opened) }))
    .filter(ws => ws.opened > 0)
    .sort((a, b) => b.opened - a.opened || a.name.localeCompare(b.name, 'zh-CN', { numeric: true }))

  const idx = list.findIndex(p => p.key === key)
  const prev = key !== 'all' && idx > 0 ? list[idx - 1] : null

  return {
    opened: sum.opened,
    closed: sum.closed,
    rate: rate(sum.closed, sum.opened),
    periods: target.length,
    workshopDist,
    topWorkshop: [...workshopDist].sort((a, b) => b.opened - a.opened)[0] || null,
    bestWorkshop: [...workshopDist].sort((a, b) => b.rate - a.rate)[0] || null,
    worstWorkshop: [...workshopDist].sort((a, b) => a.rate - b.rate)[0] || null,
    prev: prev ? {
      key: prev.key, label: prev.label, opened: prev.opened, closed: prev.closed, rate: prev.rate,
    } : null,
  }
}

/** 趋势：开单数 / 关闭数 / 关闭率 */
export function weeklyDefectTrend(model, dimension = 'week') {
  return weeklyDefectPeriods(model, dimension).map(p => ({
    key: p.key, label: p.label, opened: p.opened, closed: p.closed, rate: p.rate,
  }))
}

/** 车间 × 周期矩阵：用于车间关闭率趋势 / 开单数对比 */
export function weeklyDefectWorkshopMatrix(model, dimension = 'week', field = 'rate') {
  const periods = weeklyDefectPeriods(model, dimension)
  return (model?.workshops || []).map(name => ({
    name,
    values: periods.map(p => p.workshops?.find(ws => ws.name === name)?.[field] ?? 0),
  }))
}

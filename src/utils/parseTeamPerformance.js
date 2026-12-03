/**
 * ============================================================
 * 班组绩效 JSON 解析器（完全数据驱动）
 * ============================================================
 * 数据特点：
 *   - 两张 sheet：汇总台账（周总分 / 一票否决）、周度绩效（各考核维度得分）
 *   - 前三行是三级表头：车间 / 线体 / 班组，重复车间会占多列
 *   - 转换后的 rows 以表头文字为 key，重复列名会互相覆盖，
 *     因此必须从 cells 按「列字母」读取，才能保留全部班组列。
 *
 * 设计目标：
 *   1. sheet 数量、班组列数、车间/线体/班组取值、考核指标项全部动态识别
 *   2. 月份向下填充、周度向下填充，兼容合并单元格
 *   3. 月度与周度双层记录：月度分按当月各周得分汇总/平均生成
 *   4. 一票否决、未生产、负数、备注等脏值统一归一化
 */
import { colLetter } from './excelRef.js'
import { escapeHtml } from './html.js'

const text = v => (v == null ? '' : String(v).trim())
const pad2 = n => String(n).padStart(2, '0')

const ALIAS = {
  month: ['月份', '月', 'Month'],
  week: ['周度', '周次', '周', 'Week'],
  workshop: ['车间', '工厂', '区域'],
  line: ['线体', '线别', '产线'],
  team: ['班组', '团队', '小组'],
  remark: ['备注', '说明', '补充'],
  total: ['总得分', '总分', '合计得分', '得分合计'],
  veto: ['一票否决', '否决'],
  confirm: ['是否确认', '确认'],
}

function cellValue(sheet, ref) {
  const v = sheet?.cells?.[ref]?.value
  return v == null ? null : v
}

function colText(sheet, col, row) {
  return text(cellValue(sheet, `${colLetter(col)}${row}`))
}

function hitAlias(s, aliases) {
  const v = text(s)
  return aliases.some(a => v === a || v.includes(a))
}

function metricType(name) {
  const v = text(name)
  if (hitAlias(v, ALIAS.total)) return 'total'
  if (hitAlias(v, ALIAS.veto)) return 'veto'
  if (hitAlias(v, ALIAS.confirm)) return 'confirm'
  return 'dimension'
}

function parseMonth(raw) {
  const s = text(raw).replace(/年|\//g, '.').replace(/月/g, '')
  const m = s.match(/(\d{4})\.(\d{1,2})/)
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  if (month < 1 || month > 12) return null
  return {
    key: `${year}-${pad2(month)}`,
    label: `${year}年${month}月`,
    shortLabel: `${month}月`,
  }
}

function parseWeek(raw) {
  const s = text(raw)
  const m = s.match(/(\d+)/)
  if (!m) return null
  const no = Number(m[1])
  if (!no || no > 53) return null
  return { key: `W${pad2(no)}`, no, label: `W${no}` }
}

function numberOrNull(v) {
  if (v == null || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const s = text(v).replace(/,/g, '')
  if (!s) return null
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s)
  const m = s.match(/-?\d+(\.\d+)?/)
  return m ? Number(m[0]) : null
}

/** 得分口径：数字直接用；未生产 / "/" / "0(互抵)" 视为 0；其他文本不算分 */
function scoreOrNull(v) {
  const n = numberOrNull(v)
  if (n != null) return n
  const s = text(v)
  if (!s) return null
  if (/未生产|互抵|^\/$/.test(s)) return 0
  return null
}

function boolValue(v) {
  const s = text(v).toLowerCase()
  if (/是|yes|true|1|已确认|完成/.test(s)) return true
  if (/否|no|false|0/.test(s)) return false
  const n = numberOrNull(v)
  return n != null ? n > 0 : false
}

/** 从三级表头中定位数据区：返回月份列、周度列、指标列、备注列与班组列定义 */
function detectLayout(sheet) {
  const maxRow = sheet?.dimensions?.maxRow || sheet?.usedRange?.maxRow || 0
  const maxCol = sheet?.dimensions?.maxCol || sheet?.usedRange?.maxCol || 0
  if (maxRow < 4 || maxCol < 3) return null

  for (let r = 1; r <= Math.min(10, maxRow - 2); r += 1) {
    let monthCol = 0
    let weekCol = 0
    let metricCol = 0
    for (let c = 1; c <= maxCol; c += 1) {
      const s = colText(sheet, c, r)
      if (!monthCol && hitAlias(s, ALIAS.month)) monthCol = c
      if (!weekCol && hitAlias(s, ALIAS.week)) weekCol = c
      if (!metricCol && hitAlias(colText(sheet, c, r + 2), ALIAS.team)
        && hitAlias(colText(sheet, c, r + 1), ALIAS.line)) metricCol = c
    }
    if (!monthCol || !weekCol || !metricCol) continue

    let remarkCol = 0
    for (let c = metricCol + 1; c <= maxCol; c += 1) {
      if (hitAlias(colText(sheet, c, r), ALIAS.remark)) { remarkCol = c; break }
    }
    if (!remarkCol) remarkCol = maxCol

    const teams = []
    let lastWorkshop = ''
    let lastLine = ''
    let lastTeam = ''
    for (let c = metricCol + 1; c < remarkCol; c += 1) {
      const workshop = colText(sheet, c, r) || lastWorkshop
      const line = colText(sheet, c, r + 1) || lastLine
      const members = colText(sheet, c, r + 2) || lastTeam
      if (workshop) lastWorkshop = workshop
      if (line) lastLine = line
      if (members) lastTeam = members
      if (!workshop && !line && !members) continue
      const memberList = members.split(/\r?\n|[\/、,，]/).map(x => text(x)).filter(Boolean)
      const teamName = [workshop, line].filter(Boolean).join('-') + (members ? ` ${members.replace(/\r?\n/g, '/')}` : '')
      teams.push({
        id: `${workshop}|${line}|${members}|${colLetter(c)}`,
        col: c,
        workshop: workshop || '未分类',
        line: line || '未分类',
        members: memberList,
        name: teamName || `${colLetter(c)} 班组`,
      })
    }
    if (!teams.length) continue

    return {
      headerRow: r,
      dataStart: r + 3,
      maxRow,
      monthCol,
      weekCol,
      metricCol,
      remarkCol,
      teams,
      metricHeader: colText(sheet, metricCol, r),
      labels: {
        month: colText(sheet, monthCol, r),
        week: colText(sheet, weekCol, r),
        workshop: colText(sheet, metricCol, r),
        line: colText(sheet, metricCol, r + 1),
        team: colText(sheet, metricCol, r + 2),
        remark: colText(sheet, remarkCol, r),
      },
    }
  }
  return null
}

function uniqueList(items) {
  return [...new Set(items.map(text).filter(Boolean))]
}

function round(v) {
  return Math.round(v * 100) / 100
}

function average(values) {
  const nums = values.filter(v => typeof v === 'number' && Number.isFinite(v))
  return nums.length ? round(nums.reduce((s, v) => s + v, 0) / nums.length) : 0
}

function countBy(records, getter, weight = () => 1) {
  const m = new Map()
  for (const r of records) {
    const key = text(getter(r)) || '未分类'
    m.set(key, (m.get(key) || 0) + weight(r))
  }
  return [...m.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'zh-CN'))
}

function sortByScore(a, b) {
  return b.score - a.score || a.name.localeCompare(b.name, 'zh-CN')
}

/**
 * 聚合统计。records 可为周度记录，也可为月度记录。
 * @param {Array} records
 * @param {Object} meta 全量维度，保证零数据班组也出现
 */
export function aggregate(records = [], meta = {}) {
  const teams = meta.teams || []
  const workshops = meta.workshops || []
  const lines = meta.lines || []

  const teamMap = new Map(teams.map(t => [t.id, {
    id: t.id, name: t.name, workshop: t.workshop, line: t.line,
    count: 0, scoreSum: 0, vetoCount: 0,
  }]))
  const workshopMap = new Map(workshops.map(w => [w, { name: w, count: 0, scoreSum: 0, vetoCount: 0 }]))
  const lineMap = new Map(lines.map(l => [l, { name: l, count: 0, scoreSum: 0, vetoCount: 0 }]))
  const deductionMap = new Map()

  for (const r of records) {
    const score = typeof r.score === 'number' ? r.score : 0
    const t = teamMap.get(r.teamId) || {
      id: r.teamId, name: r.teamName || '未分类班组', workshop: r.workshop, line: r.line,
      count: 0, scoreSum: 0, vetoCount: 0,
    }
    t.count += 1; t.scoreSum += score; t.vetoCount += r.veto ? 1 : 0
    teamMap.set(r.teamId, t)

    const w = workshopMap.get(r.workshop) || { name: r.workshop, count: 0, scoreSum: 0, vetoCount: 0 }
    w.count += 1; w.scoreSum += score; w.vetoCount += r.veto ? 1 : 0
    workshopMap.set(r.workshop, w)

    const lineKey = `${r.workshop}·${r.line}`
    const l = lineMap.get(lineKey) || { name: lineKey, count: 0, scoreSum: 0, vetoCount: 0 }
    l.count += 1; l.scoreSum += score; l.vetoCount += r.veto ? 1 : 0
    lineMap.set(lineKey, l)

    for (const [name, value] of Object.entries(r.deductions || {})) {
      const n = numberOrNull(value) || 0
      if (n > 0) deductionMap.set(name, (deductionMap.get(name) || 0) + n)
    }
  }

  const teamDist = [...teamMap.values()]
    .map(t => ({
      ...t,
      score: t.count ? round(t.scoreSum / t.count) : 0,
      avgScore: t.count ? round(t.scoreSum / t.count) : 0,
    }))
    .filter(t => t.count > 0)
    .sort(sortByScore)
  const workshopDist = [...workshopMap.values()]
    .map(w => ({ ...w, avgScore: w.count ? round(w.scoreSum / w.count) : 0 }))
    .filter(w => w.count > 0)
    .sort((a, b) => b.avgScore - a.avgScore || a.name.localeCompare(b.name, 'zh-CN'))
  const lineDist = [...lineMap.values()]
    .map(l => ({ ...l, avgScore: l.count ? round(l.scoreSum / l.count) : 0 }))
    .filter(l => l.count > 0)
    .sort((a, b) => b.avgScore - a.avgScore || a.name.localeCompare(b.name, 'zh-CN'))
  const deductionDist = [...deductionMap.entries()]
    .map(([name, value]) => ({ name, value: round(value) }))
    .filter(d => d.value > 0)
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'zh-CN'))

  const scores = records.map(r => (typeof r.score === 'number' ? r.score : 0))
  const vetoCount = records.filter(r => r.veto).length
  const confirmedCount = records.filter(r => r.confirmed).length
  const cases = records
    .filter(r => r.veto || (typeof r.score === 'number' && r.score < 80))
    .map(r => {
      const topDeduction = Object.entries(r.deductions || {})
        .map(([name, value]) => ({ name, value: numberOrNull(value) || 0 }))
        .sort((a, b) => b.value - a.value)[0]
      return {
        id: r.id,
        name: r.teamName,
        workshop: r.workshop,
        line: r.line,
        score: r.score,
        veto: r.veto,
        deduction: topDeduction?.name || '',
        remark: r.remark || '',
      }
    })
    .sort((a, b) => a.score - b.score)

  return {
    recordCount: records.length,
    teamCount: teamDist.length,
    maxScore: scores.length ? Math.max(...scores) : 0,
    avgScore: average(scores),
    minScore: scores.length ? Math.min(...scores) : 0,
    badCount: scores.filter(v => v < 80).length,
    vetoCount,
    confirmedCount,
    confirmRate: records.length ? round(confirmedCount / records.length * 100) : 0,
    remarkCount: records.filter(r => r.remark).length,
    topTeam: teamDist[0] || null,
    topWorkshop: workshopDist[0] || null,
    topLine: lineDist[0] || null,
    teamDist,
    workshopDist,
    lineDist,
    deductionDist,
    cases,
  }
}

/** 主解析入口 */
export function parseTeamPerformance(rawSheets = []) {
  const weeklyMap = new Map()
  const teamsMap = new Map()
  const workshopsSet = new Set()
  const linesSet = new Set()
  const metricOrder = []
  const metricSet = new Set()
  const labels = {}
  const seenSheetNames = []
  let totalMetric = ''
  let vetoMetric = ''
  let confirmMetric = ''
  let metricMax = {}

  for (const raw of rawSheets || []) {
    const layout = detectLayout(raw)
    if (!layout) continue
    seenSheetNames.push(raw.name || '')
    Object.assign(labels, layout.labels)

    for (const t of layout.teams) {
      if (!teamsMap.has(t.id)) teamsMap.set(t.id, t)
      workshopsSet.add(t.workshop)
      linesSet.add(t.line)
    }

    const { dataStart, maxRow, monthCol, weekCol, metricCol, remarkCol, teams } = layout
    let lastMonth = null
    let lastWeek = null

    for (let r = dataStart; r <= maxRow; r += 1) {
      const monthRaw = colText(raw, monthCol, r) || (lastMonth?.raw || '')
      const weekRaw = colText(raw, weekCol, r) || (lastWeek?.raw || '')
      const metricName = colText(raw, metricCol, r)
      if (!monthRaw || !weekRaw || !metricName) continue
      const month = parseMonth(monthRaw)
      const week = parseWeek(weekRaw)
      if (!month || !week) continue
      lastMonth = { ...month, raw: monthRaw }
      lastWeek = { ...week, raw: weekRaw }

      const remark = uniqueList([colText(raw, remarkCol, r)]).join('；')
      let rowHasValue = !!remark
      for (const t of teams) {
        if (text(cellValue(raw, `${colLetter(t.col)}${r}`))) { rowHasValue = true; break }
      }
      if (!rowHasValue) continue

      const type = metricType(metricName)
      if (type === 'dimension' && !metricSet.has(metricName)) {
        metricSet.add(metricName)
        metricOrder.push(metricName)
      }
      if (type === 'total' && !totalMetric) totalMetric = metricName
      if (type === 'veto' && !vetoMetric) vetoMetric = metricName
      if (type === 'confirm' && !confirmMetric) confirmMetric = metricName

      for (const t of teams) {
        const rawValue = cellValue(raw, `${colLetter(t.col)}${r}`)
        const key = `${month.key}|${week.key}|${t.id}`
        let rec = weeklyMap.get(key)
        if (!rec) {
          rec = {
            id: key,
            teamId: t.id,
            teamName: t.name,
            workshop: t.workshop,
            line: t.line,
            members: t.members,
            monthKey: month.key,
            monthLabel: month.label,
            monthShort: month.shortLabel,
            weekKey: `${month.key}-${week.key}`,
            weekNo: week.no,
            weekLabel: `${month.shortLabel} · ${week.label}`,
            weekShort: week.label,
            metrics: {},
            deductions: {},
            remark: '',
            totalScore: null,
            veto: false,
            confirmed: false,
            sheets: [],
          }
          weeklyMap.set(key, rec)
        }
        if (!rec.sheets.includes(raw.name || '')) rec.sheets.push(raw.name || '')
        if (remark && !rec.remark.includes(remark)) {
          rec.remark = rec.remark ? `${rec.remark}；${remark}` : remark
        }

        if (type === 'total') {
          const n = scoreOrNull(rawValue)
          if (n != null) rec.totalScore = n
        } else if (type === 'veto') {
          rec.veto = boolValue(rawValue)
        } else if (type === 'confirm') {
          rec.confirmed = boolValue(rawValue)
        } else {
          rec.metrics[metricName] = rawValue
          const n = numberOrNull(rawValue)
          if (n != null) metricMax[metricName] = Math.max(metricMax[metricName] ?? n, n)
        }
      }
    }
  }

  const weeklyRecords = [...weeklyMap.values()]
    .filter(r => r.totalScore != null || Object.values(r.metrics).some(v => v != null || text(v)))
    .map(r => {
      const metricSum = metricOrder.reduce((s, m) => s + (numberOrNull(r.metrics[m]) || 0), 0)
      const rawScore = r.totalScore != null ? r.totalScore : metricSum
      const score = r.veto ? 0 : rawScore
      const deductions = {}
      for (const m of metricOrder) {
        if (/举手|加分/.test(m)) continue
        const n = numberOrNull(r.metrics[m])
        if (n == null) continue
        const d = round(Math.max(0, (metricMax[m] ?? n) - n))
        if (d > 0) deductions[m] = d
      }
      return { ...r, rawScore, score, deductions }
    })

  weeklyRecords.sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey) || a.weekNo - b.weekNo || a.teamName.localeCompare(b.teamName, 'zh-CN'))

  // 月×班组记录：按当月各周得分汇总，一票否决则月度得分清零
  const monthTeamMap = new Map()
  for (const r of weeklyRecords) {
    const key = `${r.monthKey}|${r.teamId}`
    let m = monthTeamMap.get(key)
    if (!m) {
      m = {
        id: key,
        teamId: r.teamId,
        teamName: r.teamName,
        workshop: r.workshop,
        line: r.line,
        members: r.members,
        monthKey: r.monthKey,
        monthLabel: r.monthLabel,
        weekScores: {},
        total: 0,
        weeksWithScore: 0,
        score: 0,
        veto: false,
        confirmed: false,
        remark: '',
        metrics: {},
        deductions: {},
      }
      monthTeamMap.set(key, m)
    }
    m.weekScores[r.weekShort] = r.score
    m.total = round(m.total + r.score)
    m.weeksWithScore += 1
    m.veto = m.veto || r.veto
    m.confirmed = m.confirmed || r.confirmed
    if (r.remark && !m.remark.includes(r.remark)) {
      m.remark = m.remark ? `${m.remark}；${r.remark}` : r.remark
    }
    for (const [name, value] of Object.entries(r.deductions || {})) {
      m.deductions[name] = round((m.deductions[name] || 0) + value)
    }
    for (const [name, value] of Object.entries(r.metrics || {})) {
      const n = numberOrNull(value)
      if (n != null) m.metrics[name] = round((m.metrics[name] || 0) + n)
    }
  }
  const monthlyRecords = [...monthTeamMap.values()].map(m => ({
    ...m,
    score: m.veto ? 0 : (m.weeksWithScore ? round(m.total / m.weeksWithScore) : 0),
  }))

  const meta = {
    teams: [...teamsMap.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')),
    workshops: [...workshopsSet].sort((a, b) => a.localeCompare(b, 'zh-CN')),
    lines: [...linesSet].sort((a, b) => a.localeCompare(b, 'zh-CN')),
    metricOrder,
    totalMetric,
    vetoMetric,
    confirmMetric,
    weekSlots: [...new Set(weeklyRecords.map(r => r.weekShort))].sort((a, b) =>
      Number(a.replace(/\D/g, '')) - Number(b.replace(/\D/g, ''))),
    sheets: seenSheetNames,
    labels,
  }

  const monthKeys = [...new Set(monthlyRecords.map(r => r.monthKey))].sort((a, b) => b.localeCompare(a))
  const weekKeys = [...new Set(weeklyRecords.map(r => r.weekKey))].sort((a, b) => b.localeCompare(a))
  const months = monthKeys.map(key => {
    const rs = monthlyRecords.filter(r => r.monthKey === key)
    return {
      key,
      label: rs[0]?.monthLabel || key,
      shortLabel: rs[0]?.monthShort || key,
      count: rs.length,
      stats: aggregate(rs, meta),
    }
  })
  const weeks = weekKeys.map(key => {
    const rs = weeklyRecords.filter(r => r.weekKey === key)
    return {
      key,
      label: rs[0]?.weekLabel || key,
      shortLabel: rs[0]?.weekShort || key,
      count: rs.length,
      stats: aggregate(rs, meta),
    }
  })

  return {
    meta,
    labels,
    dynamicValues: {
      workshop: meta.workshops,
      line: meta.lines,
      team: meta.teams.map(t => t.name),
      metric: [...metricOrder],
      week: meta.weekSlots,
    },
    records: weeklyRecords,
    monthRecords: monthlyRecords,
    months,
    weeks,
    overall: aggregate(weeklyRecords, meta),
    monthOverall: aggregate(monthlyRecords, meta),
    totalCount: weeklyRecords.length,
    generatedAt: '',
  }
}

export function statsForPeriod(model, dimension, key) {
  if (!model) return null
  if (!key || key === 'all') {
    return dimension === 'month' ? aggregate(model.monthRecords || [], model.meta) : aggregate(model.records || [], model.meta)
  }
  const list = dimension === 'month' ? model.months : model.weeks
  const found = list.find(p => p.key === key)
  if (found) return { ...found.stats, key: found.key, label: found.label }
  return { ...model.overall, key: 'all', label: dimension === 'month' ? '全部月份' : '全部周次' }
}

export function recordsForPeriod(model, dimension, key) {
  if (!model) return []
  if (!key || key === 'all') return dimension === 'month' ? (model.monthRecords || []) : (model.records || [])
  return (dimension === 'month' ? model.monthRecords : model.records).filter(r =>
    (dimension === 'month' ? r.monthKey : r.weekKey) === key)
}

/** 供结论条使用的安全富文本片段 */
export function safeText(v) {
  return escapeHtml(text(v))
}

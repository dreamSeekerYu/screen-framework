/**
 * 重大质量异常闭环率 - 重要问题闭环率区域解析
 * 数据源：public/data/周报源数据.json → sheet[0] 「四、重要问题闭环率」块
 */
import { loadSheet } from './dataLoader.js'
import { colToIndex, indexToCol } from './excelRef.js'
import { normalizeWeek, weekKeyOf } from './weekKey.js'

const HEADER_ROW = 59      // 2026-W01..2027-W02（含跨年列）
const WORKSHOP_BLOCK_START = 60
const TOTAL_ROW = 80       // 合计-总数
const DUE_ROW = 81         // 合计-到期闭环数量
const ACTUAL_ROW = 82      // 合计-实际关闭数量
const RATE_ROW = 83        // 合计-按期闭环率
const TARGET_ROW = 84      // 合计-目标值

// 各车间块起点（每个车间 4 行：总数/到期/实际/闭环率）
const WORKSHOPS = [
  { key: 'A1', name: 'A1集成车间', startRow: 60, color: '#1890ff' },
  { key: 'A2', name: 'A2集成车间', startRow: 64, color: '#52c41a' },
  { key: 'A3', name: 'A3集成车间', startRow: 68, color: '#faad14' },
  { key: 'M5', name: 'M5集成车间', startRow: 72, color: '#722ed1' },
  { key: 'M6', name: 'M6集成车间', startRow: 76, color: '#f5222d' },
]

function cellAt(sheet, ref) {
  // indexSheet 后 cell 可能在 cells 字典里，ref 形如 'AT80'
  const cell = sheet.cells?.[ref]
  if (cell == null) return ''
  if (typeof cell === 'object') return cell.value ?? ''
  return cell
}

// 合计行可能是公式格（Excel 缓存值在 openpyxl 重存后会丢失），此时按各车间明细行现算。
// row 为合计行号，wsRows 为各车间对应指标行。
function sumCell(sheet, col, totalRow, workshopRows) {
  const direct = toNum(cellAt(sheet, `${col}${totalRow}`))
  if (direct) return direct
  let sum = 0
  for (const r of workshopRows) sum += toNum(cellAt(sheet, `${col}${r}`))
  return sum
}

function toNum(v) {
  if (v == null || v === '') return 0
  if (typeof v === 'number') return v
  const s = String(v).trim()
  if (s === '' || s === '#DIV/0!' || s === '#N/A') return 0
  const n = Number(s.replace('%', ''))
  if (!isFinite(n)) return 0
  return s.includes('%') ? n / 100 : n
}

function toPct(v) {
  const n = toNum(v)
  return n <= 1 ? Math.round(n * 100) : Math.round(n)
}

/**
 * 解析「重要问题闭环率」块
 * @returns {Object} stats
 */
export async function parseQualityCloseRate() {
  const sheet = await loadSheet('main', 0)

  // 合计行可能是无缓存的公式格，准备各车间明细行用于现算回退
  const wsTotalRows = WORKSHOPS.map(ws => ws.startRow)
  const wsDueRows = WORKSHOPS.map(ws => ws.startRow + 1)
  const wsActualRows = WORKSHOPS.map(ws => ws.startRow + 2)

  // 1. 扫描表头行找出所有周列（主键 YYYY-Wxx，按列序即时间序）
  //    cwColMap: { weekKey: colRef }；weekOrder: 按列左→右的主键序列
  const cwColMap = {} // { '2026-W43': 'AT' }
  const weekOrder = []
  for (let col = 1; col <= 80; col++) {
    const colRef = indexToCol(col)
    const ref = `${colRef}${HEADER_ROW}`
    const v = String(cellAt(sheet, ref) || '').trim()
    const key = weekKeyOf(v)
    if (key) {
      cwColMap[key] = colRef
      weekOrder.push(key)
    }
  }

  // 2. 找出最近一个有数据的周：合计行 总数 > 0（按列序，跨年不回绕）
  const validKeys = weekOrder.filter((key) => {
    const col = cwColMap[key]
    return sumCell(sheet, col, TOTAL_ROW, wsTotalRows) > 0
  })
  const currentKey = validKeys[validKeys.length - 1] || ''
  const currentIdx = validKeys.indexOf(currentKey)
  const lastKey = currentIdx > 0 ? validKeys[currentIdx - 1] : ''
  // 连续按期闭环周数：从当前周往前数，闭环率=1 的连续周
  let consecutiveWeeks = 0
  const curOrderIdx = weekOrder.indexOf(currentKey)
  for (let i = curOrderIdx; i >= 0; i--) {
    const key = weekOrder[i]
    const col = cwColMap[key]
    let rate = toNum(cellAt(sheet, `${col}${RATE_ROW}`))
    if (!rate) {
      const d = sumCell(sheet, col, DUE_ROW, wsDueRows)
      const a = sumCell(sheet, col, ACTUAL_ROW, wsActualRows)
      rate = d > 0 ? a / d : 0
    }
    if (rate >= 1) consecutiveWeeks++
    else break
  }
  const consecutiveStart = weekOrder[Math.max(0, curOrderIdx - consecutiveWeeks + 1)] || currentKey

  // 3. 全年有效周的累计快照：合计行 + 各车间行。
  //    源数据本身就是逐周累加的堆积数据；页面按周/月聚合后只取最近 7 个周期展示，
  //    因此这里不再截取最近 12 周，避免月度视图因数据窗口不足而只显示 3 个月。
  const trendWeeks = []
  const workshopTrend = Object.fromEntries(WORKSHOPS.map(ws => [ws.key, []]))
  for (const key of validKeys) {
    const col = cwColMap[key]
    if (!col) continue
    const w = normalizeWeek(key)
    const due = Math.round(sumCell(sheet, col, DUE_ROW, wsDueRows))
    const actual = Math.round(sumCell(sheet, col, ACTUAL_ROW, wsActualRows))
    const total = Math.round(sumCell(sheet, col, TOTAL_ROW, wsTotalRows))
    // 闭环率优先读合计行（若有缓存）；否则按实际/到期现算
    let rate = toNum(cellAt(sheet, `${col}${RATE_ROW}`))
    if (!rate && due > 0) rate = actual / due
    trendWeeks.push({
      cw: w.no,
      weekKey: key,
      year: w.year,
      label: key,          // 主键即显示标签，跨年天然可区分
      total,
      due,
      actual,
      rate: rate <= 1 ? rate * 100 : rate,
    })
    for (const ws of WORKSHOPS) {
      workshopTrend[ws.key].push({
        cw: w.no,
        weekKey: key,
        year: w.year,
        label: key,
        total: Math.round(toNum(cellAt(sheet, `${col}${ws.startRow}`))),
        due: Math.round(toNum(cellAt(sheet, `${col}${ws.startRow + 1}`))),
        actual: Math.round(toNum(cellAt(sheet, `${col}${ws.startRow + 2}`))),
      })
    }
  }

  // 4. KPI 数据
  const currentCol = cwColMap[currentKey]
  const lastCol = cwColMap[lastKey]
  const kpi = {
    consecutiveRate: toPct(cellAt(sheet, `${currentCol}${RATE_ROW}`)),
    consecutiveWeeks,
    periodRange: `${consecutiveStart}—${currentKey}`,
    cumulativeClosed: Math.round(sumCell(sheet, currentCol, ACTUAL_ROW, wsActualRows)),
    lastCumulativeClosed: lastCol ? Math.round(sumCell(sheet, lastCol, ACTUAL_ROW, wsActualRows)) : 0,
    // 本周新增 = 合计总数(curr) - 合计总数(last)
    weekNew: Math.round(sumCell(sheet, currentCol, TOTAL_ROW, wsTotalRows)) -
             (lastCol ? Math.round(sumCell(sheet, lastCol, TOTAL_ROW, wsTotalRows)) : 0),
    overdue: 0, // 到期=实际，故超期=0
  }
  // 超期数量 = max(0, due - actual)
  const currDue = Math.round(sumCell(sheet, currentCol, DUE_ROW, wsDueRows))
  const currActual = Math.round(sumCell(sheet, currentCol, ACTUAL_ROW, wsActualRows))
  kpi.overdue = Math.max(0, currDue - currActual)
  kpi.cumulativeClosed = currActual
  kpi.weekDue = currDue

  // 5. 各车间闭环达成（当前周）
  const workshops = []
  let activeWorkshops = new Set()
  let lineCount = 0 // 线体数（简化：有总数>0 即视为涉及）
  for (const ws of WORKSHOPS) {
    const col = currentCol
    const total = Math.round(toNum(cellAt(sheet, `${col}${ws.startRow}`)))
    const due = Math.round(toNum(cellAt(sheet, `${col}${ws.startRow + 1}`)))
    const actual = Math.round(toNum(cellAt(sheet, `${col}${ws.startRow + 2}`)))
    const rate = toNum(cellAt(sheet, `${col}${ws.startRow + 3}`))
    if (total > 0) {
      activeWorkshops.add(ws.key)
      lineCount++
    }
    workshops.push({
      ...ws,
      total,
      due,
      actual,
      rate: rate <= 1 ? rate * 100 : rate,
      rateText: `${Math.round(rate * 100)}%`,
    })
  }
  // 涉及范围：车间/线体
  const wsKeys = Array.from(activeWorkshops)
  const scope = {
    workshopCount: wsKeys.length,
    lineCount,
    text: wsKeys.join('/'),
  }
  // 主车间（累计最多的）
  const mainWorkshop = [...workshops].sort((a, b) => b.actual - a.actual)[0]

  return {
    currentCw: currentKey,
    lastCw: lastKey,
    currentWeekKey: currentKey,
    kpi,
    trendWeeks,
    workshopTrend,
    workshops,
    mainWorkshop,
    scope,
  }
}

/**
 * 体系变更管理（4M 变更）解析
 * 数据源：public/data/变更明细.json（Excel 转 JSON 服务导出，sheet「4M变更明细」）
 *
 * 动态解析约定：
 * - 列位不写死：按 R1 表头名称模糊匹配定位（列顺序变化 / 新增列均不影响），匹配失败回退到默认列位
 * - 数据行不写死：R2 起逐行扫描，新增行 / 修改行即时生效
 * - 周度 / 工厂 / 线体 / 变更分类 / 状态等内容全部从数据动态收集，源表出现新值自动纳入统计
 * - 变更分类支持同义归一（TYPE_MAP），未登记的新分类自动按源值原样保留
 * - 维度：周度（W周号）与月度（由 ISO 周号推算自然月）双维度统计
 */
import { loadSheet } from './dataLoader.js'
import { colLetter } from './excelRef.js'
import { attachRich } from './richText.js'

/** 明细分类 → 展示大类归一（源表手工填写存在同义/细化写法；未登记的写法自动原样保留） */
const TYPE_MAP = {
  '设备变更': '设备变更',
  '焊房振镜更换': '设备变更',
  'OCV探针更换': '设备变更',
  '物料变更': '物料变更',
  '工艺变更': '工艺变更',
  '工艺验证': '工艺变更',
  '工艺验证涂胶': '工艺变更',
  '检验方法': '检验方法',
  '检验方法变更': '检验方法',
  '测试方案': '测试方案',
  '测试方案变更': '测试方案',
  '电压范围': '参数调整',
  '电压范围变更': '参数调整',
}

/** 表头关键字 → 语义字段（模糊匹配 R1 表头，全部命中优先级从上到下） */
const HEADER_FIELDS = [
  { key: 'seq', match: ['序号'], fallback: 'A' },
  { key: 'week', match: ['周度', '周次', '周'], fallback: 'B' },
  { key: 'factory', match: ['工厂', '车间'], fallback: 'C' },
  { key: 'line', match: ['线体', '线别'], fallback: 'D' },
  { key: 'count', match: ['变更次数', '次数'], fallback: 'E' },
  { key: 'status', match: ['完成情况', '状态'], fallback: 'F' },
  { key: 'category', match: ['变更分类', '分类'], fallback: 'G' },
  { key: 'content', match: ['变更事项', '变更内容'], fallback: 'H' },
  { key: 'before', match: ['变更前'], fallback: 'I' },
  { key: 'after', match: ['变更后'], fallback: 'J' },
  { key: 'remark', match: ['备注'], fallback: 'K' },
]

function str(v) {
  if (v == null) return ''
  return String(v).trim()
}

function toNum(v) {
  const n = Number(str(v))
  return isFinite(n) ? n : 0
}

function weekNo(w) {
  const m = /W(\d+)/i.exec(str(w))
  return m ? Number(m[1]) : 0
}

/** ISO 周号 → 自然月（"2025-11"）。年份取当前年；周号明显超前于当前周时回退上一年 */
function weekToMonth(no) {
  if (!no) return ''
  const now = new Date()
  const currentIsoWeek = isoWeekOfYear(now).week
  let year = now.getFullYear()
  if (no > currentIsoWeek + 2) year -= 1
  // ISO 周 w 的周四所在月份代表该周归属（ISO 定义：周属年 = 周四所在年）
  const jan4 = new Date(year, 0, 4)
  const day = jan4.getDay() || 7
  const week1Monday = new Date(jan4)
  week1Monday.setDate(jan4.getDate() - (day - 1))
  const thursday = new Date(week1Monday)
  thursday.setDate(week1Monday.getDate() + (no - 1) * 7 + 3)
  return `${thursday.getFullYear()}-${String(thursday.getMonth() + 1).padStart(2, '0')}`
}

function isoWeekOfYear(d) {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const day = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
  return { week: Math.ceil(((date - yearStart) / 86400000 + 1) / 7), year: date.getUTCFullYear() }
}

/** 完成语义判定：包含完成/闭环等字样且无未/进行/待等否定前缀 */
function isDoneStatus(s) {
  if (!s) return true // 源表未填视为已执行（与历史口径一致）
  const neg = /未|进行中|待|暂|计划|安排/.test(s)
  const pos = /完成|闭环|已执行|已落实|OK|done/i.test(s)
  return !neg && pos
}

/** 按 R1 表头动态定位列；返回 { field -> colLetter } */
function locateColumns(cells, maxCol) {
  // 还原 R1 表头文本
  const headers = {}
  for (let c = 1; c <= maxCol; c++) {
    const letter = colLetter(c)
    const cell = cells[`${letter}1`]
    const text = cell ? (typeof cell === 'object' ? str(cell.value) : str(cell)) : ''
    if (text) headers[letter] = text
  }
  const map = {}
  HEADER_FIELDS.forEach(({ key, match, fallback }) => {
    let hit = ''
    // 精确匹配优先，其次包含匹配
    for (const [letter, text] of Object.entries(headers)) {
      if (match.some((m) => text === m)) { hit = letter; break }
    }
    if (!hit) {
      for (const [letter, text] of Object.entries(headers)) {
        if (match.some((m) => text.includes(m))) { hit = letter; break }
      }
    }
    map[key] = hit || fallback
  })
  return map
}


function buildChanges(sheet) {
  const cells = sheet.cells || {}
  const maxRow = sheet.dimensions?.maxRow || 0
  const maxCol = sheet.dimensions?.maxCol || 11
  const cols = locateColumns(cells, maxCol)
  const richMap = {}
  for (const [key, letter] of Object.entries(cols)) {
    const head = cells[`${letter}1`]
    richMap[key] = head ? str(head.value ?? head) : letter
  }
  const items = []

  for (let r = 2; r <= maxRow; r++) {
    const get = (field) => {
      const c = cells[`${cols[field]}${r}`]
      if (!c) return ''
      return typeof c === 'object' ? str(c.value) : str(c)
    }
    const content = get('content')
    if (!content) continue // 以"变更事项"非空作为有效行依据
    const category = get('category')
    const week = get('week')
    const status = get('status')
    items.push(attachRich(sheet, {
      row: r,
      seq: toNum(get('seq')) || r - 1,
      week,
      weekNo: weekNo(week),
      month: weekToMonth(weekNo(week)),
      factory: get('factory'),
      line: get('line'),
      count: toNum(get('count')) || 1,
      status,
      done: isDoneStatus(status),
      category,
      type: TYPE_MAP[category] || category || '其他',
      content: content.replace(/^W\d+\s*/, ''), // 去掉事项开头冗余的周度前缀
      before: get('before'),
      after: get('after'),
      remark: get('remark'),
    }, r, richMap))
  }

  // 维度动态收集：周度升序、月度升序、工厂字典序
  const weeks = [...new Set(items.map((it) => it.week))].filter(Boolean)
    .sort((a, b) => weekNo(a) - weekNo(b))
  const months = [...new Set(items.map((it) => it.month))].filter(Boolean).sort()
  const factories = [...new Set(items.map((it) => it.factory))].filter(Boolean).sort()

  // 分类动态收集：归一后按累计变更次数降序（新分类自动纳入）
  const typeCountAll = {}
  items.forEach((it) => { typeCountAll[it.type] = (typeCountAll[it.type] || 0) + it.count })
  const typeOrder = Object.entries(typeCountAll).sort((a, b) => b[1] - a[1]).map(([t]) => t)

  const latestWeek = weeks[weeks.length - 1] || ''
  const latestMonth = months[months.length - 1] || ''
  items.sort((a, b) => a.weekNo - b.weekNo || (a.factory || '').localeCompare(b.factory || '') || a.seq - b.seq)

  /** 指定范围内按工厂聚合变更次数 */
  const distByFactory = (list) => factories
    .map((f) => ({ name: f, count: list.filter((it) => it.factory === f).reduce((s, it) => s + it.count, 0) }))
    .filter((d) => d.count > 0)
    .sort((a, b) => b.count - a.count)

  /** 指定范围内按分类聚合（先按 typeOrder 稳定排序，再按范围内次数降序） */
  const distByType = (list) => typeOrder
    .map((t) => ({ name: t, count: list.filter((it) => it.type === t).reduce((s, it) => s + it.count, 0) }))
    .filter((d) => d.count > 0)
    .sort((a, b) => b.count - a.count || typeOrder.indexOf(a.name) - typeOrder.indexOf(b.name))

  // 周度趋势：每周各工厂变更次数（周数/工厂数均动态）
  const weekTrend = weeks.map((w) => {
    const wk = items.filter((it) => it.week === w)
    const byFactory = {}
    wk.forEach((it) => { if (it.factory) byFactory[it.factory] = (byFactory[it.factory] || 0) + it.count })
    return { key: w, label: w, weekNo: weekNo(w), total: Object.values(byFactory).reduce((s, n) => s + n, 0), byFactory }
  })

  // 月度趋势：每月各工厂变更次数（由周记录聚合）
  const monthTrend = months.map((m) => {
    const mk = items.filter((it) => it.month === m)
    const byFactory = {}
    mk.forEach((it) => { if (it.factory) byFactory[it.factory] = (byFactory[it.factory] || 0) + it.count })
    return { key: m, label: m, total: Object.values(byFactory).reduce((s, n) => s + n, 0), byFactory }
  })

  return {
    items,
    cols, // 动态列位（调试/扩展用）
    weeks,
    months,
    latestWeek,
    latestWeekNo: weekNo(latestWeek),
    latestMonth,
    factories,
    typeOrder,
    /** 范围统计：scope = { week } 或 { month } 或 {} （全部） */
    scope(distScope) {
      const list = distScope?.week ? items.filter((it) => it.week === distScope.week)
        : distScope?.month ? items.filter((it) => it.month === distScope.month)
        : items
      const total = list.reduce((s, it) => s + it.count, 0)
      const doneCount = list.filter((it) => it.done).length
      return {
        items: list,
        total,
        recordCount: list.length,
        doneRate: list.length ? Math.round((doneCount / list.length) * 100) : 0,
        factoryDist: distByFactory(list),
        typeDist: distByType(list),
        factories: [...new Set(list.map((it) => it.factory))].filter(Boolean).sort(),
      }
    },
    /** 趋势序列：dim = 'week' | 'month' */
    trend(dim) {
      return dim === 'month' ? monthTrend : weekTrend
    },
    typeCountAll,
  }
}

export async function loadChanges() {
  const sheet = await loadSheet('change', 0)
  const data = buildChanges(sheet)
  if (!data.items.length) throw new Error('变更明细.json 未解析到任何数据行')
  return data
}

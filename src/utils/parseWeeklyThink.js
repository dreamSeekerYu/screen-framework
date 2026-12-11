/**
 * 周度思考数据解析器
 *
 * 输入：经 indexSheet 处理过的「周度思考.json」sheet0（任务明细表）
 *
 * 周维度口径（重要）：
 * - 「周度」列形如 W46，数字 46 表示当年的第 46 个工作周；
 * - 取「周度」列中周序号最大的一周为【当前周（本周）】；
 * - 【上周】= 当前周序号 - 1；再往前的周统一归为【历史周】；
 * - 统计与展示维度全部按周切分，每个周各自持有一份 stats。
 *
 * 表格结构：
 * - A~H 列为任务级信息（合并单元格覆盖该任务的全部子项行）：
 *     周度 / 任务编号 / 任务名称 / 任务描述 / 任务风险等级 / 负责人 / 截止日期 / 涉及车间
 * - I~U 列为子项级（每行一个子项）：
 *     子项序号 / 目前进展 / 风险卡点 / 卡点等级 / 风险类型 / 是否核心卡点
 *     / 下一步计划 / 计划时间 / 是否完成 / 需要资源 / 资源类型 / 协同部门 / 备注
 *
 * 输出：
 * {
 *   weeks: [{ week, rawWeek, weekNo, role, roleText, tasks, stats }],  // 按周序号倒序
 *   weekMap,                       // week(归一化标签) -> 周对象
 *   currentWeek, lastWeek,         // 归一化标签：W47 / W46
 *   currentWeekNo, lastWeekNo,
 *   current, last,                 // 周对象（可能为 null）
 *   weekCompare,                   // 本周 vs 上周 的对比
 *   allTasks,                      // 全部任务（含 weekRole / category）
 *   workshops,                     // 全量车间列表
 *   riskTypes,                     // 全量风险类型分布
 *   overall                        // 全量汇总
 * }
 */

/** 父级（任务级）列，合并单元格需要向下续传 */
const PARENT_KEYS = [
  '周度',
  '任务编号',
  '任务名称',
  '任务描述',
  '任务风险等级',
  '负责人',
  '截止日期',
  '涉及车间',
]

function str(v) {
  return v === null || v === undefined ? '' : String(v).trim()
}

/** 风险等级归一化为 high / mid / low */
function normRiskLevel(text) {
  const t = str(text)
  if (t.includes('高')) return 'high'
  if (t.includes('低')) return 'low'
  return 'mid'
}

/** 中文字面量：高 / 中 / 低 */
function levelText(level) {
  return level === 'high' ? '高' : level === 'low' ? '低' : '中'
}

/** 是否勾选"是" */
function isYes(v) {
  const t = str(v)
  return t === '是' || t === 'Y' || t === 'y' || t === 'true' || t === '1'
}

/**
 * 风险类型续传：表格里风险类型通常只写在任务的第一个子项行，
 * 后续子项行留空，这里按任务向下继承（同一任务内共享同一风险类型）。
 */
function carryRiskType(task, rawType) {
  if (rawType) task._lastRiskType = rawType
  return rawType || task._lastRiskType || '普通风险'
}

/** 备注归一化：去掉"备注："前缀，过滤"有则写，无则空"这类占位文案 */
function normalizeNote(v) {
  const t = str(v).replace(/^备注[：:]\s*/, '')
  if (!t) return ''
  if (/有则写|无则空|无则填/.test(t)) return ''
  return t
}

/** 从「周度」文本里取周序号：2026-W46 / W46 / 46 -> 46（跨年不再误读年份） */
function weekNoOf(week) {
  return normalizeWeek(str(week))?.no || 0
}

/** 周主键 -> 展示标签：2026-W47 -> 2026-W47（跨年不歧义）；兼容仅周号调用 */
function weekLabel(weekOrNo) {
  const w = normalizeWeek(weekOrNo)
  if (w) return w.key
  const no = Number(weekOrNo)
  return no > 0 ? `W${no}` : '未分周'
}

/** 取周度主键（YYYY-Wxx），用于排序与当前/上周判断 */
function weekKeyOfValue(week) {
  return normalizeWeek(str(week))?.key || ''
}

/** 上一周主键：跨年时 W01 -> 上一年 W52/W53，按 ISO 周数计算 */
function prevWeekKey(key) {
  const w = normalizeWeek(key)
  if (!w) return ''
  const jan4 = new Date(Date.UTC(w.year, 0, 4))
  const day = jan4.getUTCDay() || 7
  const week1Mon = new Date(jan4)
  week1Mon.setUTCDate(jan4.getUTCDate() - (day - 1))
  const monday = new Date(week1Mon)
  monday.setUTCDate(week1Mon.getUTCDate() + (w.no - 1) * 7)
  monday.setUTCDate(monday.getUTCDate() - 7)
  // 用目标周一所在 ISO 周反推年份与周号
  const thursday = new Date(monday)
  thursday.setUTCDate(monday.getUTCDate() + 3)
  const y = thursday.getUTCFullYear()
  const j4 = new Date(Date.UTC(y, 0, 4))
  const d = j4.getUTCDay() || 7
  const w1m = new Date(j4)
  w1m.setUTCDate(j4.getUTCDate() - (d - 1))
  const no = Math.round((thursday - w1m) / (7 * 86400000)) + 1
  return `${y}-W${String(no).padStart(2, '0')}`
}

/** 车间名 -> key（A1&A2 -> A1A2），用于筛选 */
function workshopKey(name) {
  return str(name).replace(/[^A-Za-z0-9]/g, '')
}

/**
 * 解析 sheet 为结构化数据
 * @param {Object} sheet indexSheet 之后的 sheet
 */
import { attachRich } from './richText.js'
import { weekToMonth } from './period.js'
import { normalizeWeek } from './weekKey.js'

export function parseWeeklyThink(sheet) {
  const rawRows = (sheet && sheet.rows) || []
  if (!rawRows.length) return emptyResult()

  // ---------- 1. 父级列向下续传（兼容未续填的 JSON） ----------
  const carry = {}
  PARENT_KEYS.forEach((k) => { carry[k] = '' })
  const rows = rawRows.map((row) => {
    const out = { ...row }
    for (const k of PARENT_KEYS) {
      const v = str(row[k])
      if (v) carry[k] = v
      else if (!str(out[k])) out[k] = carry[k]
    }
    return out
  })

  // ---------- 2. 按「周 + 任务编号」聚合任务 ----------
  const taskMap = new Map()
  const allRiskTypes = new Set()

  for (const row of rows) {
    const taskNo = str(row['任务编号'])
    if (!taskNo) continue
    const weekRaw = str(row['周度'])
    const weekKey = weekKeyOfValue(weekRaw) || (weekRaw || '未分周')
    const key = `${weekKey}#${taskNo}`

    if (!taskMap.has(key)) {
      taskMap.set(key, {
        taskNo,
        row: row._row,
        week: weekKey,
        rawWeek: weekRaw,
        weekNo: weekNoOf(weekRaw),
        title: str(row['任务名称']),
        desc: str(row['任务描述']),
        riskLevel: normRiskLevel(row['任务风险等级']),
        riskText: str(row['任务风险等级']) || '中',
        owner: str(row['负责人']),
        deadline: str(row['截止日期']),
        workshop: str(row['涉及车间']),
        items: [],
        // 内部字段：风险类型通常只写在任务的第一个子项行，需要向下续传
        _lastRiskType: '',
      })
    }
    const task = taskMap.get(key)

    // 子项行：四个业务列全空且没有子项序号时跳过（空行）
    const seq = row['子项序号']
    const hasProgress = !!str(row['目前进展'])
    const hasRisk = !!str(row['风险卡点'])
    const hasPlan = !!str(row['下一步计划'])
    const hasResource = !!str(row['需要资源'])
    if (!hasProgress && !hasRisk && !hasPlan && !hasResource && seq == null) continue

    const item = {
      row: row._row,
      seq: seq == null || seq === '' ? null : Number(seq),
      progress: str(row['目前进展']),
      risk: {
        text: str(row['风险卡点']),
        level: normRiskLevel(row['卡点等级']),
        // 风险类型只有任务的第一个子项行有值，这里按任务向下续传
        type: carryRiskType(task, str(row['风险类型'])),
        isCore: isYes(row['是否核心卡点']),
      },
      plan: {
        text: str(row['下一步计划']),
        time: str(row['计划时间']),
        done: isYes(row['是否完成']),
      },
      resource: {
        text: str(row['需要资源']),
        type: str(row['资源类型']),
        dept: str(row['协同部门']),
      },
      note: normalizeNote(row['备注']),
    }

    if (item.progress || item.risk.text || item.plan.text || item.resource.text || item.note) {
      task.items.push(item)
      if (item.risk.text) allRiskTypes.add(item.risk.type)
    }
  }

  // ---------- 3. 聚合任务的五块内容 ----------
  const taskRichMap = {
    title: '任务名称', desc: '任务描述', owner: '负责人',
    deadline: '截止日期', workshop: '涉及车间', riskLevel: '任务风险等级',
  }
  const itemRichMap = {
    progress: '目前进展', riskText: '风险卡点', planText: '下一步计划',
    resourceText: '需要资源', note: '备注',
  }
  const allTasks = []
  for (const task of taskMap.values()) {
    const progress = task.items.filter((i) => i.progress).map((i) => i.progress)
    const risks = task.items
      .filter((i) => i.risk.text)
      .map((i) => ({ text: i.risk.text, level: i.risk.level, type: i.risk.type, isCore: i.risk.isCore }))
    const plans = task.items
      .filter((i) => i.plan.text)
      .map((i) => ({ text: i.plan.text, time: i.plan.time, done: i.plan.done }))

    const resources = []
    const depts = new Set()
    for (const it of task.items) {
      if (it.resource.text) {
        resources.push({ text: it.resource.text, type: it.resource.type, dept: it.resource.dept })
        if (it.resource.dept) depts.add(it.resource.dept)
      }
    }

    const note = task.items.map((i) => i.note).find(Boolean) || ''
    const donePlanCount = plans.filter((p) => p.done).length

    // 任务风险等级：任务级优先，若存在高风险卡点则升级为 high
    let riskLevel = task.riskLevel
    if (risks.some((r) => r.level === 'high')) riskLevel = 'high'

    // 内部字段不对外暴露
    const { _lastRiskType, ...base } = task

    for (const it of task.items) {
      attachRich(sheet, it, it.row, itemRichMap)
    }
    const progressRuns = task.items.filter(i => i.progress).map(i => i.progressRich || null)
    const noteRich = task.items.map(i => i.noteRich).find(Boolean) || null
    allTasks.push(attachRich(sheet, {
      ...base,
      workshopKey: workshopKey(task.workshop),
      progress,
      progressRuns,
      risks: risks.map((r, i) => ({
        ...r,
        runs: task.items.filter(it => it.risk.text)[i]?.riskTextRich || null,
      })),
      plans: plans.map((p, i) => ({
        ...p,
        runs: task.items.filter(it => it.plan.text)[i]?.planTextRich || null,
      })),
      resources: resources.map((r, i) => ({
        ...r,
        runs: task.items.filter(it => it.resource.text)[i]?.resourceTextRich || null,
      })),
      note,
      noteRich,
      riskPointCount: risks.length,
      coreRiskCount: risks.filter((r) => r.isCore).length,
      donePlanCount,
      todoPlanCount: plans.length - donePlanCount,
      deptCount: depts.size,
      riskLevel,
    }, task.row, taskRichMap))
  }

  // ---------- 4. 周维度：按周主键（YYYY-Wxx）排序，字符串序即时间序 ----------
  // 主键含年份，跨年 W53→W01 不再回绕；上周用 ISO 周历推导，避免 W01-1=W00。
  const weekKeys = [...new Set(allTasks.map((t) => t.week).filter(Boolean))].sort((a, b) => String(b).localeCompare(String(a)))
  const currentWeekKey = weekKeys[0] || ''
  const lastWeekKey = prevWeekKey(currentWeekKey)
  const currentWeekNo = normalizeWeek(currentWeekKey)?.no || 0
  const lastWeekNo = normalizeWeek(lastWeekKey)?.no || 0

  const roleOf = (taskOrKey) => {
    const k = typeof taskOrKey === 'string' ? taskOrKey : taskOrKey?.week
    if (k === currentWeekKey) return 'current'
    if (k === lastWeekKey) return 'last'
    return 'history'
  }
  const roleTextOf = (role, label) => {
    if (role === 'current') return `本周（${label}）`
    if (role === 'last') return `上周（${label}）`
    return `${label}`
  }

  const currentWeek = currentWeekKey || weekLabel(currentWeekNo)
  const lastWeek = lastWeekKey || weekLabel(lastWeekNo)

  for (const t of allTasks) {
    t.weekLabel = /^\d{4}-W\d{2}$/.test(t.week) ? t.week : weekLabel(t.weekNo)
    t.weekRole = roleOf(t)
    t.category = t.weekRole // 兼容详情弹窗的分类标签
    t.categoryText = roleTextOf(t.weekRole, t.weekLabel)
    t.month = weekToMonth(t.week)
    t.monthLabel = t.month || '未分月'
  }

  // ---------- 5. 分组统计（按周主键） ----------
  const weeks = weekKeys.map((key) => {
    const label = key
    const role = roleOf(key)
    const tasks = allTasks.filter((t) => t.week === key)
    const no = normalizeWeek(key)?.no || 0
    return {
      week: label,
      rawWeek: tasks[0] ? (tasks[0].rawWeek || tasks[0].week) : label,
      weekNo: no,
      role,
      roleText: roleTextOf(role, label),
      shortText: role === 'current' ? '本周' : role === 'last' ? '上周' : label,
      tasks,
      stats: calcWeekStats(tasks),
    }
  })

  const weekMap = {}
  weeks.forEach((w) => { weekMap[w.week] = w })

  // ---------- 5b. 月度分组（周号 → 周四所在自然月），口径与周维度一致 ----------
  const monthLabels = [...new Set(allTasks.map((t) => t.monthLabel))].filter(Boolean).sort()
  const latestMonth = monthLabels[monthLabels.length - 1] || ''
  const lastMonth = monthLabels.length > 1 ? monthLabels[monthLabels.length - 2] : ''
  const monthRoleOf = (label) => label === latestMonth ? 'current' : label === lastMonth ? 'last' : 'history'
  const monthRoleText = (role, label) => role === 'current' ? `本月（${label}）`
    : role === 'last' ? `上月（${label}）` : label
  const months = monthLabels.map((label) => {
    const role = monthRoleOf(label)
    const tasks = allTasks.filter((t) => t.monthLabel === label)
    return {
      week: label,           // 复用周对象的字段名，便于页面通用切换
      month: label,
      label,
      role,
      roleText: monthRoleText(role, label),
      shortText: role === 'current' ? '本月' : role === 'last' ? '上月' : label,
      tasks,
      stats: calcWeekStats(tasks),
    }
  }).reverse() // 最新在前，与下拉其他页面保持一致
  const monthMap = {}
  months.forEach((m) => { monthMap[m.month] = m })

  const current = weekMap[currentWeek] || null
  const last = weekMap[lastWeek] || null
  const currentMonthObj = monthMap[latestMonth] || null
  const lastMonthObj = monthMap[lastMonth] || null

  // ---------- 6. 本周 vs 上周 对比 ----------
  const weekCompare = {
    currentWeek,
    lastWeek,
    current: current ? current.stats : emptyStats(),
    last: last ? last.stats : emptyStats(),
    delta: diffStats(current ? current.stats : emptyStats(), last ? last.stats : emptyStats()),
  }

  // ---------- 7. 全量维度 ----------
  const workshops = buildWorkshopStats(allTasks)
  const riskTypes = buildRiskTypeDist(allTasks)

  const overall = {
    totalTasks: allTasks.length,
    totalRiskPoints: allTasks.reduce((n, t) => n + t.riskPointCount, 0),
    totalCore: allTasks.reduce((n, t) => n + t.coreRiskCount, 0),
    totalResources: allTasks.reduce((n, t) => n + t.resources.length, 0),
    currentWeekCount: current ? current.stats.total : 0,
    lastWeekCount: last ? last.stats.total : 0,
    currentWeek,
    lastWeek,
    // 兼容旧字段
    latestWeek: currentWeek,
    prevWeek: lastWeek,
    nextTwoCount: current ? current.stats.total : 0,
    riskPointCount: allTasks.reduce((n, t) => n + t.coreRiskCount, 0),
    resourceCount: allTasks.reduce((n, t) => n + t.resources.length, 0),
  }

  return {
    weeks,
    weekMap,
    currentWeek,
    lastWeek,
    currentWeekNo,
    lastWeekNo,
    current,
    last,
    months,
    monthMap,
    latestMonth,
    lastMonth,
    currentMonth: currentMonthObj,
    lastMonth: lastMonthObj,
    weekCompare,
    allTasks,
    allStats: calcWeekStats(allTasks),
    workshops,
    riskTypes,
    allRiskTypes: Array.from(allRiskTypes),
    overall,
  }
}

/** 单周统计 */
function calcWeekStats(tasks) {
  const total = tasks.length
  const high = tasks.filter((t) => t.riskLevel === 'high').length
  const mid = tasks.filter((t) => t.riskLevel === 'mid').length
  const low = tasks.filter((t) => t.riskLevel === 'low').length
  const coreCount = tasks.reduce((n, t) => n + t.coreRiskCount, 0)
  const riskPointCount = tasks.reduce((n, t) => n + t.riskPointCount, 0)
  const resourceCount = tasks.reduce((n, t) => n + t.resources.length, 0)
  const planTotal = tasks.reduce((n, t) => n + t.plans.length, 0)
  const planDone = tasks.reduce((n, t) => n + t.donePlanCount, 0)
  const planRate = planTotal > 0 ? Math.round((planDone / planTotal) * 100) : 0
  const workshopStats = buildWorkshopStats(tasks)

  return {
    total,
    high,
    mid,
    low,
    coreCount,
    riskPointCount,
    resourceCount,
    planTotal,
    planDone,
    planRate,
    workshopCount: workshopStats.length,
    workshopStats,
    riskTypeDist: buildRiskTypeDist(tasks),
    owners: Array.from(new Set(tasks.map((t) => t.owner).filter(Boolean))),
  }
}

function emptyStats() {
  return {
    total: 0, high: 0, mid: 0, low: 0, coreCount: 0, riskPointCount: 0,
    resourceCount: 0, planTotal: 0, planDone: 0, planRate: 0,
    workshopCount: 0, workshopStats: [], riskTypeDist: [], owners: [],
  }
}

/** 车间维度统计 */
function buildWorkshopStats(tasks) {
  const map = new Map()
  for (const t of tasks) {
    const name = t.workshop || '未标注'
    if (!map.has(name)) {
      map.set(name, { name, key: workshopKey(name), total: 0, high: 0, mid: 0, low: 0, coreCount: 0 })
    }
    const w = map.get(name)
    w.total += 1
    w[t.riskLevel] += 1
    w.coreCount += t.coreRiskCount
  }
  const list = Array.from(map.values())
  list.forEach((w) => {
    w.level = w.high > 0 ? 'high' : w.mid > 0 ? 'mid' : 'low'
    w.levelText = levelText(w.level)
  })
  // 高风险在前
  list.sort((a, b) => (b.high - a.high) || (b.total - a.total))
  return list
}

/** 风险类型分布 */
function buildRiskTypeDist(tasks) {
  const map = new Map()
  for (const t of tasks) {
    for (const r of t.risks) {
      const k = r.type || '普通风险'
      map.set(k, (map.get(k) || 0) + 1)
    }
  }
  return Array.from(map.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
}

/** 两周差值 */
function diffStats(cur, pre) {
  return {
    total: cur.total - pre.total,
    high: cur.high - pre.high,
    mid: cur.mid - pre.mid,
    low: cur.low - pre.low,
    coreCount: cur.coreCount - pre.coreCount,
    riskPointCount: cur.riskPointCount - pre.riskPointCount,
    resourceCount: cur.resourceCount - pre.resourceCount,
    planRate: cur.planRate - pre.planRate,
  }
}

function emptyResult() {
  return {
    weeks: [],
    weekMap: {},
    currentWeek: '',
    lastWeek: '',
    currentWeekNo: 0,
    lastWeekNo: 0,
    current: null,
    last: null,
    months: [],
    monthMap: {},
    latestMonth: '',
    lastMonth: '',
    currentMonth: null,
    lastMonth: null,
    weekCompare: { currentWeek: '', lastWeek: '', current: emptyStats(), last: emptyStats(), delta: diffStats(emptyStats(), emptyStats()) },
    allTasks: [],
    allStats: emptyStats(),
    workshops: [],
    riskTypes: [],
    allRiskTypes: [],
    overall: {
      totalTasks: 0, totalRiskPoints: 0, totalCore: 0, totalResources: 0,
      currentWeekCount: 0, lastWeekCount: 0, currentWeek: '', lastWeek: '',
      latestWeek: '', prevWeek: '', nextTwoCount: 0, riskPointCount: 0, resourceCount: 0,
    },
  }
}

export { weekNoOf, weekLabel, levelText, workshopKey }

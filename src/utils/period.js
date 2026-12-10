/**
 * 周期通用工具：周序号解析、周号→自然月、周期默认值。
 * 仅处理展示口径，不改动数据源。
 */

/** 从 W47 / CW47 / 47 等文本中取周序号；取不到返回 0 */
export function weekNoOf(value) {
  const m = /(\d+)/.exec(String(value ?? '').trim())
  return m ? Number(m[1]) : 0
}

/**
 * ISO 周序号 → 自然月（YYYY-MM）。
 * 源数据没有年份，沿用项目既有口径：以当前年为基准，周号明显超前时回退上一年，
 * 取该周周四所在月作为归属月。
 */
export function weekToMonth(no, base = new Date()) {
  const n = Number(no)
  if (!n || !isFinite(n)) return ''
  const jan4 = new Date(base.getFullYear(), 0, 4)
  const day = jan4.getDay() || 7
  const week1Monday = new Date(jan4)
  week1Monday.setDate(jan4.getDate() - (day - 1))
  const thursday = new Date(week1Monday)
  thursday.setDate(week1Monday.getDate() + (n - 1) * 7 + 3)
  return `${thursday.getFullYear()}-${String(thursday.getMonth() + 1).padStart(2, '0')}`
}

/** 周期列表默认为「最新在前」，首项即最新周期 */
export function latestPeriodKey(periods) {
  return periods?.[0]?.key || periods?.[0]?.title || ''
}

/**
 * 周期收敛上限：下拉与图表最多展示最近 14 周 / 10 月。
 * 各页面统一按此口径，避免周期过多导致下拉冗长、图表拥挤。
 */
export const PERIOD_LIMIT = { week: 14, month: 10 }

/**
 * 将周期列表收敛为「最新在前 + 最多 N 项」。
 * @param {Array} list 周期列表，需为最新在前（旧→新的列表请先 reverse）
 * @param {String} dimension 'week' | 'month'
 * @returns {Array} 收敛后的新数组（不改原数组）
 */
export function limitPeriods(list, dimension) {
  const arr = Array.isArray(list) ? list : []
  return arr.slice(0, PERIOD_LIMIT[dimension] === undefined ? PERIOD_LIMIT.week : PERIOD_LIMIT[dimension])
}

/**
 * 取收敛后列表里的最新周期值（兼容字符串项与 {key,title,week,month,value} 对象项）。
 * 列表须为最新在前；找不到时返回空串。
 */
export function latestPeriodValue(list) {
  const first = Array.isArray(list) ? list[0] : null
  if (first == null) return ''
  if (typeof first !== 'object') return first
  return first.key ?? first.title ?? first.week ?? first.month ?? first.value ?? ''
}

/**
 * 周期通用工具：周序号解析、周号→自然月、周期默认值。
 * 仅处理展示口径，不改动数据源。
 *
 * 周度主键统一为 YYYY-Wxx（2026-W43），由 weekKey.js 提供。
 * 本文件保留旧函数名以兼容现有调用，内部统一走新工具。
 */
import { weekNoOf as wkNo, weekKeyToMonth, normalizeWeek, DEFAULT_WEEK_YEAR } from './weekKey.js'

/** 从 2026-W43 / W43 / CW43 / 43 中取周序号；取不到返回 0 */
export function weekNoOf(value) {
  return wkNo(value)
}

/**
 * 周主键 → 自然月（YYYY-MM）。
 * 兼容旧调用 weekToMonth(周号)：按数据基准年补齐年份再推导归属月。
 */
export function weekToMonth(value, baseYear = DEFAULT_WEEK_YEAR) {
  const w = normalizeWeek(value, baseYear)
  if (!w) return ''
  return weekKeyToMonth(w.key)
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
  const first = Array.isArray(list) ? list : null
  if (first == null) return ''
  if (typeof first !== 'object') return first
  return first.key ?? first.title ?? first.week ?? first.month ?? first.value ?? ''
}

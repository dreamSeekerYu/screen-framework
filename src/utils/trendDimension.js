/**
 * 周度明细 → 周度/月度趋势聚合。
 * 数据源周度主键为 YYYY-Wxx（2026-W43），月度按 ISO 周归属月份汇总后再算比率，
 * 避免把周百分比简单平均导致口径失真。跨年周（2027-W01）按自身年份推导归属月。
 */
import { weekKeyOf, weekKeyToMonth } from './weekKey.js'

/**
 * @param {Array<{week:string,total:number,pass?:number,leave?:number}>} items 周明细（升序）
 * @param {'week'|'month'} dimension 展示维度
 * @param {number} limit 最多返回多少个周期
 * @param {(week:string)=>string} weekLabel 周维度标签格式化（默认保留周主键 YYYY-Wxx）
 * @returns {Array<{key:string,total:number,pass:number,leave:number,weeks:string[]}>}
 */
export function aggregateWeeks(items, dimension = 'week', limit = 12, weekLabel = w => weekKeyOf(w) || String(w || '').trim()) {
  const valid = (items || []).filter(it => it && typeof it.total === 'number' && isFinite(it.total))
  if (!valid.length) return []

  const map = new Map()
  for (const it of valid) {
    const key = dimension === 'month'
      ? weekKeyToMonth(weekKeyOf(it.week) || it.week)
      : weekLabel(it.week)
    if (!key) continue
    const cur = map.get(key) || { key, total: 0, pass: 0, leave: 0, weeks: [] }
    cur.total += it.total
    cur.pass += Number(it.pass) || 0
    cur.leave += Number(it.leave) || 0
    cur.weeks.push(it.week)
    map.set(key, cur)
  }
  return [...map.values()].slice(-Math.max(1, limit))
}

/** 由分子/分母生成百分比，保留两位小数；分母为 0 时返回 null */
export function percentOf(numerator, denominator) {
  return denominator > 0 ? +(numerator / denominator * 100).toFixed(2) : null
}

/**
 * 统一周主键工具。
 *
 * 源头数据（Excel）周度格式统一为 YYYY-Wxx，例如 2026-W43、2027-W01。
 * 主键字符串按字典序排列即等于时间顺序（年份在前、周号补零两位），
 * 跨年时 W53 → W01 不再回绕，无需按周号数字排序。
 *
 * 所有周期排序、聚合 Map key、图表横轴、月份归属统一走本工具，
 * 不再各自按裸周号（CWxx / Wxx）处理。
 */

export const DEFAULT_WEEK_YEAR = 2026

const KEY_RE = /^(\d{4})-W(\d{1,2})$/i
const PLAIN_RE = /^(?:C?W)?(\d{1,2})$/i
const pad2 = (n) => String(n).padStart(2, '0')

/**
 * 归一化为周主键对象。
 * 支持：2026-W43 / 2026-W1 / W43 / CW43 / 43
 */
export function normalizeWeek(value, baseYear = DEFAULT_WEEK_YEAR) {
  if (value == null || value === '') return null
  const s = String(value).trim()
  let m = KEY_RE.exec(s)
  if (m) {
    const year = Number(m[1])
    const no = Number(m[2])
    if (!year || !no || no > 53) return null
    const key = `${year}-W${pad2(no)}`
    return { year, no, key, label: key }
  }
  m = PLAIN_RE.exec(s)
  if (m) {
    const no = Number(m[1])
    if (!no || no > 53) return null
    const key = `${baseYear}-W${pad2(no)}`
    return { year: baseYear, no, key, label: key }
  }
  return null
}

/** 取周主键字符串；无法解析返回空串 */
export function weekKeyOf(value, baseYear) {
  return normalizeWeek(value, baseYear)?.key || ''
}

/** 取周序号（兼容旧调用，字段名不再代表 CW 口径） */
export function weekNoOf(value) {
  return normalizeWeek(value)?.no ?? 0
}

/** 取周所属 ISO 年份 */
export function weekYearOf(value) {
  return normalizeWeek(value)?.year ?? 0
}

/** 短标签：26W43 / 27W01，便于图表横轴区分跨年 */
export function weekShortLabel(value) {
  const w = normalizeWeek(value)
  return w ? `${String(w.year).slice(2)}W${pad2(w.no)}` : ''
}

/** 周主键 → 该周周四所属自然月 YYYY-MM（ISO 周归属口径） */
export function weekKeyToMonth(value, baseYear) {
  const w = normalizeWeek(value, baseYear)
  if (!w) return ''
  const jan4 = new Date(Date.UTC(w.year, 0, 4))
  const day = jan4.getUTCDay() || 7
  const week1Monday = new Date(jan4)
  week1Monday.setUTCDate(jan4.getUTCDate() - (day - 1))
  const thursday = new Date(week1Monday)
  thursday.setUTCDate(week1Monday.getUTCDate() + (w.no - 1) * 7 + 3)
  return `${thursday.getUTCFullYear()}-${pad2(thursday.getUTCMonth() + 1)}`
}

/** 判断是否跨年（相邻两周主键年份不同） */
export function isCrossYear(prev, cur) {
  const a = normalizeWeek(prev)
  const b = normalizeWeek(cur)
  return !!(a && b && a.year !== b.year)
}

/** 按主键排序（默认最新在前，字符串序即时间序） */
export function sortWeekKeys(list, desc = true) {
  const arr = [...(list || [])]
  arr.sort((a, b) => desc ? String(b).localeCompare(String(a)) : String(a).localeCompare(String(b)))
  return arr
}

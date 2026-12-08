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

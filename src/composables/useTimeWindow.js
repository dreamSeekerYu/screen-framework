import { ref } from 'vue'

/**
 * 详情图表展示周期（从 Pack 页下沉的通用能力）
 *
 * 两个维度都遵循同一口径：最近 4 周按周展示，更早数据按月汇总展示。
 *   w12  → 更早月份取最近若干，凑足 12 个展示周期（月份 + 最近 4 周）
 *   all  → 全部更早月份 + 最近 4 周
 *
 * 月份列在源 Excel 中位于其所汇总的周之前，parsePack 输出的 monthRanges
 * 用于剔除与最近 4 周重叠的月份，避免同一批数据既按月又按周出现。
 *
 * @param {Object} [opts]
 * @param {string} [opts.defaultWindow='w12']
 * @param {Array}  [opts.tabs]             自定义窗口项 [{key,label}]
 * @returns {{ timeWindow: Ref<string>, WINDOW_TABS: Array, windowLabels: Function }}
 */
const DEFAULT_TABS = [
  { key: 'w12', label: '12周期' },
  { key: 'all', label: '全部' },
]

/** 最近 4 周 + 更早月份（月份列已按月汇总，直接取数即可） */
function mixedPeriodLabels(cust, maxCount = Infinity) {
  if (!cust) return []
  const months = (cust.months || []).filter(Boolean)
  const weeks = (cust.weeks || []).filter(x => /WK\d+/i.test(x))
  const recentWeeks = weeks.slice(-4)
  if (!recentWeeks.length) return Number.isFinite(maxCount) ? months.slice(-maxCount) : months

  const firstRecentIdx = weeks.indexOf(recentWeeks[0])
  const ranges = cust.monthRanges || {}
  const earlierMonths = months.filter((m) => {
    const covered = ranges[m]
    if (!covered || !covered.length) return true
    // 月份覆盖的周若与最近 4 周重叠或更晚，则整月剔除
    return covered.every((w) => {
      const idx = weeks.indexOf(w)
      return idx < firstRecentIdx
    })
  })

  const labels = [...earlierMonths, ...recentWeeks]
  return Number.isFinite(maxCount) ? labels.slice(-maxCount) : labels
}

export function useTimeWindow({ defaultWindow = 'w12', tabs } = {}) {
  const timeWindow = ref(defaultWindow)
  const WINDOW_TABS = tabs || DEFAULT_TABS

  /**
   * 按展示维度裁剪标签序列
   * @param {{weeks?: string[], months?: string[], monthRanges?: Object}} cust
   * @param {string} [w] 窗口 key，缺省用当前 state
   */
  function windowLabels(cust, w = timeWindow.value) {
    return w === 'all' ? mixedPeriodLabels(cust) : mixedPeriodLabels(cust, 12)
  }

  return { timeWindow, WINDOW_TABS, windowLabels }
}

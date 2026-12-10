/**
 * 中距离可读性：字号放大规则（单一来源）
 * ------------------------------------------------------------------
 * 大屏在中等观看距离下，10~16px 的辅助文本、图例、轴标签、小数字偏小看不清。
 * 本规则只对小字放大，且小字放大比例更高；>16px 的 KPI 大数字本身足够醒目，
 * 保持不变以免撑破固定尺寸的卡片 / KPI 行（项目已有精细的布局对齐与自适应收缩）。
 *
 * 映射（Math.round 取整，单调递增）：
 *   <12px  → ×1.2   9→11  10→12  11→13
 *   12~16  → ×1.15  12→14 13→15  14→16  15→17  16→18
 *   >16px  → 不变   17/18/20/28/48... 原样
 *
 * 使用方：
 *  - vite.config.js 的 PostCSS 插件：编译期放大所有 CSS font-size（dev/build 均生效）
 *  - chart/BaseChart.vue：渲染前放大 ECharts option 内的 fontSize（图表字号是 JS 配置）
 */
export function scaleFontSize(px) {
  if (!Number.isFinite(px) || px <= 0) return px
  let scaled
  if (px < 12) scaled = px * 1.2
  else if (px <= 16) scaled = px * 1.15
  else return px
  return Math.round(scaled)
}

/**
 * 递归放大 ECharts option 内的字号（不改原对象，返回全新结构）。
 * 同时处理 lineHeight：它与 fontSize 配套，若只放大字号会让文字行距变挤。
 * @param {*} value option 子树
 * @returns {*} 放大后的新结构
 */
export function scaleChartFonts(value) {
  if (value === null || value === undefined) return value
  if (Array.isArray(value)) return value.map(scaleChartFonts)
  if (typeof value === 'object') {
    const out = {}
    for (const key in value) {
      if ((key === 'fontSize' || key === 'lineHeight') && typeof value[key] === 'number') {
        out[key] = scaleFontSize(value[key])
      } else {
        out[key] = scaleChartFonts(value[key])
      }
    }
    return out
  }
  return value
}

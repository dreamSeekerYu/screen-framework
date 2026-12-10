/**
 * 图表数据量自适应层（chartAdapt）
 * ------------------------------------------------------------------
 * 所有图表经 BaseChart 统一渲染，本层在 setOption 之前做「兜底式」适配：
 *   - 只在检测到数据量风险（过多 / 过少）时才介入，常规场景完全保留页面原配置；
 *   - 返回全新对象，不修改传入的 option，保证 deep watch 下幂等；
 *   - 所有新增颜色仍用 var(--chart-xxx)，随后由 resolveCssVars 统一解析。
 *
 * 适配项：
 *   1. 空数据       → 居中「暂无数据」提示，隐藏图例
 *   2. 图例过多     → 自动 scroll
 *   3. 轴标签过密   → hideOverlap + 必要时旋转（不覆盖页面显式 interval，除非极密）
 *   4. boundaryGap:false → 补足 grid.right，避免末位标签被裁
 *   5. 饼图扇区多   → 标签防重叠；扇区过多时收起外置标签，交给图例 + tooltip
 *   6. 柱图数据点多 → 数值标签防重叠
 *
 * 页面可用 `option.__adapt = false` 显式关闭本层适配。
 */
import { chartC } from './chartTheme.js'

/** 触发阈值：按大屏卡片常见尺寸设定，可按项目需要调整 */
export const ADAPT_LIMIT = {
  categories: 12,       // 类目轴标签开始防重叠
  denseCategories: 18,  // 超过则旋转并允许抽稀
  series: 8,            // 图例项超过则 scroll
  pieSlices: 9,         // 饼图扇区超过则收起外置标签
  barLabels: 14,        // 柱图数值标签超过则防重叠
}

// 兼容 ECharts 的「单对象 / 数组」两种写法（xAxis、grid、graphic 等均可为对象）
const asArray = v => (v === null || v === undefined ? [] : (Array.isArray(v) ? v : [v]))
const hasValue = v => v !== null && v !== undefined && v !== ''
const effectiveLength = data => asArray(data).filter(hasValue).length

/** 汇总 option 的数据量指标 */
function measure(option) {
  const series = asArray(option.series)
  const xAxes = option.xAxis ? asArray(option.xAxis) : []
  const yAxes = option.yAxis ? asArray(option.yAxis) : []
  const pieSeries = series.filter(s => s && s.type === 'pie')
  const categoryAxes = xAxes.filter(a => a && a.type === 'category')

  let seriesPoints = 0
  let anyData = false
  for (const s of series) {
    if (!s || !Array.isArray(s.data)) continue
    const n = effectiveLength(s.data)
    if (n > 0) anyData = true
    seriesPoints = Math.max(seriesPoints, n)
  }

  return {
    series,
    xAxes,
    yAxes,
    categoryAxes,
    categories: Math.max(0, ...categoryAxes.map(a => effectiveLength(a.data))),
    seriesPoints,
    pieSlices: Math.max(0, ...pieSeries.map(s => effectiveLength(s.data))),
    anyData,
  }
}

/** 适配 grid.right（支持对象或数组形式） */
function ensureRightSpace(grid) {
  if (Array.isArray(grid)) return grid.map(g => ensureRightSpace(g))
  const g = { ...(grid || {}) }
  const cur = typeof g.right === 'number' ? g.right : 16
  g.right = Math.max(cur, 28)
  return g
}

/**
 * 对图表 option 做数据量自适应。
 * @param {Object} option 原始 option（含 var(--xxx) 颜色字符串）
 * @returns {Object} 适配后的新 option
 */
export function adaptChartOption(option) {
  if (!option || typeof option !== 'object') return option
  if (option.__adapt === false) return option
  if (!asArray(option.series).length) return option

  const m = measure(option)
  const next = { ...option, series: option.series.map(s => (s ? { ...s } : s)) }

  /* ---- 1) 空数据：给出友好占位，不展示误导性的空图例 ---- */
  if (!m.anyData) {
    const graphic = asArray(next.graphic)
    if (!graphic.length) {
      next.graphic = [{
        type: 'text', left: 'center', top: 'middle', silent: true, z: 1,
        style: { text: '暂无数据', fill: chartC.textMuted, fontSize: 13 },
      }]
    }
    if (next.legend) next.legend = { ...next.legend, show: false }
    return next
  }

  /* ---- 2) 图例过多：自动滚动，避免挤出画布 ---- */
  if (next.legend && next.legend.show !== false && next.legend.type !== 'scroll') {
    const legendCount = Array.isArray(next.legend.data)
      ? next.legend.data.length
      : m.series.length
    if (legendCount > ADAPT_LIMIT.series) {
      next.legend = { ...next.legend, type: 'scroll' }
    }
  }

  /* ---- 3) 类目轴标签：按密度防重叠 / 旋转 ---- */
  if (m.categoryAxes.length && m.categories > 0) {
    const adaptAxis = axis => {
      if (!axis || axis.type !== 'category') return axis
      const a = { ...axis, axisLabel: { ...(axis.axisLabel || {}) } }
      if (m.categories > ADAPT_LIMIT.categories) {
        if (a.axisLabel.hideOverlap === undefined) a.axisLabel.hideOverlap = true
        if (m.categories > ADAPT_LIMIT.denseCategories) {
          // 极密时允许抽稀；旋转后仍保留原轴结构
          if (!a.axisLabel.rotate && a.axisLabel.interval === 0) a.axisLabel.interval = 'auto'
          if (!a.axisLabel.rotate) a.axisLabel.rotate = 30
        }
      }
      return a
    }
    next.xAxis = Array.isArray(option.xAxis)
      ? option.xAxis.map(adaptAxis)
      : adaptAxis(option.xAxis)
  }

  /* ---- 4) boundaryGap:false 末位标签留白 ---- */
  if (m.xAxes.some(a => a && a.type === 'category' && a.boundaryGap === false)) {
    next.grid = ensureRightSpace(next.grid)
  }

  /* ---- 5a) 单扇区饼图：中心显示数值，避免只剩一个空心环 ---- */
  if (m.pieSlices === 1 && !asArray(next.graphic).length) {
    next.series = next.series.map(s => {
      if (!s || s.type !== 'pie') return s
      return {
        ...s,
        avoidLabelOverlap: false,
        label: {
          show: true,
          position: 'center',
          formatter: p => [
            `{v|${p.value}}`,
            `{n|${p.name} ${p.percent}%}`,
          ].join('\n'),
          rich: {
            v: { fontSize: 20, fontWeight: 700, color: chartC.text, lineHeight: 26 },
            n: { fontSize: 11, color: chartC.textMuted, lineHeight: 16 },
          },
        },
        labelLine: { show: false },
      }
    })
  }

  /* ---- 5) 饼图：扇区多时标签防重叠 / 收起外置标签 ---- */
  if (m.pieSlices > 5) {
    // 只有存在图例时才敢收起标签，否则分类信息会完全丢失
    const hasLegend = !!(next.legend && next.legend.show !== false)
    const dense = m.pieSlices > ADAPT_LIMIT.pieSlices && hasLegend
    next.series = next.series.map(s => {
      if (!s || s.type !== 'pie') return s
      const out = { ...s }
      if (dense && s.label && s.label.show !== false) {
        out.label = { ...s.label, show: false }
        out.labelLine = { ...(s.labelLine || {}), show: false }
        out.avoidLabelOverlap = true
      } else if (!out.labelLayout) {
        out.labelLayout = { hideOverlap: true }
      }
      return out
    })
  }

  /* ---- 6) 柱图：数据点多时数值标签防重叠 ---- */
  if (m.seriesPoints > ADAPT_LIMIT.barLabels) {
    next.series = next.series.map(s => {
      if (!s || s.type !== 'bar' || !s.label || s.label.show !== true || s.labelLayout) return s
      return { ...s, labelLayout: { hideOverlap: true } }
    })
  }

  return next
}

export default adaptChartOption

/**
 * ============================================================
 * 图表 option 工厂（项目级统一骨架）
 * ============================================================
 * 基于 chartTheme 的样式片段，提供柱图 / 折线 / 饼图的标准 option 骨架。
 * 目标：新页面/新图表不再逐条手写 grid / axis / legend / tooltip，
 *       统一从工厂拿到符合项目视觉规范的基线，再只覆盖业务数据与少量差异项。
 *
 * 设计约定：
 *   1. 返回的对象全部由 chartTheme 片段拼装，颜色用 var(--chart-xxx)，
 *      交给 BaseChart 的 resolveCssVars 统一解析，主题切换自动生效；
 *   2. 深合并调用方的 overrides（数组类字段如 series/data 直接替换，对象字段浅合并），
 *      既能复用骨架又能灵活定制；
 *   3. 工厂只产出“骨架 + 数据”，数据量自适应仍由 chartAdapt 在 setOption 前兜底；
 *   4. 老页面保留原 option 写法不受影响，工厂是增量能力，非破坏性替换。
 */
import {
  chartC, axisStyle, valueAxisStyle, tooltipStyle, legendStyle,
  gridStyle, barGradient, areaGradient, lineStyle, labelStyle,
  pieItemStyle, pieLabelRich, paletteAt,
} from './chartTheme.js'

/**
 * 覆盖项合并：
 *   - series 数组：按索引逐项合并（对象字段浅合并），这样调用方只写差异字段也不会丢 data；
 *   - 其它数组（如 xAxis.data）：整体替换；
 *   - 对象字段：浅合并；基本类型：直接替换。
 */
const merge = (base, extra = {}) => {
  const out = { ...base }
  for (const [k, v] of Object.entries(extra)) {
    if (k === 'series' && Array.isArray(v) && Array.isArray(base.series)) {
      out.series = base.series.map((s, i) => (v[i] ? { ...s, ...v[i] } : s))
      if (v.length > base.series.length) out.series.push(...v.slice(base.series.length))
    } else if (Array.isArray(v)) {
      out[k] = v
    } else if (v && typeof v === 'object' && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) {
      out[k] = { ...base[k], ...v }
    } else {
      out[k] = v
    }
  }
  return out
}

/**
 * 柱状图 option（支持单/多系列、渐变填充、数值标签）
 * @param {Object} cfg
 * @param {string[]} cfg.categories 类目轴数据
 * @param {Array<{name,data,color?,gradient?,label?:boolean,stack?:string}>} cfg.series 系列
 * @param {Object} cfg.extra 覆盖项（传给 ECharts 的其它 option 字段）
 */
export function createBarOpt({ categories = [], series = [], extra = {} } = {}) {
  const seriesOpt = series.map((s, i) => {
    const color = s.color || paletteAt(i)
    const item = {
      name: s.name,
      type: 'bar',
      data: s.data || [],
      itemStyle: { color: s.gradient ? barGradient(color) : color, borderRadius: [3, 3, 0, 0] },
      emphasis: { focus: 'series' },
    }
    if (s.stack) item.stack = s.stack
    if (s.barWidth) item.barWidth = s.barWidth
    if (s.barMaxWidth) item.barMaxWidth = s.barMaxWidth
    if (s.label) item.label = labelStyle(chartC.text)
    return item
  })
  const base = {
    tooltip: tooltipStyle({ trigger: 'axis', axisPointer: { type: 'shadow' } }),
    legend: legendStyle({ data: series.map(s => s.name) }),
    grid: gridStyle(),
    xAxis: { type: 'category', data: categories, ...axisStyle() },
    yAxis: { type: 'value', ...valueAxisStyle() },
    series: seriesOpt,
  }
  return merge(base, extra)
}

/**
 * 折线图 option（支持面积渐变、平滑、显示数值）
 * @param {Object} cfg
 * @param {string[]} cfg.categories 类目轴数据
 * @param {Array<{name,data,color?,area?,smooth?,showSymbol?,yAxisIndex?,label?:boolean}>} cfg.series 系列
 * @param {Object} cfg.extra 覆盖项
 */
export function createLineOpt({ categories = [], series = [], extra = {} } = {}) {
  const seriesOpt = series.map((s, i) => {
    const color = s.color || paletteAt(i)
    const item = {
      name: s.name,
      type: 'line',
      data: s.data || [],
      smooth: s.smooth !== false,
      showSymbol: s.showSymbol !== false,
      symbolSize: 6,
      lineStyle: lineStyle(color),
      itemStyle: { color },
      emphasis: { focus: 'series' },
    }
    if (s.area) item.areaStyle = { color: areaGradient(color) }
    if (s.yAxisIndex !== undefined) item.yAxisIndex = s.yAxisIndex
    if (s.label) item.label = labelStyle(color)
    return item
  })
  const base = {
    tooltip: tooltipStyle({ trigger: 'axis' }),
    legend: legendStyle({ data: series.map(s => s.name) }),
    grid: gridStyle(),
    xAxis: { type: 'category', data: categories, boundaryGap: false, ...axisStyle() },
    yAxis: { type: 'value', ...valueAxisStyle() },
    series: seriesOpt,
  }
  return merge(base, extra)
}

/**
 * 混合图 option（柱 / 线 / 双 Y 轴自由组合）
 * 面向项目中"柱+线+双轴"这类常见定制图，提供统一的 axis / grid / legend / tooltip 骨架，
 * 系列完全由调用方声明（type + 各系列自有配置），工厂只补公共四件套。
 * @param {Object} cfg
 * @param {string[]} cfg.categories 类目轴数据
 * @param {Array<Object>} cfg.series ECharts 原生 series 数组（含 type / yAxisIndex / itemStyle 等）
 * @param {Array<Object>} cfg.yAxis Y 轴数组（不传则用单个 value 轴）
 * @param {Object} cfg.extra 覆盖项
 */
export function createMixOpt({ categories = [], series = [], yAxis, extra = {} } = {}) {
  const base = {
    tooltip: tooltipStyle({ trigger: 'axis', axisPointer: { type: 'shadow' } }),
    legend: legendStyle({ data: series.map(s => s.name) }),
    grid: gridStyle(),
    xAxis: { type: 'category', data: categories, ...axisStyle() },
    yAxis: yAxis || [{ type: 'value', ...valueAxisStyle() }],
    series,
  }
  return merge(base, extra)
}

/**
 * 饼图 / 环形图 option（支持内外环、外置标签、中心数值）
 * @param {Object} cfg
 * @param {Array<{name,value,color?}>} cfg.data 扇区数据
 * @param {boolean} cfg.donut 是否环形
 * @param {boolean} cfg.label 是否显示外置标签（默认显示）
 * @param {Object} cfg.extra 覆盖项
 */
export function createPieOpt({ data = [], donut = false, label = true, extra = {} } = {}) {
  const radius = donut ? ['52%', '74%'] : '70%'
  const seriesOpt = {
    type: 'pie',
    radius,
    center: ['50%', '50%'],
    data: data.map((d, i) => ({ ...d, itemStyle: { ...pieItemStyle(), color: d.color || paletteAt(i) } })),
    ...pieItemStyle(),
    label: label ? pieLabelRich() : { show: false },
    labelLine: label ? { show: true } : { show: false },
    emphasis: { scale: true, scaleSize: 6 },
  }
  const base = {
    tooltip: tooltipStyle({ trigger: 'item', formatter: '{b}: {c} ({d}%)' }),
    legend: legendStyle({ type: 'scroll', bottom: 0, data: data.map(d => d.name) }),
    series: [seriesOpt],
  }
  return merge(base, extra)
}

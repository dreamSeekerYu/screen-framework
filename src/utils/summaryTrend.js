/**
 * 汇总数趋势图（总量 + 完成 双线）统一 option 生成器
 * ------------------------------------------------------------------
 * 供「周度工作计划 / 周度思考 / 体系变更管理 / 集成工厂培训开展」等页面复用。
 * 横轴为周期（周/月，由页面切换器决定传入顺序），两条折线：
 *   - 总量：每期业务的汇总数（计划项 / 任务 / 变更次数 / 培训场次）
 *   - 完成：每期对应的完成数（已完成 / 已完成计划 / 已完成变更 / 考核合格）
 *
 * 数据升序传入（早→晚），保证折线从左到右按时间推进。
 * 所有样式来自 chartTheme，四主题自动成套。
 */
import {
  chartC, axisStyle, valueAxisStyle, tooltipStyle, legendStyle, gridStyle, areaGradient,
} from './chartTheme.js'

/**
 * @param {Object} cfg
 * @param {Array<{label:string,total:number,done:number}>} cfg.points 升序周期点
 * @param {string} cfg.totalName 总量系列名（如「计划项数」）
 * @param {string} cfg.doneName  完成系列名（如「已完成」）
 * @param {string} [cfg.unit]    数值单位（用于 tooltip / 轴名，如「项」「场」）
 * @param {number} [cfg.limit]   最多显示周期数（默认全量）
 * @returns {Object} ECharts option
 */
export function buildSummaryTrendOption({ points = [], totalName = '总量', doneName = '完成', unit = '', limit } = {}) {
  const list = (limit && limit > 0 ? points.slice(-limit) : points)
    .filter(p => p && p.label != null)
  const labels = list.map(p => p.label)
  const totals = list.map(p => Number(p.total) || 0)
  const dones = list.map(p => Number(p.done) || 0)
  const axisName = unit ? `（${unit}）` : ''

  const line = (name, data, color) => ({
    name,
    type: 'line',
    data,
    smooth: true,
    connectNulls: true,
    symbol: 'circle',
    symbolSize: 6,
    lineStyle: { width: 2.5, color },
    itemStyle: { color, borderWidth: 2, borderColor: chartC.cardBg },
    areaStyle: { color: areaGradient(color, 22, 2) },
    emphasis: { focus: 'series' },
  })

  return {
    // boundaryGap:false 首尾类目点贴边，右侧留 32px 防止末尾周期标签被裁切
    grid: gridStyle({ top: 34, right: 32, bottom: 4, left: 4 }),
    tooltip: tooltipStyle({
      trigger: 'axis',
      axisPointer: { type: 'line' },
      formatter: params => {
        if (!params?.length) return ''
        const name = params[0].axisValueLabel ?? ''
        const rows = params.map(p => `${p.marker}${p.seriesName}：${p.value ?? 0}${unit}`)
        // 完成率：完成 / 总量
        const totalP = params.find(p => p.seriesName === totalName)
        const doneP = params.find(p => p.seriesName === doneName)
        const t = Number(totalP?.value) || 0
        const d = Number(doneP?.value) || 0
        const rate = t > 0 ? `${Math.round(d / t * 100)}%` : '—'
        return `${name}<br/>${rows.join('<br/>')}<br/>完成率：${rate}`
      },
    }),
    legend: legendStyle({ top: 0, right: 8, data: [totalName, doneName], itemWidth: 12, itemHeight: 8 }),
    xAxis: { type: 'category', data: labels, boundaryGap: false, ...axisStyle() },
    yAxis: { type: 'value', name: axisName || undefined, ...valueAxisStyle() },
    series: [
      line(totalName, totals, chartC.primary),
      line(doneName, dones, chartC.success),
    ],
  }
}

import { computed } from 'vue'
import { fmtNum } from '@/utils/packRiskRules.js'
import { chartC, tooltipStyle, legendStyle, axisStyle, valueAxisStyle } from '@/utils/chartTheme.js'
import { packChartTheme } from '../packChartTheme.js'
import { statusColor } from '../packFormat.js'

/**
 * 总览仪表盘：KPI 行、客户健康度矩阵、趋势/雷达图
 * @param {object} ctx 由 usePackData() 提供的响应式引用
 */
export function usePackOverview({ packData, insight, a1, a2, a3, m5, m6, riskOf }) {
  const fmt = (v) => fmtNum(v)

  /* ========== KPI 行（副标题动态生成，消除写死文案） ========== */
  const overviewKpis = computed(() => {
    if (!insight.value) return []
    const peaks = insight.value.peaks
    const kpiOf = (peak, title) => {
      const o = peak.owner
      let status = 'success'
      let sub = '窗口内无超标记录'
      if (o && o.target && peak.value > o.target) {
        status = o.ratio >= 3 ? 'danger' : 'warning'
        sub = `⚡ ${o.name} ${o.week || ''} 超目标${o.ratio}倍`
      } else if (o) {
        sub = `峰值出现在 ${o.name} ${o.week || ''}，未超目标`
      }
      return { title, value: peak.value, sub, status }
    }
    // 需关注客户数由规则引擎评分推导（不再使用写死的 meta.status）
    const focusCount = insight.value.riskScores.filter(r => r.level !== 'success').length
    return [
      { title: '监控客户数量', value: packData.totalCustomers,
        sub: focusCount ? `${focusCount} 家客户需关注` : '全部客户达标',
        status: focusCount ? 'warning' : 'success' },
      kpiOf(peaks.km0, '0KM PPM峰值'),
      kpiOf(peaks.km3, '3MIS PPM峰值'),
      kpiOf(peaks.km12, '12MIS PPM峰值'),
    ]
  })

  /* ========== 客户概览卡片（健康度矩阵） ========== */

  /** 0KM PPM sparkline（SVG 折线，归一化到 100×26 视口） */
  function sparkOf(cust) {
    if (!cust) return { points: '0,24 100,24', color: 'success' }
    const field = cust.isM6 ? 'ppmApp' : 'actual0km'
    const labels = [...(cust.months || []), ...(cust.weeks || []).filter(w => /WK\d+/.test(w))]
    const m = cust.metrics[field]
    const vals = labels.map(l => Number(m?.values?.[l] ?? 0))
    const max = Math.max(...vals, 1)
    const n = vals.length
    const pts = n === 0
      ? '0,24 100,24'
      : vals.map((v, i) => `${n === 1 ? 50 : (i / (n - 1)) * 100},${24 - (v / max) * 20}`).join(' ')
    const target = cust.kpi.km0.target || 0
    const last = vals[vals.length - 1] || 0
    const color = target && last > target ? 'danger' : (target && last > target * 0.5 ? 'warning' : 'success')
    return { points: pts, color }
  }

  function buildACard(c) {
    const k = c.kpi
    const risk = riskOf(c.key)
    const periods = c.isM6 ? ['km0', 'km3'] : ['km0', 'km3', 'km6', 'km12']
    const metrics = periods.map(pk => {
      const item = k[pk]
      const lbl = c.isM6 ? item.label : ({ km0: '0KM PPM', km3: '3MIS PPM', km6: '6MIS PPM', km12: '12MIS PPM' }[pk])
      const over = item.target && item.ppm > item.target
      const value = item.ppm <= 0
        ? '0 达标'
        : `${fmt(item.ppm)}${item.peakWeek ? ' (' + item.peakWeek + ')' : ''}${!over ? ' 达标' : ''}`
      return { label: lbl, value, colorClass: over ? 'text-red' : statusColor(item.status) }
    })
    const spark = sparkOf(c)
    return {
      key: c.key,
      name: c.meta.name,
      riskLevel: risk.level,
      riskText: `${risk.text} · ${risk.score}分`,
      metrics,
      passRate: c.passRate,
      ringColor: risk.level,
      sparkPoints: spark.points,
      sparkColor: spark.color,
      remark: `${c.passRate}% 周期达标${risk.level !== 'success' ? '，存在超标周期需关注' : '，整体表现稳定'}`,
    }
  }

  const overviewCards = computed(() => {
    if (!insight.value) return []
    // 全部客户（含新增 sheet）各出一张卡；四周期客户展示 4 项，老 M6 结构展示外观/性能 2 项
    return (packData.customers || []).map(c => buildACard(c))
  })

  /* ========== 总览：0KM 趋势对比（时间轴由数据推导，不再写死） ========== */
  const overviewTrendOption = computed(() => {
    const list = (packData.customers || []).filter(Boolean)
    if (!list.length) return {}
    // 月份取各客户并集（保持时间顺序），周取最近 5 个
    const months = [...new Set(list.flatMap(c => c.months || []))]
    const weeks = [...new Set(list.flatMap(c => c.weeks || []))].slice(-5)
    const labels = [...months, ...weeks]
    const seriesOf = (cust, field) => labels.map(l => Number(cust.metrics[field]?.values[l] ?? 0))
    const mk = (name, data) => ({ name, type: 'line', data, smooth: true, symbol: 'circle', symbolSize: 6 })
    // 四周期客户取 0KM 实际；老 M6 结构取外观 PPM
    const series = list.map(c => {
      const field = c.isM6 ? 'ppmApp' : 'actual0km'
      return mk(c.meta.name, seriesOf(c, field))
    })
    return {
      ...packChartTheme(),
      legend: legendStyle({ data: list.map(c => c.meta.name), top: 0 }),
      xAxis: { ...axisStyle(), type: 'category', data: labels },
      yAxis: { ...valueAxisStyle(), type: 'value', name: 'PPM' },
      series,
    }
  })

  /* ========== 总览：雷达图（各维度得分由目标/实际实时计算） ========== */
  const overviewRadarOption = computed(() => {
    if (!insight.value) return {}
    const { radarOf, radarIndicators } = insight.value
    const mk = (name, cust) => ({ value: radarOf(cust), name, areaStyle: { opacity: 0.1 } })
    const list = (packData.customers || []).filter(Boolean)
    return {
      ...packChartTheme(),
      tooltip: tooltipStyle({ trigger: 'item' }),
      // 图例独占顶部一行：scroll 防溢出，适中间隙与图标，避免客户名相互挤压
      legend: legendStyle({
        data: list.map(c => c.meta.name), top: 2, type: 'scroll', itemGap: 12,
        itemWidth: 12, itemHeight: 8,
      }),
      radar: {
        // 中心下移 + 半径收缩，给顶部图例留出独立区带，轴名不再顶到图例上
        center: ['50%', '58%'],
        radius: '62%',
        indicator: radarIndicators,
        axisName: { color: chartC.textMuted, fontSize: 11 },
        splitArea: { areaStyle: { color: ['color-mix(in srgb, var(--color-primary) 2%, transparent)', 'color-mix(in srgb, var(--color-primary) 5%, transparent)'] } },
        axisLine: { lineStyle: { color: chartC.axisLine } },
      },
      series: [{
        type: 'radar',
        data: list.map(c => mk(c.meta.name, c)).filter(d => d.value),
      }],
    }
  })

  return {
    overviewKpis,
    overviewCards,
    overviewTrendOption,
    overviewRadarOption
  }
}

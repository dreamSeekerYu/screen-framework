<template>
  <div class="rv-screen">
    <ScreenHeader title="不合格品评审" subtitle="NCR Review">
      <template #right>
        <div class="rv-dim-switch">
          <button :class="{ active: dimension === 'week' }" @click="setDimension('week')">周度</button>
          <button :class="{ active: dimension === 'month' }" @click="setDimension('month')">月度</button>
        </div>
        <button class="rv-detail-btn" @click="openDetail">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round"
                  d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/>
          </svg>
          查看明细台账
        </button>
      </template>
    </ScreenHeader>

    <div v-if="loading" class="rv-state">数据加载中…</div>
    <div v-else-if="error" class="rv-state rv-state--err">数据加载失败：{{ error }}</div>
    <template v-else>
      <div class="rv-body">
        <div class="rv-period-bar">
          <div class="rv-source-group">
            <span class="rv-source"><i></i>汇总数据：周报源数据 · 十二、不合格品开单数量</span>
            <span class="rv-source rv-source--top"><i></i>TOP 重要问题：不合格品评审单明细 · 不参与关闭率</span>
          </div>
          <select v-model="period" class="rv-period-select" :title="`选择${dimension === 'week' ? '周次' : '月份'}`">
            <option value="all">全部周期</option>
            <option v-for="p in periodOptions" :key="p.key" :value="p.key">{{ p.label }}</option>
          </select>
          <StatusTag type="info" effect="light" size="small"
                     :text="`${currentLabel} · ${dimension === 'week' ? '周度' : '月度'}`" round />
        </div>

        <StatCardRow :gap="12" :min-card-width="180" :max-card-width="420">
          <StatCard v-for="(c, i) in mergedKpis" :key="i"
                    :theme="c.theme" :status="c.status" :title="c.title" :value="c.value"
                    :unit="c.unit" :sub-title="c.subTitle" :icon-type="c.iconType"
                    :count-up="true" animated :animation-delay="i * 70" />
        </StatCardRow>

        <SummaryBar :type="mergedSummary.type" :icon="mergedSummary.icon">
          {{ mergedSummary.text }}
          <template #tags>
            <StatusTag v-for="(t, i) in mergedSummary.tags" :key="i" :text="t.text" :type="t.type"
                       effect="plain" size="small" round />
          </template>
        </SummaryBar>

        <div class="rv-grid rv-grid--merged">
          <!-- 卡片1：全量关闭率 + TOP 评审单趋势 -->
          <ScreenCard class="rv rv-trend" :show-corners="false">
            <template #title><div class="rv-title">开单关闭率与 TOP 评审趋势</div></template>
            <template #subTitle><div class="rv-sub">最近 {{ trendLimit }}{{ trendUnit }} · 全量关闭率 + TOP 重要问题数</div></template>
            <BaseChart :option="mergedTrendOpt" class="rv-chart" />
          </ScreenCard>

          <!-- 卡片2：开单量与关闭量 -->
          <ScreenCard class="rv rv-volume" :show-corners="false">
            <template #title><div class="rv-title">开单量与关闭量</div></template>
            <template #subTitle><div class="rv-sub">最近 {{ trendLimit }}{{ trendUnit }} · 全量口径 · 开单数 / 关闭数</div></template>
            <BaseChart :option="volumeOpt" class="rv-chart" />
          </ScreenCard>

          <!-- 卡片3：各车间关闭率趋势 -->
          <ScreenCard class="rv rv-ws-trend" :show-corners="false">
            <template #title><div class="rv-title">各车间关闭率趋势</div></template>
            <template #subTitle><div class="rv-sub">最近 {{ trendLimit }}{{ trendUnit }} · 全量口径 · 关闭数 / 开单数</div></template>
            <BaseChart :option="workshopTrendOpt" class="rv-chart" />
          </ScreenCard>

          <!-- 卡片4：车间开单对比 -->
          <ScreenCard class="rv rv-ws-compare" :show-corners="false">
            <template #title><div class="rv-title">车间开单对比</div></template>
            <template #subTitle><div class="rv-sub">{{ currentLabel }} · 开单数 / 关闭率 / TOP 问题数</div></template>
            <BaseChart :option="workshopCompareOpt" class="rv-chart" />
          </ScreenCard>

          <!-- 卡片5：TOP 不良类型结构 -->
          <ScreenCard class="rv rv-type" :show-corners="false">
            <template #title><div class="rv-title">TOP 不良类型结构</div></template>
            <template #subTitle><div class="rv-sub">{{ currentLabel }} · TOP 台账 · {{ topStats.typeDist.length }} 类动态识别</div></template>
            <BaseChart :option="typePieOpt" class="rv-chart" />
          </ScreenCard>

          <!-- 卡片6：关键事实 -->
          <ScreenCard class="rv rv-facts" :show-corners="false">
            <template #title><div class="rv-title">关键事实</div></template>
            <template #subTitle><div class="rv-sub">{{ currentLabel }} · 汇总 + TOP 数据要点</div></template>
            <template #extra>
              <StatusTag type="info" effect="light" size="small" :text="`${mergedFacts.length} 条`" round />
            </template>
            <div class="rv-facts-list">
              <p v-for="(f, i) in mergedFacts" :key="i" class="rv-fact">
                <span class="rv-fact__dot" :style="{ background: factColors[i % factColors.length] }"></span>
                <span v-html="f"></span>
              </p>
            </div>
          </ScreenCard>
        </div>
      </div>
    </template>

    <ReviewDetail v-model="detailVisible" :reviews="topModel?.reviews || []" :dimension="dimension"
                  :periods="topPeriodOptions" :initial-period="period" :workshops="topModel?.workshops || []"
                  :levels="topModel?.levels || []" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, nextTick } from 'vue'
import ScreenHeader from '@/components/layout/ScreenHeader.vue'
import ScreenCard from '@/components/common/ScreenCard.vue'
import StatCard from '@/components/common/StatCard.vue'
import StatCardRow from '@/components/common/StatCardRow.vue'
import SummaryBar from '@/components/common/SummaryBar.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import BaseChart from '@/components/chart/BaseChart.vue'
import ReviewDetail from './ReviewDetail.vue'
import { loadData } from '@/utils/dataLoader.js'
import { parseReview, statsForPeriod, reviewTrend } from '@/utils/parseReview.js'
import {
  parseWeeklyDefect, weeklyDefectPeriods, weeklyDefectStats, weeklyDefectTrend,
} from '@/utils/parseWeeklyDefect.js'
import {
  chartC, axisStyle, valueAxisStyle, tooltipStyle, legendStyle,
  gridStyle, barGradient, areaGradient, paletteAt, lineStyle, pieItemStyle,
} from '@/utils/chartTheme.js'
import { escapeHtml } from '@/utils/html.js'

const loading = ref(true)
const error = ref('')
const fullModel = ref(null)
const topModel = ref(null)
const dimension = ref('week')
const period = ref('all')
const detailVisible = ref(false)

const factColors = [chartC.primary, chartC.info, chartC.warning, chartC.success, chartC.danger, chartC.accent]
const TREND_LIMIT = { week: 24, month: 12 }
const pct = (v, total) => (total > 0 ? Math.round(v / total * 100) : 0)
const fmt = v => (v == null || isNaN(+v)) ? '—' : (+v).toLocaleString('zh-CN')
const rateText = v => ((v || 0) * 100).toFixed(1)

/** 默认选中最新有数据的全量周期；下拉按「近期在上、远期在下」展示 */
function defaultPeriod() {
  const list = weeklyDefectPeriods(fullModel.value, dimension.value)
  return list.length ? list[list.length - 1].key : 'all'
}

onMounted(async () => {
  try {
    const [weeklyRaw, topRaw] = await Promise.all([
      loadData('周报源数据.json'),
      loadData('不合格品评审单明细.json'),
    ])
    fullModel.value = parseWeeklyDefect(weeklyRaw.sheets || [])
    topModel.value = parseReview(topRaw.sheets || [])
    period.value = defaultPeriod()
    await nextTick()
    window.dispatchEvent(new Event('resize'))
  } catch (e) {
    error.value = e.message || String(e)
  } finally {
    loading.value = false
  }
})

function setDimension(d) {
  if (dimension.value === d) return
  dimension.value = d
  period.value = defaultPeriod()
}

const fullPeriods = computed(() => weeklyDefectPeriods(fullModel.value, dimension.value))
const topPeriods = computed(() => dimension.value === 'week' ? (topModel.value?.weeks || []) : (topModel.value?.months || []))
const periodOptions = computed(() => [...fullPeriods.value].reverse())
const topPeriodOptions = computed(() => [...topPeriods.value].reverse())
const currentLabel = computed(() => period.value === 'all'
  ? '全部周期'
  : (fullPeriods.value.find(p => p.key === period.value)?.label
    || topPeriods.value.find(p => p.key === period.value)?.label
    || period.value))

const fullStats = computed(() => weeklyDefectStats(fullModel.value, dimension.value, period.value) || {
  opened: 0, closed: 0, rate: 0, workshopDist: [], prev: null,
})
const topStats = computed(() => statsForPeriod(topModel.value, dimension.value, period.value) || {
  count: 0, closed: 0, scrap: 0, qty: 0, closeRate: 0, avgHours: 0,
  workshopDist: [], levelDist: [], typeDist: [], statusDist: [], timingDist: [],
  multiCount: 0, topWorkshop: { name: '—', count: 0 }, topType: { name: '—', count: 0 },
})
const topFactStats = computed(() => (topStats.value.count ? topStats.value : statsForPeriod(topModel.value, dimension.value, 'all')))

const trendLimit = computed(() => TREND_LIMIT[dimension.value] || 24)
const trendUnit = computed(() => (dimension.value === 'week' ? '周' : '个月'))
/** 合并周期（全量 + TOP）后的最近 N 个周期，作为两张趋势图统一 X 轴 */
const trendRows = computed(() => {
  const map = new Map()
  for (const r of weeklyDefectTrend(fullModel.value, dimension.value)) {
    map.set(r.key, { ...r, top: 0, hasFull: true })
  }
  for (const r of reviewTrend(topModel.value, dimension.value)) {
    const cur = map.get(r.key) || {
      key: r.key, label: r.label, opened: 0, closed: 0, rate: null, hasFull: false, top: 0,
    }
    cur.top = r.count || 0
    map.set(r.key, cur)
  }
  const all = [...map.values()].sort((a, b) =>
    String(a.key).localeCompare(String(b.key), 'zh-CN', { numeric: true }))
  return all.slice(-trendLimit.value)
})
/** 与 trendRows 同范围的全量周期行（用于开单量图，避免空尾段） */
const fullTrendRows = computed(() => {
  const keys = new Set(trendRows.value.map(r => r.key))
  return weeklyDefectTrend(fullModel.value, dimension.value).filter(r => keys.has(r.key))
})

/* ---------- 合并统计栏 ---------- */
const mergedKpis = computed(() => {
  const s = fullStats.value
  const t = topStats.value
  const prev = s.prev
  const delta = prev && prev.rate ? (s.rate - prev.rate) * 100 : null
  return [
    { theme: 'kpi-side', status: 'cyan', title: '开单总数', value: fmt(s.opened), unit: '单',
      subTitle: `汇总数据 · ${currentLabel.value}`, iconType: 'text_card' },
    { theme: 'kpi-side', status: 'success', title: '已关闭数', value: fmt(s.closed), unit: '单',
      subTitle: `待关闭 ${fmt(Math.max(0, s.opened - s.closed))} 单`, iconType: 'ring' },
    { theme: 'kpi-side', status: s.rate >= 0.95 ? 'success' : 'warning', title: '关闭率',
      value: rateText(s.rate), unit: '%', subTitle: '已关闭 / 开单总数', iconType: 'x_y_up' },
    { theme: 'kpi-side', status: delta == null ? 'info' : (delta >= 0 ? 'success' : 'warning'),
      title: '关闭率环比', value: delta == null ? '—' : `${delta > 0 ? '+' : ''}${delta.toFixed(1)}`, unit: 'pp',
      subTitle: prev ? `上期 ${prev.label} ${rateText(prev.rate)}%` : '无上期数据', iconType: 'right' },
    { theme: 'kpi-side', status: 'info', title: 'TOP 重要评审单', value: fmt(t.count), unit: '单',
      subTitle: `TOP 台账 · ${currentLabel.value}`, iconType: 'text_card' },
    { theme: 'kpi-side', status: 'danger', title: 'TOP 报废支数', value: fmt(t.scrap), unit: '支',
      subTitle: `涉及 ${fmt(t.qty)} 支 · 报废率 ${t.scrapRate}%`, iconType: 'text_card' },
  ]
})

const mergedSummary = computed(() => {
  const s = fullStats.value
  const t = topStats.value
  return {
    type: 'info',
    icon: 'info',
    text: `${currentLabel.value}全量开单 ${fmt(s.opened)} 单、关闭 ${fmt(s.closed)} 单，关闭率 ${rateText(s.rate)}%；` +
      `同期 TOP 台账登记 ${fmt(t.count)} 张重要评审单、报废 ${fmt(t.scrap)} 支` +
      (t.topWorkshop?.name && t.topWorkshop.name !== '—' ? `，${escapeHtml(t.topWorkshop.name)} 车间 ${t.topWorkshop.count} 单居首` : '') +
      `（TOP 口径独立，不参与关闭率计算）。`,
    tags: [
      { text: '汇总数据 · 周报源数据', type: 'info' },
      { text: `TOP 评审单 ${fmt(t.count)} 张 · 口径独立`, type: 'warning' },
    ],
  }
})

/* ---------- 卡片1：全量关闭率 + TOP 评审单趋势 ---------- */
const mergedTrendOpt = computed(() => {
  const rows = trendRows.value
  const rates = rows.map(r => (r.hasFull ? +rateText(r.rate) : null))
  const values = rates.filter(v => v != null)
  const min = values.length ? Math.max(80, Math.floor(Math.min(...values)) - 1) : 90
  return {
    color: [chartC.primary, chartC.warning],
    tooltip: {
      ...tooltipStyle(), trigger: 'axis',
      formatter: params => {
        const item = rows[params[0]?.dataIndex ?? 0]
        if (!item) return ''
        const lines = [item.label]
        if (item.hasFull) {
          lines.push(`关闭率 <b>${rateText(item.rate)}%</b><br/>关闭 ${fmt(item.closed)} / 开单 ${fmt(item.opened)} 单`)
        }
        lines.push(`TOP 评审单 <b>${fmt(item.top)}</b> 张`)
        return lines.join('<br/>')
      },
    },
    legend: { ...legendStyle(), data: ['全量关闭率', 'TOP 评审单数'] },
    grid: gridStyle({ left: 46, right: 44, top: 38, bottom: 32 }),
    xAxis: { type: 'category', data: rows.map(r => r.label), ...axisStyle(), axisLabel: { ...axisStyle().axisLabel, interval: 'auto' } },
    yAxis: [
      { type: 'value', min, max: 100, ...valueAxisStyle(), axisLabel: { ...valueAxisStyle().axisLabel, formatter: '{value}%' } },
      { type: 'value', name: 'TOP', min: 0, ...valueAxisStyle(), splitLine: { show: false },
        axisLabel: { ...valueAxisStyle().axisLabel, fontSize: 9 } },
    ],
    series: [
      { name: 'TOP 评审单数', type: 'bar', yAxisIndex: 1, barWidth: '38%', data: rows.map(r => r.top),
        itemStyle: { color: barGradient(chartC.warning), borderRadius: [4, 4, 0, 0] }, z: 2 },
      { name: '全量关闭率', type: 'line', yAxisIndex: 0, smooth: true, symbolSize: 5,
        data: rates, connectNulls: false, lineStyle: lineStyle(chartC.primary),
        itemStyle: { color: chartC.primary }, areaStyle: areaGradient(chartC.primary, 20, 2), z: 4 },
    ],
  }
})

/* ---------- 卡片2：开单量与关闭量 ---------- */
const volumeOpt = computed(() => {
  const rows = fullTrendRows.value
  return {
    color: [chartC.primary, chartC.success],
    tooltip: { ...tooltipStyle(), trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { ...legendStyle(), data: ['开单数', '关闭数'] },
    grid: gridStyle({ left: 46, right: 20, top: 38, bottom: 32 }),
    xAxis: { type: 'category', data: rows.map(r => r.label), ...axisStyle(), axisLabel: { ...axisStyle().axisLabel, interval: 'auto' } },
    yAxis: { type: 'value', ...valueAxisStyle() },
    series: [
      { name: '开单数', type: 'bar', barWidth: '46%', data: rows.map(r => r.opened),
        itemStyle: { color: barGradient(chartC.primary), borderRadius: [4, 4, 0, 0] } },
      { name: '关闭数', type: 'line', smooth: true, symbolSize: 4,
        data: rows.map(r => r.closed), lineStyle: lineStyle(chartC.success), itemStyle: { color: chartC.success } },
    ],
  }
})

/* ---------- 卡片3：各车间关闭率趋势 ---------- */
const workshopTrendOpt = computed(() => {
  const rows = fullTrendRows.value
  const keys = new Set(rows.map(r => r.key))
  const periods = weeklyDefectPeriods(fullModel.value, dimension.value).filter(p => keys.has(p.key))
  const names = fullModel.value?.workshops || []
  const matrix = names.map(name => ({
    name,
    values: periods.map(p => p.workshops?.find(ws => ws.name === name)?.rate || 0),
  }))
  const series = matrix.map((m, i) => ({
    name: m.name, type: 'line', smooth: true, showSymbol: rows.length <= 14, symbolSize: 4,
    connectNulls: false,
    data: m.values.map(v => (v > 0 ? +rateText(v) : null)),
    lineStyle: lineStyle(paletteAt(i)), itemStyle: { color: paletteAt(i) },
  }))
  const values = series.flatMap(s => s.data).filter(v => v != null)
  const min = values.length ? Math.max(60, Math.floor(Math.min(...values)) - 1) : 80
  return {
    color: names.map((_, i) => paletteAt(i)),
    tooltip: {
      ...tooltipStyle(), trigger: 'axis',
      formatter: params => {
        if (!params.length) return ''
        const lines = [params[0].axisValue]
        for (const p of params) {
          if (p.value == null) continue
          lines.push(`${p.marker}${p.seriesName} <b>${(+p.value).toFixed(1)}%</b>`)
        }
        return lines.join('<br/>')
      },
    },
    legend: { ...legendStyle(), type: 'scroll', data: names,
      textStyle: { ...legendStyle().textStyle, fontSize: 10 } },
    grid: gridStyle({ left: 46, right: 20, top: 38, bottom: 32 }),
    xAxis: { type: 'category', data: rows.map(r => r.label), ...axisStyle(), axisLabel: { ...axisStyle().axisLabel, interval: 'auto' } },
    yAxis: { type: 'value', min, max: 100, ...valueAxisStyle(), axisLabel: { ...valueAxisStyle().axisLabel, formatter: '{value}%' } },
    series,
  }
})

/* ---------- 卡片4：车间开单对比（汇总 + TOP） ---------- */
const workshopCompareOpt = computed(() => {
  const topMap = new Map(topStats.value.workshopDist.map(w => [w.name, w.count]))
  const d = fullStats.value.workshopDist
    .filter(w => w.opened > 0)
    .map(w => ({ name: w.name, opened: w.opened, rate: w.rate, top: topMap.get(w.name) || 0 }))
  for (const w of topStats.value.workshopDist) {
    if (!d.some(x => x.name === w.name)) d.push({ name: w.name, opened: 0, rate: 0, top: w.count })
  }
  d.sort((a, b) => a.opened - b.opened || a.name.localeCompare(b.name, 'zh-CN'))
  return {
    tooltip: {
      ...tooltipStyle(), trigger: 'axis', axisPointer: { type: 'shadow' },
      formatter: params => {
        const item = d[params[0]?.dataIndex ?? 0]
        if (!item) return ''
        return `${escapeHtml(item.name)}<br/>开单数 ${fmt(item.opened)} 单<br/>关闭率 ${rateText(item.rate)}%<br/>TOP 问题 ${fmt(item.top)} 张`
      },
    },
    grid: gridStyle({ left: 52, right: 86, top: 20, bottom: 28 }),
    xAxis: { type: 'value', ...valueAxisStyle() },
    yAxis: { type: 'category', data: d.map(x => x.name), ...axisStyle() },
    series: [{
      type: 'bar', barWidth: '52%',
      data: d.map(x => ({
        value: x.opened,
        itemStyle: { color: barGradient(x.top > 0 ? chartC.warning : chartC.primary), borderRadius: [0, 5, 5, 0] },
      })),
      label: {
        show: true, position: 'right', fontSize: 9, color: chartC.textMuted,
        formatter: p => {
          const x = d[p.dataIndex]
          return `${fmt(x.opened)} · ${rateText(x.rate)}% · TOP ${x.top}`
        },
      },
    }],
  }
})

/* ---------- 卡片5：TOP 不良类型结构（TOP 口径，不参与关闭率） ---------- */
const typePieOpt = computed(() => {
  const d = topStats.value.typeDist || []
  return {
    tooltip: { ...tooltipStyle(), trigger: 'item', formatter: '{b}: <b>{c}</b> 张 ({d}%)' },
    legend: { ...legendStyle(), type: 'scroll', orient: 'vertical', right: 6, top: 'middle',
      textStyle: { ...legendStyle().textStyle, fontSize: 10 } },
    series: [{
      name: 'TOP 不良类型', type: 'pie', radius: ['40%', '66%'], center: ['36%', '52%'],
      avoidLabelOverlap: true, itemStyle: pieItemStyle(),
      label: { show: true, formatter: '{d}%', fontSize: 10, color: chartC.textSecondary },
      labelLine: { length: 6, length2: 6 },
      data: d.map((x, i) => ({ name: x.name, value: x.count, itemStyle: { color: paletteAt(i) } })),
    }],
  }
})

/* ---------- 卡片6：合并关键事实 ---------- */
const mergedFacts = computed(() => {
  const s = fullStats.value
  const t = topFactStats.value
  const list = []
  if (s.bestWorkshop && s.worstWorkshop) {
    list.push(`<b>关闭率分化：</b>${escapeHtml(s.bestWorkshop.name)} ${rateText(s.bestWorkshop.rate)}% 最优，${escapeHtml(s.worstWorkshop.name)} ${rateText(s.worstWorkshop.rate)}% 最低，相差 ${((s.bestWorkshop.rate - s.worstWorkshop.rate) * 100).toFixed(1)} 个百分点。`)
  }
  const peak = [...fullTrendRows.value].sort((a, b) => b.opened - a.opened)[0]
  if (peak) list.push(`<b>开单峰值：</b>${escapeHtml(peak.label)}开单 ${fmt(peak.opened)} 单为周期内最高，关闭率 ${rateText(peak.rate)}%，建议列为专项复盘对象。`)
  if (t.topWorkshop?.name && t.topWorkshop.name !== '—') {
    list.push(`<b>TOP 集中车间：</b>${escapeHtml(t.topWorkshop.name)}登记 ${t.topWorkshop.count} 张重要评审单，占台账 ${pct(t.topWorkshop.count, t.count)}%，应优先配置整改资源。`)
  }
  if (t.topType?.name && t.topType.name !== '—') {
    list.push(`<b>TOP 主因类别：</b>以${escapeHtml(t.topType.name)}为主（${t.topType.count} 张），可从源头类别治理切入。`)
  }
  const worstScrap = [...(t.workshopDist || [])].sort((a, b) => b.scrap - a.scrap)[0]
  if (worstScrap && worstScrap.scrap > 0) {
    list.push(`<b>报废重点：</b>${escapeHtml(worstScrap.name)}车间报废 ${fmt(worstScrap.scrap)} 支居首，应优先分析报废原因。`)
  }
  const slow = (t.timingDist || []).find(x => />48/.test(x.name))
  if (slow) list.push(`<b>时效短板：</b>${escapeHtml(slow.name)}共 ${slow.count} 张，占 TOP 台账 ${pct(slow.count, t.count)}%，需加强闭环跟踪。`)
  return list.slice(0, 6)
})

/* ---------- 明细台账弹窗 ---------- */
function openDetail() { detailVisible.value = true }
</script>

<style lang="scss" scoped>
.rv-screen { width: 100%; height: 100%; display: flex; flex-direction: column; overflow: hidden; }
.rv-state { flex: 1; display: flex; align-items: center; justify-content: center; color: var(--color-text-secondary); }
.rv-state--err { color: var(--color-danger); }

.rv-dim-switch {
  display: flex; padding: 2px; gap: 2px;
  border: 1px solid var(--color-border-light); border-radius: 20px; background: var(--color-bg-soft);
  button {
    padding: 5px 16px; font-size: 12px; font-weight: 500; font-family: inherit; cursor: pointer;
    color: var(--color-text-secondary); background: transparent; border: none; border-radius: 16px;
    transition: color .2s, background .2s, box-shadow .2s;
    &:hover:not(.active) { color: var(--color-text-primary); background: var(--color-bg-hover); }
    &.active { background: var(--color-primary); color: var(--color-on-primary); box-shadow: 0 2px 8px color-mix(in srgb, var(--color-primary) 30%, transparent); }
    &:focus-visible { outline: 2px solid var(--color-primary-light); outline-offset: 2px; }
  }
}
.rv-period-select {
  padding: 6px 14px; font-size: 12px; font-family: inherit; cursor: pointer;
  color: var(--color-text-primary); background: var(--color-bg-soft);
  border: 1px solid var(--color-border-light); border-radius: 20px;
  transition: border-color .2s, box-shadow .2s;
  &:hover { border-color: var(--color-border); }
  &:focus { outline: none; border-color: var(--color-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 14%, transparent); }
}
.rv-detail-btn {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 6px 15px; font-size: 12px; font-weight: 500; font-family: inherit; cursor: pointer;
  color: var(--color-on-primary); border: none; border-radius: 20px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-primary-dark));
  box-shadow: 0 3px 10px color-mix(in srgb, var(--color-primary) 24%, transparent);
  transition: transform .2s, box-shadow .2s, filter .2s;
  &:hover { transform: translateY(-1px); filter: brightness(1.04); box-shadow: 0 6px 16px color-mix(in srgb, var(--color-primary) 32%, transparent); }
  &:active { transform: translateY(0); }
  &:focus-visible { outline: 2px solid var(--color-primary-light); outline-offset: 2px; }
}

.rv-body { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 0 $spacing-md 12px; gap: 12px; }
.rv-period-bar { flex: 0 0 auto; display: flex; align-items: center; gap: 10px; }
.rv-source-group { display: flex; align-items: center; gap: 16px; flex: 1; }
.rv-source { display: inline-flex; align-items: center; gap: 7px; font-size: 11px; color: var(--color-text-muted);
  i { width: 6px; height: 6px; border-radius: 50%; background: var(--color-primary); }
  &--top i { background: var(--color-warning); } }

.rv-grid { flex: 1; min-height: 0; display: grid; gap: 12px; }
.rv-grid--merged {
  grid-template-columns: 5fr 3.4fr 3.6fr;
  grid-template-rows: 1fr 1fr;
  .rv-trend { grid-column: 1; grid-row: 1; }
  .rv-volume { grid-column: 2; grid-row: 1; }
  .rv-ws-trend { grid-column: 3; grid-row: 1; }
  .rv-ws-compare { grid-column: 1; grid-row: 2; }
  .rv-type { grid-column: 2; grid-row: 2; }
  .rv-facts { grid-column: 3; grid-row: 2; }
}
.rv {
  min-height: 0; display: flex; flex-direction: column;
  :deep(.screen-card__body) { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  :deep(.screen-card__header) { margin-bottom: 12px; }
}
.rv-title { font-size: 14px; font-weight: 600; letter-spacing: .2px; line-height: 1.35; color: var(--color-text-primary); }
.rv-sub { font-size: 11px; letter-spacing: .1px; color: var(--color-text-muted); }
.rv-chart { flex: 1; min-height: 100px; width: 100%; }

.rv-facts-list {
  flex: 1; min-height: 0; overflow-y: auto; padding-right: 6px;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 5px; }
  &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; }
  &::-webkit-scrollbar-track { background: transparent; }
  display: flex; flex-direction: column; gap: 9px;
}
.rv-fact {
  display: flex; gap: 10px; padding: 8px 10px;
  border: 1px solid var(--color-border-light); border-left: 3px solid var(--color-primary); border-radius: 8px;
  background: var(--color-bg-soft); font-size: 12px; line-height: 1.5; color: var(--color-text-secondary);
  transition: background .2s, border-color .2s;
  :deep(b) { color: var(--color-text-primary); font-weight: 700; }
  &:hover { background: var(--color-bg-hover); border-color: var(--color-border); }
}
.rv-fact__dot {
  flex-shrink: 0; width: 6px; height: 6px; border-radius: 50%; margin-top: 7px;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 12%, transparent);
}
</style>

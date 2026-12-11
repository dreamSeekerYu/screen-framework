<template>
  <div class="fi-screen">
    <ScreenHeader title="一次交检" subtitle="">
      <template #right>
        <DimensionSwitch :model-value="dimension" @update:model-value="setDimension" />
        <PeriodSelect v-model="period" :options="periodOptions" all-label="全部周期"
                        :title="`选择${dimension === 'week' ? '周次' : '月份'}`" />
        <button class="fi-detail-btn" @click="openDetail()">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round"
                  d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/>
          </svg>
          查看明细台账
        </button>
      </template>
    </ScreenHeader>

    <DataState :loading="loading" :error="error" retry @retry="fetchPageData">
      <div class="fi-body">

        <StatCardRow :gap="12" :min-card-width="180" :max-card-width="420">
          <!-- 检验数/不良数：与其他卡片同样的左右结构（图标+标题在左，数值在右） -->
          <StatCard theme="kpi-side" status="cyan" animated class="fi-kpi-combined"
                    title="检验/不良数" :sub-title="mergedInspectSub" icon-type="text_card"
                    unit="件" :count-up="false">
            <template #value><span class="kpi-side__value">{{ fmt(fullStats.inspections) }}<span class="fi-kpi-slash">/</span>{{ fmt(fullStats.fail) }}</span></template>
          </StatCard>
          <StatCard v-for="(c, i) in mergedKpis" :key="i"
                    :theme="c.theme" :status="c.status" :title="c.title" :value="c.value"
                    :unit="c.unit" :sub-title="c.subTitle" :icon-type="c.iconType"
                    :count-up="true" animated :animation-delay="(i + 1) * 70" />
        </StatCardRow>

        <SummaryBar :type="mergedSummary.type" :icon="mergedSummary.icon">
          {{ mergedSummary.text }}
          <template #tags>
            <StatusTag v-for="(t, i) in mergedSummary.tags" :key="i" :text="t.text" :type="t.type"
                       effect="plain" size="small" round />
          </template>
        </SummaryBar>

        <div class="fi-grid fi-grid--merged">
          <ScreenCard class="fi fi-trend" :show-corners="false">
            <template #title><div class="fi-title">一次交检率与 TOP 问题趋势</div></template>
            <template #subTitle><div class="fi-sub">最近 {{ trendLimit }}{{ trendUnit }} · 全量合格率 + {{ targetRateText }}% 目标 · TOP 问题数（台账）</div></template>
            <BaseChart :option="mergedTrendOpt" class="fi-chart" />
          </ScreenCard>

          <ScreenCard class="fi fi-volume" :show-corners="false">
            <template #title><div class="fi-title">检验量与不良量</div></template>
            <template #subTitle><div class="fi-sub">最近 {{ trendLimit }}{{ trendUnit }} · 全量口径 · 检验数 / 不良数</div></template>
            <BaseChart :option="volumeOpt" class="fi-chart" />
          </ScreenCard>

          <ScreenCard class="fi fi-ws-trend" :show-corners="false">
            <template #title><div class="fi-title">各车间达标趋势</div></template>
            <template #subTitle><div class="fi-sub">最近 {{ trendLimit }}{{ trendUnit }} · 全量口径 · 目标 {{ targetRateText }}%</div></template>
            <BaseChart :option="workshopTrendOpt" class="fi-chart" />
          </ScreenCard>

          <ScreenCard class="fi fi-ws-compare" :show-corners="false">
            <template #title><div class="fi-title">车间表现对比</div></template>
            <template #subTitle><div class="fi-sub">{{ currentLabel }} · 检验数 / 合格率 / TOP 问题数</div></template>
            <BaseChart :option="workshopCompareOpt" class="fi-chart" />
          </ScreenCard>

          <ScreenCard class="fi fi-structure" :show-corners="false">
            <template #title><div class="fi-title">TOP 问题结构</div></template>
            <template #subTitle><div class="fi-sub">{{ currentLabel }} · 措施标签分布</div></template>
            <BaseChart :option="topStructureOpt" class="fi-chart" />
          </ScreenCard>

          <ScreenCard class="fi fi-facts" :show-corners="false">
            <template #title><div class="fi-title">关键事实</div></template>
            <template #subTitle><div class="fi-sub">{{ currentLabel }} · 汇总 + TOP 数据要点</div></template>
            <template #extra>
              <StatusTag type="info" effect="light" size="small" :text="`${mergedFacts.length} 条`" round />
            </template>
            <div class="fi-facts-list">
              <p v-for="(f, i) in mergedFacts" :key="i" class="fi-fact">
                <span class="fi-fact__dot" :style="{ background: factColors[i % factColors.length] }"></span>
                <span v-html="f"></span>
              </p>
            </div>
          </ScreenCard>
        </div>
      </div>
    </DataState>

    <FirstInspectionDetail v-model="detailVisible" :model="topModel" :dimension="dimension"
                           :periods="topPeriodOptions" :initial-period="period" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, nextTick } from 'vue'
import DataState from '@/components/common/DataState.vue'
import ScreenHeader from '@/components/layout/ScreenHeader.vue'
import DimensionSwitch from '@/components/common/DimensionSwitch.vue'
import PeriodSelect from '@/components/common/PeriodSelect.vue'
import ScreenCard from '@/components/common/ScreenCard.vue'
import StatCard from '@/components/common/StatCard.vue'
import StatCardRow from '@/components/common/StatCardRow.vue'
import SummaryBar from '@/components/common/SummaryBar.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import BaseChart from '@/components/chart/BaseChart.vue'
import FirstInspectionDetail from './FirstInspectionDetail.vue'
import { loadData } from '@/utils/dataLoader.js'
import { escapeHtml } from '@/utils/html.js'
import { parseFirstInspection, statsForPeriod } from '@/utils/parseFirstInspection.js'
import { limitPeriods } from '@/utils/period.js'
import {
  parseWeeklyInspection, weeklyPeriods, weeklyStats, weeklyTrend,
} from '@/utils/parseWeeklyInspection.js'
import {
  chartC, axisStyle, valueAxisStyle, tooltipStyle, legendStyle,
  gridStyle, barGradient, areaGradient, paletteAt, lineStyle,
} from '@/utils/chartTheme.js'

const loading = ref(true)
const error = ref('')
const fullModel = ref(null)
const topModel = ref(null)
const dimension = ref('week')
const period = ref('all')
const detailVisible = ref(false)

const fmt = v => (v == null || isNaN(+v)) ? '—' : (+v).toLocaleString('zh-CN')
const pct = (v, total) => (total > 0 ? Math.round(v / total * 100) : 0)
const factColors = [chartC.primary, chartC.info, chartC.warning, chartC.success, chartC.danger, chartC.accent]
const rateText = v => `${(v * 100).toFixed(2)}`
/** 一次交检率目标（周报源数据未给出该指标目标值，按制造常见 99% 设定，可按需调整） */
const TARGET_RATE = 0.99
const targetRateText = (TARGET_RATE * 100).toFixed(0)

function defaultPeriod() {
  const list = weeklyPeriods(fullModel.value, dimension.value)
  return list.length ? list[list.length - 1].key : 'all'
}

async function fetchPageData() {
  try {
    const [weeklyRaw, topRaw] = await Promise.all([
      loadData('周报源数据.json'),
      loadData('一次交检.json'),
    ])
    fullModel.value = parseWeeklyInspection(weeklyRaw.sheets || [])
    topModel.value = parseFirstInspection(topRaw.sheets || [])
    period.value = defaultPeriod()
    await nextTick()
    window.dispatchEvent(new Event('resize'))
  } catch (e) {
    error.value = e.message || String(e)
  } finally {
    loading.value = false
  }
}
onMounted(fetchPageData)

function setDimension(d) {
  if (dimension.value === d) return
  dimension.value = d
  period.value = defaultPeriod()
}

const fullPeriods = computed(() => weeklyPeriods(fullModel.value, dimension.value))
const topPeriods = computed(() => dimension.value === 'week' ? (topModel.value?.weeks || []) : (topModel.value?.months || []))
/** 下拉就近原则：近期在上、远期在下（数据源仍保持升序，供默认取最新周期使用）；收敛至最近 14 周 / 10 月 */
const periodOptions = computed(() => limitPeriods([...fullPeriods.value].reverse(), dimension.value)
  .map((p) => ({ value: p.key, label: p.label })))
const topPeriodOptions = computed(() => limitPeriods([...topPeriods.value].reverse(), dimension.value))
const currentLabel = computed(() => period.value === 'all'
  ? '全部周期'
  : (fullPeriods.value.find(p => p.key === period.value)?.label
    || topPeriods.value.find(p => p.key === period.value)?.label
    || period.value))

const fullStats = computed(() => weeklyStats(fullModel.value, dimension.value, period.value) || {
  inspections: 0, pass: 0, fail: 0, rate: 0, workshopDist: [], prev: null,
})
const fullTrend = computed(() => weeklyTrend(fullModel.value, dimension.value))
/** 趋势图最多展示：周度 24 周 / 月度 12 个月（连续取尾部最新周期） */
const TREND_LIMIT = { week: 24, month: 12 }
const trendLimit = computed(() => TREND_LIMIT[dimension.value] || 24)
const trendUnit = computed(() => (dimension.value === 'week' ? '周' : '个月'))
/** 合并周期（全量 + TOP）后的最近 N 个周期，作为三张趋势图统一 X 轴 */
const trendRows = computed(() => {
  const map = new Map()
  for (const r of fullTrend.value) map.set(r.key, { ...r, top: 0, hasFull: true })
  const topList = dimension.value === 'week' ? (topModel.value?.weeks || []) : (topModel.value?.months || [])
  for (const r of topList) {
    const cur = map.get(r.key) || {
      key: r.key, label: r.label, no: r.no, rate: null,
      pass: 0, inspections: 0, fail: 0, hasFull: false, top: 0,
    }
    cur.top = r.count || 0
    map.set(r.key, cur)
  }
  const all = [...map.values()].sort((a, b) =>
    String(a.key).localeCompare(String(b.key), 'zh-CN', { numeric: true }))
  return all.slice(-trendLimit.value)
})
/** 与 trendRows 同范围的全量周期行（用于检验量 / 车间达标趋势，避免空尾段） */
const fullTrendRows = computed(() => {
  const keys = new Set(trendRows.value.map(r => r.key))
  return fullTrend.value.filter(r => keys.has(r.key))
})
const topStats = computed(() => statsForPeriod(topModel.value, dimension.value, period.value) || {
  count: 0, measureRows: 0, avgMeasures: 0, workshopCount: 0, lineCount: 0, ownerCount: 0,
  imageCount: 0, multiMeasureCount: 0, workshopDist: [], lineDist: [], ownerDist: [], tagDist: [],
  topWorkshop: { name: '—', count: 0 },
})
const topFactStats = computed(() => (topStats.value.count ? topStats.value : statsForPeriod(topModel.value, dimension.value, 'all')))

/* ---------- 合并统计栏 ---------- */
// 检验数/不良数 合并卡副标题：周期 + 不良率
const mergedInspectSub = computed(() => {
  const s = fullStats.value
  const badRate = s.inspections ? (s.fail / s.inspections * 100).toFixed(2) : '0.00'
  return `不良率 ${badRate}%`
})

const mergedKpis = computed(() => {
  const s = fullStats.value
  const t = topStats.value
  const prev = s.prev
  const delta = prev && prev.rate ? (s.rate - prev.rate) * 100 : null
  return [
    { theme: 'kpi-side', status: 'success', title: '一次交检合格率', value: rateText(s.rate), unit: '%',
      subTitle: `合格 ${fmt(s.pass)} · 不良 ${fmt(s.fail)}`, iconType: 'x_y_up' },
    { theme: 'kpi-side', status: delta == null ? 'info' : (delta >= 0 ? 'success' : 'warning'),
      title: '合格率环比', value: delta == null ? '—' : `${delta > 0 ? '+' : ''}${delta.toFixed(2)}`, unit: 'pp',
      subTitle: prev ? `上期 ${prev.label} ${rateText(prev.rate)}%` : '无上期数据', iconType: 'right' },
    { theme: 'kpi-side', status: 'info', title: 'TOP 问题数', value: fmt(t.count), unit: '项',
      subTitle: `TOP 台账 · ${currentLabel.value}`, iconType: 'text_card' },
    // { theme: 'kpi-side', status: 'cyan', title: '措施明细', value: fmt(t.measureRows), unit: '条',
    //   subTitle: `多措施问题 ${t.multiMeasureCount} 项`, iconType: 'x_y_up' },
  ]
})

const mergedSummary = computed(() => {
  const s = fullStats.value
  const t = topStats.value
  return {
    type: s.fail > 0 ? 'info' : 'success',
    icon: 'info',
    text: `${currentLabel.value}全量检验 ${fmt(s.inspections)} 件、合格 ${fmt(s.pass)} 件，一次交检合格率 ${rateText(s.rate)}%；同期 TOP 台账登记 ${t.count} 项重要问题、${t.measureRows} 条措施（不参与合格率计算）。`,
    tags: [
      { text: '汇总数据 · 周报源数据', type: 'info' },
      { text: `TOP 台账 ${t.count} 项 · 口径独立`, type: 'warning' },
    ],
  }
})

/* ---------- 卡片 1：全量合格率 + TOP 问题数 ---------- */
const mergedTrendOpt = computed(() => {
  const target = +(TARGET_RATE * 100).toFixed(2)
  const rows = trendRows.value
  const rates = rows.map(r => (r.hasFull ? +(r.rate * 100).toFixed(2) : null))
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
          lines.push(`一次交检率 <b>${rateText(item.rate)}%</b><br/>合格 ${fmt(item.pass)} / 检验 ${fmt(item.inspections)} 件`)
        }
        lines.push(`TOP 问题 <b>${fmt(item.top)}</b> 项`)
        return lines.join('<br/>')
      },
    },
    legend: { ...legendStyle(), data: ['一次交检率', 'TOP 问题数', '目标'] },
    grid: gridStyle({ left: 46, right: 44, top: 38, bottom: 32 }),
    xAxis: { type: 'category', data: rows.map(r => r.label), ...axisStyle(), axisLabel: { ...axisStyle().axisLabel, interval: 'auto' } },
    yAxis: [
      { type: 'value', min, max: 100, ...valueAxisStyle(), axisLabel: { ...valueAxisStyle().axisLabel, formatter: '{value}%' } },
      { type: 'value', name: 'TOP', min: 0, ...valueAxisStyle(), splitLine: { show: false },
        axisLabel: { ...valueAxisStyle().axisLabel, fontSize: 9 } },
    ],
    series: [
      { name: 'TOP 问题数', type: 'bar', yAxisIndex: 1, barWidth: '38%', data: rows.map(r => r.top),
        itemStyle: { color: barGradient(chartC.warning), borderRadius: [4, 4, 0, 0] }, z: 2 },
      { name: '一次交检率', type: 'line', yAxisIndex: 0, smooth: true, symbolSize: 5,
        data: rates, connectNulls: false, lineStyle: lineStyle(chartC.primary),
        itemStyle: { color: chartC.primary }, areaStyle: areaGradient(chartC.primary, 20, 2), z: 4 },
      { name: '目标', type: 'line', yAxisIndex: 0, symbol: 'none', silent: true,
        data: rows.map(() => target), lineStyle: { color: chartC.warning, type: 'dashed', width: 1.5 }, z: 3 },
    ],
  }
})

/* ---------- 卡片 2：检验量与不良量 ---------- */
const volumeOpt = computed(() => {
  const rows = fullTrendRows.value
  return {
    color: [chartC.primary, chartC.danger],
    tooltip: { ...tooltipStyle(), trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { ...legendStyle(), data: ['检验数', '不良数'] },
    grid: gridStyle({ left: 50, right: 20, top: 38, bottom: 32 }),
    xAxis: { type: 'category', data: rows.map(r => r.label), ...axisStyle(), axisLabel: { ...axisStyle().axisLabel, interval: 'auto' } },
    yAxis: [
      { type: 'value', name: '检验', ...valueAxisStyle() },
      { type: 'value', name: '不良', ...valueAxisStyle(), splitLine: { show: false } },
    ],
    series: [
      { name: '检验数', type: 'bar', barWidth: '48%', data: rows.map(r => r.inspections),
        itemStyle: { color: barGradient(chartC.primary), borderRadius: [4, 4, 0, 0] } },
      { name: '不良数', type: 'line', yAxisIndex: 1, smooth: true, symbolSize: 4,
        data: rows.map(r => r.fail), lineStyle: lineStyle(chartC.danger), itemStyle: { color: chartC.danger } },
    ],
  }
})

/* ---------- 卡片 3：各车间达标趋势 ---------- */
const workshopTrendOpt = computed(() => {
  const rows = fullTrendRows.value
  const keys = new Set(rows.map(r => r.key))
  const periods = weeklyPeriods(fullModel.value, dimension.value).filter(p => keys.has(p.key))
  const matrix = (fullModel.value?.workshops || []).map(name => ({
    name,
    values: periods.map(p => p.workshops?.find(ws => ws.name === name)?.rate || 0),
  }))
  const names = matrix.map(m => m.name)
  const target = +(TARGET_RATE * 100).toFixed(2)
  const series = matrix.map((m, i) => ({
    name: m.name,
    type: 'line',
    smooth: true,
    showSymbol: rows.length <= 14,
    symbolSize: 4,
    connectNulls: false,
    data: m.values.map(v => (v > 0 ? +(v * 100).toFixed(2) : null)),
    lineStyle: lineStyle(paletteAt(i)),
    itemStyle: { color: paletteAt(i) },
  }))
  series.push({
    name: '目标', type: 'line', symbol: 'none', silent: true,
    data: rows.map(() => target),
    lineStyle: { color: chartC.warning, type: 'dashed', width: 1.5 },
  })
  const values = series.slice(0, -1).flatMap(s => s.data).filter(v => v != null)
  const min = values.length ? Math.max(80, Math.floor(Math.min(...values)) - 1) : 90
  return {
    color: names.map((_, i) => paletteAt(i)),
    tooltip: {
      ...tooltipStyle(), trigger: 'axis',
      formatter: params => {
        if (!params.length) return ''
        const lines = [params[0].axisValue]
        for (const p of params) {
          if (p.seriesName === '目标' || p.value == null) continue
          const v = +p.value
          lines.push(`${p.marker}${p.seriesName} <b>${v.toFixed(2)}%</b>${v >= target ? ' ✓' : ''}`)
        }
        return lines.join('<br/>')
      },
    },
    legend: {
      ...legendStyle(), type: 'scroll', data: [...names, '目标'],
      textStyle: { ...legendStyle().textStyle, fontSize: 10 },
    },
    grid: gridStyle({ left: 46, right: 20, top: 38, bottom: 32 }),
    xAxis: { type: 'category', data: rows.map(r => r.label), ...axisStyle(), axisLabel: { ...axisStyle().axisLabel, interval: 'auto' } },
    yAxis: { type: 'value', min, max: 100, ...valueAxisStyle(), axisLabel: { ...valueAxisStyle().axisLabel, formatter: '{value}%' } },
    series,
  }
})

/* ---------- 卡片 4：车间表现对比（汇总 + TOP） ---------- */
const workshopCompareOpt = computed(() => {
  const topMap = new Map(topStats.value.workshopDist.map(w => [w.name, w.count]))
  const d = fullStats.value.workshopDist
    .filter(w => w.inspections > 0)
    .map(w => ({ name: w.name, inspections: w.inspections, rate: w.rate, fail: w.fail, top: topMap.get(w.name) || 0 }))
  for (const w of topStats.value.workshopDist) {
    if (!d.some(x => x.name === w.name)) d.push({ name: w.name, inspections: 0, rate: 0, fail: 0, top: w.count })
  }
  d.sort((a, b) => a.inspections - b.inspections || a.name.localeCompare(b.name, 'zh-CN'))
  return {
    tooltip: {
      ...tooltipStyle(), trigger: 'axis', axisPointer: { type: 'shadow' },
      formatter: params => {
        const item = d[params[0]?.dataIndex ?? 0]
        if (!item) return ''
        return `${escapeHtml(item.name)}<br/>检验数 ${fmt(item.inspections)} 件<br/>一次交检率 ${rateText(item.rate)}%<br/>TOP 问题 ${fmt(item.top)} 项`
      },
    },
    grid: gridStyle({ left: 52, right: 76, top: 20, bottom: 28 }),
    xAxis: { type: 'value', ...valueAxisStyle() },
    yAxis: { type: 'category', data: d.map(x => x.name), ...axisStyle() },
    series: [{
      type: 'bar', barWidth: '52%',
      data: d.map(x => ({
        value: x.inspections,
        itemStyle: { color: barGradient(x.top > 0 ? chartC.warning : chartC.primary), borderRadius: [0, 5, 5, 0] },
      })),
      label: {
        show: true, position: 'right', fontSize: 9, color: chartC.textMuted,
        formatter: p => {
          const x = d[p.dataIndex]
          return `${fmt(x.inspections)} · ${rateText(x.rate)}% · TOP ${x.top}`
        },
      },
    }],
  }
})

/* ---------- 卡片 5：TOP 问题结构（措施标签分布饼图） ---------- */
const topStructureOpt = computed(() => {
  const d = topStats.value.tagDist || []
  return {
    tooltip: {
      ...tooltipStyle(), trigger: 'item',
      formatter: p => `${escapeHtml(p.name)}：<b>${fmt(p.value)}</b> 项（${p.percent}%）`,
    },
    legend: {
      ...legendStyle(), type: 'scroll', orient: 'vertical', right: 6, top: 'middle',
      textStyle: { ...legendStyle().textStyle, fontSize: 10 },
    },
    series: [{
      type: 'pie', radius: ['40%', '66%'], center: ['36%', '52%'], avoidLabelOverlap: true,
      itemStyle: { borderColor: chartC.cardBg, borderWidth: 2 },
      label: { show: true, formatter: '{d}%', fontSize: 10, color: chartC.textSecondary },
      labelLine: { length: 6, length2: 6 },
      data: d.map((x, i) => ({ name: x.name, value: x.count, itemStyle: { color: paletteAt(i) } })),
    }],
  }
})

/* ---------- 卡片 6：合并关键事实 ---------- */
const mergedFacts = computed(() => {
  const s = fullStats.value
  const t = topFactStats.value
  const list = []
  const best = s.bestWorkshop
  const worst = s.worstWorkshop
  if (best && worst) {
    list.push(`<b>车间表现分化：</b>${escapeHtml(best.name)}一次交检率 ${rateText(best.rate)}% 最优，${escapeHtml(worst.name)} 为 ${rateText(worst.rate)}%，相差 ${Math.max(0, (best.rate - worst.rate) * 100).toFixed(2)} 个百分点。`)
  }
  const peak = [...fullTrendRows.value].sort((a, b) => b.fail - a.fail)[0]
  if (peak) list.push(`<b>不良峰值：</b>${escapeHtml(peak.label)}不良 ${fmt(peak.fail)} 件为周期内最高，合格率 ${rateText(peak.rate)}%，建议列为专项复盘对象。`)
  if (t.topWorkshop?.name) {
    list.push(`<b>TOP 集中车间：</b>${escapeHtml(t.topWorkshop.name)}登记 ${t.topWorkshop.count} 项重要问题，占台账 ${pct(t.topWorkshop.count, t.count)}%，应优先配置整改资源。`)
  }
  if (t.tagDist[0]) {
    list.push(`<b>TOP 主因类别：</b>以${escapeHtml(t.tagDist[0].name)}为主（${t.tagDist[0].count} 项），可从源头类别治理切入。`)
  } else if (t.lineDist[0]) {
    list.push(`<b>TOP 高发线体：</b>${escapeHtml(t.lineDist[0].name)}涉及 ${t.lineDist[0].count} 项，建议列为专项跟踪对象。`)
  }
  return list
})

/* ---------- 明细台账弹窗 ---------- */
function openDetail() {
  detailVisible.value = true
}
</script>

<style lang="scss" scoped>
.fi-screen { display: flex; flex-direction: column; height: 100%; min-height: 0; padding: 0 var(--screen-gutter, 24px) var(--screen-bottom-space, 12px); }
.fi-state { flex: 1; display: flex; align-items: center; justify-content: center; color: var(--color-text-muted); font-size: 14px;
  &--err { color: var(--color-danger); } }
/* 水平安全边距上移到页面根，保证标题栏与内容区左边界一致 */
.fi-body { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 0; gap: var(--screen-section-gap, 12px); }
/* 检验/不良数 合并卡：数值较长，给足宽度并略降字号，保证标题与数值都完整 */
:deep(.fi-kpi-combined) { flex: 1.8 1 auto !important; min-width: 320px; max-width: none !important; }
:deep(.fi-kpi-combined .kpi-side__value) { font-size: 30px; }
:deep(.fi-kpi-slash) { margin: 0 2px; font-weight: 400; color: var(--color-text-muted); }

.fi-dim-switch { display: inline-flex; padding: 3px; border: 1px solid var(--color-border-light); border-radius: 9px; background: var(--color-bg-soft);
  button { padding: 5px 14px; font-size: 12px; font-family: inherit; cursor: pointer; color: var(--color-text-secondary);
    background: transparent; border: none; border-radius: 6px; transition: all .2s;
    &.active { color: var(--color-on-primary); background: var(--color-primary); font-weight: 600; } } }
.fi-period-select { padding: 6px 12px; font-size: 12px; font-family: inherit; color: var(--color-text-primary);
  background: var(--color-bg-soft); border: 1px solid var(--color-border-light); border-radius: 8px; outline: none;
  &:focus { border-color: var(--color-primary); } }
.fi-detail-btn { display: inline-flex; align-items: center; gap: 6px; padding: 6px 14px; font-size: 12px; font-family: inherit;
  cursor: pointer; color: var(--color-on-primary); background: var(--color-primary); border: none; border-radius: 8px; font-weight: 600;
  &:hover { filter: brightness(1.08); } }

.fi-period-bar { flex: 0 0 auto; display: flex; align-items: center; gap: 10px; }
.fi-source-group { display: flex; align-items: center; gap: 16px; flex: 1; }
.fi-source { display: inline-flex; align-items: center; gap: 7px; font-size: 11px; color: var(--color-text-muted);
  i { width: 6px; height: 6px; border-radius: 50%; background: var(--color-primary); }
  &--top i { background: var(--color-warning); } }

.fi-grid { flex: 1; min-height: 0; display: grid; gap: 12px; }
.fi-grid--merged {
  grid-template-columns: 5fr 3.4fr 3.6fr;
  grid-template-rows: 1fr 1fr;
  .fi-trend { grid-column: 1; grid-row: 1; }
  .fi-volume { grid-column: 2; grid-row: 1; }
  .fi-ws-trend { grid-column: 3; grid-row: 1; }
  .fi-ws-compare { grid-column: 1; grid-row: 2; }
  .fi-structure { grid-column: 2; grid-row: 2; }
  .fi-facts { grid-column: 3; grid-row: 2; }
}
.fi { min-height: 0; display: flex; flex-direction: column;
  :deep(.screen-card__body) { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  :deep(.screen-card__header) { margin-bottom: 12px; } }
.fi-title { font-size: 14px; font-weight: 600; letter-spacing: .2px; line-height: 1.35; color: var(--color-text-primary); }
.fi-sub { font-size: 11px; letter-spacing: .1px; color: var(--color-text-muted); }
.fi-chart { flex: 1; min-height: 100px; width: 100%; }

.fi-facts-list { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; padding-right: 6px;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 5px; } &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; } }
.fi-fact { display: flex; gap: 10px; padding: 9px 11px; border: 1px solid var(--color-border-light);
  border-left: 3px solid var(--color-primary); border-radius: 8px; background: var(--color-bg-soft);
  font-size: 12px; line-height: 1.55; color: var(--color-text-secondary);
  transition: background .2s, border-color .2s;
  b { color: var(--color-text-primary); font-weight: 700; }
  &:hover { background: var(--color-bg-hover); border-color: var(--color-border); }
  &__dot { flex-shrink: 0; width: 6px; height: 6px; border-radius: 50%; margin-top: 7px;
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 12%, transparent); }
}
</style>

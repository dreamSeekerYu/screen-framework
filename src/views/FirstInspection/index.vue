<template>
  <div class="fi-screen">
    <ScreenHeader title="一次交检" subtitle="First Pass Inspection">
      <template #right>
        <div class="fi-dim-switch">
          <button :class="{ active: dimension === 'week' }" @click="setDimension('week')">周度</button>
          <button :class="{ active: dimension === 'month' }" @click="setDimension('month')">月度</button>
        </div>
        <button class="fi-detail-btn" @click="openDetail()">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round"
                  d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/>
          </svg>
          查看明细台账
        </button>
      </template>
    </ScreenHeader>

    <div v-if="loading" class="fi-state">数据加载中…</div>
    <div v-else-if="error" class="fi-state fi-state--err">数据加载失败：{{ error }}</div>
    <template v-else>
      <div class="fi-body">
        <!-- 专题导航 -->
        <div class="fi-nav">
          <div class="fi-nav-tabs">
            <button v-for="t in tabDefs" :key="t.key" :class="{ active: activeTab === t.key }" @click="activeTab = t.key">
              <span class="fi-nav-icon">{{ t.icon }}</span>{{ t.label }}<em>{{ t.count }}</em>
            </button>
          </div>
          <div class="fi-cover">
            <span><i>监控车间</i><b>{{ cover.workshops }}</b></span>
            <span><i>责任人</i><b>{{ cover.owners }}</b></span>
            <span><i>TOP 问题</i><b>{{ cover.problems }}</b></span>
            <span><i>措施明细</i><b>{{ cover.measures }}</b></span>
          </div>
        </div>

        <!-- ============ 全量交检表现（周报源数据口径） ============ -->
        <template v-if="activeTab === 'full'">
          <div class="fi-period-bar">
            <span class="fi-source"><i></i>数据源：周报源数据 · 八、一次交检率（全量检验口径）</span>
            <select v-model="fullPeriod" class="fi-period-select">
              <option v-for="p in fullPeriods" :key="p.key" :value="p.key">{{ p.label }}</option>
            </select>
            <StatusTag type="info" effect="light" size="small" :text="`${fullPeriods.length} 个周期`" round />
          </div>
          <StatCardRow :gap="12" :min-card-width="180" :max-card-width="420">
            <StatCard v-for="(c, i) in fullKpis" :key="i"
                      :theme="c.theme" :status="c.status" :title="c.title" :value="c.value"
                      :unit="c.unit" :sub-title="c.subTitle" :icon-type="c.iconType" :trend="c.trend"
                      :trend-type="c.trendType" :trend-label="c.trendLabel"
                      :count-up="true" animated :animation-delay="i * 70" />
          </StatCardRow>

          <SummaryBar :type="fullSummary.type" :icon="fullSummary.icon">
            {{ fullSummary.text }}
            <template #tags>
              <StatusTag v-for="(t, i) in fullSummary.tags" :key="i" :text="t.text" :type="t.type"
                         effect="plain" size="small" round />
            </template>
          </SummaryBar>

          <div class="fi-grid fi-grid--full">
            <ScreenCard class="fi fi-passrate" :show-corners="false">
              <template #title><div class="fi-title">一次交检合格率趋势</div></template>
              <template #subTitle><div class="fi-sub">全周期 · 按检验数 / 合格数计算</div></template>
              <BaseChart :option="passRateOpt" class="fi-chart" />
            </ScreenCard>

            <ScreenCard class="fi fi-volume" :show-corners="false">
              <template #title><div class="fi-title">检验量与不良量</div></template>
              <template #subTitle><div class="fi-sub">全周期 · 检验数 / 不良数</div></template>
              <BaseChart :option="volumeOpt" class="fi-chart" />
            </ScreenCard>

            <ScreenCard class="fi fi-workshop" :show-corners="false">
              <template #title><div class="fi-title">车间检验表现</div></template>
              <template #subTitle><div class="fi-sub">{{ fullLabel }} · 检验数与合格率</div></template>
              <BaseChart :option="fullWorkshopOpt" class="fi-chart" />
            </ScreenCard>

            <ScreenCard class="fi fi-cross" :show-corners="false">
              <template #title>
                <div class="fi-title">{{ dimension === 'week' ? '月度合格率' : '周度合格率' }}</div>
              </template>
              <template #subTitle><div class="fi-sub">{{ dimension === 'week' ? '周度数据按月聚合' : `聚焦 ${fullLabel} 内各周` }}</div></template>
              <BaseChart :option="crossOpt" class="fi-chart" />
            </ScreenCard>

            <ScreenCard class="fi fi-heat" :show-corners="false">
              <template #title><div class="fi-title">车间合格率矩阵</div></template>
              <template #subTitle><div class="fi-sub">最近 12 个{{ dimension === 'week' ? '周次' : '月份' }} · 颜色越深合格率越高</div></template>
              <BaseChart :option="heatOpt" class="fi-chart" />
            </ScreenCard>

            <ScreenCard class="fi fi-facts" :show-corners="false">
              <template #title><div class="fi-title">关键事实</div></template>
              <template #subTitle><div class="fi-sub">{{ fullLabel }} · 自动提炼</div></template>
              <div class="fi-facts-body">
                <div v-for="(f, i) in fullFacts" :key="i" class="fi-fact" :class="`is-${f.tone}`">
                  <span class="fi-fact-ico">{{ f.icon }}</span>
                  <div class="fi-fact-main">
                    <b>{{ f.label }}</b>
                    <p>{{ f.text }}</p>
                  </div>
                </div>
              </div>
            </ScreenCard>
          </div>
        </template>

        <!-- ============ 重要问题 TOP 专题（一次交检台账口径） ============ -->
        <template v-else-if="activeTab === 'top'">
          <div class="fi-period-bar">
            <span class="fi-source"><i></i>数据源：一次交检台账 · 重要问题 TOP 项（非全量口径）</span>
            <select v-model="topPeriod" class="fi-period-select">
              <option value="all">全部{{ dimension === 'week' ? '周次' : '月份' }}</option>
              <option v-for="p in topPeriods" :key="p.key" :value="p.key">{{ p.label }}</option>
            </select>
            <StatusTag type="warning" effect="light" size="small" :text="`${topPeriods.length} 个周期`" round />
          </div>
          <StatCardRow :gap="12" :min-card-width="180" :max-card-width="420">
            <StatCard v-for="(c, i) in topKpis" :key="i"
                      :theme="c.theme" :status="c.status" :title="c.title" :value="c.value"
                      :unit="c.unit" :sub-title="c.subTitle" :icon-type="c.iconType"
                      :count-up="true" animated :animation-delay="i * 70" />
          </StatCardRow>

          <SummaryBar :type="topSummary.type" :icon="topSummary.icon">
            {{ topSummary.text }}
            <template #tags>
              <StatusTag v-for="(t, i) in topSummary.tags" :key="i" :text="t.text" :type="t.type"
                         effect="plain" size="small" round />
            </template>
          </SummaryBar>

          <div class="fi-grid fi-grid--top">
            <ScreenCard class="fi fi-trend" :show-corners="false">
              <template #title><div class="fi-title">问题 / 措施推移</div></template>
              <template #subTitle><div class="fi-sub">全周期 · TOP 问题与措施明细</div></template>
              <BaseChart :option="trendOpt" class="fi-chart" />
            </ScreenCard>

            <ScreenCard class="fi fi-workshop" :show-corners="false">
              <template #title><div class="fi-title">各车间问题分布</div></template>
              <template #subTitle><div class="fi-sub">{{ topLabel }} · 问题数</div></template>
              <BaseChart :option="workshopBarOpt" class="fi-chart" />
            </ScreenCard>

            <ScreenCard class="fi fi-tagpie" :show-corners="false">
              <template #title><div class="fi-title">措施标签分布</div></template>
              <template #subTitle><div class="fi-sub">{{ topLabel }} · {{ topStats.tagDist.length }} 类</div></template>
              <BaseChart :option="tagPieOpt" class="fi-chart" />
            </ScreenCard>

            <ScreenCard class="fi fi-month" :show-corners="false">
              <template #title><div class="fi-title">月度问题分布</div></template>
              <template #subTitle><div class="fi-sub">按 ISO 周历推导 · TOP 全量</div></template>
              <BaseChart :option="monthBarOpt" class="fi-chart" />
            </ScreenCard>

            <ScreenCard class="fi fi-owner" :show-corners="false">
              <template #title><div class="fi-title">责任人 TOP</div></template>
              <template #subTitle><div class="fi-sub">{{ topLabel }} · 问题 / 措施</div></template>
              <BaseChart :option="ownerBarOpt" class="fi-chart" />
            </ScreenCard>

            <ScreenCard class="fi fi-line" :show-corners="false">
              <template #title><div class="fi-title">线体问题分布</div></template>
              <template #subTitle><div class="fi-sub">{{ topLabel }} · TOP 线体</div></template>
              <BaseChart :option="linePieOpt" class="fi-chart" />
            </ScreenCard>

            <ScreenCard class="fi fi-facts" :show-corners="false">
              <template #title><div class="fi-title">TOP 关键事实</div></template>
              <template #subTitle><div class="fi-sub">{{ topLabel }} · 自动提炼</div></template>
              <div class="fi-facts-body">
                <div v-for="(f, i) in topFacts" :key="i" class="fi-fact" :class="`is-${f.tone}`">
                  <span class="fi-fact-ico">{{ f.icon }}</span>
                  <div class="fi-fact-main">
                    <b>{{ f.label }}</b>
                    <p>{{ f.text }}</p>
                  </div>
                </div>
              </div>
            </ScreenCard>
          </div>
        </template>

        <!-- ============ 明细台账（合并单元格） ============ -->
        <template v-else>
          <div class="fi-period-bar">
            <span class="fi-source"><i></i>数据源：一次交检台账 · 重要问题 TOP 项</span>
            <select v-model="topPeriod" class="fi-period-select">
              <option value="all">全部{{ dimension === 'week' ? '周次' : '月份' }}</option>
              <option v-for="p in topPeriods" :key="p.key" :value="p.key">{{ p.label }}</option>
            </select>
            <StatusTag type="info" effect="light" size="small" :text="`${ledgerGroups.length} 组`" round />
          </div>
          <ScreenCard class="fi fi-table-card" :show-corners="false">
            <template #title><div class="fi-title">一次交检问题明细台账</div></template>
            <template #subTitle>
              <div class="fi-sub">{{ topLabel }} · 共 {{ ledgerRows.length }} 个问题 / {{ ledgerMeasureRows }} 条措施（问题级字段已合并单元格）</div>
            </template>
            <div class="fi-table-wrap">
              <table class="fi-ledger-table">
                <thead>
                  <tr>
                    <th style="width:5%">序号</th>
                    <th style="width:6%">周次</th>
                    <th style="width:5%">车间</th>
                    <th style="width:5%">线体</th>
                    <th style="width:7%">责任人</th>
                    <th style="width:8%">节点</th>
                    <th style="width:15%">问题描述</th>
                    <th style="width:16%">原因分析</th>
                    <th style="width:9%">流出原因</th>
                    <th style="width:14%">临时措施</th>
                    <th style="width:14%">长期措施</th>
                    <th style="width:9%">标签</th>
                  </tr>
                </thead>
                <tbody>
                  <template v-for="g in ledgerGroups" :key="g.id">
                    <tr v-for="(m, mi) in g.measures" :key="g.id + '-' + mi"
                        :class="{ 'is-active': g.id === activeLedgerId }" @click="openDetail('', g.id)">
                      <template v-if="mi === 0">
                        <td class="is-seq" :rowspan="g.measures.length">{{ g.seq }}</td>
                        <td :rowspan="g.measures.length">{{ g.weekLabel }}</td>
                        <td :rowspan="g.measures.length">{{ g.workshop }}</td>
                        <td :rowspan="g.measures.length">{{ g.line || '—' }}</td>
                        <td :rowspan="g.measures.length">{{ g.owner || '—' }}</td>
                        <td :rowspan="g.measures.length">{{ g.dueDate || '—' }}</td>
                        <td class="is-left" :rowspan="g.measures.length" :title="g.description">{{ g.description }}</td>
                      </template>
                      <td class="is-left" :title="m.cause">{{ m.cause || '—' }}</td>
                      <td class="is-left" :title="m.outflow">{{ m.outflow || '—' }}</td>
                      <td class="is-left" :title="m.tempAction">{{ m.tempAction || '—' }}</td>
                      <td class="is-left" :title="m.longAction">{{ m.longAction || '—' }}</td>
                      <td><span v-if="m.tag" class="fi-tag">{{ m.tag }}</span><span v-else>—</span></td>
                    </tr>
                  </template>
                  <tr v-if="!ledgerGroups.length"><td class="fi-empty" colspan="12">暂无匹配记录</td></tr>
                </tbody>
              </table>
            </div>
          </ScreenCard>
        </template>
      </div>
    </template>

    <FirstInspectionDetail v-model="detailVisible" :model="topModel" :dimension="dimension"
                           :periods="topPeriods" :initial-period="topPeriod"
                           :focus-id="detailFocusId" />
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import ScreenHeader from '@/components/layout/ScreenHeader.vue'
import ScreenCard from '@/components/common/ScreenCard.vue'
import StatCard from '@/components/common/StatCard.vue'
import StatCardRow from '@/components/common/StatCardRow.vue'
import SummaryBar from '@/components/common/SummaryBar.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import BaseChart from '@/components/chart/BaseChart.vue'
import FirstInspectionDetail from './FirstInspectionDetail.vue'
import { loadData } from '@/utils/dataLoader.js'
import {
  parseFirstInspection, statsForPeriod, trendSeries,
  workshopPeriodMatrix, ownerRanking, tagWorkshopMatrix,
} from '@/utils/parseFirstInspection.js'
import {
  parseWeeklyInspection, weeklyPeriods, weeklyStats, weeklyTrend, weeklyWorkshopMatrix,
} from '@/utils/parseWeeklyInspection.js'
import {
  chartC, axisStyle, valueAxisStyle, tooltipStyle, legendStyle,
  gridStyle, barGradient, areaGradient, paletteAt, lineStyle, pieItemStyle,
} from '@/utils/chartTheme.js'

const loading = ref(true)
const error = ref('')
const fullModel = ref(null)
const topModel = ref(null)
const dimension = ref('week')
const fullPeriod = ref('all')
const topPeriod = ref('all')
const detailVisible = ref(false)
const detailFocusId = ref('')
const activeTab = ref('full')
const activeLedgerId = ref('')

const fmt = v => (v == null || isNaN(+v)) ? '—' : (+v).toLocaleString('zh-CN')
const pct = (v, total) => (total > 0 ? Math.round(v / total * 100) : 0)
const rateText = v => `${(v * 100).toFixed(2)}`

function defaultFullPeriod() {
  const list = weeklyPeriods(fullModel.value, dimension.value)
  return list.length ? list[list.length - 1].key : 'all'
}
function defaultTopPeriod() {
  const list = dimension.value === 'week' ? topModel.value?.weeks : topModel.value?.months
  if (!list?.length) return 'all'
  return [...list].sort((a, b) => b.count - a.count)[0]?.key || list[0].key
}

onMounted(async () => {
  try {
    const [weeklyRaw, topRaw] = await Promise.all([
      loadData('周报源数据.json'),
      loadData('一次交检.json'),
    ])
    fullModel.value = parseWeeklyInspection(weeklyRaw.sheets || [])
    topModel.value = parseFirstInspection(topRaw.sheets || [])
    fullPeriod.value = defaultFullPeriod()
    topPeriod.value = defaultTopPeriod()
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
  fullPeriod.value = defaultFullPeriod()
  topPeriod.value = defaultTopPeriod()
}

const fullPeriods = computed(() => weeklyPeriods(fullModel.value, dimension.value))
const topPeriods = computed(() => dimension.value === 'week' ? (topModel.value?.weeks || []) : (topModel.value?.months || []))
const fullLabel = computed(() => fullPeriods.value.find(p => p.key === fullPeriod.value)?.label || '全周期')
const topLabel = computed(() => topPeriod.value === 'all'
  ? (dimension.value === 'week' ? '全部周次' : '全部月份')
  : (topPeriods.value.find(p => p.key === topPeriod.value)?.label || topPeriod.value))

const fullStats = computed(() => weeklyStats(fullModel.value, dimension.value, fullPeriod.value) || {
  inspections: 0, pass: 0, fail: 0, rate: 0, workshopDist: [], prev: null,
})
const fullTrend = computed(() => weeklyTrend(fullModel.value, dimension.value))
const topStats = computed(() => statsForPeriod(topModel.value, dimension.value, topPeriod.value) || {
  count: 0, measureRows: 0, avgMeasures: 0, workshopCount: 0, lineCount: 0, ownerCount: 0,
  imageCount: 0, multiMeasureCount: 0, workshopDist: [], lineDist: [], ownerDist: [], tagDist: [],
  topWorkshop: { name: '—', count: 0 },
})

const tabDefs = computed(() => [
  { key: 'full', label: '全量交检表现', icon: '📈', count: fullPeriods.value.length },
  { key: 'top', label: '重要问题 TOP', icon: '🎯', count: topModel.value?.problems?.length || 0 },
  { key: 'ledger', label: '问题明细台账', icon: '📋', count: ledgerRows.value.length },
])
const cover = computed(() => ({
  workshops: topModel.value?.workshops?.length || 0,
  owners: topModel.value?.owners?.length || 0,
  problems: topModel.value?.problems?.length || 0,
  measures: topModel.value?.totalMeasureRows || 0,
}))

/* ---------- 全量 KPI / 摘要 ---------- */
const fullKpis = computed(() => {
  const s = fullStats.value
  const prev = s.prev
  const delta = prev && prev.rate ? (s.rate - prev.rate) * 100 : null
  return [
    { theme: 'kpi-side', status: 'cyan', title: '检验总数', value: fmt(s.inspections), unit: '件',
      subTitle: fullLabel.value, iconType: 'text_card' },
    { theme: 'kpi-side', status: 'info', title: '合格数', value: fmt(s.pass), unit: '件',
      subTitle: `不良 ${fmt(s.fail)} 件`, iconType: 'x_y_up' },
    { theme: 'kpi-side', status: 'success', title: '一次交检合格率', value: rateText(s.rate), unit: '%',
      subTitle: `${fullLabel.value} · 合格 / 检验`, iconType: 'ring' },
    { theme: 'kpi-side', status: delta == null ? 'info' : (delta >= 0 ? 'success' : 'warning'),
      title: '合格率环比', value: delta == null ? '—' : `${delta > 0 ? '+' : ''}${delta.toFixed(2)}`, unit: 'pp',
      subTitle: prev ? `上期 ${prev.label} ${rateText(prev.rate)}%` : '无上期数据', iconType: 'right' },
    { theme: 'kpi-side', status: 'warning', title: '不良数', value: fmt(s.fail), unit: '件',
      subTitle: `不良率 ${s.inspections ? (s.fail / s.inspections * 100).toFixed(2) : '0.00'}%`, iconType: 'text_card' },
    { theme: 'kpi-side', status: 'info', title: '覆盖车间', value: s.workshopDist.filter(w => w.inspections > 0).length, unit: '个',
      subTitle: `TOP 同期问题 ${topInFullPeriod.value.count} 项`, iconType: 'x_y_up' },
  ]
})

const topInFullPeriod = computed(() => statsForPeriod(topModel.value, dimension.value, fullPeriod.value))

const fullSummary = computed(() => {
  const s = fullStats.value
  const top = topInFullPeriod.value
  return {
    type: s.fail > 0 ? 'info' : 'success',
    icon: 'chart',
    text: `${fullLabel.value}全量检验 ${fmt(s.inspections)} 件、合格 ${fmt(s.pass)} 件，一次交检合格率 ${rateText(s.rate)}%；同期重要问题台账登记 ${top.count} 项 TOP 问题。`,
    tags: [
      { text: '全量口径 · 周报源数据', type: 'info' },
      { text: `TOP 口径 ${top.count} 项 · 不参与合格率计算`, type: 'warning' },
    ],
  }
})

/* ---------- 全量图表 ---------- */
const passRateOpt = computed(() => {
  const rows = fullTrend.value
  return {
    color: [chartC.primary, chartC.info],
    tooltip: { ...tooltipStyle(), trigger: 'axis', valueFormatter: v => `${v}%` },
    legend: { ...legendStyle(), data: ['合格率'] },
    grid: gridStyle({ left: 48, right: 20, top: 38, bottom: 32 }),
    xAxis: { type: 'category', data: rows.map(r => r.label), ...axisStyle(), axisLabel: { ...axisStyle().axisLabel, interval: 'auto' } },
    yAxis: { type: 'value', min: 90, max: 100, ...valueAxisStyle(), axisLabel: { ...valueAxisStyle().axisLabel, formatter: '{value}%' } },
    series: [
      {
        name: '合格率', type: 'line', smooth: true, symbolSize: 5,
        data: rows.map(r => +(r.rate * 100).toFixed(2)),
        lineStyle: lineStyle(chartC.primary), itemStyle: { color: chartC.primary },
        areaStyle: areaGradient(chartC.primary, 26, 2),
        markPoint: {
          symbolSize: 38,
          data: [{ type: 'max', name: '最高' }, { type: 'min', name: '最低' }],
          label: { fontSize: 9, color: chartC.text },
        },
      },
    ],
  }
})

const volumeOpt = computed(() => {
  const rows = fullTrend.value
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

const fullWorkshopOpt = computed(() => {
  const d = [...fullStats.value.workshopDist].filter(w => w.inspections > 0).reverse()
  return {
    tooltip: {
      ...tooltipStyle(), trigger: 'axis', axisPointer: { type: 'shadow' },
      formatter: params => {
        const p = params[0]
        const item = d[p.dataIndex]
        return `${item.name}<br/>检验数 ${fmt(item.inspections)} 件<br/>合格率 ${rateText(item.rate)}%`
      },
    },
    grid: gridStyle({ left: 52, right: 22, top: 20, bottom: 28 }),
    xAxis: { type: 'value', ...valueAxisStyle() },
    yAxis: { type: 'category', data: d.map(x => x.name), ...axisStyle() },
    series: [{
      type: 'bar', barWidth: '52%', data: d.map(x => x.inspections),
      itemStyle: { color: barGradient(chartC.primary), borderRadius: [0, 5, 5, 0] },
      label: {
        show: true, position: 'right', fontSize: 10, color: chartC.textSecondary,
        formatter: p => `${fmt(p.value)} · ${rateText(d[p.dataIndex].rate)}%`,
      },
    }],
  }
})

const crossOpt = computed(() => {
  const isWeek = dimension.value === 'week'
  const rows = isWeek
    ? (fullModel.value?.months || [])
    : (fullModel.value?.weeks || []).filter(w => fullPeriod.value === 'all' || w.monthKey === fullPeriod.value)
  return {
    tooltip: { ...tooltipStyle(), trigger: 'axis', valueFormatter: v => `${v}%` },
    grid: gridStyle({ left: 46, right: 20, top: 20, bottom: 28 }),
    xAxis: { type: 'category', data: rows.map(r => r.label), ...axisStyle() },
    yAxis: { type: 'value', min: 90, max: 100, ...valueAxisStyle(), axisLabel: { ...valueAxisStyle().axisLabel, formatter: '{value}%' } },
    series: [{
      type: 'bar', barWidth: '48%', data: rows.map(r => +(r.rate * 100).toFixed(2)),
      itemStyle: { color: barGradient(chartC.success), borderRadius: [5, 5, 0, 0] },
      label: { show: true, position: 'top', fontSize: 9, color: chartC.textSecondary, formatter: '{c}%' },
    }],
  }
})

const heatOpt = computed(() => {
  const periods = fullPeriods.value.slice(-12)
  const workshops = fullModel.value?.workshops || []
  const map = new Map()
  for (const p of fullPeriods.value) {
    for (const ws of p.workshops || []) {
      if (ws.inspections > 0) map.set(`${p.key}|${ws.name}`, +(ws.rate * 100).toFixed(2))
    }
  }
  const data = []
  periods.forEach((p, xi) => workshops.forEach((w, yi) => {
    const v = map.get(`${p.key}|${w}`)
    if (v != null) data.push([xi, yi, v])
  }))
  return {
    tooltip: { ...tooltipStyle(), position: 'top', formatter: p => `${periods[p.value[0]].label} · ${workshops[p.value[1]]}<br/>合格率 ${p.value[2]}%` },
    grid: gridStyle({ left: 58, right: 18, top: 12, bottom: 56 }),
    xAxis: { type: 'category', data: periods.map(p => p.label), ...axisStyle(), splitArea: { show: true } },
    yAxis: { type: 'category', data: workshops, ...axisStyle(), splitArea: { show: true } },
    visualMap: {
      min: 94, max: 100, dimension: 2, calculable: false, orient: 'horizontal',
      left: 'center', bottom: 2, itemWidth: 9, itemHeight: 90,
      text: ['高', '低'], textStyle: { color: chartC.textMuted, fontSize: 9 },
      inRange: { color: [paletteAt(5), paletteAt(4), paletteAt(3)] },
    },
    series: [{ type: 'heatmap', data, progressive: 0, itemStyle: { borderColor: chartC.cardBg, borderWidth: 1 },
      label: { show: true, fontSize: 9, color: chartC.text, formatter: p => p.value[2].toFixed(1) } }],
  }
})

const fullFacts = computed(() => {
  const s = fullStats.value
  const list = []
  const best = s.bestWorkshop
  const worst = s.worstWorkshop
  if (best) list.push({ icon: '🏆', tone: 'success', label: '表现最佳', text: `${best.name} · ${rateText(best.rate)}%（${fmt(best.inspections)} 件）` })
  if (worst) list.push({ icon: '⚠️', tone: 'warning', label: '重点关注', text: `${worst.name} · ${rateText(worst.rate)}%（不良 ${fmt(worst.fail)} 件）` })
  const peak = [...fullTrend.value].sort((a, b) => b.fail - a.fail)[0]
  if (peak) list.push({ icon: '📉', tone: 'info', label: '不良峰值', text: `${peak.label} · ${fmt(peak.fail)} 件不良，合格率 ${rateText(peak.rate)}%` })
  const total = fullModel.value?.total
  if (total) list.push({ icon: '📦', tone: 'primary', label: '累计检验', text: `${fmt(total.inspections)} 件 · 累计合格率 ${rateText(total.pass / total.inspections)}%` })
  return list
})

/* ---------- TOP KPI / 摘要 / 图表 ---------- */
const topKpis = computed(() => {
  const s = topStats.value
  return [
    { theme: 'kpi-side', status: 'cyan', title: 'TOP 问题数', value: fmt(s.count), unit: '项', subTitle: topLabel.value, iconType: 'text_card' },
    { theme: 'kpi-side', status: 'info', title: '措施明细', value: fmt(s.measureRows), unit: '条', subTitle: `平均 ${s.avgMeasures} 条/问题`, iconType: 'x_y_up' },
    { theme: 'kpi-side', status: 'success', title: '涉及车间', value: s.workshopCount, unit: '个', subTitle: `线体 ${s.lineCount} 条`, iconType: 'x_y_up' },
    { theme: 'kpi-side', status: 'warning', title: '多措施问题', value: s.multiMeasureCount, unit: '项', subTitle: '一个问题多条对策', iconType: 'right' },
    { theme: 'kpi-side', status: 'info', title: '责任人', value: s.ownerCount, unit: '人', subTitle: `高频 ${s.ownerDist[0]?.name || '—'}`, iconType: 'text_card' },
    { theme: 'kpi-side', status: 'cyan', title: '图片凭证', value: s.imageCount, unit: '张', subTitle: '问题 + 整改图片', iconType: 'text_card' },
  ]
})

const topSummary = computed(() => {
  const s = topStats.value
  if (!s.count) return { type: 'info', icon: 'empty', text: `${topLabel.value}暂无 TOP 问题记录`, tags: [] }
  return {
    type: s.multiMeasureCount > 0 ? 'warning' : 'success',
    icon: 'chart',
    text: `${topLabel.value}登记 ${s.count} 项重要问题、${s.measureRows} 条措施，覆盖 ${s.workshopCount} 个车间、${s.lineCount} 条线体；该台账仅记录 TOP 项，不参与全量合格率计算。`,
    tags: [
      { text: `高频车间 ${s.topWorkshop.name} (${s.topWorkshop.count})`, type: 'info' },
      { text: `多措施 ${s.multiMeasureCount} 项`, type: s.multiMeasureCount > 0 ? 'warning' : 'success' },
    ],
  }
})

const trendOpt = computed(() => {
  const rows = trendSeries(topModel.value, dimension.value)
  return {
    color: [chartC.primary, chartC.info],
    tooltip: { ...tooltipStyle(), trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { ...legendStyle(), data: ['问题数', '措施明细'] },
    grid: gridStyle({ left: 46, right: 20, top: 38, bottom: 32 }),
    xAxis: { type: 'category', data: rows.map(r => r.label), ...axisStyle(), axisLabel: { ...axisStyle().axisLabel, interval: 'auto' } },
    yAxis: { type: 'value', ...valueAxisStyle() },
    series: [
      { name: '问题数', type: 'line', smooth: true, symbolSize: 5, data: rows.map(r => r.count),
        lineStyle: lineStyle(chartC.primary), itemStyle: { color: chartC.primary }, areaStyle: areaGradient(chartC.primary, 28, 2) },
      { name: '措施明细', type: 'line', smooth: true, symbolSize: 5, data: rows.map(r => r.measureRows),
        lineStyle: lineStyle(chartC.info), itemStyle: { color: chartC.info } },
    ],
  }
})

const workshopBarOpt = computed(() => {
  const d = [...topStats.value.workshopDist].reverse()
  return {
    tooltip: { ...tooltipStyle(), trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: gridStyle({ left: 46, right: 22, top: 20, bottom: 28 }),
    xAxis: { type: 'value', ...valueAxisStyle() },
    yAxis: { type: 'category', data: d.map(x => x.name), ...axisStyle() },
    series: [{ type: 'bar', barWidth: '52%', data: d.map(x => x.count),
      itemStyle: { color: barGradient(chartC.primary), borderRadius: [0, 5, 5, 0] },
      label: { show: true, position: 'right', color: chartC.textSecondary, fontSize: 10 } }],
  }
})

const tagPieOpt = computed(() => {
  const d = topStats.value.tagDist
  return {
    tooltip: { ...tooltipStyle(), trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: { ...legendStyle(), type: 'scroll', orient: 'vertical', right: 4, top: 'middle', textStyle: { ...legendStyle().textStyle, fontSize: 10 } },
    series: [{ type: 'pie', radius: ['42%', '68%'], center: ['34%', '52%'], avoidLabelOverlap: true,
      itemStyle: pieItemStyle(), label: { show: false }, labelLine: { show: false },
      data: d.map((x, i) => ({ name: x.name, value: x.count, itemStyle: { color: paletteAt(i) } })) }],
  }
})

const monthBarOpt = computed(() => {
  const rows = trendSeries(topModel.value, 'month')
  return {
    tooltip: { ...tooltipStyle(), trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: gridStyle({ left: 44, right: 20, top: 20, bottom: 28 }),
    xAxis: { type: 'category', data: rows.map(r => r.label), ...axisStyle() },
    yAxis: { type: 'value', ...valueAxisStyle() },
    series: [{ type: 'bar', barWidth: '50%', data: rows.map(r => r.count),
      itemStyle: { color: barGradient(chartC.success), borderRadius: [5, 5, 0, 0] },
      label: { show: true, position: 'top', color: chartC.textSecondary, fontSize: 10 } }],
  }
})

const ownerBarOpt = computed(() => {
  const d = ownerRanking(topModel.value, dimension.value, topPeriod.value).slice(0, 8).reverse()
  return {
    tooltip: { ...tooltipStyle(), trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { ...legendStyle(), data: ['问题', '措施'] },
    grid: gridStyle({ left: 50, right: 22, top: 34, bottom: 26 }),
    xAxis: { type: 'value', ...valueAxisStyle() },
    yAxis: { type: 'category', data: d.map(x => x.name), ...axisStyle() },
    series: [
      { name: '问题', type: 'bar', stack: 't', barWidth: '56%', data: d.map(x => x.count), itemStyle: { color: barGradient(chartC.primary) } },
      { name: '措施', type: 'bar', stack: 't', data: d.map(x => x.measures - x.count), itemStyle: { color: barGradient(chartC.info), borderRadius: [0, 5, 5, 0] } },
    ],
  }
})

const linePieOpt = computed(() => {
  const d = topStats.value.lineDist
  return {
    tooltip: { ...tooltipStyle(), trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: { ...legendStyle(), type: 'scroll', orient: 'vertical', right: 4, top: 'middle', textStyle: { ...legendStyle().textStyle, fontSize: 10 } },
    series: [{ type: 'pie', radius: ['40%', '66%'], center: ['34%', '52%'],
      itemStyle: pieItemStyle(), label: { show: false }, labelLine: { show: false },
      data: d.map((x, i) => ({ name: x.name, value: x.count, itemStyle: { color: paletteAt(i + 2) } })) }],
  }
})

const topFacts = computed(() => {
  const s = topStats.value
  const list = []
  list.push({ icon: '🏭', tone: 'primary', label: '高频车间', text: `${s.topWorkshop.name} · ${s.topWorkshop.count} 项，占 ${pct(s.topWorkshop.count, s.count)}%` })
  if (s.lineDist[0]) list.push({ icon: '⚙️', tone: 'info', label: '高发线体', text: `${s.lineDist[0].name} · ${s.lineDist[0].count} 项` })
  if (s.ownerDist[0]) list.push({ icon: '👤', tone: 'warning', label: '责任集中', text: `${s.ownerDist[0].name} · ${s.ownerDist[0].count} 项` })
  if (s.tagDist[0]) list.push({ icon: '🏷️', tone: 'success', label: '主因类别', text: `${s.tagDist[0].name} · ${s.tagDist[0].count} 项` })
  if (s.multiMeasureCount) list.push({ icon: '🔁', tone: 'warning', label: '多次对策', text: `${s.multiMeasureCount} 项问题需多条措施闭环` })
  return list
})

/* ---------- 明细台账 ---------- */
const ledgerRows = computed(() => (topModel.value?.problems || []).filter(p =>
  topPeriod.value === 'all' || p[dimension.value === 'month' ? 'monthKey' : 'weekKey'] === topPeriod.value))
const ledgerMeasureRows = computed(() => ledgerRows.value.reduce((s, p) => s + p.measureCount, 0))
const ledgerGroups = computed(() => ledgerRows.value.map(p => ({
  id: p.id, seq: p.seq, weekLabel: p.weekLabel, workshop: p.workshop, line: p.line,
  owner: p.owner, dueDate: p.dueDate, description: p.description, measures: p.measures,
})))

function openDetail(id = '', focusId = '') {
  detailFocusId.value = focusId || id
  activeLedgerId.value = focusId || id
  detailVisible.value = true
}

watch(ledgerGroups, () => { if (activeLedgerId.value && !ledgerGroups.value.some(g => g.id === activeLedgerId.value)) activeLedgerId.value = '' })
</script>

<style lang="scss" scoped>
.fi-screen { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.fi-state { flex: 1; display: flex; align-items: center; justify-content: center; color: var(--color-text-muted); font-size: 14px;
  &--err { color: var(--color-danger); } }
.fi-body { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 12px; }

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

.fi-nav { flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.fi-nav-tabs { display: flex; gap: 6px; padding: 4px; border: 1px solid var(--color-border-light); border-radius: 11px; background: var(--color-bg-soft);
  button { display: inline-flex; align-items: center; gap: 6px; padding: 7px 16px; font-size: 12.5px; font-family: inherit;
    cursor: pointer; color: var(--color-text-secondary); background: transparent; border: none; border-radius: 8px; transition: all .2s;
    em { font-style: normal; font-size: 10px; opacity: .7; }
    &:hover:not(.active) { color: var(--color-text-primary); background: var(--color-bg-hover); }
    &.active { color: var(--color-on-primary); background: var(--color-primary); font-weight: 600; } } }
.fi-nav-icon { font-size: 13px; }
.fi-cover { display: flex; gap: 18px; flex-wrap: wrap;
  span { display: inline-flex; align-items: baseline; gap: 6px; font-size: 11px; color: var(--color-text-muted);
    i { font-style: normal; } b { font-size: 16px; font-weight: 700; color: var(--color-primary); font-variant-numeric: tabular-nums; } } }

.fi-period-bar { flex: 0 0 auto; display: flex; align-items: center; gap: 10px; }
.fi-source { display: inline-flex; align-items: center; gap: 7px; font-size: 11px; color: var(--color-text-muted);
  i { width: 6px; height: 6px; border-radius: 50%; background: var(--color-primary); } }

.fi-grid { flex: 1; min-height: 0; display: grid; gap: 12px; }
.fi-grid--full {
  grid-template-columns: 5fr 3.4fr 3.6fr;
  grid-template-rows: 1fr 1fr;
  .fi-passrate { grid-column: 1; grid-row: 1; }
  .fi-volume { grid-column: 2; grid-row: 1; }
  .fi-workshop { grid-column: 3; grid-row: 1; }
  .fi-cross { grid-column: 1; grid-row: 2; }
  .fi-heat { grid-column: 2; grid-row: 2; }
  .fi-facts { grid-column: 3; grid-row: 2; }
}
.fi-grid--top {
  grid-template-columns: 5fr 3.4fr 3.6fr;
  grid-template-rows: 1fr 1fr .6fr;
  .fi-trend { grid-column: 1; grid-row: 1; }
  .fi-workshop { grid-column: 2; grid-row: 1; }
  .fi-tagpie { grid-column: 3; grid-row: 1; }
  .fi-month { grid-column: 1; grid-row: 2; }
  .fi-owner { grid-column: 2; grid-row: 2; }
  .fi-line { grid-column: 3; grid-row: 2; }
  .fi-facts { grid-column: 1 / 4; grid-row: 3; }
}
.fi { min-height: 0; display: flex; flex-direction: column;
  :deep(.screen-card__body) { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  :deep(.screen-card__header) { margin-bottom: 12px; } }
.fi-title { font-size: 14px; font-weight: 600; letter-spacing: .2px; line-height: 1.35; color: var(--color-text-primary); }
.fi-sub { font-size: 11px; letter-spacing: .1px; color: var(--color-text-muted); }
.fi-chart { flex: 1; min-height: 100px; width: 100%; }

.fi-facts-body { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; align-content: start; }
.fi-fact { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border: 1px solid var(--color-border-light);
  border-radius: 10px; background: var(--color-bg-soft);
  &-ico { flex: 0 0 auto; width: 30px; height: 30px; display: flex; align-items: center; justify-content: center;
    border-radius: 8px; font-size: 15px; background: color-mix(in srgb, var(--color-primary) 12%, transparent); }
  &-main { min-width: 0; b { display: block; font-size: 11px; color: var(--color-text-muted); font-weight: 500; }
    p { margin: 3px 0 0; font-size: 12.5px; font-weight: 600; color: var(--color-text-primary);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } }
  &.is-info &-ico { background: color-mix(in srgb, var(--color-info) 14%, transparent); }
  &.is-warning &-ico { background: color-mix(in srgb, var(--color-warning) 16%, transparent); }
  &.is-success &-ico { background: color-mix(in srgb, var(--color-success) 14%, transparent); }
}

.fi-table-card { flex: 1; min-height: 0; }
.fi-table-wrap { flex: 1; min-height: 0; overflow: auto; border: 1px solid var(--color-border-light); border-radius: 10px;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 7px; height: 7px; } &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 4px; } }
.fi-ledger-table { width: 100%; border-collapse: collapse; font-size: 11.5px;
  th { position: sticky; top: 0; z-index: 2; padding: 9px 8px; text-align: left; white-space: nowrap; font-weight: 600;
    color: var(--color-primary); background: var(--color-bg-elevated); border-bottom: 1px solid var(--color-border); }
  td { padding: 7px 8px; border-bottom: 1px solid var(--color-border-light); color: var(--color-text-secondary); vertical-align: middle; }
  tbody tr { cursor: pointer; transition: background .15s;
    &:hover { background: var(--color-bg-hover); }
    &.is-active { background: color-mix(in srgb, var(--color-primary) 12%, transparent); } }
  .is-left { white-space: normal; line-height: 1.5; min-width: 90px; }
  .is-seq { font-variant-numeric: tabular-nums; font-weight: 700; color: var(--color-primary); text-align: center; }
  td[rowspan] { background: var(--color-bg-soft); font-weight: 500; color: var(--color-text-primary); }
  .fi-empty { padding: 30px; text-align: center; color: var(--color-text-muted); }
}
.fi-tag { display: inline-block; padding: 2px 7px; border-radius: 9px; font-size: 10px; white-space: nowrap;
  color: var(--color-info); background: color-mix(in srgb, var(--color-info) 12%, transparent); }
</style>

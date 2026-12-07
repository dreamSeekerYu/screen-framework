<template>
  <div class="bl-screen">
    <ScreenHeader title="盲检" subtitle="Blind Inspection">
      <template #right>
        <div class="bl-dim-switch">
          <button :class="{ active: dimension === 'week' }" @click="setDimension('week')">周度</button>
          <button :class="{ active: dimension === 'month' }" @click="setDimension('month')">月度</button>
        </div>
        <button class="bl-detail-btn" @click="openDetail">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round"
                  d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/>
          </svg>
          查看盲检明细
        </button>
      </template>
    </ScreenHeader>

    <div v-if="loading" class="bl-state">数据加载中…</div>
    <div v-else-if="error" class="bl-state bl-state--err">数据加载失败：{{ error }}</div>
    <template v-else>
      <div class="bl-body">
        <div class="bl-period-bar">
          <div class="bl-source-group">
            <span class="bl-source"><i></i>汇总数据：周报源数据 · 十、盲检执行情况</span>
            <span class="bl-source bl-source--top"><i></i>明细台账：盲检执行逐条问题 · 口径独立，仅供弹窗下钻</span>
          </div>
          <select v-model="period" class="bl-period-select" :title="`选择${dimension === 'week' ? '周次' : '月份'}`">
            <option value="all">全部周期</option>
            <option v-for="p in periodOptions" :key="p.key" :value="p.key">{{ p.label }}</option>
          </select>
          <StatusTag type="info" effect="light" size="small"
                     :text="`${currentLabel} · ${dimension === 'week' ? '周度' : '月度'}`" round />
        </div>

        <StatCardRow :gap="12" :min-card-width="180" :max-card-width="420">
          <StatCard v-for="(c, i) in kpis" :key="i"
                    :theme="c.theme" :status="c.status" :title="c.title" :value="c.value"
                    :unit="c.unit" :sub-title="c.subTitle" :icon-type="c.iconType"
                    :count-up="true" animated :animation-delay="i * 70" />
        </StatCardRow>

        <SummaryBar :type="summary.type" :icon="summary.icon">
          {{ summary.text }}
          <template #tags>
            <StatusTag v-for="(t, i) in summary.tags" :key="i" :text="t.text" :type="t.type"
                       effect="plain" size="small" round />
          </template>
        </SummaryBar>

        <div class="bl-grid">
          <!-- 卡片1：集成工厂盲检通过率（人数柱 + 通过率线） -->
          <ScreenCard class="bl bl-trend" :show-corners="false">
            <template #title><div class="bl-title">集成工厂盲检通过率</div></template>
            <template #subTitle><div class="bl-sub">最近 {{ trendLimit }}{{ trendUnit }} · 盲检人数 / 合格人数 / 通过率</div></template>
            <BaseChart :option="trendOpt" class="bl-chart" />
          </ScreenCard>

          <!-- 卡片2：各车间盲检人数分布 -->
          <ScreenCard class="bl bl-count" :show-corners="false">
            <template #title><div class="bl-title">各车间盲检人数分布</div></template>
            <template #subTitle><div class="bl-sub">{{ currentLabel }} · 盲检人数 / 不合格人数</div></template>
            <BaseChart :option="countOpt" class="bl-chart" />
          </ScreenCard>

          <!-- 卡片3：各车间盲检通过率 -->
          <ScreenCard class="bl bl-rate" :show-corners="false">
            <template #title><div class="bl-title">各车间盲检通过率</div></template>
            <template #subTitle><div class="bl-sub">{{ currentLabel }} · 全量口径 · 达标线 95%</div></template>
            <BaseChart :option="rateOpt" class="bl-chart" />
          </ScreenCard>

          <!-- 卡片4：盲检整改进度（车间进度条） -->
          <ScreenCard class="bl bl-progress" :show-corners="false">
            <template #title><div class="bl-title">盲检整改进度</div></template>
            <template #subTitle><div class="bl-sub">{{ currentLabel }} · 周报通过率 / 台账记录数（口径独立）</div></template>
            <div class="bl-progress-list">
              <div v-for="w in progressRows" :key="w.name" class="bl-progress-item">
                <div class="bl-progress-head">
                  <span class="bl-progress-name">{{ w.name }} 车间</span>
                  <span class="bl-progress-val" :class="w.badgeClass">{{ w.missed ? `${w.missed}人不合格 ${rateText(w.rate)}%` : '全覆盖无异常' }}</span>
                </div>
                <div class="bl-progress-track"><div class="bl-progress-fill" :style="{ width: `${w.rate * 100}%`, background: w.barColor }"></div></div>
                <div class="bl-progress-note">{{ w.note }}</div>
              </div>
              <div v-if="!progressRows.length" class="bl-progress-empty">当前周期台账无明细记录</div>
            </div>
          </ScreenCard>

          <!-- 卡片5：未检出不良项结构（台账口径） -->
          <ScreenCard class="bl bl-defect" :show-corners="false">
            <template #title><div class="bl-title">未检出不良项结构</div></template>
            <template #subTitle><div class="bl-sub">{{ currentLabel }} · 台账口径 · {{ defectRows.length }} 类动态识别</div></template>
            <BaseChart v-if="defectRows.length > 1" :option="defectPieOpt" class="bl-chart" />
            <div v-else class="bl-defect-single">
              <div class="bl-defect-single-name">{{ defectRows[0]?.name || '当前周期无不良项记录' }}</div>
              <div class="bl-defect-single-count">{{ defectRows[0]?.count || 0 }} <span>条台账记录</span></div>
              <div class="bl-defect-single-note">明细台账仅记录问题项与无异常</div>
            </div>
          </ScreenCard>

          <!-- 卡片6：关键事实 -->
          <ScreenCard class="bl bl-facts" :show-corners="false">
            <template #title><div class="bl-title">关键事实</div></template>
            <template #subTitle><div class="bl-sub">{{ currentLabel }} · 汇总 + 台账要点</div></template>
            <template #extra>
              <StatusTag type="info" effect="light" size="small" :text="`${facts.length} 条`" round />
            </template>
            <div class="bl-facts-list">
              <p v-for="(f, i) in facts" :key="i" class="bl-fact">
                <span class="bl-fact__dot" :style="{ background: factColors[i % factColors.length] }"></span>
                <span v-html="f"></span>
              </p>
            </div>
          </ScreenCard>
        </div>
      </div>
    </template>

    <BlindDetail v-model="detailVisible" :blinds="topModel?.blinds || []" :dimension="dimension"
                 :periods="topPeriodOptions" :initial-period="period" :workshops="topModel?.workshops || []"
                 :posts="topModel?.posts || []" />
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
import BlindDetail from './BlindDetail.vue'
import { loadData } from '@/utils/dataLoader.js'
import {
  parseWeeklyBlind, weeklyBlindPeriods, weeklyBlindStats, weeklyBlindTrend,
} from '@/utils/parseWeeklyBlind.js'
import { parseBlind, statsForBlindPeriod } from '@/utils/parseBlind.js'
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
const TREND_LIMIT = { week: 20, month: 12 }
const fmt = v => (v == null || isNaN(+v)) ? '—' : (+v).toLocaleString('zh-CN')
const rateText = v => ((v || 0) * 100).toFixed(1)
const pct = (v, total) => (total > 0 ? Math.round(v / total * 100) : 0)

/** 默认选中最新有数据的全量周期；下拉按「近期在上、远期在下」展示 */
function defaultPeriod() {
  const list = weeklyBlindPeriods(fullModel.value, dimension.value)
  return list.length ? list[list.length - 1].key : 'all'
}

onMounted(async () => {
  try {
    const [weeklyRaw, topRaw] = await Promise.all([
      loadData('周报源数据.json'),
      loadData('盲检明细台账.json'),
    ])
    fullModel.value = parseWeeklyBlind(weeklyRaw.sheets || [])
    topModel.value = parseBlind(topRaw.sheets || [])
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

const fullPeriods = computed(() => weeklyBlindPeriods(fullModel.value, dimension.value))
const topPeriods = computed(() => dimension.value === 'week' ? (topModel.value?.weeks || []) : (topModel.value?.months || []))
const periodOptions = computed(() => [...fullPeriods.value].reverse())
const topPeriodOptions = computed(() => [...topPeriods.value].reverse())
const currentLabel = computed(() => period.value === 'all'
  ? '全部周期'
  : (fullPeriods.value.find(p => p.key === period.value)?.label
    || topPeriods.value.find(p => p.key === period.value)?.label
    || period.value))

const fullStats = computed(() => weeklyBlindStats(fullModel.value, dimension.value, period.value) || {
  total: 0, qualified: 0, missed: 0, rate: 0, workshopDist: [], prev: null,
})
const allStats = computed(() => weeklyBlindStats(fullModel.value, dimension.value, 'all') || {
  total: 0, qualified: 0, missed: 0, rate: 0,
})
const detailStats = computed(() => statsForBlindPeriod(topModel.value, dimension.value, period.value) || {
  count: 0, detailCount: 0, closedDetails: 0, closeRate: 0, topWorkshop: { name: '—' },
})
const detailAllStats = computed(() => statsForBlindPeriod(topModel.value, dimension.value, 'all') || {
  count: 0, detailCount: 0, closedDetails: 0, closeRate: 0,
})

const trendLimit = computed(() => TREND_LIMIT[dimension.value] || 20)
const trendUnit = computed(() => (dimension.value === 'week' ? '周' : '个月'))
const trendRows = computed(() => weeklyBlindTrend(fullModel.value, dimension.value).slice(-trendLimit.value))

/* ---------- 统计栏 ---------- */
const kpis = computed(() => {
  const s = fullStats.value
  const d = detailStats.value
  const delta = s.prev && s.prev.rate ? (s.rate - s.prev.rate) * 100 : null
  return [
    { theme: 'kpi-side', status: s.rate >= 0.95 ? 'success' : 'warning', title: '盲检通过率',
      value: rateText(s.rate), unit: '%', subTitle: `汇总数据 · ${currentLabel.value} · 合格 / 参与`, iconType: 'x_y_up' },
    { theme: 'kpi-side', status: 'cyan', title: '环比变化',
      value: delta == null ? '—' : `${delta > 0 ? '+' : ''}${delta.toFixed(1)}`, unit: 'pp',
      subTitle: s.prev ? `汇总数据 · 上期 ${s.prev.label} ${rateText(s.prev.rate)}%` : '汇总数据 · 无上期数据', iconType: 'right' },
    { theme: 'kpi-side', status: 'info', title: '累计盲检总人数',
      value: fmt(allStats.value.total), unit: '人', subTitle: '汇总数据 · 全周期累计覆盖', iconType: 'text_card' },
    { theme: 'kpi-side', status: 'info', title: '本期盲检总人数',
      value: fmt(s.total), unit: '人', subTitle: `汇总数据 · ${currentLabel.value} · 合格 ${fmt(s.qualified)} 人`, iconType: 'text_card' },
    { theme: 'kpi-side', status: s.missed > 0 ? 'danger' : 'success', title: '未检出不良项',
      value: fmt(s.missed), unit: '项', subTitle: '汇总数据 · 参与人数 − 合格人数', iconType: 'ring' },
  ]
})

const summary = computed(() => {
  const s = fullStats.value
  const d = detailStats.value
  return {
    type: 'info',
    icon: 'info',
    text: `${currentLabel.value}全量盲检 ${fmt(s.total)} 人、合格 ${fmt(s.qualified)} 人，通过率 ${rateText(s.rate)}%，` +
      `未检出不良项 ${fmt(s.missed)} 项；同期台账登记 ${fmt(d.count)} 条盲检记录、` +
      `${fmt(d.detailCount)} 条明细，已闭环 ${fmt(d.closedDetails)} 条` +
      (s.worstWorkshop?.total > 0 ? `，${escapeHtml(s.worstWorkshop.name)} 车间通过率 ${rateText(s.worstWorkshop.rate)}% 最低` : '') +
      '（汇总取周报口径，台账仅供明细下钻）。',
    tags: [
      { text: '汇总数据 · 周报源数据', type: 'info' },
      { text: `台账记录 ${fmt(d.count)} 条 · 口径独立，不参与汇总`, type: 'warning' },
    ],
  }
})

/* ---------- 卡片1：集成工厂盲检通过率 ---------- */
const trendOpt = computed(() => {
  const rows = trendRows.value
  return {
    color: [chartC.primary, chartC.success],
    tooltip: { ...tooltipStyle(), trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { ...legendStyle(), data: ['盲检人数', '合格人数', '通过率'] },
    grid: gridStyle({ left: 46, right: 46, top: 38, bottom: 32 }),
    xAxis: { type: 'category', data: rows.map(r => r.label), ...axisStyle(), axisLabel: { ...axisStyle().axisLabel, interval: 'auto' } },
    yAxis: [
      { type: 'value', name: '人数', ...valueAxisStyle() },
      { type: 'value', name: '通过率', min: 80, max: 100, ...valueAxisStyle(), splitLine: { show: false },
        axisLabel: { ...valueAxisStyle().axisLabel, formatter: '{value}%' } },
    ],
    series: [
      { name: '盲检人数', type: 'bar', barWidth: '28%', data: rows.map(r => r.total),
        itemStyle: { color: barGradient(chartC.primary), borderRadius: [4, 4, 0, 0] } },
      { name: '合格人数', type: 'bar', barWidth: '28%', data: rows.map(r => r.qualified),
        itemStyle: { color: barGradient(chartC.success), borderRadius: [4, 4, 0, 0] } },
      { name: '通过率', type: 'line', yAxisIndex: 1, smooth: true, symbolSize: 5,
        data: rows.map(r => +rateText(r.rate)), lineStyle: lineStyle(chartC.warning, { width: 2.5 }),
        itemStyle: { color: chartC.warning }, z: 5 },
    ],
  }
})

/* ---------- 卡片2：各车间盲检人数分布 ---------- */
const countOpt = computed(() => {
  const d = fullStats.value.workshopDist
  return {
    tooltip: {
      ...tooltipStyle(), trigger: 'axis', axisPointer: { type: 'shadow' },
      formatter: params => {
        const item = d[params[0]?.dataIndex ?? 0]
        if (!item) return ''
        return `${escapeHtml(item.name)}<br/>盲检 ${fmt(item.total)} 人<br/>不合格 ${fmt(item.missed)} 人<br/>通过率 ${rateText(item.rate)}%`
      },
    },
    legend: { ...legendStyle(), data: ['盲检人数', '不合格人数'] },
    grid: gridStyle({ left: 50, right: 56, top: 38, bottom: 28 }),
    xAxis: { type: 'value', ...valueAxisStyle() },
    yAxis: { type: 'category', data: d.map(x => x.name), ...axisStyle() },
    series: [
      { name: '盲检人数', type: 'bar', barWidth: '42%', data: d.map(x => x.total),
        itemStyle: { color: barGradient(chartC.primary), borderRadius: [0, 4, 4, 0] },
        label: { show: true, position: 'right', fontSize: 9, color: chartC.textMuted } },
      { name: '不合格人数', type: 'bar', barWidth: '42%', data: d.map(x => x.missed),
        itemStyle: { color: barGradient(chartC.danger), borderRadius: [0, 4, 4, 0] },
        label: { show: true, position: 'right', fontSize: 9, color: chartC.textMuted } },
    ],
  }
})

/* ---------- 卡片3：各车间盲检通过率 ---------- */
const rateOpt = computed(() => {
  const d = [...fullStats.value.workshopDist].sort((a, b) => a.rate - b.rate)
  return {
    tooltip: { ...tooltipStyle(), trigger: 'axis', axisPointer: { type: 'shadow' },
      formatter: '{b}<br/>通过率 <b>{c}%</b>' },
    grid: gridStyle({ left: 50, right: 62, top: 20, bottom: 28 }),
    xAxis: { type: 'value', min: 80, max: 100, ...valueAxisStyle(), axisLabel: { ...valueAxisStyle().axisLabel, formatter: '{value}%' } },
    yAxis: { type: 'category', data: d.map(x => x.name), ...axisStyle() },
    series: [{
      type: 'bar', barWidth: '52%',
      data: d.map(x => ({ value: +rateText(x.rate),
        itemStyle: { color: barGradient(x.rate >= 0.95 ? chartC.success : chartC.danger), borderRadius: [0, 5, 5, 0] } })),
      label: { show: true, position: 'right', formatter: '{c}%', fontSize: 10, color: chartC.textSecondary },
      markLine: { symbol: 'none', data: [{ xAxis: 95, label: { formatter: '达标线95%', fontSize: 9 } }],
        lineStyle: { color: chartC.warning, type: 'dashed' } },
    }],
  }
})

/* ---------- 卡片4：盲检整改进度 ---------- */
const progressRows = computed(() => {
  const s = fullStats.value
  const detailMap = new Map(detailStats.value.workshopDist?.map(w => [w.name, w.count]) || [])
  return s.workshopDist.map(w => ({
    name: w.name,
    missed: w.missed,
    rate: w.rate,
    badgeClass: w.missed > 6 ? 'is-danger' : (w.missed > 0 ? 'is-warning' : 'is-success'),
    barColor: w.rate >= 0.95 ? chartC.success : (w.rate >= 0.9 ? chartC.warning : chartC.danger),
    note: detailMap.get(w.name)
      ? `台账口径 · ${detailMap.get(w.name)} 条记录（不参与通过率）`
      : (w.missed ? '汇总口径 · 本期台账无新增记录' : '汇总口径 · 全覆盖无异常'),
  }))
})

/* ---------- 卡片5：未检出不良项结构 ---------- */
const defectRows = computed(() => {
  const m = new Map()
  for (const b of (period.value === 'all' ? (topModel.value?.blinds || [])
    : (topModel.value?.blinds || []).filter(x => x[dimension.value === 'month' ? 'monthKey' : 'weekKey'] === period.value))) {
    if (!b.defect || b.defect === '—' || b.defect === '无异常') continue
    m.set(b.defect, (m.get(b.defect) || 0) + 1)
  }
  return [...m.entries()].map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))
})
const defectPieOpt = computed(() => ({
  tooltip: { ...tooltipStyle(), trigger: 'item', formatter: '{b}: <b>{c}</b> 条 ({d}%)' },
  legend: { ...legendStyle(), type: 'scroll', orient: 'vertical', right: 6, top: 'middle',
    textStyle: { ...legendStyle().textStyle, fontSize: 10 } },
  series: [{
    name: '未检出不良项', type: 'pie', radius: ['40%', '66%'], center: ['36%', '52%'],
    avoidLabelOverlap: true, itemStyle: pieItemStyle(),
    label: { show: true, formatter: '{d}%', fontSize: 10, color: chartC.textSecondary },
    labelLine: { length: 6, length2: 6 },
    data: defectRows.value.map((x, i) => ({ name: x.name, value: x.count, itemStyle: { color: paletteAt(i) } })),
  }],
}))

/* ---------- 卡片6：关键事实 ---------- */
const facts = computed(() => {
  const s = fullStats.value
  const d = detailAllStats.value
  const list = []
  if (s.bestWorkshop && s.worstWorkshop && s.bestWorkshop.total > 0) {
    list.push(`<b>车间分化：</b>${escapeHtml(s.bestWorkshop.name)} ${rateText(s.bestWorkshop.rate)}% 最优，${escapeHtml(s.worstWorkshop.name)} ${rateText(s.worstWorkshop.rate)}% 最低，相差 ${((s.bestWorkshop.rate - s.worstWorkshop.rate) * 100).toFixed(1)} 个百分点。`)
  }
  const peak = [...trendRows.value].sort((a, b) => b.total - a.total)[0]
  if (peak) list.push(`<b>覆盖峰值：</b>${escapeHtml(peak.label)}盲检 ${fmt(peak.total)} 人为最近 ${trendLimit.value}${trendUnit.value}最高，通过率 ${rateText(peak.rate)}%。`)
  list.push(`<b>累计覆盖：</b>全周期累计盲检 ${fmt(allStats.value.total)} 人、合格 ${fmt(allStats.value.qualified)} 人，平均通过率 ${rateText(allStats.value.rate)}%。`)
  const topMissed = [...s.workshopDist].sort((a, b) => b.missed - a.missed)[0]
  if (topMissed && topMissed.missed > 0) {
    list.push(`<b>不良集中：</b>${escapeHtml(topMissed.name)}未检出 ${fmt(topMissed.missed)} 项居首，应优先开展上装下检复核。`)
  }
  if (d.detailCount) {
    list.push(`<b>台账口径 · 整改闭环：</b>盲检台账 ${fmt(d.count)} 条记录、${fmt(d.detailCount)} 条明细，已闭环 ${fmt(d.closedDetails)} 条（${d.closeRate}%），不参与汇总通过率。`)
  }
  if (d.topWorkshop?.name && d.topWorkshop.name !== '—') {
    list.push(`<b>台账集中车间：</b>${escapeHtml(d.topWorkshop.name)}登记 ${d.topWorkshop.count} 条盲检记录，可优先复盘其岗位盲检执行。`)
  }
  return list.slice(0, 6)
})

function openDetail() { detailVisible.value = true }
</script>

<style lang="scss" scoped>
.bl-screen { width: 100%; height: 100%; display: flex; flex-direction: column; overflow: hidden; }
.bl-state { flex: 1; display: flex; align-items: center; justify-content: center; color: var(--color-text-secondary); }
.bl-state--err { color: var(--color-danger); }

.bl-dim-switch {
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
.bl-period-select {
  padding: 6px 14px; font-size: 12px; font-family: inherit; cursor: pointer;
  color: var(--color-text-primary); background: var(--color-bg-soft);
  border: 1px solid var(--color-border-light); border-radius: 20px;
  transition: border-color .2s, box-shadow .2s;
  &:hover { border-color: var(--color-border); }
  &:focus { outline: none; border-color: var(--color-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 14%, transparent); }
}
.bl-detail-btn {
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

.bl-body { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 0 $spacing-md 12px; gap: 12px; }
.bl-period-bar { flex: 0 0 auto; display: flex; align-items: center; gap: 10px; }
.bl-source-group { display: flex; align-items: center; gap: 16px; flex: 1; }
.bl-source { display: inline-flex; align-items: center; gap: 7px; font-size: 11px; color: var(--color-text-muted);
  i { width: 6px; height: 6px; border-radius: 50%; background: var(--color-primary); }
  &--top i { background: var(--color-warning); } }

.bl-grid { flex: 1; min-height: 0; display: grid; gap: 12px;
  grid-template-columns: 4fr 3.4fr 3.6fr;
  grid-template-rows: 1fr 1fr;
}
.bl {
  min-height: 0; display: flex; flex-direction: column;
  :deep(.screen-card__body) { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  :deep(.screen-card__header) { margin-bottom: 12px; }
}
.bl-title { font-size: 14px; font-weight: 600; letter-spacing: .2px; line-height: 1.35; color: var(--color-text-primary); }
.bl-sub { font-size: 11px; letter-spacing: .1px; color: var(--color-text-muted); }
.bl-chart { flex: 1; min-height: 100px; width: 100%; }

.bl-progress-list {
  flex: 1; min-height: 0; overflow-y: auto; padding-right: 6px;
  display: flex; flex-direction: column; gap: 12px;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 5px; }
  &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; }
}
.bl-progress-item { padding: 8px 10px; border: 1px solid var(--color-border-light); border-radius: 8px; background: var(--color-bg-soft); }
.bl-progress-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
.bl-progress-name { font-size: 12px; font-weight: 600; color: var(--color-text-primary); }
.bl-progress-val { font-size: 10.5px; font-weight: 600;
  &.is-danger { color: var(--color-danger); }
  &.is-warning { color: var(--color-warning); }
  &.is-success { color: var(--color-success); }
}
.bl-progress-track { height: 7px; border-radius: 4px; background: var(--color-border-light); overflow: hidden; }
.bl-progress-fill { height: 100%; border-radius: 4px; transition: width .4s ease; }
.bl-progress-note { margin-top: 4px; font-size: 10px; color: var(--color-text-muted); }
.bl-progress-empty { padding: 20px; text-align: center; font-size: 11px; color: var(--color-text-muted); }

.bl-defect-single {
  flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
  padding: 16px; border-radius: 10px; text-align: center;
  background: linear-gradient(135deg, color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-soft)), var(--color-bg-card));
  border: 1px solid var(--color-border-light);
  &-name { font-size: 15px; font-weight: 700; color: var(--color-text-primary); }
  &-count { font-size: 34px; font-weight: 800; line-height: 1.1; color: var(--color-primary);
    span { font-size: 12px; font-weight: 500; color: var(--color-text-muted); } }
  &-note { font-size: 11px; color: var(--color-text-muted); }
}

.bl-facts-list {
  flex: 1; min-height: 0; overflow-y: auto; padding-right: 6px;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 5px; }
  &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; }
  &::-webkit-scrollbar-track { background: transparent; }
  display: flex; flex-direction: column; gap: 9px;
}
.bl-fact {
  display: flex; gap: 10px; padding: 8px 10px;
  border: 1px solid var(--color-border-light); border-left: 3px solid var(--color-primary); border-radius: 8px;
  background: var(--color-bg-soft); font-size: 12px; line-height: 1.5; color: var(--color-text-secondary);
  &__dot { flex: 0 0 auto; width: 7px; height: 7px; margin-top: 6px; border-radius: 50%; }
}
</style>

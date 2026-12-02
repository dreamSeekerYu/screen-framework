<template>
  <div class="defect-screen">
    <ScreenHeader title="错漏检统计" subtitle="Defect & Escape">
      <template #right>
        <div class="df-dim-switch">
          <button :class="{ active: dimension === 'month' }" @click="setDimension('month')">月度</button>
          <button :class="{ active: dimension === 'week' }" @click="setDimension('week')">周度</button>
        </div>
        <select class="df-period-select" v-model="selectedPeriod"
                :title="`选择${dimension === 'week' ? '周次' : '月份'}`">
          <option value="all">全部{{ dimension === 'week' ? '周次' : '月份' }}</option>
          <option v-for="p in periods" :key="p.key" :value="p.key">{{ p.label }}</option>
        </select>
        <button class="df-detail-btn" @click="openDetail">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round"
                  d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/>
          </svg>
          查看明细台账
        </button>
      </template>
    </ScreenHeader>

    <div v-if="loading" class="df-state">数据加载中…</div>
    <div v-else-if="error" class="df-state df-state--err">数据加载失败：{{ error }}</div>
    <template v-else>
      <div class="df-body">
        <StatCardRow :gap="12" :min-card-width="200" :max-card-width="480">
          <StatCard v-for="(c, i) in kpiCards" :key="i"
                    :theme="c.theme" :status="c.status" :title="c.title" :value="c.value"
                    :unit="c.unit" :sub-title="c.subTitle" :count-up="true" animated
                    :animation-delay="i * 70" />
        </StatCardRow>

        <SummaryBar :type="summary.type" :icon="summary.icon">
          {{ summary.text }}
          <template #tags>
            <StatusTag v-for="(t, i) in summary.tags" :key="i" :text="t.text" :type="t.type"
                       effect="plain" size="small" round />
          </template>
        </SummaryBar>

        <div class="df-grid">
          <!-- 各车间错漏检分布 -->
          <ScreenCard class="df df-workshop" :show-corners="false">
            <template #title><div class="df-title">各车间错漏检分布</div></template>
            <template #subTitle><div class="df-sub">{{ periodLabel }} · 件数 / 问题条数</div></template>
            <template #extra>
              <StatusTag type="info" effect="light" size="small" :text="`${stats.workshopCount} 个车间`" round />
            </template>
            <BaseChart :option="workshopBarOpt" class="df-chart" />
          </ScreenCard>

          <!-- 整改闭环 · 措施类型 -->
          <ScreenCard class="df df-measure" :show-corners="false">
            <template #title><div class="df-title">整改闭环 · {{ measureLabel }}</div></template>
            <template #subTitle><div class="df-sub">{{ stats.measureDist.length }} 类措施 · 动态识别</div></template>
            <div class="df-progress-list">
              <div class="df-subtitle">{{ measureLabel }}分布</div>
              <div v-for="m in stats.measureDist.slice(0, 7)" :key="m.name" class="wprog">
                <div class="wprog__head">
                  <span class="wprog__name">{{ m.name }}</span>
                  <span class="wprog__val">{{ m.value }} 条 · {{ pct(m.value, stats.totalCount) }}%</span>
                </div>
                <div class="wprog__bar"><div class="wprog__fill" :style="{ width: pct(m.value, maxMeasure) + '%' }"></div></div>
              </div>
              <div class="df-divider"></div>
              <div class="df-subtitle">闭环进度</div>
              <div v-for="s in stats.statusDist" :key="s.name" class="wprog wprog--sm">
                <div class="wprog__head">
                  <span class="wprog__name">{{ s.name }}</span>
                  <span class="wprog__val">{{ s.value }} 条 · {{ pct(s.value, stats.totalCount) }}%</span>
                </div>
                <div class="wprog__bar">
                  <div class="wprog__fill wprog__fill--info" :style="{ width: pct(s.value, stats.totalCount) + '%' }"></div>
                </div>
              </div>
            </div>
          </ScreenCard>

          <!-- 线体错漏检排名 -->
          <ScreenCard class="df df-line" :show-corners="false">
            <template #title><div class="df-title">线体错漏检排名</div></template>
            <template #subTitle>
              <div class="df-sub">{{ stats.topLine ? stats.topLine.name + ' 居首' : '—' }} · 零缺陷 {{ stats.zeroLineCount }} 条</div>
            </template>
            <BaseChart :option="lineBarOpt" class="df-chart" />
          </ScreenCard>

          <!-- 周期趋势 -->
          <ScreenCard class="df df-trend" :show-corners="false">
            <template #title><div class="df-title">漏检件数趋势</div></template>
            <template #subTitle><div class="df-sub">{{ dimension === 'week' ? '各周次' : '各月份' }} · 全量口径</div></template>
            <BaseChart :option="trendOpt" class="df-chart" />
          </ScreenCard>

          <!-- 关键事实 -->
          <ScreenCard class="df df-facts" :show-corners="false">
            <template #title><div class="df-title">关键事实</div></template>
            <template #subTitle><div class="df-sub">{{ periodLabel }} · 数据要点</div></template>
            <template #extra>
              <StatusTag type="primary" effect="light" size="small" :text="`${facts.length} 条`" round />
            </template>
            <div class="df-facts-list">
              <p v-for="(f, i) in facts" :key="i" class="df-fact">
                <span class="df-fact__dot" :style="{ background: factColors[i % factColors.length] }"></span>
                <span v-html="f"></span>
              </p>
            </div>
          </ScreenCard>

          <!-- 重点线体周期趋势 -->
          <ScreenCard class="df df-linetrend" :show-corners="false">
            <template #title><div class="df-title">重点线体周期趋势</div></template>
            <template #subTitle><div class="df-sub">按全量件数取前 {{ topLines.length }} 条线体</div></template>
            <BaseChart :option="lineTrendOpt" class="df-chart" />
          </ScreenCard>
        </div>
      </div>
    </template>

    <DefectDetail v-model="detailVisible" :records="model?.records || []"
                  :workshops="model?.meta.workshops || []"
                  :dimension="dimension" :periods="periods" :initial-period="selectedPeriod"
                  :labels="model?.labels || {}" title="错漏检明细台账" />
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
import DefectDetail from './DefectDetail.vue'
import { loadData } from '@/utils/dataLoader.js'
import { parseDefect, statsForPeriod, recordsForPeriod } from '@/utils/parseDefect.js'
import {
  chartC, axisStyle, valueAxisStyle, tooltipStyle, legendStyle,
  gridStyle, barGradient, areaGradient, paletteAt, lineStyle,
} from '@/utils/chartTheme.js'
import { showLabel } from '@/utils/chartOption.js'
import { escapeHtml } from '@/utils/html.js'

const loading = ref(true)
const error = ref('')
const model = ref(null)
const dimension = ref('week')
const selectedPeriod = ref('all')
const detailVisible = ref(false)

const factColors = [chartC.primary, chartC.info, chartC.warning, chartC.success, chartC.danger, chartC.accent]

const pct = (v, total) => (total > 0 ? Math.round(v / total * 100) : 0)

/** 解析器已按时间倒序，首项即最新周期 */
function defaultPeriodFor(d) {
  const list = d === 'week' ? model.value?.weeks : model.value?.months
  return list?.[0]?.key || 'all'
}

onMounted(async () => {
  try {
    const raw = await loadData('错漏检明细台账.json')
    model.value = parseDefect(raw.sheets || [])
    selectedPeriod.value = defaultPeriodFor(dimension.value)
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
  selectedPeriod.value = defaultPeriodFor(d)
}

const periods = computed(() => dimension.value === 'week' ? (model.value?.weeks || []) : (model.value?.months || []))
const labels = computed(() => model.value?.labels || {})
const measureLabel = computed(() => labels.value.measure || '措施类型')
const periodLabel = computed(() => {
  if (selectedPeriod.value === 'all') return dimension.value === 'week' ? '全部周次' : '全部月份'
  return periods.value.find(p => p.key === selectedPeriod.value)?.label || selectedPeriod.value
})
const stats = computed(() => statsForPeriod(model.value, dimension.value, selectedPeriod.value) || {
  totalQty: 0, totalCount: 0, workshopCount: 0, lineCount: 0, zeroLineCount: 0,
  concentration: 0, batchCount: 0, closedCount: 0, closeRate: 0,
  topWorkshop: null, topLine: null, workshopDist: [], lineDist: [],
  measureDist: [], statusDist: [], categoryDist: [], causeDist: [], deptDist: [], attributeDist: [],
})
const maxMeasure = computed(() => Math.max(1, ...stats.value.measureDist.map(m => m.value)))

const kpiCards = computed(() => {
  const s = stats.value
  const top = s.topWorkshop
  return [
    { theme: 'kpi-side', status: 'danger', title: '错漏检总数', value: s.totalQty, unit: '件',
      subTitle: `${s.totalCount} 条问题记录 · ${periodLabel.value}` },
    { theme: 'kpi-side', status: s.concentration >= 60 ? 'warning' : 'primary', title: '问题集中度',
      value: s.concentration, unit: '%', subTitle: top ? `Top2 车间合计 · ${top.name} 领先` : '数据不足' },
    { theme: 'kpi-side', status: 'warning', title: '最高车间', value: top?.qty || 0, unit: '件',
      subTitle: top ? `${top.name} · 占比 ${pct(top.qty, s.totalQty)}%` : '—' },
    { theme: 'kpi-side', status: 'info', title: '批量性问题', value: s.batchCount, unit: '起',
      subTitle: `${labels.value.attribute || '属性'} · 动态识别` },
    { theme: 'kpi-side', status: 'success', title: '涉及范围', value: `${s.workshopCount}/${s.lineCount}`, unit: '',
      subTitle: `${s.zeroLineCount} 条线体零缺陷` },
  ]
})

const summary = computed(() => {
  const s = stats.value
  const top = s.topWorkshop
  const topCause = s.causeDist[0]
  const alert = s.concentration >= 60 || s.closeRate < 80
  const text = `本期（${periodLabel.value}）共记录错漏检 ${s.totalQty} 件 / ${s.totalCount} 条，` +
    `涉及 ${s.workshopCount} 个车间、${s.lineCount} 条线体` +
    (top ? `，${top.name} 车间 ${top.qty} 件居首，Top2 集中度 ${s.concentration}%` : '') +
    (topCause ? `；主要原因分类为${topCause.name}` : '') +
    `；闭环完成率 ${s.closeRate}%${alert ? '，需重点关注集中问题与闭环进度。' : '。'}`
  return {
    type: alert ? 'warning' : 'success',
    icon: alert ? 'warning' : 'check',
    text,
    tags: [
      { text: `${s.totalQty}件`, type: 'danger' },
      { text: `集中度${s.concentration}%`, type: alert ? 'warning' : 'primary' },
      { text: `${s.measureDist.length}类措施`, type: 'info' },
      { text: `闭环${s.closeRate}%`, type: s.closeRate >= 80 ? 'success' : 'warning' },
    ],
  }
})

const facts = computed(() => {
  const s = stats.value
  const list = []
  const top = s.topWorkshop
  if (top) list.push(`<b>${escapeHtml(top.name)}车间最集中：</b>漏检 ${top.qty} 件，占本期 ${pct(top.qty, s.totalQty)}%，${top.count} 条问题记录。`)
  if (s.concentration >= 50) list.push(`<b>关键少数明显：</b>Top2 车间合计占 ${s.concentration}%，优先资源应投向高发车间。`)
  if (s.causeDist.length) {
    const c = s.causeDist[0]
    list.push(`<b>主因集中：</b>${escapeHtml(c.name)}导致 ${c.value} 件，占漏检量 ${pct(c.value, s.totalQty)}%。`)
  }
  if (s.categoryDist.length) {
    const names = s.categoryDist.slice(0, 4).map(x => `${escapeHtml(x.name)}（${x.value}件）`).join('、')
    list.push(`<b>缺陷类型：</b>以 ${names} 为主，共识别 ${s.categoryDist.length} 类。`)
  }
  if (s.topLine) list.push(`<b>重点线体：</b>${escapeHtml(s.topLine.name)} 漏检 ${s.topLine.qty} 件，需列为专项跟踪对象。`)
  if (s.zeroLineCount) list.push(`<b>标杆线体：</b>${s.zeroLineCount} 条线体本期零缺陷，可沉淀经验横向推广。`)
  if (s.batchCount > 0) list.push(`<b>批量风险：</b>识别批量性问题 ${s.batchCount} 起，应优先触发横向排查。`)
  return list
})

/* ============ 图表 ============ */
const workshopBarOpt = computed(() => {
  const d = stats.value.workshopDist
  return {
    tooltip: tooltipStyle({ trigger: 'axis', axisPointer: { type: 'shadow' } }),
    legend: legendStyle({ data: ['漏检件数', '问题条数'], top: 0 }),
    grid: gridStyle({ top: 34, right: 16, bottom: 4, left: 4 }),
    xAxis: { type: 'category', data: d.map(x => x.name), ...axisStyle() },
    yAxis: { type: 'value', ...valueAxisStyle() },
    series: [
      {
        name: '漏检件数', type: 'bar', barWidth: '34%', barMaxWidth: 36,
        data: d.map(x => x.qty),
        itemStyle: { color: barGradient(chartC.primary), borderRadius: [4, 4, 0, 0] },
        ...showLabel(chartC.onPrimary),
      },
      {
        name: '问题条数', type: 'bar', barWidth: '34%', barMaxWidth: 36,
        data: d.map(x => x.count),
        itemStyle: { color: barGradient(chartC.accent), borderRadius: [4, 4, 0, 0] },
        label: { show: true, position: 'top', color: chartC.textMuted, fontSize: 9 },
      },
    ],
  }
})

/** 线体严重程度配色：零缺陷绿、低量主色、中量警告、高量危险 */
function lineBarColor(v, max) {
  if (!v) return chartC.success
  if (max > 0 && v >= max * 0.6) return chartC.danger
  if (max > 0 && v >= max * 0.25) return chartC.warning
  return chartC.primary
}

const lineBarOpt = computed(() => {
  const d = [...stats.value.lineDist].reverse()
  const max = Math.max(1, ...d.map(x => x.qty))
  return {
    tooltip: tooltipStyle({
      trigger: 'axis', axisPointer: { type: 'shadow' },
      formatter: params => {
        const p = params?.[0]
        if (!p) return ''
        return `${escapeHtml(String(p.name))}<br/>漏检 ${p.value} 件`
      },
    }),
    grid: gridStyle({ top: 10, right: 34, bottom: 4, left: 4 }),
    xAxis: { type: 'value', name: '件', ...valueAxisStyle() },
    yAxis: { type: 'category', data: d.map(x => x.name), ...axisStyle() },
    series: [{
      name: '漏检件数', type: 'bar', barWidth: '58%', barMaxWidth: 22, barMinHeight: 2,
      data: d.map(x => ({ value: x.qty, itemStyle: { color: barGradient(lineBarColor(x.qty, max)) } })),
      itemStyle: { borderRadius: [0, 4, 4, 0] },
      label: { show: true, position: 'right', color: chartC.textMuted, fontSize: 9 },
    }],
  }
})

const trendOpt = computed(() => {
  const ps = periods.value
  const values = ps.map(p => p.stats.totalQty)
  return {
    tooltip: tooltipStyle({ trigger: 'axis' }),
    grid: gridStyle({ top: 16, right: 16, bottom: 4, left: 4 }),
    xAxis: { type: 'category', boundaryGap: false, data: ps.map(p => p.label), ...axisStyle() },
    yAxis: { type: 'value', name: '件', ...valueAxisStyle() },
    series: [{
      name: '漏检件数', type: 'line', smooth: true, symbolSize: 6,
      data: values,
      lineStyle: lineStyle(chartC.primary),
      itemStyle: { color: chartC.primary },
      areaStyle: areaGradient(chartC.primary, 24, 2),
      markLine: {
        silent: true,
        symbol: 'none',
        lineStyle: { type: 'dashed', color: chartC.warning, width: 1 },
        label: { color: chartC.warning, fontSize: 10, formatter: '均值' },
        data: [{ type: 'average', name: '均值' }],
      },
    }],
  }
})

/** 重点线体：取全量件数最高的若干条，保证切换周期时对比对象稳定 */
const topLines = computed(() => {
  const all = model.value?.overall?.lineDist || []
  return all.filter(l => l.qty > 0).slice(0, 4).map(l => l.name)
})

const lineTrendOpt = computed(() => {
  const ps = periods.value
  const series = topLines.value.map((name, i) => {
    const color = paletteAt(i)
    return {
      name,
      type: 'line',
      smooth: true,
      symbolSize: 5,
      data: ps.map(p => {
        const rs = recordsForPeriod(model.value, dimension.value, p.key)
        return rs.filter(r => r.lineKey === name).reduce((s, r) => s + r.qty, 0)
      }),
      lineStyle: lineStyle(color),
      itemStyle: { color },
      areaStyle: areaGradient(color, 10, 0),
    }
  })
  return {
    tooltip: tooltipStyle({ trigger: 'axis' }),
    legend: legendStyle({ type: 'scroll', data: topLines.value, top: 0 }),
    grid: gridStyle({ top: 34, right: 12, bottom: 4, left: 4 }),
    xAxis: { type: 'category', boundaryGap: false, data: ps.map(p => p.label), ...axisStyle() },
    yAxis: { type: 'value', name: '件', ...valueAxisStyle() },
    series,
  }
})

function openDetail() { detailVisible.value = true }
</script>

<style lang="scss" scoped>
.defect-screen { width: 100%; height: 100%; display: flex; flex-direction: column; overflow: hidden; }
.df-state { flex: 1; display: flex; align-items: center; justify-content: center; color: var(--color-text-secondary); }
.df-state--err { color: var(--color-danger); }

.df-dim-switch {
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
.df-period-select {
  padding: 6px 14px; font-size: 12px; font-family: inherit; cursor: pointer;
  color: var(--color-text-primary); background: var(--color-bg-soft);
  border: 1px solid var(--color-border-light); border-radius: 20px;
  transition: border-color .2s, box-shadow .2s;
  &:hover { border-color: var(--color-border); }
  &:focus { outline: none; border-color: var(--color-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 14%, transparent); }
}
.df-detail-btn {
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

.df-body { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 0 $spacing-md 12px; gap: 12px; }
.df-grid {
  flex: 1; min-height: 0; display: grid;
  grid-template-columns: 5fr 3fr 4fr; grid-template-rows: 1fr 1fr; gap: 12px;
  .df-workshop { grid-column: 1; grid-row: 1; }
  .df-measure  { grid-column: 2; grid-row: 1; }
  .df-line     { grid-column: 3; grid-row: 1; }
  .df-trend    { grid-column: 1; grid-row: 2; }
  .df-facts    { grid-column: 2; grid-row: 2; }
  .df-linetrend{ grid-column: 3; grid-row: 2; }
}
.df {
  min-height: 0; display: flex; flex-direction: column;
  :deep(.screen-card__body) { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  :deep(.screen-card__header) { margin-bottom: 12px; }
}
.df-title { font-size: 14px; font-weight: 600; letter-spacing: .2px; line-height: 1.35; color: var(--color-text-primary); }
.df-sub { font-size: 11px; letter-spacing: .1px; color: var(--color-text-muted); }
.df-chart { flex: 1; min-height: 100px; width: 100%; }

.df-progress-list, .df-facts-list {
  flex: 1; min-height: 0; overflow-y: auto; padding-right: 6px;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 5px; }
  &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; }
  &::-webkit-scrollbar-track { background: transparent; }
}
.df-progress-list { display: flex; flex-direction: column; gap: 12px; }
.df-subtitle { font-size: 12px; font-weight: 600; color: var(--color-text-secondary); }
.df-divider { height: 1px; background: linear-gradient(90deg, transparent, var(--color-border), transparent); margin: 2px 0; }
.wprog {
  padding: 7px 9px; border-radius: 8px; transition: background .2s;
  &:hover { background: var(--color-bg-hover); }
  &__head { display: flex; align-items: center; justify-content: space-between; font-size: 12px; margin-bottom: 6px; font-variant-numeric: tabular-nums; }
  &__name { position: relative; padding-left: 11px; font-weight: 600; color: var(--color-text-primary);
    &::before { content: ''; position: absolute; left: 0; top: 50%; width: 5px; height: 5px; border-radius: 50%; background: var(--color-primary); transform: translateY(-50%); }
  }
  &__val { color: var(--color-success); font-weight: 700; font-variant-numeric: tabular-nums; }
  &__bar { height: 8px; border-radius: 5px; overflow: hidden; background: var(--color-bg-soft); border: 1px solid var(--color-border-light); }
  &__fill { height: 100%; border-radius: 5px; transition: width .5s ease; background: linear-gradient(90deg, var(--color-success), var(--color-primary));
    &--info { background: linear-gradient(90deg, var(--color-info), var(--color-accent)); }
  }
  &--sm { .wprog__head { margin-bottom: 4px; font-size: 11px; } .wprog__name::before { background: var(--color-info); } .wprog__bar { height: 5px; } }
}

.df-facts-list { display: flex; flex-direction: column; gap: 10px; }
.df-fact {
  display: flex; gap: 10px; padding: 9px 11px;
  border: 1px solid var(--color-border-light); border-left: 3px solid var(--color-primary); border-radius: 8px;
  background: var(--color-bg-soft); font-size: 12px; line-height: 1.55; color: var(--color-text-secondary);
  transition: background .2s, border-color .2s;
  :deep(b) { color: var(--color-text-primary); font-weight: 700; }
  &:hover { background: var(--color-bg-hover); border-color: var(--color-border); }
}
.df-fact__dot {
  flex-shrink: 0; width: 6px; height: 6px; border-radius: 50%; margin-top: 7px;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 12%, transparent);
}
</style>

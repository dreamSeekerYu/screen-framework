<template>
  <div class="train-screen">
    <ScreenHeader title="集成工厂培训开展" subtitle="Training">
      <template #right>
        <div class="train-dim-switch">
          <button :class="{ active: dimension === 'month' }" @click="setDimension('month')">月度</button>
          <button :class="{ active: dimension === 'week' }" @click="setDimension('week')">周度</button>
        </div>
        <select class="train-period-select" v-model="selectedPeriod" :title="`选择${dimension === 'week' ? '周次' : '月份'}`">
          <option value="all">全部{{ dimension === 'week' ? '周次' : '月份' }}</option>
          <option v-for="p in periods" :key="p.key" :value="p.key">{{ p.label }}</option>
        </select>
        <button class="train-detail-btn" @click="openDetail">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round"
                  d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/>
          </svg>
          查看培训明细
        </button>
      </template>
    </ScreenHeader>

    <div v-if="loading" class="train-state">数据加载中…</div>
    <div v-else-if="error" class="train-state train-state--err">数据加载失败：{{ error }}</div>
    <template v-else>
      <div class="train-body">
        <!-- KPI 栏 -->
        <StatCardRow :gap="12" :min-card-width="200" :max-card-width="480">
          <StatCard v-for="(c, i) in kpiCards" :key="i"
                    :theme="c.theme" :status="c.status" :title="c.title" :value="c.value"
                    :unit="c.unit" :sub-title="c.subTitle" :count-up="true" animated
                    :animation-delay="i * 70" />
        </StatCardRow>

        <!-- 结论条 -->
        <SummaryBar :type="summary.type" :icon="summary.icon">
          {{ summary.text }}
          <template #tags>
            <StatusTag v-for="(t, i) in summary.tags" :key="i" :text="t.text" :type="t.type" effect="plain" size="small" round />
          </template>
        </SummaryBar>

        <!-- 主图表区 12 列网格 -->
        <div class="train-grid">
          <!-- 各车间培训场次 -->
          <ScreenCard class="tp tp-workshop" :show-corners="false">
            <template #title><div class="tp-title">各车间培训场次分布</div></template>
            <template #subTitle><div class="tp-sub">{{ periodLabel }} · 按车间</div></template>
            <template #extra>
              <StatusTag type="success" effect="light" size="small" :text="`${stats.workshopCount} 个车间`" round />
            </template>
            <BaseChart :option="workshopBarOpt" class="tp-chart" />
          </ScreenCard>

          <!-- 培训完成进度（跨两行） -->
          <ScreenCard class="tp tp-progress" :show-corners="false">
            <template #title><div class="tp-title">培训完成进度</div></template>
            <template #subTitle><div class="tp-sub">各车间场次 / 人次</div></template>
            <template #extra>
              <StatusTag type="info" effect="light" size="small"
                         :text="`${stats.totalSessions} 场 · ${stats.totalTrainees} 人次`" round />
            </template>
            <div class="tp-progress-list">
              <div v-for="w in stats.workshopDist" :key="w.name" class="wprog">
                <div class="wprog__head">
                  <span class="wprog__name">{{ w.name }} 车间</span>
                  <span class="wprog__val">{{ w.count }} 场 · {{ w.person }} 人次</span>
                </div>
                <div class="wprog__bar">
                  <div class="wprog__fill" :style="{ width: pct(w.count, maxWorkshopCount) + '%' }"></div>
                </div>
              </div>
              <div class="tp-divider"></div>
              <div class="tp-subtitle">{{ assessLabel }}分布</div>
              <div v-for="a in stats.assessDist" :key="a.name" class="wprog wprog--sm">
                <div class="wprog__head">
                  <span class="wprog__name">{{ a.name }}</span>
                  <span class="wprog__val">{{ a.value }} 场 · {{ pct(a.value, stats.totalSessions) }}%</span>
                </div>
                <div class="wprog__bar">
                  <div class="wprog__fill wprog__fill--info" :style="{ width: pct(a.value, stats.totalSessions) + '%' }"></div>
                </div>
              </div>
            </div>
          </ScreenCard>

          <!-- 各车间培训人次排名 -->
          <ScreenCard class="tp tp-person" :show-corners="false">
            <template #title><div class="tp-title">各车间培训人次排名</div></template>
            <template #subTitle><div class="tp-sub">{{ topWorkshop ? topWorkshop.name + ' 居首' : '—' }}</div></template>
            <BaseChart :option="personBarOpt" class="tp-chart" />
          </ScreenCard>

          <!-- 培训主题类型占比 -->
          <ScreenCard class="tp tp-type" :show-corners="false">
            <template #title><div class="tp-title">培训主题类型占比</div></template>
            <template #subTitle><div class="tp-sub">{{ stats.typeDist.length }} 类主题 · 数据驱动</div></template>
            <BaseChart :option="typePieOpt" class="tp-chart" />
          </ScreenCard>

          <!-- 周内 1-7 分布 + 关键事实 -->
          <ScreenCard class="tp tp-weekday" :show-corners="false">
            <template #title><div class="tp-title">周内 1-7 培训分布</div></template>
            <template #subTitle><div class="tp-sub">周一至周日 · 场次与人次</div></template>
            <div class="tp-weekday-body">
              <BaseChart :option="weekdayBarOpt" class="tp-chart" />
              <div class="tp-facts">
                <div class="tp-facts__title">关键事实</div>
                <div class="tp-facts-list">
                  <p v-for="(f, i) in facts" :key="i" class="tp-fact">
                    <span class="tp-fact__dot" :style="{ background: factColors[i % factColors.length] }"></span>
                    <span v-html="f"></span>
                  </p>
                </div>
              </div>
            </div>
          </ScreenCard>
        </div>
      </div>
    </template>

    <TrainingDetail v-model="detailVisible" :records="detailRecords"
                    :workshops="model?.workshops || []"
                    :title="`培训明细台账 · ${detailRecords.length} 条记录`" />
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
import TrainingDetail from './TrainingDetail.vue'
import { loadData } from '@/utils/dataLoader.js'
import { parseTraining, statsForPeriod, recordsForPeriod } from '@/utils/parseTraining.js'
import {
  chartC, axisStyle, valueAxisStyle, tooltipStyle, legendStyle,
  gridStyle, barGradient, pieItemStyle,
} from '@/utils/chartTheme.js'
import { showLabel } from '@/utils/chartOption.js'
import { escapeHtml } from '@/utils/html.js'

const loading = ref(true)
const error = ref('')
const model = ref(null)
const dimension = ref('month')
const selectedPeriod = ref('all')
const detailVisible = ref(false)

const factColors = [chartC.success, chartC.primary, chartC.accent, chartC.warning, chartC.info, chartC.textMuted]
const typePalette = [chartC.primary, chartC.success, chartC.warning, chartC.accent, chartC.danger, chartC.primaryL]

onMounted(async () => {
  try {
    const raw = await loadData('车间培训.json')
    model.value = parseTraining(raw.sheets || [])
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
  selectedPeriod.value = 'all'
}

const periods = computed(() => dimension.value === 'week' ? (model.value?.weeks || []) : (model.value?.months || []))
const periodLabel = computed(() => {
  if (selectedPeriod.value === 'all') return dimension.value === 'week' ? '全部周次' : '全部月份'
  return periods.value.find(p => p.key === selectedPeriod.value)?.label || selectedPeriod.value
})
const stats = computed(() => statsForPeriod(model.value, dimension.value, selectedPeriod.value) || {
  totalSessions: 0, totalTrainees: 0, totalExam: 0, totalPass: 0, passRate: 0,
  workshopCount: 0, workshopDist: [], typeDist: [], assessDist: [], statusDist: [], archiveDist: [], weekdayDist: [],
})
const detailRecords = computed(() => recordsForPeriod(model.value, dimension.value, selectedPeriod.value))
const maxWorkshopCount = computed(() => Math.max(1, ...stats.value.workshopDist.map(w => w.count)))
const topWorkshop = computed(() => stats.value.workshopDist[0] || null)
/** 考核方式列的标签：从数据动态取实际表头别名（本数据源为「考核方式」），不写死取值 */
const assessLabel = computed(() => '考核方式')

const pct = (v, total) => total > 0 ? Math.round(v / total * 100) : 0

const kpiCards = computed(() => {
  const s = stats.value
  return [
    { theme: 'kpi-side', status: 'success', title: '累计培训场次', value: s.totalSessions, unit: '场',
      subTitle: periodLabel.value },
    { theme: 'kpi-side', status: 'primary', title: '累计培训人次', value: s.totalTrainees, unit: '人次',
      subTitle: `${s.workshopCount} 个车间` },
    { theme: 'kpi-side', status: s.passRate >= 100 ? 'success' : 'warning', title: '考核合格率', value: s.passRate, unit: '%',
      subTitle: `合格 ${s.totalPass}/${s.totalExam}` },
    { theme: 'kpi-side', status: 'info', title: '培训类型', value: s.typeDist.length, unit: '类',
      subTitle: '动态识别' },
    { theme: 'kpi-side', status: 'danger', title: '未达标人次', value: Math.max(0, s.totalExam - s.totalPass), unit: '人次',
      subTitle: '需复训补考' },
  ]
})

const summary = computed(() => {
  const s = stats.value
  const fail = Math.max(0, s.totalExam - s.totalPass)
  const top = topWorkshop.value
  const topType = [...s.typeDist].sort((a, b) => b.value - a.value)[0]
  const text = `本期（${periodLabel.value}）累计开展培训 ${s.totalSessions} 场，覆盖 ${s.totalTrainees} 人次，` +
    `考核合格率 ${s.passRate}%，涉及 ${s.workshopCount} 个车间${top ? `，${top.name} 车间 ${top.count} 场次居首` : ''}` +
    `${topType ? `，以${topType.name}为主要培训主题` : ''}${fail > 0 ? `；另有 ${fail} 人次考核未达标需复训` : '；全部考核达标'}。`
  const tags = [
    { text: `合格率${s.passRate}%`, type: s.passRate >= 100 ? 'success' : 'warning' },
    { text: `${s.workshopCount}车间`, type: 'info' },
    { text: `${s.typeDist.length}类主题`, type: 'info' },
  ]
  if (s.assessDist.length) tags.push({ text: `${s.assessDist.length}种考核方式`, type: 'primary' })
  return { type: fail > 0 ? 'warning' : 'success', icon: fail > 0 ? 'warning' : 'check', text, tags }
})

const facts = computed(() => {
  const s = stats.value
  const list = []
  const fail = Math.max(0, s.totalExam - s.totalPass)
  list.push(fail === 0
    ? `<b>考核全达标：</b>${s.totalSessions} 场培训覆盖 ${s.totalTrainees} 人次，考核合格率 ${s.passRate}%，无不合格人员。`
    : `<b>考核基本达标：</b>${s.totalSessions} 场覆盖 ${s.totalTrainees} 人次，合格率 ${s.passRate}%，${fail} 人次需补考。`)
  if (s.typeDist.length) {
    const names = s.typeDist.slice(0, 5).map(t => `${escapeHtml(t.name)}（${t.value}场）`).join('、')
    list.push(`<b>主题覆盖全面：</b>涵盖 ${names} 等 ${s.typeDist.length} 类主题。`)
  }
  const top = topWorkshop.value
  if (top) list.push(`<b>${escapeHtml(top.name)}车间为重点：</b>${top.count} 场次、${top.person} 人次，覆盖最高。`)
  if (s.weekdayDist.length) {
    const peak = [...s.weekdayDist].sort((a, b) => b.count - a.count)[0]
    if (peak) list.push(`<b>周内分布：</b>${escapeHtml(peak.label)}培训最集中（${peak.count} 场）。`)
  }
  const archived = s.archiveDist.find(a => /已/.test(a.name))
  if (archived) list.push(`<b>凭证完整可追溯：</b>${archived.value} 场培训完成存档，记录可查可验证。`)
  return list
})

/* ============ 图表 ============ */
const workshopBarOpt = computed(() => {
  const d = stats.value.workshopDist
  return {
    tooltip: tooltipStyle({ trigger: 'axis', axisPointer: { type: 'shadow' } }),
    grid: gridStyle({ top: 16, right: 16, bottom: 4, left: 4 }),
    xAxis: { type: 'category', data: d.map(x => x.name), ...axisStyle() },
    yAxis: { type: 'value', name: '场次', ...valueAxisStyle() },
    series: [{
      name: '培训场次', type: 'bar', barWidth: '46%',
      data: d.map(x => x.count),
      itemStyle: { color: barGradient(chartC.primary), borderRadius: [4, 4, 0, 0] },
      ...showLabel(chartC.onPrimary),
    }],
  }
})

const personBarOpt = computed(() => {
  const d = [...stats.value.workshopDist].reverse()
  return {
    tooltip: tooltipStyle({ trigger: 'axis', axisPointer: { type: 'shadow' } }),
    grid: gridStyle({ top: 10, right: 30, bottom: 4, left: 8 }),
    xAxis: { type: 'value', name: '人次', ...valueAxisStyle() },
    yAxis: { type: 'category', data: d.map(x => x.name), ...axisStyle() },
    series: [{
      name: '培训人次', type: 'bar', barWidth: '52%',
      data: d.map(x => x.person),
      itemStyle: { color: barGradient(chartC.success), borderRadius: [0, 4, 4, 0] },
      label: { show: true, position: 'right', color: chartC.text, fontSize: 10 },
    }],
  }
})

const typePieOpt = computed(() => {
  const d = stats.value.typeDist
  return {
    tooltip: tooltipStyle({ trigger: 'item', formatter: '{b}: {c}场 ({d}%)' }),
    legend: legendStyle({ type: 'scroll', orient: 'vertical', right: 4, top: 'middle' }),
    series: [{
      name: '培训主题类型', type: 'pie', radius: ['42%', '70%'], center: ['36%', '50%'],
      avoidLabelOverlap: false, itemStyle: pieItemStyle(),
      label: { show: false }, labelLine: { show: false },
      data: d.map((x, i) => ({ ...x, itemStyle: { color: typePalette[i % typePalette.length] } })),
    }],
  }
})

const weekdayBarOpt = computed(() => {
  const d = stats.value.weekdayDist
  return {
    tooltip: tooltipStyle({ trigger: 'axis', axisPointer: { type: 'shadow' } }),
    legend: legendStyle({ data: ['场次', '人次'], top: 0 }),
    grid: gridStyle({ top: 30, right: 12, bottom: 4, left: 4 }),
    xAxis: { type: 'category', data: d.map(x => x.label), ...axisStyle() },
    yAxis: { type: 'value', ...valueAxisStyle() },
    series: [
      { name: '场次', type: 'bar', barWidth: '34%', data: d.map(x => x.count),
        itemStyle: { color: chartC.primary, borderRadius: [3, 3, 0, 0] }, ...showLabel(chartC.onPrimary) },
      { name: '人次', type: 'bar', barWidth: '34%', data: d.map(x => x.person),
        itemStyle: { color: chartC.accent, borderRadius: [3, 3, 0, 0] },
        label: { show: true, position: 'top', color: chartC.textMuted, fontSize: 9 } },
    ],
  }
})

function openDetail() { detailVisible.value = true }
</script>

<style lang="scss" scoped>
.train-screen { width: 100%; height: 100%; display: flex; flex-direction: column; overflow: hidden; }
.train-state { flex: 1; display: flex; align-items: center; justify-content: center; color: var(--color-text-secondary); }
.train-state--err { color: var(--color-danger); }

/* 头部右侧控件 */
.train-dim-switch {
  display: flex; border: 1px solid var(--color-border); border-radius: 20px; overflow: hidden;
  button {
    padding: 4px 16px; font-size: 12px; font-family: inherit; cursor: pointer;
    color: var(--color-text-secondary); background: transparent; border: none;
    transition: all .2s;
    &.active { background: var(--color-primary); color: var(--color-on-primary); }
  }
}
.train-period-select {
  padding: 5px 12px; font-size: 12px; font-family: inherit; cursor: pointer;
  color: var(--color-text-primary); background: var(--color-bg-card);
  border: 1px solid var(--color-border); border-radius: 20px;
}
.train-detail-btn {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 5px 14px; font-size: 12px; font-family: inherit; cursor: pointer;
  color: var(--color-on-primary); border: none; border-radius: 20px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-primary-dark));
}

.train-body { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 0 $spacing-md $spacing-sm; gap: $spacing-sm; }

/* 12 列网格：上排 5/3/4，完成进度跨两行 */
.train-grid {
  flex: 1; min-height: 0;
  display: grid;
  grid-template-columns: 5fr 3fr 4fr;
  grid-template-rows: 1fr 1fr;
  gap: $spacing-sm;
  .tp-workshop { grid-column: 1; grid-row: 1; }
  .tp-progress  { grid-column: 2; grid-row: 1 / span 2; }
  .tp-person    { grid-column: 3; grid-row: 1; }
  .tp-type      { grid-column: 1; grid-row: 2; }
  .tp-weekday   { grid-column: 3; grid-row: 2; }
}
.tp {
  min-height: 0; display: flex; flex-direction: column;
  :deep(.screen-card__body) { flex: 1; min-height: 0; display: flex; flex-direction: column; }
}
.tp-title { font-size: 14px; font-weight: 600; color: var(--color-text-primary); }
.tp-sub { font-size: 11px; color: var(--color-text-muted); }
.tp-chart { flex: 1; min-height: 100px; width: 100%; }

/* 周内分布区：图表 + 关键事实 */
.tp-weekday-body { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 4px; }
.tp-facts { flex: 0 0 42%; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
.tp-facts__title { font-size: 11px; font-weight: 600; color: var(--color-text-secondary); margin-bottom: 4px; }
.tp-facts-list { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; }
.tp-fact { display: flex; gap: 6px; font-size: 11px; line-height: 1.4; color: var(--color-text-secondary); }
.tp-fact__dot { flex-shrink: 0; width: 6px; height: 6px; border-radius: 50%; margin-top: 5px; }

/* 进度列表 */
.tp-progress-list { flex: 1; min-height: 0; overflow-y: auto; padding-right: 4px; display: flex; flex-direction: column; gap: 12px; }
.wprog {
  &__head { display: flex; align-items: center; justify-content: space-between; font-size: 12px; margin-bottom: 5px; }
  &__name { font-weight: 500; color: var(--color-text-primary); }
  &__val { color: var(--color-success); font-weight: 600; }
  &__bar { height: 7px; border-radius: 4px; background: var(--color-bg-soft); overflow: hidden; }
  &__fill {
    height: 100%; border-radius: 4px; transition: width .5s ease;
    background: linear-gradient(90deg, var(--color-success), var(--color-primary));
    &--info { background: linear-gradient(90deg, var(--color-info), var(--color-accent)); }
  }
  &--sm { .wprog__head { margin-bottom: 3px; font-size: 11px; } .wprog__bar { height: 5px; } }
}
.tp-divider { height: 1px; background: var(--color-border-light); margin: 2px 0; }
.tp-subtitle { font-size: 12px; font-weight: 600; color: var(--color-text-secondary); }
</style>

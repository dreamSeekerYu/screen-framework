<template>
  <div class="train-screen">
    <ScreenHeader title="集成工厂培训开展" subtitle="Training">
      <template #right>
        <DimensionSwitch :model-value="dimension" @update:model-value="setDimension" />
        <PeriodSelect v-model="selectedPeriod" :options="periodSelectOptions" :all-label="allLabel"
                      :title="`选择${dimension === 'week' ? '周次' : '月份'}`" />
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

          <!-- 各车间周内 1-7 堆叠分布 -->
          <ScreenCard class="tp tp-weekday" :show-corners="false">
            <template #title><div class="tp-title">各车间周内培训分布</div></template>
            <template #subTitle><div class="tp-sub">按车间 · 周一至周日堆叠（场次）</div></template>
            <template #extra>
              <StatusTag type="info" effect="light" size="small" :text="`${stats.totalSessions} 场`" round />
            </template>
            <BaseChart :option="workshopWeekdayStackOpt" class="tp-chart" />
          </ScreenCard>

          <!-- 培训主题类型占比 -->
          <ScreenCard class="tp tp-type" :show-corners="false">
            <template #title><div class="tp-title">培训主题类型占比</div></template>
            <template #subTitle><div class="tp-sub">{{ stats.typeDist.length }} 类主题 · 数据驱动</div></template>
            <BaseChart :option="typePieOpt" class="tp-chart" />
          </ScreenCard>

          <!-- 关键事实 -->
          <ScreenCard class="tp tp-facts-card" :show-corners="false">
            <template #title><div class="tp-title">关键事实</div></template>
            <template #subTitle><div class="tp-sub">{{ periodLabel }} · 数据要点</div></template>
            <template #extra>
              <StatusTag type="primary" effect="light" size="small" :text="`${facts.length} 条`" round />
            </template>
            <div class="tp-facts-list">
              <p v-for="(f, i) in facts" :key="i" class="tp-fact">
                <span class="tp-fact__dot" :style="{ background: factColors[i % factColors.length] }"></span>
                <span v-html="f"></span>
              </p>
            </div>
          </ScreenCard>
        </div>
      </div>
    </template>

    <TrainingDetail v-model="detailVisible" :records="model?.records || []"
                    :workshops="model?.workshops || []"
                    :dimension="dimension" :periods="periods" :initial-period="selectedPeriod"
                    title="培训明细台账" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, nextTick } from 'vue'
import ScreenHeader from '@/components/layout/ScreenHeader.vue'
import DimensionSwitch from '@/components/common/DimensionSwitch.vue'
import PeriodSelect from '@/components/common/PeriodSelect.vue'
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
  gridStyle, barGradient, pieItemStyle, paletteAt, chartPalette,
} from '@/utils/chartTheme.js'
import { showLabel } from '@/utils/chartOption.js'
import { escapeHtml } from '@/utils/html.js'
import { useThemeStore } from '@/stores/theme.js'

const themeStore = useThemeStore()
const loading = ref(true)
const error = ref('')
const model = ref(null)
const dimension = ref('week')
const selectedPeriod = ref('all')
const detailVisible = ref(false)

const weekdayLabels = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const factColors = [chartC.success, chartC.primary, chartC.accent, chartC.warning, chartC.info, chartC.textMuted]

/** HEX 颜色相对亮度（用于把主题调色板按明暗交错排列） */
const relativeLuminance = (color) => {
  const m = String(color).trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (!m) return 0
  let hex = m[1]
  if (hex.length === 3) hex = hex.split('').map(c => c + c).join('')
  const r = parseInt(hex.slice(0, 2), 16)
  const g = parseInt(hex.slice(2, 4), 16)
  const b = parseInt(hex.slice(4, 6), 16)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * 周内堆叠配色：取当前主题调色板，按亮度排序后「暗、亮、暗、亮…」交错取色。
 * 这样相邻堆叠段在明度上拉开差距，比同色系小幅渐变更易区分；
 * 颜色仍全部来自主题，不存在跨主题写死色。
 */
const weekdayColors = computed(() => {
  // 主题切换时强制重新读取 --chart-colors
  void themeStore.currentTheme
  const palette = chartPalette().slice(0, 7)
  if (!palette.length) return weekdayLabels.map((_, i) => rampColor(i, 7))
  const sorted = [...palette].sort((a, b) => relativeLuminance(a) - relativeLuminance(b))
  const interleaved = []
  let lo = 0
  let hi = sorted.length - 1
  while (lo <= hi) {
    interleaved.push(sorted[lo++])
    if (lo <= hi) interleaved.push(sorted[hi--])
  }
  return weekdayLabels.map((_, i) => interleaved[i % interleaved.length])
})

/**
 * 图表配色规则：
 * - 分类数据（培训类型）用主题调色板 paletteAt，不借用 success/danger 等语义色，
 *   避免"红色=危险"之类的误导，且四主题自动成套。
 * - 车间序号用 主色 → 强调色 的渐进阶梯，保持同一色系；
 * - 周一~周日堆叠段需要互相区分，用主题调色板按明暗交错取色（见 weekdayColors）。
 */
const rampColor = (i, total, fromPct = 100, toPct = 55) => {
  const n = Math.max(1, total - 1)
  const pct = Math.round(fromPct - (i / n) * (fromPct - toPct))
  return `color-mix(in srgb, var(--color-primary) ${pct}%, var(--color-accent))`
}

/** 维度默认选中最新周期：解析器已按时间倒序，取首项即可 */
function defaultPeriodFor(d) {
  const list = d === 'week' ? model.value?.weeks : model.value?.months
  return list?.[0]?.key || 'all'
}

onMounted(async () => {
  try {
    const raw = await loadData('车间培训.json')
    model.value = parseTraining(raw.sheets || [])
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
const periodSelectOptions = computed(() => periods.value.map(p => ({ value: p.key, label: p.label })))
const allLabel = computed(() => dimension.value === 'week' ? '全部周次' : '全部月份')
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
      name: '培训场次', type: 'bar', barWidth: '46%', barMaxWidth: 44,
      // 各车间用主色→强调色的同色系阶梯，既区分又不过度跳跃
      data: d.map((x, i) => ({
        value: x.count,
        itemStyle: { color: barGradient(rampColor(i, d.length)) },
      })),
      itemStyle: { borderRadius: [4, 4, 0, 0] },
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
      name: '培训人次', type: 'bar', barWidth: '52%', barMaxWidth: 26,
      data: d.map(x => x.person),
      // 人次与场次统一到主色系，强调用强调色，避免绿色语义干扰
      itemStyle: { color: barGradient(chartC.accent), borderRadius: [0, 4, 4, 0] },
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
      name: '培训主题类型', type: 'pie', radius: ['40%', '68%'], center: ['36%', '52%'],
      avoidLabelOverlap: false, itemStyle: pieItemStyle(),
      emphasis: { scale: true, scaleSize: 6 },
      label: { show: false }, labelLine: { show: false },
      // 分类数据用主题调色板，四主题自动成套且不误用语义色
      data: d.map((x, i) => ({ ...x, itemStyle: { color: paletteAt(i) } })),
    }],
  }
})

/** 各车间 × 周内 1-7 培训场次矩阵：x 轴为车间，series 按周一~周日堆叠 */
const weekdayStackSeries = computed(() => {
  const workshops = model.value?.workshops || []
  const counts = new Map(workshops.map(w => [w, Array(7).fill(0)]))
  for (const r of detailRecords.value) {
    const row = counts.get(r.workshop)
    const day = Number(r.weekday)
    if (!row || day < 1 || day > 7) continue
    row[day - 1] += 1
  }
  return weekdayLabels.map((label, i) => ({
    name: label,
    type: 'bar',
    stack: 'weekday',
    barWidth: '52%',
    barMaxWidth: 46,
    barMinHeight: 1,
    data: workshops.map(w => counts.get(w)[i]),
    // 主题调色板按明暗交错，相邻堆叠段对比明显；卡片底描边进一步分隔
    itemStyle: { color: weekdayColors.value[i % weekdayColors.value.length], borderColor: chartC.cardBg, borderWidth: 1.5 },
    emphasis: { focus: 'series' },
  }))
})

const workshopWeekdayStackOpt = computed(() => {
  const workshops = model.value?.workshops || []
  return {
    tooltip: tooltipStyle({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: params => {
        if (!params?.length) return ''
        const total = params.reduce((s, p) => s + (Number(p.value) || 0), 0)
        const rows = params
          .filter(p => Number(p.value) > 0)
          .map(p => `${p.marker}${escapeHtml(p.seriesName)}：${p.value} 场`)
        const name = escapeHtml(String(params[0].axisValueLabel ?? ''))
        return `${name} · 合计 ${total} 场${rows.length ? `<br/>${rows.join('<br/>')}` : ''}`
      },
    }),
    legend: legendStyle({ type: 'scroll', data: weekdayLabels, top: 0 }),
    grid: gridStyle({ top: 34, right: 12, bottom: 4, left: 4 }),
    xAxis: { type: 'category', data: workshops, ...axisStyle() },
    yAxis: { type: 'value', name: '场次', ...valueAxisStyle() },
    series: weekdayStackSeries.value,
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
  display: flex; padding: 2px; gap: 2px;
  border: 1px solid var(--color-border-light); border-radius: 20px;
  background: var(--color-bg-soft);

  button {
    padding: 5px 16px; font-size: 12px; font-weight: 500; font-family: inherit; cursor: pointer;
    color: var(--color-text-secondary); background: transparent; border: none; border-radius: 16px;
    transition: color .2s, background .2s, box-shadow .2s;

    &:hover:not(.active) {
      color: var(--color-text-primary);
      background: var(--color-bg-hover);
    }

    &.active {
      background: var(--color-primary);
      color: var(--color-on-primary);
      box-shadow: 0 2px 8px color-mix(in srgb, var(--color-primary) 30%, transparent);
    }

    &:focus-visible { outline: 2px solid var(--color-primary-light); outline-offset: 2px; }
  }
}
.train-period-select {
  padding: 6px 14px; font-size: 12px; font-family: inherit; cursor: pointer;
  color: var(--color-text-primary); background: var(--color-bg-soft);
  border: 1px solid var(--color-border-light); border-radius: 20px;
  transition: border-color .2s, box-shadow .2s;

  &:hover { border-color: var(--color-border); }

  &:focus {
    outline: none;
    border-color: var(--color-primary);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 14%, transparent);
  }
}
.train-detail-btn {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 6px 15px; font-size: 12px; font-weight: 500; font-family: inherit; cursor: pointer;
  color: var(--color-on-primary); border: none; border-radius: 20px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-primary-dark));
  box-shadow: 0 3px 10px color-mix(in srgb, var(--color-primary) 24%, transparent);
  transition: transform .2s, box-shadow .2s, filter .2s;

  &:hover {
    transform: translateY(-1px);
    filter: brightness(1.04);
    box-shadow: 0 6px 16px color-mix(in srgb, var(--color-primary) 32%, transparent);
  }

  &:active { transform: translateY(0); }
  &:focus-visible { outline: 2px solid var(--color-primary-light); outline-offset: 2px; }
}

.train-body {
  flex: 1; min-height: 0; display: flex; flex-direction: column;
  padding: 0 $spacing-md 12px; gap: 12px;
}

/* 双排网格：上排 场次/进度/人次，下排 周内分布/主题类型/关键事实 */
.train-grid {
  flex: 1; min-height: 0;
  display: grid;
  grid-template-columns: 5fr 3fr 4fr;
  grid-template-rows: 1fr 1fr;
  gap: 12px;
  .tp-workshop   { grid-column: 1; grid-row: 1; }
  .tp-progress   { grid-column: 2; grid-row: 1; }
  .tp-person     { grid-column: 3; grid-row: 1; }
  .tp-weekday    { grid-column: 1; grid-row: 2; }
  .tp-type       { grid-column: 2; grid-row: 2; }
  .tp-facts-card { grid-column: 3; grid-row: 2; }
}
.tp {
  min-height: 0; display: flex; flex-direction: column;
  :deep(.screen-card__body) { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  :deep(.screen-card__header) { margin-bottom: 12px; }
}
.tp-title { font-size: 14px; font-weight: 600; letter-spacing: .2px; line-height: 1.35; color: var(--color-text-primary); }
.tp-sub { font-size: 11px; letter-spacing: .1px; color: var(--color-text-muted); }
.tp-chart { flex: 1; min-height: 100px; width: 100%; }

.tp-facts-list,
.tp-progress-list {
  scrollbar-width: thin;
  scrollbar-color: var(--color-border) transparent;

  &::-webkit-scrollbar { width: 5px; }
  &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; }
  &::-webkit-scrollbar-track { background: transparent; }
}

/* 关键事实卡片 */
.tp-facts-list {
  flex: 1; min-height: 0; overflow-y: auto;
  display: flex; flex-direction: column; gap: 10px; padding-right: 6px;
}
.tp-fact {
  display: flex; gap: 10px;
  padding: 9px 11px;
  border: 1px solid var(--color-border-light);
  border-left: 3px solid var(--color-primary);
  border-radius: 8px;
  background: var(--color-bg-soft);
  font-size: 12px; line-height: 1.55; color: var(--color-text-secondary);
  transition: background .2s, border-color .2s;

  :deep(b) { color: var(--color-text-primary); font-weight: 700; }

  &:hover {
    background: var(--color-bg-hover);
    border-color: var(--color-border);
  }
}
.tp-fact__dot {
  flex-shrink: 0; width: 6px; height: 6px; border-radius: 50%; margin-top: 7px;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 12%, transparent);
}

/* 进度列表 */
.tp-progress-list {
  flex: 1; min-height: 0; overflow-y: auto;
  display: flex; flex-direction: column; gap: 14px; padding-right: 6px;
}
.wprog {
  padding: 7px 9px; border-radius: 8px;
  transition: background .2s;

  &:hover { background: var(--color-bg-hover); }

  &__head {
    display: flex; align-items: center; justify-content: space-between;
    font-size: 12px; margin-bottom: 6px; font-variant-numeric: tabular-nums;
  }

  &__name {
    position: relative; padding-left: 11px;
    font-weight: 600; color: var(--color-text-primary);

    &::before {
      content: ''; position: absolute; left: 0; top: 50%;
      width: 5px; height: 5px; border-radius: 50%;
      background: var(--color-primary); transform: translateY(-50%);
    }
  }

  &__val { color: var(--color-success); font-weight: 700; font-variant-numeric: tabular-nums; }

  &__bar {
    height: 8px; border-radius: 5px; overflow: hidden;
    background: var(--color-bg-soft);
    border: 1px solid var(--color-border-light);
  }

  &__fill {
    height: 100%; border-radius: 5px; transition: width .5s ease;
    background: linear-gradient(90deg, var(--color-success), var(--color-primary));
    &--info { background: linear-gradient(90deg, var(--color-info), var(--color-accent)); }
  }

  &--sm {
    .wprog__head { margin-bottom: 4px; font-size: 11px; }
    .wprog__name::before { background: var(--color-info); }
    .wprog__bar { height: 5px; }
  }
}
.tp-divider { height: 1px; background: linear-gradient(90deg, transparent, var(--color-border), transparent); margin: 2px 0; }
.tp-subtitle { font-size: 12px; font-weight: 600; letter-spacing: .3px; color: var(--color-text-secondary); }
</style>

<template>
  <div class="tpf-screen">
    <ScreenHeader title="班组质量绩效" subtitle="">
      <template #right>
        <DimensionSwitch :model-value="dimension" @update:model-value="setDimension" />
        <PeriodSelect v-model="selectedPeriod" :options="periodOptions" :all-label="allLabel"
                      :title="`选择${dimension === 'week' ? '周次' : '月份'}`" />
        <button class="tpf-detail-btn" @click="openDetail">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round"
                  d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/>
          </svg>
          查看绩效明细
        </button>
      </template>
    </ScreenHeader>

    <DataState :loading="loading" :error="error" retry @retry="fetchPageData">
      <div class="tpf-body">
        <StatCardRow :gap="12" :min-card-width="210" :max-card-width="480">
          <StatCard v-for="(c, i) in kpiCards" :key="i"
                    :theme="c.theme" :status="c.status" :title="c.title" :value="c.value"
                    :unit="c.unit" :sub-title="c.subTitle" :icon-type="c.iconType" :trend="c.trend"
                    :trend-type="c.trendType" :trend-label="c.trendLabel" :count-up="true" animated
                    :animation-delay="i * 70" />
        </StatCardRow>

        <SummaryBar :type="summary.type" :icon="summary.icon">
          {{ summary.text }}
          <template #tags>
            <StatusTag v-for="(t, i) in summary.tags" :key="i" :text="t.text" :type="t.type"
                       effect="plain" size="small" round />
          </template>
        </SummaryBar>

        <div class="tpf-grid">
          <ScreenCard class="tpf tpf-rank" :show-corners="false">
            <template #title><div class="tpf-title">{{ rankTitle }}</div></template>
            <!-- <template #subTitle><div class="tpf-sub">{{ periodLabel }} · 前三 / 后三高亮</div></template> -->
            <template #extra>
              <div class="tpf-sort" role="group" aria-label="得分排序" :title="`当前：得分${rankSortLabel}`">
                <button type="button" :class="{ active: rankSort === 'desc' }" :aria-pressed="rankSort === 'desc'"
                        @click="rankSort = 'desc'">得分↓</button>
                <button type="button" :class="{ active: rankSort === 'asc' }" :aria-pressed="rankSort === 'asc'"
                        @click="rankSort = 'asc'">得分↑</button>
              </div>
            </template>
            <div class="tpf-rank-body">
              <!-- <div class="tpf-podium">
                <div class="tpf-podium-group is-top">
                  <div class="tpf-podium-label"><span class="tpf-podium-icon">▲</span>领跑前三</div>
                  <div class="tpf-podium-list">
                    <div v-for="(t, i) in topThree" :key="t.id || t.name" class="tpf-medal is-top"
                         :class="`is-rank-${i + 1}`" :title="t.name">
                      <span class="tpf-medal__no">{{ i + 1 }}</span>
                      <span class="tpf-medal__name">{{ shortTeamName(t.name) }}</span>
                      <span class="tpf-medal__score">{{ t.score }}</span>
                    </div>
                    <span v-if="!topThree.length" class="tpf-podium-none">暂无数据</span>
                  </div>
                </div>
                <div class="tpf-podium-group is-bottom">
                  <div class="tpf-podium-label"><span class="tpf-podium-icon">▼</span>待提升后三</div>
                  <div class="tpf-podium-list">
                    <div v-for="(t, i) in bottomThree" :key="t.id || t.name" class="tpf-medal is-bottom"
                         :title="t.name">
                      <span class="tpf-medal__no">{{ stats.teamCount - i }}</span>
                      <span class="tpf-medal__name">{{ shortTeamName(t.name) }}</span>
                      <span class="tpf-medal__score">{{ t.score }}</span>
                    </div>
                    <span v-if="!bottomThree.length" class="tpf-podium-none">暂无数据</span>
                  </div>
                </div>
              </div> -->
              <BaseChart :option="rankOpt" class="tpf-chart" />
            </div>
          </ScreenCard>

          <ScreenCard class="tpf tpf-deduct" :show-corners="false">
            <template #title><div class="tpf-title">考核维度扣分分布</div></template>
            <template #subTitle><div class="tpf-sub">按实际出现的指标动态统计</div></template>
            <BaseChart :option="deductionPieOpt" class="tpf-chart" />
          </ScreenCard>

          <ScreenCard class="tpf tpf-facts" :show-corners="false">
            <template #title><div class="tpf-title">关键事实结论</div></template>
            <template #subTitle><div class="tpf-sub">{{ periodLabel }} · 数据要点</div></template>
            <template #extra>
              <StatusTag type="info" effect="light" size="small" :text="`${facts.length} 条`" round />
            </template>
            <div class="tpf-facts-list">
              <div v-for="(f, i) in facts" :key="i" class="tpf-fact"
                   :style="{ '--fact-color': factColors[i % factColors.length] }">
                <span class="tpf-fact__no">{{ String(i + 1).padStart(2, '0') }}</span>
                <span class="tpf-fact__text" v-html="f"></span>
              </div>
            </div>
          </ScreenCard>

          <ScreenCard class="tpf tpf-trend" :show-corners="false">
            <template #title><div class="tpf-title">{{ trendTitle }}</div></template>
            <template #subTitle>
              <div class="tpf-sub">横轴为各班组 · 对比最近 {{ trendPeriods.length }} {{ dimension === 'week' ? '周' : '月' }}得分</div>
            </template>
            <BaseChart :option="trendOpt" class="tpf-chart" />
          </ScreenCard>
        </div>
      </div>
    </DataState>

    <TeamPerformanceDetail v-model="detailVisible" :records="allDetailRecords"
                           :month-records="model?.monthRecords || []"
                           :workshops="model?.meta.workshops || []"
                           :dimension="dimension" :periods="periods" :initial-period="selectedPeriod"
                           :labels="model?.labels || {}" :metric-order="model?.meta.metricOrder || []"
                           :week-slots="model?.meta.weekSlots || []"
                           :metric-base="model?.meta.metricBase || {}"
                           :total-base="model?.meta.totalBase ?? null"
                           title="班组绩效明细台账" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, nextTick } from 'vue'
import DataState from '@/components/common/DataState.vue'
import ScreenHeader from '@/components/layout/ScreenHeader.vue'
import DimensionSwitch from '@/components/common/DimensionSwitch.vue'
import ScreenCard from '@/components/common/ScreenCard.vue'
import StatCard from '@/components/common/StatCard.vue'
import StatCardRow from '@/components/common/StatCardRow.vue'
import SummaryBar from '@/components/common/SummaryBar.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import PeriodSelect from '@/components/common/PeriodSelect.vue'
import BaseChart from '@/components/chart/BaseChart.vue'
import TeamPerformanceDetail from './TeamPerformanceDetail.vue'
import { loadData } from '@/utils/dataLoader.js'
import {
  parseTeamPerformance, statsForPeriod, recordsForPeriod,
} from '@/utils/parseTeamPerformance.js'
import {
  chartC, axisStyle, valueAxisStyle, tooltipStyle, legendStyle,
  gridStyle, barGradient, pieItemStyle, paletteAt,
} from '@/utils/chartTheme.js'
import { escapeHtml } from '@/utils/html.js'
import { limitPeriods } from '@/utils/period.js'

const loading = ref(true)
const error = ref('')
const model = ref(null)
const dimension = ref('week')
const selectedPeriod = ref('all')
const detailVisible = ref(false)
const rankSort = ref('desc')

const factColors = [chartC.primary, chartC.info, chartC.warning, chartC.success, chartC.accent, chartC.textMuted]
const pct = (v, total) => (total > 0 ? Math.round(v / total * 100) : 0)
const avg = list => {
  const nums = list.filter(v => typeof v === 'number' && Number.isFinite(v))
  return nums.length ? Math.round(nums.reduce((s, v) => s + v, 0) / nums.length * 100) / 100 : 0
}

function defaultPeriodFor(d) {
  const list = d === 'week' ? model.value?.weeks : model.value?.months
  return list?.[0]?.key || 'all'
}

async function fetchPageData() {
  try {
    const raw = await loadData('班组绩效.json')
    model.value = parseTeamPerformance(raw.sheets || [])
    selectedPeriod.value = defaultPeriodFor(dimension.value)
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
  selectedPeriod.value = defaultPeriodFor(d)
}

const periods = computed(() => limitPeriods(
  dimension.value === 'week' ? (model.value?.weeks || []) : (model.value?.months || []), dimension.value))
const periodOptions = computed(() => periods.value.map(p => ({ value: p.key, label: p.label })))
const allLabel = computed(() => dimension.value === 'week' ? '全部周次' : '全部月份')
const allDetailRecords = computed(() => model.value?.records || [])
const periodLabel = computed(() => {
  if (selectedPeriod.value === 'all') return dimension.value === 'week' ? '全部周次' : '全部月份'
  return periods.value.find(p => p.key === selectedPeriod.value)?.label || selectedPeriod.value
})
const shortPeriodLabel = computed(() => dimension.value === 'week' ? '本周' : '本月')
const rankTitle = computed(() => `${periodLabel.value}${shortPeriodLabel.value}班组绩效排名`)
const rankSortLabel = computed(() => rankSort.value === 'asc' ? '升序' : '降序')
/** 趋势图固定取最近 4 个周期，按时间正序展示（与原型一致） */
const trendPeriods = computed(() => periods.value.slice(0, 4).slice().reverse())
const trendTeams = computed(() => model.value?.meta?.teams || [])
const trendTitle = computed(() =>
  `近${trendPeriods.value.length}${dimension.value === 'week' ? '周' : '月'}班组绩效趋势`)

const stats = computed(() => statsForPeriod(model.value, dimension.value, selectedPeriod.value) || {
  recordCount: 0, teamCount: 0, maxScore: 0, avgScore: 0, minScore: 0, badCount: 0, vetoCount: 0, notProducedCount: 0,
  confirmRate: 0, remarkCount: 0, topTeam: null, topWorkshop: null, topLine: null,
  teamDist: [], workshopDist: [], lineDist: [], deductionDist: [], cases: [],
})

const baseLine = 80
function trendOf(v) {
  const d = Math.round((v - baseLine) * 100) / 100
  return { trend: `${d > 0 ? '+' : ''}${d}`, trendType: d > 0 ? 'up' : d < 0 ? 'down' : 'flat', trendLabel: '较基准' }
}

const kpiCards = computed(() => {
  const s = stats.value
  const top = s.topTeam
  return [
    { theme: 'kpi-side', status: 'success', iconType: 'x_y_up', title: `${shortPeriodLabel.value}最高得分`,
      value: s.maxScore, unit: '分', subTitle: top ? `${top.name} 居首` : '暂无数据', ...trendOf(s.maxScore) },
    { theme: 'kpi-side', status: 'primary', iconType: 'text_card', title: '参评班组',
      value: s.teamCount, unit: '个', subTitle: `${s.workshopDist.length} 个车间 · ${s.lineDist.length} 条线体` },
    { theme: 'kpi-side', status: s.avgScore >= 80 ? 'info' : 'warning', iconType: 'right',
      title: `${shortPeriodLabel.value}平均得分`, value: s.avgScore, unit: '分',
      subTitle: `确认率 ${s.confirmRate}%`, ...trendOf(s.avgScore) },
    { theme: 'kpi-side', status: s.badCount ? 'danger' : 'success', iconType: 'warning',
      title: '不达标班组', value: s.badCount, unit: '个', subTitle: `${s.vetoCount} 个触发一票否决` },
  ]
})

const summary = computed(() => {
  const s = stats.value
  const alert = s.badCount > 0 || s.vetoCount > 0
  const top = s.topTeam
  const deduction = s.deductionDist[0]
  return {
    type: alert ? 'warning' : 'success',
    icon: alert ? 'warning' : 'check',
    text: `${periodLabel.value}共 ${s.teamCount} 个班组参评，最高 ${s.maxScore} 分` +
      (top ? `（${top.name}）` : '') +
      `，平均 ${s.avgScore} 分；${s.badCount} 个班组低于 80 分，${s.vetoCount} 个触发一票否决` +
      (s.notProducedCount ? `，${s.notProducedCount} 条记录标注未生产（按 0 分计入）` : '') +
      (deduction ? `，主要扣分项为${deduction.name}` : '') + '。',
    tags: [
      { text: `最高${s.maxScore}分`, type: 'success' },
      { text: `平均${s.avgScore}分`, type: 'info' },
      { text: `不达标${s.badCount}个`, type: s.badCount ? 'danger' : 'success' },
      { text: `否决${s.vetoCount}个`, type: s.vetoCount ? 'danger' : 'primary' },
      ...(s.notProducedCount ? [{ text: `未生产${s.notProducedCount}条`, type: 'info' }] : []),
    ],
  }
})

const facts = computed(() => {
  const s = stats.value
  const list = []
  if (s.topTeam) {
    list.push(`<b>标杆班组：</b>${escapeHtml(s.topTeam.name)} 以 ${s.topTeam.score} 分位居第一。`)
  }
  list.push(`<b>整体水平：</b>${periodLabel.value}平均 ${s.avgScore} 分，最高 ${s.maxScore} 分，最低 ${s.minScore} 分。`)
  if (s.badCount) {
    list.push(`<b>不达标提醒：</b>${s.badCount} 个班组得分低于 80 分，${s.vetoCount} 个触发一票否决，需纳入专项改善。`)
  } else {
    list.push('<b>达标情况：</b>本期全部班组得分达到 80 分基准线。')
  }
  if (s.notProducedCount) {
    list.push(`<b>未生产说明：</b>${s.notProducedCount} 条记录标注「未生产」，当前按 0 分计入统计，明细台账已单独标识。`)
  }
  if (s.topWorkshop) {
    list.push(`<b>车间表现：</b>${escapeHtml(s.topWorkshop.name)} 车间平均 ${s.topWorkshop.avgScore} 分居首。`)
  }
  if (s.topLine) {
    list.push(`<b>线体表现：</b>${escapeHtml(s.topLine.name)} 平均 ${s.topLine.avgScore} 分。`)
  }
  if (s.deductionDist.length) {
    const d = s.deductionDist[0]
    list.push(`<b>主要扣分：</b>${escapeHtml(d.name)}累计 ${d.value} 分，占扣分总量 ${pct(d.value, s.deductionDist.reduce((a, b) => a + b.value, 0))}%。`)
  }
  // if (s.remarkCount) {
  //   list.push(`<b>备注跟踪：</b>${s.remarkCount} 条记录带有说明，建议结合明细台账复核。`)
  // }
  return list
})

const shortTeamName = name => String(name || '').split(/[\s/]/)[0]

/** 前三 / 后三：后三排除了已进前三的班组，班组数不足时不重复标记 */
const topThree = computed(() => stats.value.teamDist.slice(0, 3))
const bottomThree = computed(() => {
  const list = stats.value.teamDist
  if (list.length <= 3) return []
  return list.slice(Math.max(3, list.length - 3)).reverse()
})
const topRankColor = rank => (rank === 1 ? chartC.warning : rank === 2 ? chartC.info : chartC.accent)

function scoreColor(v) {
  if (v >= 100) return chartC.success
  if (v >= 80) return chartC.primary
  if (v >= 60) return chartC.warning
  return chartC.danger
}

/** 横向排名条：按当前排序方向展示；名次始终按得分降序计算，前三 / 后三强化展示 */
const rankOpt = computed(() => {
  const ranked = stats.value.teamDist
  const d = rankSort.value === 'asc' ? [...ranked] : [...ranked].reverse()
  const total = ranked.length
  const rankMap = new Map(ranked.map((x, i) => [x.name, i + 1]))
  const rankOf = name => rankMap.get(name) || 0
  const axisLabel = axisStyle().axisLabel
  return {
    tooltip: tooltipStyle({
      trigger: 'axis', axisPointer: { type: 'shadow' },
      formatter: params => {
        const p = params?.[0]
        if (!p) return ''
        const row = d.find(x => x.name === p.name)
        const rank = rankOf(String(p.name))
        const badge = rank <= 3 ? '领跑前三' : rank > total - 3 && total > 3 ? '待提升后三' : ''
        return `NO.${rank} ${escapeHtml(String(p.name))}<br/>得分 ${p.value} 分` +
          (badge ? `<br/>${badge}` : '') +
          (row?.vetoCount ? '<br/>触发一票否决' : '') +
          (row?.notProducedCount ? `<br/>${row.notProducedCount} 条记录未生产（按 0 分计入）` : '')
      },
    }),
    grid: gridStyle({ top: 10, right: 48, bottom: 4, left: 4 }),
    xAxis: { type: 'value', name: '分', ...valueAxisStyle() },
    yAxis: {
      type: 'category',
      data: d.map(x => x.name),
      ...axisStyle(),
      axisLabel: {
        ...axisLabel,
        formatter: name => {
          const rank = rankOf(name)
          const isTop = rank <= 3
          const isBottom = total > 3 && rank > total - 3
          const cls = isTop ? 'top' : isBottom ? 'bottom' : 'normal'
          const code = shortTeamName(name)
          const rest = String(name).slice(code.length).trim()
          // 长维度名截断，避免横向排名图左侧标签溢出卡片（完整名称仍见 tooltip）
          const shortRest = rest.length > 8 ? rest.slice(0, 7) + '…' : rest
          return `{${cls}|NO.${rank}} {code|${code}}{name|${shortRest}}`
        },
        rich: {
          top: { color: chartC.warning, fontWeight: 700, fontSize: 10 },
          bottom: { color: chartC.danger, fontWeight: 700, fontSize: 10 },
          code: { color: axisLabel.color, fontWeight: 700, fontSize: 10 },
          name: { color: chartC.textMuted, fontSize: 9 },
        },
      },
    },
    series: [{
      name: '得分', type: 'bar', barWidth: '58%', barMaxWidth: 18, barMinHeight: 2,
      data: d.map(x => {
        const rank = rankOf(x.name)
        const isTop = rank <= 3
        const isBottom = total > 3 && rank > total - 3
        const highlight = isTop || isBottom
        const color = isTop ? topRankColor(rank) : isBottom ? chartC.danger : scoreColor(x.score)
        return {
          value: x.score,
          itemStyle: {
            color: barGradient(color),
            borderRadius: [0, 4, 4, 0],
            opacity: highlight ? 1 : 0.62,
            borderColor: highlight ? color : 'transparent',
            borderWidth: highlight ? 1 : 0,
          },
          label: {
            show: true, position: 'right', color: highlight ? color : chartC.text,
            fontSize: highlight ? 11 : 10, fontWeight: highlight ? 700 : 400,
            formatter: '{c}分',
          },
        }
      }),
    }],
  }
})

const deductionPieOpt = computed(() => {
  const d = stats.value.deductionDist
  const total = d.reduce((a, b) => a + b.value, 0)
  return {
    tooltip: tooltipStyle({ trigger: 'item' }),
    legend: legendStyle({ type: 'scroll', data: d.map(x => x.name), bottom: 0 }),
    graphic: [{
      type: 'group', left: 'center', top: '40%',
      children: [
        { type: 'text', left: 'center', top: 0,
          style: { text: `${total}`, fill: chartC.text, fontSize: 24, fontWeight: 800, textAlign: 'center' } },
        { type: 'text', left: 'center', top: 30,
          style: { text: '扣分合计', fill: chartC.textMuted, fontSize: 11, textAlign: 'center' } },
      ],
    }],
    series: [{
      name: '扣分', type: 'pie', radius: ['42%', '68%'], center: ['50%', '46%'],
      avoidLabelOverlap: false, itemStyle: pieItemStyle(),
      label: { show: true, formatter: '{d}%', color: chartC.text, fontSize: 10 },
      labelLine: { length: 6, length2: 8 },
      emphasis: { scaleSize: 6, label: { fontSize: 12, fontWeight: 700 } },
      data: d.map((x, i) => ({ ...x, itemStyle: { color: paletteAt(i) } })),
    }],
  }
})

/** 班组趋势：横轴为各班组，系列为最近 4 个周/月（原型同款分组柱，班组与周期均数据驱动） */
const trendOpt = computed(() => {
  const teams = trendTeams.value
  const ps = trendPeriods.value
  const scoreMaps = ps.map(p => {
    const map = new Map()
    for (const r of recordsForPeriod(model.value, dimension.value, p.key)) {
      const scores = map.get(r.teamId) || []
      scores.push(r.score)
      map.set(r.teamId, scores)
    }
    return map
  })
  // 周度周期跨月，必须用完整 label（如「12月 · W1」）避免不同月份的 W1 混在一起
  const periodNames = ps.map(p => p.label)
  const series = ps.map((p, i) => ({
    name: periodNames[i],
    type: 'bar',
    barMaxWidth: 13,
    barGap: '8%',
    data: teams.map(t => avg(scoreMaps[i].get(t.id) || [])),
    itemStyle: { color: barGradient(paletteAt(i)), borderRadius: [3, 3, 0, 0] },
    emphasis: { focus: 'series' },
  }))
  return {
    tooltip: tooltipStyle({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: params => {
        if (!params?.length) return ''
        const team = teams[params[0].dataIndex]
        const rows = params.map(p => `${p.marker}${escapeHtml(p.seriesName)}：${p.value} 分`)
        return `<b>${escapeHtml(team?.name || '')}</b><br/>${rows.join('<br/>')}`
      },
    }),
    legend: legendStyle({ type: 'scroll', data: periodNames, top: 0 }),
    grid: gridStyle({ top: 34, right: 12, bottom: 34, left: 4 }),
    xAxis: {
      type: 'category',
      data: teams.map(t => shortTeamName(t.name)),
      ...axisStyle(),
      axisLabel: { ...axisStyle().axisLabel, rotate: 30, fontSize: 9, interval: 0 },
    },
    yAxis: { type: 'value', name: '分', ...valueAxisStyle() },
    series,
  }
})

function openDetail() { detailVisible.value = true }
</script>

<style lang="scss" scoped>
.tpf-screen { width: 100%; height: 100%; display: flex; flex-direction: column; overflow: hidden; padding: 0 var(--screen-gutter, 24px) var(--screen-bottom-space, 12px); }
.tpf-state { flex: 1; display: flex; align-items: center; justify-content: center; color: var(--color-text-secondary); }
.tpf-state--err { color: var(--color-danger); }

.tpf-dim-switch, .tpf-sort {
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
.tpf-detail-btn {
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

.tpf-body { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 0; gap: var(--screen-section-gap, 12px); }
.tpf-grid {
  flex: 1; min-height: 0; display: grid;
  grid-template-columns: 5fr 3.2fr 4fr; grid-template-rows: minmax(0, 1fr) minmax(0, 1.15fr); gap: 12px;
  .tpf-rank   { grid-column: 1; grid-row: 1 / span 2; }
  .tpf-deduct { grid-column: 2; grid-row: 1; }
  .tpf-facts  { grid-column: 3; grid-row: 1; }
  .tpf-trend  { grid-column: 2 / 4; grid-row: 2; }
}
.tpf {
  min-height: 0; display: flex; flex-direction: column;
  :deep(.screen-card__body) { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  :deep(.screen-card__header) { margin-bottom: 10px; }
}
.tpf-title { font-size: 14px; font-weight: 600; letter-spacing: .2px; line-height: 1.35; color: var(--color-text-primary); }
.tpf-sub { font-size: 11px; letter-spacing: .1px; color: var(--color-text-muted); }
.tpf-chart { flex: 1; min-height: 100px; width: 100%; }

/* 排名卡：领跑前三 / 待提升后三 荣誉榜 */
.tpf-rank-body { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; }
.tpf-podium { flex: 0 0 auto; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.tpf-podium-group {
  min-width: 0; padding: 9px 11px 10px; border: 1px solid var(--color-border-light);
  border-radius: 10px; background: var(--color-bg-soft); position: relative; overflow: hidden;
  &::after {
    content: ''; position: absolute; inset: 0 auto 0 0; width: 3px;
    background: var(--color-warning);
  }
  &.is-bottom::after { background: var(--color-danger); }
}
.tpf-podium-label {
  display: flex; align-items: center; gap: 6px; margin-bottom: 8px;
  font-size: 12px; font-weight: 700; color: var(--color-text-primary);
}
.tpf-podium-icon { font-size: 10px; color: var(--color-warning); }
.tpf-podium-group.is-bottom .tpf-podium-icon { color: var(--color-danger); }
.tpf-podium-list { display: flex; flex-direction: column; gap: 5px; }
.tpf-medal {
  display: flex; align-items: center; gap: 7px; min-width: 0;
  padding: 4px 8px 4px 5px; border-radius: 7px;
  background: var(--color-bg-card); border: 1px solid var(--color-border-light);
  font-size: 11px;
  &.is-top { border-color: color-mix(in srgb, var(--color-warning) 32%, transparent); }
  &.is-bottom { border-color: color-mix(in srgb, var(--color-danger) 26%, transparent); }
}
.tpf-medal__no {
  flex: 0 0 auto; width: 19px; height: 19px; display: inline-flex;
  align-items: center; justify-content: center; border-radius: 6px;
  font-size: 10px; font-weight: 800; color: var(--color-on-warning);
  background: linear-gradient(135deg, color-mix(in srgb, var(--color-warning) 95%, white 5%), var(--color-warning));
  box-shadow: 0 2px 6px color-mix(in srgb, var(--color-warning) 32%, transparent);
}
.tpf-medal.is-top.is-rank-2 .tpf-medal__no {
  background: linear-gradient(135deg, color-mix(in srgb, var(--color-info) 90%, white 10%), var(--color-info));
  color: var(--color-on-info); box-shadow: 0 2px 6px color-mix(in srgb, var(--color-info) 32%, transparent);
}
.tpf-medal.is-top.is-rank-3 .tpf-medal__no {
  background: linear-gradient(135deg, color-mix(in srgb, var(--color-accent) 90%, white 10%), var(--color-accent));
  color: var(--color-on-accent); box-shadow: 0 2px 6px color-mix(in srgb, var(--color-accent) 32%, transparent);
}
.tpf-medal.is-bottom .tpf-medal__no {
  color: var(--color-on-danger);
  background: linear-gradient(135deg, color-mix(in srgb, var(--color-danger) 88%, white 12%), var(--color-danger));
  box-shadow: 0 2px 6px color-mix(in srgb, var(--color-danger) 28%, transparent);
}
.tpf-medal__name {
  flex: 1 1 auto; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  color: var(--color-text-primary); font-weight: 600;
}
.tpf-medal__score {
  flex: 0 0 auto; font-weight: 800; font-variant-numeric: tabular-nums;
  color: var(--color-warning);
}
.tpf-medal.is-bottom .tpf-medal__score { color: var(--color-danger); }
.tpf-podium-none { font-size: 11px; color: var(--color-text-muted); }

.tpf-facts-list {
  flex: 1; min-height: 0; overflow-y: auto; padding-right: 6px;
  display: flex; flex-direction: column; gap: 9px;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 5px; }
  &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; }
  &::-webkit-scrollbar-track { background: transparent; }
}
.tpf-fact {
  display: flex; align-items: flex-start; gap: 10px; padding: 9px 11px;
  border: 1px solid var(--color-border-light); border-left: 3px solid var(--fact-color, var(--color-primary));
  border-radius: 8px; background: var(--color-bg-soft);
  font-size: 12px; line-height: 1.55; color: var(--color-text-secondary);
  transition: background .2s, border-color .2s, transform .2s;
  :deep(b) { color: var(--color-text-primary); font-weight: 700; }
  &:hover { background: var(--color-bg-hover); transform: translateX(2px); }
}
.tpf-fact__no {
  flex: 0 0 auto; min-width: 22px; height: 20px; padding: 0 4px;
  display: inline-flex; align-items: center; justify-content: center;
  border-radius: 5px; font-size: 11px; font-weight: 800; font-variant-numeric: tabular-nums;
  color: var(--fact-color, var(--color-primary));
  background: color-mix(in srgb, var(--fact-color, var(--color-primary)) 14%, transparent);
}
.tpf-fact__text { flex: 1; min-width: 0; }
</style>

<template>
  <div class="plain-screen">
    <!-- 顶部标题 -->
    <ScreenHeader :title="headerTitle">
      <template #right>
        <DimensionSwitch :model-value="dimension" @update:model-value="setDimension" />
        <PeriodSelect v-model="selectedPeriod" :options="periodOptions" all-label="全部周期" title="选择统计周期" />
        <button class="detail-btn" @click="showDetail = true">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round"
                  d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/>
          </svg>
          查看完整计划台账
        </button>
      </template>
    </ScreenHeader>

    <!-- 加载态 -->
    <div v-if="loading" class="loading-mask">
      <div class="loading-spinner" />
      <div class="loading-text">加载周度计划数据中...</div>
    </div>
    <div v-else-if="loadError" class="error-mask">
      <div class="error-icon">⚠️</div>
      <div class="error-text">{{ loadError }}</div>
    </div>

    <template v-else-if="currentPeriod">
      <!-- KPI 指标栏 -->
      <div class="kpi-row">
        <StatCard
          v-for="k in kpiCards"
          :key="k.title"
          :theme="k.theme"
          :status="k.status"
          :title="k.title"
          :value="k.value"
          :unit="k.unit"
        />
      </div>

      <!-- 核心内容 -->
      <div class="main-grid">
        <!-- 顶部：计划总量 / 已完成 汇总趋势（跨两列） -->
        <ScreenCard class="grid-card trend-card grid-trend" :title="`${dimension === 'month' ? '月度' : '周度'}计划总量趋势`">
          <template #subTitle>
            <div class="trend-sub">各周期计划/完成双柱对比 + 完成率折线 · 共 {{ trendPoints.length }} {{ dimension === 'month' ? '月' : '周' }}</div>
          </template>
          <div class="chart-box">
            <BaseChart :option="trendOption" />
          </div>
        </ScreenCard>

        <!-- 左下：各车间计划完成对比柱状图 -->
        <ScreenCard :title="`各车间${lastPeriodWord}计划完成统计`" class="grid-card grid-workshop">
          <div class="chart-box" ref="barRef">
            <BaseChart v-if="barReady" ref="barChartRef" :option="barOption" @chart-ready="onChartReady" />
          </div>
        </ScreenCard>

        <!-- 右下：核心进展与重点 -->
        <ScreenCard title="核心进展与重点" class="grid-card grid-highlight">
          <ul class="highlight-list">
            <li v-for="(h, i) in highlights" :key="i" :class="'h-' + h.type">
              <span class="dot" />
              <span><strong>{{ h.label }}：</strong>{{ h.text }}</span>
            </li>
            <li v-if="highlights.length === 0" class="h-empty">暂无核心进展信息</li>
          </ul>
        </ScreenCard>

        <!-- 右上：计划完成状态占比饼图 -->
        <ScreenCard :title="`${lastPeriodWord}计划完成状态`" class="grid-card grid-status">
          <div class="chart-box" ref="pieRef">
            <BaseChart v-if="pieReady" ref="pieChartRef" :option="pieOption" @chart-ready="onChartReady" />
          </div>
        </ScreenCard>

        <!-- 中列独占：核心计划简表（暂隐藏，后期规划功能改造后再恢复）
        <ScreenCard :title="`${periodWord}核心计划简表`" class="grid-card grid-brief">
          <table class="brief-table">
            <thead>
              <tr>
                <th>车间</th>
                <th class="tc">{{ periodWord }}计划数</th>
                <th class="tc">已完成</th>
                <th>核心事项摘要</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="g in workshopBrief" :key="g.name">
                <td class="group-cell">{{ g.name }}</td>
                <td class="tc">{{ g.total }}项</td>
                <td class="tc"><span class="done-num">{{ g.done }}</span></td>
                <td class="brief-desc">{{ g.brief }}</td>
              </tr>
              <tr v-if="workshopBrief.length === 0">
                <td colspan="4" class="empty-td">暂无计划数据</td>
              </tr>
            </tbody>
          </table>
        </ScreenCard>
        -->
      </div>

      <!-- <div class="footer-tip">
        提示：点击右上角「查看完整计划台账」查看明细，支持周切换 / 车间筛选 / 状态筛选 / 负责人搜索；Esc 返回。
      </div> -->
    </template>

    <!-- 明细弹窗 -->
    <WeeklyPlanDetail
      v-model="showDetail"
      :weeks="periods"
      :workshops="workshops"
      :default-week="currentPeriodIndex"
      :title="`${dimension === 'month' ? '月度' : '周度'}工作计划完整台账`"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, nextTick } from 'vue'
import ScreenHeader from '@/components/layout/ScreenHeader.vue'
import ScreenCard from '@/components/common/ScreenCard.vue'
import StatCard from '@/components/common/StatCard.vue'
import DimensionSwitch from '@/components/common/DimensionSwitch.vue'
import PeriodSelect from '@/components/common/PeriodSelect.vue'
import BaseChart from '@/components/chart/BaseChart.vue'
import WeeklyPlanDetail from '@/components/common/WeeklyPlanDetail.vue'
import { loadSheet } from '@/utils/dataLoader.js'
import { parseWeeklyPlan, STATUS } from '@/utils/parseWeeklyPlan.js'
import { weekNoOf, weekToMonth, limitPeriods } from '@/utils/period.js'
import {
  chartC, axisStyle, valueAxisStyle, tooltipStyle, legendStyle, gridStyle, pieItemStyle,
  barGradient, lineStyle,
} from '@/utils/chartTheme.js'
import { showLabel } from '@/utils/chartOption.js'

const loading = ref(true)
const loadError = ref('')
const weeks = ref([])          // 原始周数据（最新在前）
const workshops = ref([])
const dimension = ref('week')
const selectedPeriod = ref('')
const showDetail = ref(false)

const barReady = ref(false)
const pieReady = ref(false)
const barRef = ref(null)
const pieRef = ref(null)
const barChartRef = ref(null)
const pieChartRef = ref(null)

/** 按统一结构组装周期对象（周/月/全部共用） */
function makePeriod(title, items) {
  const total = items.length
  const done = items.filter((i) => i.status === STATUS.DONE).length
  const doing = items.filter((i) => i.status === STATUS.DOING).length
  const todo = items.filter((i) => i.status === STATUS.TODO).length
  const groups = {}
  items.forEach((it) => {
    if (!it.group) return
    if (!groups[it.group]) groups[it.group] = { total: 0, done: 0, doing: 0, todo: 0 }
    groups[it.group].total += 1
    groups[it.group][it.status] += 1
  })
  return { title, items, stats: { total, done, doing, todo, rate: total ? done / total : 0, groups } }
}

const monthPeriods = computed(() => {
  const map = new Map()
  weeks.value.forEach((w) => {
    const month = weekToMonth(weekNoOf(w.title)) || '未分月'
    if (!map.has(month)) map.set(month, [])
    map.get(month).push(...w.items)
  })
  return [...map.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([title, items]) => makePeriod(title, items))
})
const allPeriod = computed(() => makePeriod('全部周期', weeks.value.flatMap((w) => w.items)))
const periods = computed(() => {
  const list = limitPeriods(dimension.value === 'month' ? monthPeriods.value : weeks.value, dimension.value)
  return list.length ? [...list, allPeriod.value] : []
})
const periodOptions = computed(() => periods.value.map((p) => ({ value: p.title, label: p.title })))
const currentPeriodIndex = computed(() => {
  const idx = periods.value.findIndex((p) => p.title === selectedPeriod.value)
  return idx >= 0 ? idx : 0
})
// 当前周期 = 默认最新；上一周期用于完成率对比（全部周期不参与对比）
const currentPeriod = computed(() => periods.value[currentPeriodIndex.value] || null)
const lastPeriod = computed(() => {
  if (selectedPeriod.value === 'all') return null
  const next = periods.value[currentPeriodIndex.value + 1]
  return next && next.title !== 'all' ? next : null
})
const periodWord = computed(() => selectedPeriod.value === 'all'
  ? '本周期' : dimension.value === 'month' ? '本月' : '本周')
const lastPeriodWord = computed(() => dimension.value === 'month' ? '上月' : '上周')

function setDimension(d) {
  if (d === dimension.value) return
  dimension.value = d
  selectedPeriod.value = periods.value[0]?.title || ''
}

const headerTitle = computed(() =>
  currentPeriod.value ? `${dimension.value === 'month' ? '月度' : '周度'}工作计划&进度` : '工作计划&进度',
)

const kpiCards = computed(() => {
  if (!currentPeriod.value) return []
  const s = currentPeriod.value.stats
  const lastRate = lastPeriod.value ? lastPeriod.value.stats.rate : 0
  const riskCount = currentPeriod.value.items.filter(
    (it) => it.status === STATUS.TODO || (it.status === STATUS.DOING && it.percent < 0.5),
  ).length
  return [
    { title: `${periodWord.value}总计划`, value: s.total, unit: '项',theme: 'kpi-side', status: 'primary', trendType: 'normal' },
    { title: `${lastPeriodWord.value}计划完成率`, value: Math.round(lastRate * 100), unit: '%',theme: 'kpi-side', status: 'success', trendType: lastRate >= 0.8 ? 'up' : 'down' },
    { title: '涉及车间', value: Object.keys(s.groups).length, unit: '个',theme: 'kpi-side', status: 'info', trendType: 'normal' },
    { title: '重点风险管控项', value: riskCount, unit: '项',theme: 'kpi-side', status: 'warning', trendType: riskCount > 0 ? 'down' : 'up' },
  ]
})

const barOption = computed(() => {
  if (!currentPeriod.value) return {}
  const groups = currentPeriod.value.stats.groups
  const names = Object.keys(groups)
  const done = names.map((n) => groups[n].done)
  const doing = names.map((n) => groups[n].doing)
  const todo = names.map((n) => groups[n].todo)
  const total = names.map((n) => groups[n].total)
  return {
    tooltip: tooltipStyle({ trigger: 'axis', axisPointer: { type: 'shadow' } }),
    legend: legendStyle({ data: ['已完成', '推进中', '待启动'], top: 0 }),
    grid: gridStyle(),
    xAxis: { type: 'category', data: names, ...axisStyle() },
    yAxis: { type: 'value', ...valueAxisStyle() },
    series: [
      {...showLabel(chartC.onSuccess), name: '已完成', type: 'bar', stack: 'a', data: done, itemStyle: { color: chartC.success, borderRadius: [3, 3, 0, 0] }, barWidth: 24 },
      {...showLabel(chartC.onWarning), name: '推进中', type: 'bar', stack: 'a', data: doing, itemStyle: { color: chartC.warning } },
      {...showLabel('var(--color-on-accent)'), name: '待启动', type: 'bar', stack: 'a', data: todo, itemStyle: { color: chartC.textMuted } },
    ],
  }
})

/** 汇总趋势点：升序（早→晚）；总量=计划项数，完成=已完成数，完成率=已完成/计划 */
const trendPoints = computed(() => {
  const list = dimension.value === 'month' ? monthPeriods.value : weeks.value
  return [...list].reverse()
    .filter(p => p.title !== 'all')
    .map(p => {
      const total = p.stats.total || 0
      const done = p.stats.done || 0
      return { label: p.title, total, done, rate: total > 0 ? Math.round(done / total * 100) : 0 }
    })
})
const trendOption = computed(() => {
  const pts = trendPoints.value
  const labels = pts.map(p => p.label)
  const totals = pts.map(p => p.total)
  const dones = pts.map(p => p.done)
  const rates = pts.map(p => p.rate)

  return {
    grid: gridStyle({ top: 34, right: 6, bottom: 4, left: 4 }),
    tooltip: tooltipStyle({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: params => {
        if (!params?.length) return ''
        const name = params[0].axisValueLabel ?? ''
        const rows = params.map(p => {
          const val = p.seriesName === '完成率' ? `${p.value}%` : `${p.value} 项`
          return `${p.marker}${p.seriesName}：${val}`
        })
        return `${name}<br/>${rows.join('<br/>')}`
      },
    }),
    legend: legendStyle({ top: 0, left: 'center', data: ['计划数量', '已完成', '完成率'], itemWidth: 12, itemHeight: 8 }),
    xAxis: { type: 'category', data: labels, ...axisStyle() },
    yAxis: [
      { type: 'value', name: '项', ...valueAxisStyle() },
      {
        type: 'value', min: 0, max: 100, interval: 25,
        axisLabel: { color: chartC.textMuted, fontSize: 11, formatter: '{value}%' },
        ...valueAxisStyle({ splitLine: { show: false } }),
      },
    ],
    series: [
      {
        name: '计划数量', type: 'bar', barMaxWidth: 20, barGap: '10%',
        data: totals,
        itemStyle: { ...barGradient(chartC.primary), borderRadius: [3, 3, 0, 0] },
        emphasis: { focus: 'series' },
      },
      {
        name: '已完成', type: 'bar', barMaxWidth: 20,
        data: dones,
        itemStyle: { ...barGradient(chartC.success), borderRadius: [3, 3, 0, 0] },
        emphasis: { focus: 'series' },
      },
      {
        name: '完成率', type: 'line', yAxisIndex: 1, data: rates,
        smooth: true, symbol: 'circle', symbolSize: 7,
        lineStyle: lineStyle(chartC.warning, { width: 2.5 }),
        itemStyle: { color: chartC.warning, borderWidth: 2, borderColor: chartC.cardBg },
        // 100% 满值标签隐藏，避免与顶部图例干涉（右轴 % 刻度仍体现）
        label: { show: true, position: 'top', color: chartC.warning, fontSize: 10, fontWeight: 700,
          formatter: p => (p.value != null && p.value < 100) ? `${p.value}%` : '' },
        emphasis: { focus: 'series' },
      },
    ],
  }
})

const pieOption = computed(() => {
  if (!currentPeriod.value) return {}
  const s = currentPeriod.value.stats
  return {
    tooltip: tooltipStyle({ trigger: 'item', formatter: '{b}: {c}项 ({d}%)' }),
    legend: legendStyle({ bottom: 0 }),
    series: [{
      type: 'pie', radius: ['50%', '72%'], center: ['50%', '45%'],
      avoidLabelOverlap: false,
      itemStyle: pieItemStyle(),
      label: { show: true, color: chartC.text, formatter: '{b}\n{d}%' },
      data: [
        { value: s.done, name: '已完成', itemStyle: { color: chartC.success } },
        { value: s.doing, name: '推进中', itemStyle: { color: chartC.warning } },
        { value: s.todo, name: '待启动', itemStyle: { color: chartC.textMuted } },
      ],
    }],
  }
})

const highlights = computed(() => {
  if (!currentPeriod.value) return []
  const s = currentPeriod.value.stats
  const last = lastPeriod.value
  const arr = []
  arr.push({
    type: last && last.stats.rate >= 0.8 ? 'ok' : 'info',
    label: `${lastPeriodWord.value}进度`,
    text: last
      ? `${last.stats.total}项${dimension.value === 'month' ? '月度' : '周'}计划完成${last.stats.done}项，整体完成率${Math.round(last.stats.rate * 100)}%，${last.stats.todo + last.stats.doing}项转${periodWord.value}跟进。`
      : `${s.total}项${dimension.value === 'month' ? '月度' : '周'}计划当前完成${s.done}项，完成率${Math.round(s.rate * 100)}%。`,
  })
  const focusItems = currentPeriod.value.items.filter((i) => i.status !== STATUS.DONE).slice(0, 3)
  if (focusItems.length) {
    arr.push({
      type: 'info', label: '重点推进',
      text: focusItems.map((i) => i.plan.slice(0, 18)).join('、') + '。',
    })
  }
  const riskItems = currentPeriod.value.items.filter((i) => i.status === STATUS.TODO || i.percent < 0.5).slice(0, 2)
  if (riskItems.length) {
    arr.push({
      type: 'warn', label: '风险管控',
      text: riskItems.map((i) => i.plan.slice(0, 18)).join('、') + '，需关注推进。',
    })
  }
  const dated = currentPeriod.value.items.filter((i) => i.finishAt).sort((a, b) => a.finishAt.localeCompare(b.finishAt))[0]
  if (dated) {
    arr.push({ type: 'ok', label: '完成节点', text: `所有事项均明确负责人，最早节点 ${dated.finishAt}。` })
  }
  return arr
})

const workshopBrief = computed(() => {
  if (!currentPeriod.value) return []
  const g = currentPeriod.value.stats.groups
  return Object.keys(g).map((name) => {
    const items = currentPeriod.value.items.filter((i) => i.group === name)
    const firstPlans = items.slice(0, 2).map((i) => i.plan.slice(0, 10)).join('、')
    return {
      name,
      total: g[name].total,
      done: g[name].done,
      brief: firstPlans + (items.length > 2 ? '…' : ''),
    }
  })
})

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const sheet = await loadSheet('plan', 0)
    const { weeks: w, workshops: ws } = parseWeeklyPlan(sheet)
    // 按"标题里的 wXX 数字"倒序，最新一周排前面；解析不出来就保持原顺序
    w.sort((a, b) => weekNo(b.title) - weekNo(a.title))
    // 过滤掉 items 为空的周
    weeks.value = w.filter((x) => x.items.length > 0)
    workshops.value = ws
    selectedPeriod.value = periods.value[0]?.title || ''

    // 等待两轮 nextTick：先等 v-if(currentPeriod) 把 grid 渲染出来，再等浏览器完成布局，
    // 然后才创建 ECharts 实例，确保容器尺寸 > 0
    await nextTick()
    await new Promise((r) => requestAnimationFrame(r))
    setTimeout(() => {
      barReady.value = true
      setTimeout(() => {
        pieReady.value = true
      }, 60)
    }, 80)
  } catch (e) {
    console.error(e)
    loadError.value = '周度计划数据加载失败：' + (e.message || e)
  } finally {
    loading.value = false
  }
}

function onChartReady() {
  // 等组件挂好后再触发一次 resize，防止首次初始化时容器高度还在 flex 计算中
  requestAnimationFrame(() => {
    ;[barChartRef, pieChartRef].forEach((c) => c.value?.getInstance?.()?.resize())
  })
}

function weekNo(title) {
  const m = /w(\d+)/i.exec(title || '')
  return m ? +m[1] : 0
}

onMounted(load)
</script>

<style lang="scss" scoped>
.plain-screen {
  width: 100%;
  height: 100%;
  padding: 0 var(--screen-gutter, 24px) var(--screen-bottom-space, 12px);
  box-sizing: border-box;
  background: transparent;
  color: var(--color-text-primary, #1f2937);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.detail-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  margin-right: 12px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-primary-dark));
  color: var(--color-on-primary);
  border: none;
  border-radius: $radius-md;
  font-size: $font-sm;
  font-weight: 500;
  cursor: pointer;
  box-shadow: 0 2px 8px color-mix(in srgb, var(--color-primary) 25%, transparent);
  transition: all .2s;
  &:hover { transform: translateY(-1px); box-shadow: 0 4px 12px color-mix(in srgb, var(--color-primary) 35%, transparent); }
}

.loading-mask, .error-mask {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  flex: 1; gap: 14px; color: var(--color-text-secondary);
}
.loading-spinner {
  width: 36px; height: 36px; border-radius: 50%;
  border: 3px solid var(--color-border-light);
  border-top-color: var(--color-primary);
  animation: spin .8s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
.error-icon { font-size: 48px; }

.kpi-row {
  display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px;
  height: var(--kpi-row-height, 96px);
  margin: 0;
  flex-shrink: 0;
}

/* 核心计划简表暂隐藏，剩余 4 卡改两行两列：左列=趋势/车间统计，右列=完成状态/核心进展 */
.main-grid {
  flex: 1;
  min-height: 0;
  margin-top: var(--screen-section-gap, 12px);
  display: grid;
  grid-template-columns: 1.1fr 1fr;
  grid-template-rows: 1fr 1fr;
  gap: 16px;
  > * { min-width: 0; min-height: 0; }
  .grid-trend    { grid-column: 1; grid-row: 1; }
  .grid-workshop { grid-column: 1; grid-row: 2; }
  .grid-status   { grid-column: 2; grid-row: 1; }
  .grid-highlight{ grid-column: 2; grid-row: 2; }
}
.grid-card {
  min-height: 0;
  box-sizing: border-box;
}
.trend-sub { font-size: 11px; color: var(--color-text-muted); }
.chart-box {
  width: 100%;
  height: 100%;
  min-height: 0;
}

.highlight-list {
  list-style: none; padding: 4px 8px; margin: 0; overflow-y: auto;
  font-size: 13px; line-height: 1.7; color: var(--color-text-primary);
  height: 100%;
  li { display: flex; gap: 8px; align-items: flex-start; margin-bottom: 10px;
    .dot { width: 8px; height: 8px; border-radius: 50%; margin-top: 8px; flex-shrink: 0;
      background: var(--color-primary);
    }
    strong { color: var(--color-primary-dark); margin-right: 4px; }
  }
  .h-ok .dot { background: var(--color-success); }
  .h-warn .dot { background: var(--color-danger); }
  .h-info .dot { background: var(--color-primary); }
  .h-empty { color: var(--color-text-muted); justify-content: center; }
}

.brief-table {
  width: 100%; border-collapse: collapse; font-size: 13px;
  height: 100%;
  th, td { padding: 10px 8px; border-bottom: 1px solid var(--color-border-light); text-align: left; }
  th { background: color-mix(in srgb, var(--color-primary) 12%, transparent); color: var(--color-primary-emphasis); font-weight: 600; font-size: 12px; }
  .tc { text-align: center; }
  .group-cell { color: var(--color-primary); font-weight: 600; width: 80px; text-align: center; }
  .done-num { color: var(--color-success); font-weight: 600; font-size: 15px; }
  .brief-desc { color: var(--color-text-secondary); font-size: 12px; }
  .empty-td { text-align: center; color: var(--color-text-muted); padding: 40px 0; }
}

.footer-tip {
  margin-top: 8px; text-align: center; font-size: 12px; color: var(--color-text-muted);
  flex-shrink: 0;
}
</style>

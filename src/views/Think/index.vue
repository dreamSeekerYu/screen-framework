<template>
  <div class="think-screen">
    <!-- 顶部标题栏 -->
      <ScreenHeader :title="`${dimension === 'month' ? '月度' : '周度'}思考`" >
        <template #right>
          <DimensionSwitch :model-value="dimension" @update:model-value="setDimension" />
          <PeriodSelect v-model="activePeriod" :options="periodOptions" all-label="全部周期" title="选择统计周期" />
          <button class="detail-btn" @click="resetFilter">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5" />
            </svg>
            重置筛选
          </button>
        </template>
    </ScreenHeader>

    <!-- 加载态 -->
    <div v-if="loading" class="state-box">
      <div class="state-text">数据加载中…</div>
    </div>

    <!-- 错误态 -->
    <div v-else-if="error" class="state-box">
      <div class="state-text">数据加载失败：{{ error }}</div>
    </div>

    <!-- 空态 -->
    <div v-else-if="!parsed || !parsed.weeks.length" class="state-box">
      <div class="state-text">暂无周度思考数据</div>
    </div>

    <template v-else>
      <!-- 周期范围提示：切换器已在顶部统一收敛为 DimensionSwitch + PeriodSelect -->
      <!-- <div class="week-bar">
        <div class="week-range">
          当前{{ dimension === 'month' ? '月' : '周' }} {{ activePeriodLabel }}
          · 共 {{ periods.length }} 个{{ dimension === 'month' ? '月' : '周' }}数据
        </div>
      </div> -->

      <!-- KPI 行（统一 kpi-top 主题 + StatCardRow，与其他页面风格一致） -->
      <StatCardRow class="think-kpi-row" :gap="16" :min-card-width="200" :max-card-width="460">
        <StatCard
          v-for="(k, i) in kpiCards"
          :key="k.title"
          class="think-kpi"
          theme="kpi-top"
          :status="k.status"
          :title="k.title"
          :sub-title="k.sub"
          :value="k.value"
          :unit="k.unit"
          :count-up="true"
          :fit-value="false"
          animated
          :animation-delay="i * 80"
        />
      </StatCardRow>

      <!-- 摘要横幅：复用 SummaryBar，统一大屏视觉语言 -->
      <SummaryBar class="think-banner" type="primary" icon="check" :content="summaryText" :tags="summaryTags" />

      <!-- 主内容区：2x2 四宫格 -->
      <div class="main-content">
          <!-- 右上：风险等级占比（高/中/低 任务数） -->
          <ScreenCard class="mind-workshop" :title="`风险等级占比 · ${activePeriodLabel}`">
            <template #extra>
              <span class="card-extra">
                高 {{ activeStats.high }} · 中 {{ activeStats.mid }} · 低 {{ activeStats.low }} 项
              </span>
            </template>
            <div v-if="activeStats.total" class="chart-box">
              <BaseChart :option="riskLevelPieOpt" />
            </div>
            <div v-else class="empty-tip">该周期暂无任务数据</div>
          </ScreenCard>

          <!-- 左上：汇总趋势：重点任务总量 + 已完成计划 -->
          <ScreenCard class="trend-card mind-trend">
            <template #title>{{ dimension === 'month' ? '月度' : '周度' }}任务总量趋势</template>
            <template #extra>
              <span class="card-extra">各周期计划/完成双柱对比 + 完成率折线 · 共 {{ periods.length }} {{ dimension === 'month' ? '月' : '周' }}</span>
            </template>
            <div class="chart-box">
              <BaseChart :option="trendOption" />
            </div>
          </ScreenCard>

          <!-- 左下：风险类型分布饼图 -->
          <ScreenCard title="风险类型分布" class="pie-card mind-pie">
            <template #extra>
              <span class="card-extra">
                卡点 {{ activeStats.riskPointCount }} 个 · 计划完成率 {{ activeStats.planRate }}%
              </span>
            </template>
            <div ref="pieRef" class="chart-box">
              <BaseChart v-if="pieReady" :option="pieOption" @chart-ready="onPieReady" />
            </div>
          </ScreenCard>

          <!-- 右下：重点任务列表（按周） -->
          <ScreenCard class="mind-tasks" :title="`重点任务列表 · ${activePeriodLabel}`">
            <template #extra>
              <span class="card-extra">共 {{ filteredTasks.length }} 项</span>
            </template>

            <div class="filter-bar">
              <PeriodSelect v-model="filterWorkshop" :options="workshopOptions" all-label="全部车间" title="选择车间" />
              <PeriodSelect v-model="filterRisk" :options="riskOptions" all-label="全部风险" title="选择风险等级" />
              <label class="think-search">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2">
                  <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" stroke-linecap="round" />
                </svg>
                <input v-model="keyword" type="text" placeholder="搜索任务 / 负责人" />
              </label>
            </div>

            <div class="task-list">
              <div
                v-for="t in filteredTasks"
                :key="t.week + t.taskNo"
                class="task-card"
                :class="[
                  `${t.riskLevel}-risk`,
                  activeTask && activeTask.taskNo === t.taskNo ? 'active' : '',
                ]"
                @click="openTask(t)"
              >
                <div class="task-info">
                  <div class="task-workshop">
                    <span class="ws-name">{{ t.workshop }}</span>
                    <Tag v-if="t.coreRiskCount > 0" size="small" status="danger" class="core-mini">
                      {{ t.coreRiskCount }}个核心卡点
                    </Tag>
                  </div>
                  <div class="task-desc">{{ t.desc || t.title }}</div>
                  <div class="task-meta">
                    <span>负责人：{{ t.owner || '—' }}</span>
                    <span>截止：{{ t.deadline || '—' }}</span>
                    <span>计划 {{ t.donePlanCount }}/{{ t.plans.length }}</span>
                  </div>
                </div>
                <div class="task-risk-badge" :class="t.riskLevel">
                  <span class="risk-dot"></span>{{ t.riskText }}
                </div>
              </div>

              <div v-if="!filteredTasks.length" class="empty-tip">
                {{ activeStats.total ? '暂无符合条件的任务' : '该周暂无任务' }}
              </div>
            </div>
          </ScreenCard>
      </div>
    </template>

    <!-- 详情弹窗 -->
    <ThinkTaskDetail
      v-model="detailVisible"
      :task="activeTask"
      @mark-done="onMarkDone"
      @plan-toggle="onPlanToggle"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, nextTick, watch } from 'vue'
import ScreenHeader from '@/components/layout/ScreenHeader.vue'
import ScreenCard from '@/components/common/ScreenCard.vue'
import StatCard from '@/components/common/StatCard.vue'
import StatCardRow from '@/components/common/StatCardRow.vue'
import SummaryBar from '@/components/common/SummaryBar.vue'
import DimensionSwitch from '@/components/common/DimensionSwitch.vue'
import PeriodSelect from '@/components/common/PeriodSelect.vue'
import Tag from '@/components/common/Tag.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import BaseChart from '@/components/chart/BaseChart.vue'
import ThinkTaskDetail from '@/components/common/ThinkTaskDetail.vue'
import {
  chartC, tooltipStyle, legendStyle, pieItemStyle,
  axisStyle, valueAxisStyle, gridStyle, barGradient, lineStyle,
} from '@/utils/chartTheme.js'
import { loadSheet } from '@/utils/dataLoader.js'
import { parseWeeklyThink } from '@/utils/parseWeeklyThink.js'
import { getCssVar } from '@/utils/color.js'
import { limitPeriods } from '@/utils/period.js'
import { escapeHtml } from '@/utils/html.js'
import { useThemeStore } from '@/stores/theme'

// ======== 状态 ========
const loading = ref(true)
const error = ref('')
const parsed = ref(null)

// 统计维度与选中周期：周度 W47 / 月度 2026-11 / all 全部
const dimension = ref('week')
const activePeriod = ref('')

const filterWorkshop = ref('all')
const filterRisk = ref('all')
const keyword = ref('')

const pieReady = ref(false)
const pieRef = ref(null)

const detailVisible = ref(false)
const activeTask = ref(null)

const themeStore = useThemeStore()

// 集中管理散落的延时任务，卸载时统一清理，避免路由切换后仍操作已销毁组件
const pendingTimers = new Set()
const later = (fn, ms) => {
  const id = setTimeout(() => { pendingTimers.delete(id); fn() }, ms)
  pendingTimers.add(id)
}

onBeforeUnmount(() => {
  pendingTimers.forEach(clearTimeout)
  pendingTimers.clear()
})

// ======== 数据加载 ========
onMounted(async () => {
  try {
    const sheet = await loadSheet('think', 0)
    const result = parseWeeklyThink(sheet)
    parsed.value = result
    // 默认展示最新周期（周/月列表均为「最新在前」）
    activePeriod.value = periods.value[0]?.week || result.currentWeek || ''
  } catch (e) {
    console.error(e)
    error.value = e.message || String(e)
  } finally {
    loading.value = false
    await nextTick()
    // 等布局完成后再挂载图表，避免容器 0 高度
    later(() => { pieReady.value = true }, 150)
  }
})

// ======== 周期维度计算（周/月统一，均为「最新在前」） ========
const periods = computed(() => {
  const p = parsed.value
  if (!p) return []
  return limitPeriods(dimension.value === 'month' ? p.months : p.weeks, dimension.value)
})
const periodOptions = computed(() => periods.value.map((w) => ({
  value: w.week || w.month,
  label: w.label || w.week,
})))

const allPeriod = computed(() => ({
  week: 'all',
  label: '全部周期',
  role: 'all',
  roleText: '全部周期',
  shortText: '全部',
  tasks: parsed.value?.allTasks || [],
  stats: parsed.value?.allStats || emptyStats(),
}))
const activePeriodObj = computed(() => {
  if (!parsed.value) return null
  if (activePeriod.value === 'all') return allPeriod.value
  const hit = periods.value.find((w) => (w.week || w.month) === activePeriod.value)
  return hit || periods.value[0] || allPeriod.value
})
const activePeriodLabel = computed(() => activePeriodObj.value?.label || activePeriodObj.value?.week || '')
const activeShort = computed(() => activePeriodObj.value?.shortText || '当前周期')
const activeStats = computed(() => activePeriodObj.value?.stats || emptyStats())

// 对比周期：本周/上月 ↔ 上周/上月 互相对照，历史周期对比当前周期
const comparePeriodObj = computed(() => {
  const p = parsed.value
  const cur = activePeriodObj.value
  if (!p || !cur || cur.role === 'all') return null
  if (dimension.value === 'month') {
    return cur.role === 'current' ? (p.lastMonth || null) : (p.currentMonth || null)
  }
  return cur.role === 'current' ? (p.weekMap?.[p.lastWeek] || null) : (p.weekMap?.[p.currentWeek] || null)
})
const compareShort = computed(() => {
  const c = comparePeriodObj.value
  return c ? c.shortText : '对比周期'
})
const compareStats = computed(() => {
  const c = comparePeriodObj.value
  return c ? c.stats : emptyStats()
})

function setDimension(d) {
  if (d === dimension.value) return
  dimension.value = d
  activePeriod.value = periods.value[0]?.week || 'all'
  resetFilter()
}

/** KPI 副标题：与该周对照的周做差值 */
function compareTip(label) {
  const map = {
    总任务数: ['total', '项'],
    高风险任务: ['high', '项'],
    核心卡点: ['coreCount', '个'],
    资源需求: ['resourceCount', '项'],
  }
  const [key, unit] = map[label]
  if (!comparePeriodObj.value) return `${label}：无对比周`
  const d = activeStats.value[key] - compareStats.value[key]
  if (d === 0) return `较${compareShort.value}持平`
  return `较${compareShort.value} ${d > 0 ? '↑' : '↓'}${Math.abs(d)}${unit}`
}

function emptyStats() {
  return {
    total: 0, high: 0, mid: 0, low: 0, coreCount: 0, riskPointCount: 0,
    resourceCount: 0, planTotal: 0, planDone: 0, planRate: 0,
    workshopCount: 0, workshopStats: [], riskTypeDist: [], owners: [],
  }
}

// ======== 汇总趋势（计划数量 + 已完成 双柱对比 + 完成率折线，随周/月切换联动） ========
const trendOption = computed(() => {
  const list = periods.value || []
  // 升序排列（早→晚）：周按 weekNo，月按 label
  const asc = [...list].sort((a, b) => {
    if (dimension.value === 'month') return String(a.month || a.label).localeCompare(String(b.month || b.label))
    return (a.weekNo || 0) - (b.weekNo || 0)
  })
  const labels = asc.map(w => w.label || w.week || w.month)
  const planTotals = asc.map(w => w.stats?.planTotal ?? 0)
  const planDones = asc.map(w => w.stats?.planDone ?? 0)
  const rates = asc.map(w => w.stats?.planRate ?? 0)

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
        data: planTotals,
        itemStyle: { ...barGradient(chartC.primary), borderRadius: [3, 3, 0, 0] },
        emphasis: { focus: 'series' },
      },
      {
        name: '已完成', type: 'bar', barMaxWidth: 20,
        data: planDones,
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

// ======== KPI 卡配置（统一 kpi-top） ========
const kpiCards = computed(() => [
  { status: 'primary', title: `${activeShort.value}重点任务`, sub: compareTip('总任务数'), value: activeStats.value.total, unit: '项' },
  { status: 'danger', title: `${activeShort.value}高风险任务`, sub: compareTip('高风险任务'), value: activeStats.value.high, unit: '项' },
  { status: 'warning', title: `${activeShort.value}核心风险卡点`, sub: compareTip('核心卡点'), value: activeStats.value.coreCount, unit: '个' },
  { status: 'success', title: `${activeShort.value}需协调资源`, sub: compareTip('资源需求'), value: activeStats.value.resourceCount, unit: '项' },
])

// ======== 摘要横幅 ========
const summaryText = computed(() => {
  const s = activeStats.value
  const safe = (v) => escapeHtml(v == null ? '' : String(v))
  const topRisk = s.workshopStats.find((w) => w.level === 'high')
  const focus = topRisk ? `${safe(topRisk.name)}为高风险车间` : '各车间风险可控'
  const conclusion = s.high > 0
    ? `其中 ${safe(s.high)} 项高风险需重点跟踪闭环`
    : '暂无高风险任务，保持当前推进节奏'
  return `<strong>${safe(activePeriodLabel.value)}共 ${safe(s.total)} 项重点任务</strong>，高风险 ${safe(s.high)} 项、核心卡点 ${safe(s.coreCount)} 个，计划完成率 ${safe(s.planRate)}%；${focus}，${conclusion}。`
})
const summaryTags = computed(() => {
  const s = activeStats.value
  const base = { type: 'info', effect: 'plain', size: 'small' }
  const tags = [{ ...base, text: `计划完成率 ${s.planRate}%` }]
  if (s.high === 0) tags.push({ ...base, type: 'success', text: '零高风险' })
  if (s.resourceCount > 0) tags.push({ ...base, type: 'warning', text: `待协调 ${s.resourceCount} 项` })
  return tags
})

// ======== 筛选栏选项 ========
const workshopOptions = computed(() => activeStats.value.workshopStats.map((w) => ({ value: w.key, label: w.name })))
const riskOptions = [
  { value: 'high', label: '高风险' },
  { value: 'mid', label: '中风险' },
  { value: 'low', label: '低风险' },
]

// 切换周期时，若原车间筛选在新周期不存在，则重置筛选，避免列表恒为空
watch(activePeriod, () => {
  if (filterWorkshop.value === 'all') return
  const exists = activeStats.value.workshopStats.some((w) => w.key === filterWorkshop.value)
  if (!exists) filterWorkshop.value = 'all'
})

// ======== 任务列表 ========
const filteredTasks = computed(() => {
  const w = activePeriodObj.value
  if (!w) return []
  const kw = keyword.value.trim().toLowerCase()
  return w.tasks
    .filter((t) => {
      if (filterWorkshop.value !== 'all' && t.workshopKey !== filterWorkshop.value) return false
      if (filterRisk.value !== 'all' && t.riskLevel !== filterRisk.value) return false
      if (kw) {
        const hay = `${t.title} ${t.desc} ${t.owner} ${t.workshop}`.toLowerCase()
        if (!hay.includes(kw)) return false
      }
      return true
    })
    .sort((a, b) => levelOrder(b.riskLevel) - levelOrder(a.riskLevel))
})

function levelOrder(l) {
  return l === 'high' ? 3 : l === 'mid' ? 2 : 1
}

// ======== 风险等级占比饼图（高/中/低 任务数，按当前周期） ========
const riskLevelPieOpt = computed(() => {
  // 依赖主题，切换主题时重新取色
  const themeKey = themeStore.currentTheme
  const s = activeStats.value
  const data = [
    { name: '高风险', value: s.high || 0, itemStyle: { color: 'var(--color-danger)' } },
    { name: '中风险', value: s.mid || 0, itemStyle: { color: 'var(--color-warning)' } },
    { name: '低风险', value: s.low || 0, itemStyle: { color: 'var(--color-success)' } },
  ].filter(d => d.value > 0)

  return {
    tooltip: tooltipStyle({ trigger: 'item', formatter: '{b}: {c}项 ({d}%)' }),
    legend: legendStyle({ bottom: 0, left: 'center', data: data.map(d => d.name) }),
    series: [
      {
        name: '风险等级',
        type: 'pie',
        radius: ['48%', '70%'],
        center: ['50%', '45%'],
        avoidLabelOverlap: true,
        itemStyle: pieItemStyle(),
        label: { show: true, fontSize: 12, color: chartC.text, formatter: '{b}\n{d}%' },
        labelLine: { length: 8, length2: 8 },
        data,
      },
    ],
    __themeKey: themeKey,
  }
})

// ======== 风险类型饼图（按周） ========
function cssVar(name, fallback) {
  try {
    return getCssVar(name) || fallback
  } catch (e) {
    return fallback
  }
}

const RISK_TYPE_COLOR = {
  人力风险: 'var(--color-danger)',
  质量风险: 'var(--color-warning)',
  产能风险: 'var(--color-primary)',
  设备风险: 'var(--chart-text-muted)',
  普通风险: 'var(--color-accent)',
}

const pieOption = computed(() => {
  // 依赖主题，切换主题时重新取色
  const themeKey = themeStore.currentTheme
  const fallbackColor = cssVar('--color-primary', '#409eff')
  const data = (activeStats.value.riskTypeDist || []).map((item) => ({
    name: item.name,
    value: item.value,
    itemStyle: { color: RISK_TYPE_COLOR[item.name] || fallbackColor },
  }))

  return {
    tooltip: tooltipStyle({ trigger: 'item', formatter: '{b}: {c}个 ({d}%)' }),
    legend: legendStyle({ bottom: 0, left: 'center' }),
    series: [
      {
        name: '风险类型',
        type: 'pie',
        radius: ['50%', '72%'],
        center: ['50%', '45%'],
        avoidLabelOverlap: true,
        itemStyle: pieItemStyle(),
        label: {
          show: true,
          fontSize: 12,
          color: chartC.text,
          formatter: '{b}: {d}%',
        },
        labelLine: { length: 8, length2: 8 },
        data,
      },
    ],
    __themeKey: themeKey,
  }
})

function onPieReady(chart) {
  // 兜底再 resize 一次，防止首次容器高度未就绪
  later(() => chart && chart.resize(), 200)
}

// ======== 交互 ========
function openTask(t) {
  activeTask.value = t
  detailVisible.value = true
}

function resetFilter() {
  filterWorkshop.value = 'all'
  filterRisk.value = 'all'
  keyword.value = ''
}

function onMarkDone(task) {
  // 仅在前端打标记，不写回 JSON（可扩展为本地存储）
  if (task) task._followed = true
}
function onPlanToggle() {
  // 勾选事件预留
}
</script>

<style scoped lang="scss">
.think-screen {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 0 var(--screen-gutter, 24px) var(--screen-bottom-space, 12px);
  overflow: hidden;
}

.think-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 $spacing-md;
  flex-shrink: 0;

  .header-actions {
    display: flex;
    gap: $spacing-sm;
  }
}

.state-box {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;

  .state-text {
    color: var(--color-text-muted);
    font-size: $font-md;
  }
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


// ======== 周切换 ========
.week-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: $spacing-md;
  padding: $spacing-sm $spacing-md;
  flex-shrink: 0;
}

.week-switch {
  width: auto;

  // 仅作为切换器使用，隐藏内容区
  :deep(.ui-tabs__content) {
    display: none;
  }
}

.week-range {
  font-size: $font-xs;
  color: var(--color-text-muted);
  white-space: nowrap;
}

// ======== KPI 行（统一 kpi-top + StatCardRow） ========
.think-kpi-row {
  flex-shrink: 0;
  height: var(--kpi-row-height, 96px);
  margin-bottom: 0;
}

.think-kpi-row .think-kpi {
  height: 100%;
  background: var(--color-bg-card);
  border-color: color-mix(in srgb, var(--color-primary) 12%, transparent);
  border-radius: 12px;

  &:hover {
    transform: translateY(-2px);
    box-shadow: 0 8px 24px color-mix(in srgb, var(--color-primary) 10%, transparent), 0 2px 6px color-mix(in srgb, var(--color-primary) 6%, transparent);
  }
}

// ======== 摘要横幅 ========
.think-banner {
  flex-shrink: 0;
  margin-top: var(--screen-section-gap, 12px);
  border-radius: 12px;
}

// ======== 主区：2x2 四宫格 ========
// 左上=任务总量趋势，右上=车间风险等级看板，左下=风险类型分布，右下=重点任务列表
// 任务列表内容最多，右列/下行给略大占比
.main-content {
  flex: 1;
  display: grid;
  grid-template-columns: 1fr 1.15fr;
  grid-template-rows: 1fr 1.1fr;
  gap: var(--screen-section-gap, 12px);
  margin-top: var(--screen-section-gap, 12px);
  padding: 0;
  min-height: 0;
  overflow: hidden;

  > * { min-width: 0; min-height: 0; }
  .mind-trend    { grid-column: 1; grid-row: 1; }
  .mind-workshop { grid-column: 2; grid-row: 1; }
  .mind-pie      { grid-column: 1; grid-row: 2; }
  .mind-tasks    { grid-column: 2; grid-row: 2; }
}
.trend-card .chart-box { height: 100%; min-height: 0; }

.card-extra {
  font-size: $font-xs;
  color: var(--color-text-secondary);
}

// ======== 饼图 ========
.pie-card {
  min-height: 0;
}

.chart-box {
  flex: 1;
  width: 100%;
  min-height: 0;
}

// ======== 筛选栏（统一 PeriodSelect + 搜索框） ========
.filter-bar {
  display: flex;
  align-items: center;
  gap: $spacing-sm;
  margin-bottom: $spacing-sm;
  flex-shrink: 0;
  flex-wrap: wrap;
}

.think-search {
  flex: 1;
  min-width: 140px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--color-border-light);
  border-radius: 15px;
  background: var(--color-bg-card);
  color: var(--color-text-muted);
  transition: border-color 0.15s;

  &:focus-within { border-color: var(--color-primary); }

  input {
    flex: 1;
    min-width: 0;
    border: none;
    outline: none;
    background: transparent;
    color: var(--color-text-primary);
    font-size: $font-sm;
    font-family: inherit;

    &::placeholder { color: var(--color-text-muted); }
  }
}

// ======== 任务列表 ========
.task-list {
  flex: 1;
  overflow-y: auto;
  padding-right: 6px;
  min-height: 0;

  &::-webkit-scrollbar { width: 6px; }
  &::-webkit-scrollbar-thumb { background: var(--color-border, #c0c4cc); border-radius: 3px; }
}

.task-card {
  border-left: 4px solid var(--color-danger);
  background: var(--color-danger-bg);
  border-radius: $radius-sm;
  padding: $spacing-sm $spacing-md;
  margin-bottom: $spacing-sm;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: $spacing-sm;

  &.mid-risk {
    border-left-color: var(--color-warning);
    background: var(--color-warning-bg);
  }
  &.low-risk {
    border-left-color: var(--color-success);
    background: var(--color-success-bg);
  }
  &:hover {
    transform: translateX(3px);
    box-shadow: var(--shadow-card);
  }
  &.active {
    border-left-color: var(--color-primary, #409eff);
    background: var(--color-info-bg);
  }

  .task-info { flex: 1; min-width: 0; }
  .task-workshop {
    font-size: $font-sm;
    font-weight: bold;
    color: var(--color-text-primary);
    margin-bottom: 4px;
    display: flex;
    align-items: center;
    gap: 6px;

    .ws-name { flex-shrink: 0; }
    .core-mini {
      font-weight: normal;
      flex-shrink: 0;
    }
  }
  .task-desc {
    font-size: $font-xs;
    color: var(--color-text-secondary);
    line-height: 1.5;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .task-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 4px;
    font-size: $font-xs;
    color: var(--color-text-muted);
  }
  .task-risk-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 10px;
    border-radius: 12px;
    font-size: $font-xs;
    font-weight: 600;
    flex-shrink: 0;
    margin-left: 6px;
    background: var(--color-bg-card);

    .risk-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      flex-shrink: 0;
    }

    &.high { color: var(--color-danger); border: 1px solid color-mix(in srgb, var(--color-danger) 30%, transparent); .risk-dot { background: var(--color-danger); } }
    &.mid { color: var(--color-warning); border: 1px solid color-mix(in srgb, var(--color-warning) 30%, transparent); .risk-dot { background: var(--color-warning); } }
    &.low { color: var(--color-success); border: 1px solid color-mix(in srgb, var(--color-success) 30%, transparent); .risk-dot { background: var(--color-success); } }
  }
}

.empty-tip {
  text-align: center;
  color: var(--color-text-muted);
  padding: 40px 0;
  font-size: $font-sm;
}
</style>

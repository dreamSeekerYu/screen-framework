<template>
  <DataState :loading="loading" :error="error" retry @retry="loadData">
  <div class="question-screen">
    <ScreenHeader title="重大质量异常闭环率">
      <template #right>
        <DimensionSwitch :model-value="dimension" @update:model-value="setDimension" />
        <PeriodSelect v-model="selectedPeriod" :options="periodOptions" :all-label="allLabel" title="选择统计周期" />
        <button class="detail-btn" @click="detailVisible = true">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round"
                  d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/>
          </svg>
          查看异常明细
        </button>
      </template>
    </ScreenHeader>
    <!-- KPI 行：由 StatCardRow 统一做"内容自然宽度 + min/max 约束 + 剩余空间均分"的自适应布局 -->
    <StatCardRow class="q-kpi-row" :gap="16" :min-card-width="200" :max-card-width="460">
      <StatCard v-for="(k, i) in kpiCards" :key="k.title" class="q-kpi" theme="kpi-top" :status="k.status"
        :title="k.title" :sub-title="k.sub" :value="k.value" :unit="k.unit" :count-up="k.countUp" :fit-value="false"
        animated :animation-delay="i * 80" />
    </StatCardRow>

    <!-- 摘要横幅：复用 SummaryBar（图标 + 富文本 + StatusTag 标签组） -->
    <SummaryBar class="q-banner" type="primary" icon="check" :content="summaryText" :tags="summaryTags" />

    <!-- 主体网格：两行三列，中列稍宽；按 左/中/右 × 上/下 排列 -->
    <div class="q-main-grid">
      <!-- 左上：车间分布 -->
      <ScreenCard class="q-panel" :show-corners="false">
        <template #title>
          <div class="q-panel-title">车间分布</div>
        </template>
        <template #subTitle>
          <div class="q-panel-sub">{{ workshopDataPeriod || periodLabel }} · 各车间累计关闭</div>
        </template>
        <template #extra>
          <StatusTag type="primary" effect="light" size="small" :text="`${workshopPieRows.length} 个车间`" />
        </template>
        <div class="q-chart">
          <BaseChart :option="workshopPieOption" />
        </div>
      </ScreenCard>

      <!-- 中上：累计闭环趋势 -->
      <ScreenCard class="q-panel q-panel-trend" :show-corners="false">
        <template #title>
          <div class="q-panel-title">累计闭环趋势</div>
        </template>
        <template #subTitle>
          <div class="q-panel-sub">近 {{ closeTrend.points.length }} {{ dimension === 'month' ? '月' : '周' }} · 三指标堆积对比</div>
        </template>
        <template #extra>
          <StatusTag type="success" effect="light" size="small"
                     :text="`实际关闭 ${closeTrend.latest?.actual?.cumulative || 0} 件`" />
        </template>
        <div class="q-chart">
          <BaseChart :option="trendChartOption" />
        </div>
      </ScreenCard>

      <!-- 右上：异常类型分布 -->
      <ScreenCard class="q-panel" :show-corners="false">
        <template #title>
          <div class="q-panel-title">异常类型分布</div>
        </template>
        <template #subTitle>
          <div class="q-panel-sub">{{ periodLabel }} {{ periodStats.count }}件异常分类</div>
        </template>
        <template #extra>
          <StatusTag v-if="periodMainType" type="warning" effect="light" size="small"
            :text="`${periodMainType.name}/焊接为主`" />
        </template>
        <div class="q-chart">
          <BaseChart :option="typePieOption" />
        </div>
      </ScreenCard>

      <!-- 左下：车间闭环达成 -->
      <ScreenCard class="q-panel" :show-corners="false">
        <template #title>
          <div class="q-panel-title">车间闭环达成</div>
        </template>
        <template #subTitle>
          <div class="q-panel-sub">
            {{ periodLabel }}<span v-if="workshopDataPeriod && workshopDataPeriod !== periodLabel" class="ws-data-period">（数据截至 {{ workshopDataPeriod }}）</span> · 累计关闭堆积
            <span class="ws-legend"><i class="ws-legend__base"></i>往期累计</span>
            <span class="ws-legend"><i class="ws-legend__new"></i>本期新增</span>
          </div>
        </template>
        <template #extra>
          <StatusTag type="success" effect="light" size="small"
            :text="`本期新增 ${workshopNewTotal} 件`" />
        </template>
        <div class="q-chart">
          <BaseChart :option="workshopBarOption" />
        </div>
      </ScreenCard>

      <!-- 中下：关键事实 -->
      <ScreenCard class="q-panel q-panel-highlight" :show-corners="false">
        <template #title>
          <div class="q-panel-title">关键事实</div>
        </template>
        <template #subTitle>
          <div class="q-panel-sub">闭环管理核心结论</div>
        </template>
        <ul class="q-facts">
          <li v-for="(f, i) in facts" :key="i">
            <span class="q-fdot" :style="{ background: f.color, color: f.color }"></span>
            <span v-html="f.text"></span>
          </li>
        </ul>
      </ScreenCard>

      <!-- 右下：本周异常闭环进度 -->
      <ScreenCard class="q-panel q-panel-progress" :class="{ 'q-panel-progress--hl': detailVisible }"
        :show-corners="false">
        <template #title>
          <div class="q-panel-title">本周异常闭环进度</div>
        </template>
        <template #subTitle>
          <div class="q-panel-sub">{{ periodStats.count }}件异常节点跟踪</div>
        </template>
        <template #extra>
          <StatusTag type="info" effect="light" size="small"
            :text="`${periodStats.done}/${periodStats.count}已完成`" />
        </template>
        <WeekProgressList :items="sortedPeriodItems" :total="periodStats.count"
          :done="periodStats.done" @select="openIssueDetail" />
      </ScreenCard>
    </div>

    <!-- 明细台账弹窗 -->
    <QualityIssueDetail v-model="detailVisible" :items="issueData?.items || []" :cw-list="issueData?.cwList || []"
                        :dimension="dimension" :initial-period="selectedPeriod" />
  </div>
  </DataState>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ScreenHeader from '@/components/layout/ScreenHeader.vue'
import BaseChart from '@/components/chart/BaseChart.vue'
import StatCard from '@/components/common/StatCard.vue'
import StatCardRow from '@/components/common/StatCardRow.vue'
import SummaryBar from '@/components/common/SummaryBar.vue'
import ScreenCard from '@/components/common/ScreenCard.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import DimensionSwitch from '@/components/common/DimensionSwitch.vue'
import PeriodSelect from '@/components/common/PeriodSelect.vue'
import WeekProgressList from '@/components/common/WeekProgressList.vue'
import QualityIssueDetail from '@/components/common/QualityIssueDetail.vue'
import DataState from '@/components/common/DataState.vue'
import { parseQualityCloseRate } from '@/utils/parseQualityCloseRate.js'
import { parseQualityIssues } from '@/utils/parseQualityIssue.js'
import { weekToMonth, limitPeriods } from '@/utils/period.js'
import { weekShortLabel } from '@/utils/weekKey.js'
import {
  chartC, tooltipStyle, legendStyle, gridStyle, axisStyle, valueAxisStyle, paletteAt,
} from '@/utils/chartTheme.js'
import { sanitizeHtml, escapeHtml } from '@/utils/html.js'

const loading = ref(true)
const error = ref('')
const closeData = ref(null)
const issueData = ref(null)
const dimension = ref('week')
const selectedPeriod = ref('')
const detailVisible = ref(false)
const route = useRoute()
const router = useRouter()
// URL 直达：/?...#/question?detail=1 直接打开明细弹窗，弹窗开关同步到地址栏（投屏排查可分享定位）
watch(detailVisible, (v) => {
  const q = { ...route.query }
  if (v) q.detail = '1'; else delete q.detail
  router.replace({ query: q }).catch(() => {})
}, { immediate: false })

async function loadData() {
  error.value = ''
  loading.value = true
  try {
    const [close, issues] = await Promise.all([
      parseQualityCloseRate(),
      parseQualityIssues(),
    ])
    closeData.value = close
    issueData.value = issues
    selectedPeriod.value = defaultPeriodFor(dimension.value)
  } catch (e) {
    console.error(e)
    error.value = e.message || String(e)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  // 支持 URL 参数直达弹窗（外部链接/收藏夹打开时）
  if (route.query.detail === '1') detailVisible.value = true
  loadData()
})

/* ============ 周期切换（周 / 月），默认选中最新周期 ============ */
// cwList 已是带年份主键（2026-W43），直接作为周期值；字符串序即时间序
const weekPeriods = computed(() => [...(issueData.value?.cwList || [])])
const monthPeriods = computed(() => issueData.value?.monthList || [])
const periods = computed(() => limitPeriods(
  dimension.value === 'month' ? monthPeriods.value : weekPeriods.value, dimension.value))
const periodOptions = computed(() => periods.value.map((p) => ({ value: p, label: p })))
const allLabel = computed(() => dimension.value === 'month' ? '全部月份' : '全部周次')
const periodLabel = computed(() => selectedPeriod.value === 'all'
  ? allLabel.value
  : selectedPeriod.value || (periods.value[0] || ''))
const periodWord = computed(() => selectedPeriod.value === 'all'
  ? '本期' : dimension.value === 'month' ? '本月' : '本周')

function defaultPeriodFor(d) {
  const list = d === 'month' ? monthPeriods.value : weekPeriods.value
  return list?.[0] || ''
}
function setDimension(d) {
  if (d === dimension.value) return
  dimension.value = d
  selectedPeriod.value = defaultPeriodFor(d)
}

const periodItems = computed(() => {
  if (!issueData.value) return []
  if (selectedPeriod.value === 'all') return issueData.value.items
  return dimension.value === 'month'
    ? issueData.value.items.filter((it) => it.month === selectedPeriod.value)
    : issueData.value.items.filter((it) => it.cwLabel === selectedPeriod.value)
})
// 进度列表排序：超期最优先、未完成（推进中）居中、已完成置底；同状态保持原有顺序
const PROGRESS_STATUS_ORDER = { overdue: 0, doing: 1, done: 2 }
const sortedPeriodItems = computed(() => [...periodItems.value].sort((a, b) =>
  (PROGRESS_STATUS_ORDER[a.status] ?? 1) - (PROGRESS_STATUS_ORDER[b.status] ?? 1)))

const periodStats = computed(() => {
  const list = periodItems.value
  const done = list.filter((i) => i.status === 'done').length
  const doing = list.filter((i) => i.status === 'doing').length
  const overdue = list.filter((i) => i.status === 'overdue').length
  return { count: list.length, done, doing, overdue, rate: list.length ? Math.round(done / list.length * 100) : 0 }
})
const periodTypeDist = computed(() => {
  const dist = {}
  periodItems.value.forEach((it) => { dist[it.type] = (dist[it.type] || 0) + 1 })
  return Object.entries(dist).map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
})
const periodMainType = computed(() => periodTypeDist.value[0] || null)

/* ============ KPI 联动：按当前选中的周/月周期取累计快照 ============ */
// 源数据逐周累加，按维度展开后周度=该周快照、月度=该月最后一个快照（月末累计）
const allPeriodSnapshots = computed(() => {
  const snapshots = closeData.value?.trendWeeks || []
  if (!snapshots.length) return []
  if (dimension.value === 'month') {
    const byMonth = new Map()
    snapshots.forEach(s => {
      const key = weekToMonth(s.weekKey || s.label)
      if (key) byMonth.set(key, { ...s, label: key })
    })
    return [...byMonth.keys()].sort().map(key => byMonth.get(key))
  }
  return snapshots.map(s => ({ ...s }))
})

const kpiSnapshot = computed(() => {
  const list = allPeriodSnapshots.value
  if (!list.length) return null
  const found = list.findIndex(p => p.label === periodLabel.value)
  const idx = found >= 0 ? found : list.length - 1
  const point = list[idx]
  const dataPeriod = point.label
  const dataMismatch = found < 0 && periodLabel.value !== allLabel.value

  // 连续按期闭环：从当前周期往前数闭环率 100% 的连续周期
  let consecutive = 0
  for (let i = idx; i >= 0; i--) {
    if (Number(list[i].rate) >= 100) consecutive++
    else break
  }
  const startLabel = consecutive ? list[idx - consecutive + 1].label : dataPeriod
  const periodUnit = dimension.value === 'month' ? '月' : '周'

  // 涉及范围：按对应周期各车间累计快照中总数>0 的车间动态统计
  const wsTrend = closeData.value?.workshopTrend || {}
  const activeWs = Object.entries(wsTrend).filter(([, rows]) => {
    const hit = dimension.value === 'month'
      ? rows.filter(r => weekToMonth(r.weekKey || r.label) === dataPeriod).pop()
      : rows.find(r => (r.weekKey || r.label) === dataPeriod)
    return Number(hit?.total) > 0
  }).map(([key]) => key)
  const due = Number(point.due) || 0
  const actual = Number(point.actual) || 0
  return {
    ...point,
    dataPeriod,
    dataMismatch,
    consecutive,
    periodUnit,
    range: `${startLabel}—${dataPeriod}`,
    consecutiveText: consecutive > 0
      ? `${startLabel}—${dataPeriod} 连续${consecutive}${periodUnit}`
      : `${dataPeriod} 未连续达标`,
    rate: Math.round(Number(point.rate) || 0),
    due,
    actual,
    overdue: Math.max(0, due - actual),
    scope: {
      workshopCount: activeWs.length,
      lineCount: activeWs.length,
      text: activeWs.join('/') || '—',
    },
  }
})

// KPI 卡片配置（复用 StatCard kpi-top 主题）
const kpiCards = computed(() => {
  const s = kpiSnapshot.value
  if (!closeData.value || !s) return []
  const word = dimension.value === 'month' ? '本月' : '本周'
  const mismatch = s.dataMismatch ? `（数据截至 ${s.dataPeriod}）` : ''
  return [
    {
      status: 'success', title: '连续按期闭环率',
      sub: `${s.consecutiveText}${mismatch}`,
      value: s.rate, unit: '%', countUp: true,
    },
    {
      status: 'primary', title: '累计闭环重大异常',
      sub: `${s.dataPeriod} · 到期关闭=实际关闭`,
      value: s.actual, unit: '件', countUp: true,
    },
    {
      status: 'warning', title: `${word}新增大异常`,
      sub: `${periodLabel.value} 新增`,
      value: periodStats.value.count, unit: '件', countUp: true,
    },
    {
      status: 'cyan', title: '超期未闭环',
      sub: periodStats.value.overdue === 0 ? '全部按期关闭' : `${periodStats.value.overdue}件超期`,
      value: periodStats.value.overdue, unit: '件', countUp: true,
    },
    {
      status: 'purple', title: '涉及范围',
      sub: `${s.scope.workshopCount} 车间 · ${s.scope.lineCount} 线体`,
      value: s.scope.text, countUp: false,
    },
  ]
})

const updateTime = computed(() => {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getMonth() + 1}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
})

const summaryText = computed(() => {
  if (!closeData.value || !issueData.value) return ''
  const i = issueData.value
  const s = kpiSnapshot.value
  const m6New = periodItems.value.filter((x) => x.workshop === 'M6').length
  const m6NewRatio = periodStats.value.count ? Math.round(m6New / periodStats.value.count * 100) : 0
  const typeDist = {}
  periodItems.value.forEach((it) => { typeDist[it.type] = (typeDist[it.type] || 0) + 1 })
  const topType = Object.entries(typeDist).sort((a, b) => b[1] - a[1])[0]
  const typeStr = topType ? `${topType[0]}${topType[1]}件` : '—'
  const leakOutCount = periodItems.value.filter((it) => String(it.leakOut).includes('是')).length
  const conclusion = leakOutCount === 0 ? '所有异常均制定永久对策，无流出风险' : `存在 ${leakOutCount} 项流出风险，需重点跟踪闭环`
  const headline = s && s.consecutive > 0
    ? `连续${s.consecutive}${s.periodUnit}实现100%按期闭环`
    : `${s ? s.dataPeriod : ''}按期闭环率${s ? s.rate : 0}%`
  const overdueText = s && s.overdue === 0 ? '零超期' : `超期${s ? s.overdue : 0}件`
  return `<strong>${escapeHtml(headline)}</strong>，${s ? escapeHtml(s.dataPeriod) : ''}累计关闭${escapeHtml(s ? s.actual : 0)}件${escapeHtml(overdueText)}；${escapeHtml(periodWord.value)}新增${escapeHtml(periodStats.value.count)}件，${m6New ? `M6车间${m6New}件（${m6NewRatio}%），` : ''}异常类型集中在${escapeHtml(typeStr)}；${escapeHtml(conclusion)}。`
})

// 摘要标签（交给 SummaryBar 内的 StatusTag 渲染）
const summaryTags = computed(() => {
  const base = { type: 'info', effect: 'plain', size: 'small' }
  const s = kpiSnapshot.value
  const tags = [{ ...base, text: s ? `${s.rate}%按期闭环` : '100%按期闭环' }]
  if (s && s.overdue === 0) tags.push({ ...base, text: '零超期' })
  if (issueData.value?.facts.permanentRate === 100) tags.push({ ...base, text: '永久对策全覆盖' })
  if (issueData.value?.facts.leakOutCount === 0) tags.push({ ...base, text: '零流出' })
  return tags
})

const facts = computed(() => {
  if (!closeData.value || !issueData.value) return []
  const i = issueData.value
  const s = kpiSnapshot.value
  const m6Rows = closeData.value?.workshopTrend?.M6 || []
  const m6Snapshot = dimension.value === 'month'
    ? m6Rows.filter(r => weekToMonth(r.weekKey || r.label) === s?.dataPeriod).pop()
    : m6Rows.find(r => (r.weekKey || r.label) === s?.dataPeriod)
  const m6Actual = Number(m6Snapshot?.actual) || 0
  const m6Ratio = s?.actual ? Math.round(m6Actual / s.actual * 100) : 0
  const m6New = periodItems.value.filter((x) => x.workshop === 'M6').length
  const m6NewRatio = periodStats.value.count ? Math.round(m6New / periodStats.value.count * 100) : 0
  // 业务字段统一转义后再拼进模板，避免 Excel 来源数据注入；<b> 等安全标签由 sanitizeHtml 白名单保留
  const safe = (v) => escapeHtml(v == null ? '' : v)
  const typeDist = {}
  periodItems.value.forEach((it) => { typeDist[it.type] = (typeDist[it.type] || 0) + 1 })
  const typeText = Object.entries(typeDist).sort((a, b) => b[1] - a[1])
    .map(([name, count]) => `${safe(name)}${safe(count)}件`).join('、') || '—'
  // 结论由数据实时推导，避免数据变化后文案与事实矛盾
  const f = i.facts || {}
  const permanentRate = typeof f.permanentRate === 'number' ? f.permanentRate : 0
  const leakOutCount = periodItems.value.filter((it) => String(it.leakOut).includes('是')).length
  const permanentText = permanentRate === 100
    ? '所有异常均制定防错措施，含SOP更新、程序优化、标识区分'
    : `永久对策覆盖 ${permanentRate}%（${f.permanentCovered ?? 0}/${f.total ?? 0}），仍有 ${100 - permanentRate}% 待完善`
  const leakOutText = leakOutCount === 0
    ? '所有异常均在厂内检出，未发生客户端流出事故'
    : `本期 ${leakOutCount} 项存在流出风险，需重点跟踪`
  const firstFact = s && s.consecutive > 0
    ? `<b>连续${safe(s.consecutive)}${safe(s.periodUnit)}100%闭环：</b>${safe(s.range)}到期${safe(s.due)}件，实际关闭${safe(s.actual)}件，${s.overdue === 0 ? '零超期' : `超期${safe(s.overdue)}件`}`
    : `<b>${safe(s ? s.dataPeriod : '')}按期闭环：</b>按期闭环率${safe(s ? s.rate : 0)}%，到期${safe(s ? s.due : 0)}件，实际关闭${safe(s ? s.actual : 0)}件`
  return [
    { color: 'var(--color-success)', text: firstFact },
    { color: 'var(--color-warning)', text: `<b>M6为重点车间：</b>${safe(s ? s.dataPeriod : '')}累计${m6Actual}件占${m6Ratio}%，${safe(periodWord.value)}${m6New}件占新增${m6NewRatio}%` },
    { color: 'var(--color-primary)', text: `<b>异常类型集中：</b>${typeText}` },
    { color: 'var(--color-accent)', text: `<b>永久对策${permanentRate}%覆盖：</b>${permanentText}` },
    { color: 'var(--chart-text-muted)', text: `<b>${leakOutCount === 0 ? '零流出' : leakOutCount + '项流出风险'}：</b>${leakOutText}` },
  ].map(f => ({ ...f, text: sanitizeHtml(f.text) }))
})

// ========== 累计闭环趋势：X 轴周/月，每周期三根堆积柱（往期累计 + 本期新增） ==========
// 源数据「总数 / 到期 / 实际」均为逐周累加的累计数，本身即堆积数据。
// 每个周期下：柱高 = 该周期累计值，底部段 = 上期累计，顶部亮色段 = 本期新增。
// 周度按周展示；月度按 ISO 周归月（取每月最后一个快照），周/月切换只改变周期粒度。
const CLOSE_FIELDS = [
  { key: 'total', label: '总数', color: 'var(--color-primary)' },
  { key: 'due', label: '到期闭环数量', color: 'var(--color-warning)' },
  { key: 'actual', label: '实际关闭数量', color: 'var(--color-success)' },
]
// 周期少一些 + 柱体加宽/拉开间距，避免窄卡里 7 周期显得局促
const TREND_PERIOD_LIMIT = 5
const TREND_BAR_STYLE = { barWidth: 24, barGap: '60%', barCategoryGap: '25%' }

function buildCloseTrend(snapshots, dimension) {
  if (!snapshots?.length) return { points: [], latest: null }
  let points
  if (dimension === 'month') {
    const byMonth = new Map()
    snapshots.forEach(s => {
      const key = weekToMonth(s.weekKey || s.label)
      if (key) byMonth.set(key, s) // 同月取最后一个快照（月末累计）
    })
    // 展开快照后再覆盖 label，避免快照自身的周主键把月份标签冲掉
    points = [...byMonth.keys()].sort().map(key => ({ ...byMonth.get(key), label: key }))
  } else {
    points = snapshots.map(s => ({ label: s.label, ...s }))
  }
  points = points.slice(-TREND_PERIOD_LIMIT)
  const rows = points.map((p, i) => {
    const prev = i ? points[i - 1] : null
    const row = { label: p.label, shortLabel: weekShortLabel(p.weekKey || p.label), rate: Math.round(Number(p.rate) || 0) }
    CLOSE_FIELDS.forEach(f => {
      const cumulative = Number(p[f.key]) || 0
      const base = prev ? Number(prev[f.key]) || 0 : 0
      row[f.key] = {
        cumulative,
        base,
        increment: Math.max(0, cumulative - base),
      }
    })
    return row
  })
  return { points: rows, latest: rows[rows.length - 1] || null }
}

const closeTrend = computed(() => buildCloseTrend(closeData.value?.trendWeeks || [], dimension.value))

const trendChartOption = computed(() => {
  const { points } = closeTrend.value
  if (!points.length) return {}
  const labelColor = { total: chartC.primary, due: chartC.warning, actual: chartC.success }
  // 件数轴不必从 0 开始：以最小累计值为基准下探 15%，去掉底部大片空白
  const cumulatives = points.flatMap(r => CLOSE_FIELDS.map(f => r[f.key].cumulative))
  const minCumulative = Math.min(...cumulatives)
  const axisMin = minCumulative > 20 ? Math.floor(minCumulative * 0.85) : 0
  const series = []
  CLOSE_FIELDS.forEach((f) => {
    // 底部：上期累计（浅色底段）；首周期 base=0，整根柱即本期新增
    series.push({
      name: `__base_${f.key}`,
      type: 'bar', stack: f.key, ...TREND_BAR_STYLE,
      data: points.map(r => r[f.key].base),
      itemStyle: {
        color: `color-mix(in srgb, ${f.color} 24%, var(--color-bg-card))`,
        borderRadius: [0, 0, 0, 0],
      },
      emphasis: { focus: 'series' },
      silent: true,
    })
    // 顶部：本期新增（亮色）
    // 周期减到 5 个并加宽柱体、拉大柱间距后，三组 +N 直接标在各自柱顶：
    // 相邻柱中心约 38px，三位数标注也不会横向碰撞；颜色与三柱一一对应。
    series.push({
      name: f.label,
      type: 'bar', stack: f.key, ...TREND_BAR_STYLE,
      data: points.map(r => r[f.key].increment),
      itemStyle: { color: f.color, borderRadius: [3, 3, 0, 0] },
      emphasis: { focus: 'series' },
      label: {
        show: true, position: 'top', distance: 6,
        color: labelColor[f.key], fontSize: 11, fontWeight: 700,
        formatter: p => {
          const inc = points[p.dataIndex]?.[f.key]?.increment ?? 0
          return inc > 0 ? `+${inc}` : String(inc)
        },
      },
    })
  })
  // 100% 参考底线（右轴，百分比）
  series.push({
    type: 'line', data: points.map(() => 100), yAxisIndex: 1,
    lineStyle: { opacity: 0 }, symbol: 'none',
    areaStyle: { color: 'color-mix(in srgb, var(--color-success) 5%, transparent)' },
    z: 1, tooltip: { show: false }, silent: true,
  })
  // 按期闭环率折线（右轴，百分比），恢复原有闭环率展示
  series.push({
    name: '按期闭环率', type: 'line', yAxisIndex: 1, smooth: true,
    symbol: 'circle', symbolSize: 7,
    data: points.map(r => r.rate),
    lineStyle: { color: chartC.danger, width: 2.5, type: 'dashed' },
    itemStyle: {
      color: chartC.danger, borderWidth: 2, borderColor: 'var(--color-bg-card)',
      shadowColor: 'color-mix(in srgb, var(--color-danger) 40%, transparent)', shadowBlur: 6,
    },
    label: {
      show: true, position: 'top', color: chartC.danger, fontSize: 10, fontWeight: 700,
      // 100% 满值标签与顶部图例干涉（右轴刻度与 tooltip 已体现），非满值保留标签
      formatter: p => (p.value != null && p.value < 100) ? `${p.value}%` : '', offsetY: -4,
    },
    // 折线百分比标签同样参与全局避让，避免与柱顶 +N 标签重叠
    labelLayout: { moveOverlap: 'shiftY', hideOverlap: false },
    z: 6,
  })
  return {
    animation: true,
    animationDuration: 1000,
    animationEasing: 'cubicOut',
    tooltip: tooltipStyle({
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: 'color-mix(in srgb, var(--color-primary) 8%, transparent)' } },
      formatter: (params) => {
        const row = points[params[0]?.dataIndex ?? 0]
        if (!row) return ''
        let html = `<div style="font-weight:700;margin-bottom:6px;color:var(--color-text-primary);font-size:13px">${row.label}</div>`
        CLOSE_FIELDS.forEach(f => {
          const d = row[f.key]
          html += `<div style="display:flex;align-items:center;gap:6px;margin:3px 0">
            <span style="width:8px;height:8px;border-radius:2px;background:${f.color};display:inline-block"></span>
            <span style="color:var(--color-text-secondary)">${f.label}</span>
            <span style="margin-left:auto;font-weight:600;color:var(--color-text-primary)">累计 ${d.cumulative} · 本期 +${d.increment}</span>
          </div>`
        })
        html += `<div style="display:flex;align-items:center;gap:6px;margin:6px 0 2px;padding-top:5px;border-top:1px solid var(--chart-split-line)">
          <span style="width:8px;height:8px;border-radius:2px;background:${chartC.danger};display:inline-block"></span>
          <span style="color:var(--color-text-secondary)">按期闭环率</span>
          <span style="margin-left:auto;font-weight:600;color:var(--color-text-primary)">${row.rate}%</span>
        </div>`
        return html
      },
    }),
    legend: legendStyle({ top: 0, left: 'center', data: [...CLOSE_FIELDS.map(f => f.label), '按期闭环率'] }),
    grid: gridStyle({ top: 48, right: 28, bottom: 4, left: 8, containLabel: true }),
    xAxis: {
      type: 'category', data: points.map(p => p.shortLabel || p.label), ...axisStyle(),
      axisLabel: { color: chartC.textMuted, fontSize: 10, interval: 0 },
    },
    yAxis: [
      valueAxisStyle({
        type: 'value', name: '件', min: axisMin, minInterval: 1,
        nameTextStyle: { color: chartC.textMuted, fontSize: 10 },
      }),
      valueAxisStyle({
        type: 'value', name: '%', min: 0, max: 100, interval: 25,
        nameTextStyle: { color: chartC.textMuted, fontSize: 10 },
        axisLabel: { color: chartC.textMuted, fontSize: 10, formatter: '{value}%' },
        splitLine: { show: false },
      }),
    ],
    series,
  }
})

const typePieOption = computed(() => {
  if (!issueData.value) return {}
  const data = periodTypeDist.value
  // 按类型固定颜色
  // 按类型固定颜色（全部语义变量，随主题联动；color-mix 由 resolveCssVars 统一求值）
  const colorMap = { '装配类': ['color-mix(in srgb, var(--color-warning) 45%, #ffffff)', 'var(--color-warning)'], '焊接类': ['color-mix(in srgb, var(--color-primary) 45%, #ffffff)', 'var(--color-primary)'], '测试类': ['color-mix(in srgb, var(--color-accent) 45%, #ffffff)', 'var(--color-accent)'], '外观类': ['color-mix(in srgb, var(--color-primary-light) 45%, #ffffff)', 'var(--color-primary-light)'], '其他': ['var(--chart-text-muted)', 'var(--color-text-secondary)'] }
  const pieData = data.map(d => {
    const [c1, c2] = colorMap[d.name] || ['var(--color-primary-light)', 'var(--color-primary)']
    return {
      value: d.value, name: d.name,
      itemStyle: {
        color: linearGradient(0, 0, 1, 1, [{ offset: 0, color: c1 }, { offset: 1, color: c2 }]),
        borderRadius: 6, borderColor: 'var(--color-bg-card)', borderWidth: 3,
        shadowColor: c2, shadowBlur: 8,
      },
    }
  })
  const total = periodStats.value.count
  return {
    animation: true, animationDuration: 1000, animationEasing: 'cubicOut',
    tooltip: tooltipStyle({ trigger: 'item', formatter: '{b}<br/>{c}件 ({d}%)' }),
    series: [
      {
        type: 'pie', radius: ['50%', '72%'], center: ['42%', '55%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 6, borderColor: 'var(--color-bg-card)', borderWidth: 3 },
        label: {
          show: true, position: 'outside',
          formatter: p => [`{name|${p.name}}{val|${p.value}件}`, `{pct|${p.percent}%}`].join('\n'),
          rich: {
            name: { fontSize: 12, color: 'var(--color-text-primary)', fontWeight: 600, lineHeight: 16 },
            val: { fontSize: 11, color: 'var(--color-text-secondary)', lineHeight: 15 },
            pct: { fontSize: 11, color: 'var(--color-text-primary)', fontWeight: 700 },
          },
        },
        labelLine: { length: 10, length2: 14, lineStyle: { width: 1 } },
        data: pieData,
      },
      // 装饰外圈
      {
        type: 'pie', radius: ['73%', '75%'], center: ['42%', '55%'],
        silent: true, label: { show: false }, labelLine: { show: false },
        data: [{ value: 1, itemStyle: { color: 'color-mix(in srgb, var(--color-primary) 6%, transparent)', borderWidth: 0 } }],
        z: 0,
      },
    ],
    graphic: [
      { type: 'text', left: '36%', top: '46%', style: { text: String(total), fontSize: 28, fontWeight: 800, fill: 'var(--color-text-primary)', textAlign: 'center' } },
      { type: 'text', left: '34%', top: '58%', style: { text: '本周异常', fontSize: 10, fill: 'var(--chart-text-muted)', textAlign: 'center' } },
      { type: 'circle', shape: { cx: 0, cy: 0, r: 42 }, left: 'center', top: 'center', style: { fill: 'none', stroke: 'color-mix(in srgb, var(--color-primary) 6%, transparent)', lineWidth: 1 }, position: ['42%', '55%'] },
    ],
  }
})

// ========== 车间闭环达成：跟随主页周/月维度与选中周期，车间级累计 + 本期新增堆积 ==========
// 源数据 workshopTrend 为各车间逐周累计快照；周度取选中周，月度取选中月的最后快照。
// 每根条 = 上期累计（浅色底段）+ 本期新增（亮色顶段），X 轴件数 / Y 轴车间保持不变。
const workshopStack = computed(() => {
  const raw = closeData.value?.workshopTrend || {}
  const dim = dimension.value
  const sel = selectedPeriod.value
  return Object.fromEntries(Object.entries(raw).map(([key, list]) => {
    let points = list || []
    if (dim === 'month') {
      const byMonth = new Map()
      points.forEach(s => {
        const m = weekToMonth(s.weekKey || s.label)
        if (m) byMonth.set(m, s) // 同月取最后快照（月末累计）
      })
      points = [...byMonth.keys()].sort().map(m => ({ ...byMonth.get(m), label: m }))
    }
    let idx = points.length - 1
    if (sel && sel !== 'all') {
      const target = sel
      const found = points.findIndex(p => (dim === 'month' ? p.label === target : (p.weekKey || p.label) === target))
      if (found >= 0) idx = found
    }
    const cur = points[idx] || {}
    const prev = idx > 0 ? points[idx - 1] : null
    const cumulative = Number(cur.actual) || 0
    const base = Number(prev?.actual) || 0
    const due = Number(cur.due) || 0
    return [key, {
      key,
      name: `${key}集成`,
      cumulative,
      base,
      increment: Math.max(0, cumulative - base),
      due,
      rate: due ? Math.min(100, Math.round(cumulative / due * 100)) : 0,
      periodLabel: cur.label || '',
    }]
  }))
})

const workshopNewTotal = computed(() =>
  Object.values(workshopStack.value).reduce((sum, w) => sum + w.increment, 0))
// 实际取到的快照周期（选中的周/月若无数据时回退到最新快照，此处展示真实口径）
const workshopDataPeriod = computed(() => Object.values(workshopStack.value)[0]?.periodLabel || '')

// 左上「车间分布」：同周期各车间累计关闭件数占比
const workshopPieRows = computed(() =>
  Object.values(workshopStack.value).filter(w => w.cumulative > 0))
const workshopPieOption = computed(() => {
  const rows = workshopPieRows.value
  if (!rows.length) return {}
  const total = rows.reduce((sum, w) => sum + w.cumulative, 0)
  const colors = [chartC.primary, chartC.warning, chartC.success, chartC.accent, chartC.danger, chartC.primaryL]
  const data = rows.map((w, i) => {
    const c = colors[i % colors.length]
    return {
      name: w.name, value: w.cumulative,
      itemStyle: {
        color: linearGradient(0, 0, 1, 1, [
          { offset: 0, color: `color-mix(in srgb, ${c} 55%, #ffffff)` },
          { offset: 1, color: c },
        ]),
        borderRadius: 6, borderColor: 'var(--color-bg-card)', borderWidth: 3,
        shadowColor: c, shadowBlur: 8,
      },
    }
  })
  return {
    animation: true, animationDuration: 1000, animationEasing: 'cubicOut',
    tooltip: tooltipStyle({ trigger: 'item', formatter: '{b}<br/>{c}件 ({d}%)' }),
    // 小车间扇区相邻，外部标签容易挤在一起/被卡片边缘截断；改用右侧图例，信息完整且不遮挡
    legend: {
      orient: 'vertical', right: 8, top: 'center', itemWidth: 10, itemHeight: 10, itemGap: 12,
      icon: 'roundRect',
      textStyle: { color: 'var(--color-text-primary)', fontSize: 11 },
      formatter: (name) => {
        const row = rows.find(w => w.name === name)
        if (!row) return name
        return `${name}  ${row.cumulative}件  ${(row.cumulative / total * 100).toFixed(2)}%`
      },
      data: data.map(d => d.name),
    },
    series: [
      {
        type: 'pie', radius: ['48%', '70%'], center: ['32%', '55%'],
        label: { show: false }, labelLine: { show: false },
        data,
      },
    ],
    graphic: [
      { type: 'text', left: '26%', top: '46%', style: { text: String(total), fontSize: 28, fontWeight: 800, fill: 'var(--color-text-primary)', textAlign: 'center' } },
      { type: 'text', left: '24%', top: '58%', style: { text: '累计关闭', fontSize: 10, fill: 'var(--chart-text-muted)', textAlign: 'center' } },
    ],
  }
})

const workshopBarOption = computed(() => {
  if (!closeData.value) return {}
  const ws = Object.values(workshopStack.value).reverse() // M6..A1
  const names = ws.map(w => w.name)
  // 背景轨按各车间自身累计值绘制，让每条都接近填满，避免小车间条过短、大片留白
  const maxVal = Math.max(20, ...ws.map(w => w.cumulative)) * 1.16
  return {
    animation: true, animationDuration: 1000, animationDelay: idx => idx * 80,
    tooltip: tooltipStyle({
      trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'color-mix(in srgb, var(--color-primary) 4%, transparent)' } },
      formatter: (params) => {
        const w = ws[params[0]?.dataIndex ?? 0]
        if (!w) return ''
        return `<div style="font-weight:600;color:var(--color-text-primary);margin-bottom:4px">${w.name}</div>
          <div>累计关闭 <strong style="color:var(--color-success)">${w.cumulative}件</strong>，本期新增 <strong style="color:var(--color-success)">+${w.increment}件</strong></div>
          <div>达成率 <strong style="color:var(--color-success)">${w.rate}%</strong> · ${w.periodLabel}</div>`
      },
    }),
    grid: { top: 8, right: 92, bottom: 5, left: 58 },
    xAxis: { type: 'value', show: false, max: maxVal },
    yAxis: {
      type: 'category', data: names,
      axisLine: { show: false }, axisTick: { show: false },
      axisLabel: {
        color: 'var(--chart-text)', fontSize: 11, fontWeight: 500, margin: 12,
        formatter: name => `{${name.slice(0, 2).toLowerCase()}|●} ${name}`,
        rich: {
          a1: { color: '#1890ff', fontSize: 12 },
          a2: { color: '#52c41a', fontSize: 12 },
          a3: { color: '#faad14', fontSize: 12 },
          m5: { color: '#722ed1', fontSize: 12 },
          m6: { color: '#f5222d', fontSize: 12 },
        },
      },
    },
    series: [
      // 背景轨：贴合各车间自身累计值，条几乎填满，去掉大片空白
      { type: 'bar', data: ws.map(w => w.cumulative), barWidth: 16, itemStyle: { color: 'color-mix(in srgb, var(--color-primary) 6%, transparent)', borderRadius: 8 }, silent: true, z: 1, barGap: '-100%' },
      // 往期累计（浅蓝底段，与本期新增的绿色形成对比）
      {
        name: '往期累计', type: 'bar', stack: 'wsClose', barWidth: 12, barGap: '-100%',
        data: ws.map(w => w.base), z: 3, silent: true,
        itemStyle: { color: 'color-mix(in srgb, var(--color-primary) 32%, var(--color-bg-card))', borderRadius: [6, 0, 0, 6] },
      },
      // 本期新增（亮绿顶段）
      {
        name: '本期新增', type: 'bar', stack: 'wsClose', barWidth: 12, z: 4,
        data: ws.map(w => w.increment),
        itemStyle: {
          borderRadius: [0, 6, 6, 0],
          color: linearGradient(0, 0, 1, 0, [
            { offset: 0, color: 'var(--color-success)' }, { offset: 0.6, color: 'var(--color-success)' }, { offset: 1, color: 'color-mix(in srgb, var(--color-success) 55%, #ffffff)' }
          ]),
          shadowColor: 'color-mix(in srgb, var(--color-success) 20%, transparent)', shadowBlur: 6, shadowOffsetX: 2,
        },
        label: {
          show: true, position: 'right', distance: 6,
          formatter: (p) => {
            const w = ws[p.dataIndex]
            return `{main|${w.cumulative}件 · ${w.rate}%}{sub|  +${w.increment}}`
          },
          rich: {
            main: { color: 'var(--color-success)', fontSize: 10.5, fontWeight: 700, fontFamily: 'SF Mono, Consolas, monospace' },
            sub: { color: 'var(--color-primary)', fontSize: 10, fontWeight: 700, fontFamily: 'SF Mono, Consolas, monospace' },
          },
        },
      },
    ],
  }
})

// 通用线性渐变构造（避免依赖全局 echarts）
function linearGradient(x0, y0, x2, y2, stops) {
  // ECharts 支持 type/global/colorStops 对象形式
  return { type: 'linear', x: x0, y: y0, x2: x2, y2: y2, colorStops: stops, global: false }
}

function openIssueDetail(it) {
  detailVisible.value = true
}
</script>

<style scoped lang="scss">
.question-screen {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  padding: 0 var(--screen-gutter, 24px) var(--screen-bottom-space, 12px);
  display: flex;
  flex-direction: column;
  // 头部与内容区之间不额外留白，KPI 顶边紧贴头部底边
  gap: 0;
  position: relative;
  overflow: hidden;
  // 原型淡蓝多层渐变背景
  background:
    radial-gradient(ellipse 80% 50% at 20% 10%, color-mix(in srgb, var(--color-primary) 8%, transparent) 0%, transparent 60%),
    radial-gradient(ellipse 60% 40% at 85% 80%, color-mix(in srgb, var(--color-accent) 6%, transparent) 0%, transparent 60%),
    radial-gradient(ellipse 100% 60% at 50% 100%, color-mix(in srgb, var(--color-primary-light) 5%, transparent) 0%, transparent 70%),
    var(--bg-page-gradient);
  color: var(--color-text-primary);

  // 网格纹
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(color-mix(in srgb, var(--color-primary) 3%, transparent) 1px, transparent 1px),
      linear-gradient(90deg, color-mix(in srgb, var(--color-primary) 3%, transparent) 1px, transparent 1px);
    background-size: 48px 48px;
    pointer-events: none;
    z-index: 0;
  }

  // 角落光晕
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background:
      radial-gradient(circle 300px at 0% 0%, color-mix(in srgb, var(--color-primary) 6%, transparent) 0%, transparent 70%),
      radial-gradient(circle 250px at 100% 0%, color-mix(in srgb, var(--color-accent) 5%, transparent) 0%, transparent 70%);
    pointer-events: none;
    z-index: 0;
  }

  >* {
    position: relative;
    z-index: 1;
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

.question-loading,
.question-err {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  color: var(--color-text-secondary);
}

// ============ 顶部标题 ============
.q-header {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 8px 8px;
  flex-shrink: 0;
}

.q-header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.q-title-deco {
  width: 5px;
  height: 38px;
  background: linear-gradient(180deg, var(--color-primary) 0%, var(--color-accent) 50%, var(--color-primary-light) 100%);
  border-radius: 3px;
  box-shadow: 0 0 12px color-mix(in srgb, var(--color-primary) 40%, transparent);
  position: relative;

  &::after {
    content: '';
    position: absolute;
    left: -3px;
    top: 50%;
    transform: translateY(-50%);
    width: 2px;
    height: 20px;
    background: color-mix(in srgb, var(--color-primary) 30%, transparent);
    border-radius: 1px;
  }
}

.q-title-group h1.q-title {
  margin: 0;
  font-size: 26px;
  font-weight: 800;
  letter-spacing: 1px;
  background: linear-gradient(135deg, var(--color-primary-dark) 0%, var(--color-primary-dark) 35%, var(--color-primary) 65%, var(--color-primary) 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  line-height: 1.2;
}

.q-title-sub {
  font-size: 11px;
  color: var(--color-text-secondary);
  margin-top: 2px;
  letter-spacing: 0.5px;
}

.q-title-divider {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--color-primary) 20%, transparent) 20%, color-mix(in srgb, var(--color-accent) 15%, transparent) 80%, transparent 100%);
}

.q-header-right {
  display: flex;
  align-items: center;
  gap: 16px;
}

.q-stat-cycle {
  text-align: right;
}

.q-cycle-label {
  font-size: 11px;
  color: var(--chart-text-muted);
}

.q-cycle-value {
  font-size: 13px;
  color: var(--color-primary-dark);
  font-weight: 600;
  margin-top: 1px;
}

.q-cycle-update {
  font-size: 10px;
  color: var(--chart-text-muted);
  margin-top: 1px;
}

.q-header-btns {
  display: flex;
  gap: 8px;
}


// ============ KPI 行：布局（宽度自适应 / 均分 / 约束）由 StatCardRow 统一承担 ============
.q-kpi-row {
  flex-shrink: 0;
  height: var(--kpi-row-height, 96px);
  margin-bottom: 0;
}

.q-kpi-row .q-kpi {
  height: 100%;
  background: var(--color-bg-card);
  border-color: color-mix(in srgb, var(--color-primary) 12%, transparent);
  border-radius: 12px;

  &:hover {
    transform: translateY(-2px);
    box-shadow: 0 8px 24px color-mix(in srgb, var(--color-primary) 10%, transparent), 0 2px 6px color-mix(in srgb, var(--color-primary) 6%, transparent);
  }
}

// ============ 摘要横幅（复用 SummaryBar，仅压缩内边距与字号） ============
.question-screen>.q-banner {
  // 统一结论栏高度与间距，移除页面私有压缩样式
  margin-top: var(--screen-section-gap, 12px);
  border-radius: 12px;
}

// ============ 主体网格 ============
.q-main-grid {
  flex: 1;
  min-height: 0;
  margin-top: var(--screen-section-gap, 12px);
  display: grid;
  // 中列/上行放大给累计闭环趋势：宽高均约 +30%，其余卡片等比收缩
  grid-template-columns: 1fr 1.87fr 1fr;
  grid-template-rows: 1.86fr 1fr;
  gap: 12px;
}

// 面板容器视觉沿用页面淡蓝风格，结构由 ScreenCard 提供
.q-main-grid .q-panel {
  min-width: 0;
  padding: 12px 16px 10px;
  background: var(--color-bg-card);
  border-color: color-mix(in srgb, var(--color-primary) 10%, transparent);
  border-radius: 12px;
  box-shadow: var(--shadow-card);

  &:hover {
    box-shadow: var(--shadow-hover);
  }

  :deep(.screen-card__header) {
    margin-bottom: 6px;
  }
}

.q-main-grid .q-panel-highlight {
  border-color: color-mix(in srgb, var(--color-success) 25%, transparent);
}

.q-panel-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.q-panel-sub {
  font-size: 11px;
  color: var(--chart-text-muted);
  font-weight: 400;
}

.ws-data-period {
  color: var(--color-warning);
  font-weight: 600;
}

.ws-legend {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 10px;
  white-space: nowrap;

  &__base,
  &__new {
    width: 9px;
    height: 9px;
    border-radius: 2px;
    display: inline-block;
  }

  &__base {
    background: color-mix(in srgb, var(--color-primary) 32%, var(--color-bg-card));
    border: 1px solid color-mix(in srgb, var(--color-primary) 45%, transparent);
  }

  &__new {
    background: var(--color-success);
    box-shadow: 0 0 4px color-mix(in srgb, var(--color-success) 40%, transparent);
  }
}

.q-chart {
  flex: 1;
  min-height: 0;
  position: relative;
  z-index: 1;
}

// 关键事实列表
.q-facts {
  flex: 1;
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
  position: relative;
  z-index: 1;
  overflow: hidden;

  li {
    display: flex;
    gap: 8px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--color-text-secondary);
  }

  b {
    color: var(--color-text-primary);
    font-weight: 600;
  }
}

.q-fdot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  margin-top: 5px;
  flex-shrink: 0;
  position: relative;

  &::after {
    content: '';
    position: absolute;
    inset: -3px;
    border-radius: 50%;
    border: 1px solid currentColor;
    opacity: 0.3;
  }
}

// 进度面板高亮（点击查看明细时）
.q-main-grid .q-panel-progress--hl {
  border-color: color-mix(in srgb, var(--color-primary) 35%, transparent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 10%, transparent), 0 8px 24px color-mix(in srgb, var(--color-primary) 12%, transparent);
}

// 入场动画（作用于组件外层容器）
.q-kpi-row .q-kpi,
.question-screen>.q-banner,
.q-main-grid .q-panel {
  opacity: 0;
  transform: translateY(10px);
  animation: fadeInUp 0.6s cubic-bezier(0.4, 0, 0.2, 1) forwards;
}

.q-kpi-row .q-kpi:nth-child(1) {
  animation-delay: 0.05s;
}

.q-kpi-row .q-kpi:nth-child(2) {
  animation-delay: 0.1s;
}

.q-kpi-row .q-kpi:nth-child(3) {
  animation-delay: 0.15s;
}

.q-kpi-row .q-kpi:nth-child(4) {
  animation-delay: 0.2s;
}

.q-kpi-row .q-kpi:nth-child(5) {
  animation-delay: 0.25s;
}

.question-screen>.q-banner {
  animation-delay: 0.3s;
}

.q-main-grid .q-panel:nth-child(1) {
  animation-delay: 0.35s;
}

.q-main-grid .q-panel:nth-child(2) {
  animation-delay: 0.4s;
}

.q-main-grid .q-panel:nth-child(3) {
  animation-delay: 0.45s;
}

.q-main-grid .q-panel:nth-child(4) {
  animation-delay: 0.5s;
}

.q-main-grid .q-panel:nth-child(5) {
  animation-delay: 0.55s;
}

.q-main-grid .q-panel:nth-child(6) {
  animation-delay: 0.6s;
}

@keyframes fadeInUp {
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>

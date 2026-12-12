<template>
  <div class="home-screen pack-screen">
    <ScreenHeader title="PACK客户质量表现" subtitle="" />

    <DataState :loading="loading" :error="loadError" retry @retry="load">
      <PackMainTabs
        :tabs="MAIN_TABS"
        :active="mainTab"
        :rotating="rotateOn"
        @select="selectTab"
        @toggle-rotate="toggleRotate"
      />

      <div class="pack-content">
        <PackOverviewPanel
          v-if="mainTab === 'overview'"
          :kpis="overviewKpis"
          :cards="overviewCards"
          :active-client="activeClient"
          :trend-option="overviewTrendOption"
          :radar-option="overviewRadarOption"
          @jump="jumpToDetail"
        />

        <PackDetailPanel
          v-if="mainTab === 'detail'"
          :clients="clientTabs"
          :active-client="activeClient"
          :window-tabs="WINDOW_TABS"
          :time-window="timeWindow"
          :current-customer="currentCustomer"
          :current-risk="currentRisk"
          :current-a="currentA"
          :current-a-charts="currentACharts"
          :current-a-weeks="currentAWeeks"
          :current-a-rows="currentARows"
          :current-conclusion="currentConclusion"
          :m6="m6"
          :m6-risk="m6Risk"
          :m6-chart-option="m6ChartOption"
          :m6-table-headers="m6TableHeaders"
          :m6-table-rows="m6TableRows"
          :m6-peak-delivery="m6PeakDelivery"
          :m6-conclusion="m6Conclusion"
          :a-table="aTable"
          :m6-table="m6Table"
          @select-client="selectClient"
          @select-window="selectWindow"
          @table-open-change="tableOpen = $event"
        />

        <PackIssuesPanel
          v-if="mainTab === 'issues'"
          :issues="issueItems"
          :concludes="concludeItems"
          :suggestions="suggestions"
          :issue-type-option="issueTypeOption"
          :risk-score-option="riskScoreOption"
          @locate="locateIssue"
        />
      </div>
    </DataState>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import DataState from '@/components/common/DataState.vue'
import ScreenHeader from '@/components/layout/ScreenHeader.vue'
import { useCarousel } from '@/composables/useCarousel.js'
import { useTimeWindow } from '@/composables/useTimeWindow.js'
import { useMarkPointLink } from '@/composables/useMarkPointLink.js'
import { usePageOverflowGuard } from '@/composables/usePageOverflowGuard.js'
import { fmtNum } from '@/utils/packRiskRules.js'
import PackMainTabs from './components/PackMainTabs.vue'
import PackOverviewPanel from './components/PackOverviewPanel.vue'
import PackDetailPanel from './components/PackDetailPanel.vue'
import PackIssuesPanel from './components/PackIssuesPanel.vue'
import { usePackData } from './composables/usePackData.js'
import { usePackOverview } from './composables/usePackOverview.js'
import { usePackDetail } from './composables/usePackDetail.js'
import { usePackIssues } from './composables/usePackIssues.js'

const MAIN_TABS = [
  { key: 'overview', label: '总览仪表盘', icon: '📊' },
  { key: 'detail',   label: '客户详情分析', icon: '📈' },
  { key: 'issues',   label: '问题与偏差分析', icon: '⚠️' },
]
const mainTab = ref('overview')

/* ========== 数据层：加载 + 风险引擎 ========== */
const {
  loading,
  loadError,
  load,
  packData,
  activeClient,
  a1,
  a2,
    a3,
    m5,
    m6,
    currentCustomer,
    currentA,
    clientTabs,
    insight,
    riskOf,
    currentRisk
  } = usePackData()

/* ========== 时间窗口 / 投屏轮播 / 问题联动高亮（公共 composables） ========== */
const { timeWindow, WINDOW_TABS, windowLabels } = useTimeWindow()
/** 详细数据表弹窗打开期间暂停轮播，避免客户被切走导致表格内容跳变 */
const tableOpen = ref(false)

/** 投屏轮播：总览 → 客户详情（逐客户）→ 问题分析 循环，手动操作自动重新计时 */
function rotateTick() {
  if (tableOpen.value) return // 弹窗查看期间不换页/不换客户
  if (mainTab.value === 'detail') {
    // 详情 Tab：逐客户轮换，轮完进入问题分析
    const tabs = clientTabs.value
    const idx = tabs.findIndex(t => t.key === activeClient.value)
    if (idx >= tabs.length - 1) mainTab.value = 'issues'
    else activeClient.value = tabs[idx + 1].key
  } else if (mainTab.value === 'overview') {
    mainTab.value = 'detail'
  } else {
    // 问题分析 → 总览，并重置客户游标，保证下一轮从第一个客户开始
    mainTab.value = 'overview'
    if (clientTabs.value.length) activeClient.value = clientTabs.value[0].key
  }
}
const { on: rotateOn, toggle: toggleRotate, touch: touchRotate } =
  useCarousel({ interval: 12000, tick: rotateTick })

/** 问题联动高亮：{ custKey, periodKey, week } → 详情图表 markPoint 定位超标点 */
const { set: setHighlight, clear: clearHighlight, markOf: _markOf } = useMarkPointLink()
/** Pack 便捷封装：pin 数值统一走 fmtNum */
function highlightMark(custKey, periodKey, labels, values) {
  return _markOf(custKey, periodKey, labels, values, { fmt: fmtNum })
}

// dev 模式下守卫 1080 一屏约束
usePageOverflowGuard()

/* ========== 总览 / 详情 / 问题分析（视图逻辑按域拆分） ========== */
const { overviewKpis, overviewCards, overviewTrendOption, overviewRadarOption } =
  usePackOverview({ packData, insight, a1, a2, a3, m5, m6, riskOf })

const {
  currentAWeeks,
  currentARows,
  currentACharts,
  m5ChartOption,
  m5Rows,
  m6ChartOption,
  m6TableHeaders,
  m6TableRows,
  m6PeakDelivery,
  aTable,
  m6Table
} = usePackDetail({ m5, m6, currentA, timeWindow, windowLabels, highlightMark })

const {
  issueItems,
  concludeItems,
  suggestions,
  m5Conclusion,
  m6Conclusion,
  issueTypeOption,
  riskScoreOption
} = usePackIssues({ insight, m5, m6 })

const m5Risk = computed(() => riskOf('M5'))
const m6Risk = computed(() => riskOf('M6'))

/** 当前客户结论（覆盖 A型/M5/新增 sheet），由数据驱动的 concludeItems 推导 */
const currentConclusion = computed(() => {
  const name = currentCustomer.value?.meta?.name
  if (!name) return ''
  return concludeItems.value.find(x => x.name === name)?.text || '整体达标'
})

/* ========== 交互：Tab/客户/窗口切换（手动操作时轮播重新计时） ========== */
function selectTab(key) { mainTab.value = key; touchRotate() }
function selectClient(key) { activeClient.value = key; clearHighlight(); touchRotate() }
function selectWindow(key) { timeWindow.value = key; touchRotate() }
function jumpToDetail(clientKey) {
  activeClient.value = clientKey
  mainTab.value = 'detail'
  touchRotate()
}

/** 点击问题条目 → 跳转对应客户详情，并 markPoint 高亮该周期峰值点 */
function locateIssue(it) {
  if (!it.custKey) return
  setHighlight({ custKey: it.custKey, periodKey: it.periodKey, week: it.week || it.period })
  jumpToDetail(it.custKey)
}
</script>

<style lang="scss" src="./pack.scss"></style>

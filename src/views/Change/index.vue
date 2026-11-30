<template>
  <div v-if="loading" class="change-screen change-loading">数据加载中...</div>
  <div v-else-if="error" class="change-screen change-err">数据加载失败：{{ error }}</div>

  <div v-else class="change-screen">
    <ScreenHeader title="体系变更管理">
      <template #right>
        <button class="detail-btn" @click="detailVisible = true">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round"
                  d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/>
          </svg>
          查看变更明细
        </button>
      </template>
    </ScreenHeader>

    <!-- KPI 行 -->
    <StatCardRow class="chg-kpi-row" :gap="16" :min-card-width="200" :max-card-width="460">
      <StatCard v-for="(k, i) in kpiCards" :key="k.title" class="chg-kpi" theme="kpi-top" :status="k.status"
        :title="k.title" :sub-title="k.sub" :value="k.value" :unit="k.unit" :count-up="k.countUp" :fit-value="false"
        animated :animation-delay="i * 80" />
    </StatCardRow>

    <!-- 摘要横幅 -->
    <SummaryBar class="chg-banner" type="primary" icon="check" :content="summaryText" :tags="summaryTags" />

    <!-- 主体网格 -->
    <div class="chg-main-grid">
      <!-- 各车间变更数量 -->
      <ScreenCard class="chg-panel" :show-corners="false">
        <template #title><div class="chg-panel-title">各车间变更数量</div></template>
        <template #subTitle><div class="chg-panel-sub">{{ latestWeekLabel }} 变更次数对比</div></template>
        <template #extra>
          <StatusTag type="info" effect="light" size="small" :text="`${kpi.topFactory?.name || '—'} 最多`" />
        </template>
        <div class="chg-chart"><BaseChart :option="factoryBarOption" /></div>
      </ScreenCard>

      <!-- 周度变更趋势 -->
      <ScreenCard class="chg-panel chg-panel-trend" :show-corners="false">
        <template #title><div class="chg-panel-title">周度变更趋势</div></template>
        <template #subTitle><div class="chg-panel-sub">各工厂变更次数堆叠对比</div></template>
        <template #extra>
          <StatusTag type="success" effect="light" size="small" :text="`近${weekTrend.length}周连续闭环`" />
        </template>
        <div class="chg-chart"><BaseChart :option="weekTrendOption" /></div>
      </ScreenCard>

      <!-- 变更类型分布 -->
      <ScreenCard class="chg-panel" :show-corners="false">
        <template #title><div class="chg-panel-title">变更类型分布</div></template>
        <template #subTitle><div class="chg-panel-sub">{{ latestWeekLabel }} 4M 变更分类占比</div></template>
        <template #extra>
          <StatusTag v-if="kpi.topType" type="warning" effect="light" size="small"
            :text="`${kpi.topType.name} ${Math.round((kpi.topType.count / kpi.latestTotal) * 100)}%`" />
        </template>
        <div class="chg-chart"><BaseChart :option="typePieOption" /></div>
      </ScreenCard>

      <!-- 各车间变更摘要 -->
      <ScreenCard class="chg-panel chg-panel-summary" :show-corners="false">
        <template #title><div class="chg-panel-title">各车间变更摘要</div></template>
        <template #subTitle><div class="chg-panel-sub">变更数量与核心内容</div></template>
        <template #extra>
          <StatusTag type="info" effect="light" size="small" text="全部完成" />
        </template>
        <div class="chg-summary-wrap">
          <table class="chg-summary">
            <thead>
              <tr><th class="col-name">车间</th><th class="col-num">变更数</th><th class="col-text">核心变更内容</th></tr>
            </thead>
            <tbody>
              <tr v-for="s in summary" :key="s.name">
                <td class="col-name"><span class="chg-factory">{{ s.name }}</span></td>
                <td class="col-num"><b>{{ s.count }}</b> 次</td>
                <td class="col-text">
                  <div class="chg-summary-tags">
                    <span v-for="t in s.topTypes" :key="t" class="chg-mini-tag">{{ t }}</span>
                  </div>
                  <div class="chg-summary-text">{{ s.highlights.join('；') }}</div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </ScreenCard>
    </div>

    <!-- 明细台账弹窗 -->
    <ChangeDetail v-model="detailVisible" :items="data.items" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import ScreenHeader from '@/components/layout/ScreenHeader.vue'
import BaseChart from '@/components/chart/BaseChart.vue'
import StatCard from '@/components/common/StatCard.vue'
import StatCardRow from '@/components/common/StatCardRow.vue'
import SummaryBar from '@/components/common/SummaryBar.vue'
import ScreenCard from '@/components/common/ScreenCard.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import ChangeDetail from '@/components/common/ChangeDetail.vue'
import { loadChanges } from '@/utils/parseChange.js'
import { chartC, tooltipStyle, legendStyle, gridStyle, axisStyle, valueAxisStyle } from '@/utils/chartTheme.js'

const loading = ref(true)
const error = ref('')
const data = ref(null)
const detailVisible = ref(false)

onMounted(async () => {
  try {
    data.value = await loadChanges()
  } catch (e) {
    console.error(e)
    error.value = e.message || String(e)
  } finally {
    loading.value = false
  }
})

/* ============ KPI 卡片（对应原型 4 张：本周总变更 / 全部完成 / 涉及车间 / 设备类变更） ============ */
const kpi = computed(() => data.value?.kpi || {})
const latestWeekLabel = computed(() => (data.value ? `W${data.value.latestWeekNo}` : ''))

const kpiCards = computed(() => {
  if (!data.value) return []
  const k = kpi.value
  const device = data.value.typeDist.find((t) => t.name === '设备变更')
  return [
    {
      status: 'primary', title: `${latestWeekLabel.value}总变更`,
      sub: `${k.latestCount} 条记录 · 累计${k.totalAll}次`,
      value: k.latestTotal, unit: '次', countUp: true,
    },
    {
      status: 'success', title: '变更执行完成率',
      sub: '按期闭环 · 无遗漏',
      value: k.doneRate, unit: '%', countUp: true,
    },
    {
      status: 'cyan', title: '涉及车间',
      sub: data.value.factories.join(' / '),
      value: k.factoryCount, unit: '个', countUp: true,
    },
    {
      status: 'warning', title: '设备类变更',
      sub: k.topType ? `${k.topType.name}占比第一` : '',
      value: device ? device.count : 0, unit: '次', countUp: true,
    },
  ]
})

/* ============ 摘要横幅 ============ */
const summaryText = computed(() => {
  if (!data.value) return ''
  const k = kpi.value
  const f = k.topFactory
  const t = k.topType
  const parts = []
  parts.push(`${latestWeekLabel.value}共${data.value.factories.length}个车间提交<b>${k.latestTotal}</b>项4M变更，全部完成无遗漏，执行率<b>100%</b>`)
  if (f) parts.push(`${f.name}车间变更量最大共<b>${f.count}次</b>，占本周总变更的<b>${Math.round((f.count / k.latestTotal) * 100)}%</b>`)
  if (t) {
    const others = data.value.typeDist.slice(1, 3).map((d) => `${d.name}${d.count}次`).join('、')
    parts.push(`变更类型中${t.name}最多共${t.count}次占比${Math.round((t.count / k.latestTotal) * 100)}%${others ? `，其次为${others}` : ''}`)
  }
  return parts.join('；')
})

const summaryTags = computed(() => {
  if (!data.value) return []
  return [
    { text: `${data.value.weeks.length} 周跟踪`, type: 'info', effect: 'light' },
    { text: '执行率 100%', type: 'success', effect: 'light' },
  ]
})

/* ============ 图表 ============ */
const factories = computed(() => data.value?.factories || [])
const weekTrend = computed(() => data.value?.weekTrend || [])

const legendColors = computed(() => [chartC.primary, chartC.success, chartC.warning, chartC.danger, chartC.accent, chartC.primaryL])

// 各车间横向条形
const factoryBarOption = computed(() => {
  const dist = data.value?.factoryDist || []
  return {
    grid: gridStyle({ left: 8, right: 44, top: 8, bottom: 0, containLabel: true }),
    tooltip: tooltipStyle({ trigger: 'axis', axisPointer: { type: 'shadow' } }),
    xAxis: { type: 'value', name: '变更次数', splitLine: { show: false }, axisLabel: { show: false }, axisLine: { show: false } },
    yAxis: {
      type: 'category',
      data: dist.map((d) => d.name),
      inverse: true,
      ...axisStyle(),
    },
    series: [{
      type: 'bar',
      data: dist.map((d) => d.count),
      barWidth: 14,
      itemStyle: {
        borderRadius: [0, 7, 7, 0],
        color: {
          type: 'linear', x: 0, y: 0, x2: 1, y2: 0,
          colorStops: [
            { offset: 0, color: chartC.primary },
            { offset: 1, color: chartC.primaryL },
          ],
        },
      },
      label: { show: true, position: 'right', formatter: '{c} 次', color: 'var(--color-text-secondary)', fontSize: 12 },
    }],
  }
})

// 周度趋势：各工厂堆叠柱
const weekTrendOption = computed(() => {
  const weeks = weekTrend.value.map((w) => w.week)
  return {
    grid: gridStyle({ top: 30 }),
    tooltip: tooltipStyle({ trigger: 'axis' }),
    legend: legendStyle({ top: 0, right: 8, itemWidth: 10, itemHeight: 10 }),
    xAxis: { type: 'category', data: weeks, ...axisStyle() },
    yAxis: { type: 'value', name: '变更次数', ...valueAxisStyle() },
    series: factories.value.map((f, i) => ({
      name: f,
      type: 'bar',
      stack: 'total',
      barWidth: 22,
      emphasis: { focus: 'series' },
      data: weekTrend.value.map((w) => w.byFactory[f] || 0),
      itemStyle: { color: legendColors.value[i % legendColors.value.length], borderRadius: i === factories.value.length - 1 ? [4, 4, 0, 0] : 0 },
    })),
  }
})

// 类型分布环形图
const typePieOption = computed(() => {
  const dist = data.value?.typeDist || []
  const pieColors = [chartC.primary, chartC.success, chartC.warning, chartC.danger, chartC.accent, chartC.primaryL]
  return {
    tooltip: tooltipStyle({ trigger: 'item', formatter: '{b}: {c}次 ({d}%)' }),
    legend: legendStyle({ bottom: 0, left: 'center', itemWidth: 10, itemHeight: 10 }),
    series: [{
      type: 'pie',
      radius: ['42%', '68%'],
      center: ['50%', '44%'],
      avoidLabelOverlap: true,
      itemStyle: { borderColor: 'transparent', borderWidth: 2 },
      label: { color: 'var(--color-text-secondary)', fontSize: 11, formatter: '{d}%' },
      labelLine: { lineStyle: { color: 'var(--chart-axis-line)' } },
      data: dist.map((d, i) => ({
        name: d.name,
        value: d.count,
        itemStyle: { color: pieColors[i % pieColors.length] },
      })),
    }],
  }
})

/* ============ 车间摘要 ============ */
const summary = computed(() => data.value?.summary || [])
</script>

<style scoped lang="scss">
.change-screen {
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 14px 22px 12px;
  overflow: hidden;
}

.change-loading,
.change-err {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: $font-md;
  color: var(--color-text-secondary);
}

/* 头部明细按钮（与 Question 页一致） */
.detail-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-secondary));
  color: #ffffff;
  border: none;
  border-radius: $radius-md;
  font-size: $font-sm;
  font-weight: 500;
  cursor: pointer;
  box-shadow: 0 2px 8px color-mix(in srgb, var(--color-primary) 25%, transparent);
  transition: all .2s;

  &:hover {
    transform: translateY(-1px);
    box-shadow: 0 4px 12px color-mix(in srgb, var(--color-primary) 35%, transparent);
  }
}

.chg-kpi-row {
  flex-shrink: 0;
  margin-top: 10px;
}

.chg-banner {
  flex-shrink: 0;
  margin-top: 10px;
}

.chg-main-grid {
  flex: 1;
  min-height: 0;
  margin-top: 12px;
  display: grid;
  grid-template-columns: 1fr 1.15fr;
  grid-template-rows: 1fr 1fr;
  gap: 12px;
}

.chg-panel {
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.chg-panel-trend {
  grid-column: 2;
}

.chg-panel-summary {
  grid-column: 2;
}

.chg-chart {
  flex: 1;
  min-height: 0;
}

.chg-panel-title {
  font-size: $font-md;
  font-weight: 700;
  color: var(--color-text-primary);
}

.chg-panel-sub {
  font-size: $font-xs;
  color: var(--color-text-muted);
}


/* 车间摘要表 */
.chg-summary-wrap {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.chg-summary {
  width: 100%;
  border-collapse: collapse;
  font-size: $font-sm;

  th, td {
    padding: 8px 10px;
    border-bottom: 1px solid var(--color-border-light);
    text-align: left;
    vertical-align: top;
  }

  thead th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--color-bg-soft);
    color: var(--color-text-secondary);
    font-weight: 600;
    font-size: $font-xs;
  }

  .col-name { width: 72px; text-align: center; }
  .col-num { width: 76px; text-align: center; white-space: nowrap; }

  .col-num b {
    font-size: 16px;
    font-weight: 700;
    color: var(--color-primary-emphasis);
    font-family: 'DIN Alternate', sans-serif;
  }

  td.col-num {
    color: var(--color-text-muted);
    vertical-align: middle;
  }

  .chg-factory {
    font-weight: 600;
    color: var(--color-primary-emphasis);
  }

  .chg-summary-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-bottom: 4px;
  }

  .chg-mini-tag {
    padding: 1px 8px;
    border-radius: 3px;
    font-size: 11px;
    color: var(--color-info);
    background: var(--color-info-bg);
  }

  .chg-summary-text {
    font-size: 12px;
    line-height: 1.55;
    color: var(--color-text-secondary);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  tbody tr:last-child td { border-bottom: none; }
}
</style>

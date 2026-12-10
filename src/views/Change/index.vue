<template>
  <DataState :loading="loading" :error="error" retry @retry="fetchPageData">
  <div class="change-screen">
    <ScreenHeader title="体系变更管理">
      <template #right>
        <!-- 统计维度 + 周期下拉：默认选中最新周 / 最新月 -->
        <DimensionSwitch :model-value="dimension" @update:model-value="setDimension" />
        <PeriodSelect v-model="selectedPeriod" :options="periodOptions" :all-label="allLabel" title="选择统计周期" />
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
      <!-- 左上：各车间变更占比 -->
      <ScreenCard class="chg-panel chg-panel-factory" :show-corners="false">
        <template #title><div class="chg-panel-title">各车间变更占比</div></template>
        <template #subTitle><div class="chg-panel-sub">{{ scopeLabel }} 各车间变更次数占比</div></template>
        <template #extra>
          <StatusTag type="info" effect="light" size="small" :text="`${scopeStat.factoryDist[0]?.name || '—'} 最多`" />
        </template>
        <div class="chg-chart"><BaseChart :option="factoryPieOption" /></div>
      </ScreenCard>

      <!-- 中列独占：变更趋势（周度/月度）— 堆柱=各周期变更总数按工厂拆分，折线=已完成 -->
      <ScreenCard class="chg-panel chg-panel-trend" :show-corners="false">
        <template #title><div class="chg-panel-title">{{ dimension === 'month' ? '月度变更趋势' : '周度变更趋势' }}</div></template>
        <template #subTitle><div class="chg-panel-sub">堆柱为各周期变更总数（按工厂拆分）· 折线为完成率</div></template>
        <template #extra>
          <StatusTag type="success" effect="light" size="small" :text="`共 ${trendSeries.length} 个${dimension === 'month' ? '月' : '周'}跟踪`" />
        </template>
        <div class="chg-chart"><BaseChart :option="trendOption" /></div>
      </ScreenCard>

      <!-- 右上：变更类型分布 -->
      <ScreenCard class="chg-panel chg-panel-type" :show-corners="false">
        <template #title><div class="chg-panel-title">变更类型分布</div></template>
        <template #subTitle><div class="chg-panel-sub">{{ scopeLabel }} 变更分类占比</div></template>
        <template #extra>
          <StatusTag v-if="scopeStat.typeDist[0]" type="warning" effect="light" size="small"
            :text="`${scopeStat.typeDist[0].name} ${pct(scopeStat.typeDist[0].count, scopeStat.total)}%`" />
        </template>
        <div class="chg-chart"><BaseChart :option="typePieOption" /></div>
      </ScreenCard>

      <!-- 左下：各车间变更摘要 -->
      <ScreenCard class="chg-panel chg-panel-summary" :show-corners="false">
        <template #title><div class="chg-panel-title">各车间变更摘要</div></template>
        <template #subTitle><div class="chg-panel-sub">{{ scopeLabel }} 变更数量与核心内容</div></template>
        <template #extra>
          <StatusTag type="success" effect="light" size="small" :text="`完成率 ${scopeStat.doneRate}%`" />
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

      <!-- 右下：关键事实 -->
      <ScreenCard class="chg-panel chg-panel-facts" :show-corners="false">
        <template #title><div class="chg-panel-title">关键事实</div></template>
        <template #subTitle><div class="chg-panel-sub">{{ scopeLabel }} · 数据要点</div></template>
        <template #extra>
          <StatusTag type="primary" effect="light" size="small" :text="`${facts.length} 条`" round />
        </template>
        <div class="chg-facts-list">
          <p v-for="(f, i) in facts" :key="i" class="chg-fact">
            <span class="chg-fact__dot" :style="{ background: factColors[i % factColors.length] }"></span>
            <span v-html="f"></span>
          </p>
        </div>
      </ScreenCard>
    </div>

    <!-- 明细台账弹窗 -->
    <ChangeDetail v-model="detailVisible" :items="data?.items || []" :type-order="data?.typeOrder || []"
                  :dimension="dimension" :initial-period="selectedPeriod" />
  </div>
  </DataState>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import DataState from '@/components/common/DataState.vue'
import ScreenHeader from '@/components/layout/ScreenHeader.vue'
import DimensionSwitch from '@/components/common/DimensionSwitch.vue'
import PeriodSelect from '@/components/common/PeriodSelect.vue'
import BaseChart from '@/components/chart/BaseChart.vue'
import StatCard from '@/components/common/StatCard.vue'
import StatCardRow from '@/components/common/StatCardRow.vue'
import SummaryBar from '@/components/common/SummaryBar.vue'
import ScreenCard from '@/components/common/ScreenCard.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import ChangeDetail from '@/components/common/ChangeDetail.vue'
import { loadChanges } from '@/utils/parseChange.js'
import { chartC, tooltipStyle, legendStyle, gridStyle, axisStyle, valueAxisStyle } from '@/utils/chartTheme.js'
import { escapeHtml } from '@/utils/html.js'
import { limitPeriods } from '@/utils/period.js'

const loading = ref(true)
const error = ref('')
const data = ref(null)
const detailVisible = ref(false)

async function fetchPageData() {
  try {
    data.value = await loadChanges()
    selectedPeriod.value = defaultPeriodFor(dimension.value)
  } catch (e) {
    console.error(e)
    error.value = e.message || String(e)
  } finally {
    loading.value = false
  }
}
onMounted(fetchPageData)

/* ============ 维度切换 + 周期下拉（默认最新周 / 最新月） ============ */
const dimension = ref('week')
const selectedPeriod = ref('')

// 解析器按时间升序返回，这里反转收敛为「最新在前 + 最多 14 周 / 10 月」
const periods = computed(() => data.value
  ? limitPeriods([...(dimension.value === 'month' ? data.value.months : data.value.weeks)].reverse(), dimension.value)
  : [])
const periodOptions = computed(() => periods.value.map((p) => ({ value: p, label: p })))
const allLabel = computed(() => dimension.value === 'month' ? '全部月份' : '全部周次')

function defaultPeriodFor(d) {
  const list = d === 'month'
    ? limitPeriods([...(data.value?.months || [])].reverse(), d)
    : limitPeriods([...(data.value?.weeks || [])].reverse(), d)
  return list[0] || ''
}
function setDimension(d) {
  if (d === dimension.value) return
  dimension.value = d
  selectedPeriod.value = defaultPeriodFor(d)
}

const scopeStat = computed(() => {
  if (!data.value) return { total: 0, recordCount: 0, doneRate: 0, factoryDist: [], typeDist: [], factories: [], items: [] }
  if (selectedPeriod.value === 'all') return data.value.scope({})
  const scope = dimension.value === 'month'
    ? { month: selectedPeriod.value }
    : { week: selectedPeriod.value }
  return data.value.scope(scope)
})

const scopeLabel = computed(() => {
  if (!data.value) return ''
  if (selectedPeriod.value === 'all') return allLabel.value
  return dimension.value === 'month' ? `${selectedPeriod.value} 月` : `${selectedPeriod.value} 周`
})

const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0)

/* ============ KPI 卡片（全部由 scope 数据动态生成，无固定类别/口径） ============ */
const kpiCards = computed(() => {
  if (!data.value) return []
  const s = scopeStat.value
  const topF = s.factoryDist[0]
  const topT = s.typeDist[0]
  return [
    {
      status: 'primary', title: `${scopeLabel.value}总变更`,
      sub: `${s.recordCount} 条记录 · 全期累计${data.value.items.reduce((sum, it) => sum + it.count, 0)}次`,
      value: s.total, unit: '次', countUp: true,
    },
    {
      status: 'success', title: '变更执行完成率',
      sub: s.doneRate >= 100 ? '全部按期闭环 · 无遗漏' : `按期闭环 · ${s.recordCount - Math.round(s.recordCount * s.doneRate / 100)} 条待闭环`,
      value: s.doneRate, unit: '%', countUp: true,
    },
    {
      status: 'cyan', title: '涉及车间',
      sub: s.factories.join(' / ') || '—',
      value: s.factories.length, unit: '个', countUp: true,
    },
    {
      status: 'warning', title: topT ? `${topT.name}居首` : '主要变更类型',
      sub: topT ? `${pct(topT.count, s.total)}% 占比第一` : '',
      value: topT ? topT.count : 0, unit: '次', countUp: true,
    },
  ]
})

/* ============ 摘要横幅（文案随数据动态生成） ============ */
const summaryText = computed(() => {
  if (!data.value) return ''
  const s = scopeStat.value
  if (!s.total) return '暂无变更数据'
  const f = s.factoryDist[0]
  const t = s.typeDist[0]
  const parts = []
  parts.push(`${scopeLabel.value}共${s.factories.length}个车间提交<b>${s.total}</b>项4M变更，完成率<b>${s.doneRate}%</b>`)
  if (f) parts.push(`${f.name}车间变更量最大共<b>${f.count}次</b>，占${dimension.value === 'month' ? '本月' : '本周'}总变更的<b>${pct(f.count, s.total)}%</b>`)
  if (t) {
    const others = s.typeDist.slice(1, 3).map((d) => `${d.name}${d.count}次`).join('、')
    parts.push(`变更类型中${t.name}最多共${t.count}次占比${pct(t.count, s.total)}%${others ? `，其次为${others}` : ''}`)
  }
  return parts.join('；')
})

const summaryTags = computed(() => {
  if (!data.value) return []
  const tags = [
    { text: `${data.value.weeks.length} 周跟踪`, type: 'info', effect: 'light' },
    { text: `完成率 ${scopeStat.value.doneRate}%`, type: 'success', effect: 'light' },
  ]
  if (data.value.months.length > 1) tags.push({ text: `跨 ${data.value.months.length} 个月`, type: 'info', effect: 'light' })
  return tags
})

/* ============ 图表（序列 / 类别全部来自数据，新值自动出现） ============ */
const trendSeries = computed(() => data.value?.trend(dimension.value) || [])

// 类别 → 色板索引：按解析器 typeOrder 全局固定，保证饼图/标签/弹窗同类别同色
const toneOf = (type) => Math.max(0, data.value?.typeOrder.indexOf(type) ?? 0)
const PALETTE = [chartC.primary, chartC.success, chartC.warning, chartC.danger, chartC.accent, chartC.primaryL]
const colorOf = (type) => PALETTE[toneOf(type) % PALETTE.length]

// 各车间变更占比环形图（颜色按全期工厂顺序取 PALETTE，与趋势图堆柱保持一致）
const factoryPieOption = computed(() => {
  const dist = scopeStat.value.factoryDist
  const facs = data.value?.factories || []
  return {
    tooltip: tooltipStyle({ trigger: 'item', formatter: '{b}: {c}次 ({d}%)' }),
    legend: legendStyle({ bottom: 0, left: 'center', itemWidth: 10, itemHeight: 10 }),
    series: [{
      type: 'pie',
      radius: ['42%', '68%'],
      center: ['50%', '44%'],
      avoidLabelOverlap: true,
      itemStyle: { borderColor: 'transparent', borderWidth: 2 },
      label: { color: 'var(--color-text-secondary)', fontSize: 11, formatter: '{b} {d}%' },
      labelLine: { lineStyle: { color: 'var(--chart-axis-line)' } },
      data: dist.map((d) => ({
        name: d.name,
        value: d.count,
        itemStyle: { color: PALETTE[Math.max(0, facs.indexOf(d.name)) % PALETTE.length] },
      })),
    }],
  }
})

// 趋势：按维度切换周/月；各工厂堆叠柱（柱高=该周期变更总数），叠加"完成率"折线（右轴百分比）+ 柱顶总数
const trendOption = computed(() => {
  const ts = trendSeries.value
  const facs = data.value?.factories || []
  const items = data.value?.items || []
  const totals = ts.map((w) => w.total || 0)
  const doneByKey = ts.map((w) => items
    .filter((it) => (dimension.value === 'month' ? it.month : it.week) === w.key)
    .filter((it) => it.done)
    .reduce((s, it) => s + (it.count || 0), 0))
  const rateByKey = doneByKey.map((d, i) => (totals[i] ? Math.round((d / totals[i]) * 100) : 0))
  const barW = Math.max(14, Math.min(22, Math.round(220 / Math.max(1, ts.length))))
  return {
    grid: gridStyle({ top: 52, right: 24 }),
    tooltip: tooltipStyle({
      trigger: 'axis',
      formatter: (params) => {
        if (!params?.length) return ''
        const name = escapeHtml(String(params[0].axisValueLabel ?? ''))
        const rows = params
          .filter((p) => p.seriesName !== '总数')
          .map((p) => {
            const isRate = p.seriesName === '完成率'
            const val = isRate ? `${p.value}%` : `${p.value} 次`
            return `${p.marker}${escapeHtml(p.seriesName)}：${val}`
          })
        return `${name}<br/>${rows.join('<br/>')}`
      },
    }),
    legend: legendStyle({ top: 0, left: 'center', itemWidth: 10, itemHeight: 10, data: [...facs, '完成率'] }),
    xAxis: { type: 'category', data: ts.map((w) => w.label), ...axisStyle() },
    yAxis: [
      { type: 'value', name: '变更次数', ...valueAxisStyle() },
      {
        type: 'value', min: 0, max: 100, interval: 25,
        ...valueAxisStyle({ splitLine: { show: false } }),
        axisLabel: { color: chartC.textMuted, fontSize: 11, formatter: '{value}%' },
      },
    ],
    series: [
      ...facs.map((f, i) => ({
        name: f,
        type: 'bar',
        stack: 'total',
        barWidth: barW,
        emphasis: { focus: 'series' },
        data: ts.map((w) => w.byFactory[f] || 0),
        itemStyle: { color: PALETTE[i % PALETTE.length], borderRadius: i === facs.length - 1 ? [4, 4, 0, 0] : 0 },
      })),
      // 透明柱：仅用于在堆顶显示该周期总数，不参与图例/tooltip
      {
        name: '总数', type: 'bar', stack: 'total', barWidth: barW,
        data: totals.map(() => 0),
        itemStyle: { color: 'transparent' },
        label: { show: true, position: 'top', color: chartC.text, fontSize: 11, fontWeight: 600,
          formatter: (p) => totals[p.dataIndex] ?? '' },
        tooltip: { show: false },
        z: 1,
      },
      // 完成率折线（右轴百分比）；百分比由右轴刻度体现，不在顶部标注以避免与图例拥挤
      {
        name: '完成率', type: 'line', yAxisIndex: 1, data: rateByKey,
        smooth: true, symbol: 'circle', symbolSize: 7, z: 3,
        lineStyle: { color: chartC.accent, width: 2 },
        itemStyle: { color: chartC.accent },
        label: { show: false },
      },
    ],
  }
})

// 类型分布环形图
const typePieOption = computed(() => {
  const dist = scopeStat.value.typeDist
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
      data: dist.map((d) => ({
        name: d.name,
        value: d.count,
        itemStyle: { color: colorOf(d.name) },
      })),
    }],
  }
})

/* ============ 关键事实（scope 内动态聚合，随周期联动） ============ */
const factColors = [chartC.success, chartC.primary, chartC.accent, chartC.warning, chartC.info, chartC.textMuted]
const facts = computed(() => {
  const s = scopeStat.value
  if (!s.total) return []
  const list = []
  const pending = Math.max(0, s.recordCount - Math.round(s.recordCount * s.doneRate / 100))
  list.push(pending === 0
    ? `<b>变更全闭环：</b>${scopeLabel.value}共 ${s.total} 项变更全部按期完成，完成率 ${s.doneRate}%。`
    : `<b>执行总体可控：</b>${scopeLabel.value}共 ${s.total} 项变更，完成率 ${s.doneRate}%，${pending} 条待闭环。`)
  const f = s.factoryDist[0]
  if (f) list.push(`<b>${escapeHtml(f.name)}变更最集中：</b>${f.count} 次，占 ${pct(f.count, s.total)}%。`)
  const t = s.typeDist[0]
  if (t) {
    const others = s.typeDist.slice(1, 3).map((d) => `${escapeHtml(d.name)} ${d.count}次`).join('、')
    list.push(`<b>以${escapeHtml(t.name)}为主：</b>${t.count} 次（占 ${pct(t.count, s.total)}%）${others ? `，其次 ${others}` : ''}。`)
  }
  list.push(`<b>覆盖 ${s.factories.length} 个车间：</b>${s.factories.map(escapeHtml).join(' / ')}。`)
  // 峰值周期（跟踪维度）
  const ts = trendSeries.value
  if (ts.length) {
    const peak = [...ts].sort((a, b) => (b.total || 0) - (a.total || 0))[0]
    if (peak && peak.total) {
      list.push(`<b>变更高峰：</b>${escapeHtml(peak.label || peak.key)}达 ${peak.total} 次，为跟踪期内最高。`)
    }
  }
  return list
})

/* ============ 车间摘要（scope 内动态聚合） ============ */
const summary = computed(() => {
  const s = scopeStat.value
  return s.factoryDist.map((f) => {
    const fi = s.items.filter((it) => it.factory === f.name)
    const typeCount = {}
    fi.forEach((it) => { typeCount[it.type] = (typeCount[it.type] || 0) + it.count })
    const topTypes = Object.entries(typeCount).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([t, n]) => `${t}${n}次`)
    const highlights = fi.slice(0, 4).map((it) => it.content.slice(0, 22))
    return { name: f.name, count: f.count, topTypes, highlights }
  })
})
</script>

<style scoped lang="scss">
.change-screen {
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 0 var(--screen-gutter, 24px) var(--screen-bottom-space, 12px);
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
.chg-dim-switch {
  display: inline-flex;
  padding: 3px;
  background: var(--color-bg-soft);
  border: 1px solid var(--color-border-light);
  border-radius: $radius-md;
  margin-right: 12px;
}

.chg-dim-btn {
  padding: 5px 16px;
  border: none;
  border-radius: $radius-sm;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: $font-sm;
  font-family: inherit;
  cursor: pointer;
  transition: all .15s;

  &.is-active {
    background: var(--color-primary);
    color: var(--color-on-primary);
    font-weight: 500;
  }
}

.detail-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-primary-dark));
  color: var(--color-on-primary);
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
  margin-top: 0;
}

.chg-banner {
  flex-shrink: 0;
  margin-top: var(--screen-section-gap, 12px);
}

/* 两行三列：左列=车间数量/车间摘要，中列=变更趋势独占两行，右列=类型分布/关键事实 */
.chg-main-grid {
  flex: 1;
  min-height: 0;
  margin-top: 12px;
  display: grid;
  grid-template-columns: 1fr 1.25fr 1fr;
  grid-template-rows: 1fr 1fr;
  gap: 12px;
}

.chg-panel {
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.chg-panel-factory { grid-column: 1; grid-row: 1; }
.chg-panel-trend   { grid-column: 2; grid-row: 1 / span 2; }
.chg-panel-type    { grid-column: 3; grid-row: 1; }
.chg-panel-summary { grid-column: 1; grid-row: 2; }
.chg-panel-facts   { grid-column: 3; grid-row: 2; }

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


/* 关键事实卡片 */
.chg-facts-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 6px;

  &::-webkit-scrollbar { width: 4px; }
  &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; }
  &::-webkit-scrollbar-track { background: transparent; }
}
.chg-fact {
  display: flex;
  gap: 10px;
  padding: 9px 11px;
  border: 1px solid var(--color-border-light);
  border-left: 3px solid var(--color-primary);
  border-radius: 8px;
  background: var(--color-bg-soft);
  font-size: 12px;
  line-height: 1.55;
  color: var(--color-text-secondary);
  transition: background .2s, border-color .2s;

  :deep(b) { color: var(--color-text-primary); font-weight: 700; }

  &:hover {
    background: var(--color-bg-hover);
    border-color: var(--color-border);
  }
}
.chg-fact__dot {
  flex-shrink: 0;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  margin-top: 7px;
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

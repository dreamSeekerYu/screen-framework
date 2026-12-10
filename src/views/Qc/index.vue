<template>
  <div class="qc-page">
    <!-- 顶部标题栏：右侧放入「查看明细」按钮 -->
    <ScreenHeader title="集成工厂QC人力规划" subtitle="">
      <template #right>
        <button class="qc-detail-btn" @click="detailVisible = true">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round"
                  d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/>
          </svg>
          查看明细
        </button>
      </template>
    </ScreenHeader>

    <div class="qc-body">
      <!-- KPI 四卡 -->
      <StatCardRow :gap="12" :min-card-width="220" :max-card-width="520">
        <StatCard v-for="(c, i) in kpiCards" :key="i"
                     :theme="c.theme" :title="c.title" :value="c.value" :unit="c.unit"
                     :subTitle="(c.explain?c.explain:'') + (c.subTitle?c.subTitle:'')" :trend="c.trend" :trend-type="c.trendType">
          <template v-if="c.extra" #left-extra>
            <div class="kpi-extra">{{ c.extra }}</div>
          </template>
          <template v-if="c.progress !== undefined" #right-extra>
            <div class="kpi-progress">
              <div class="kpi-progress__fill" :style="{ width: Math.min(c.progress, 100) + '%' }"></div>
            </div>
          </template>
        </StatCard>
      </StatCardRow>

      <!-- 结论条 -->
      <SummaryBar :type="summary.type" :icon="summary.icon" class="qc-summary">
        {{ summary.text }}
        <template #tags>
          <StatusTag v-for="(t, i) in summary.tags" :key="i" :text="t.text" :type="t.type" effect="light" round />
        </template>
      </SummaryBar>

      <!-- 主体三列 3:6:3 -->
      <div class="qc-main">
        <!-- 左列：风险预警 + 人员充足率 -->
        <div class="qc-col qc-col--left">
          <ScreenCard title="人力分布结构" class="qc-pie">
              <BaseChart :option="pieOpt" class="qc-chart-full" />
          </ScreenCard>

          <ScreenCard title="人员充足率" class="qc-gauge">
            <BaseChart :option="gaugeOpt" class="qc-gauge__chart" />
            <div class="gauge-bottom">
              <div class="gauge-cell">
                <p class="gauge-cell__label">支援占比</p>
                <p class="gauge-cell__num">{{ qc.kpi?.supportRate ?? 0 }}%</p>
              </div>
              <div class="gauge-cell">
                <p class="gauge-cell__label">预离职占比</p>
                <p class="gauge-cell__num text-danger">{{ qc.kpi?.preLeaveRate ?? 0 }}%</p>
              </div>
            </div>
          </ScreenCard>
        </div>

        <!-- 中列：周度离职率推移 + 各车间人力对比 -->
        <div class="qc-col qc-col--mid">
          <ScreenCard title="离职率趋势" class="qc-trend">
            <template #extra>
              <div class="qc-trend__tools">
                <StatusTag :text="`目标 ≤ ${leaveTrend.target}%`" type="success" effect="light" round />
                <DimensionSwitch v-model="leaveDimension" />
              </div>
            </template>
            <BaseChart :option="leaveRateOpt" class="qc-chart-full" />
          </ScreenCard>
          <ScreenCard title="各车间人力对比" class="qc-bar">
            <BaseChart :option="barOpt" class="qc-chart-full" />
          </ScreenCard>
        </div>

        <!-- 右列：支援人员来源 + 预离职人员分布 -->
        <div class="qc-col qc-col--right">
           <ScreenCard title="预离职人员分布" class="qc-leave">
            <BaseChart :option="leaveOpt" class="qc-leave__chart" />
            <!-- <div class="leave-legend">
              <div v-for="l in qc.leaveDist" :key="l.name" class="leave-legend__row">
                <span class="leave-legend__name">
                  <i class="leave-dot" :style="{ background: leaveColors[l.name] }"></i>{{ l.name }}车间
                </span>
                <span class="leave-legend__num">{{ l.value }}人 ({{ l.percent }}%)</span>
              </div>
            </div> -->
          </ScreenCard>
           <ScreenCard title="当前vs预计缺口" class="qc-compare">
              <BaseChart :option="compareOpt" class="qc-chart-full" />
            </ScreenCard>
          <ScreenCard title="风险预警" class="qc-risk">
            <template #header-extra>
              <StatusTag v-if="qc.highRiskCount" :text="qc.highRiskCount + '个高风险'" type="danger" effect="light" round />
              <StatusTag v-else text="无高风险" type="success" effect="light" round />
            </template>
            <div class="risk-list">
              <div v-for="r in topRisks" :key="r.name" class="risk-item" :class="'risk-item--' + r.level">
                <div class="risk-item__top">
                  <span class="risk-item__name">{{ r.name }}车间</span>
                  <StatusTag :text="'缺口' + r.gapText" :type="r.level === 'danger' ? 'danger' : 'warning'"
                            effect="light" size="small" round />
                </div>
                <p class="risk-item__msg">{{ r.msg }}</p>
              </div>
              <div v-if="topRisks.length === 0" class="risk-empty">各车间人力充足，无明显风险</div>
            </div>
          </ScreenCard>
        </div>
      </div>

      <!-- 页脚提示 -->
      <!-- <div class="qc-footer">
        制程质量部门 · 数据更新时间：{{ qc.updatedAt || '2026年11月21日' }}
      </div> -->
    </div>

    <!-- 查看明细弹窗：直接从 qc人力.json 还原 Excel 原始表格（含最左合并标题列，行列动态适配） -->
    <Teleport to="body">
      <Transition name="qc-fade">
        <div v-if="detailVisible" class="qc-mask">
          <div class="qc-panel">
            <!-- 头部 -->
            <div class="qc-head">
              <div class="qc-head-main">
                <h2 class="qc-title">{{ excelTable.title || '各车间人力明细' }}</h2>
                <p class="qc-sub">
                  共 {{ excelTable.rows.length }} 行 · {{ excelTable.cols.length }} 列 · Excel 原表动态还原（含合并单元格）
                </p>
              </div>
              <div class="qc-head-actions">
                <span class="qc-head-tag">源表还原</span>
                <button class="qc-back" @click="detailVisible = false">返回大屏</button>
              </div>
            </div>

            <!-- 表格 -->
            <div class="qc-table-wrap" v-if="excelTable.rows.length">
              <table class="qc-detail__table qc-detail__table--excel">
                <colgroup>
                  <col v-for="(p, i) in excelTable.colPercents" :key="i" :style="p ? { width: p + '%' } : {}" />
                </colgroup>
                <thead>
                  <tr>
                    <template v-for="(col, i) in excelTable.cols" :key="col.col">
                      <th v-if="!col.head.skip"
                          :rowspan="col.head.rowSpan" :colspan="col.head.colSpan"
                          :style="col.head.css">
                        <RichText v-if="col.head.runs" :runs="col.head.runs" :text="col.head.text" />
                        <template v-else>{{ col.head.text }}</template>
                      </th>
                    </template>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in dataRows" :key="row.key">
                    <template v-for="(c, ci) in row.cells" :key="ci">
                      <td v-if="!c.skip"
                          :rowspan="c.rowSpan" :colspan="c.colSpan"
                          :style="c.css" :class="{ 'qc-detail__title-cell': c.rowSpan > 1 }">
                        <RichText v-if="c.runs" :runs="c.runs" :text="c.text" />
                        <template v-else>{{ c.empty ? '\u00A0' : c.text }}</template>
                      </td>
                    </template>
                  </tr>
                </tbody>
                <!-- 合计行独立置于 tfoot：滚动时吸底固定 -->
                <tfoot v-if="totalRow">
                  <tr class="is-total">
                    <template v-for="(c, ci) in totalRow.cells" :key="ci">
                      <td v-if="!c.skip"
                          :rowspan="c.rowSpan" :colspan="c.colSpan"
                          :style="c.css">
                        <RichText v-if="c.runs" :runs="c.runs" :text="c.text" />
                        <template v-else>{{ c.empty ? '\u00A0' : c.text }}</template>
                      </td>
                    </template>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div v-else class="qc-detail qc-detail--loading">明细数据加载中...</div>

            <!-- 底部说明 -->
            <div class="qc-foot">
              <span>注：本表由 Excel 原始数据（qc人力.json）动态还原，行列与源表保持一致，源表增减行列后自动适配。</span>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted, nextTick } from 'vue'
import ScreenHeader from '@/components/layout/ScreenHeader.vue'
import ScreenCard from '@/components/common/ScreenCard.vue'
import BaseChart from '@/components/chart/BaseChart.vue'
import StatCard from '@/components/common/StatCard.vue'
import StatCardRow from '@/components/common/StatCardRow.vue'
import SummaryBar from '@/components/common/SummaryBar.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import DimensionSwitch from '@/components/common/DimensionSwitch.vue'
import RichText from '@/components/common/RichText.vue'
import { parseQcData, parseLeaveRateTrend } from '@/utils/parseQc'
import { parseQcTable } from '@/utils/parseQcTable'
import { aggregateWeeks, percentOf } from '@/utils/trendDimension.js'
import { chartC, axisStyle, valueAxisStyle, tooltipStyle, legendStyle, gridStyle, pieItemStyle, areaGradient, lineStyle, paletteAt } from '@/utils/chartTheme.js'
import { createPieOpt } from '@/utils/chartFactory.js'

// ============ 数据状态 ============
const qc = reactive({})
// 离职率趋势原始周数据（来自 周报源数据.json「九、离职率分析」区块）
const leaveRaw = ref([])
const leaveTarget = ref(5)
const leaveDimension = ref('week')
// 周度展示最近 10 周，月度展示最近 12 个月；比率按总人数/离职人数加权计算
const leaveTrend = computed(() => {
  const groups = aggregateWeeks(
    leaveRaw.value,
    leaveDimension.value,
    leaveDimension.value === 'week' ? 10 : 12,
    w => w,
  )
  return {
    weeks: groups.map(g => g.key),
    total: groups.map(g => g.total),
    leave: groups.map(g => g.leave),
    rate: groups.map(g => percentOf(g.leave, g.total)),
    target: leaveTarget.value,
  }
})
const detailVisible = ref(false)
// 从 qc人力.json 还原的 Excel 原始表格（行列动态适配）
const excelTable = reactive({ title: '', cols: [], colPercents: [], rows: [] })
// 合计行拆到 tfoot 吸底，其余为可滚动的数据行
const totalRow = computed(() => excelTable.rows.find(r => r.isTotal) || null)
const dataRows = computed(() => excelTable.rows.filter(r => !r.isTotal))
const leaveColors = { A1: 'var(--color-primary)', A2: 'var(--color-danger)', A3: 'var(--color-success)', M5: 'var(--color-warning)', M6: 'var(--color-accent)' }

// ============ 辅助函数 ============

// ============ 计算属性：KPI 卡片 ============
const kpiCards = computed(() => {
  const k = qc.kpi
  if (!k) return []
  return [
    {
      theme: 'kpi-side', title: '总配置人力', value: k.totalConfig, unit: '人',
      explain: `在职${k.onjob}人，`,
      subTitle: `架构配置完成率 ${k.configRate.toFixed(1)}%`,
    },
    {
      theme: 'kpi-side', title: '当前实际人力', value: k.actual, unit: '人',
      explain: '含内部/其他工厂支援，',
      subTitle: `实际配置率 ${k.onjobFillRate.toFixed(1)}%`,
    },
    {
      theme: 'kpi-side', title: '当前缺口', value: k.gapNow, unit: '人',
      explain: `缺口比例 ${k.gapRate.toFixed(1)}%`,
      progress: Math.max(k.gapRate, 0),
    },
    {
      theme: 'kpi-side', title: '预计总缺口', value: k.gapExpect, unit: '人',
      explain: `预离职${k.preLeave}人 · 其他工厂支援${k.totalSupport}人`,
    },
  ]
})

// ============ 计算属性：结论条 ============
const summary = computed(() => {
  const k = qc.kpi
  if (!k) return { type: 'info', icon: 'info', text: '数据加载中...', tags: [] }
  if (k.gapNow < 0) {
    return {
      type: 'warning', icon: 'warning',
      text: `当前整体配置率 ${k.fillRate}%，存在 ${-k.gapNow} 人的人力缺口；预计扣除预离职${k.preLeave}人后缺口扩大至 ${-k.gapExpect} 人。`,
      tags: [
        { text: `充足率${k.fillRate}%`, type: 'warning' },
        { text: `待外部支援${qc.externalWait}人`, type: 'danger' },
      ],
    }
  }
  return {
    type: 'success', icon: 'success',
    text: `当前整体人员配置充足，配置完成率 ${k.fillRate}%，无明显人力缺口。`,
    tags: [{ text: `配置完成率${k.fillRate}%`, type: 'success' }],
  }
})

const topRisks = computed(() => {
  if (!qc.riskList) return []
  return qc.riskList.filter(r => r.level !== 'ok').slice(0, 3)
})

// ============ 图表 option（全部使用 CSS 变量，BaseChart 会自动 resolve） ============
const gaugeOpt = computed(() => {
  const fill = qc.kpi?.fillRate ?? 0
  return {
    series: [{
      type: 'gauge', radius: '85%', startAngle: 220, endAngle: -40,
      min: 0, max: 100,
      progress: {
        show: true, width: 14, roundCap: true,
        itemStyle: {
          color: {
            // ECharts 原生支持普通对象形式的渐变，无需 new echarts.graphic.LinearGradient（避免全量引入 echarts）
            type: 'linear', x: 0, y: 0, x2: 1, y2: 0,
            colorStops: [
              { offset: 0, color: 'var(--color-primary)' },
              { offset: 1, color: 'var(--color-success)' },
            ],
          },
        },
      },
      axisLine: { lineStyle: { width: 14, color: [[1, 'color-mix(in srgb, var(--color-text-muted) 20%, transparent)']] } },
      pointer: { length: '60%', width: 5, itemStyle: { color: 'var(--color-primary)' } },
      axisTick: { show: false }, splitLine: { show: false }, axisLabel: { show: false },
      anchor: { show: false }, title: { show: false },
      detail: {
        valueAnimation: true, offsetCenter: [0, '5%'],
        formatter: v => v.toFixed(1) + '%',
        color: 'var(--color-text-primary)', fontSize: 24, fontWeight: 'bold',
        offsetCenter:[0,'35%'],
      },
      data: [{ value: fill }],
    }],
  }
})

const barOpt = computed(() => {
  const shops = qc.shops || []
  return {
    tooltip: tooltipStyle({ trigger: 'axis', axisPointer: { type: 'shadow' } }),
    legend: legendStyle({ top: 0, right: 10 }),
    grid: gridStyle(),
    xAxis: { type: 'category', data: shops.map(s => s.name + '车间'), ...axisStyle() },
    yAxis: { type: 'value', ...valueAxisStyle() },
    series: [
      { name: '配置架构', type: 'bar', barWidth: 10,
        itemStyle: { color: chartC.primary, borderRadius: [3, 3, 0, 0] },
        data: shops.map(s => s.config) },
      { name: '在职架构', type: 'bar', barWidth: 10,
        itemStyle: { color: chartC.primaryL, borderRadius: [3, 3, 0, 0] },
        data: shops.map(s => s.onjob) },
      { name: '实际人力', type: 'bar', barWidth: 10,
        itemStyle: { color: chartC.success, borderRadius: [3, 3, 0, 0] },
        data: shops.map(s => s.actual) },
      { name: '预计缺口', type: 'bar', barWidth: 10,
        itemStyle: { color: chartC.warning, borderRadius: [3, 3, 0, 0] },
        data: shops.map(s => Math.max(0, -s.gapExpect)) },
    ],
  }
})

const pieOpt = computed(() => {
  const shops = qc.shops || []
  // 使用项目级饼图工厂生成标准骨架，仅覆盖本卡片的差异项（中心上移 / 人数单位 / 标签细节）
  return createPieOpt({
    data: shops.map((s, i) => ({ name: s.name + '车间', value: s.actual, color: paletteAt(i) })),
    extra: {
      tooltip: tooltipStyle({ trigger: 'item', formatter: '{b}: {c}人 ({d}%)' }),
      legend: legendStyle({ bottom: 0, type: 'scroll', itemWidth: 10, itemHeight: 8 }),
      series: [{
        radius: ['48%', '70%'], center: ['50%', '40%'],
        label: { show: true }, labelLine: { show: true },
      }],
    },
  })
})

const compareOpt = computed(() => {
  const shops = qc.shops || []
  return {
    tooltip: tooltipStyle({ trigger: 'axis', axisPointer: { type: 'shadow' } }),
    legend: legendStyle({ top: 0, right: 10 }),
    grid: gridStyle(),
    xAxis: { type: 'category', data: shops.map(s => s.name), ...axisStyle() },
    yAxis: { type: 'value', ...valueAxisStyle({ axisLabel: { color: chartC.textMuted, fontSize: 11, formatter: v => (v >= 0 ? v : -v) } }) },
    series: [
      { name: '当前缺口', type: 'bar', barWidth: 12,
        itemStyle: { color: chartC.warning, borderRadius: [3, 3, 0, 0] },
        data: shops.map(s => Math.max(0, -s.gapNow)) },
      { name: '预计缺口', type: 'bar', barWidth: 12,
        itemStyle: { color: chartC.danger, borderRadius: [3, 3, 0, 0] },
        data: shops.map(s => Math.max(0, -s.gapExpect)) },
    ],
  }
})

const leaveOpt = computed(() => {
  const dist = qc.leaveDist || []
  return {
    tooltip: tooltipStyle({ trigger: 'item', formatter: '{b}: {c}人 ({d}%)' }),
    legend: legendStyle({ bottom: 0, type: 'scroll', itemWidth: 10, itemHeight: 8 }),
    series: [{
      type: 'pie', radius: ['48%', '70%'], center: ['50%', '42%'],
      label: { show: true }, labelLine: { show: true },
      itemStyle: pieItemStyle(),
      data: dist.map((d, i) => ({
        name: d.name + '车间', value: d.value,
        itemStyle: { color: leaveColors[d.name] || paletteAt(i) },
      })),
    }],
  }
})

/** 离职率推移折线（含目标参考线），全部走主题变量 */
const leaveRateOpt = computed(() => {
  const t = leaveTrend.value
  if (!t.weeks.length) return {}
  const peak = Math.max(t.target, ...t.rate.filter(v => v != null), 1)
  const yMax = Math.ceil(peak * 1.25 * 2) / 2 // 留出标签空间，0.5 步进取整
  return {
    tooltip: tooltipStyle({
      trigger: 'axis',
      formatter: (ps) => {
        const i = ps[0].dataIndex
        return `<b>${t.weeks[i]}</b><br/>` +
          ps.map(p => `${p.marker}${p.seriesName}：<b>${p.value}%</b>`).join('<br/>') +
          `<br/>总人数：${t.total[i]} 人　离职：${t.leave[i]} 人`
      },
    }),
    legend: legendStyle({ top: 0, left: 'center', data: ['离职率', '目标'] }),
    // boundaryGap:false 末尾周期标签贴边，右侧留 32px 防止裁切
    grid: gridStyle({ top: 34, right: 32 }),
    xAxis: { type: 'category', data: t.weeks, boundaryGap: false, ...axisStyle() },
    yAxis: {
      type: 'value', min: 0, max: yMax,
      ...valueAxisStyle({ axisLabel: { color: chartC.textMuted, fontSize: 11, formatter: '{value}%' } }),
    },
    series: [
      {
        name: '离职率', type: 'line', smooth: true,
        symbol: 'circle', symbolSize: 7,
        data: t.rate,
        lineStyle: lineStyle('var(--color-primary)'),
        itemStyle: { color: 'var(--color-primary)', borderWidth: 2, borderColor: chartC.cardBg },
        areaStyle: { color: areaGradient('var(--color-primary)', 14, 2) },
        label: {
          show: true, position: 'top', fontSize: 10, fontWeight: 700,
          color: chartC.text, formatter: p => p.value + '%',
        },
        z: 3,
      },
      {
        name: '目标', type: 'line', silent: true,
        data: t.weeks.map(() => t.target),
        symbol: 'none', smooth: false, step: 'end',
        lineStyle: { color: chartC.danger, width: 1.5, type: 'dashed' },
        itemStyle: { color: chartC.danger },
        z: 1,
      },
    ],
  }
})

// ============ 生命周期 ============
onMounted(async () => {
  try {
    const data = await parseQcData()
    Object.assign(qc, data)
    // 离职率趋势（周报源数据.json「九、离职率分析」），加载失败不阻塞页面
    parseLeaveRateTrend()
      .then(t => {
        if (!t) return
        leaveRaw.value = t.raw || []
        leaveTarget.value = t.target || 5
      })
      .catch(e => console.warn('离职率趋势加载失败:', e))
    // 同时还原 Excel 原始表格（详情弹窗用）
    const table = await parseQcTable()
    Object.assign(excelTable, table)
    // 等布局稳定后触发一次 resize，确保 flex/grid 高度变化后图表尺寸正确
    await nextTick()
    window.dispatchEvent(new Event('resize'))
  } catch (e) {
    console.error('QC 数据加载失败:', e)
  }
})

/* 明细弹窗：Esc 关闭 */
function onQcKeydown(e) {
  if (e.key === 'Escape' && detailVisible.value) detailVisible.value = false
}
window.addEventListener('keydown', onQcKeydown)
onUnmounted(() => window.removeEventListener('keydown', onQcKeydown))
</script>

<style lang="scss" scoped>
.qc-page {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 0 var(--screen-gutter, 24px) var(--screen-bottom-space, 12px);
  overflow: hidden;
}

.qc-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: var(--screen-section-gap, 12px);
  padding: 0;
  box-sizing: border-box;
}

/* 右上角「查看明细」按钮 */
.qc-detail-btn {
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

.qc-summary { flex-shrink: 0; }

/* KPI 卡片额外内容 */
.kpi-extra {
  margin-top: 6px;
  font-size: $font-xs;
  color: var(--color-text-secondary);
}
.kpi-progress {
  margin-top: 8px;
  height: 4px;
  width: 100%;
  background: color-mix(in srgb, var(--color-text-muted) 20%, transparent);
  border-radius: 2px;
  overflow: hidden;
}
.kpi-progress__fill {
  height: 100%;
  background: linear-gradient(90deg, var(--color-warning), color-mix(in srgb, var(--color-warning) 55%, #ffffff));
  border-radius: 2px;
  transition: width 1s ease;
}

/* 主体三列 3:6:3 */
.qc-main {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 3fr 6fr 3fr;
  grid-template-rows: minmax(0, 1fr);
  gap: $spacing-sm;
}
.qc-col { display: flex; flex-direction: column; gap: $spacing-sm; min-height: 0; }
/* 列内卡片高度交由 flex 分配，避免 height:100% 叠加导致溢出裁切 */
.qc-col > .screen-card { height: auto; min-height: 0; }
.qc-chart-full { flex: 1; min-height: 120px; width: 100%; }

/* 左列 */
.qc-pie { flex: 1; display: flex; flex-direction: column; min-height: 150px; }
.qc-risk { flex-shrink: 0; }
.qc-gauge { flex: 1.3; display: flex; flex-direction: column; min-height: 0; }
.qc-gauge__chart { flex: 1; min-height: 160px; }
.gauge-bottom { display: grid; grid-template-columns: 1fr 1fr; gap: $spacing-xs; margin-top: $spacing-xs; }
.gauge-cell {
  text-align: center; padding: 6px;
  background: var(--color-bg-soft); border-radius: $radius-sm;
}
.gauge-cell__label { margin: 0; font-size: $font-xs; color: var(--color-text-secondary); }
.gauge-cell__num { margin: 2px 0 0; font-size: $font-md; font-weight: 700; font-variant-numeric: tabular-nums; }

.risk-list { display: flex; flex-direction: column; gap: 6px; }
.risk-item {
  padding: 8px 10px;
  border-radius: $radius-sm;
  border-left: 3px solid;
  &--danger { background: var(--color-danger-bg); border-color: var(--color-danger); }
  &--warning { background: var(--color-warning-bg); border-color: var(--color-warning); }
}
.risk-item__top { display: flex; align-items: center; justify-content: space-between; }
.risk-item__name { font-size: $font-sm; font-weight: 600; color: var(--color-text-primary); }
.risk-item__msg { margin: 4px 0 0; font-size: $font-xs; color: var(--color-text-secondary); line-height: 1.5; }
.risk-empty { padding: 16px; text-align: center; color: var(--color-text-secondary); font-size: $font-sm; }

/* 中列：周度离职率（折线）+ 各车间人力配置对比 */
.qc-trend { flex: 1; display: flex; flex-direction: column; min-height: 0; }
.qc-trend__tools { display: inline-flex; align-items: center; gap: 8px; flex-wrap: nowrap; }
.qc-bar { flex: 1.3; display: flex; flex-direction: column; min-height: 0; }
.qc-compare { display: flex; flex-direction: column; min-height: 0; }

/* 右列：预离职人员分布 + 当前vs预计缺口 + 风险预警 */
.qc-leave { flex: 1.1; display: flex; flex-direction: column; min-height: 0; }
.qc-leave__chart { flex: 1; min-height: 140px; }
.qc-col--right .qc-compare { flex: 1; }

.leave-legend { display: flex; flex-direction: column; gap: 4px; margin-top: $spacing-xs; }
.leave-legend__row { display: flex; align-items: center; justify-content: space-between; font-size: $font-xs; }
.leave-legend__name { display: inline-flex; align-items: center; gap: 6px; color: var(--color-text-secondary); }
.leave-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.leave-legend__num { font-weight: 500; font-variant-numeric: tabular-nums; color: var(--color-text-primary); }

/* 页脚 */
.qc-footer {
  text-align: center;
  font-size: $font-xs;
  color: var(--color-text-muted);
  flex-shrink: 0;
}

/* ========== 明细弹窗：自定义精致面板 ========== */
.qc-mask {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: var(--overlay-bg);
}

.qc-panel {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: min(94vw, 1760px);
  max-height: 92vh;
  display: flex;
  flex-direction: column;
  background: var(--color-bg-card);
  color: var(--color-text-primary);
  overflow: hidden;
  border-radius: 12px;
  box-shadow: 0 12px 48px rgba(0, 0, 0, 0.25), 0 4px 12px rgba(0, 0, 0, 0.12);
  border: 1px solid var(--color-border-light);
}

.qc-head {
  flex: 0 0 auto;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 16px var(--dialog-pad-x, 22px) 12px;
}

.qc-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  line-height: 1.25;
  color: var(--color-text-primary);
}

.qc-sub {
  margin: 5px 0 0;
  font-size: 12px;
  line-height: 1.4;
  color: var(--color-text-muted);
}

.qc-head-actions {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 10px;
}

.qc-head-tag {
  padding: 3px 10px;
  border: 1px solid var(--color-border-light);
  border-radius: 12px;
  background: var(--color-bg-soft);
  color: var(--color-text-secondary);
  font-size: 12px;
}

.qc-back {
  height: 32px;
  padding: 0 20px;
  border: none;
  border-radius: 16px;
  background: var(--color-primary);
  color: var(--color-on-primary);
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
  transition: background 0.15s;

  &:hover { background: var(--color-primary-dark); }
}

.qc-detail { font-size: $font-sm; color: var(--color-text-primary); }
.qc-detail--loading { flex: 1; padding: 48px 0; text-align: center; color: var(--color-text-secondary); font-size: $font-sm; }

/* 表格滚动区 */
.qc-table-wrap {
  flex: 0 1 auto;
  min-height: 0;
  overflow: auto;
  /* 不设 padding-bottom：overflow 容器底部内边距会显示滚动内容，导致吸底合计行下方漏出数据行 */
  padding: 0 var(--dialog-pad-x, 22px);
}

/* Excel 原表还原表格：主体只还原「文本 + 字体颜色」，表头/合计/边框使用主题样式，
   保证四套主题下均有良好表现 */
.qc-detail__table--excel {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  table-layout: fixed;
  border: 1px solid var(--color-border-light);
  border-radius: 6px;
  /* 不设 overflow:hidden：否则表格成为局部滚动容器，th/tfoot 的 sticky 会失效 */

  :deep(th), :deep(td) {
    padding: 10px 10px;
    border-right: 1px solid var(--color-border-light);
    border-bottom: 1px solid var(--color-border-light);
    line-height: 1.45;
    vertical-align: middle;
    word-break: break-word;
    /* Excel 换行符 / 表头两行文案正常折行展示 */
    white-space: pre-line;

    &:last-child { border-right: none; }
  }

  /* 表头：主题化、吸顶（不使用 Excel 蓝底白字） */
  :deep(thead th) {
    position: sticky;
    top: 0;
    z-index: 3;
    background: var(--color-bg-soft);
    color: var(--color-text-secondary);
    font-weight: 600;
    font-size: $font-xs;
    box-shadow: inset 0 -2px 0 color-mix(in srgb, var(--color-primary) 45%, transparent);
  }

  /* 单元格默认正文色（Excel 还原的字体颜色以行内样式覆盖） */
  :deep(td) { color: var(--color-text-primary); }

  /* 数据行斑马纹 + 悬浮高亮 */
  :deep(tbody tr:not(.is-total):nth-child(even) td) {
    background: color-mix(in srgb, var(--color-primary) 4%, transparent);
  }
  :deep(tbody tr:not(.is-total):hover td) {
    background: var(--color-bg-hover);
  }

  /* 合计行：主题化强调 + 吸底固定（背景不透明，避免滚动时透出数据行） */
  :deep(tfoot tr.is-total td) {
    position: sticky;
    bottom: 0;
    z-index: 3;
    background: var(--color-bg-elevated);
    color: var(--color-text-primary);
    font-weight: 600;
    border-top: 1px solid var(--color-primary);
    box-shadow: inset 0 2px 0 color-mix(in srgb, var(--color-primary) 55%, transparent);
  }

  /* 合并标题单元格 */
  :deep(.qc-detail__title-cell) {
    background: color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card));
    font-weight: 600;
  }
}

/* 底部说明 */
.qc-foot {
  flex: 0 0 auto;
  min-height: 36px;
  display: flex;
  align-items: center;
  padding: 0 var(--dialog-pad-x, 22px);
  border-top: 1px solid var(--color-border-light);
  font-size: $font-xs;
  color: var(--color-text-muted);
}

/* 过渡 */
.qc-fade-enter-active,
.qc-fade-leave-active { transition: opacity 0.18s ease; }
.qc-fade-enter-from,
.qc-fade-leave-to { opacity: 0; }
.qc-fade-enter-active .qc-panel,
.qc-fade-leave-active .qc-panel { transition: opacity 0.18s ease, margin-top 0.18s ease; }
.qc-fade-enter-from .qc-panel,
.qc-fade-leave-to .qc-panel { margin-top: 12px; }

/* 文字颜色工具类 */
.text-primary { color: var(--color-primary) !important; }
.text-success { color: var(--color-success) !important; }
.text-warning { color: var(--color-warning) !important; }
.text-danger { color: var(--color-danger) !important; }
</style>

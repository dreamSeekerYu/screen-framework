<template>
  <div class="inc-screen">
    <ScreenHeader title="集成来料问题" subtitle="Incoming Material Quality">
      <template #right>
        <div class="inc-dim-switch">
          <button :class="{ active: dimension === 'week' }" @click="setDimension('week')">周度</button>
          <button :class="{ active: dimension === 'month' }" @click="setDimension('month')">月度</button>
        </div>
        <select class="inc-period-select" v-model="selectedPeriod"
                :title="`选择${dimension === 'week' ? '周次' : '月份'}`">
          <option value="all">全部{{ dimension === 'week' ? '周次' : '月份' }}</option>
          <option v-for="p in periods" :key="p.key" :value="p.key">{{ p.label }}</option>
        </select>
        <button class="inc-detail-btn" @click="openDetail()">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round"
                  d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/>
          </svg>
          查看明细台账
        </button>
      </template>
    </ScreenHeader>

    <div v-if="loading" class="inc-state">数据加载中…</div>
    <div v-else-if="error" class="inc-state inc-state--err">数据加载失败：{{ error }}</div>
    <template v-else>
      <div class="inc-body">
        <!-- 专题导航（覆盖统计常驻，信息不随 Tab 收敛） -->
        <div class="inc-nav">
          <div class="inc-nav-tabs">
            <button v-for="t in tabDefs" :key="t.key" :class="{ active: activeTab === t.key }"
                    @click="activeTab = t.key">
              <span class="inc-nav-icon">{{ t.icon }}</span>{{ t.label }}
              <em>{{ t.count }}</em>
            </button>
          </div>
          <div class="inc-cover">
            <span><i>监控车间</i><b>{{ cover.workshops }}</b></span>
            <span><i>电芯型号</i><b>{{ cover.cellModels }}</b></span>
            <span><i>TOP问题</i><b>{{ cover.problems }}</b></span>
            <span><i>基地覆盖</i><b>{{ cover.bases }}</b></span>
          </div>
        </div>

        <!-- ============ 总览 ============ -->
        <template v-if="activeTab === 'overview'">
          <StatCardRow :gap="12" :min-card-width="180" :max-card-width="420">
            <StatCard v-for="(c, i) in kpiCards" :key="i"
                      :theme="c.theme" :status="c.status" :title="c.title" :value="c.value"
                      :unit="c.unit" :sub-title="c.subTitle" :icon-type="c.iconType" :trend="c.trend"
                      :trend-type="c.trendType" :trend-label="c.trendLabel"
                      :count-up="true" animated :animation-delay="i * 70" />
          </StatCardRow>

          <SummaryBar :type="summary.type" :icon="summary.icon">
            {{ summary.text }}
            <template #tags>
              <StatusTag v-for="(t, i) in summary.tags" :key="i" :text="t.text" :type="t.type"
                         effect="plain" size="small" round />
            </template>
          </SummaryBar>

          <div class="inc-grid inc-grid--overview">
            <ScreenCard class="inc inc-workshop" :show-corners="false">
              <template #title><div class="inc-title">各车间不良分布</div></template>
              <template #subTitle><div class="inc-sub">{{ periodLabel }} · 全量不良数 / TOP问题条数</div></template>
              <template #extra>
                <StatusTag type="info" effect="light" size="small" :text="`${volume.workshopCount} 个车间`" round />
              </template>
              <BaseChart :option="workshopBarOpt" class="inc-chart" />
            </ScreenCard>

            <ScreenCard class="inc inc-defect" :show-corners="false">
              <template #title><div class="inc-title">不良类型分布</div></template>
              <template #subTitle><div class="inc-sub">TOP 重点问题 · {{ defectTypeDist.length }} 类</div></template>
              <BaseChart :option="defectPieOpt" class="inc-chart" />
            </ScreenCard>

            <ScreenCard class="inc inc-supplier" :show-corners="false">
              <template #title><div class="inc-title">供应商不良 TOP</div></template>
              <template #subTitle><div class="inc-sub">TOP 重点问题 · {{ stats.topSupplier ? stats.topSupplier.name + ' 居首' : '—' }}</div></template>
              <BaseChart :option="supplierBarOpt" class="inc-chart" />
            </ScreenCard>

            <ScreenCard class="inc inc-trend" :show-corners="false">
              <template #title><div class="inc-title">不良与质量趋势</div></template>
              <template #subTitle><div class="inc-sub">{{ dimension === 'week' ? '各周次' : '各月份' }} · 全量口径 + 良率/PPM</div></template>
              <BaseChart :option="trendOpt" class="inc-chart" />
            </ScreenCard>

            <ScreenCard class="inc inc-ppm" :show-corners="false">
              <template #title><div class="inc-title">电芯 PPM 监控</div></template>
              <template #subTitle><div class="inc-sub">{{ dimension === 'week' ? '各周次' : '各月份' }} · 目标 ≤ 5 · 加权 PPM</div></template>
              <BaseChart :option="ppmOpt" class="inc-chart" />
            </ScreenCard>

            <ScreenCard class="inc inc-risk" :show-corners="false">
              <template #title><div class="inc-title">重大高风险问题追踪</div></template>
              <template #subTitle><div class="inc-sub">未闭环 · 按进度与不良数动态识别</div></template>
              <template #extra>
                <StatusTag type="danger" effect="light" size="small" :text="`${risks.length} 项`" round />
              </template>
              <div class="inc-risk-list">
                <div v-for="(r, i) in risks" :key="r.id" class="inc-risk" @click="openDetail('problem', r.id)">
                  <div class="inc-risk__head">
                    <span class="inc-risk__no" :class="i < 3 ? 'is-top' : ''">{{ i + 1 }}</span>
                    <span class="inc-risk__name" :title="r.description">{{ r.process || r.defectType || r.workshop }} · {{ (r.description || '未填写描述').slice(0, 14) }}</span>
                    <span class="inc-risk__status" :class="riskStatusClass(r.status)">{{ r.status || '未填写' }}</span>
                  </div>
                  <div class="inc-risk__meta">{{ r.workshop }}<template v-if="r.line && r.line !== '—'"> · {{ r.line }}</template> · {{ r.owner || '责任人未填' }} · 节点 {{ r.dueDate || '—' }}</div>
                  <div class="inc-risk__bar"><div class="inc-risk__fill" :style="{ width: Math.round((r.progress || 0) * 100) + '%' }"></div></div>
                </div>
                <div v-if="!risks.length" class="inc-empty">本期无未闭环高风险问题</div>
              </div>
            </ScreenCard>

            <ScreenCard class="inc inc-facts" :show-corners="false">
              <template #title><div class="inc-title">关键事实</div></template>
              <template #subTitle><div class="inc-sub">{{ periodLabel }} · 数据要点</div></template>
              <template #extra>
                <StatusTag type="info" effect="light" size="small" :text="`${facts.length} 条`" round />
              </template>
              <div class="inc-facts-list">
                <p v-for="(f, i) in facts" :key="i" class="inc-fact">
                  <span class="inc-fact__dot" :style="{ background: factColors[i % factColors.length] }"></span>
                  <span v-html="f"></span>
                </p>
              </div>
            </ScreenCard>
          </div>
        </template>

        <!-- ============ 集成车间 ============ -->
        <template v-else-if="activeTab === 'workshop'">
          <div class="inc-subbar">
            <div class="inc-subtabs">
              <button v-for="w in workshopTabs" :key="w.name" :class="{ active: activeWorkshop === w.name }"
                      @click="activeWorkshop = w.name">{{ w.name }}<em>{{ w.qty }}</em></button>
            </div>
            <span class="inc-subhint">{{ periodLabel }} · 其他来料汇总（全量口径）</span>
          </div>
          <StatCardRow :gap="12" :min-card-width="180" :max-card-width="420">
            <StatCard v-for="(c, i) in wsKpis" :key="i"
                      :theme="c.theme" :status="c.status" :title="c.title" :value="c.value"
                      :unit="c.unit" :sub-title="c.subTitle" :icon-type="c.iconType"
                      :count-up="true" animated :animation-delay="i * 60" />
          </StatCardRow>
          <div class="inc-grid inc-grid--workshop">
            <ScreenCard class="inc inc-ws-trend" :show-corners="false">
              <template #title><div class="inc-title">{{ activeWorkshop }} · 良率 / 不良数推移</div></template>
              <template #subTitle><div class="inc-sub">含目标线 · {{ dimension === 'week' ? '各周次' : '各月份' }}</div></template>
              <BaseChart :option="wsYieldOpt" class="inc-chart" />
            </ScreenCard>
            <ScreenCard class="inc inc-ws-process" :show-corners="false">
              <template #title><div class="inc-title">问题类型 / 工序占比</div></template>
              <template #subTitle><div class="inc-sub">TOP 重点问题 · {{ wsRecords.length }} 条</div></template>
              <BaseChart :option="wsProcessOpt" class="inc-chart" />
            </ScreenCard>
            <ScreenCard class="inc inc-ws-status" :show-corners="false">
              <template #title><div class="inc-title">问题处理状态统计</div></template>
              <template #subTitle><div class="inc-sub">TOP 重点问题 · 按状态</div></template>
              <BaseChart :option="wsStatusOpt" class="inc-chart" />
            </ScreenCard>
            <ScreenCard class="inc inc-ws-table" :show-corners="false">
              <template #title><div class="inc-title">{{ activeWorkshop }} · 来料不良问题明细</div></template>
              <template #subTitle><div class="inc-sub">TOP 重点问题 · 点击行查看详情</div></template>
              <template #extra>
                <StatusTag type="info" effect="light" size="small" :text="`${wsRecords.length} 条`" round />
              </template>
              <div class="inc-table-wrap">
                <table class="inc-table">
                  <thead><tr><th>周次</th><th>工序</th><th>物料</th><th>供应商</th><th>不良数</th><th>问题描述</th><th>责任人</th><th>节点</th><th>状态</th></tr></thead>
                  <tbody>
                    <tr v-for="r in wsRecords" :key="r.id" @click="openDetail('problem', r.id)">
                      <td>{{ r.weekLabel }}</td><td>{{ r.process || '—' }}</td>
                      <td :title="r.material">{{ r.material || '—' }}</td><td>{{ r.supplier || '—' }}</td>
                      <td class="num">{{ r.qty }}</td><td class="desc" :title="r.description">{{ r.description || '—' }}</td>
                      <td>{{ r.owner || '—' }}</td><td>{{ r.dueDate || '—' }}</td>
                      <td><span class="inc-status" :class="riskStatusClass(r.status)">{{ r.status || '未填写' }}</span></td>
                    </tr>
                    <tr v-if="!wsRecords.length"><td colspan="9" class="inc-empty">本期该车间暂无 TOP 重点问题</td></tr>
                  </tbody>
                </table>
              </div>
            </ScreenCard>
          </div>
        </template>

        <!-- ============ 电芯专题 ============ -->
        <template v-else-if="activeTab === 'cell'">
          <div class="inc-subbar">
            <div class="inc-subtabs">
              <button :class="{ active: activeCell === 'all' }" @click="activeCell = 'all'" title="本期不良数">全部电芯<em>{{ cellPeriodQty }}</em></button>
              <button v-for="c in cellTabOptions" :key="c.key" :class="{ active: activeCell === c.key }"
                      @click="activeCell = c.key" title="本期不良数">{{ c.label }}<em>{{ c.count }}</em></button>
            </div>
            <span class="inc-subhint">{{ periodLabel }} · 电芯来料汇总（全量口径）· 子 Tab 数字为本期不良数</span>
          </div>
          <StatCardRow :gap="12" :min-card-width="180" :max-card-width="420">
            <StatCard v-for="(c, i) in cellKpis" :key="i"
                      :theme="c.theme" :status="c.status" :title="c.title" :value="c.value"
                      :unit="c.unit" :sub-title="c.subTitle" :icon-type="c.iconType"
                      :count-up="true" animated :animation-delay="i * 60" />
          </StatCardRow>
          <div class="inc-grid inc-grid--cell">
            <ScreenCard class="inc inc-cell-ppm" :show-corners="false">
              <template #title><div class="inc-title">PPM 趋势（目标 ≤ 5）</div></template>
              <template #subTitle><div class="inc-sub">{{ dimension === 'week' ? '各周次' : '各月份' }} · 加权 PPM + 达标线</div></template>
              <BaseChart :option="cellPpmOpt" class="inc-chart" />
            </ScreenCard>
            <ScreenCard class="inc inc-cell-type" :show-corners="false">
              <template #title><div class="inc-title">不良类型分布</div></template>
              <template #subTitle><div class="inc-sub">TOP 重点问题 · {{ cellRecords.length }} 条</div></template>
              <BaseChart :option="cellTypeOpt" class="inc-chart" />
            </ScreenCard>
            <ScreenCard class="inc inc-cell-board" :show-corners="false">
              <template #title><div class="inc-title">各基地 PPM 达标看板</div></template>
              <template #subTitle><div class="inc-sub">{{ periodLabel }} · 按型号 / 基地动态汇总</div></template>
              <div class="inc-board">
                <div v-for="b in cellBoard" :key="b.key" class="inc-board-item" :class="ppmLevel(b.ppm)">
                  <span class="inc-board-tag">{{ b.ppm > 5 ? '超标' : '达标' }}</span>
                  <b class="inc-board-value">{{ fmtPpm(b.ppm) }}</b>
                  <span class="inc-board-label">{{ b.name }}</span>
                  <span class="inc-board-sub">{{ b.periodLabel }} · 投入 {{ fmt(b.input) }}</span>
                </div>
                <div v-if="!cellBoard.length" class="inc-empty">暂无汇总数据</div>
              </div>
            </ScreenCard>
            <ScreenCard class="inc inc-cell-table" :show-corners="false">
              <template #title><div class="inc-title">电芯问题明细</div></template>
              <template #subTitle><div class="inc-sub">TOP 重点问题 · 点击行查看详情</div></template>
              <template #extra>
                <StatusTag type="info" effect="light" size="small" :text="`${cellRecords.length} 条`" round />
              </template>
              <div class="inc-table-wrap">
                <table class="inc-table">
                  <thead><tr><th>周期</th><th>线体 / 基地</th><th>电芯型号</th><th>不良类型</th><th>不良数</th><th>问题描述</th><th>责任人</th><th>节点</th><th>状态</th></tr></thead>
                  <tbody>
                    <tr v-for="r in cellRecords" :key="r.id" @click="openDetail('problem', r.id)">
                      <td>{{ dimension === 'week' ? r.weekLabel : r.monthLabel }}</td><td>{{ r.line }}</td><td>{{ r.cellModel || '—' }}</td>
                      <td>{{ r.defectType || '—' }}</td><td class="num">{{ r.qty }}</td>
                      <td class="desc" :title="r.description">{{ r.description || '—' }}</td>
                      <td>{{ r.owner || '—' }}</td><td>{{ r.dueDate || '—' }}</td>
                      <td><span class="inc-status" :class="riskStatusClass(r.status)">{{ r.status || '未填写' }}</span></td>
                    </tr>
                    <tr v-if="!cellRecords.length"><td colspan="9" class="inc-empty">当前筛选下暂无 TOP 重点问题</td></tr>
                  </tbody>
                </table>
              </div>
            </ScreenCard>
          </div>
        </template>

        <!-- ============ 追溯索赔 ============ -->
        <template v-else>
          <StatCardRow :gap="12" :min-card-width="180" :max-card-width="420">
            <StatCard v-for="(c, i) in traceKpis" :key="i"
                      :theme="c.theme" :status="c.status" :title="c.title" :value="c.value"
                      :unit="c.unit" :sub-title="c.subTitle" :icon-type="c.iconType"
                      :count-up="true" animated :animation-delay="i * 60" />
          </StatCardRow>
          <div class="inc-grid inc-grid--trace">
            <ScreenCard class="inc inc-tr-supplier" :show-corners="false">
              <template #title><div class="inc-title">供应商不良 TOP</div></template>
              <template #subTitle><div class="inc-sub">TOP 重点问题 · {{ periodLabel }}</div></template>
              <BaseChart :option="supplierBarOpt" class="inc-chart" />
            </ScreenCard>
            <ScreenCard class="inc inc-tr-close" :show-corners="false">
              <template #title><div class="inc-title">供应商问题闭环率</div></template>
              <template #subTitle><div class="inc-sub">按供应商累计 · 低闭环优先</div></template>
              <BaseChart :option="supplierCloseOpt" class="inc-chart" />
            </ScreenCard>
            <ScreenCard class="inc inc-tr-claims" :show-corners="false">
              <template #title><div class="inc-title">索赔台账</div></template>
              <template #subTitle><div class="inc-sub">{{ periodLabel }} · 金额 = 数量 × 单价</div></template>
              <template #extra>
                <StatusTag type="info" effect="light" size="small" :text="`${claimRows.length} 条`" round />
              </template>
              <div class="inc-table-wrap">
                <table class="inc-table">
                  <thead><tr><th>编号</th><th>周期</th><th>供应商</th><th>物料</th><th>责任判定</th><th>数量</th><th>单价</th><th>金额</th><th>状态</th></tr></thead>
                  <tbody>
                    <tr v-for="c in claimRows" :key="c.id" @click="openDetail('claim', c.id)">
                      <td class="hl">{{ c.claimNo }}</td><td>{{ c.weekLabel }}</td><td>{{ c.supplier || '—' }}</td>
                      <td :title="c.material">{{ c.material || '—' }}</td><td>{{ c.responsibility || '—' }}</td>
                      <td class="num">{{ c.qty }}</td><td class="num">{{ c.price ? '¥' + fmt(c.price) : '—' }}</td>
                      <td class="num warn">{{ c.amount ? '¥' + fmt(c.amount) : '待统计' }}</td>
                      <td><span class="inc-status" :class="riskStatusClass(c.status)">{{ c.status || '—' }}</span></td>
                    </tr>
                    <tr v-if="!claimRows.length"><td colspan="9" class="inc-empty">本期暂无索赔记录</td></tr>
                  </tbody>
                </table>
              </div>
            </ScreenCard>
            <ScreenCard class="inc inc-tr-overview" :show-corners="false">
              <template #title><div class="inc-title">索赔全景</div></template>
              <template #subTitle><div class="inc-sub">索赔流程进展 · 按台账状态自动统计</div></template>
              <div class="inc-claim-stats">
                <div class="inc-claim-stat"><b>{{ claimOverview.count }}</b><span>索赔件数</span></div>
                <div class="inc-claim-stat is-danger"><b>¥{{ fmt(claimOverview.amount) }}</b><span>累计金额</span></div>
                <div class="inc-claim-stat is-warn"><b>{{ claimOverview.pending }}</b><span>待处理件数</span></div>
                <div class="inc-claim-stat is-success"><b>{{ claimOverview.paidAmount ? '¥' + fmt(claimOverview.paidAmount) : '—' }}</b><span>已赔付金额</span></div>
              </div>
              <div class="inc-flow-title">索赔流程进展</div>
              <div class="inc-flow">
                <template v-for="(s, i) in claimOverview.steps" :key="s.label">
                  <div class="inc-flow-step" :class="{ active: i === claimOverview.reached, done: i < claimOverview.reached }">
                    <b>{{ s.count }}</b><span>{{ s.label }}</span>
                  </div>
                  <span v-if="i < claimOverview.steps.length - 1" class="inc-flow-arrow">›</span>
                </template>
              </div>
              <div class="inc-claim-latest" v-if="claimOverview.latest">
                <b>{{ claimOverview.latest.claimNo }}</b> · {{ claimOverview.latest.supplier || '—' }} · {{ claimOverview.latest.material || '—' }}<br/>
                责任判定：{{ claimOverview.latest.responsibility || '待判定' }} ｜ 发起人：{{ claimOverview.latest.owner || '—' }}<br/>
                依据：{{ claimOverview.latest.basis || claimOverview.latest.remark || '—' }}
              </div>
              <div class="inc-claim-latest is-empty" v-else>本期暂无索赔登记</div>
            </ScreenCard>
          </div>
        </template>
      </div>
    </template>

    <IncomingDetail v-model="detailVisible" :model="model" :dimension="dimension"
                    :periods="periods" :initial-period="selectedPeriod" :title="detailTitle"
                    :focus-tab="detailFocus.tab" :focus-id="detailFocus.id" />
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import ScreenHeader from '@/components/layout/ScreenHeader.vue'
import ScreenCard from '@/components/common/ScreenCard.vue'
import StatCard from '@/components/common/StatCard.vue'
import StatCardRow from '@/components/common/StatCardRow.vue'
import SummaryBar from '@/components/common/SummaryBar.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import BaseChart from '@/components/chart/BaseChart.vue'
import IncomingDetail from './IncomingDetail.vue'
import { loadData } from '@/utils/dataLoader.js'
import {
  parseIncoming, statsForPeriod, ppmSeries,
  workshopYieldSeries, cellModelOptions, cellBaseBoard, supplierCloseDist, riskRecords,
} from '@/utils/parseIncoming.js'
import {
  chartC, axisStyle, valueAxisStyle, tooltipStyle, legendStyle,
  gridStyle, barGradient, areaGradient, paletteAt, lineStyle, pieItemStyle,
} from '@/utils/chartTheme.js'
import { showLabel } from '@/utils/chartOption.js'
import { escapeHtml } from '@/utils/html.js'

const loading = ref(true)
const error = ref('')
const model = ref(null)
const dimension = ref('week')
const selectedPeriod = ref('all')
const detailVisible = ref(false)
const detailFocus = ref({ tab: '', id: '' })
const activeTab = ref('overview')
const activeWorkshop = ref('')
const activeCell = ref('all')

const tabDefs = computed(() => [
  { key: 'overview', label: '总览驾驶舱', icon: '📊', count: kpiCards.value.length },
  { key: 'workshop', label: '集成车间详情', icon: '🏭', count: workshopTabs.value.length },
  { key: 'cell', label: '电芯质量专题', icon: '🔋', count: cellTabOptions.value.length },
  { key: 'trace', label: '追溯闭环与索赔', icon: '🔍', count: claimRows.value.length },
])

const factColors = [chartC.primary, chartC.info, chartC.warning, chartC.success, chartC.danger, chartC.accent]
const pct = (v, total) => (total > 0 ? Math.round(v / total * 100) : 0)
const fmt = v => (v == null || isNaN(+v)) ? '—' : (+v).toLocaleString('zh-CN')
const fmtPpm = v => (v == null || isNaN(+v)) ? '—' : (+v).toFixed(1)
const riskStatusClass = s => (/已完成|已关闭|已赔付/.test(s || '') ? 'is-done' : /进行中|待|分析/.test(s || '') ? 'is-warn' : 'is-doing')
const ppmLevel = p => p > 5 ? 'is-danger' : p >= 2 ? 'is-warn' : 'is-ok'

function defaultPeriodFor(d) {
  const list = d === 'week' ? model.value?.weeks : model.value?.months
  if (!list?.length) return 'all'
  const withTop = list.find(p => (p.stats?.totalCount || 0) > 0)
  if (withTop) return withTop.key
  const withVolume = list.find(p => (p.volume?.totalQty || 0) > 0)
  return withVolume?.key || list[0].key
}

onMounted(async () => {
  try {
    const [issueRaw, claimRaw] = await Promise.all([
      loadData('来料问题台账.json'),
      loadData('索赔台账.json'),
    ])
    model.value = parseIncoming(issueRaw.sheets || [], claimRaw.sheets || [])
    selectedPeriod.value = defaultPeriodFor(dimension.value)
    // 优先选「本期有 TOP 记录」的全量高发车间，避免默认落在无明细的车间上
    const withTop = workshopTabs.value.find(w => (stats.value.workshopDist || [])
      .some(x => x.name === w.name && x.count > 0))
    activeWorkshop.value = withTop?.name || volume.value.topWorkshop?.name || workshopTabs.value[0]?.name || ''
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
const periodLabel = computed(() => {
  if (selectedPeriod.value === 'all') return dimension.value === 'week' ? '全部周次' : '全部月份'
  return periods.value.find(p => p.key === selectedPeriod.value)?.label || selectedPeriod.value
})
const stats = computed(() => statsForPeriod(model.value, dimension.value, selectedPeriod.value) || {
  totalQty: 0, totalCount: 0, workshopCount: 0, lineCount: 0, openCount: 0, closedCount: 0,
  closeRate: 0, avgProgress: 0, topWorkshop: null, topSupplier: null, topDefectType: null,
  top2WorkshopRate: 0, workshopDist: [], lineDist: [], supplierDist: [], defectTypeDist: [],
  statusDist: [], categoryDist: [], processDist: [], claims: { count: 0, amount: 0, pendingCount: 0, closeRate: 0 },
})
const claimStats = computed(() => stats.value.claims || { count: 0, amount: 0, pendingCount: 0, closeRate: 0, statusDist: [] })
const volume = computed(() => stats.value.volume || {
  totalQty: 0, totalInput: 0, ppm: 0, cellQty: 0, otherQty: 0, workshopDist: [], workshopCount: 0,
})
// 周/月切换或改周期后，车间子 Tab 可能变化；及时把选中项落到新周期有数据的车间
watch([dimension, selectedPeriod], () => {
  const names = (volume.value.workshopDist || []).filter(w => w.qty > 0).map(w => w.name)
  if (names.length && !names.includes(activeWorkshop.value)) activeWorkshop.value = names[0]
})
const defectTypeDist = computed(() => stats.value.defectTypeDist || [])
const periodRecords = computed(() => {
  if (!model.value) return []
  if (selectedPeriod.value === 'all') return model.value.problems
  const f = dimension.value === 'week' ? 'weekKey' : 'monthKey'
  return model.value.problems.filter(r => r[f] === selectedPeriod.value)
})
const claimRows = computed(() => {
  if (!model.value) return []
  if (selectedPeriod.value === 'all') return model.value.claims
  const f = dimension.value === 'week' ? 'weekKey' : 'monthKey'
  return model.value.claims.filter(r => r[f] === selectedPeriod.value)
})
const risks = computed(() => riskRecords(periodRecords.value, 5))

const cover = computed(() => {
  const m = model.value
  if (!m) return { workshops: 0, cellModels: 0, problems: 0, bases: 0 }
  return {
    workshops: (m.overallVolume?.workshopDist || []).filter(x => x.qty > 0).length,
    cellModels: new Set(m.cellSummary.filter(r => r.cellModel).map(r => r.cellModel)).size,
    problems: m.problems.length,
    bases: new Set(m.cellSummary.filter(r => r.base).map(r => r.base)).size,
  }
})

/* ============ 总览 ============ */
const kpiCards = computed(() => {
  const s = stats.value
  const v = volume.value
  const cs = claimStats.value
  return [
    { theme: 'kpi-side', status: 'danger', title: '来料不良数（全量）', value: v.totalQty, unit: '件',
      subTitle: `电芯 ${v.cellQty} · 其他 ${v.otherQty} · ${periodLabel.value}`, iconType: 'x_y_up' },
    { theme: 'kpi-side', status: v.yieldRate >= v.targetYield ? 'success' : 'warning', title: '综合来料良率',
      value: v.yieldRate || '—', unit: '%', subTitle: `全量加权 · 目标 ${v.targetYield || '—'}%`, iconType: 'right' },
    { theme: 'kpi-side', status: 'info', title: '电芯综合 PPM', value: v.cellPpm || v.ppm, unit: '',
      subTitle: `投入 ${v.totalInput ? (v.totalInput / 1e4).toFixed(0) + '万' : '—'} · 目标 ≤ 5`, iconType: 'x_y_up' },
    { theme: 'kpi-side', status: v.cellPassRate >= 80 ? 'success' : 'warning', title: '电芯指标达标率',
      value: v.cellPassRate || 0, unit: '%', subTitle: '按电芯汇总合格判定', iconType: 'right' },
    { theme: 'kpi-side', status: 'primary', title: 'TOP 问题记录', value: s.totalCount, unit: '条',
      subTitle: `电芯 ${s.cellCount} · 其他 ${s.otherCount} · 重点问题台账`, iconType: 'text_card' },
    { theme: 'kpi-side', status: cs.amount ? 'danger' : 'success', title: '索赔金额',
      value: cs.amount ? `¥${fmt(cs.amount)}` : 0, unit: '',
      subTitle: `${cs.count} 件 · ${cs.pendingCount} 件待处理`, iconType: 'warning' },
  ]
})

const summary = computed(() => {
  const s = stats.value
  const v = volume.value
  const cs = claimStats.value
  const top = v.topWorkshop
  const topType = s.topDefectType
  const alert = v.yieldRate > 0 && v.targetYield > 0 && v.yieldRate < v.targetYield
  const text = `本期（${periodLabel.value}）全量来料不良 ${v.totalQty} 件、投入 ${v.totalInput ? fmt(v.totalInput) : '—'}，全量 PPM ${v.ppm}，综合良率 ${v.yieldRate || '—'}%` +
    (top ? `；${top.name} 车间 ${top.qty} 件居首` : '') +
    `。TOP 重点问题 ${s.totalCount} 条` +
    (topType?.name && topType.name !== '未填写' ? `，主要不良类型 ${topType.name}（${topType.value} 件）` : '') +
    `，闭环率 ${s.closeRate}%` +
    (cs.count ? `；索赔 ${cs.count} 件 / ¥${fmt(cs.amount)}` : '') +
    (alert ? '，良率未达目标，需重点关注。' : '。')
  return {
    type: alert || s.closeRate < 60 ? 'warning' : 'success',
    icon: alert || s.closeRate < 60 ? 'warning' : 'check',
    text,
    tags: [
      { text: `全量${v.totalQty}件`, type: 'danger' },
      { text: `良率${v.yieldRate || '—'}%`, type: alert ? 'warning' : 'success' },
      { text: `PPM${v.ppm}`, type: v.ppm > 100 ? 'warning' : 'info' },
      { text: `TOP${s.totalCount}条`, type: 'info' },
      { text: `索赔${cs.count}件`, type: cs.amount ? 'danger' : 'info' },
    ],
  }
})

const facts = computed(() => {
  const s = stats.value
  const v = volume.value
  const list = []
  const top = v.topWorkshop
  if (top) list.push(`<b>全量不良集中车间：</b>${escapeHtml(top.name)} ${top.qty} 件，占全量 ${pct(top.qty, v.totalQty)}%（全量 ${v.totalQty} 件 / 投入 ${v.totalInput ? fmt(v.totalInput) : '—'}）。`)
  if (v.ppm) list.push(`<b>全量质量水平：</b>PPM ${v.ppm}、综合良率 ${v.yieldRate || '—'}%（目标 ${v.targetYield || '—'}%），其中电芯 ${v.cellQty} 件、其他来料 ${v.otherQty} 件。`)
  if (v.top2WorkshopRate >= 50) list.push(`<b>关键少数明显：</b>Top2 车间合计占全量 ${v.top2WorkshopRate}%，优先资源应投向高发车间。`)
  if (s.topSupplier?.name && s.topSupplier.name !== '未填写') {
    list.push(`<b>TOP 问题主要来源：</b>${escapeHtml(s.topSupplier.name)} 涉及 ${s.topSupplier.qty} 件（${s.topSupplier.count} 条重点问题）。`)
  }
  if (s.openCount) list.push(`<b>TOP 闭环待办：</b>${s.openCount} 条重点问题未闭环，平均整改进度 ${s.avgProgress}%。`)
  if (claimStats.value.amount) list.push(`<b>索赔进展：</b>累计索赔 ¥${fmt(claimStats.value.amount)}，其中 ${claimStats.value.pendingCount} 件待处理。`)
  return list
})

/* ============ 车间专题 ============ */
const workshopTabs = computed(() => (volume.value.workshopDist || []).filter(w => w.qty > 0))
const wsRecords = computed(() => periodRecords.value.filter(r => r.workshop === activeWorkshop.value))
// 推移图展示全周期趋势（不受单点周期筛选限制），周期选择器只作用于 KPI/明细
const wsYield = computed(() => workshopYieldSeries(model.value, activeWorkshop.value, dimension.value, 'all'))
const wsLatest = computed(() => wsYield.value[wsYield.value.length - 1] || null)
const wsKpis = computed(() => {
  const w = workshopTabs.value.find(x => x.name === activeWorkshop.value)
  const open = wsRecords.value.filter(r => !/已完成|已关闭/.test(r.status || '')).length
  const byProcess = new Map()
  for (const r of wsRecords.value) {
    // 其他来料有工序，电芯类用不良类型兜底，避免 KPI 显示 —
    const k = r.process || r.defectType || r.category || '未分类'
    byProcess.set(k, (byProcess.get(k) || 0) + (r.qty || 0))
  }
  const top = [...byProcess.entries()].sort((a, b) => b[1] - a[1])[0]
  return [
    { theme: 'kpi-side', status: 'danger', title: '本期不良数', value: w?.qty || 0, unit: '件',
      subTitle: `${activeWorkshop.value} · ${periodLabel.value}`, iconType: 'x_y_up' },
    { theme: 'kpi-side', status: wsLatest.value && wsLatest.value.yieldRate >= wsLatest.value.targetRate ? 'success' : 'warning',
      title: '良率 / 批次合格率', value: wsLatest.value?.yieldRate ?? '—', unit: '%',
      subTitle: wsLatest.value ? `目标 ${wsLatest.value.targetRate}% · ${wsLatest.value.label}` : '按指标', iconType: 'right' },
    { theme: 'kpi-side', status: 'warning', title: '最大单项占比', value: top ? pct(top[1], w?.qty || 0) : '—', unit: '%',
      subTitle: top ? `${top[0]} · ${top[1]} 件` : '—', iconType: 'right' },
    { theme: 'kpi-side', status: 'info', title: '物料上线数', value: wsLatest.value?.input || '—', unit: '',
      subTitle: '本期投入 · 全量口径', iconType: 'text_card' },
    { theme: 'kpi-side', status: open ? 'danger' : 'success', title: '未闭环问题', value: open, unit: '项',
      subTitle: `${wsRecords.value.length} 条重点问题累计在跟`, iconType: 'warning' },
  ]
})

/* ============ 电芯专题 ============ */
const cellSummaryAll = computed(() => model.value?.cellSummary || [])
// 子 Tab 的数值必须跟随当前维度 / 周期，不能拿全量行当常量
// 这里用「本期不良数」而不是行数：行数在部分周次恰好相同，看起来仍像写死
const cellSummaryPeriod = computed(() => {
  if (selectedPeriod.value === 'all') return cellSummaryAll.value
  const f = dimension.value === 'week' ? 'weekKey' : 'monthKey'
  return cellSummaryAll.value.filter(r => r[f] === selectedPeriod.value)
})
const cellPeriodQty = computed(() => cellSummaryPeriod.value.reduce((s, r) => s + (Number(r.qty) || 0), 0))
const cellTabOptions = computed(() => {
  const map = new Map()
  for (const r of cellSummaryPeriod.value) {
    if (!r.cellModel) continue
    const cur = map.get(r.cellModel) || { key: r.cellModel, label: `${r.cellModel} 电芯`, count: 0 }
    cur.count += Number(r.qty) || 0
    map.set(r.cellModel, cur)
  }
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key, 'zh-CN', { numeric: true }))
})
// 切换周期后，若原选型号在当期没有汇总数据，回落到「全部电芯」
watch([dimension, selectedPeriod], () => {
  if (activeCell.value !== 'all' && !cellTabOptions.value.some(c => c.key === activeCell.value)) {
    activeCell.value = 'all'
  }
})
const cellOption = computed(() => activeCell.value === 'all' ? null : { cellModel: activeCell.value })
const cellBoard = computed(() => cellBaseBoard(model.value, dimension.value, selectedPeriod.value, cellOption.value))
const cellRows = computed(() => cellSummaryAll.value.filter(r =>
  !cellOption.value || r.cellModel === cellOption.value.cellModel))
// 当前周期的电芯汇总行（KPI 用）；推移图用全周期 cellRows
// 关键：必须按当前维度的字段筛选并「聚合」，不能再按 weekNo 取某一行，
// 否则月度会落到当月最后一个周次，看起来和周度完全一样。
const cellPeriodField = computed(() => dimension.value === 'week' ? 'weekKey' : 'monthKey')
function aggregateCellPeriod(rows, label) {
  const qty = rows.reduce((s, r) => s + (Number(r.qty) || 0), 0)
  const input = rows.reduce((s, r) => s + (Number(r.input) || 0), 0)
  const judged = rows.length
  const pass = rows.filter(r => /合格/.test(r.pass || '') && !/不合格/.test(r.pass || '')).length
  return {
    qty, input, judged, pass, label,
    ppm: input ? +(qty / input * 1e6).toFixed(1) : 0,
    passRate: judged ? Math.round(pass / judged * 100) : 0,
  }
}
const cellPeriodRows = computed(() => cellRows.value.filter(r =>
  selectedPeriod.value === 'all' || r[cellPeriodField.value] === selectedPeriod.value))
const cellCurrent = computed(() => aggregateCellPeriod(cellPeriodRows.value, periodLabel.value))
// periods 已按倒序排列，当前项的后一项就是上一个周期
const cellPrevPeriod = computed(() => {
  if (selectedPeriod.value === 'all') return null
  const idx = periods.value.findIndex(p => p.key === selectedPeriod.value)
  return idx >= 0 ? (periods.value[idx + 1] || null) : null
})
const cellPrev = computed(() => {
  const p = cellPrevPeriod.value
  if (!p) return null
  const rows = cellRows.value.filter(r => r[cellPeriodField.value] === p.key)
  return aggregateCellPeriod(rows, p.label)
})
const cellRecords = computed(() => periodRecords.value.filter(r => r.source === 'cell' &&
  (!cellOption.value || r.cellModel === cellOption.value.cellModel)))
const cellKpis = computed(() => {
  const current = cellCurrent.value
  const prev = cellPrev.value
  // 上期 PPM 极小（如占位周）时环比率会失真，超过 500% 用「>500%」表达避免误导
  const ratio = prev?.ppm ? ((current.ppm - prev.ppm) / prev.ppm) * 100 : null
  const delta = ratio == null ? '—' : (Math.abs(ratio) > 500 ? (ratio > 0 ? '>500%' : '<-500%') : ratio.toFixed(1) + '%')
  const ok = current.judged > 0 && current.ppm <= 5
  return [
    { theme: 'kpi-side', status: 'cyan', title: '登记问题数', value: cellRecords.value.length, unit: '项',
      subTitle: activeCell.value === 'all' ? '全部电芯' : `${activeCell.value} 电芯 · TOP 台账`, iconType: 'text_card' },
    { theme: 'kpi-side', status: 'info', title: '本期投入电芯', value: current.input ? fmt(current.input) : '—', unit: '',
      subTitle: current.label, iconType: 'text_card' },
    { theme: 'kpi-side', status: current.ppm > 5 ? 'danger' : 'success', title: '本期 PPM', value: fmtPpm(current.ppm), unit: '',
      subTitle: current.ppm > 5 ? '超标（目标 ≤ 5）' : '达标（目标 ≤ 5）', iconType: 'x_y_up' },
    { theme: 'kpi-side', status: ratio == null ? 'info' : (ratio <= 0 ? 'success' : 'danger'), title: '环比上期', value: delta, unit: '',
      subTitle: prev ? `${prev.label} PPM ${fmtPpm(prev.ppm)}` : '—', iconType: 'x_y_up' },
    { theme: 'kpi-side', status: ok ? 'success' : 'warning', title: '达标情况', value: current.judged ? (ok ? '达标' : '不达标') : '—', unit: '',
      subTitle: `目标 PPM ≤ 5 · 达标行 ${current.pass}/${current.judged}`, iconType: 'right' },
  ]
})

/* ============ 追溯 ============ */
// 闭环率按「累计」口径（原型设计为明细登记累计），不受单点周期筛选影响
const supplierClose = computed(() => supplierCloseDist(model.value?.problems || []))
const traceKpis = computed(() => {
  const s = stats.value
  const cs = claimStats.value
  const suppliers = new Set(periodRecords.value.map(r => r.supplier).filter(x => x && x !== '未填写'))
  const materials = new Set(periodRecords.value.map(r => r.material).filter(Boolean))
  return [
    { theme: 'kpi-side', status: 'cyan', title: '涉及供应商', value: suppliers.size, unit: '家', subTitle: 'TOP 问题追溯登记', iconType: 'text_card' },
    { theme: 'kpi-side', status: 'cyan', title: '涉及物料', value: materials.size, unit: '项', subTitle: '可下钻至明细', iconType: 'text_card' },
    { theme: 'kpi-side', status: s.closeRate >= 80 ? 'success' : 'warning', title: '问题闭环率', value: s.closeRate, unit: '%', subTitle: `${s.closedCount}/${s.totalCount} 已闭环`, iconType: 'right' },
    { theme: 'kpi-side', status: 'warning', title: '索赔件数', value: cs.count, unit: '件', subTitle: `${cs.pendingCount} 件处理中`, iconType: 'warning' },
    { theme: 'kpi-side', status: cs.amount ? 'danger' : 'success', title: '索赔金额', value: cs.amount ? `¥${fmt(cs.amount)}` : '待统计', unit: '', subTitle: `数量 × 单价`, iconType: 'warning' },
  ]
})
const claimOverview = computed(() => {
  const cl = claimRows.value
  const amount = cl.reduce((s, c) => s + (c.amount || 0), 0)
  const paid = cl.filter(c => /已赔付|已关闭/.test(c.status || '')).reduce((s, c) => s + (c.amount || 0), 0)
  const defs = [
    { label: '待发起', re: /待发起/ },
    { label: '已发起', re: /已发起|供应商确认/ },
    { label: '协商中', re: /协商中/ },
    { label: '已赔付', re: /已赔付|已关闭/ },
  ]
  const steps = defs.map(d => ({ label: d.label, count: cl.filter(c => d.re.test(c.status || '')).length }))
  const reached = steps.map((s, i) => s.count > 0 ? i : -1).reduce((a, b) => Math.max(a, b), -1)
  return {
    count: cl.length, amount, paidAmount: paid,
    pending: cl.filter(c => !/已赔付|已关闭/.test(c.status || '')).length,
    steps, reached, latest: cl[cl.length - 1] || null,
  }
})

/* ============ 图表 ============ */
const workshopBarOpt = computed(() => {
  const d = volume.value.workshopDist
  const topMap = new Map((stats.value.workshopDist || []).map(x => [x.name, x.count]))
  return {
    tooltip: tooltipStyle({ trigger: 'axis', axisPointer: { type: 'shadow' } }),
    legend: legendStyle({ data: ['全量不良数', 'TOP问题条数'], top: 0 }),
    grid: gridStyle({ top: 34, right: 16, bottom: 4, left: 4 }),
    xAxis: { type: 'category', data: d.map(x => x.name), ...axisStyle() },
    yAxis: [
      { type: 'value', name: '件', ...valueAxisStyle() },
      { type: 'value', name: '条', ...valueAxisStyle({ splitLine: { show: false } }) },
    ],
    series: [
      { name: '全量不良数', type: 'bar', barWidth: '38%', barMaxWidth: 40, data: d.map(x => x.qty),
        itemStyle: { color: barGradient(chartC.danger), borderRadius: [4, 4, 0, 0] }, ...showLabel(chartC.onPrimary) },
      { name: 'TOP问题条数', type: 'line', yAxisIndex: 1, smooth: true, symbolSize: 6,
        data: d.map(x => topMap.get(x.name) || 0), lineStyle: lineStyle(chartC.accent), itemStyle: { color: chartC.accent } },
    ],
  }
})

const defectPieOpt = computed(() => {
  const d = defectTypeDist.value.filter(x => x.name !== '未填写')
  return {
    tooltip: tooltipStyle({ trigger: 'item', formatter: '{b}: {c} ({d}%)' }),
    legend: legendStyle({ type: 'scroll', bottom: 0 }),
    series: [{
      name: '不良类型', type: 'pie', radius: ['40%', '66%'], center: ['50%', '44%'],
      itemStyle: pieItemStyle(), label: { color: chartC.textMuted, fontSize: 10, formatter: '{d}%' },
      data: d.map((x, i) => ({ ...x, itemStyle: { color: paletteAt(i) } })),
    }],
  }
})

const supplierBarOpt = computed(() => {
  const d = [...stats.value.supplierDist]
    .filter(x => x.name !== '未填写' && x.qty > 0)
    .sort((a, b) => a.qty - b.qty).slice(-8)
  const max = Math.max(1, ...d.map(x => x.qty))
  return {
    tooltip: tooltipStyle({ trigger: 'axis', axisPointer: { type: 'shadow' } }),
    grid: gridStyle({ top: 12, right: 34, bottom: 4, left: 4 }),
    xAxis: { type: 'value', ...valueAxisStyle() },
    yAxis: { type: 'category', data: d.map(x => x.name), ...axisStyle() },
    series: [{
      name: '不良数', type: 'bar', barWidth: '56%', barMaxWidth: 20, barMinHeight: 2,
      data: d.map(x => ({ value: x.qty, itemStyle: { color: barGradient(x.qty >= max * 0.6 ? chartC.danger : chartC.primary) } })),
      itemStyle: { borderRadius: [0, 4, 4, 0] },
      label: { show: true, position: 'right', color: chartC.textMuted, fontSize: 9 },
    }],
  }
})

/** 总览趋势：其他/电芯不良堆叠 + 综合良率 + 电芯 PPM（原型四系列） */
const trendOpt = computed(() => {
  const ps = [...periods.value].sort((a, b) => (a.no || 0) - (b.no || 0))
  return {
    tooltip: tooltipStyle({ trigger: 'axis' }),
    legend: legendStyle({ data: ['其他来料不良', '电芯不良', '综合良率', '电芯PPM'], top: 0 }),
    grid: gridStyle({ top: 34, right: 52, bottom: 4, left: 4 }),
    xAxis: { type: 'category', boundaryGap: false, data: ps.map(p => p.label), ...axisStyle() },
    yAxis: [
      { type: 'value', name: '件', ...valueAxisStyle() },
      { type: 'value', name: '% / PPM', ...valueAxisStyle({ splitLine: { show: false } }) },
    ],
    series: [
      { name: '其他来料不良', type: 'bar', stack: 'bad', barMaxWidth: 22,
        data: ps.map(p => p.volume?.otherQty || 0), itemStyle: { color: chartC.primary } },
      { name: '电芯不良', type: 'bar', stack: 'bad', barMaxWidth: 22,
        data: ps.map(p => p.volume?.cellQty || 0), itemStyle: { color: chartC.accent } },
      { name: '综合良率', type: 'line', yAxisIndex: 1, smooth: true, symbolSize: 5,
        data: ps.map(p => p.volume?.yieldRate || 0), lineStyle: lineStyle(chartC.success), itemStyle: { color: chartC.success } },
      { name: '电芯PPM', type: 'line', yAxisIndex: 1, smooth: true, symbolSize: 5,
        data: ps.map(p => p.volume?.cellPpm || 0), lineStyle: lineStyle(chartC.danger, { type: 'dashed' }), itemStyle: { color: chartC.danger } },
    ],
  }
})

const ppmOpt = computed(() => {
  const series = ppmSeries(model.value, 'all', dimension.value).sort((a, b) => (a.no || 0) - (b.no || 0))
  return {
    tooltip: tooltipStyle({ trigger: 'axis' }),
    legend: legendStyle({ data: ['加权PPM', '达标率'], top: 0 }),
    grid: gridStyle({ top: 34, right: 40, bottom: 4, left: 4 }),
    xAxis: { type: 'category', data: series.map(p => p.label), ...axisStyle() },
    yAxis: [
      { type: 'value', name: 'PPM', ...valueAxisStyle() },
      { type: 'value', name: '%', min: 0, max: 100, ...valueAxisStyle({ splitLine: { show: false } }) },
    ],
    series: [
      { name: '加权PPM', type: 'bar', barMaxWidth: 26, data: series.map(p => ({
          value: p.ppm, itemStyle: { color: barGradient(p.ppm > 5 ? chartC.danger : chartC.success), borderRadius: [4, 4, 0, 0] },
        })), ...showLabel(chartC.onPrimary),
        markLine: { silent: true, symbol: 'none', lineStyle: { type: 'dashed', color: chartC.warning, width: 1 },
          label: { color: chartC.warning, fontSize: 10, formatter: '目标 5' }, data: [{ yAxis: 5 }] } },
      { name: '达标率', type: 'line', yAxisIndex: 1, smooth: true, symbolSize: 5,
        data: series.map(p => p.passRate), lineStyle: lineStyle(chartC.info), itemStyle: { color: chartC.info } },
    ],
  }
})

const wsYieldOpt = computed(() => {
  const d = wsYield.value
  return {
    tooltip: tooltipStyle({ trigger: 'axis' }),
    legend: legendStyle({ data: ['不良数', '良率', '目标良率'], top: 0 }),
    grid: gridStyle({ top: 34, right: 52, bottom: 4, left: 4 }),
    xAxis: { type: 'category', data: d.map(x => x.label), ...axisStyle() },
    yAxis: [
      { type: 'value', name: '件', ...valueAxisStyle() },
      { type: 'value', name: '%', min: 95, max: 100.5, ...valueAxisStyle({ splitLine: { show: false } }) },
    ],
    series: [
      { name: '不良数', type: 'bar', barMaxWidth: 24, data: d.map(x => x.qty),
        itemStyle: { color: barGradient(chartC.warning), borderRadius: [4, 4, 0, 0] }, ...showLabel(chartC.onPrimary) },
      { name: '良率', type: 'line', yAxisIndex: 1, smooth: true, symbolSize: 6,
        data: d.map(x => x.yieldRate), lineStyle: lineStyle(chartC.success), itemStyle: { color: chartC.success },
        tooltip: { valueFormatter: v => v == null ? '—' : (+v).toFixed(3) + '%' } },
      { name: '目标良率', type: 'line', yAxisIndex: 1, symbol: 'none',
        data: d.map(x => x.targetRate), lineStyle: lineStyle(chartC.danger, { type: 'dashed' }), itemStyle: { color: chartC.danger },
        tooltip: { valueFormatter: v => v == null ? '—' : (+v).toFixed(2) + '%' } },
    ],
  }
})

const wsProcessOpt = computed(() => {
  const map = new Map()
  for (const r of wsRecords.value) {
    const k = r.process || r.defectType || r.category || '未分类'
    map.set(k, (map.get(k) || 0) + (r.qty || 0))
  }
  const d = [...map.entries()].map(([name, value]) => ({ name, value }))
    .filter(x => x.value > 0).sort((a, b) => b.value - a.value).slice(0, 10)
  return {
    tooltip: tooltipStyle({ trigger: 'item', formatter: '{b}: {c} ({d}%)' }),
    legend: legendStyle({ type: 'scroll', bottom: 0 }),
    series: [{ type: 'pie', radius: ['38%', '66%'], center: ['50%', '44%'], itemStyle: pieItemStyle(),
      label: { color: chartC.textMuted, fontSize: 10, formatter: '{d}%' },
      data: d.map((x, i) => ({ ...x, itemStyle: { color: paletteAt(i) } })) }],
  }
})

const wsStatusOpt = computed(() => {
  const map = new Map()
  for (const r of wsRecords.value) {
    const k = r.status || '未填写'
    map.set(k, (map.get(k) || 0) + 1)
  }
  const colorOf = k => (/已完成|已关闭/.test(k) ? chartC.success : /进行中|待/.test(k) ? chartC.warning : chartC.info)
  return {
    tooltip: tooltipStyle({ trigger: 'item', formatter: '{b}: {c} ({d}%)' }),
    legend: legendStyle({ bottom: 0 }),
    series: [{ type: 'pie', radius: ['42%', '68%'], center: ['50%', '44%'], itemStyle: pieItemStyle(),
      label: { color: chartC.textMuted, fontSize: 10, formatter: '{b}: {c}' },
      data: [...map.entries()].map(([name, value]) => ({ name, value, itemStyle: { color: colorOf(name) } })) }],
  }
})

const cellPpmOpt = computed(() => {
  const keyField = dimension.value === 'month' ? 'monthKey' : 'weekKey'
  const labelField = dimension.value === 'month' ? 'monthLabel' : 'weekLabel'
  const noField = dimension.value === 'month' ? 'monthNo' : 'weekNo'
  const map = new Map()
  for (const r of cellRows.value) {
    const key = r[keyField]
    if (!key) continue
    const cur = map.get(key) || { key, label: r[labelField], no: r[noField], qty: 0, input: 0, judged: 0, pass: 0 }
    cur.qty += r.qty; cur.input += r.input; cur.judged += 1
    if (/合格/.test(r.pass) && !/不合格/.test(r.pass)) cur.pass += 1
    map.set(key, cur)
  }
  const series = [...map.values()].sort((a, b) => a.no - b.no)
  return {
    tooltip: tooltipStyle({ trigger: 'axis' }),
    legend: legendStyle({ data: ['PPM', '目标'], top: 0 }),
    grid: gridStyle({ top: 34, right: 16, bottom: 4, left: 4 }),
    xAxis: { type: 'category', data: series.map(p => p.label), ...axisStyle() },
    yAxis: { type: 'value', name: 'PPM', ...valueAxisStyle() },
    series: [
      { name: 'PPM', type: 'line', smooth: true, symbolSize: 7,
        data: series.map(p => p.input ? +(p.qty / p.input * 1e6).toFixed(1) : 0),
        lineStyle: lineStyle(chartC.danger), itemStyle: { color: chartC.danger },
        areaStyle: areaGradient(chartC.danger, 24, 2),
        label: { show: true, color: chartC.textMuted, fontSize: 9, position: 'top' } },
      { name: '目标', type: 'line', symbol: 'none', data: series.map(() => 5),
        lineStyle: lineStyle(chartC.warning, { type: 'dashed' }), itemStyle: { color: chartC.warning } },
    ],
  }
})

const cellTypeOpt = computed(() => {
  const map = new Map()
  for (const r of cellRecords.value) {
    const k = r.defectType || '未填写'
    map.set(k, (map.get(k) || 0) + (r.qty || 0))
  }
  const d = [...map.entries()].map(([name, value]) => ({ name, value })).filter(x => x.value > 0)
  return {
    tooltip: tooltipStyle({ trigger: 'item', formatter: '{b}: {c} ({d}%)' }),
    legend: legendStyle({ type: 'scroll', bottom: 0 }),
    series: [{ type: 'pie', radius: ['38%', '66%'], center: ['50%', '44%'], itemStyle: pieItemStyle(),
      label: { color: chartC.textMuted, fontSize: 10, formatter: '{d}%' },
      data: d.map((x, i) => ({ ...x, itemStyle: { color: paletteAt(i) } })) }],
  }
})

const supplierCloseOpt = computed(() => {
  const d = supplierClose.value.filter(x => x.total >= 2)
  return {
    tooltip: tooltipStyle({ trigger: 'axis', axisPointer: { type: 'shadow' } }),
    grid: gridStyle({ top: 12, right: 44, bottom: 4, left: 4 }),
    xAxis: { type: 'value', min: 0, max: 100, ...valueAxisStyle() },
    yAxis: { type: 'category', data: d.map(x => x.name), ...axisStyle() },
    series: [{
      type: 'bar', barWidth: '56%', barMaxWidth: 20, barMinHeight: 2,
      data: d.map(x => ({ value: x.rate, itemStyle: { color: barGradient(x.rate >= 90 ? chartC.success : x.rate >= 60 ? chartC.warning : chartC.danger) } })),
      itemStyle: { borderRadius: [0, 4, 4, 0] },
      label: { show: true, position: 'right', color: chartC.textMuted, fontSize: 9,
        formatter: p => `${d[p.dataIndex].done}/${d[p.dataIndex].total} · ${p.value}%` },
    }],
  }
})

const detailTitle = computed(() => ({
  overview: '集成来料问题明细台账', workshop: `${activeWorkshop.value} · 来料问题明细`,
  cell: activeCell.value === 'all' ? '电芯问题明细台账' : `${activeCell.value} 电芯 · 问题明细`,
  trace: '索赔台账与问题追溯',
})[activeTab.value] || '集成来料问题明细台账')

function openDetail(tab = '', id = '') {
  detailFocus.value = { tab, id }
  detailVisible.value = true
}
</script>

<style lang="scss" scoped>
.inc-screen { width: 100%; height: 100%; display: flex; flex-direction: column; overflow: hidden; }
.inc-state { flex: 1; display: flex; align-items: center; justify-content: center; color: var(--color-text-secondary); }
.inc-state--err { color: var(--color-danger); }

.inc-dim-switch {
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
.inc-period-select {
  padding: 6px 14px; font-size: 12px; font-family: inherit; cursor: pointer;
  color: var(--color-text-primary); background: var(--color-bg-soft);
  border: 1px solid var(--color-border-light); border-radius: 20px;
  transition: border-color .2s, box-shadow .2s;
  &:hover { border-color: var(--color-border); }
  &:focus { outline: none; border-color: var(--color-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 14%, transparent); }
}
.inc-detail-btn {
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

.inc-body { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 0 $spacing-md 12px; gap: 12px; }

/* 专题导航 */
.inc-nav {
  flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 16px;
  padding: 5px 8px; border: 1px solid var(--color-border-light); border-radius: 12px; background: var(--color-bg-card);
}
.inc-nav-tabs { display: flex; align-items: center; gap: 6px; min-width: 0; overflow-x: auto;
  scrollbar-width: none; &::-webkit-scrollbar { display: none; }
  button {
    display: inline-flex; align-items: center; gap: 6px; white-space: nowrap;
    padding: 7px 14px; font-size: 12px; font-weight: 600; font-family: inherit; cursor: pointer;
    color: var(--color-text-secondary); background: transparent; border: 1px solid transparent; border-radius: 9px;
    transition: all .2s;
    em { font-style: normal; font-size: 10px; padding: 1px 6px; border-radius: 8px; background: var(--color-bg-soft); color: var(--color-text-muted); }
    &:hover:not(.active) { color: var(--color-text-primary); background: var(--color-bg-hover); }
    &.active { color: var(--color-on-primary); background: var(--color-primary); border-color: var(--color-primary);
      box-shadow: 0 2px 8px color-mix(in srgb, var(--color-primary) 26%, transparent);
      em { background: color-mix(in srgb, var(--color-on-primary) 20%, transparent); color: var(--color-on-primary); } }
  }
}
.inc-nav-icon { font-size: 13px; line-height: 1; }
.inc-cover { flex: 0 0 auto; display: flex; gap: 14px; padding-right: 6px;
  span { display: inline-flex; align-items: baseline; gap: 5px; white-space: nowrap; }
  i { font-style: normal; font-size: 11px; color: var(--color-text-muted); }
  b { font-size: 14px; font-weight: 700; color: var(--color-primary); font-variant-numeric: tabular-nums; }
}

/* 二级子筛选 */
.inc-subbar { flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.inc-subtabs { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0;
  button {
    display: inline-flex; align-items: center; gap: 5px; white-space: nowrap;
    padding: 5px 12px; font-size: 11.5px; font-family: inherit; cursor: pointer;
    color: var(--color-text-secondary); background: var(--color-bg-card);
    border: 1px solid var(--color-border-light); border-radius: 16px; transition: all .2s;
    em { font-style: normal; font-size: 10px; color: var(--color-text-muted); }
    &:hover:not(.active) { border-color: var(--color-primary); color: var(--color-text-primary); }
    &.active { color: var(--color-on-primary); background: var(--color-primary); border-color: var(--color-primary); font-weight: 600;
      em { color: var(--color-on-primary); } }
  }
}
.inc-subhint { font-size: 11px; color: var(--color-text-muted); white-space: nowrap; }

/* 网格 */
.inc-grid { flex: 1; min-height: 0; display: grid; gap: 12px; }
.inc-grid--overview {
  grid-template-columns: 5fr 3.4fr 3.6fr; grid-template-rows: 1fr 1fr .62fr;
  .inc-workshop { grid-column: 1; grid-row: 1; }
  .inc-defect   { grid-column: 2; grid-row: 1; }
  .inc-supplier { grid-column: 3; grid-row: 1; }
  .inc-trend    { grid-column: 1; grid-row: 2; }
  .inc-ppm      { grid-column: 2; grid-row: 2; }
  .inc-risk     { grid-column: 3; grid-row: 2; }
  .inc-facts    { grid-column: 1 / 4; grid-row: 3; }
}
.inc-grid--workshop {
  grid-template-columns: 1fr 1fr; grid-template-rows: 1fr .9fr;
  .inc-ws-trend  { grid-column: 1; grid-row: 1; }
  .inc-ws-process { grid-column: 2; grid-row: 1; }
  .inc-ws-status { grid-column: 2; grid-row: 2; }
  .inc-ws-table  { grid-column: 1; grid-row: 2; }
}
.inc-grid--cell {
  grid-template-columns: 1fr 1fr; grid-template-rows: 1fr .9fr;
  .inc-cell-ppm   { grid-column: 1; grid-row: 1; }
  .inc-cell-type  { grid-column: 2; grid-row: 1; }
  .inc-cell-board { grid-column: 2; grid-row: 2; }
  .inc-cell-table { grid-column: 1; grid-row: 2; }
}
.inc-grid--trace {
  grid-template-columns: 1fr 1fr; grid-template-rows: .75fr 1.25fr;
  .inc-tr-supplier { grid-column: 1; grid-row: 1; }
  .inc-tr-close    { grid-column: 2; grid-row: 1; }
  .inc-tr-claims   { grid-column: 1; grid-row: 2; }
  .inc-tr-overview { grid-column: 2; grid-row: 2; }
}
.inc {
  min-height: 0; display: flex; flex-direction: column;
  :deep(.screen-card__body) { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  :deep(.screen-card__header) { margin-bottom: 12px; }
}
.inc-title { font-size: 14px; font-weight: 600; letter-spacing: .2px; line-height: 1.35; color: var(--color-text-primary); }
.inc-sub { font-size: 11px; letter-spacing: .1px; color: var(--color-text-muted); }
.inc-chart { flex: 1; min-height: 100px; width: 100%; }
.inc-empty { padding: 16px; text-align: center; font-size: 12px; color: var(--color-text-muted); }

/* 高风险追踪 */
.inc-risk-list { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 6px;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 5px; } &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; }
}
.inc-risk { padding: 7px 9px; border: 1px solid var(--color-border-light); border-radius: 8px;
  background: var(--color-bg-soft); cursor: pointer; transition: background .2s, border-color .2s;
  &:hover { background: var(--color-bg-hover); border-color: var(--color-danger); }
  &__head { display: flex; align-items: center; gap: 7px; }
  &__no { flex: 0 0 auto; min-width: 17px; height: 17px; display: inline-flex; align-items: center; justify-content: center;
    border-radius: 6px; font-size: 10px; font-weight: 700; color: var(--color-on-primary); background: var(--color-primary);
    &.is-top { background: var(--color-danger); color: var(--color-on-danger); } }
  &__name { flex: 1; min-width: 0; font-size: 11.5px; font-weight: 600; color: var(--color-text-primary);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  &__status { flex: 0 0 auto; font-size: 10px; padding: 1px 6px; border-radius: 8px; background: var(--color-info-bg, var(--color-bg-soft));
    &.is-done { color: var(--color-success); } &.is-warn { color: var(--color-warning); } &.is-doing { color: var(--color-info); } }
  &__meta { margin-top: 3px; font-size: 10px; color: var(--color-text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  &__bar { margin-top: 5px; height: 5px; border-radius: 3px; background: var(--color-bg-card); overflow: hidden; }
  &__fill { height: 100%; border-radius: 3px; background: linear-gradient(90deg, var(--color-warning), var(--color-danger)); transition: width .5s ease; }
}

/* 表格 */
.inc-table-wrap { flex: 1; min-height: 0; overflow: auto; border: 1px solid var(--color-border-light); border-radius: 10px;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 6px; height: 6px; } &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; }
}
.inc-table { width: 100%; border-collapse: collapse; font-size: 11px;
  th { position: sticky; top: 0; z-index: 1; padding: 7px 8px; text-align: left; white-space: nowrap;
    color: var(--color-text-secondary); background: var(--color-bg-soft); border-bottom: 1px solid var(--color-border-light); font-weight: 600; }
  td { padding: 6px 8px; border-bottom: 1px solid var(--color-border-light); color: var(--color-text-secondary); white-space: nowrap; }
  tbody tr { cursor: pointer; transition: background .2s; &:hover { background: var(--color-bg-hover); } }
  .num { font-variant-numeric: tabular-nums; color: var(--color-text-primary); font-weight: 600; }
  .warn { color: var(--color-danger); }
  .hl { color: var(--color-primary); font-weight: 600; }
  .desc { max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
}
.inc-status { font-size: 10px; padding: 1px 7px; border-radius: 8px; background: var(--color-bg-soft);
  &.is-done { color: var(--color-success); } &.is-warn { color: var(--color-warning); } &.is-doing { color: var(--color-info); } }

/* 基地看板 */
.inc-board { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 8px; align-content: start;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 5px; } &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; }
}
.inc-board-item { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 6px;
  border: 1px solid var(--color-border-light); border-radius: 9px; background: var(--color-bg-soft);
  &.is-danger { border-color: color-mix(in srgb, var(--color-danger) 35%, transparent); }
  &.is-warn { border-color: color-mix(in srgb, var(--color-warning) 35%, transparent); }
  &.is-ok { border-color: color-mix(in srgb, var(--color-success) 30%, transparent); }
}
.inc-board-tag { font-size: 9px; padding: 1px 7px; border-radius: 7px; color: var(--color-text-muted); background: var(--color-bg-card); }
.inc-board-value { font-size: 17px; font-weight: 700; color: var(--color-text-primary); font-variant-numeric: tabular-nums; }
.inc-board-label { font-size: 11px; font-weight: 600; color: var(--color-text-secondary); text-align: center; }
.inc-board-sub { font-size: 9px; color: var(--color-text-muted); text-align: center; }

/* 索赔全景 */
.inc-claim-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.inc-claim-stat { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
  padding: 10px 6px; border: 1px solid var(--color-border-light); border-radius: 10px; background: var(--color-bg-soft);
  b { font-size: 15px; font-weight: 700; color: var(--color-primary); font-variant-numeric: tabular-nums; }
  span { font-size: 10px; color: var(--color-text-muted); }
  &.is-danger b { color: var(--color-danger); } &.is-warn b { color: var(--color-warning); } &.is-success b { color: var(--color-success); }
}
.inc-flow-title { margin-top: 14px; font-size: 12px; font-weight: 600; color: var(--color-text-primary); }
.inc-flow { display: flex; align-items: center; justify-content: space-between; gap: 4px; margin-top: 10px; }
.inc-flow-step { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 3px;
  padding: 8px 4px; border: 1px solid var(--color-border-light); border-radius: 9px; background: var(--color-bg-soft);
  b { font-size: 15px; color: var(--color-text-muted); }
  span { font-size: 10px; color: var(--color-text-muted); }
  &.done { border-color: var(--color-info); b, span { color: var(--color-info); } }
  &.active { border-color: var(--color-primary); background: color-mix(in srgb, var(--color-primary) 10%, var(--color-bg-card));
    b, span { color: var(--color-primary); font-weight: 700; } }
}
.inc-flow-arrow { font-size: 18px; color: var(--color-text-muted); }
.inc-claim-latest { margin-top: 12px; padding: 9px 11px; border-left: 3px solid var(--color-primary); border-radius: 7px;
  background: var(--color-bg-soft); font-size: 11px; line-height: 1.55; color: var(--color-text-secondary);
  b { color: var(--color-text-primary); }
  &.is-empty { color: var(--color-text-muted); }
}

/* 关键事实 */
.inc-facts-list { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; flex: 1; min-height: 0; overflow-y: auto; padding-right: 6px;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 5px; } &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; }
}
.inc-fact {
  display: flex; gap: 10px; padding: 9px 11px;
  border: 1px solid var(--color-border-light); border-left: 3px solid var(--color-primary); border-radius: 8px;
  background: var(--color-bg-soft); font-size: 12px; line-height: 1.55; color: var(--color-text-secondary);
  transition: background .2s, border-color .2s;
  :deep(b) { color: var(--color-text-primary); font-weight: 700; }
  &:hover { background: var(--color-bg-hover); border-color: var(--color-border); }
}
.inc-fact__dot { flex-shrink: 0; width: 6px; height: 6px; border-radius: 50%; margin-top: 7px;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 12%, transparent); }
</style>

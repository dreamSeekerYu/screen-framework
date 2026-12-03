<template>
  <Teleport to="body">
    <Transition name="tpd-fade">
      <div v-if="modelValue" class="tpd-mask">
        <div class="tpd-panel">
          <div class="tpd-head">
            <div class="tpd-head-main">
              <h2 class="tpd-title">{{ title }}</h2>
              <p class="tpd-sub">
                <b class="tpd-sub-count">{{ list.length }}</b> 条记录 · {{ periodLabel }}
                · 分数旁标注加减分（基准分对比）· 点击表格行查看得分拆解与备注
              </p>
            </div>
            <div class="tpd-head-actions">
              <div class="tpd-period-wrap">
                <span class="tpd-period-label">{{ dimension === 'week' ? '周次' : '月份' }}</span>
                <PeriodSelect v-model="selectedPeriod" :options="periodOptions" :all-label="allLabel"
                              :title="`选择${dimension === 'week' ? '周次' : '月份'}`" />
              </div>
              <button class="tpd-pill" :class="{ 'is-active': !activeWorkshop }" @click="setFilter('')">全部</button>
              <button v-for="w in workshopList" :key="w" class="tpd-pill"
                      :class="{ 'is-active': activeWorkshop === w }" @click="setFilter(w)">{{ w }}</button>
              <button class="tpd-back" @click="close">返回大屏</button>
            </div>
          </div>

          <div ref="tableWrapRef" class="tpd-table-wrap">
            <table class="tpd-table">
              <colgroup>
                <col v-for="(w, i) in colWidths" :key="i" :style="{ width: w }" />
              </colgroup>
              <thead>
                <tr>
                  <th v-for="(c, i) in columns" :key="`${c}-${i}`" :class="{ 'is-left': i === 1 }">
                    <button v-if="i === scoreColumnIndex" type="button" class="tpd-sort"
                            :class="{ 'is-active': scoreSort }" :title="scoreSortTitle"
                            @click="toggleScoreSort">
                      {{ c }} <span class="tpd-sort__icon">{{ scoreSortIcon }}</span>
                    </button>
                    <template v-else>{{ c }}</template>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(r, i) in list" :key="r.id || i" :data-idx="i"
                    :class="{ 'is-active': i === activeIndex }" @click="selectRow(i)">
                  <template v-if="dimension === 'week'">
                    <td class="is-idx">{{ i + 1 }}</td>
                    <td class="is-left" :title="r.teamName">{{ r.teamName }}</td>
                    <td>{{ r.workshop }}</td>
                    <td>{{ r.line }}</td>
                    <td v-for="m in metricColumns" :key="m"
                        :class="[metricClass(r.metrics[m]), { 'is-not-produced': isNotProduced(r.metrics[m]) }]"
                        :title="metricTitle(r, m)">
                      <span class="tpd-cell-main">{{ displayValue(r.metrics[m]) }}</span>
                      <span v-if="deltaBadge(r.deltas?.[m])" class="tpd-delta"
                            :class="`is-${deltaBadge(r.deltas[m]).tone}`">{{ deltaBadge(r.deltas[m]).text }}</span>
                    </td>
                    <td class="is-score" :class="{ 'is-not-produced': r.notProduced }"
                        :title="r.totalDelta != null ? `基础 ${r.baseTotal ?? props.totalBase} → 实得 ${r.totalScore}（净${r.totalDelta >= 0 ? '加' : '减'} ${Math.abs(r.totalDelta)} 分）` : ''">
                      <span class="tpd-cell-main">{{ r.notProduced ? '未生产' : displayValue(r.totalScore) }}</span>
                      <span v-if="deltaBadge(r.totalDelta)" class="tpd-delta"
                            :class="`is-${deltaBadge(r.totalDelta).tone}`">{{ deltaBadge(r.totalDelta).text }}</span>
                    </td>
                    <td><span class="tpd-status" :class="r.veto ? 'is-veto' : 'is-ok'">{{ r.veto ? '是' : '否' }}</span></td>
                    <td><span class="tpd-status" :class="r.confirmed ? 'is-done' : 'is-doing'">
                      {{ r.confirmed ? '是' : '否' }}
                    </span></td>
                  </template>
                  <template v-else>
                    <td class="is-idx">{{ i + 1 }}</td>
                    <td class="is-left" :title="r.teamName">{{ r.teamName }}</td>
                    <td>{{ r.workshop }}</td>
                    <td>{{ r.line }}</td>
                    <td v-for="w in weekColumns" :key="w"
                        :class="[metricClass(r.weekScores[w]), { 'is-not-produced': r.notProducedWeeks?.includes(w) }]">
                      {{ r.notProducedWeeks?.includes(w) ? '未生产' : displayValue(r.weekScores[w]) }}
                    </td>
                    <td class="is-score">{{ r.total }}</td>
                    <td class="is-score" :class="{ 'is-has-not-produced': r.notProducedWeeks?.length }"
                        :title="r.notProducedWeeks?.length ? `含未生产周：${r.notProducedWeeks.join('、')}（按 0 分计入）` : ''">
                      {{ r.score }}
                    </td>
                    <td><span class="tpd-status" :class="r.veto ? 'is-veto' : 'is-ok'">{{ r.veto ? '是' : '否' }}</span></td>
                  </template>
                </tr>
                <tr v-if="!list.length"><td class="tpd-empty" :colspan="columns.length">暂无匹配记录</td></tr>
              </tbody>
            </table>
          </div>

          <div v-if="current" class="tpd-summary">
            <div v-if="scoreBreakdown" class="tpd-breakdown">
              <div class="tpd-breakdown-flow">
                <div class="tpd-flow-node">
                  <span class="tpd-flow-label">基础分</span>
                  <b class="tpd-flow-value">{{ scoreBreakdown.base ?? '—' }}</b>
                </div>
                <span class="tpd-flow-arrow">→</span>
                <div class="tpd-flow-node">
                  <span class="tpd-flow-label">实得分</span>
                  <b class="tpd-flow-value is-actual">{{ scoreBreakdown.actual }}</b>
                </div>
                <span class="tpd-flow-arrow">=</span>
                <div class="tpd-flow-result" :class="scoreBreakdown.net > 0 ? 'is-up' : scoreBreakdown.net < 0 ? 'is-down' : 'is-flat'">
                  <span class="tpd-flow-label">净加减</span>
                  <b class="tpd-flow-value">{{ scoreBreakdown.net > 0 ? '+' : '' }}{{ scoreBreakdown.net ?? '—' }}</b>
                </div>
                <span class="tpd-breakdown-legend">
                  <i class="tpd-legend-dot is-up"></i>加分 {{ scoreBreakdown.plusCount }}
                  <i class="tpd-legend-dot is-down"></i>减分 {{ scoreBreakdown.minusCount }}
                </span>
              </div>
              <div class="tpd-breakdown-chips">
                <span v-for="c in scoreBreakdown.chips" :key="c.name" class="tpd-breakdown-chip"
                      :class="`is-${c.tone}`"
                      :title="`${c.name}：基础 ${current.bases?.[c.name] ?? metricBase[c.name] ?? '—'} 分 → 实得 ${current.metrics?.[c.name] != null ? current.metrics[c.name] : '缺项按0分'} 分`">
                  <span class="tpd-bd-name">{{ c.name }}</span>
                  <b class="tpd-bd-delta">{{ c.text }}</b>
                </span>
                <span v-if="!scoreBreakdown.chips.length" class="tpd-breakdown-none">各项均与基础分持平</span>
              </div>
            </div>

            <div class="tpd-summary-remarks">
              <div class="tpd-remark-card">
                <span class="tpd-remark-title">{{ dimension === 'week' ? '周度备注' : '月度备注' }}</span>
                <p>{{ activeRemark || (dimension === 'week' ? '暂无周度备注' : '暂无月度备注') }}</p>
              </div>
            </div>
          </div>

          <div class="tpd-foot">
            <span class="tpd-tips">
              点击表格行查看得分拆解
              <i class="tpd-tip-sep"></i>
              分数旁 +加/−减 为相对基础分（持平不显示）
              <i class="tpd-tip-sep"></i>
              点击得分表头排序
              <i class="tpd-tip-sep"></i>
              <kbd class="tpd-key">↑</kbd><kbd class="tpd-key">↓</kbd> 翻行
              <i class="tpd-tip-sep"></i>
              <kbd class="tpd-key">Esc</kbd> 返回大屏
              <i class="tpd-tip-sep"></i>
              指标、班组与周期均从 JSON 动态识别
            </span>
            <span class="tpd-page">{{ list.length ? activeIndex + 1 : 0 }} / {{ list.length }}</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import PeriodSelect from '@/components/common/PeriodSelect.vue'
import { isNotProduced } from '@/utils/parseTeamPerformance.js'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  records: { type: Array, default: () => [] },
  monthRecords: { type: Array, default: () => [] },
  workshops: { type: Array, default: () => [] },
  dimension: { type: String, default: 'week' },
  periods: { type: Array, default: () => [] },
  initialPeriod: { type: String, default: 'all' },
  labels: { type: Object, default: () => ({}) },
  metricOrder: { type: Array, default: () => [] },
  weekSlots: { type: Array, default: () => [] },
  metricBase: { type: Object, default: () => ({}) },
  totalBase: { type: Number, default: null },
  title: { type: String, default: '班组绩效明细台账' },
})
const emit = defineEmits(['update:modelValue'])

const activeWorkshop = ref('')
const activeIndex = ref(0)
const selectedPeriod = ref('all')
const scoreSort = ref('')
const tableWrapRef = ref(null)

function defaultPeriodKey() {
  const keys = props.periods.map(p => p.key)
  if (props.initialPeriod && props.initialPeriod !== 'all' && keys.includes(props.initialPeriod)) {
    return props.initialPeriod
  }
  return keys[0] || 'all'
}

const periodOptions = computed(() => props.periods.map(p => ({ value: p.key, label: p.label })))
const allLabel = computed(() => props.dimension === 'week' ? '全部周次' : '全部月份')
const periodLabel = computed(() => {
  if (selectedPeriod.value === 'all') return allLabel.value
  return props.periods.find(p => p.key === selectedPeriod.value)?.label || selectedPeriod.value
})
const workshopList = computed(() => {
  if (props.workshops?.length) return [...props.workshops]
  return [...new Set(props.records.map(r => r.workshop).filter(Boolean))].sort()
})

const source = computed(() => props.dimension === 'month' ? props.monthRecords : props.records)

const list = computed(() => {
  const filtered = source.value.filter(r => {
    if (selectedPeriod.value !== 'all') {
      const rk = props.dimension === 'week' ? r.weekKey : r.monthKey
      if (rk !== selectedPeriod.value) return false
    }
    return !activeWorkshop.value || r.workshop === activeWorkshop.value
  })
  if (!scoreSort.value) return filtered
  const dir = scoreSort.value === 'asc' ? 1 : -1
  return [...filtered].sort((a, b) => {
    const av = numberOrNull(a.score) ?? -Infinity
    const bv = numberOrNull(b.score) ?? -Infinity
    return (av - bv) * dir || String(a.teamName || '').localeCompare(String(b.teamName || ''), 'zh-CN')
  })
})

const current = computed(() => list.value[activeIndex.value] || null)
const metricColumns = computed(() => props.metricOrder || [])
const weekColumns = computed(() => props.weekSlots || [])
const labels = computed(() => props.labels || {})

const columns = computed(() => {
  const base = ['序号', '班组', labels.value.workshop || '车间', labels.value.line || '线体']
  if (props.dimension === 'week') {
    return [...base, ...metricColumns.value, labels.value.total || '总得分',
      labels.value.veto || '一票否决', labels.value.confirm || '是否确认']
  }
  return [...base, ...weekColumns.value, '总分', '平均分', labels.value.veto || '一票否决']
})
const scoreColumnIndex = computed(() => props.dimension === 'week'
  ? 4 + metricColumns.value.length
  : 5 + weekColumns.value.length)
const scoreSortIcon = computed(() => ({ '': '↕', desc: '↓', asc: '↑' })[scoreSort.value] || '↕')
const scoreSortTitle = computed(() => ({
  '': '点击按得分降序',
  desc: '当前得分降序，点击切换升序',
  asc: '当前得分升序，点击取消排序',
})[scoreSort.value])

const colWidths = computed(() => {
  const fixed = props.dimension === 'week'
    ? ['4%', '14%', '6%', '6%']
    : ['4%', '14%', '6%', '6%']
  const dynamicCount = props.dimension === 'week' ? metricColumns.value.length : weekColumns.value.length
  const dynamic = Array.from({ length: dynamicCount }, () => `${+(49 / Math.max(1, dynamicCount)).toFixed(1)}%`)
  return [...fixed, ...dynamic, '7%', '7%', '7%']
})

/** 得分拆解：基础总分 → 实得分 → 净加减，仅周度展示 */
const scoreBreakdown = computed(() => {
  if (props.dimension !== 'week') return null
  const r = current.value
  if (!r || !r.deltas || !Object.keys(r.deltas).length) return null
  const chips = metricColumns.value.map(m => {
    const d = deltaBadge(r.deltas?.[m])
    return d ? { name: m, ...d } : null
  }).filter(Boolean)
  const base = r.baseTotal ?? props.totalBase
  return {
    base,
    actual: numberOrNull(r.totalScore) ?? r.score,
    net: r.totalDelta != null ? r.totalDelta
      : (base != null ? round2((numberOrNull(r.totalScore) ?? r.score) - base) : null),
    chips,
    plusCount: chips.filter(c => c.tone === 'up').length,
    minusCount: chips.filter(c => c.tone === 'down').length,
  }
})

function round2(v) {
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : v
}

function joinRemarks(values) {
  const parts = values
    .flatMap(v => String(v || '').split(/[；;]/))
    .map(v => v.trim())
    .filter(Boolean)
  return [...new Set(parts)].join('；')
}

/** 当前维度备注：周度取周记录备注，月度取月汇总备注 */
const activeRemark = computed(() => {
  const r = current.value
  return r ? joinRemarks([r.remark]) : ''
})

function numberOrNull(v) {
  if (v == null || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const s = String(v).trim().replace(/,/g, '')
  if (!s) return null
  const m = s.match(/-?\d+(\.\d+)?/)
  return m ? Number(m[0]) : null
}

function displayValue(v) {
  if (v == null || v === '') return '—'
  return String(v).trim() || '—'
}

function metricClass(v) {
  const n = numberOrNull(v)
  if (n == null) return {}
  if (n < 0) return { 'is-fail': true }
  if (n === 0) return { 'is-warn': true }
  return {}
}

/** 加减分：正数为加分（up），负数为减分（down），零为持平（flat） */
function deltaInfo(v) {
  const n = numberOrNull(v)
  if (n == null) return null
  if (n > 0) return { text: `+${n}`, tone: 'up' }
  if (n < 0) return { text: `${n}`, tone: 'down' }
  return { text: '±0', tone: 'flat' }
}

/** 徽标展示：持平（±0）不展示，只保留实际加分/减分 */
function deltaBadge(v) {
  const d = deltaInfo(v)
  return d && d.tone !== 'flat' ? d : null
}

/** 指标单元格悬浮提示：基础分 → 实得分（加减分） */
function metricTitle(r, m) {
  const base = r.bases?.[m] ?? props.metricBase?.[m]
  const raw = r.metrics?.[m]
  const d = deltaInfo(r.deltas?.[m])
  if (isNotProduced(raw)) return `${m}：未生产`
  if (base == null) return `${m}：${displayValue(raw)}`
  return `${m}：基础 ${base} → 实得 ${displayValue(raw)}${d ? `（${d.tone === 'up' ? '加' : d.tone === 'down' ? '减' : '持平'} ${Math.abs(numberOrNull(r.deltas[m]))} 分）` : ''}`
}

function setFilter(w) {
  activeWorkshop.value = w
  activeIndex.value = 0
}

function toggleScoreSort() {
  scoreSort.value = scoreSort.value === '' ? 'desc' : scoreSort.value === 'desc' ? 'asc' : ''
  activeIndex.value = 0
  scrollActiveIntoView()
}

function selectRow(i) { activeIndex.value = i }

function scrollActiveIntoView() {
  nextTick(() => {
    const el = tableWrapRef.value?.querySelector(`tr[data-idx="${activeIndex.value}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  })
}

function move(step) {
  const n = list.value.length
  if (!n) return
  activeIndex.value = Math.min(n - 1, Math.max(0, activeIndex.value + step))
  scrollActiveIntoView()
}

function close() { emit('update:modelValue', false) }

watch(() => list.value.length, n => {
  if (activeIndex.value >= n) activeIndex.value = 0
})
watch(selectedPeriod, () => { activeIndex.value = 0 })
watch(() => props.periods, ps => {
  const keys = ps.map(p => p.key)
  if (selectedPeriod.value !== 'all' && !keys.includes(selectedPeriod.value)) {
    selectedPeriod.value = keys[0] || 'all'
  }
})
watch(() => props.modelValue, v => {
  if (v) {
    selectedPeriod.value = defaultPeriodKey()
    activeWorkshop.value = ''
    scoreSort.value = ''
    activeIndex.value = 0
    document.body.style.overflow = 'hidden'
    scrollActiveIntoView()
  } else {
    document.body.style.overflow = ''
  }
})

function isFormTarget(target) {
  if (!target) return false
  const tag = String(target.tagName || '').toUpperCase()
  return tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA'
    || !!target.isContentEditable || !!target.closest?.('[data-period-select]')
}

function onKeydown(e) {
  if (!props.modelValue) return
  const inForm = isFormTarget(e.target)
  if (e.key === 'ArrowDown') {
    if (inForm) return
    e.preventDefault()
    move(1)
  } else if (e.key === 'ArrowUp') {
    if (inForm) return
    e.preventDefault()
    move(-1)
  } else if (e.key === 'Escape') {
    if (inForm) return
    e.preventDefault()
    close()
  }
}

onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})
</script>

<style scoped lang="scss">
@mixin thin-scrollbar {
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--color-primary) 35%, transparent) transparent;
  &::-webkit-scrollbar { width: 6px; height: 6px; }
  &::-webkit-scrollbar-thumb {
    border-radius: 3px;
    background: color-mix(in srgb, var(--color-primary) 35%, transparent);
  }
  &::-webkit-scrollbar-track { background: transparent; }
}

.tpd-mask {
  position: fixed; inset: 0; z-index: 2000;
  background: var(--overlay-bg);
  backdrop-filter: blur(2px);
}
.tpd-panel {
  position: absolute; inset: 30px 48px;
  display: flex; flex-direction: column;
  background: var(--color-bg-card);
  color: var(--color-text-primary);
  border: 1px solid var(--color-border-light);
  border-radius: 14px;
  box-shadow: var(--shadow-dialog);
  overflow: hidden;
  &::before {
    content: ''; position: absolute; inset: 0 0 auto; height: 3px; z-index: 2;
    background: linear-gradient(90deg, var(--color-primary), var(--color-accent));
  }
}

.tpd-head {
  flex: 0 0 auto; display: flex; align-items: flex-start; justify-content: space-between;
  gap: 16px; padding: 17px 22px 12px;
}
.tpd-head-main { min-width: 0; }
.tpd-title { margin: 0; font-size: 20px; font-weight: 700; color: var(--color-text-primary); }
.tpd-sub { margin: 5px 0 0; font-size: 12px; color: var(--color-text-muted); }
.tpd-sub-count {
  display: inline-block; padding: 1px 8px; margin-right: 4px; border-radius: 10px;
  color: var(--color-on-primary); background: var(--color-primary); font-weight: 700;
}
.tpd-head-actions { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.tpd-period-wrap { display: inline-flex; align-items: center; gap: 6px; }
.tpd-period-label { font-size: 11px; color: var(--color-text-muted); }
.tpd-pill {
  height: 30px; padding: 0 14px; border: 1px solid var(--color-border-light); border-radius: 15px;
  background: var(--color-bg-card); color: var(--color-text-secondary);
  font-size: 12px; font-family: inherit; cursor: pointer; transition: all .15s;
  &:hover { border-color: var(--color-border); color: var(--color-text-primary); transform: translateY(-1px); }
  &.is-active { background: var(--color-primary); border-color: var(--color-primary); color: var(--color-on-primary); }
}
.tpd-back {
  height: 32px; padding: 0 20px; margin-left: 8px; border: none; border-radius: 16px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-primary-dark));
  color: var(--color-on-primary); font-size: 13px; font-family: inherit; cursor: pointer;
  transition: transform .15s, filter .15s;
  &:hover { transform: translateY(-1px); filter: brightness(1.05); }
}

.tpd-table-wrap {
  flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden;
  @include thin-scrollbar;
}
.tpd-table {
  width: 100%; table-layout: fixed; border-collapse: collapse;
  th {
    position: sticky; top: 0; z-index: 1; padding: 9px 5px;
    background: var(--color-bg-soft); border-bottom: 1px solid var(--color-border-light);
    font-size: 12px; font-weight: 600; color: var(--color-text-secondary); text-align: center; white-space: nowrap;
  }
  td {
    position: relative;
    padding: 9px 5px; border-bottom: 1px solid var(--color-border-light);
    font-size: 12px; line-height: 1.4; color: var(--color-text-primary); text-align: center; word-break: break-all;
  }
  th.is-left, td.is-left { text-align: left; padding-left: 12px; padding-right: 12px; }
  td.is-idx { color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
  td.is-score { font-weight: 700; color: var(--color-primary); font-variant-numeric: tabular-nums; }
  td.is-fail { color: var(--color-danger); font-weight: 700; }
  td.is-warn { color: var(--color-warning); font-weight: 600; }
  td.is-not-produced { color: var(--color-text-muted); font-weight: 700; letter-spacing: .2px; }
  td.is-has-not-produced { text-decoration: underline dotted var(--color-text-muted); text-underline-offset: 3px; }
  td .tpd-cell-main { display: inline; }
  tbody tr {
    cursor: pointer; transition: background .15s;
    &:hover td { background: var(--color-bg-hover); }
    &.is-active td {
      background: color-mix(in srgb, var(--color-primary) 10%, transparent);
      &.is-idx { box-shadow: inset 3px 0 0 var(--color-primary); color: var(--color-primary); }
    }
  }
}
.tpd-sort {
  display: inline-flex; align-items: center; justify-content: center; gap: 3px;
  padding: 2px 6px; border: 1px solid transparent; border-radius: 10px;
  background: transparent; color: inherit; font: inherit; cursor: pointer;
  transition: color .15s, background .15s, border-color .15s;
  &:hover { color: var(--color-text-primary); background: var(--color-bg-hover); }
  &.is-active { color: var(--color-on-primary); background: var(--color-primary); border-color: var(--color-primary); }
  &:focus-visible { outline: 2px solid var(--color-primary-light); outline-offset: 2px; }
  &__icon { font-size: 12px; line-height: 1; }
}
.tpd-delta {
  position: absolute; right: 3px; top: 50%; transform: translateY(-50%);
  min-width: 26px; padding: 0 4px;
  border-radius: 8px; font-size: 10px; line-height: 1.6; font-weight: 700;
  font-variant-numeric: tabular-nums; white-space: nowrap;
  &.is-up { color: var(--color-success); background: var(--color-success-bg); }
  &.is-down { color: var(--color-danger); background: var(--color-danger-bg); }
  &.is-flat { color: var(--color-text-muted); background: var(--color-bg-soft); font-weight: 500; }
}
.tpd-empty { padding: 40px 0 !important; color: var(--color-text-muted) !important; }
.tpd-status {
  display: inline-block; padding: 2px 10px; border-radius: 11px; font-size: 11px; line-height: 1.5;
  &.is-done { color: var(--color-success); background: var(--color-success-bg); }
  &.is-doing { color: var(--color-warning); background: var(--color-warning-bg); }
  &.is-veto { color: var(--color-danger); background: var(--color-danger-bg); font-weight: 700; }
  &.is-ok { color: var(--color-text-secondary); background: var(--color-bg-soft); }
}

.tpd-summary {
  flex: 0 0 auto; display: flex; flex-direction: column; gap: 8px;
  padding: 12px 22px; border-top: 1px solid var(--color-border-light);
  background: var(--color-bg-soft);
}
.tpd-breakdown {
  display: flex; flex-direction: column; gap: 8px;
  padding: 9px 12px; border: 1px solid var(--color-border-light);
  border-radius: 8px; background: var(--color-bg-card);
}
.tpd-breakdown-flow { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.tpd-flow-node, .tpd-flow-result { display: inline-flex; align-items: baseline; gap: 5px; }
.tpd-flow-label { font-size: 11px; color: var(--color-text-muted); }
.tpd-flow-value { font-size: 17px; font-weight: 800; color: var(--color-text-primary); font-variant-numeric: tabular-nums; }
.tpd-flow-value.is-actual { color: var(--color-primary); }
.tpd-flow-arrow { font-size: 14px; color: var(--color-text-muted); font-weight: 700; }
.tpd-flow-result {
  padding: 2px 10px; border-radius: 8px;
  &.is-up { .tpd-flow-value { color: var(--color-success); } background: var(--color-success-bg); }
  &.is-down { .tpd-flow-value { color: var(--color-danger); } background: var(--color-danger-bg); }
  &.is-flat { .tpd-flow-value { color: var(--color-text-muted); } background: var(--color-bg-soft); }
}
.tpd-breakdown-legend {
  margin-left: auto; display: inline-flex; align-items: center; gap: 5px;
  font-size: 11px; color: var(--color-text-secondary);
}
.tpd-legend-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block;
  &.is-up { background: var(--color-success); }
  &.is-down { background: var(--color-danger); }
}
.tpd-breakdown-none { font-size: 11px; color: var(--color-text-muted); }
.tpd-breakdown-chips { display: flex; gap: 6px; flex-wrap: wrap; }
.tpd-breakdown-chip {
  display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px;
  border: 1px solid var(--color-border-light); border-radius: 12px;
  background: var(--color-bg-soft); font-size: 11px;
  .tpd-bd-name { color: var(--color-text-secondary); }
  .tpd-bd-delta { font-weight: 700; font-variant-numeric: tabular-nums; }
  &.is-up { border-color: color-mix(in srgb, var(--color-success) 35%, transparent); .tpd-bd-delta { color: var(--color-success); } }
  &.is-down { border-color: color-mix(in srgb, var(--color-danger) 35%, transparent); .tpd-bd-delta { color: var(--color-danger); } }
  &.is-flat { .tpd-bd-delta { color: var(--color-text-muted); font-weight: 500; } }
}
.tpd-summary-remarks { display: grid; grid-template-columns: 1fr; gap: 10px; }
.tpd-remark-card {
  min-width: 0; padding: 8px 10px; border: 1px solid var(--color-border-light);
  border-radius: 8px; background: var(--color-bg-card);
}
.tpd-remark-title { display: block; margin-bottom: 4px; font-size: 11px; font-weight: 700; color: var(--color-text-primary); }
.tpd-remark-card p {
  margin: 0; max-height: 48px; overflow-y: auto;
  font-size: 11.5px; line-height: 1.5; color: var(--color-text-secondary);
  @include thin-scrollbar;
}

.tpd-foot {
  flex: 0 0 auto; height: 40px; display: flex; align-items: center; justify-content: space-between;
  padding: 0 22px; border-top: 1px solid var(--color-border-light);
  background: var(--color-bg-soft); font-size: 11.5px; color: var(--color-text-muted);
}
.tpd-tips { display: flex; align-items: center; gap: 6px; }
.tpd-tip-sep { width: 1px; height: 12px; background: var(--color-border); margin: 0 4px; }
.tpd-key {
  padding: 1px 6px; border: 1px solid var(--color-border); border-bottom-width: 2px; border-radius: 4px;
  background: var(--color-bg-card); color: var(--color-text-secondary); font-family: inherit; font-size: 10.5px;
}
.tpd-page {
  padding: 2px 10px; border-radius: 11px; background: var(--color-bg-card);
  color: var(--color-text-primary); font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums;
}

.tpd-fade-enter-active, .tpd-fade-leave-active { transition: opacity .2s ease; }
.tpd-fade-enter-from, .tpd-fade-leave-to { opacity: 0; }
.tpd-fade-enter-active .tpd-panel, .tpd-fade-leave-active .tpd-panel { transition: transform .22s ease; }
.tpd-fade-enter-from .tpd-panel, .tpd-fade-leave-to .tpd-panel { transform: translateY(8px) scale(.99); }
</style>

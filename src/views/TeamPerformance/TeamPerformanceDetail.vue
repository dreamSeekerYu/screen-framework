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
                · 上半为动态台账，下半展示选中班组的指标、扣分与绩效画像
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
                  <th v-for="(c, i) in columns" :key="`${c}-${i}`" :class="{ 'is-left': i === 1 }">{{ c }}</th>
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
                    <td v-for="m in metricColumns" :key="m" :class="metricClass(r.metrics[m])">
                      {{ displayValue(r.metrics[m]) }}
                    </td>
                    <td class="is-score">{{ displayValue(r.totalScore) }}</td>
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
                    <td v-for="w in weekColumns" :key="w" :class="metricClass(r.weekScores[w])">
                      {{ displayValue(r.weekScores[w]) }}
                    </td>
                    <td class="is-score">{{ r.total }}</td>
                    <td class="is-score">{{ r.score }}</td>
                    <td><span class="tpd-status" :class="r.veto ? 'is-veto' : 'is-ok'">{{ r.veto ? '是' : '否' }}</span></td>
                  </template>
                </tr>
                <tr v-if="!list.length"><td class="tpd-empty" :colspan="columns.length">暂无匹配记录</td></tr>
              </tbody>
            </table>
          </div>

          <div v-if="current" class="tpd-detail">
            <div class="tpd-detail-head">
              <div class="tpd-detail-title">
                <span class="tpd-detail-no">#{{ activeIndex + 1 }}</span>
                <div class="tpd-detail-title-main">
                  <h3 :title="current.teamName">{{ current.teamName }}</h3>
                  <p>{{ periodLabel }} · {{ current.workshop }} · {{ current.line }}</p>
                </div>
              </div>
              <div class="tpd-detail-meta">
                <span class="tpd-chip tpd-chip--score">{{ current.score }} 分</span>
                <span v-if="current.veto" class="tpd-chip tpd-chip--warn">一票否决</span>
                <span v-else class="tpd-chip">正常参评</span>
                <span v-if="current.confirmed" class="tpd-chip tpd-chip--ok">已确认</span>
              </div>
            </div>

            <div class="tpd-detail-body">
              <section class="tpd-col">
                <div class="tpd-block-head"><span class="tpd-bar"></span>{{ detailValueTitle }}</div>
                <div class="tpd-scroll">
                  <div class="tpd-metric-grid">
                    <div v-for="c in valueCells" :key="c.label" class="tpd-metric-cell">
                      <span class="tpd-metric-label">{{ c.label }}</span>
                      <span class="tpd-metric-value" :class="{ 'is-warn': c.warn }">{{ c.value }}</span>
                    </div>
                    <div v-if="!valueCells.length" class="tpd-none">暂无指标数据</div>
                  </div>
                </div>
              </section>

              <section class="tpd-col">
                <div class="tpd-block-head"><span class="tpd-bar"></span>扣分构成与备注</div>
                <div class="tpd-scroll">
                  <div v-if="deductionCells.length" class="tpd-ded-list">
                    <div v-for="d in deductionCells" :key="d.name" class="tpd-ded-row">
                      <span class="tpd-ded-name">{{ d.name }}</span>
                      <span class="tpd-ded-value">{{ d.value }} 分</span>
                      <div class="tpd-ded-bar"><i :style="{ width: deductionWidth(d.value) + '%' }"></i></div>
                    </div>
                  </div>
                  <div v-else class="tpd-none">本期无明显扣分</div>
                  <div class="tpd-remark">
                    <div class="tpd-remark-head">备注说明</div>
                    <p>{{ current.remark || '暂无备注' }}</p>
                  </div>
                </div>
              </section>

              <section class="tpd-col tpd-profile">
                <div class="tpd-block-head"><span class="tpd-bar"></span>绩效画像</div>
                <div class="tpd-profile-body">
                  <div class="tpd-ring" :style="ringStyle">
                    <div class="tpd-ring-inner">
                      <b>{{ current.score }}</b>
                      <span>得分</span>
                    </div>
                  </div>
                  <div class="tpd-profile-info">
                    <div class="tpd-info-cell"><span>车间</span><b>{{ current.workshop }}</b></div>
                    <div class="tpd-info-cell"><span>线体</span><b>{{ current.line }}</b></div>
                    <div class="tpd-info-cell"><span>成员</span><b>{{ (current.members || []).join(' / ') || '—' }}</b></div>
                    <div class="tpd-info-cell"><span>状态</span><b :class="{ 'is-warn': current.score < 80 }">
                      {{ scoreStatus }}
                    </b></div>
                  </div>
                </div>
              </section>
            </div>
          </div>

          <div class="tpd-foot">
            <span class="tpd-tips">
              点击表格行切换详情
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
  title: { type: String, default: '班组绩效明细台账' },
})
const emit = defineEmits(['update:modelValue'])

const activeWorkshop = ref('')
const activeIndex = ref(0)
const selectedPeriod = ref('all')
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

const list = computed(() => source.value.filter(r => {
  if (selectedPeriod.value !== 'all') {
    const rk = props.dimension === 'week' ? r.weekKey : r.monthKey
    if (rk !== selectedPeriod.value) return false
  }
  return !activeWorkshop.value || r.workshop === activeWorkshop.value
}))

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

const colWidths = computed(() => {
  const fixed = props.dimension === 'week'
    ? ['4%', '14%', '6%', '6%']
    : ['4%', '14%', '6%', '6%']
  const dynamicCount = props.dimension === 'week' ? metricColumns.value.length : weekColumns.value.length
  const dynamic = Array.from({ length: dynamicCount }, () => `${+(49 / Math.max(1, dynamicCount)).toFixed(1)}%`)
  return [...fixed, ...dynamic, '7%', '7%', '7%']
})

const detailValueTitle = computed(() => props.dimension === 'week' ? '考核维度得分' : '各周得分')

const valueCells = computed(() => {
  const r = current.value
  if (!r) return []
  if (props.dimension === 'week') {
    return metricColumns.value.map(m => ({ label: m, value: displayValue(r.metrics?.[m]), warn: numberOrNull(r.metrics?.[m]) === 0 }))
  }
  return weekColumns.value.map(w => ({ label: w, value: displayValue(r.weekScores?.[w]), warn: numberOrNull(r.weekScores?.[w]) < 80 }))
})

const deductionCells = computed(() => {
  const r = current.value
  if (!r?.deductions) return []
  return Object.entries(r.deductions)
    .map(([name, value]) => ({ name, value: numberOrNull(value) || 0 }))
    .filter(d => d.value > 0)
    .sort((a, b) => b.value - a.value)
})

const maxDeduction = computed(() => Math.max(1, ...deductionCells.value.map(d => d.value)))
const deductionWidth = v => Math.max(6, Math.round(v / maxDeduction.value * 100))

const scoreStatus = computed(() => {
  const s = current.value?.score ?? 0
  if (current.value?.veto) return '一票否决'
  if (s >= 100) return '优秀'
  if (s >= 80) return '达标'
  return '待改善'
})

const ringStyle = computed(() => {
  const s = current.value?.score ?? 0
  const color = current.value?.veto || s < 80
    ? 'var(--color-danger)'
    : (s >= 100 ? 'var(--color-success)' : 'var(--color-primary)')
  return {
    '--score': `${Math.min(100, Math.max(0, s))}%`,
    '--ring-color': color,
  }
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

function setFilter(w) {
  activeWorkshop.value = w
  activeIndex.value = 0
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
    padding: 9px 5px; border-bottom: 1px solid var(--color-border-light);
    font-size: 12px; line-height: 1.4; color: var(--color-text-primary); text-align: center; word-break: break-all;
  }
  th.is-left, td.is-left { text-align: left; padding-left: 12px; padding-right: 12px; }
  td.is-idx { color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
  td.is-score { font-weight: 700; color: var(--color-primary); font-variant-numeric: tabular-nums; }
  td.is-fail { color: var(--color-danger); font-weight: 700; }
  td.is-warn { color: var(--color-warning); font-weight: 600; }
  tbody tr {
    cursor: pointer; transition: background .15s;
    &:hover td { background: var(--color-bg-hover); }
    &.is-active td {
      background: color-mix(in srgb, var(--color-primary) 10%, transparent);
      &.is-idx { box-shadow: inset 3px 0 0 var(--color-primary); color: var(--color-primary); }
    }
  }
}
.tpd-empty { padding: 40px 0 !important; color: var(--color-text-muted) !important; }
.tpd-status {
  display: inline-block; padding: 2px 10px; border-radius: 11px; font-size: 11px; line-height: 1.5;
  &.is-done { color: var(--color-success); background: var(--color-success-bg); }
  &.is-doing { color: var(--color-warning); background: var(--color-warning-bg); }
  &.is-veto { color: var(--color-danger); background: var(--color-danger-bg); font-weight: 700; }
  &.is-ok { color: var(--color-text-secondary); background: var(--color-bg-soft); }
}

.tpd-detail {
  flex: 0 0 42%; min-height: 220px; display: flex; flex-direction: column;
  padding: 12px 22px; border-top: 1px solid var(--color-border-light); background: var(--color-bg-soft); overflow: hidden;
}
.tpd-detail-head {
  flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 18px;
  padding-bottom: 10px; border-bottom: 1px solid var(--color-border-light);
}
.tpd-detail-title { display: flex; align-items: center; gap: 12px; min-width: 0; }
.tpd-detail-no {
  flex: 0 0 auto; min-width: 36px; height: 26px; padding: 0 8px;
  display: inline-flex; align-items: center; justify-content: center; border-radius: 13px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-accent));
  color: var(--color-on-primary); font-size: 12px; font-weight: 700;
}
.tpd-detail-title-main { min-width: 0; }
.tpd-detail-title-main h3 {
  margin: 0; font-size: 15px; font-weight: 700; color: var(--color-text-primary);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.tpd-detail-title-main p { margin: 2px 0 0; font-size: 11px; color: var(--color-text-muted); }
.tpd-detail-meta { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.tpd-chip {
  padding: 3px 10px; border: 1px solid var(--color-border-light); border-radius: 12px;
  color: var(--color-text-secondary); background: var(--color-bg-card); font-size: 11.5px;
  &--score { color: var(--color-on-primary); background: var(--color-primary); border-color: var(--color-primary); font-weight: 700; }
  &--warn { color: var(--color-danger); background: var(--color-danger-bg); border-color: color-mix(in srgb, var(--color-danger) 30%, transparent); }
  &--ok { color: var(--color-success); background: var(--color-success-bg); }
}

.tpd-detail-body { flex: 1 1 auto; min-height: 0; display: flex; gap: 14px; padding-top: 12px; }
.tpd-col {
  flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; overflow: hidden;
  padding: 10px 12px; border: 1px solid var(--color-border-light); border-radius: 10px;
  background: var(--color-bg-card); box-shadow: var(--shadow-card);
}
.tpd-profile { flex: 0 0 28%; }
.tpd-block-head {
  flex: 0 0 auto; display: flex; align-items: center; gap: 7px; padding-bottom: 8px;
  font-size: 13px; font-weight: 600; color: var(--color-text-primary);
}
.tpd-bar { width: 3px; height: 14px; border-radius: 2px; background: var(--color-primary); }
.tpd-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; @include thin-scrollbar; }

.tpd-metric-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.tpd-metric-cell {
  min-width: 0; padding: 7px 9px; border: 1px solid var(--color-border-light); border-radius: 7px;
  background: var(--color-bg-soft);
}
.tpd-metric-label { display: block; font-size: 10.5px; color: var(--color-text-muted); }
.tpd-metric-value {
  display: block; margin-top: 3px; font-size: 13px; font-weight: 700; color: var(--color-text-primary);
  font-variant-numeric: tabular-nums;
  &.is-warn { color: var(--color-warning); }
}
.tpd-none { padding: 16px 0; text-align: center; font-size: 12px; color: var(--color-text-muted); grid-column: 1 / -1; }

.tpd-ded-list { display: flex; flex-direction: column; gap: 9px; }
.tpd-ded-row { display: grid; grid-template-columns: 1fr auto; gap: 4px 8px; font-size: 11.5px; }
.tpd-ded-name { color: var(--color-text-primary); font-weight: 600; }
.tpd-ded-value { color: var(--color-danger); font-weight: 700; font-variant-numeric: tabular-nums; }
.tpd-ded-bar {
  grid-column: 1 / -1; height: 5px; border-radius: 3px; overflow: hidden; background: var(--color-bg-soft);
  i { display: block; height: 100%; border-radius: 3px; background: linear-gradient(90deg, var(--color-warning), var(--color-danger)); }
}
.tpd-remark {
  margin-top: 10px; padding: 8px 10px; border-left: 3px solid var(--color-info);
  border-radius: 6px; background: var(--color-info-bg);
}
.tpd-remark-head { font-size: 11px; font-weight: 700; color: var(--color-text-primary); }
.tpd-remark p { margin: 4px 0 0; font-size: 11.5px; line-height: 1.5; color: var(--color-text-secondary); }

.tpd-profile-body { flex: 1 1 auto; min-height: 0; display: flex; align-items: center; justify-content: center; gap: 14px; }
.tpd-ring {
  flex: 0 0 92px; width: 92px; height: 92px; border-radius: 50%;
  background: conic-gradient(var(--ring-color) var(--score), var(--color-bg-soft) 0);
  display: flex; align-items: center; justify-content: center;
}
.tpd-ring-inner {
  width: 74px; height: 74px; border-radius: 50%; background: var(--color-bg-card);
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  box-shadow: inset 0 0 0 1px var(--color-border-light);
  b { font-size: 21px; font-weight: 800; line-height: 1; color: var(--ring-color); font-variant-numeric: tabular-nums; }
  span { margin-top: 4px; font-size: 10.5px; color: var(--color-text-muted); }
}
.tpd-profile-info { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.tpd-info-cell {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 5px 8px; border-radius: 6px; background: var(--color-bg-soft); font-size: 11px;
  span { color: var(--color-text-muted); }
  b { color: var(--color-text-primary); text-align: right; word-break: break-all; }
  b.is-warn { color: var(--color-warning); }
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

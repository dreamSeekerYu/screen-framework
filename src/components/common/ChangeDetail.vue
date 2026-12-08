<template>
  <Teleport to="body">
    <Transition name="chg-fade">
      <div v-if="modelValue" class="chg-mask">
        <div class="chg-dialog">
          <!-- 头部 -->
          <div class="chg-head">
            <div class="chg-head-main">
              <h2 class="chg-title">变更明细台账</h2>
              <p class="chg-sub">共 {{ list.length }} 条记录 · {{ periodLabel }}</p>
            </div>
            <div class="chg-head-actions">
              <!-- 周期下拉：维度跟随主页，弹窗内只切换周次/月份 -->
              <label class="chg-period-wrap">
                <span class="chg-period-label">{{ props.dimension === 'week' ? '周次' : '月份' }}</span>
                <PeriodSelect v-model="selectedPeriod" :options="periodOptions" :all-label="allLabel"
                              :title="`选择${props.dimension === 'week' ? '周次' : '月份'}`" />
              </label>
              <span class="chg-divider"></span>
              <!-- 工厂筛选 -->
              <button class="chg-pill" :class="{ 'is-active': activeFactory === '' }" @click="activeFactory = ''">全部</button>
              <button v-for="f in factoryList" :key="f" class="chg-pill"
                :class="{ 'is-active': activeFactory === f }" @click="activeFactory = f">{{ f }}</button>
              <span class="chg-divider"></span>
              <!-- 分类筛选 -->
              <!-- <button v-for="t in typeList" :key="t" class="chg-pill chg-pill--type"
                :class="{ 'is-active': activeType === t }" @click="activeType = activeType === t ? '' : t">{{ t }}</button> -->
              <button class="chg-back" @click="close">返回大屏</button>
            </div>
          </div>

          <!-- 上半：主表 -->
          <div ref="tableWrapRef" class="chg-table-wrap">
            <table class="chg-table">
              <colgroup>
                <col style="width: 5%" /><col style="width: 7%" /><col style="width: 7%" />
                <col style="width: 9%" /><col style="width: 11%" /><col style="width: 9%" />
                <col style="width: 52%" /><col style="width: 10%" />
              </colgroup>
              <thead>
                <tr>
                  <th>序号</th><th>周度</th><th>工厂</th><th>线体</th>
                  <th>变更分类</th><th>次数</th><th class="is-left">变更事项</th><th>状态</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(it, i) in list" :key="it.row" :data-idx="i"
                  :class="{ 'is-active': i === activeIndex }" @click="selectRow(i)">
                  <td class="is-idx">{{ i + 1 }}</td>
                  <td>{{ it.week }}</td>
                  <td><RichText :row="it" field="factory" /></td>
                  <td><RichText :row="it" field="line" fallback="—" /></td>
                  <td><span class="chg-type" :class="`tone-${typeTone(it.type)}`"><RichText :row="it" field="type" /></span></td>
                  <td>{{ it.count }}</td>
                  <td class="is-left"><RichText :row="it" field="content" /></td>
                  <td><span class="chg-status" :class="it.done ? 'is-done' : 'is-doing'"><RichText :row="it" field="status" fallback="完成" /></span></td>
                </tr>
                <tr v-if="!list.length"><td class="chg-empty" colspan="8">暂无匹配记录</td></tr>
              </tbody>
            </table>
          </div>

          <!-- 下半：选中行详情 -->
          <div v-if="current" class="chg-detail">
            <section class="chg-col chg-col--content">
              <div class="chg-col-head"><span class="chg-bar"></span>变更事项</div>
              <div class="chg-scroll">
                <div class="chg-content-card">
                  <div class="chg-meta">
                    <span class="chg-meta-item">{{ current.week }} · <RichText :row="current" field="factory" /> · <RichText :row="current" field="line" fallback="—" /></span>
                    <span class="chg-type" :class="`tone-${typeTone(current.type)}`"><RichText :row="current" field="type" /></span>
                    <span class="chg-meta-item" v-if="current.category && current.category !== current.type">源分类：<RichText :row="current" field="category" /></span>
                  </div>
                  <p class="chg-content-text"><RichText :row="current" field="content" /></p>
                </div>
              </div>
            </section>
            <section class="chg-col chg-col--before">
              <div class="chg-col-head"><span class="chg-bar chg-bar--warn"></span>变更前</div>
              <div class="chg-scroll">
                <p class="chg-ba-text" :class="{ 'is-empty': !current.before }"><RichText :row="current" field="before" fallback="—" /></p>
              </div>
            </section>
            <section class="chg-col chg-col--after">
              <div class="chg-col-head"><span class="chg-bar chg-bar--ok"></span>变更后</div>
              <div class="chg-scroll">
                <p class="chg-ba-text" :class="{ 'is-empty': !current.after }"><RichText :row="current" field="after" fallback="—" /></p>
              </div>
            </section>
            <section v-if="current.remark" class="chg-col chg-col--remark">
              <div class="chg-col-head"><span class="chg-bar chg-bar--info"></span>备注</div>
              <div class="chg-scroll">
                <p class="chg-ba-text"><RichText :row="current" field="remark" /></p>
              </div>
            </section>
          </div>

          <!-- 底部提示 -->
          <div class="chg-foot">
            <span>提示：点击表格行切换详情 · 上下方向键翻行 · Esc 返回大屏</span>
            <span class="chg-page">{{ list.length ? activeIndex + 1 : 0 }} / {{ list.length }}</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import RichText from './RichText.vue'
import PeriodSelect from './PeriodSelect.vue'
import { weekNoOf } from '@/utils/period.js'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  /** loadChanges() 解析出的全部变更明细 */
  items: { type: Array, default: () => [] },
  /** 解析器动态收集的分类顺序（保证标签色调与大屏图表同类别同色） */
  typeOrder: { type: Array, default: () => [] },
  /** 与主页面保持一致的初始维度与周期 */
  dimension: { type: String, default: 'week' },
  initialPeriod: { type: String, default: 'all' },
})
const emit = defineEmits(['update:modelValue'])

const selectedPeriod = ref('all')
const activeFactory = ref('')
const activeType = ref('')
const activeIndex = ref(0)
const tableWrapRef = ref(null)

const weekPeriods = computed(() => [...new Set(props.items.map(it => it.week).filter(Boolean))]
  .sort((a, b) => weekNoOf(a) - weekNoOf(b)))
const monthPeriods = computed(() => [...new Set(props.items.map(it => it.month).filter(Boolean))].sort())
const periodOptions = computed(() => (props.dimension === 'month' ? monthPeriods.value : weekPeriods.value)
  .map(p => ({ value: p, label: p })))
const allLabel = computed(() => props.dimension === 'month' ? '全部月份' : '全部周次')
const periodLabel = computed(() => {
  if (selectedPeriod.value === 'all') return allLabel.value
  return periodOptions.value.find(p => p.value === selectedPeriod.value)?.label || selectedPeriod.value
})

function defaultPeriodKey() {
  const keys = props.dimension === 'month' ? monthPeriods.value : weekPeriods.value
  if (props.initialPeriod && props.initialPeriod !== 'all' && keys.includes(props.initialPeriod)) {
    return props.initialPeriod
  }
  return keys[keys.length - 1] || 'all'
}
const factoryList = computed(() => {
  return [...new Set(props.items.map((it) => it.factory).filter(Boolean))].sort()
})
const typeList = computed(() => {
  const set = new Set(props.items.map((it) => it.type).filter(Boolean))
  const order = props.typeOrder
  return order.filter((t) => set.has(t)).concat([...set].filter((t) => !order.includes(t)).sort())
})

const list = computed(() => {
  const key = selectedPeriod.value
  return props.items.filter((it) => {
    if (key !== 'all') {
      const rk = props.dimension === 'month' ? it.month : it.week
      if (rk !== key) return false
    }
    return (!activeFactory.value || it.factory === activeFactory.value) &&
      (!activeType.value || it.type === activeType.value)
  })
})
const current = computed(() => list.value[activeIndex.value] || null)

/** 分类 → 色调（索引与解析器 typeOrder 对齐，跨 6 色循环，新分类自动着色） */
function typeTone(t) {
  const i = props.typeOrder.indexOf(t)
  return i >= 0 ? i % 6 : 6
}

function selectRow(i) {
  activeIndex.value = i
}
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
function close() {
  emit('update:modelValue', false)
}

// 筛选变化后选中项不越界
watch([list, () => list.value.length], () => {
  if (activeIndex.value >= list.value.length) activeIndex.value = 0
})

watch(selectedPeriod, () => { activeIndex.value = 0 })

watch(() => props.modelValue, (v) => {
  if (v) {
    selectedPeriod.value = defaultPeriodKey()
    activeFactory.value = ''
    activeIndex.value = 0
    document.body.style.overflow = 'hidden'
    scrollActiveIntoView()
  } else {
    document.body.style.overflow = ''
  }
})
// 主页切换维度/周期时，弹窗保持同步（不在弹窗内单独切维度）
watch([() => props.dimension, () => props.initialPeriod], () => {
  if (props.modelValue) selectedPeriod.value = defaultPeriodKey()
})

function onKeydown(e) {
  if (!props.modelValue) return
  if (e.key === 'ArrowDown') { e.preventDefault(); move(1) }
  else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1) }
  else if (e.key === 'Escape') { e.preventDefault(); close() }
}

onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})
</script>

<style scoped lang="scss">
.chg-mask {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: var(--overlay-bg);
}

.chg-dialog {
  position: absolute;
  /* 四周留空，不铺满整屏 */
  inset: 30px 48px;
  display: flex;
  flex-direction: column;
  /* 浮层用 elevated 背景：深色主题近不透明，避免透出大屏内容 */
  background: var(--color-bg-elevated);
  color: var(--color-text-primary);
  overflow: hidden;
  border-radius: 12px;
  box-shadow: 0 12px 48px rgba(0, 0, 0, 0.35), 0 4px 12px rgba(0, 0, 0, 0.18);
  border: 1px solid var(--color-border-light);
}

/* ========== 头部 ========== */
.chg-head {
  flex: 0 0 auto;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 22px 12px;
}

.chg-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  line-height: 1.25;
  color: var(--color-text-primary);
}

.chg-sub {
  margin: 5px 0 0;
  font-size: 12px;
  line-height: 1.4;
  color: var(--color-text-muted);
}

.chg-head-actions {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}

.chg-divider {
  width: 1px;
  height: 18px;
  background: var(--color-border-light);
  margin: 0 2px;
}

.chg-period-wrap { flex: 0 0 auto; display: inline-flex; align-items: center; gap: 6px; margin-right: 4px; }
.chg-period-label { font-size: 12px; font-weight: 600; color: var(--color-text-secondary); white-space: nowrap; }

.chg-pill {
  height: 30px;
  min-width: 52px;
  padding: 0 14px;
  border: 1px solid var(--color-border-light);
  border-radius: 15px;
  background: var(--color-bg-card);
  color: var(--color-text-secondary);
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
  transition: all 0.15s;

  &:hover {
    border-color: var(--color-border);
    color: var(--color-text-primary);
  }

  &.is-active {
    background: var(--color-primary);
    border-color: var(--color-primary);
    color: var(--color-on-primary);
  }

  &--type.is-active {
    background: var(--color-primary-emphasis);
    border-color: var(--color-primary-emphasis);
    color: var(--color-on-primary);
  }
}

.chg-back {
  height: 32px;
  padding: 0 20px;
  margin-left: 14px;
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

/* ========== 主表 ========== */
.chg-table-wrap {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
}

.chg-table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;

  th {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: 10px 6px;
    background: var(--color-bg-soft);
    border-bottom: 1px solid var(--color-border-light);
    font-size: 12.5px;
    font-weight: 600;
    color: var(--color-text-secondary);
    text-align: center;
    white-space: nowrap;
  }

  td {
    padding: 10px 6px;
    border-bottom: 1px solid var(--color-border-light);
    font-size: 13px;
    line-height: 1.45;
    color: var(--color-text-primary);
    text-align: center;
    word-break: break-all;
  }

  th.is-left,
  td.is-left {
    text-align: left;
    padding-left: 12px;
    padding-right: 12px;
  }

  td.is-idx {
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }

  tbody tr {
    cursor: pointer;
    transition: background 0.15s;

    &:hover td { background: var(--color-bg-hover); }

    &.is-active td {
      background: color-mix(in srgb, var(--color-primary) 10%, transparent);

      &.is-idx {
        box-shadow: inset 3px 0 0 var(--color-primary);
        color: var(--color-primary-emphasis);
      }
    }
  }
}

.chg-empty {
  padding: 40px 0 !important;
  color: var(--color-text-muted) !important;
}

.chg-status {
  display: inline-block;
  padding: 3px 12px;
  border-radius: 12px;
  font-size: 12px;
  line-height: 1.4;
  white-space: nowrap;

  &.is-done {
    color: var(--color-success);
    background: var(--color-success-bg);
  }

  &.is-doing {
    color: var(--color-warning);
    background: var(--color-warning-bg);
  }
}

/* ========== 分类标签 ========== */
.chg-type {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 4px;
  font-size: 12px;
  line-height: 1.4;
  white-space: nowrap;
  background: var(--color-bg-soft);

  $toneColors: (
    0: '--color-primary',
    1: '--color-success',
    2: '--color-warning',
    3: '--color-danger',
    4: '--color-accent',
    5: '--color-info',
  );

  @each $i, $varName in $toneColors {
    &.tone-#{$i} {
      color: var(#{$varName});
    }
  }

  &.tone-6 {
    color: var(--color-text-secondary);
  }
}

/* ========== 下半详情 ========== */
.chg-detail {
  flex: 0 0 auto; /* 高度随内容自适应（上限 150px 内容区）：内容少时紧凑、多时限高滚动，空间优先给明细表 */
  display: flex;
  align-items: stretch;
  padding: 12px 22px 10px;
  border-top: 1px solid var(--color-border-light);
  overflow: hidden;
}

.chg-col {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;

  & + & {
    margin-left: 18px;
    padding-left: 18px;
    border-left: 1px solid var(--color-border-light);
  }

  &--content { flex: 1 1 42%; }
  &--before { flex: 1 1 24%; }
  &--after { flex: 1 1 24%; }
  &--remark { flex: 0 0 14%; }
}

.chg-col-head {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 7px;
  padding-bottom: 8px;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--color-text-primary);
}

.chg-bar {
  width: 3px;
  height: 14px;
  border-radius: 2px;
  background: var(--color-primary);

  &--warn { background: var(--color-warning); }
  &--ok { background: var(--color-success); }
  &--info { background: var(--color-accent); }
}

.chg-scroll {
  flex: 1 1 auto;
  min-height: 0;
  max-height: 150px; /* 详情内容上限，超出滚动 */
  overflow-y: auto;
  overflow-x: hidden;
}

.chg-content-card {
  padding: 10px 12px;
  border: 1px solid var(--color-border-light);
  border-radius: 10px;
  background: var(--color-bg-soft);
}

.chg-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.chg-meta-item {
  font-size: 12.5px;
  color: var(--color-text-secondary);
}

.chg-content-text {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.7;
  color: var(--color-text-primary);
  word-break: break-all;
}

.chg-ba-text {
  margin: 0;
  padding: 9px 11px;
  border-radius: 8px;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--color-text-secondary);
  background: var(--color-bg-soft);
  word-break: break-all;

  &.is-empty { color: var(--color-text-muted); }
}

/* ========== 底部 ========== */
.chg-foot {
  flex: 0 0 auto;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 22px;
  border-top: 1px solid var(--color-border-light);
  background: var(--color-bg-soft);
  font-size: 12px;
  color: var(--color-text-muted);
}

.chg-page {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary);
  font-variant-numeric: tabular-nums;
}

/* ========== 过渡 ========== */
.chg-fade-enter-active,
.chg-fade-leave-active { transition: opacity 0.2s ease; }

.chg-fade-enter-from,
.chg-fade-leave-to { opacity: 0; }
</style>

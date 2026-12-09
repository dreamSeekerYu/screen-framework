<template>
  <Teleport to="body">
    <Transition name="wpd-fade">
      <div v-if="modelValue" class="wpd-mask">
        <div class="wpd-panel">
          <!-- 头部 -->
          <div class="wpd-head">
            <div class="wpd-head-main">
              <h2 class="wpd-title">{{ title }}</h2>
              <p class="wpd-sub">
                共 {{ currentWeek?.stats.total || 0 }} 项 · {{ currentWeek?.title || '—' }} · 按车间分组展示计划进度
              </p>
            </div>
            <div class="wpd-head-actions">
              <label class="wpd-period-wrap">
                <span class="wpd-period-label">周期</span>
                <PeriodSelect v-model="activePeriod" :options="periodOptions" all-label="全部周期" title="选择统计周期" />
              </label>
              <span class="wpd-divider"></span>
              <label class="wpd-period-wrap">
                <span class="wpd-period-label">车间</span>
                <PeriodSelect v-model="filter.workshop" :options="workshopFilterOptions" all-label="全部车间" title="选择车间" />
              </label>
              <label class="wpd-period-wrap">
                <span class="wpd-period-label">状态</span>
                <PeriodSelect v-model="filter.status" :options="statusOptions" all-label="全部状态" title="选择完成状态" />
              </label>
              <div class="wpd-search">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" stroke-linecap="round" />
                </svg>
                <input v-model="filter.keyword" type="text" placeholder="搜索负责人 / 事项关键字" />
              </div>
              <button class="wpd-back" @click="close">返回大屏</button>
            </div>
          </div>

          <!-- 统计条 -->
          <div v-if="currentWeek" class="wpd-stats">
            <div class="wpd-stat">
              <span class="wpd-stat-label">计划总数</span>
              <b class="wpd-stat-value">{{ currentWeek.stats.total }}</b>
              <span class="wpd-stat-unit">项</span>
            </div>
            <div class="wpd-stat wpd-stat--done">
              <span class="wpd-stat-label">已完成</span>
              <b class="wpd-stat-value">{{ currentWeek.stats.done }}</b>
              <span class="wpd-stat-unit">项</span>
            </div>
            <div class="wpd-stat wpd-stat--doing">
              <span class="wpd-stat-label">推进中</span>
              <b class="wpd-stat-value">{{ currentWeek.stats.doing }}</b>
              <span class="wpd-stat-unit">项</span>
            </div>
            <div class="wpd-stat wpd-stat--todo">
              <span class="wpd-stat-label">待启动</span>
              <b class="wpd-stat-value">{{ currentWeek.stats.todo }}</b>
              <span class="wpd-stat-unit">项</span>
            </div>
            <div class="wpd-stat wpd-stat--rate">
              <span class="wpd-stat-label">完成率</span>
              <b class="wpd-stat-value">{{ (currentWeek.stats.rate * 100).toFixed(0) }}</b>
              <span class="wpd-stat-unit">%</span>
            </div>
          </div>

          <!-- 空态 -->
          <div v-if="!currentWeek || filteredItems.length === 0" class="wpd-empty">
            <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.4">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M3 9h18M8 4v5M8 13h8M8 17h5" stroke-linecap="round" />
            </svg>
            <div class="wpd-empty-text">{{ currentWeek ? '当前筛选条件下暂无数据' : '暂无周度计划数据' }}</div>
          </div>

          <!-- 表格 -->
          <div v-else class="wpd-table-wrap">
            <table class="wpd-table">
              <colgroup>
                <col style="width: 5%" />
                <col style="width: 7%" />
                <col v-if="hasTag" style="width: 9%" />
                <col />
                <col style="width: 15%" />
                <col style="width: 13%" />
                <col v-if="hasRemark" style="width: 18%" />
              </colgroup>
              <thead>
                <tr>
                  <th>序号</th>
                  <th>车间</th>
                  <th v-if="hasTag">要点标签</th>
                  <th class="is-left">计划事项</th>
                  <th>完成度</th>
                  <th>负责人 / 节点</th>
                  <th v-if="hasRemark" class="is-left">备注说明</th>
                </tr>
              </thead>
              <tbody>
                <template v-for="(group, gIdx) in groupedByWorkshop" :key="gIdx">
                  <tr v-if="filter.workshop === 'all'" class="wpd-group-row">
                    <td :colspan="hasRemark ? (hasTag ? 7 : 6) : (hasTag ? 6 : 5)">
                      <span class="wpd-group-name"><i class="wpd-group-bar"></i>{{ group.name }}</span>
                      <span class="wpd-group-stat">共 {{ group.items.length }} 项 · 已完成 {{ countStatus(group.items, 'done') }} 项</span>
                    </td>
                  </tr>
                  <tr v-for="(it, iIdx) in group.items" :key="gIdx + '-' + iIdx" :class="['wpd-row', 'st-' + it.status]">
                    <td class="is-idx">{{ iIdx + 1 }}</td>
                    <td class="is-group"><RichText :row="it" field="group" /></td>
                    <td v-if="hasTag"><Tag v-if="it.tag" :text="it.tag" type="info" size="small" plain /></td>
                    <td class="is-left"><RichText :row="it" field="plan" /></td>
                    <td>
                      <div class="wpd-progress">
                        <Progress :percentage="Math.round(it.percent * 100)" :status="progressStatus(it.status)"
                          :stroke-width="6" :show-text="false">
                          <template #text><span></span></template>
                        </Progress>
                        <span class="wpd-progress-text" :class="'txt-' + it.status">
                          {{ statusLabel(it.status) }} {{ it.status === 'doing' ? Math.round(it.percent * 100) + '%' :
                            (it.status === 'done' ? '100%' : '0%') }}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div class="wpd-owner"><RichText :row="it" field="owner" fallback="—" /></div>
                      <div class="wpd-date" v-if="it.finishAt">{{ it.finishAt }}</div>
                    </td>
                    <td v-if="hasRemark" class="is-left wpd-remark">
                      <span :title="it.remark"><RichText :row="it" field="remark" fallback="—" /></span>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>

          <!-- 底部提示 -->
          <div class="wpd-foot">
            <span>显示 {{ filteredItems.length }} / {{ currentWeek?.stats.total || 0 }} 项{{ hasFilter ? '（已筛选）' : '' }}</span>
            <button v-if="hasFilter" class="wpd-reset" @click="resetFilter">清除筛选</button>
            <span v-else>提示：顶部可切换周期、车间与完成状态</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import PeriodSelect from './PeriodSelect.vue'
import Tag from './Tag.vue'
import Progress from './Progress.vue'
import RichText from './RichText.vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  weeks: { type: Array, default: () => [] },
  workshops: { type: Array, default: () => [] },
  title: { type: String, default: '周度计划完整台账' },
  defaultWeek: { type: Number, default: 0 },
})
const emit = defineEmits(['update:modelValue'])

const activePeriod = ref(props.weeks[props.defaultWeek]?.title || props.weeks[0]?.title || '')
const filter = ref({ workshop: 'all', status: 'all', keyword: '' })

watch(() => props.weeks, (list) => {
  activePeriod.value = list[props.defaultWeek]?.title || list[0]?.title || ''
})
watch(() => props.defaultWeek, (idx) => {
  activePeriod.value = props.weeks[idx]?.title || props.weeks[0]?.title || ''
})
watch(() => props.modelValue, (v) => { if (v) resetFilter() })

const workshopOptions = computed(() => props.workshops)
const workshopFilterOptions = computed(() => props.workshops.map(g => ({ value: g, label: g })))
const statusOptions = [
  { value: 'done', label: '已完成' },
  { value: 'doing', label: '推进中' },
  { value: 'todo', label: '待启动' },
]
const periodOptions = computed(() => props.weeks.map((w) => ({ value: w.title, label: w.title })))
const hasFilter = computed(() =>
  filter.value.workshop !== 'all' || filter.value.status !== 'all' || !!filter.value.keyword.trim())

const currentWeek = computed(() =>
  props.weeks.find((w) => w.title === activePeriod.value) || props.weeks[0] || null,
)

const hasTag = computed(() =>
  currentWeek.value && currentWeek.value.items.some((i) => i.tag),
)
const hasRemark = computed(() =>
  currentWeek.value && currentWeek.value.items.some((i) => i.remark),
)

const filteredItems = computed(() => {
  if (!currentWeek.value) return []
  const kw = filter.value.keyword.trim().toLowerCase()
  return currentWeek.value.items.filter((it) => {
    if (filter.value.workshop !== 'all' && it.group !== filter.value.workshop) return false
    if (filter.value.status !== 'all' && it.status !== filter.value.status) return false
    if (kw) {
      const hit = (it.owner || '').toLowerCase().includes(kw) ||
        (it.plan || '').toLowerCase().includes(kw) ||
        (it.tag || '').toLowerCase().includes(kw) ||
        (it.remark || '').toLowerCase().includes(kw)
      if (!hit) return false
    }
    return true
  })
})

const groupedByWorkshop = computed(() => {
  const map = new Map()
  filteredItems.value.forEach((it) => {
    const g = it.group || '其他'
    if (!map.has(g)) map.set(g, [])
    map.get(g).push(it)
  })
  return Array.from(map.entries()).map(([name, items]) => ({ name, items }))
})

function countStatus(items, s) { return items.filter((i) => i.status === s).length }
function resetFilter() { filter.value = { workshop: 'all', status: 'all', keyword: '' } }
function close() { emit('update:modelValue', false) }
function statusLabel(s) {
  return s === 'done' ? '已完成' : s === 'doing' ? '推进中' : '待启动'
}
function progressStatus(s) {
  if (s === 'done') return 'success'
  if (s === 'doing') return 'warning'
  return 'info'
}
function onKeydown(e) {
  if (e.key === 'Escape' && props.modelValue) close()
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<style lang="scss" scoped>
.wpd-mask {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: var(--overlay-bg);
}

.wpd-panel {
  position: absolute;
  inset: 30px 48px;
  display: flex;
  flex-direction: column;
  background: var(--color-bg-card);
  color: var(--color-text-primary);
  overflow: hidden;
  border-radius: 12px;
  box-shadow: 0 12px 48px rgba(0, 0, 0, 0.25), 0 4px 12px rgba(0, 0, 0, 0.12);
  border: 1px solid var(--color-border-light);
}

/* ========== 头部 ========== */
.wpd-head {
  flex: 0 0 auto;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 22px 12px;
}

.wpd-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  line-height: 1.25;
  color: var(--color-text-primary);
}

.wpd-sub {
  margin: 5px 0 0;
  font-size: 12px;
  line-height: 1.4;
  color: var(--color-text-muted);
}

.wpd-head-actions {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.wpd-period-wrap { flex: 0 0 auto; display: inline-flex; align-items: center; gap: 6px; margin-right: 4px; }
.wpd-period-label { font-size: 12px; font-weight: 600; color: var(--color-text-secondary); white-space: nowrap; }
.wpd-divider { width: 1px; height: 18px; background: var(--color-border-light); margin: 0 2px; }

.wpd-search {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--color-border-light);
  border-radius: 15px;
  background: var(--color-bg-soft);
  color: var(--color-text-muted);

  input {
    width: 170px;
    border: none;
    outline: none;
    background: transparent;
    color: var(--color-text-primary);
    font-size: 12px;
    font-family: inherit;

    &::placeholder { color: var(--color-text-muted); }
  }

  &:focus-within { border-color: var(--color-primary); }
}

.wpd-back {
  height: 32px;
  padding: 0 20px;
  margin-left: 8px;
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

/* ========== 统计条 ========== */
.wpd-stats {
  flex: 0 0 auto;
  display: flex;
  gap: 12px;
  padding: 0 22px 14px;
}

.wpd-stat {
  flex: 1;
  display: flex;
  align-items: baseline;
  gap: 6px;
  padding: 10px 14px;
  border: 1px solid var(--color-border-light);
  border-left: 3px solid var(--color-primary);
  border-radius: 8px;
  background: var(--color-bg-soft);

  &--done { border-left-color: var(--color-success); }
  &--doing { border-left-color: var(--color-warning); }
  &--todo { border-left-color: var(--color-text-muted); }
  &--rate { border-left-color: var(--color-accent); }
}

.wpd-stat-label {
  font-size: 12px;
  color: var(--color-text-secondary);
  white-space: nowrap;
}

.wpd-stat-value {
  margin-left: auto;
  font-size: 22px;
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--color-primary-emphasis);
}

.wpd-stat--done .wpd-stat-value { color: var(--color-success); }
.wpd-stat--doing .wpd-stat-value { color: var(--color-warning); }
.wpd-stat--todo .wpd-stat-value { color: var(--color-text-secondary); }
.wpd-stat--rate .wpd-stat-value { color: var(--color-accent); }

.wpd-stat-unit { font-size: 12px; color: var(--color-text-muted); }

/* ========== 主表 ========== */
.wpd-table-wrap {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 0 22px 8px;
}

.wpd-table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;

  th {
    position: sticky;
    top: 0;
    z-index: 2;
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
    padding: 9px 6px;
    border-bottom: 1px solid var(--color-border-light);
    font-size: 13px;
    line-height: 1.4;
    color: var(--color-text-primary);
    text-align: center;
    word-break: break-all;
  }

  th.is-left,
  td.is-left { text-align: left; padding-left: 12px; padding-right: 12px; }
  td.is-idx { color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
  td.is-group { font-weight: 600; color: var(--color-primary-emphasis); }
}

.wpd-group-row td {
  background: color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-soft));
  padding: 8px 12px;
  text-align: left;
  border-bottom: 1px solid var(--color-border-light);
}

.wpd-group-name {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
  color: var(--color-primary-emphasis);
}

.wpd-group-bar {
  width: 3px;
  height: 14px;
  border-radius: 2px;
  background: var(--color-primary);
}

.wpd-group-stat {
  margin-left: 12px;
  font-size: 12px;
  font-weight: 400;
  color: var(--color-text-muted);
}

.wpd-row {
  transition: background 0.12s;

  &:hover td { background: var(--color-bg-hover); }
  &.st-done td.is-left { color: var(--color-text-secondary); }
}

.wpd-progress {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: center;
}

.wpd-progress-text { font-size: 12px; white-space: nowrap; }
.txt-done { color: var(--color-success); }
.txt-doing { color: var(--color-warning); }
.txt-todo { color: var(--color-text-muted); }

.wpd-owner { font-size: 13px; }
.wpd-date { font-size: 11px; color: var(--color-text-muted); margin-top: 2px; }

.wpd-remark {
  color: var(--color-text-secondary);
  font-size: 12px;

  span {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
}

/* ========== 空态 ========== */
.wpd-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--color-text-muted);
}

.wpd-empty-text { font-size: 14px; }

/* ========== 底部 ========== */
.wpd-foot {
  flex: 0 0 auto;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 22px;
  border-top: 1px solid var(--color-border-light);
  font-size: 12px;
  color: var(--color-text-muted);
}

.wpd-reset {
  height: 26px;
  padding: 0 12px;
  border: 1px solid var(--color-border-light);
  border-radius: 13px;
  background: var(--color-bg-soft);
  color: var(--color-text-secondary);
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;

  &:hover { color: var(--color-primary); border-color: var(--color-primary); }
}

/* ========== 过渡 ========== */
.wpd-fade-enter-active,
.wpd-fade-leave-active { transition: opacity 0.18s ease; }
.wpd-fade-enter-from,
.wpd-fade-leave-to { opacity: 0; }
.wpd-fade-enter-active .wpd-panel,
.wpd-fade-leave-active .wpd-panel { transition: transform 0.18s ease; }
.wpd-fade-enter-from .wpd-panel,
.wpd-fade-leave-to .wpd-panel { transform: translateY(12px) scale(0.99); }
</style>

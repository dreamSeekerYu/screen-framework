<template>
  <Dialog v-model="visible" width="96%" top="2vh" title="不合格品评审明细台账"
          :show-close="true" :show-fullscreen="false">
    <!-- 工具栏与来料弹窗一致：置于标题栏，筛选/翻页/返回一目了然 -->
    <template #header-extra>
      <div class="nrd-toolbar">
        <div class="nrd-nav">
          <button :disabled="activeIndex <= 0" title="上一条" @click="selectRow(activeIndex - 1)">‹</button>
          <span class="nrd-page">{{ list.length ? activeIndex + 1 : 0 }} / {{ list.length }}</span>
          <button :disabled="activeIndex >= list.length - 1" title="下一条" @click="selectRow(activeIndex + 1)">›</button>
        </div>
        <div class="nrd-filters">
          <label class="nrd-filter">
            <span>{{ dimension === 'week' ? '周次' : '月份' }}</span>
            <PeriodSelect v-model="selectedPeriod" :options="periodSelectOptions" :all-label="allLabel"
                          :title="`选择${dimension === 'week' ? '周次' : '月份'}`" />
          </label>
          <label class="nrd-filter">
            <span>车间</span>
            <select v-model="activeWorkshop">
              <option value="all">全部</option>
              <option v-for="w in workshopList" :key="w" :value="w">{{ w }}</option>
            </select>
          </label>
          <label class="nrd-filter">
            <span>等级</span>
            <select v-model="activeLevel">
              <option value="all">全部</option>
              <option v-for="l in levelList" :key="l" :value="l">{{ l }}</option>
            </select>
          </label>
          <button class="nrd-reset" @click="resetFilters">重置筛选</button>
        </div>
        <button class="nrd-back" @click="close">返回大屏</button>
      </div>
    </template>

    <div ref="rootRef" class="nrd">
      <div class="nrd-main">
        <!-- 上半：主表（问题级字段用 rowspan 还原 Excel 合并单元格） -->
        <div ref="tableWrapRef" class="nrd-table-wrap">
          <table class="nrd-table">
            <colgroup>
              <col style="width:4%" /><col style="width:5%" /><col style="width:5%" /><col style="width:4%" />
              <col style="width:5%" /><col style="width:16%" /><col style="width:5%" /><col style="width:6%" />
              <col style="width:5%" /><col style="width:6%" /><col style="width:15%" /><col style="width:18%" />
            </colgroup>
            <thead>
              <tr>
                <th>序号</th><th>周度</th><th>车间</th><th>线体</th><th>等级</th>
                <th class="is-left">问题标题</th><th>责任人</th><th>处理状态</th>
                <th>报废支数</th><th>关闭时效</th><th class="is-left">原因分析</th><th class="is-left">处理措施</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="(r, ri) in list" :key="r.id">
                <tr v-for="(d, di) in r.details" :key="`${r.id}-${d.idx}`"
                    :class="{ 'is-active': ri === activeIndex && d.idx === activeDetail }"
                    @click="selectRow(ri, d.idx)">
                  <template v-if="di === 0">
                    <td class="is-idx" :rowspan="r.details.length">
                      <span class="nrd-row-no" :class="{ 'is-current': ri === activeIndex }">{{ r.seq }}</span>
                    </td>
                    <td :rowspan="r.details.length">{{ r.weekLabel }}</td>
                    <td :rowspan="r.details.length"><span class="nrd-ws"><RichText :row="r" field="workshop" /></span></td>
                    <td :rowspan="r.details.length"><RichText :row="r" field="line" fallback="—" /></td>
                    <td :rowspan="r.details.length"><span class="nrd-level" :class="levelClass(r.level)">{{ r.level }}</span></td>
                    <td class="is-left" :rowspan="r.details.length" :title="r.title"><RichText :row="r" field="title" /></td>
                    <td :rowspan="r.details.length"><RichText :row="r" field="owner" fallback="—" /></td>
                    <td :rowspan="r.details.length"><span class="nrd-status" :class="statusClass(r.status)">{{ r.status }}</span></td>
                    <td class="is-count" :rowspan="r.details.length">{{ r.scrap }}</td>
                    <td :rowspan="r.details.length"><span class="nrd-hours" :class="{ 'is-over': r.hours > 48 }">{{ r.hours }}h</span></td>
                  </template>
                  <td class="is-left nrd-detail-cell" :title="d.cause.join('；')">
                    <template v-if="d.cause.length">
                      <template v-for="(t, ti) in d.cause" :key="ti">
                        <RichText :runs="(d.causeRichLines || [])[ti]" :text="t" /><template v-if="ti < d.cause.length - 1">；</template>
                      </template>
                    </template>
                    <template v-else>—</template>
                  </td>
                  <td class="is-left nrd-detail-cell" :title="d.action.join('；')">
                    <template v-if="d.action.length">
                      <template v-for="(t, ti) in d.action" :key="ti">
                        <RichText :runs="(d.actionRichLines || [])[ti]" :text="t" /><template v-if="ti < d.action.length - 1">；</template>
                      </template>
                    </template>
                    <template v-else>—</template>
                  </td>
                </tr>
              </template>
              <tr v-if="!list.length"><td class="nrd-empty" colspan="12">暂无匹配记录</td></tr>
            </tbody>
          </table>
        </div>

        <!-- 下半：选中评审单完整详情（卡片化分层，对齐一次交检/来料弹窗） -->
        <div v-if="current" class="nrd-detail">
          <div class="nrd-detail-head">
            <div class="nrd-detail-title">
              <span class="nrd-detail-no">#{{ current.seq }}</span>
              <div class="nrd-detail-title-main">
                <h3 :title="current.title"><RichText :row="current" field="title" /></h3>
                <p>{{ current.weekLabel }} · <RichText :row="current" field="workshop" /> · <RichText :row="current" field="line" fallback="—" /> · {{ current.dateLabel || '—' }}
                  <span v-if="current.rowSpan > 1" class="nrd-merge-tip">合并 {{ current.rowSpan }} 行明细</span>
                </p>
              </div>
            </div>
            <div class="nrd-detail-meta">
              <span class="nrd-chip" :class="`is-${levelClass(current.level)}`">{{ current.level }}</span>
              <span class="nrd-chip"><RichText :row="current" field="type" /></span>
              <span class="nrd-chip"><RichText :row="current" field="owner" fallback="责任人未填" /></span>
              <span class="nrd-chip is-scrap">报废 <b>{{ current.scrap }}</b> 支</span>
              <span class="nrd-chip" :class="current.hours > 48 ? 'is-over' : ''">{{ current.hours }}h</span>
              <span class="nrd-status" :class="statusClass(current.status)">{{ current.status }}</span>
            </div>
          </div>

          <div class="nrd-detail-body">
            <!-- 一、评审信息 -->
            <section class="nrd-col nrd-info">
              <div class="nrd-block-head"><span class="nrd-bar"></span>评审信息</div>
              <div class="nrd-info-grid">
                <div v-for="c in infoCells" :key="c.label" class="nrd-info-cell">
                  <span class="nrd-info-label">{{ c.label }}</span>
                  <span class="nrd-info-value" :class="{ 'is-warn': c.warn }">
                    <RichText v-if="c.field" :row="current" :field="c.field" :fallback="c.fallback || '—'" />
                    <template v-else>{{ c.value }}</template>
                  </span>
                </div>
              </div>
              <div v-if="current.remark" class="nrd-remark">
                <span class="nrd-remark-label">备注</span><RichText :row="current" field="remark" />
              </div>
            </section>

            <!-- 二、问题描述 -->
            <section class="nrd-col nrd-desc">
              <div class="nrd-block-head">
                <span class="nrd-bar" style="background: var(--color-info)"></span>问题描述
                <span class="nrd-count">{{ detailItems('description').length }} 条</span>
              </div>
              <div class="nrd-text-card">
                <div class="nrd-text-card-body">
                  <div v-for="(item, i) in detailItems('description')" :key="i" class="nrd-merge-line">
                    <span v-if="item.no" class="nrd-merge-no" style="background: var(--color-info)">{{ item.no }}</span>
                    <span class="nrd-merge-text"><RichText :runs="item.runs" :text="item.text" /></span>
                  </div>
                  <div v-if="!detailItems('description').length" class="nrd-none">暂无问题描述</div>
                </div>
              </div>
            </section>

            <!-- 三、原因分析 / 评审意见 / 处理措施（卡片化 + 编号徽标） -->
            <section class="nrd-col nrd-review">
              <div v-for="sec in sections" :key="sec.key" class="nrd-text-card"
                   :style="{ borderLeftColor: sec.color }">
                <div class="nrd-text-card-head">
                  <span class="nrd-bar" :style="{ background: sec.color }"></span>{{ sec.label }}
                  <span class="nrd-count">{{ detailItems(sec.key).length }} 条</span>
                </div>
                <div class="nrd-text-card-body">
                  <div v-for="(item, i) in detailItems(sec.key)" :key="i" class="nrd-merge-line">
                    <span v-if="item.no" class="nrd-merge-no" :style="{ background: sec.color }">{{ item.no }}</span>
                    <span class="nrd-merge-text"><RichText :runs="item.runs" :text="item.text" /></span>
                  </div>
                  <div v-if="!detailItems(sec.key).length" class="nrd-none">暂无{{ sec.label }}</div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>

      <!-- 底部提示 -->
      <div class="nrd-foot">
        <span class="nrd-tips">
          点击表格行切换详情
          <i class="nrd-tip-sep"></i>
          <kbd class="nrd-key">↑</kbd><kbd class="nrd-key">↓</kbd> 翻行
          <i class="nrd-tip-sep"></i>
          <kbd class="nrd-key">Esc</kbd> 返回大屏
          <i class="nrd-tip-sep"></i>
          问题级字段按合并单元格归并，原因/意见/措施逐条编号展示
        </span>
        <span class="nrd-page">{{ list.length ? activeIndex + 1 : 0 }} / {{ list.length }}</span>
      </div>
    </div>
  </Dialog>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import Dialog from '@/components/common/Dialog.vue'
import PeriodSelect from '@/components/common/PeriodSelect.vue'
import RichText from '@/components/common/RichText.vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  reviews: { type: Array, default: () => [] },
  dimension: { type: String, default: 'week' },
  periods: { type: Array, default: () => [] },
  initialPeriod: { type: String, default: 'all' },
  workshops: { type: Array, default: () => [] },
  levels: { type: Array, default: () => [] },
})
const emit = defineEmits(['update:modelValue'])

const periodSelectOptions = computed(() => props.periods.map(p => ({ value: p.key, label: p.label })))
const allLabel = computed(() => props.dimension === 'week' ? '全部周次' : '全部月份')

const visible = computed({
  get: () => props.modelValue,
  set: v => emit('update:modelValue', v),
})

const selectedPeriod = ref('all')
const activeWorkshop = ref('all')
const activeLevel = ref('all')
const activeIndex = ref(0)
const activeDetail = ref(1)
const tableWrapRef = ref(null)
const rootRef = ref(null)

function defaultPeriod() {
  const keys = props.periods.map(p => p.key)
  if (props.initialPeriod && props.initialPeriod !== 'all' && keys.includes(props.initialPeriod)) {
    return props.initialPeriod
  }
  // 主页面周期不可用时，取台账最新周期（解析器已按时间倒序，首项即最新）
  return keys[0] || 'all'
}
watch(() => props.modelValue, open => {
  if (!open) return
  selectedPeriod.value = defaultPeriod()
  activeWorkshop.value = 'all'
  activeLevel.value = 'all'
  activeIndex.value = 0
  activeDetail.value = 1
}, { immediate: true })

const workshopList = computed(() => props.workshops.length
  ? props.workshops
  : [...new Set(props.reviews.map(r => r.workshop))].sort())
const levelList = computed(() => props.levels.length
  ? props.levels
  : [...new Set(props.reviews.map(r => r.level))].sort())

const list = computed(() => props.reviews.filter(r => {
  if (selectedPeriod.value !== 'all') {
    const key = props.dimension === 'month' ? r.monthKey : r.weekKey
    if (key !== selectedPeriod.value) return false
  }
  if (activeWorkshop.value !== 'all' && r.workshop !== activeWorkshop.value) return false
  if (activeLevel.value !== 'all' && r.level !== activeLevel.value) return false
  return true
}))

const current = computed(() => list.value[activeIndex.value] || null)
watch(list, () => { if (activeIndex.value >= list.value.length) { activeIndex.value = 0; activeDetail.value = 1 } })

function selectRow(i, detailIdx = 1) {
  if (i < 0 || i >= list.value.length) return
  activeIndex.value = i
  activeDetail.value = detailIdx
  nextTick(() => {
    const row = tableWrapRef.value?.querySelector(`tbody tr.is-active`)
    row?.scrollIntoView({ block: 'nearest' })
  })
}

const infoCells = computed(() => {
  const r = current.value
  if (!r) return []
  return [
    { label: '评审单号', value: r.id },
    { label: '周度', value: r.weekLabel },
    { label: '所属车间', value: r.workshop, field: 'workshop' },
    { label: '线体', value: r.line || '—', field: 'line' },
    { label: '等级', value: r.level },
    { label: '不良类型', value: r.type, field: 'type' },
    { label: '责任人', value: r.owner || '—', field: 'owner' },
    { label: '发生时间', value: r.dateLabel || '—' },
    { label: '处理状态', value: r.status, field: 'status' },
    { label: '涉及数量', value: `${r.qty} 支` },
    { label: '报废支数', value: `${r.scrap} 支`, warn: r.scrap > 0 },
    { label: '关闭时效', value: `${r.hours} h`, warn: r.hours > 48 },
    { label: '处理方式', value: r.handle || '—', field: 'handle' },
    { label: '是否跟进', value: r.follow || '—', field: 'follow' },
  ]
})

const sections = [
  { key: 'cause', label: '原因分析', color: 'var(--color-warning)' },
  { key: 'opinion', label: '评审意见', color: 'var(--color-info)' },
  { key: 'action', label: '处理措施', color: 'var(--color-success)' },
]

/** 多条明细时返回明细序号用于徽标编号，单条时 no=0 不显示编号 */
function detailItems(key) {
  const r = current.value
  if (!r) return []
  const multi = r.details.length > 1
  return r.details.flatMap(d => (d[key] || []).map((t, i) => ({
    no: multi ? d.idx : 0,
    text: t,
    runs: (d[key + 'RichLines'] || [])[i] || null,
  })))
}

const levelClass = level => /严重/.test(level) ? 'critical' : /一般/.test(level) ? 'normal' : 'minor'
const statusClass = status => /已闭环/.test(status) ? 'done' : /进行中/.test(status) ? 'doing' : 'pending'
function resetFilters() {
  selectedPeriod.value = defaultPeriod()
  activeWorkshop.value = 'all'
  activeLevel.value = 'all'
  activeIndex.value = 0
  activeDetail.value = 1
}
function close() { visible.value = false }

function onKeydown(e) {
  if (!props.modelValue) return
  if (e.key === 'ArrowDown') { e.preventDefault(); selectRow(Math.min(activeIndex.value + 1, list.value.length - 1)) }
  else if (e.key === 'ArrowUp') { e.preventDefault(); selectRow(Math.max(activeIndex.value - 1, 0)) }
}
onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
</script>

<style lang="scss" scoped>
/* 标题栏工具栏：与来料弹窗一致，筛选/翻页/返回集中在头部 */
.nrd-toolbar { display: flex; align-items: center; gap: 16px; }
.nrd-nav { display: inline-flex; align-items: center; gap: 6px;
  button { width: 26px; height: 26px; display: inline-flex; align-items: center; justify-content: center;
    font-size: 16px; cursor: pointer; color: var(--color-text-primary); background: var(--color-bg-soft);
    border: 1px solid var(--color-border-light); border-radius: 6px;
    &:disabled { opacity: .4; cursor: not-allowed; }
    &:hover:not(:disabled) { border-color: var(--color-primary); } }
}
.nrd-page { font-size: 11px; font-variant-numeric: tabular-nums; font-weight: 600; color: var(--color-text-secondary); }
.nrd-filters { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.nrd-filter { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; color: var(--color-text-muted);
  span { white-space: nowrap; }
  select { padding: 5px 9px; font-size: 11px; font-family: inherit; color: var(--color-text-primary);
    background: var(--color-bg-soft); border: 1px solid var(--color-border-light); border-radius: 6px; outline: none;
    &:focus { border-color: var(--color-primary); } }
}
.nrd-reset, .nrd-back { padding: 5px 12px; font-size: 11px; font-family: inherit; cursor: pointer; border-radius: 6px;
  color: var(--color-text-secondary); background: var(--color-bg-soft); border: 1px solid var(--color-border-light);
  &:hover { border-color: var(--color-primary); color: var(--color-primary); } }
.nrd-back { color: var(--color-on-primary); background: var(--color-primary); border-color: transparent;
  &:hover { filter: brightness(1.08); color: var(--color-on-primary); } }

.nrd { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; overflow: hidden; }
.nrd-main { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 46fr) minmax(0, 54fr); gap: 10px; }
.nrd-table-wrap { min-height: 0; overflow: auto; border: 1px solid var(--color-border-light); border-radius: 10px;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 6px; height: 6px; }
  &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; } }
.nrd-table { width: 100%; border-collapse: collapse; font-size: 11px; white-space: nowrap;
  th { position: sticky; top: 0; z-index: 2; padding: 8px; text-align: center; font-weight: 600;
    color: var(--color-primary); background: var(--color-bg-elevated); border-bottom: 1px solid var(--color-border); }
  td { padding: 7px 8px; text-align: center; color: var(--color-text-secondary); border-bottom: 1px solid var(--color-border-light);
    vertical-align: middle; }
  tbody tr { cursor: pointer; transition: background .15s;
    &:hover { background: var(--color-bg-hover); }
    &.is-active { background: color-mix(in srgb, var(--color-primary) 12%, transparent);
      td { color: var(--color-text-primary); }
      td:first-child { box-shadow: inset 3px 0 0 var(--color-primary); } } }
  .is-left { text-align: left; max-width: 280px; overflow: hidden; text-overflow: ellipsis; }
  .is-idx { color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
  .is-count { font-weight: 700; color: var(--color-danger); font-variant-numeric: tabular-nums; }
  .nrd-detail-cell { max-width: 290px; font-size: 10.5px; color: var(--color-text-muted); }
  .nrd-empty { padding: 24px; color: var(--color-text-muted); }
}
.nrd-row-no { display: inline-flex; align-items: center; justify-content: center; min-width: 22px; height: 18px;
  border-radius: 5px; color: var(--color-text-secondary); background: var(--color-bg-soft);
  font-variant-numeric: tabular-nums; font-weight: 600;
  &.is-current { color: var(--color-on-primary); background: var(--color-primary); } }
.nrd-ws { display: inline-block; padding: 1px 7px; border-radius: 8px; font-weight: 700;
  color: var(--color-primary); background: color-mix(in srgb, var(--color-primary) 12%, transparent); }
.nrd-level { display: inline-block; padding: 2px 7px; border-radius: 9px; font-size: 10px;
  &.critical { color: var(--color-danger); background: var(--color-danger-bg); }
  &.normal { color: var(--color-warning); background: var(--color-warning-bg); }
  &.minor { color: var(--color-info); background: var(--color-info-bg); } }
.nrd-status { display: inline-block; padding: 2px 8px; border-radius: 9px; font-size: 10px;
  &.done { color: var(--color-success); background: var(--color-success-bg); }
  &.doing { color: var(--color-warning); background: var(--color-warning-bg); }
  &.pending { color: var(--color-danger); background: var(--color-danger-bg); } }
.nrd-hours { font-variant-numeric: tabular-nums;
  &.is-over { color: var(--color-danger); font-weight: 700; } }

.nrd-detail { min-height: 0; height: 100%; border: 1px solid var(--color-border-light); border-radius: 10px;
  background: var(--color-bg-soft); overflow: hidden; display: flex; flex-direction: column; }
.nrd-detail-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px;
  border-bottom: 1px solid var(--color-border-light); flex-wrap: wrap; flex: 0 0 auto;
  background: linear-gradient(90deg, color-mix(in srgb, var(--color-primary) 7%, var(--color-bg-soft)), var(--color-bg-soft)); }
.nrd-detail-title { display: flex; align-items: center; gap: 10px; min-width: 0; }
.nrd-detail-no { flex: 0 0 auto; min-width: 34px; height: 26px; padding: 0 9px; display: inline-flex; align-items: center; justify-content: center;
  border-radius: 13px; background: linear-gradient(135deg, var(--color-primary), var(--color-accent));
  color: var(--color-on-primary); font-size: 11px; font-weight: 700; box-shadow: 0 2px 8px color-mix(in srgb, var(--color-primary) 24%, transparent); }
.nrd-detail-title-main { min-width: 0;
  h3 { margin: 0; font-size: 13.5px; font-weight: 700; color: var(--color-text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  p { margin: 2px 0 0; font-size: 10.5px; color: var(--color-text-muted); } }
.nrd-merge-tip { margin-left: 6px; padding: 1px 6px; border-radius: 8px; color: var(--color-warning);
  background: color-mix(in srgb, var(--color-warning) 14%, transparent); }
.nrd-detail-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.nrd-chip { padding: 3px 9px; border: 1px solid var(--color-border-light); border-radius: 12px;
  background: var(--color-bg-card); color: var(--color-text-secondary); font-size: 10.5px;
  &.is-critical { color: var(--color-danger); background: var(--color-danger-bg); border-color: transparent; font-weight: 700; }
  &.is-normal { color: var(--color-warning); background: var(--color-warning-bg); border-color: transparent; font-weight: 700; }
  &.is-minor { color: var(--color-info); background: var(--color-info-bg); border-color: transparent; font-weight: 700; }
  &.is-scrap { color: var(--color-danger); border-color: color-mix(in srgb, var(--color-danger) 30%, transparent);
    b { font-size: 12px; } }
  &.is-over { color: var(--color-danger); font-weight: 700; } }

.nrd-detail-body { flex: 1; min-height: 0; display: grid;
  grid-template-columns: minmax(0, 0.92fr) minmax(0, 1fr) minmax(0, 1.45fr);
  gap: 10px; padding: 10px 12px; overflow: hidden; }
.nrd-col { min-width: 0; min-height: 0; overflow-y: auto; padding-right: 4px;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 6px; }
  &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; } }
.nrd-block-head { display: flex; align-items: center; gap: 6px; margin-bottom: 7px; font-size: 12px; font-weight: 700; color: var(--color-text-primary); }
.nrd-bar { width: 3px; height: 13px; border-radius: 2px; background: var(--color-primary); }
.nrd-count { margin-left: auto; padding: 0 6px; border-radius: 8px; font-size: 9.5px; font-weight: 600;
  color: var(--color-text-muted); background: var(--color-bg-soft); }
.nrd-info-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.nrd-info-cell { padding: 5px 8px; border: 1px solid var(--color-border-light); border-radius: 7px; background: var(--color-bg-card);
  display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.nrd-info-label { font-size: 9.5px; color: var(--color-text-muted); white-space: nowrap; }
.nrd-info-value { font-size: 11px; font-weight: 600; color: var(--color-text-primary); word-break: break-all;
  &.is-warn { color: var(--color-danger); } }
.nrd-remark { margin-top: 7px; padding: 6px 9px; border: 1px solid var(--color-border-light); border-left: 3px solid var(--color-primary);
  border-radius: 8px; background: var(--color-bg-card); font-size: 11px; line-height: 1.5; color: var(--color-text-secondary); }
.nrd-remark-label { display: block; margin-bottom: 3px; font-weight: 700; color: var(--color-primary); }

/* 文本卡片：问题描述 / 原因分析 / 评审意见 / 处理措施，统一白底 + 语义色左边条 + 编号徽标 */
.nrd-text-card { margin-bottom: 8px; padding: 7px 9px; border: 1px solid var(--color-border-light);
  border-left: 3px solid var(--color-primary); border-radius: 8px; background: var(--color-bg-card); }
.nrd-text-card-head { display: flex; align-items: center; gap: 6px; margin-bottom: 5px;
  font-size: 11px; font-weight: 700; color: var(--color-text-primary); }
.nrd-text-card-body { min-width: 0; }
.nrd-merge-line { display: flex; align-items: flex-start; gap: 6px; font-size: 10.5px; line-height: 1.5;
  color: var(--color-text-secondary); word-break: break-all;
  & + & { margin-top: 4px; } }
.nrd-merge-no { flex: 0 0 auto; min-width: 16px; height: 16px; display: inline-flex; align-items: center; justify-content: center;
  border-radius: 5px; font-size: 9.5px; font-weight: 700; color: var(--color-on-primary); background: var(--color-primary); }
.nrd-merge-text { flex: 1; min-width: 0; }
.nrd-none { font-size: 10.5px; color: var(--color-text-muted); padding: 4px; }

.nrd-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex: 0 0 auto;
  font-size: 10px; color: var(--color-text-muted); }
.nrd-tips { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.nrd-tip-sep { width: 1px; height: 10px; background: var(--color-border); margin: 0 2px; }
.nrd-key { padding: 1px 5px; border: 1px solid var(--color-border); border-radius: 4px; background: var(--color-bg-soft);
  font-family: inherit; font-size: 9px; }
</style>

<!-- Dialog 经 Teleport 渲染到 body，scoped 样式无法穿透；用 :has(.nrd) 精准命中本弹窗，与其他弹窗规格一致 -->
<style lang="scss">
.ui-dialog-mask:has(.nrd) { overflow: hidden; }
.ui-dialog-mask:has(.nrd) .ui-dialog { height: 94vh; max-height: 94vh; }
.ui-dialog-mask:has(.nrd) .ui-dialog__body {
  flex: 1; min-height: 0; display: flex; flex-direction: column;
  overflow: hidden; padding: 12px 16px;
}
</style>

<template>
  <Dialog v-model="visible" width="96%" top="2vh" title="一次交检问题明细" :show-close="true" :show-fullscreen="false">
    <template #header-extra>
      <div class="fid-bar">
        <div class="fid-nav">
          <button :disabled="activeIndex <= 0" @click="selectRow(activeIndex - 1)" title="上一条">‹</button>
          <span class="fid-page">{{ tableRows.length ? activeIndex + 1 : 0 }} / {{ tableRows.length }}</span>
          <button :disabled="activeIndex >= tableRows.length - 1" @click="selectRow(activeIndex + 1)" title="下一条">›</button>
        </div>
        <div class="fid-filters">
          <label class="fid-filter">
            <span>{{ dimension === 'week' ? '周次' : '月份' }}</span>
            <PeriodSelect v-model="selectedPeriod" :options="periodSelectOptions" :all-label="allLabel"
                          :title="`选择${dimension === 'week' ? '周次' : '月份'}`" />
          </label>
          <label class="fid-filter">
            <span>车间</span>
            <select v-model="activeWorkshop">
              <option value="all">全部</option>
              <option v-for="w in workshopList" :key="w" :value="w">{{ w }}</option>
            </select>
          </label>
          <label class="fid-filter fid-filter--search">
            <span>搜索</span>
            <input v-model="keyword" type="text" placeholder="问题描述 / 责任人 / 措施" />
          </label>
        </div>
      </div>
    </template>

    <div class="fid">
      <!-- 主体：上部表格 + 下部详情 -->
      <div class="fid-main">
      <!-- 上部：问题列表 -->
      <div class="fid-table-wrap">
        <table class="fid-table">
          <thead>
            <tr>
              <th style="width:5%">#</th>
              <th style="width:7%">周期</th>
              <th style="width:6%">车间</th>
              <th style="width:6%">线体</th>
              <th style="width:8%">责任人</th>
              <th style="width:8%">节点</th>
              <th style="width:38%">问题描述</th>
              <th style="width:8%">措施数</th>
              <th style="width:14%">主标签</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, i) in tableRows" :key="r.id" :class="{ 'is-active': i === activeIndex }" @click="selectRow(i)">
              <td class="is-idx">{{ i + 1 }}</td>
              <td>{{ r.weekLabel || r.monthLabel || '—' }}</td>
              <td><RichText :row="r" field="workshop" /></td>
              <td><RichText :row="r" field="line" fallback="—" /></td>
              <td><RichText :row="r" field="owner" fallback="—" /></td>
              <td>{{ r.dueDate || '—' }}</td>
              <td class="is-left" :title="r.description"><RichText :row="r" field="description" /></td>
              <td class="is-count">{{ r.measureCount }}</td>
              <td><span v-if="r.tags[0]" class="fid-tag">{{ r.tags[0] }}</span><span v-else>—</span></td>
            </tr>
            <tr v-if="!tableRows.length"><td class="fid-empty" colspan="9">暂无匹配记录</td></tr>
          </tbody>
        </table>
      </div>

      <!-- 下部：选中问题详情 -->
      <div v-if="current" class="fid-detail">
        <div class="fid-detail-head">
          <div class="fid-detail-title">
            <span class="fid-detail-no">#{{ current.seq }}</span>
            <div class="fid-detail-title-main">
              <h3 :title="current.description"><RichText :row="current" field="description" /></h3>
              <p>{{ current.workshop }} · {{ current.line || '—' }} · {{ current.owner || '—' }} · {{ current.weekLabel }} · 节点 {{ current.dueDate || '—' }}</p>
            </div>
          </div>
          <div class="fid-detail-meta">
            <span class="fid-chip fid-chip--danger">{{ current.measureCount }} 条措施</span>
            <span v-for="t in current.tags" :key="t" class="fid-chip">{{ t }}</span>
          </div>
        </div>

        <div class="fid-detail-body">
          <!-- 问题基础信息 -->
          <section class="fid-col fid-info">
            <div class="fid-block-head"><span class="fid-block-bar"></span>问题信息</div>
            <div class="fid-info-grid">
              <div class="fid-info-cell"><span class="fid-info-label">统计周次</span><span class="fid-info-value">{{ current.weekLabel }}</span></div>
              <div class="fid-info-cell"><span class="fid-info-label">所属月份</span><span class="fid-info-value">{{ current.monthLabel || '—' }}</span></div>
              <div class="fid-info-cell"><span class="fid-info-label">车间</span><span class="fid-info-value"><RichText :row="current" field="workshop" /></span></div>
              <div class="fid-info-cell"><span class="fid-info-label">线体</span><span class="fid-info-value"><RichText :row="current" field="line" fallback="—" /></span></div>
              <div class="fid-info-cell"><span class="fid-info-label">责任人</span><span class="fid-info-value"><RichText :row="current" field="owner" fallback="—" /></span></div>
              <div class="fid-info-cell"><span class="fid-info-label">整改节点</span><span class="fid-info-value">{{ current.dueDate || '—' }}</span></div>
            </div>
            <div v-if="remarkValues.length" class="fid-info-remark">
              <div class="fid-info-remark-label">备注<span class="fid-merge-count">{{ remarkValues.length }}</span></div>
              <div v-for="v in remarkValues" :key="v.idx" class="fid-merge-line">
                <span v-if="remarkValues.length > 1" class="fid-merge-no">{{ v.idx }}</span>
                <span class="fid-merge-text"><RichText :runs="v.runs" :text="v.text" /></span>
              </div>
            </div>
          </section>

          <!-- 措施明细：原因类按字段合并；临时/长期措施按序号左右逐项对比 -->
          <section class="fid-col fid-measures">
            <div class="fid-block-head"><span class="fid-block-bar"></span>措施明细（{{ current.measureCount }} 条）</div>
            <div class="fid-merge-list">
              <div v-for="f in mergedMeasureFields" :key="f.key" class="fid-merge-item">
                <div class="fid-merge-label">{{ f.label }}<span class="fid-merge-count">{{ f.values.length }}</span></div>
                <div v-for="v in f.values" :key="f.key + '-' + v.idx" class="fid-merge-line">
                  <span v-if="f.values.length > 1" class="fid-merge-no">{{ v.idx }}</span>
                  <span class="fid-merge-text"><RichText :runs="v.runs" :text="v.text" /></span>
                </div>
              </div>
              <div class="fid-merge-item fid-compare">
                <div class="fid-merge-label">临时 / 长期措施对比<span class="fid-merge-count">{{ compareRows.length }}</span></div>
                <div class="fid-compare-head"><span class="is-temp">临时措施</span><span></span><span class="is-long">长期措施</span></div>
                <div v-for="r in compareRows" :key="r.idx" class="fid-compare-row">
                  <div class="fid-compare-cell is-temp" :class="{ 'is-empty': !r.temp }"><RichText :runs="r.tempRuns" :text="r.temp || '—'" /></div>
                  <span class="fid-compare-no">{{ r.idx }}</span>
                  <div class="fid-compare-cell is-long" :class="{ 'is-empty': !r.long }"><RichText :runs="r.longRuns" :text="r.long || '—'" /></div>
                </div>
              </div>
            </div>
          </section>

          <!-- 图片区（问题图片 + 整改凭证，统一组件） -->
          <section class="fid-col fid-gallery">
            <div class="fid-block-head">
              <span class="fid-block-bar"></span>问题与整改图片
              <span class="fid-gallery-count">{{ galleryImages.length }} 张</span>
            </div>
            <div v-if="galleryImages.length" class="fid-gallery-groups">
              <div v-for="grp in galleryGroups" :key="grp.kind" class="fid-gallery-group">
                <div class="fid-gallery-group-title">
                  <span class="fid-gallery-kind" :class="/整改|改善|凭证/.test(grp.kind) ? 'is-fix' : 'is-scene'">{{ grp.kind }}</span>
                  <span>图片 {{ grp.items.length }} 张</span>
                </div>
                <ImagePreviewGroup>
                  <Image v-for="(img, i) in grp.items" :key="img.src + i" :src="img.src"
                         :alt="grp.kind" :preview="galleryUrls"
                         :lazy="false" width="100%" height="96px" fit="cover" shape="rounded">
                    <template #error><span class="fid-gallery-err">图片加载失败</span></template>
                  </Image>
                </ImagePreviewGroup>
              </div>
            </div>
            <div v-else class="fid-gallery-empty">该记录暂无现场或整改图片</div>
          </section>
        </div>
      </div>
      </div>
    </div>
  </Dialog>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import Dialog from '@/components/common/Dialog.vue'
import PeriodSelect from '@/components/common/PeriodSelect.vue'
import Image from '@/components/common/Image.vue'
import ImagePreviewGroup from '@/components/common/ImagePreviewGroup.vue'
import RichText from '@/components/common/RichText.vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  model: { type: Object, default: null },
  dimension: { type: String, default: 'week' },
  periods: { type: Array, default: () => [] },
  initialPeriod: { type: String, default: 'all' },
  focusId: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue'])

const periodSelectOptions = computed(() => props.periods.map(p => ({ value: p.key, label: p.label })))
const allLabel = computed(() => props.dimension === 'week' ? '全部周次' : '全部月份')

const visible = computed({
  get: () => props.modelValue,
  set: v => emit('update:modelValue', v),
})

const activeIndex = ref(0)
const selectedPeriod = ref('all')
const activeWorkshop = ref('all')
const keyword = ref('')

function defaultPeriodKey() {
  const keys = props.periods.map(p => p.key)
  if (props.initialPeriod && props.initialPeriod !== 'all' && keys.includes(props.initialPeriod)) return props.initialPeriod
  return keys[0] || 'all'
}

watch(() => props.modelValue, open => {
  if (!open) return
  selectedPeriod.value = defaultPeriodKey()
  activeWorkshop.value = 'all'
  keyword.value = ''
  if (props.focusId) {
    nextTick(() => {
      const idx = tableRows.value.findIndex(r => r.id === props.focusId)
      if (idx >= 0) activeIndex.value = idx
    })
  } else {
    activeIndex.value = 0
  }
})

const workshopList = computed(() => [...new Set((props.model?.problems || []).map(r => r.workshop).filter(Boolean))]
  .sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true })))

const tableRows = computed(() => {
  const key = selectedPeriod.value
  const field = props.dimension === 'week' ? 'weekKey' : 'monthKey'
  const kw = keyword.value.trim().toLowerCase()
  return (props.model?.problems || []).filter(r => {
    if (key !== 'all' && r[field] !== key) return false
    if (activeWorkshop.value !== 'all' && r.workshop !== activeWorkshop.value) return false
    if (kw) {
      const hay = [r.description, r.workshop, r.line, r.owner, ...r.tags, ...r.measures.flatMap(m => [m.cause, m.tempAction, m.longAction])]
        .filter(Boolean).join(' ').toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
  })
})

const current = computed(() => tableRows.value[activeIndex.value] || null)

/* 原因类字段按字段合并；临时/长期措施另行按序号左右逐项对比 */
const MEASURE_FIELDS = [
  { key: 'cause', label: '原因分析' },
  { key: 'outflow', label: '流出原因' },
]
const remarkValues = computed(() => ((current.value?.measures || [])
  .map(m => ({ idx: m.idx, text: String(m.remark || '').trim(), runs: m.remarkRich || null }))
  .filter(v => v.text)))
const mergedMeasureFields = computed(() => {
  if (!current.value) return []
  return MEASURE_FIELDS.map(f => {
    const values = (current.value.measures || [])
      .map(m => ({ idx: m.idx, text: String(m[f.key] || '').trim(), runs: m[f.key + 'Rich'] || null }))
      .filter(v => v.text)
    return { ...f, values }
  }).filter(f => f.values.length)
})
const compareRows = computed(() => (current.value?.measures || []).map(m => ({
  idx: m.idx,
  temp: String(m.tempAction || '').trim(),
  tempRuns: m.tempActionRich || null,
  long: String(m.longAction || '').trim(),
  longRuns: m.longActionRich || null,
})))

watch(tableRows, () => { if (activeIndex.value >= tableRows.value.length) activeIndex.value = 0 })

const galleryImages = computed(() => {
  if (!current.value) return []
  return [...(current.value.images || []).map(i => ({ ...i, kind: i.kind || '问题图片' })),
          ...(current.value.proofs || []).map(i => ({ ...i, kind: i.kind || '整改凭证' }))]
})
/* 图片分组由数据驱动：新增图片类别时自动增加分组，不写死分组名 */
const galleryGroups = computed(() => {
  const map = new Map()
  for (const img of galleryImages.value) {
    if (!map.has(img.kind)) map.set(img.kind, [])
    map.get(img.kind).push(img)
  }
  return [...map.entries()].map(([kind, items]) => ({ kind, items }))
})
const galleryUrls = computed(() => galleryImages.value.map(i => i.src))

function selectRow(i) { activeIndex.value = i }
function close() { visible.value = false }

function onKeydown(e) {
  if (!props.modelValue) return
  if (e.key === 'Escape') { close(); return }
  if (e.key === 'ArrowDown') { e.preventDefault(); if (activeIndex.value < tableRows.value.length - 1) activeIndex.value++ }
  if (e.key === 'ArrowUp') { e.preventDefault(); if (activeIndex.value > 0) activeIndex.value-- }
}
onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
</script>

<style lang="scss" scoped>
.fid-bar { display: flex; align-items: center; gap: 16px; }
.fid-nav { display: inline-flex; align-items: center; gap: 6px;
  button { width: 26px; height: 26px; display: inline-flex; align-items: center; justify-content: center;
    font-size: 16px; cursor: pointer; color: var(--color-text-primary); background: var(--color-bg-soft);
    border: 1px solid var(--color-border-light); border-radius: 6px;
    &:disabled { opacity: .4; cursor: not-allowed; }
    &:hover:not(:disabled) { border-color: var(--color-primary); } }
}
.fid-page { font-size: 11px; font-variant-numeric: tabular-nums; font-weight: 600; color: var(--color-text-secondary); }
.fid-filters { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.fid-filter { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; color: var(--color-text-muted);
  span { white-space: nowrap; }
  select, input { padding: 5px 10px; font-size: 11px; font-family: inherit; color: var(--color-text-primary);
    background: var(--color-bg-soft); border: 1px solid var(--color-border-light); border-radius: 6px; outline: none;
    &:focus { border-color: var(--color-primary); } }
  &--search input { width: 180px; }
}

/* 整体：工具栏固定，主体上下分栏铺满剩余高度，杜绝页面级滚动 */
.fid { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; overflow: hidden; }
/* 上下布局：上部表格内部滚动，下部详情占满剩余高度（大屏下表格略增以显示更多行） */
.fid-main { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 47fr) minmax(0, 53fr); gap: 10px; }
.fid-table-wrap { min-height: 0; overflow: auto; border: 1px solid var(--color-border-light); border-radius: 10px;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 6px; height: 6px; } &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; } }
.fid-table { width: 100%; border-collapse: collapse; font-size: 11px; white-space: nowrap;
  th { position: sticky; top: 0; z-index: 2; padding: 9px 8px; text-align: center; font-weight: 600;
    color: var(--color-primary); background: var(--color-bg-elevated); border-bottom: 1px solid var(--color-border); }
  td { padding: 8px; text-align: center; color: var(--color-text-secondary); border-bottom: 1px solid var(--color-border-light); }
  tbody tr { cursor: pointer; transition: background .15s;
    &:hover { background: var(--color-bg-hover); }
    &.is-active { background: color-mix(in srgb, var(--color-primary) 12%, transparent);
      td { color: var(--color-text-primary); } } }
  .is-left { text-align: left; max-width: 260px; overflow: hidden; text-overflow: ellipsis; }
  .is-idx { color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
  .is-count { font-weight: 700; color: var(--color-primary); font-variant-numeric: tabular-nums; }
  .fid-empty { padding: 24px; color: var(--color-text-muted); }
}
.fid-tag { display: inline-block; padding: 2px 7px; border-radius: 9px; font-size: 10px;
  color: var(--color-info); background: color-mix(in srgb, var(--color-info) 12%, transparent); }

.fid-detail { min-height: 0; height: 100%; border: 1px solid var(--color-border-light); border-radius: 10px;
  background: var(--color-bg-soft); overflow: hidden; display: flex; flex-direction: column; }
.fid-detail-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px;
  border-bottom: 1px solid var(--color-border-light); flex-wrap: wrap; flex: 0 0 auto; }
.fid-detail-title { display: flex; align-items: center; gap: 10px; min-width: 0; }
.fid-detail-no { flex: 0 0 auto; min-width: 30px; height: 24px; padding: 0 8px; display: inline-flex; align-items: center; justify-content: center;
  border-radius: 12px; background: linear-gradient(90deg, var(--color-primary), var(--color-accent));
  color: var(--color-on-primary); font-size: 11px; font-weight: 700; }
.fid-detail-title-main { min-width: 0;
  h3 { margin: 0; font-size: 13.5px; font-weight: 700; color: var(--color-text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  p { margin: 2px 0 0; font-size: 10.5px; color: var(--color-text-muted); } }
.fid-detail-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.fid-chip { padding: 3px 10px; border: 1px solid var(--color-border-light); border-radius: 12px; background: var(--color-bg-card);
  color: var(--color-text-secondary); font-size: 10.5px;
  &--danger { color: var(--color-danger); background: var(--color-danger-bg); border-color: transparent; font-weight: 700; } }

/* 下部详情：问题信息 / 措施明细 / 图片三列并排，各区内部滚动
   大屏重新分配列宽：信息收窄、措施加宽以容纳左右对比、图片居中 */
.fid-detail-body { flex: 1; min-height: 0; display: grid;
  grid-template-columns: minmax(0, 0.78fr) minmax(0, 1.5fr) minmax(0, 1.02fr);
  gap: 10px; padding: 10px 12px; overflow: hidden; }
.fid-col { min-width: 0; min-height: 0; overflow-y: auto; padding-right: 4px; }
.fid-info { grid-column: 1; }
.fid-measures { grid-column: 2; }
.fid-block-head { display: flex; align-items: center; gap: 6px; margin-bottom: 7px; font-size: 12px; font-weight: 700; color: var(--color-text-primary); }
.fid-block-bar { width: 3px; height: 13px; border-radius: 2px; background: var(--color-primary); }
.fid-info-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.fid-info-cell { padding: 5px 8px; border: 1px solid var(--color-border-light); border-radius: 7px; background: var(--color-bg-card);
  display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.fid-info-label { font-size: 9.5px; color: var(--color-text-muted); white-space: nowrap; }
.fid-info-value { font-size: 11px; font-weight: 600; color: var(--color-text-primary); word-break: break-all; }
.fid-info-remark { margin-top: 6px; padding: 6px 9px; border: 1px solid var(--color-border-light); border-left: 3px solid var(--color-primary);
  border-radius: 8px; background: var(--color-bg-card); }
.fid-info-remark-label { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; font-size: 11px; font-weight: 700; color: var(--color-primary); }

.fid-col {
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 6px; } &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; }
}
.fid-merge-list { display: flex; flex-direction: column; gap: 8px; }
.fid-merge-item { padding: 6px 9px; border: 1px solid var(--color-border-light); border-left: 3px solid var(--color-primary);
  border-radius: 8px; background: var(--color-bg-card); }
.fid-merge-label { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; font-size: 11px; font-weight: 700; color: var(--color-primary); }
.fid-merge-count { padding: 0 6px; border-radius: 8px; font-size: 9.5px; font-weight: 600;
  background: color-mix(in srgb, var(--color-primary) 14%, transparent); }
.fid-merge-line { display: flex; align-items: flex-start; gap: 6px; font-size: 10.5px; line-height: 1.5;
  color: var(--color-text-secondary); word-break: break-all;
  & + & { margin-top: 3px; } }
.fid-merge-no { flex: 0 0 auto; min-width: 16px; height: 16px; display: inline-flex; align-items: center; justify-content: center;
  border-radius: 5px; font-size: 9.5px; font-weight: 700; color: var(--color-on-primary); background: var(--color-primary); }
.fid-merge-text { flex: 1; min-width: 0; }

/* 临时/长期措施：序号居中，左右逐项对比；两侧用语义色条区分，便于快速扫读 */
.fid-compare-head { display: grid; grid-template-columns: minmax(0, 1fr) 22px minmax(0, 1fr); align-items: center;
  gap: 6px; margin-bottom: 4px; font-size: 9.5px;
  span:first-child { text-align: right; padding-right: 4px; color: var(--color-warning); font-weight: 700; }
  span:last-child { text-align: left; padding-left: 4px; color: var(--color-success); font-weight: 700; } }
.fid-compare-row { display: grid; grid-template-columns: minmax(0, 1fr) 22px minmax(0, 1fr); align-items: stretch; gap: 6px;
  & + & { margin-top: 5px; } }
.fid-compare-cell { min-width: 0; padding: 5px 8px; border: 1px solid var(--color-border-light); border-radius: 6px;
  background: var(--color-bg-elevated); font-size: 10.5px; line-height: 1.45; color: var(--color-text-secondary); word-break: break-all;
  &.is-temp { border-left: 2px solid var(--color-warning); }
  &.is-long { border-left: 2px solid var(--color-success); }
  &.is-empty { color: var(--color-text-muted); text-align: center; } }
.fid-compare-no { align-self: center; justify-self: center; min-width: 18px; height: 18px; display: inline-flex; align-items: center; justify-content: center;
  border-radius: 5px; font-size: 9.5px; font-weight: 700; color: var(--color-on-primary); background: var(--color-primary); }

.fid-gallery { grid-column: 3; }
.fid-gallery-count { margin-left: auto; font-size: 10px; color: var(--color-text-muted); }
.fid-gallery-groups { display: flex; gap: 12px; flex-wrap: wrap; }
.fid-gallery-group { flex: 1 1 200px; min-width: 0; }
.fid-gallery-group-title { display: flex; align-items: center; gap: 6px; margin-bottom: 5px; font-size: 10.5px; color: var(--color-text-secondary); }
.fid-gallery-kind { padding: 1px 7px; border-radius: 8px; font-size: 10px; font-weight: 600;
  &.is-scene { background: color-mix(in srgb, var(--color-primary) 16%, transparent); color: var(--color-primary); }
  &.is-fix { background: color-mix(in srgb, #2fbf71 18%, transparent); color: #2fbf71; } }
.fid-gallery-group :deep(.sc-image-preview-group) { display: flex; flex-wrap: wrap; gap: 6px; }
.fid-gallery-group :deep(.sc-image) { width: 118px !important; height: 88px !important; border: 1px solid var(--color-border-light); }
.fid-gallery-err { font-size: 10px; color: var(--color-text-muted); }
.fid-gallery-empty { padding: 10px; border: 1px dashed var(--color-border-light); border-radius: 8px;
  color: var(--color-text-muted); font-size: 11px; text-align: center; }
</style>

<!-- Dialog 经 Teleport 渲染到 body，scoped :deep() 无法穿透；用 :has(.fid) 精准命中本弹窗 -->
<style lang="scss">
.ui-dialog-mask:has(.fid) { overflow: hidden; }
.ui-dialog-mask:has(.fid) .ui-dialog { height: 94vh; max-height: 94vh; }
.ui-dialog-mask:has(.fid) .ui-dialog__body {
  flex: 1; min-height: 0; display: flex; flex-direction: column;
  overflow: hidden; padding: 12px 16px;
}
</style>

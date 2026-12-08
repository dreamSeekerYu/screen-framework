<template>
  <Dialog v-model="visible" width="96%" top="2vh" title="盲检执行明细台账"
          :show-close="true" :show-fullscreen="false">
    <template #header-extra>
      <div class="bld-toolbar">
        <div class="bld-nav">
          <button :disabled="activeIndex <= 0" title="上一条" @click="selectRow(activeIndex - 1, 1)">‹</button>
          <span class="bld-page">{{ list.length ? activeIndex + 1 : 0 }} / {{ list.length }}</span>
          <button :disabled="activeIndex >= list.length - 1" title="下一条" @click="selectRow(activeIndex + 1, 1)">›</button>
        </div>
        <div class="bld-filters">
          <label class="bld-filter">
            <span>{{ dimension === 'week' ? '周次' : '月份' }}</span>
            <PeriodSelect v-model="selectedPeriod" :options="periodSelectOptions" :all-label="allLabel"
                          :title="`选择${dimension === 'week' ? '周次' : '月份'}`" />
          </label>
          <label class="bld-filter">
            <span>车间</span>
            <select v-model="activeWorkshop">
              <option value="all">全部</option>
              <option v-for="w in workshopList" :key="w" :value="w">{{ w }}</option>
            </select>
          </label>
          <label class="bld-filter">
            <span>岗位</span>
            <select v-model="activePost">
              <option value="all">全部</option>
              <option v-for="p in postList" :key="p" :value="p">{{ p }}</option>
            </select>
          </label>
          <button class="bld-reset" @click="resetFilters">重置筛选</button>
        </div>
        <button class="bld-back" @click="close">返回大屏</button>
      </div>
    </template>

    <div class="bld">
      <div class="bld-main">
        <!-- 上部：主表（问题级字段用 rowspan 还原 Excel 合并单元格） -->
        <div ref="tableWrapRef" class="bld-table-wrap">
          <table class="bld-table">
            <colgroup>
              <col style="width:4%" /><col style="width:6%" /><col style="width:6%" /><col style="width:10%" />
              <col style="width:9%" /><col style="width:30%" /><col style="width:13%" /><col style="width:10%" />
              <col style="width:12%" />
            </colgroup>
            <thead>
              <tr>
                <th>序号</th><th>周期</th><th>车间</th><th>人数(不合格)</th><th>岗位</th>
                <th class="is-left">未检出不良项清单</th><th>所在班组</th><th>责任班长</th><th>明细</th>
              </tr>
            </thead>
            <tbody>
              <!-- 表格按合并单元格归并后每条记录一行；原因/措施在下部详情区逐条编号展示 -->
              <tr v-for="(r, ri) in list" :key="r.id"
                  :class="{ 'is-active': ri === activeIndex }"
                  @click="selectRow(ri, 1)">
                <td class="is-idx">
                  <span class="bld-row-no" :class="{ 'is-current': ri === activeIndex }">{{ r.seq }}</span>
                </td>
                <td>{{ r.weekLabel || r.monthLabel || '—' }}</td>
                <td><span class="bld-ws"><RichText :row="r" field="workshop" /></span></td>
                <td class="is-count">
                  <span :class="r.missed > 0 ? 'is-missed' : 'is-ok'">{{ r.total }} ({{ r.missed }})</span>
                </td>
                <td><RichText :row="r" field="post" fallback="—" /></td>
                <td class="is-left" :title="r.defect"><RichText :row="r" field="defect" /></td>
                <td><RichText :row="r" field="team" fallback="—" /></td>
                <td><RichText :row="r" field="owner" fallback="—" /></td>
                <td><span class="bld-count" :title="`合并 ${r.rowSpan} 行明细`">{{ r.rowSpan }} 条</span></td>
              </tr>
              <tr v-if="!list.length"><td class="bld-empty" colspan="9">暂无匹配记录</td></tr>
            </tbody>
          </table>
        </div>

        <!-- 下部：四列详情（问题现场 / 问题详情 / 原因与整改措施 / 培训考核凭证） -->
        <div v-if="current" class="bld-detail">
          <div class="bld-detail-head">
            <div class="bld-detail-title">
              <span class="bld-detail-no">#{{ current.seq }}</span>
              <div class="bld-detail-title-main">
                <h3 :title="current.defect"><RichText :row="current" field="defect" /></h3>
                <p>{{ current.weekLabel || current.monthLabel }} · {{ current.workshop }} · {{ current.post }} · {{ current.dateLabel || '—' }}
                  <span v-if="current.rowSpan > 1" class="bld-merge-tip">合并 {{ current.rowSpan }} 行明细</span>
                </p>
              </div>
            </div>
            <div class="bld-detail-meta">
              <span class="bld-chip">{{ current.workshop }}</span>
              <span class="bld-chip">{{ current.post }}</span>
              <span class="bld-chip">{{ current.owner }}</span>
              <span class="bld-chip is-missed">不合格 {{ current.missed }} / {{ current.total }} 人</span>
              <span class="bld-status" :class="statusClass(activeDetailRow?.status)">{{ activeDetailRow?.status || '—' }}</span>
            </div>
          </div>

          <div class="bld-detail-body">
            <!-- 一、问题现场图片 -->
            <section class="bld-col bld-scene">
              <div class="bld-block-head"><span class="bld-bar"></span>问题现场
                <span class="bld-count">{{ sceneImages.length }} 张</span>
              </div>
              <div v-if="sceneImages.some(x => x.demo)" class="bld-demo-tip">台账图片列为占位符 · 以下为示意图片</div>
              <div class="bld-photo-scroll">
                <div v-if="sceneImages.length" class="bld-photo-grid"
                     :class="{ 'has-thumbs': sceneImages.length > 1 }"
                     :style="sceneImages.length > 1
                       ? { gridTemplateColumns: `repeat(${Math.min(4, sceneImages.length - 1)}, minmax(0, 1fr))` }
                       : null">
                  <div v-for="(img, i) in sceneImages" :key="img.src + i"
                       class="bld-photo-card"
                       :class="[i === 0 ? 'is-hero' : 'is-thumb', { 'is-active': activeImg === `s${i}` }]"
                       :title="i === 0 ? '主图 · 点击放大查看' : `缩略图 ${i} · 点击放大查看`"
                       @click="openImg('s', i)">
                    <Image :src="img.src" alt="问题现场" fit="contain" width="100%" height="100%" radius="0" :lazy="false">
                      <template #error><span class="bld-img-err">图片加载失败</span></template>
                    </Image>
                  </div>
                </div>
                <div v-else class="bld-gallery-empty">该记录暂无现场图片</div>
              </div>
              <div class="bld-photo-hint">点击图片可放大查看</div>
            </section>

            <!-- 二、问题详情 -->
            <section class="bld-col bld-info">
              <div class="bld-block-head"><span class="bld-bar"></span>问题详情</div>
              <div class="bld-info-grid">
                <div v-for="c in infoCells" :key="c.label" class="bld-info-cell">
                  <span class="bld-info-label">{{ c.label }}</span>
                  <span class="bld-info-value" :class="{ 'is-warn': c.warn }">
                    <RichText v-if="c.field" :row="current" :field="c.field" />
                    <template v-else>{{ c.value }}</template>
                  </span>
                </div>
              </div>
              <div v-if="current.remark" class="bld-remark">
                <span class="bld-remark-label">备注</span><RichText :row="current" field="remark" />
              </div>
            </section>

            <!-- 三、原因与整改措施（逐条编号徽标） -->
            <section class="bld-col bld-review">
              <div class="bld-text-card" style="border-left-color: var(--color-warning)">
                <div class="bld-text-card-head">
                  <span class="bld-bar" style="background: var(--color-warning)"></span>原因分析
                  <span class="bld-count">{{ detailItems('cause').length }} 条</span>
                </div>
                <div class="bld-text-card-body">
                  <div v-for="(item, i) in detailItems('cause')" :key="i" class="bld-merge-line is-clickable"
                       :class="{ 'is-active': item.active }" @click="activeDetail = item.detailIdx">
                    <span v-if="item.no" class="bld-merge-no" style="background: var(--color-warning)">{{ item.no }}</span>
                    <span class="bld-merge-text"><RichText :runs="item.runs" :text="item.text" /></span>
                  </div>
                  <div v-if="!detailItems('cause').length" class="bld-none">暂无原因分析</div>
                </div>
              </div>
              <div class="bld-text-card" style="border-left-color: var(--color-success)">
                <div class="bld-text-card-head">
                  <span class="bld-bar" style="background: var(--color-success)"></span>整改措施
                  <span class="bld-count">{{ detailItems('action').length }} 条</span>
                </div>
                <div class="bld-text-card-body">
                  <div v-for="(item, i) in detailItems('action')" :key="i" class="bld-merge-line is-clickable"
                       :class="{ 'is-active': item.active }" @click="activeDetail = item.detailIdx">
                    <span v-if="item.no" class="bld-merge-no" style="background: var(--color-success)">{{ item.no }}</span>
                    <span class="bld-merge-text"><RichText :runs="item.runs" :text="item.text" /></span>
                  </div>
                  <div v-if="!detailItems('action').length" class="bld-none">暂无整改措施</div>
                </div>
              </div>
            </section>

            <!-- 四、培训/考核凭证图片 -->
            <section class="bld-col bld-docs">
              <div class="bld-block-head"><span class="bld-bar"></span>培训 / 考核凭证
                <span class="bld-count">{{ docImages.length }} 张</span>
              </div>
              <div v-if="docImages.some(x => x.demo)" class="bld-demo-tip">台账凭证列为占位符 · 以下为示意图片</div>
              <div class="bld-photo-scroll">
                <div v-if="docImages.length" class="bld-photo-grid"
                     :class="{ 'has-thumbs': docImages.length > 1 }"
                     :style="docImages.length > 1
                       ? { gridTemplateColumns: `repeat(${Math.min(4, docImages.length - 1)}, minmax(0, 1fr))` }
                       : null">
                  <div v-for="(img, i) in docImages" :key="img.src + i"
                       class="bld-photo-card"
                       :class="[i === 0 ? 'is-hero' : 'is-thumb', { 'is-active': activeImg === `p${i}` }]"
                       :title="i === 0 ? '主图 · 点击放大查看' : `缩略图 ${i} · 点击放大查看`"
                       @click="openImg('p', i)">
                    <Image :src="img.src" alt="培训考核凭证" fit="contain" width="100%" height="100%" radius="0" :lazy="false">
                      <template #error><span class="bld-img-err">图片加载失败</span></template>
                    </Image>
                  </div>
                </div>
                <div v-else class="bld-gallery-empty">该记录暂无培训凭证</div>
              </div>
              <div class="bld-photo-hint">点击图片可放大查看</div>
            </section>
          </div>
        </div>
      </div>

      <!-- 底部提示 -->
      <div class="bld-foot">
        <span class="bld-tips">
          点击表格行切换明细
          <i class="bld-tip-sep"></i>
          <kbd class="bld-key">↑</kbd><kbd class="bld-key">↓</kbd> 翻行
          <i class="bld-tip-sep"></i>
          <kbd class="bld-key">Esc</kbd> 返回大屏
          <i class="bld-tip-sep"></i>
          表格按合并单元格归并为每条记录一行，原因 / 措施在下方逐条编号，点击编号可切换明细
        </span>
        <span class="bld-page">{{ list.length ? activeIndex + 1 : 0 }} / {{ list.length }}</span>
      </div>
    </div>
  </Dialog>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import Dialog from '@/components/common/Dialog.vue'
import PeriodSelect from '@/components/common/PeriodSelect.vue'
import Image from '@/components/common/Image.vue'
import { previewImage } from '@/utils/imagePreview.js'
import RichText from '@/components/common/RichText.vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  blinds: { type: Array, default: () => [] },
  dimension: { type: String, default: 'week' },
  periods: { type: Array, default: () => [] },
  initialPeriod: { type: String, default: 'all' },
  workshops: { type: Array, default: () => [] },
  posts: { type: Array, default: () => [] },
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
const activePost = ref('all')
const activeDetail = ref(1)
const activeImg = ref('')
const tableWrapRef = ref(null)
const rootRef = ref(null)

function defaultPeriod() {
  const keys = props.periods.map(p => p.key)
  // 继承主页面周期（近期优先）；主周期为 all 或台账无此周期时，取台账最新周期
  if (props.initialPeriod && props.initialPeriod !== 'all' && keys.includes(props.initialPeriod)) {
    return props.initialPeriod
  }
  return keys.length ? keys[0] : 'all'
}

watch(() => props.modelValue, open => {
  if (!open) return
  selectedPeriod.value = defaultPeriod()
  activeWorkshop.value = 'all'
  activePost.value = 'all'
  activeIndex.value = 0
  activeDetail.value = 1
  nextTick(() => { if (tableWrapRef.value) tableWrapRef.value.scrollTop = 0 })
}, { immediate: true })

const workshopList = computed(() => props.workshops.length
  ? props.workshops
  : [...new Set(props.blinds.map(r => r.workshop).filter(Boolean))].sort())
const postList = computed(() => props.posts.length
  ? props.posts
  : [...new Set(props.blinds.map(r => r.post).filter(Boolean))].sort())

const list = computed(() => props.blinds.filter(r => {
  if (selectedPeriod.value !== 'all') {
    const key = props.dimension === 'month' ? r.monthKey : r.weekKey
    if (key !== selectedPeriod.value) return false
  }
  if (activeWorkshop.value !== 'all' && r.workshop !== activeWorkshop.value) return false
  if (activePost.value !== 'all' && r.post !== activePost.value) return false
  return true
}))

const current = computed(() => list.value[activeIndex.value] || null)
const activeDetailRow = computed(() => current.value?.details?.find(d => d.idx === activeDetail.value)
  || current.value?.details?.[0] || null)
const sceneImages = computed(() => activeDetailRow.value?.images?.filter(x => x.kind !== 'doc') || [])
const docImages = computed(() => activeDetailRow.value?.images?.filter(x => x.kind === 'doc') || [])

/** 与缺陷/培训弹窗一致：点击任意图片以整组图集放大预览，并高亮当前图 */
function openImg(type, i) {
  const key = `${type}${i}`
  activeImg.value = key
  const group = type === 's' ? sceneImages.value : docImages.value
  const urls = group.map(x => x.src).filter(Boolean)
  if (!urls.length) return
  previewImage({ urls, initialIndex: Math.max(0, i), onClose: () => { activeImg.value = '' } })
}
watch([sceneImages, docImages], () => { activeImg.value = '' })

const infoCells = computed(() => {
  const r = current.value
  if (!r) return []
  return [
    { label: '车间', value: r.workshop, field: 'workshop' },
    { label: '岗位', value: r.post, field: 'post' },
    { label: '班组', value: r.team, field: 'team' },
    { label: '责任班长', value: r.owner, field: 'owner' },
    { label: '盲检人数', value: `${r.total} 人` },
    { label: '不合格人数', value: `${r.missed} 人`, warn: r.missed > 0 },
    { label: '未检出不良项', value: r.defect, warn: r.defect !== '无异常', field: 'defect' },
    { label: '发现时间', value: r.dateLabel || '—' },
    { label: '明细条数', value: `${r.rowSpan} 条` },
  ]
})

/** 整条盲检记录的所有明细逐条编号展示，与一次交检/评审弹窗一致；当前选中行高亮 */
function detailItems(field) {
  const r = current.value
  if (!r) return []
  const multi = r.details.length > 1
  const out = []
  for (const d of r.details) {
    const texts = d[field] || []
    const richLines = d[field + 'RichLines'] || []
    texts.forEach((t, i) => out.push({
      no: multi ? d.idx : (texts.length > 1 ? i + 1 : 0),
      text: t,
      runs: richLines[i] || null,
      detailIdx: d.idx,
      active: d.idx === activeDetail.value,
    }))
  }
  return out
}

const statusClass = s => (/已完成|达标/.test(s || '') ? 'is-success' : (/进行中/.test(s || '') ? 'is-warning' : 'is-info'))

function selectRow(index, detail = 1) {
  if (index < 0 || index >= list.value.length) return
  activeIndex.value = index
  activeDetail.value = detail
  nextTick(() => {
    const tr = tableWrapRef.value?.querySelector('tbody tr.is-active')
    tr?.scrollIntoView({ block: 'nearest' })
  })
}

function resetFilters() {
  selectedPeriod.value = defaultPeriod()
  activeWorkshop.value = 'all'
  activePost.value = 'all'
  activeIndex.value = 0
  activeDetail.value = 1
}
function close() { visible.value = false }

function onKeydown(e) {
  if (!props.modelValue) return
  if (e.key === 'ArrowDown') { e.preventDefault(); selectRow(Math.min(activeIndex.value + 1, list.value.length - 1), 1) }
  else if (e.key === 'ArrowUp') { e.preventDefault(); selectRow(Math.max(activeIndex.value - 1, 0), 1) }
}
onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
</script>

<style lang="scss" scoped>
.bld-toolbar { display: flex; align-items: center; gap: 16px; }
.bld-nav { display: inline-flex; align-items: center; gap: 6px;
  button { width: 26px; height: 26px; display: inline-flex; align-items: center; justify-content: center;
    font-size: 16px; cursor: pointer; color: var(--color-text-primary); background: var(--color-bg-soft);
    border: 1px solid var(--color-border-light); border-radius: 6px;
    &:disabled { opacity: .4; cursor: not-allowed; }
    &:hover:not(:disabled) { border-color: var(--color-primary); } }
}
.bld-page { font-size: 11px; font-variant-numeric: tabular-nums; font-weight: 600; color: var(--color-text-secondary); }
.bld-filters { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.bld-filter { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; color: var(--color-text-muted);
  span { white-space: nowrap; }
  select { padding: 5px 9px; font-size: 11px; font-family: inherit; color: var(--color-text-primary);
    background: var(--color-bg-soft); border: 1px solid var(--color-border-light); border-radius: 6px; outline: none;
    &:focus { border-color: var(--color-primary); } }
}
.bld-reset, .bld-back { padding: 5px 12px; font-size: 11px; font-family: inherit; cursor: pointer; border-radius: 6px;
  color: var(--color-text-secondary); background: var(--color-bg-soft); border: 1px solid var(--color-border-light);
  &:hover { border-color: var(--color-primary); color: var(--color-primary); } }
.bld-back { color: var(--color-on-primary); background: var(--color-primary); border-color: transparent;
  &:hover { filter: brightness(1.08); color: var(--color-on-primary); } }

.bld { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; overflow: hidden; }
.bld-main { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 46fr) minmax(0, 54fr); gap: 10px; }
.bld-table-wrap { min-height: 0; overflow: auto; border: 1px solid var(--color-border-light); border-radius: 10px;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 6px; height: 6px; }
  &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; } }
.bld-table { width: 100%; border-collapse: collapse; font-size: 11px; white-space: nowrap;
  th { position: sticky; top: 0; z-index: 2; padding: 8px; text-align: center; font-weight: 600;
    color: var(--color-primary); background: var(--color-bg-elevated); border-bottom: 1px solid var(--color-border); }
  td { padding: 7px 8px; text-align: center; color: var(--color-text-secondary); border-bottom: 1px solid var(--color-border-light);
    vertical-align: middle; }
  tbody tr { cursor: pointer; transition: background .15s;
    &:hover { background: var(--color-bg-soft); }
    &.is-active { background: color-mix(in srgb, var(--color-primary) 9%, transparent); }
    &.is-active td:first-child { box-shadow: inset 3px 0 0 var(--color-primary); } }
  .is-left { text-align: left; } }
.is-idx { width: 4%; }
.bld-row-no { display: inline-flex; align-items: center; justify-content: center; min-width: 22px; height: 18px;
  padding: 0 5px; border-radius: 5px; font-size: 10px; font-weight: 700; color: var(--color-text-secondary);
  background: var(--color-bg-soft); border: 1px solid var(--color-border-light);
  &.is-current { color: var(--color-on-primary); background: var(--color-primary); border-color: transparent; } }
.bld-ws { display: inline-block; padding: 2px 7px; border-radius: 8px; font-size: 10px; font-weight: 600;
  color: var(--color-primary); background: color-mix(in srgb, var(--color-primary) 12%, transparent); }
.is-missed { color: var(--color-danger); font-weight: 700; }
.is-ok { color: var(--color-success); font-weight: 600; }
.bld-count { display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 17px;
  padding: 0 5px; border-radius: 8px; font-size: 9.5px; font-weight: 700; color: var(--color-text-secondary);
  background: var(--color-bg-soft); }
.bld-detail-cell { max-width: 290px; font-size: 10.5px; color: var(--color-text-muted); }
.bld-empty { padding: 30px !important; text-align: center !important; color: var(--color-text-muted); }

.bld-detail { min-height: 0; height: 100%; border: 1px solid var(--color-border-light); border-radius: 10px;
  display: flex; flex-direction: column; overflow: hidden; background: var(--color-bg-card); }
.bld-detail-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px;
  border-bottom: 1px solid var(--color-border-light); flex-shrink: 0; }
.bld-detail-title { display: flex; align-items: center; gap: 10px; min-width: 0; }
.bld-detail-no { flex: 0 0 auto; min-width: 34px; height: 26px; padding: 0 9px; display: inline-flex; align-items: center; justify-content: center;
  border-radius: 7px; font-size: 12px; font-weight: 700; color: var(--color-on-primary);
  background: linear-gradient(135deg, var(--color-primary), var(--color-primary-light)); box-shadow: 0 2px 8px color-mix(in srgb, var(--color-primary) 30%, transparent); }
.bld-detail-title-main { min-width: 0;
  h3 { margin: 0; font-size: 13px; font-weight: 700; color: var(--color-text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  p { margin: 2px 0 0; font-size: 10.5px; color: var(--color-text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } }
.bld-merge-tip { margin-left: 6px; padding: 1px 6px; border-radius: 8px; font-weight: 600;
  color: var(--color-info); background: color-mix(in srgb, var(--color-info) 14%, transparent); }
.bld-detail-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.bld-chip { padding: 3px 9px; border-radius: 10px; font-size: 10px; font-weight: 600; color: var(--color-text-secondary);
  background: var(--color-bg-soft); border: 1px solid var(--color-border-light);
  &.is-missed { color: var(--color-danger); border-color: color-mix(in srgb, var(--color-danger) 30%, transparent); } }
.bld-status { padding: 3px 9px; border-radius: 10px; font-size: 10px; font-weight: 700;
  &.is-success { color: var(--color-success); background: color-mix(in srgb, var(--color-success) 14%, transparent); }
  &.is-warning { color: var(--color-warning); background: color-mix(in srgb, var(--color-warning) 14%, transparent); }
  &.is-info { color: var(--color-info); background: color-mix(in srgb, var(--color-info) 14%, transparent); } }

.bld-detail-body { flex: 1; min-height: 0; display: grid; grid-template-columns: 1fr 1.05fr 1.45fr 1fr; gap: 12px; padding: 12px; }
.bld-col { min-width: 0; min-height: 0; overflow-y: auto; padding-right: 4px;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 6px; } &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; } }
.bld-block-head { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; font-size: 11px; font-weight: 700;
  color: var(--color-text-primary); }
.bld-bar { width: 3px; height: 13px; border-radius: 2px; background: var(--color-primary); }
.bld-info-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.bld-info-cell { padding: 6px 8px; border: 1px solid var(--color-border-light); border-left: 2px solid var(--color-primary);
  border-radius: 7px; background: var(--color-bg-soft); }
.bld-info-label { display: block; font-size: 9.5px; color: var(--color-text-muted); }
.bld-info-value { display: block; margin-top: 2px; font-size: 10.5px; font-weight: 600; color: var(--color-text-secondary);
  word-break: break-all;
  &.is-warn { color: var(--color-danger); } }
.bld-remark { margin-top: 6px; padding: 6px 9px; border: 1px solid var(--color-border-light); border-left: 3px solid var(--color-primary);
  border-radius: 8px; background: var(--color-bg-card); font-size: 10.5px; color: var(--color-text-secondary); }
.bld-remark-label { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; font-size: 11px; font-weight: 700; color: var(--color-primary); }

.bld-text-card { padding: 8px 10px; border: 1px solid var(--color-border-light); border-left: 3px solid var(--color-primary);
  border-radius: 8px; background: var(--color-bg-card);
  & + & { margin-top: 8px; } }
.bld-text-card-head { display: flex; align-items: center; gap: 6px; margin-bottom: 5px; font-size: 11px; font-weight: 700;
  color: var(--color-text-primary); }
.bld-text-card-body { font-size: 10.5px; line-height: 1.5; color: var(--color-text-secondary); }
.bld-merge-line { display: flex; align-items: flex-start; gap: 6px; padding: 2px 4px; border-radius: 5px;
  & + & { margin-top: 4px; }
  &.is-clickable { cursor: pointer; transition: background .15s;
    &:hover { background: var(--color-bg-hover); } }
  &.is-active { background: color-mix(in srgb, var(--color-primary) 8%, transparent); } }
.bld-merge-no { flex: 0 0 auto; min-width: 16px; height: 16px; display: inline-flex; align-items: center; justify-content: center;
  border-radius: 5px; font-size: 9.5px; font-weight: 700; color: var(--color-on-primary); }
.bld-merge-text { flex: 1; min-width: 0; word-break: break-all; }
.bld-none { color: var(--color-text-muted); }
.bld-scene, .bld-docs { display: flex; flex-direction: column; }
.bld-photo-scroll { flex: 1 1 auto; min-height: 0; overflow: hidden; }
.bld-photo-grid { width: 100%; height: 100%; display: grid;
  grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); gap: 7px;
  &.has-thumbs { grid-template-columns: repeat(4, minmax(0, 1fr)); grid-template-rows: minmax(0, 1fr) 46px; } }
.bld-photo-card {
  position: relative; min-width: 0; min-height: 0; border: 1px solid var(--color-border-light);
  border-radius: 9px; background: var(--color-bg-soft); overflow: hidden; cursor: pointer;
  transition: transform .16s, border-color .16s, box-shadow .16s;
  &.is-hero { grid-column: 1 / -1; grid-row: 1; }
  &.is-thumb { grid-row: 2; height: 46px; border-radius: 7px; }
  &:hover { transform: translateY(-2px); border-color: var(--color-primary-light); box-shadow: var(--shadow-hover); }
  &.is-active { border-color: var(--color-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 18%, transparent); }
  :deep(.sc-image) { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 0; background: transparent; }
}
.bld-photo-hint { flex: 0 0 auto; margin-top: 7px; padding-top: 6px; border-top: 1px dashed var(--color-border-light);
  font-size: 10px; text-align: center; color: var(--color-text-muted); }
.bld-gallery-empty { padding: 14px 8px; border: 1px dashed var(--color-border-light); border-radius: 8px;
  color: var(--color-text-muted); font-size: 10.5px; text-align: center; }
.bld-demo-tip { margin-bottom: 5px; padding: 3px 6px; border-radius: 5px; font-size: 9.5px; line-height: 1.35;
  color: var(--color-warning); background: color-mix(in srgb, var(--color-warning) 12%, transparent); }
.bld-img-err { font-size: 10px; color: var(--color-text-muted); }

.bld-foot { flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 6px 4px 0; border-top: 1px solid var(--color-border-light); }
.bld-tips { display: inline-flex; align-items: center; gap: 7px; font-size: 10px; color: var(--color-text-muted); }
.bld-tip-sep { width: 1px; height: 10px; background: var(--color-border); margin: 0 2px; }
.bld-key { display: inline-flex; align-items: center; justify-content: center; min-width: 17px; height: 17px;
  padding: 0 4px; border: 1px solid var(--color-border-light); border-radius: 4px;
  background: var(--color-bg-soft); font-family: inherit; font-size: 9px; }
</style>

<!-- Dialog 经 Teleport 渲染到 body，scoped 样式无法穿透；用 :has(.bld) 精准命中本弹窗，与其他弹窗规格一致 -->
<style lang="scss">
.ui-dialog-mask:has(.bld) { overflow: hidden; }
.ui-dialog-mask:has(.bld) .ui-dialog { height: 94vh; max-height: 94vh; }
.ui-dialog-mask:has(.bld) .ui-dialog__body {
  flex: 1; min-height: 0; display: flex; flex-direction: column;
  overflow: hidden; padding: 12px 16px;
}
</style>

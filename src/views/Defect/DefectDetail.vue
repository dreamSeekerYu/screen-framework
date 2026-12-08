<template>
  <Teleport to="body">
    <Transition name="dtd-fade">
      <div v-if="modelValue" class="dtd-mask">
        <div class="dtd-panel">
          <!-- 头部 -->
          <div class="dtd-head">
            <div class="dtd-head-main">
              <h2 class="dtd-title">{{ title }}</h2>
              <p class="dtd-sub">
                <b class="dtd-sub-count">{{ list.length }}</b> 条记录 · {{ periodLabel }}
                · 上半为主表，下半展示选中记录的问题描述、整改措施与图片凭证
              </p>
            </div>
            <div class="dtd-head-actions">
              <label class="dtd-period-wrap">
                <span class="dtd-period-label">{{ dimension === 'week' ? '周次' : '月份' }}</span>
                <PeriodSelect v-model="selectedPeriod" :options="periodSelectOptions" :all-label="allLabel"
                              :title="`选择${dimension === 'week' ? '周次' : '月份'}`" />
              </label>
              <button class="dtd-pill" :class="{ 'is-active': !activeWorkshop }" @click="setFilter('')">全部</button>
              <button v-for="w in workshopList" :key="w" class="dtd-pill"
                      :class="{ 'is-active': activeWorkshop === w }" @click="setFilter(w)">{{ w }}</button>
              <button class="dtd-back" @click="close">返回大屏</button>
            </div>
          </div>

          <!-- 上半：主表 -->
          <div ref="tableWrapRef" class="dtd-table-wrap">
            <table class="dtd-table">
              <colgroup>
                <col style="width:4%" />
                <col style="width:6%" />
                <col style="width:6%" />
                <col style="width:10%" />
                <col style="width:12%" />
                <col style="width:14%" />
                <col style="width:6%" />
                <col style="width:14%" />
                <col style="width:12%" />
                <col style="width:10%" />
              </colgroup>
              <thead>
                <tr>
                  <th>序号</th>
                  <th>{{ labels.workshop || '工厂' }}</th>
                  <th>{{ labels.line || '线别' }}</th>
                  <th>{{ labels.date || '发现日期' }}</th>
                  <th>{{ labels.category || '缺陷分类' }}</th>
                  <th class="is-left">{{ labels.process || '产生工序' }}</th>
                  <th>{{ labels.qty || '漏检数量' }}</th>
                  <th class="is-left">{{ labels.foundProcess || '被发现工序' }}</th>
                  <th>{{ labels.cause || '原因分类' }}</th>
                  <th>{{ labels.status || '闭环状态' }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(r, i) in list" :key="r.id || i" :data-idx="i"
                    :class="{ 'is-active': i === activeIndex }" @click="selectRow(i)">
                  <td class="is-idx">{{ i + 1 }}</td>
                  <td><span class="dtd-ws"><RichText :row="r" field="workshop" /></span></td>
                  <td><RichText :row="r" field="line" fallback="—" /></td>
                  <td>{{ r.dateLabel || '—' }}</td>
                  <td class="is-left" :title="r.category"><RichText :row="r" field="category" fallback="—" /></td>
                  <td class="is-left" :title="r.process"><RichText :row="r" field="process" fallback="—" /></td>
                  <td :class="{ 'is-hot': r.qty >= 5 }">{{ r.qty }}</td>
                  <td class="is-left" :title="r.foundProcess"><RichText :row="r" field="foundProcess" fallback="—" /></td>
                  <td><RichText :row="r" field="cause" fallback="—" /></td>
                  <td><span class="dtd-status" :class="statusClass(r.status)">{{ r.status || '—' }}</span></td>
                </tr>
                <tr v-if="!list.length"><td class="dtd-empty" colspan="10">暂无匹配记录</td></tr>
              </tbody>
            </table>
          </div>

          <!-- 下半：选中行完整详情 -->
          <div v-if="current" class="dtd-detail">
            <div class="dtd-detail-head">
              <div class="dtd-detail-title">
                <span class="dtd-detail-no">#{{ activeIndex + 1 }}</span>
                <div class="dtd-detail-title-main">
                  <h3 :title="current.description">{{ current.category || '未分类缺陷' }}</h3>
                  <p>{{ current.workshop }} · {{ current.line }} · {{ current.dateLabel }} · {{ current.weekLabel }}</p>
                </div>
              </div>
              <div class="dtd-detail-meta">
                <span class="dtd-chip">{{ labels.qty || '漏检数量' }} {{ current.qty }}</span>
                <span class="dtd-chip">{{ current.attribute || '属性未填' }}</span>
                <span class="dtd-status" :class="statusClass(current.status)">{{ current.status || '—' }}</span>
              </div>
            </div>

            <div class="dtd-detail-body">
              <!-- 问题图片 -->
              <section class="dtd-col dtd-photo">
                <div class="dtd-block-head">
                  <span class="dtd-bar"></span>{{ labels.issueImg || '问题图片' }}
                  <span class="dtd-count">{{ current.issueImages.length }} 张</span>
                </div>
                <div class="dtd-photo-scroll">
                  <div class="dtd-photo-grid" :class="{ 'has-thumbs': current.issueImages.length > 1 }"
                       :style="current.issueImages.length > 1
                         ? { gridTemplateColumns: `repeat(${Math.min(4, current.issueImages.length - 1)}, minmax(0, 1fr))` }
                         : null">
                    <div v-for="(img, i) in current.issueImages" :key="`q${i}`"
                         class="dtd-photo-card" :class="[i === 0 ? 'is-hero' : 'is-thumb', { 'is-active': activeImg === `q${i}` }]"
                         title="点击放大查看" @click="openImg('q', i)">
                      <Image :src="img.full" fit="contain" width="100%" height="100%" radius="0" :lazy="false" />
                    </div>
                    <div v-if="!current.issueImages.length" class="dtd-none">暂无问题图片</div>
                  </div>
                </div>
                <div class="dtd-photo-hint">点击图片可放大查看</div>
              </section>

              <!-- 问题描述 + 信息格 -->
              <section class="dtd-col dtd-desc">
                <div class="dtd-block-head"><span class="dtd-bar"></span>问题描述</div>
                <p class="dtd-desc-text"><RichText :row="current" field="description" fallback="暂无问题描述" /></p>
                <div class="dtd-info-grid">
                  <div v-for="c in infoCells" :key="c.label" class="dtd-info-cell">
                    <span class="dtd-info-label">{{ c.label }}</span>
                    <span class="dtd-info-value" :class="{ 'is-warn': c.warn }">
                      <RichText v-if="c.field" :row="current" :field="c.field" />
                      <template v-else>{{ c.value }}</template>
                    </span>
                  </div>
                </div>
              </section>

              <!-- 整改措施 -->
              <section class="dtd-col dtd-action">
                <div class="dtd-block-head"><span class="dtd-bar"></span>整改措施</div>
                <div class="dtd-action-scroll">
                  <ol v-if="current.actions.length" class="dtd-action-list">
                    <li v-for="(a, i) in current.actions" :key="i"><RichText :runs="current.actionsRich?.[i]" :text="a" /></li>
                  </ol>
                  <div v-else class="dtd-none dtd-none--flat">暂无整改措施</div>
                </div>
                <div class="dtd-tags">
                  <span v-for="m in current.measures" :key="`m${m}`" class="dtd-tag tone-0">{{ m }}</span>
                  <span v-for="t in current.tags" :key="`t${t}`" class="dtd-tag tone-2">{{ t }}</span>
                </div>
              </section>

              <!-- 整改凭证 -->
              <section class="dtd-col dtd-proof">
                <div class="dtd-block-head">
                  <span class="dtd-bar"></span>{{ labels.proofImg || '整改凭证' }}
                  <span class="dtd-count">{{ current.proofImages.length }} 张</span>
                </div>
                <div class="dtd-photo-scroll">
                  <div class="dtd-proof-grid">
                    <div v-for="(img, i) in current.proofImages" :key="`p${i}`"
                         class="dtd-proof-card" :class="{ 'is-active': activeImg === `p${i}` }"
                         title="点击放大查看" @click="openImg('p', i)">
                      <Image :src="img.full" fit="contain" width="100%" height="100%" radius="0" :lazy="false" />
                    </div>
                    <div v-if="!current.proofImages.length" class="dtd-none">暂无整改凭证</div>
                  </div>
                </div>
                <div class="dtd-photo-hint">点击图片可放大查看</div>
              </section>
            </div>
          </div>

          <!-- 底部提示 -->
          <div class="dtd-foot">
            <span class="dtd-tips">
              点击表格行切换详情
              <i class="dtd-tip-sep"></i>
              <kbd class="dtd-key">↑</kbd><kbd class="dtd-key">↓</kbd> 翻行
              <i class="dtd-tip-sep"></i>
              <kbd class="dtd-key">Esc</kbd> 返回大屏
              <i class="dtd-tip-sep"></i>
              点击图片放大查看
            </span>
            <span class="dtd-page">{{ list.length ? activeIndex + 1 : 0 }} / {{ list.length }}</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import Image from '@/components/common/Image.vue'
import PeriodSelect from '@/components/common/PeriodSelect.vue'
import { previewImage } from '@/utils/imagePreview.js'
import RichText from '@/components/common/RichText.vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  records: { type: Array, default: () => [] },
  workshops: { type: Array, default: () => [] },
  dimension: { type: String, default: 'week' },
  periods: { type: Array, default: () => [] },
  initialPeriod: { type: String, default: 'all' },
  /** 解析出的实际表头名，用于动态展示列名 */
  labels: { type: Object, default: () => ({}) },
  title: { type: String, default: '错漏检明细台账' },
})
const emit = defineEmits(['update:modelValue'])

const periodSelectOptions = computed(() => props.periods.map(p => ({ value: p.key, label: p.label })))
const allLabel = computed(() => props.dimension === 'week' ? '全部周次' : '全部月份')

const activeWorkshop = ref('')
const activeIndex = ref(0)
const activeImg = ref('')
const selectedPeriod = ref('all')
const tableWrapRef = ref(null)

function defaultPeriodKey() {
  const keys = props.periods.map(p => p.key)
  if (props.initialPeriod && props.initialPeriod !== 'all' && keys.includes(props.initialPeriod)) {
    return props.initialPeriod
  }
  return keys[0] || 'all'
}

const periodLabel = computed(() => {
  if (selectedPeriod.value === 'all') return props.dimension === 'week' ? '全部周次' : '全部月份'
  return props.periods.find(p => p.key === selectedPeriod.value)?.label || selectedPeriod.value
})

const workshopList = computed(() => {
  if (props.workshops?.length) return [...props.workshops]
  return [...new Set(props.records.map(r => r.workshop).filter(Boolean))].sort()
})

const list = computed(() => {
  const key = selectedPeriod.value
  return props.records.filter(r => {
    if (key !== 'all') {
      const rk = props.dimension === 'week' ? r.weekKey : r.monthKey
      if (rk !== key) return false
    }
    return !activeWorkshop.value || r.workshop === activeWorkshop.value
  })
})

const current = computed(() => list.value[activeIndex.value] || null)

const labels = computed(() => props.labels || {})

const infoCells = computed(() => {
  const r = current.value
  if (!r) return []
  const L = labels.value
  return [
    { label: L.foundProcess || '被发现工序', value: r.foundProcess, field: 'foundProcess' },
    { label: L.attribute || '属性', value: r.attribute, field: 'attribute' },
    { label: L.dept || '责任部门', value: r.dept, field: 'dept' },
    { label: L.owner || '责任人', value: r.owner, field: 'owner' },
    { label: L.dueDate || '承诺完成日', value: r.dueDate, field: 'dueDate' },
    { label: L.closer || '闭环责任人', value: r.closer, field: 'closer' },
    { label: L.cause || '原因分类', value: r.cause, warn: true, field: 'cause' },
    { label: L.weekNo || '统计周次', value: r.weekLabel },
  ].filter(c => c.value)
})

function statusClass(s) {
  if (/已闭环|已完成|关闭/.test(s || '')) return 'is-done'
  if (/待处理|未开始/.test(s || '')) return 'is-warn'
  return 'is-doing'
}

function setFilter(w) {
  activeWorkshop.value = w
  activeIndex.value = 0
  activeImg.value = ''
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

function close() { emit('update:modelValue', false) }

function openImg(type, i) {
  const key = `${type}${i}`
  activeImg.value = key
  const group = type === 'q' ? current.value?.issueImages : current.value?.proofImages
  const urls = (group || []).map(s => s.full).filter(Boolean)
  if (!urls.length) return
  previewImage({ urls, initialIndex: Math.max(0, i) })
}

watch(() => list.value.length, n => {
  if (activeIndex.value >= n) activeIndex.value = 0
})
watch(current, () => { activeImg.value = '' })
watch(selectedPeriod, () => {
  activeIndex.value = 0
  activeImg.value = ''
})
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
    activeImg.value = ''
    document.body.style.overflow = 'hidden'
    scrollActiveIntoView()
  } else {
    document.body.style.overflow = ''
  }
})

function isFormTarget(target) {
  if (!target) return false
  const tag = String(target.tagName || '').toUpperCase()
  return tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA' || !!target.isContentEditable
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
    if (inForm || document.querySelector('.ui-preview-mask')) return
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

.dtd-mask {
  position: fixed; inset: 0; z-index: 2000;
  background: var(--overlay-bg);
  backdrop-filter: blur(2px);
}
.dtd-panel {
  position: absolute; inset: 30px 48px;
  display: flex; flex-direction: column;
  background: var(--color-bg-card);
  color: var(--color-text-primary);
  border: 1px solid var(--color-border-light);
  border-radius: 14px;
  box-shadow: var(--shadow-dialog);
  overflow: hidden;
  &::before {
    content: ''; position: absolute; z-index: 2; inset: 0 0 auto;
    height: 3px; background: linear-gradient(90deg, var(--color-primary), var(--color-accent));
  }
}

/* 头部 */
.dtd-head {
  flex: 0 0 auto; position: relative;
  display: flex; align-items: flex-start; justify-content: space-between; gap: 16px;
  padding: 18px 24px 14px;
  border-bottom: 1px solid var(--color-border-light);
  background: linear-gradient(180deg, color-mix(in srgb, var(--color-primary) 5%, transparent), transparent);
}
.dtd-title {
  display: flex; align-items: center; gap: 10px; margin: 0;
  font-size: 21px; font-weight: 700; letter-spacing: .3px; color: var(--color-text-primary);
  &::before {
    content: ''; flex: 0 0 auto; width: 4px; height: 20px; border-radius: 2px;
    background: linear-gradient(180deg, var(--color-primary-light), var(--color-primary));
  }
}
.dtd-sub {
  margin: 6px 0 0 14px; font-size: 12px; line-height: 1.4; color: var(--color-text-muted);
}
.dtd-sub-count {
  display: inline-block; min-width: 22px; padding: 1px 6px; border-radius: 8px;
  background: color-mix(in srgb, var(--color-primary) 14%, transparent);
  color: var(--color-primary-emphasis); font-weight: 700; font-variant-numeric: tabular-nums; text-align: center;
}
.dtd-head-actions { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dtd-period-wrap { flex: 0 0 auto; display: inline-flex; align-items: center; gap: 6px; margin-right: 4px; }
.dtd-period-label { font-size: 12px; font-weight: 600; color: var(--color-text-secondary); white-space: nowrap; }
.dtd-period-select {
  padding: 6px 14px; font-size: 12px; font-family: inherit; cursor: pointer;
  color: var(--color-text-primary); background: var(--color-bg-soft);
  border: 1px solid var(--color-border-light); border-radius: 20px;
  transition: border-color .2s, box-shadow .2s;
  &:hover { border-color: var(--color-border); }
  &:focus { outline: none; border-color: var(--color-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 14%, transparent); }
}
.dtd-pill {
  height: 30px; min-width: 54px; padding: 0 15px; border: 1px solid var(--color-border-light);
  border-radius: 15px; background: var(--color-bg-card); color: var(--color-text-secondary);
  font-size: 13px; font-family: inherit; cursor: pointer;
  transition: transform .16s, border-color .16s, color .16s, box-shadow .16s;
  &:hover { border-color: var(--color-border); color: var(--color-text-primary); transform: translateY(-1px); box-shadow: var(--shadow-card); }
  &:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  &.is-active { background: var(--color-primary); border-color: var(--color-primary); color: var(--color-on-primary); box-shadow: var(--shadow-hover); }
}
.dtd-back {
  height: 32px; padding: 0 20px; margin-left: 14px; border: none; border-radius: 16px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-primary-dark));
  color: var(--color-on-primary); font-size: 13px; font-family: inherit; cursor: pointer;
  box-shadow: var(--shadow-hover); transition: transform .16s, filter .16s;
  &:hover { transform: translateY(-1px); filter: brightness(1.08); }
  &:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
}

/* 主表 */
.dtd-table-wrap { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; @include thin-scrollbar; }
.dtd-table {
  width: 100%; table-layout: fixed; border-collapse: collapse;
  th {
    position: sticky; top: 0; z-index: 1; padding: 11px 6px;
    background: var(--color-bg-soft); border-bottom: 1px solid var(--color-border);
    box-shadow: 0 4px 10px color-mix(in srgb, var(--color-text-primary) 5%, transparent);
    font-size: 12.5px; font-weight: 600; color: var(--color-text-secondary); text-align: center; white-space: nowrap;
  }
  td {
    padding: 11px 6px; border-bottom: 1px solid var(--color-border-light);
    font-size: 13px; line-height: 1.4; color: var(--color-text-primary); text-align: center; word-break: break-all;
  }
  th.is-left, td.is-left { text-align: left; padding-left: 12px; padding-right: 12px; }
  td.is-idx { color: var(--color-text-muted); font-weight: 600; font-variant-numeric: tabular-nums; }
  td.is-hot { color: var(--color-danger); font-weight: 700; }
  tbody tr {
    cursor: pointer; transition: background .16s;
    &:nth-child(even) td { background: color-mix(in srgb, var(--color-bg-soft) 60%, transparent); }
    &:hover td { background: var(--color-bg-hover); &:first-child { box-shadow: inset 3px 0 0 var(--color-primary-light); color: var(--color-primary-emphasis); } }
    &.is-active td { background: color-mix(in srgb, var(--color-primary) 12%, transparent); &.is-idx { box-shadow: inset 3px 0 0 var(--color-primary); color: var(--color-primary-emphasis); } }
  }
}
.dtd-ws {
  display: inline-block; padding: 3px 10px; border-radius: 10px; font-size: 12px; font-weight: 600;
  color: var(--color-on-primary); background: linear-gradient(135deg, var(--color-primary-light), var(--color-primary));
  box-shadow: color-mix(in srgb, var(--color-primary) 22%, transparent) 0 2px 6px;
}
.dtd-status {
  display: inline-block; padding: 3px 12px; border-radius: 12px; font-size: 12px; font-weight: 600; white-space: nowrap;
  &.is-done { color: var(--color-success); background: var(--color-success-bg); border: 1px solid color-mix(in srgb, var(--color-success) 30%, transparent); }
  &.is-doing { color: var(--color-warning); background: var(--color-warning-bg); border: 1px solid color-mix(in srgb, var(--color-warning) 30%, transparent); }
  &.is-warn { color: var(--color-danger); background: color-mix(in srgb, var(--color-danger) 10%, transparent); border: 1px solid color-mix(in srgb, var(--color-danger) 30%, transparent); }
}
.dtd-empty { padding: 40px 0 !important; color: var(--color-text-muted) !important; }

/* 下半详情 */
.dtd-detail {
  flex: 0 0 46%; min-height: 240px;
  display: flex; flex-direction: column;
  padding: 12px 22px 14px;
  border-top: 1px solid var(--color-border-light);
  background: var(--color-bg-soft); overflow: hidden;
}
.dtd-detail-head {
  flex: 0 0 auto; position: relative;
  display: flex; align-items: center; justify-content: space-between; gap: 18px;
  padding: 10px 14px; border: 1px solid var(--color-border-light); border-radius: 10px;
  background: var(--color-bg-card); box-shadow: var(--shadow-card); overflow: hidden;
  &::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 3px; background: linear-gradient(180deg, var(--color-primary-light), var(--color-primary)); }
}
.dtd-detail-title { display: flex; align-items: center; gap: 12px; min-width: 0; }
.dtd-detail-no {
  flex: 0 0 auto; min-width: 36px; height: 26px; padding: 0 8px;
  display: inline-flex; align-items: center; justify-content: center; border-radius: 13px;
  background: linear-gradient(135deg, var(--color-primary-light), var(--color-primary));
  color: var(--color-on-primary); font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; box-shadow: var(--shadow-hover);
}
.dtd-detail-title-main {
  min-width: 0;
  h3 { margin: 0; font-size: 16px; font-weight: 700; color: var(--color-text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  p { margin: 3px 0 0; font-size: 11.5px; color: var(--color-text-muted); }
}
.dtd-detail-meta { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dtd-chip { padding: 3px 10px; border: 1px solid var(--color-border-light); border-radius: 12px; background: var(--color-bg-soft); color: var(--color-text-secondary); font-size: 12px; white-space: nowrap; }

.dtd-detail-body { flex: 1 1 auto; min-height: 0; display: flex; gap: 12px; padding-top: 12px; }
.dtd-col {
  min-width: 0; min-height: 0; display: flex; flex-direction: column;
  padding: 10px 12px; border: 1px solid var(--color-border-light); border-radius: 12px;
  background: var(--color-bg-card); box-shadow: var(--shadow-card); overflow: hidden;
}
.dtd-photo { flex: 0 0 22%; }
.dtd-desc { flex: 1 1 30%; }
.dtd-action { flex: 1 1 26%; }
.dtd-proof { flex: 0 0 22%; }
.dtd-block-head { flex: 0 0 auto; display: flex; align-items: center; gap: 7px; padding-bottom: 9px; font-size: 13.5px; font-weight: 600; color: var(--color-text-primary); }
.dtd-bar { width: 3px; height: 14px; border-radius: 2px; background: linear-gradient(180deg, var(--color-primary-light), var(--color-primary)); }
.dtd-count {
  margin-left: auto; padding: 2px 8px; border-radius: 10px;
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  color: var(--color-primary-emphasis); font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums;
}
.dtd-photo-scroll, .dtd-action-scroll { flex: 1 1 auto; min-height: 0; overflow: hidden; @include thin-scrollbar; }
.dtd-photo-grid { width: 100%; height: 100%; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); gap: 8px; }
.dtd-photo-grid.has-thumbs { grid-template-columns: repeat(4, minmax(0, 1fr)); grid-template-rows: minmax(0, 1fr) 50px; }
.dtd-photo-card {
  position: relative; min-width: 0; border: 1px solid var(--color-border-light); border-radius: 10px;
  background: var(--color-bg-soft); overflow: hidden; cursor: pointer;
  transition: transform .16s, border-color .16s, box-shadow .16s;
  &.is-hero { grid-column: 1 / -1; grid-row: 1; }
  &.is-thumb { grid-row: 2; height: 50px; border-radius: 7px; }
  &:hover { transform: translateY(-2px); border-color: var(--color-primary-light); box-shadow: var(--shadow-hover); }
  &.is-active { background: var(--color-warning-bg); border-color: var(--color-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 18%, transparent); }
  :deep(.sc-image) { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 0; background: transparent; }
}
.dtd-proof-grid { width: 100%; height: 100%; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: repeat(2, minmax(0, 1fr)); gap: 8px; align-content: start; }
.dtd-proof-card {
  position: relative; min-height: 60px; border: 1px solid var(--color-border-light); border-radius: 9px;
  background: var(--color-bg-soft); overflow: hidden; cursor: pointer;
  transition: transform .16s, border-color .16s;
  &:hover { transform: translateY(-2px); border-color: var(--color-primary-light); }
  &.is-active { border-color: var(--color-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 18%, transparent); }
  :deep(.sc-image) { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 0; background: transparent; }
}
.dtd-photo-hint {
  flex: 0 0 auto; margin-top: 8px; padding-top: 7px; border-top: 1px dashed var(--color-border-light);
  font-size: 11px; text-align: center; color: var(--color-text-muted);
}
.dtd-none { grid-column: 1 / -1; padding: 20px 0; text-align: center; font-size: 12px; color: var(--color-text-muted); &--flat { grid-column: auto; padding: 12px 0; } }

.dtd-desc-text {
  flex: 0 0 auto; margin: 0 0 10px; padding: 9px 11px;
  border-left: 3px solid var(--color-primary); border-radius: 8px;
  background: var(--color-bg-soft); font-size: 12px; line-height: 1.55; color: var(--color-text-secondary);
}
.dtd-info-grid { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: minmax(0, 1fr); gap: 8px; }
.dtd-info-cell {
  min-width: 0; display: flex; flex-direction: column; justify-content: center;
  padding: 7px 11px; border: 1px solid var(--color-border-light); border-radius: 8px; background: var(--color-bg-soft);
  transition: border-color .16s, background .16s;
  &:hover { border-color: color-mix(in srgb, var(--color-primary) 30%, transparent); background: var(--color-bg-hover); }
}
.dtd-info-label { display: block; font-size: 10.5px; letter-spacing: .4px; color: var(--color-text-muted); }
.dtd-info-value { display: block; margin-top: 4px; font-size: 12.5px; font-weight: 600; color: var(--color-text-primary); word-break: break-all; &.is-warn { color: var(--color-warning); } }

.dtd-action-scroll { overflow-y: auto; }
.dtd-action-list { margin: 0; padding-left: 20px; font-size: 12px; line-height: 1.65; color: var(--color-text-secondary); li { margin-bottom: 6px; } }
.dtd-tags { flex: 0 0 auto; display: flex; flex-wrap: wrap; gap: 7px; padding-top: 9px; border-top: 1px dashed var(--color-border-light); }
.dtd-tag {
  padding: 3px 11px; border: 1px solid transparent; border-radius: 12px; font-size: 12px; line-height: 1.5;
  &.tone-0 { color: var(--color-info); background: var(--color-info-bg); border-color: color-mix(in srgb, var(--color-info) 25%, transparent); }
  &.tone-2 { color: var(--color-success); background: var(--color-success-bg); border-color: color-mix(in srgb, var(--color-success) 25%, transparent); }
}

/* 底部 */
.dtd-foot {
  flex: 0 0 auto; height: 42px; display: flex; align-items: center; justify-content: space-between; gap: 16px;
  padding: 0 24px; border-top: 1px solid var(--color-border-light); background: var(--color-bg-soft);
  font-size: 12px; color: var(--color-text-muted);
}
.dtd-tips { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.dtd-tip-sep { display: inline-block; width: 1px; height: 12px; margin: 0 4px; background: var(--color-border); }
.dtd-key {
  display: inline-flex; align-items: center; justify-content: center; min-width: 20px; height: 19px; padding: 0 5px;
  border: 1px solid var(--color-border); border-bottom-width: 2px; border-radius: 4px;
  background: var(--color-bg-card); color: var(--color-text-primary);
  font-family: inherit; font-size: 11px; font-weight: 600; line-height: 1;
}
.dtd-page {
  flex: 0 0 auto; min-width: 62px; padding: 3px 10px; border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 20%, transparent);
  background: color-mix(in srgb, var(--color-primary) 10%, transparent);
  color: var(--color-primary-emphasis); font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; text-align: center;
}

.dtd-fade-enter-active, .dtd-fade-leave-active { transition: opacity .24s ease; }
.dtd-fade-enter-active .dtd-panel, .dtd-fade-leave-active .dtd-panel { transition: transform .24s cubic-bezier(.2,.8,.2,1), opacity .24s ease; }
.dtd-fade-enter-from, .dtd-fade-leave-to { opacity: 0; .dtd-panel { transform: translateY(14px) scale(.985); opacity: 0; } }
</style>

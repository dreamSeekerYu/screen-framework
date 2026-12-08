<template>
  <Teleport to="body">
    <Transition name="ldg-fade">
      <div v-if="modelValue" class="ldg-mask">
        <div class="ldg-panel">
          <!-- 头部 -->
          <div class="ldg-head">
            <div class="ldg-head-main">
              <h2 class="ldg-title">{{ title }}</h2>
              <p class="ldg-sub">
                <b class="ldg-sub-count">{{ list.length }}</b> 条记录 · {{ periodLabel }} · 上半为主表，下半展示选中记录的档案概览、现场照片与考核结果
              </p>
            </div>
            <div class="ldg-head-actions">
              <label class="ldg-period-wrap">
                <span class="ldg-period-label">{{ dimension === 'week' ? '周次' : '月份' }}</span>
                <PeriodSelect v-model="selectedPeriod" :options="periodSelectOptions" :all-label="allLabel"
                              :title="`选择${dimension === 'week' ? '周次' : '月份'}`" />
              </label>
              <button
                class="ldg-pill"
                :class="{ 'is-active': activeWorkshop === '' }"
                @click="setFilter('')"
              >全部</button>
              <button
                v-for="w in workshopList"
                :key="w"
                class="ldg-pill"
                :class="{ 'is-active': activeWorkshop === w }"
                @click="setFilter(w)"
              >{{ w }}</button>
              <button class="ldg-back" @click="close">返回大屏</button>
            </div>
          </div>

          <!-- 上半：主表 -->
          <div ref="tableWrapRef" class="ldg-table-wrap">
            <table class="ldg-table">
              <colgroup>
                <col style="width: 4%" />
                <col style="width: 6%" />
                <col style="width: 26%" />
                <col style="width: 7%" />
                <col style="width: 10%" />
                <col style="width: 6%" />
                <col style="width: 6%" />
                <col style="width: 6%" />
                <col style="width: 11%" />
                <col style="width: 10%" />
              </colgroup>
              <thead>
                <tr>
                  <th>序号</th>
                  <th>车间</th>
                  <th class="is-left">培训课题</th>
                  <th>培训人</th>
                  <th>日期</th>
                  <th>培训</th>
                  <th>考核</th>
                  <th>合格</th>
                  <th>考核方式</th>
                  <th>完成情况</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(r, i) in list"
                  :key="r.id || i"
                  :data-idx="i"
                  :class="{ 'is-active': i === activeIndex }"
                  @click="selectRow(i)"
                >
                  <td class="is-idx">{{ i + 1 }}</td>
                  <td><span class="ldg-ws"><RichText :row="r" field="workshop" /></span></td>
                  <td class="is-left" :title="r.topic"><RichText :row="r" field="topic" fallback="—" /></td>
                  <td><RichText :row="r" field="trainer" fallback="—" /></td>
                  <td>{{ r.dateLabel || '—' }}</td>
                  <td>{{ r.traineeCount }}</td>
                  <td>{{ r.examCount }}</td>
                  <td :class="{ 'is-fail': r.passCount < r.examCount }">{{ r.passCount }}</td>
                  <td><span class="ldg-assess"><RichText :row="r" field="assess" fallback="—" /></span></td>
                  <td>
                    <span class="ldg-status" :class="r.status === '已完成' ? 'is-done' : 'is-doing'">
                      <RichText :row="r" field="status" fallback="—" />
                    </span>
                  </td>
                </tr>
                <tr v-if="!list.length">
                  <td class="ldg-empty" colspan="10">暂无匹配记录</td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- 下半：选中行完整详情 -->
          <div v-if="current" class="ldg-detail">
            <!-- 概览条：当前记录身份与关键标签 -->
            <div class="ldg-detail-head">
              <div class="ldg-detail-title">
                <span class="ldg-detail-no">#{{ activeIndex + 1 }}</span>
                <div class="ldg-detail-title-main">
                  <h3 :title="current.topic"><RichText :row="current" field="topic" fallback="—" /></h3>
                  <p>{{ current.monthLabel }} · {{ current.weekLabel }}</p>
                </div>
              </div>
              <div class="ldg-detail-meta">
                <span class="ldg-ws"><RichText :row="current" field="workshop" fallback="—" /></span>
                <span class="ldg-chip"><RichText :row="current" field="trainer" fallback="培训人未填" /></span>
                <span class="ldg-status" :class="current.status === '已完成' ? 'is-done' : 'is-doing'">
                  <RichText :row="current" field="status" fallback="—" />
                </span>
              </div>
            </div>

            <!-- 主体：三栏卡片，照片 / 培训档案 / 考核结果 -->
            <div class="ldg-detail-body">
              <!-- 现场照片 -->
              <section class="ldg-detail-col ldg-photo">
                <div class="ldg-block-head">
                  <span class="ldg-bar"></span>培训现场照片
                  <span class="ldg-count">{{ current.images.length }} 张</span>
                </div>
                <div class="ldg-photo-scroll">
                  <div
                    class="ldg-photo-grid"
                    :class="{ 'has-thumbs': current.images.length > 1 }"
                    :style="current.images.length > 1
                      ? { gridTemplateColumns: `repeat(${Math.min(4, current.images.length - 1)}, minmax(0, 1fr))` }
                      : null"
                  >
                    <div
                      v-for="(img, i) in current.images"
                      :key="`img${i}`"
                      class="ldg-photo-card"
                      :class="[i === 0 ? 'is-hero' : 'is-thumb', { 'is-active': activeImg === i }]"
                      :title="i === 0 ? '主图 · 点击放大查看' : `缩略图 ${i} · 点击放大查看`"
                      @click="openImg(i)"
                    >
                      <Image
                        :src="img.full"
                        fit="contain"
                        width="100%"
                        height="100%"
                        radius="0"
                        :lazy="false"
                      />
                    </div>
                    <div v-if="!current.images.length" class="ldg-none">暂无现场照片</div>
                  </div>
                </div>
                <div class="ldg-photo-hint">点击图片可放大查看</div>
              </section>

              <!-- 培训档案 -->
              <section class="ldg-detail-col ldg-archive">
                <div class="ldg-block-head"><span class="ldg-bar"></span>培训档案</div>
                <div v-if="infoCells.length" class="ldg-info-grid">
                  <div v-for="c in infoCells" :key="c.label" class="ldg-info-cell">
                    <span class="ldg-info-label">{{ c.label }}</span>
                    <span class="ldg-info-value" :class="{ 'is-warn': c.warn }">
                      <RichText v-if="c.field" :row="current" :field="c.field" :fallback="c.fallback || '—'" />
                      <template v-else>{{ c.value }}</template>
                    </span>
                  </div>
                </div>
                <div v-else class="ldg-none ldg-none--flat">暂无培训档案</div>
              </section>

              <!-- 考核结果 -->
              <section class="ldg-detail-col ldg-exam-col">
                <div class="ldg-block-head"><span class="ldg-bar"></span>考核结果</div>
                <div class="ldg-exam-card">
                  <div class="ldg-exam-main">
                    <div class="ldg-rate" :class="passRate(current) < 100 ? 'is-warn' : 'is-ok'">
                      <div class="ldg-rate-ring" :style="{ '--rate': passRate(current) + '%' }">
                        <div class="ldg-rate-ring-inner">
                          <div class="ldg-rate-value">{{ passRate(current) }}<small>%</small></div>
                          <div class="ldg-rate-label">合格率</div>
                        </div>
                      </div>
                    </div>
                    <div class="ldg-exam-nums">
                      <div class="ldg-num">
                        <span>培训人数</span>
                        <b>{{ current.traineeCount }}</b>
                      </div>
                      <div class="ldg-num">
                        <span>考核人数</span>
                        <b>{{ current.examCount }}</b>
                      </div>
                      <div class="ldg-num" :class="{ 'is-warn': current.passCount < current.examCount }">
                        <span>合格人数</span>
                        <b>{{ current.passCount }}</b>
                      </div>
                    </div>
                  </div>
                  <div class="ldg-exam-foot">
                    <span class="ldg-assess">考核方式：<RichText :row="current" field="assess" fallback="—" /></span>
                    <span v-if="current.type" class="ldg-tag tone-0"><RichText :row="current" field="type" /></span>
                    <span v-if="current.archive" class="ldg-tag tone-2"><RichText :row="current" field="archive" /></span>
                  </div>
                </div>
              </section>
            </div>
          </div>

          <!-- 底部提示 -->
          <div class="ldg-foot">
            <span class="ldg-tips">
              点击表格行切换详情
              <i class="ldg-tip-sep"></i>
              <kbd class="ldg-key">↑</kbd><kbd class="ldg-key">↓</kbd> 翻行
              <i class="ldg-tip-sep"></i>
              <kbd class="ldg-key">Esc</kbd> 返回大屏
              <i class="ldg-tip-sep"></i>
              点击图片放大查看
            </span>
            <span class="ldg-page">{{ list.length ? activeIndex + 1 : 0 }} / {{ list.length }}</span>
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
import RichText from '@/components/common/RichText.vue'
import { previewImage } from '@/utils/imagePreview.js'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  /** parseTraining() 解析出的全部记录，弹窗内部按自身周期筛选 */
  records: { type: Array, default: () => [] },
  workshops: { type: Array, default: () => [] },
  /** 页面当前维度与周期列表：弹窗下拉与页面保持同源 */
  dimension: { type: String, default: 'week' },
  periods: { type: Array, default: () => [] },
  /** 页面当前选中的周期 key，作为弹窗打开时的默认值 */
  initialPeriod: { type: String, default: 'all' },
  title: { type: String, default: '培训明细台账' },
})
const emit = defineEmits(['update:modelValue'])

const periodSelectOptions = computed(() => props.periods.map(p => ({ value: p.key, label: p.label })))
const allLabel = computed(() => props.dimension === 'week' ? '全部周次' : '全部月份')

const activeWorkshop = ref('')
const activeIndex = ref(0)
const activeImg = ref(-1)
const selectedPeriod = ref('all')
const tableWrapRef = ref(null)

/** 打开弹窗时的默认周期：继承页面当前周期（「全部」或无效值时取列表中最新周期） */
function defaultPeriodKey() {
  const keys = props.periods.map(p => p.key)
  if (props.initialPeriod && props.initialPeriod !== 'all' && keys.includes(props.initialPeriod)) {
    return props.initialPeriod
  }
  // 月度取当前月、周度取最近周，解析器已按时间倒序，首项即最新
  return keys[0] || 'all'
}

const periodLabel = computed(() => {
  if (selectedPeriod.value === 'all') return props.dimension === 'week' ? '全部周次' : '全部月份'
  return props.periods.find(p => p.key === selectedPeriod.value)?.label || selectedPeriod.value
})

/** 车间筛选项：优先用解析器给出的车间列表，缺失时从数据动态收集 */
const workshopList = computed(() => {
  if (props.workshops?.length) return [...props.workshops]
  return Array.from(new Set(props.records.map(r => r.workshop).filter(Boolean))).sort()
})

/** 主表数据：先按弹窗自身周期过滤，再按车间筛选 */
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

const infoCells = computed(() => {
  const r = current.value
  if (!r) return []
  return [
    { label: '培训对象', value: r.audience, field: 'audience' },
    { label: '培训日期', value: r.dateLabel },
    { label: '统计周期', value: r.monthLabel ? `${r.monthLabel} · ${r.weekLabel}` : r.weekLabel },
    { label: '培训类型', value: r.type, warn: true, field: 'type' },
    { label: '存档情况', value: r.archive, field: 'archive' },
    { label: '存档人', value: r.archiver, field: 'archiver' },
  ].filter(c => c.value)
})

function passRate(r) {
  return r.examCount > 0 ? +(r.passCount / r.examCount * 100).toFixed(0) : 0
}

function setFilter(w) {
  activeWorkshop.value = w
  activeIndex.value = 0
  activeImg.value = -1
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

function openImg(i) {
  activeImg.value = i
  openPreview(i)
}

function openPreview(i) {
  const slots = current.value?.images || []
  const urls = slots.map(s => s.full).filter(Boolean)
  if (!urls.length) return
  previewImage({ urls, initialIndex: Math.max(0, i) })
}

// 列表变化后保证选中项不越界
watch(() => list.value.length, (n) => {
  if (activeIndex.value >= n) activeIndex.value = 0
})

// 切换选中行时清掉上一行留下的图片高亮
watch(current, () => { activeImg.value = -1 })

// 切换弹窗周期时回到首行，并清掉图片高亮
watch(selectedPeriod, () => {
  activeIndex.value = 0
  activeImg.value = -1
})

// 周期列表变化时（数据源刷新）保证当前选择仍有效
watch(() => props.periods, (ps) => {
  const keys = ps.map(p => p.key)
  if (selectedPeriod.value !== 'all' && !keys.includes(selectedPeriod.value)) {
    selectedPeriod.value = keys[0] || 'all'
  }
})

watch(() => props.modelValue, (v) => {
  if (v) {
    selectedPeriod.value = defaultPeriodKey()
    activeWorkshop.value = ''
    activeIndex.value = 0
    activeImg.value = -1
    document.body.style.overflow = 'hidden'
    scrollActiveIntoView()
  } else {
    document.body.style.overflow = ''
  }
})

/** 下拉框等表单控件中的按键交给控件自身处理，避免方向键误触表格翻行 */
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
    // 表单控件（下拉框）与图片预览优先处理 Esc，不关闭弹窗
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

  &::-webkit-scrollbar {
    width: 6px;
    height: 6px;
  }

  &::-webkit-scrollbar-thumb {
    border-radius: 3px;
    background: color-mix(in srgb, var(--color-primary) 35%, transparent);

    &:hover {
      background: var(--color-primary);
    }
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }
}

.ldg-mask {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: var(--overlay-bg);
  backdrop-filter: blur(2px);
}

.ldg-panel {
  position: absolute;
  /* 四周留空，不铺满整屏 */
  inset: 30px 48px;
  display: flex;
  flex-direction: column;
  background: var(--color-bg-card);
  color: var(--color-text-primary);
  overflow: hidden;
  border-radius: 14px;
  box-shadow: var(--shadow-dialog);
  border: 1px solid var(--color-border-light);

  /* 顶部主题色细线，强化面板边界 */
  &::before {
    content: '';
    position: absolute;
    z-index: 2;
    inset: 0 0 auto;
    height: 3px;
    background: linear-gradient(90deg, var(--color-primary), var(--color-accent));
  }
}

/* ========== 头部 ========== */
.ldg-head {
  flex: 0 0 auto;
  position: relative;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 24px 14px;
  border-bottom: 1px solid var(--color-border-light);
  background: linear-gradient(180deg, color-mix(in srgb, var(--color-primary) 5%, transparent), transparent);
}

.ldg-title {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  font-size: 21px;
  font-weight: 700;
  line-height: 1.25;
  letter-spacing: 0.3px;
  color: var(--color-text-primary);

  &::before {
    content: '';
    flex: 0 0 auto;
    width: 4px;
    height: 20px;
    border-radius: 2px;
    background: linear-gradient(180deg, var(--color-primary-light), var(--color-primary));
  }
}

.ldg-sub {
  margin: 6px 0 0 14px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--color-text-muted);
}

.ldg-sub-count {
  display: inline-block;
  min-width: 22px;
  padding: 1px 6px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--color-primary) 14%, transparent);
  color: var(--color-primary-emphasis);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-align: center;
}

.ldg-head-actions {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* 周期下拉：与页面头部下拉保持同款 */
.ldg-period-wrap {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-right: 4px;
}

.ldg-period-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary);
  white-space: nowrap;
}

.ldg-period-select {
  padding: 6px 14px;
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
  color: var(--color-text-primary);
  background: var(--color-bg-soft);
  border: 1px solid var(--color-border-light);
  border-radius: 20px;
  transition: border-color 0.2s, box-shadow 0.2s;

  &:hover {
    border-color: var(--color-border);
  }

  &:focus {
    outline: none;
    border-color: var(--color-primary);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 14%, transparent);
  }
}

.ldg-pill {
  height: 30px;
  min-width: 54px;
  padding: 0 15px;
  border: 1px solid var(--color-border-light);
  border-radius: 15px;
  background: var(--color-bg-card);
  color: var(--color-text-secondary);
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
  transition: transform 0.16s, border-color 0.16s, color 0.16s, box-shadow 0.16s;

  &:hover {
    border-color: var(--color-border);
    color: var(--color-text-primary);
    transform: translateY(-1px);
    box-shadow: var(--shadow-card);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  &.is-active {
    background: var(--color-primary);
    border-color: var(--color-primary);
    color: var(--color-on-primary);
    box-shadow: var(--shadow-hover);
  }
}

.ldg-back {
  height: 32px;
  padding: 0 20px;
  margin-left: 14px;
  border: none;
  border-radius: 16px;
  background: linear-gradient(90deg, var(--color-primary), var(--color-primary-dark));
  color: var(--color-on-primary);
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
  box-shadow: var(--shadow-hover);
  transition: transform 0.16s, filter 0.16s;

  &:hover {
    transform: translateY(-1px);
    filter: brightness(1.08);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }
}

/* ========== 主表 ========== */
.ldg-table-wrap {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  @include thin-scrollbar;
}

.ldg-table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;

  th {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: 11px 6px;
    background: var(--color-bg-soft);
    border-bottom: 1px solid var(--color-border);
    box-shadow: 0 4px 10px color-mix(in srgb, var(--color-text-primary) 5%, transparent);
    font-size: 12.5px;
    font-weight: 600;
    letter-spacing: 0.2px;
    color: var(--color-text-secondary);
    text-align: center;
    white-space: nowrap;
  }

  td {
    padding: 11px 6px;
    border-bottom: 1px solid var(--color-border-light);
    font-size: 13px;
    line-height: 1.4;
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
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  td.is-fail {
    color: var(--color-danger);
    font-weight: 700;
  }

  tbody tr {
    cursor: pointer;
    transition: background 0.16s;

    /* 斑马纹，悬停与选中态在其后覆盖 */
    &:nth-child(even) td {
      background: color-mix(in srgb, var(--color-bg-soft) 60%, transparent);
    }

    &:hover td {
      background: var(--color-bg-hover);

      &:first-child {
        box-shadow: inset 3px 0 0 var(--color-primary-light);
        color: var(--color-primary-emphasis);
      }
    }

    &.is-active td {
      background: color-mix(in srgb, var(--color-primary) 12%, transparent);

      &.is-idx {
        box-shadow: inset 3px 0 0 var(--color-primary);
        color: var(--color-primary-emphasis);
      }
    }
  }
}

.ldg-ws {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-on-primary);
  background: linear-gradient(135deg, var(--color-primary-light), var(--color-primary));
  box-shadow: color-mix(in srgb, var(--color-primary) 22%, transparent) 0 2px 6px;
}

.ldg-assess {
  display: inline-block;
  padding: 2px 9px;
  border: 1px solid var(--color-border-light);
  border-radius: 10px;
  font-size: 12px;
  color: var(--color-text-secondary);
  background: var(--color-bg-soft);
}

.ldg-empty {
  padding: 40px 0 !important;
  color: var(--color-text-muted) !important;
}

.ldg-status {
  display: inline-block;
  padding: 3px 12px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;

  &.is-done {
    color: var(--color-success);
    background: var(--color-success-bg);
    border: 1px solid color-mix(in srgb, var(--color-success) 30%, transparent);
  }

  &.is-doing {
    color: var(--color-warning);
    background: var(--color-warning-bg);
    border: 1px solid color-mix(in srgb, var(--color-warning) 30%, transparent);
  }
}

/* ========== 下半详情 ========== */
.ldg-detail {
  flex: 0 0 45%;
  min-height: 230px;
  display: flex;
  flex-direction: column;
  padding: 12px 22px 14px;
  border-top: 1px solid var(--color-border-light);
  background: var(--color-bg-soft);
  overflow: hidden;
}

/* 概览条：当前记录的身份与关键标签 */
.ldg-detail-head {
  flex: 0 0 auto;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 10px 14px;
  border: 1px solid var(--color-border-light);
  border-radius: 10px;
  background: var(--color-bg-card);
  box-shadow: var(--shadow-card);
  overflow: hidden;

  /* 左侧主题渐变标识 */
  &::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 3px;
    background: linear-gradient(180deg, var(--color-primary-light), var(--color-primary));
  }
}

.ldg-detail-title {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.ldg-detail-no {
  flex: 0 0 auto;
  min-width: 36px;
  height: 26px;
  padding: 0 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 13px;
  background: linear-gradient(135deg, var(--color-primary-light), var(--color-primary));
  color: var(--color-on-primary);
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  box-shadow: var(--shadow-hover);
}

.ldg-detail-title-main {
  min-width: 0;

  h3 {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
    line-height: 1.35;
    letter-spacing: 0.2px;
    color: var(--color-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  p {
    margin: 3px 0 0;
    font-size: 11.5px;
    line-height: 1.3;
    color: var(--color-text-muted);
  }
}

.ldg-detail-meta {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.ldg-chip {
  display: inline-block;
  padding: 3px 10px;
  border: 1px solid var(--color-border-light);
  border-radius: 12px;
  background: var(--color-bg-soft);
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.4;
  white-space: nowrap;
}

/* 主体：三栏等宽卡片，避免单栏被拉高产生大片留白 */
.ldg-detail-body {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  align-items: stretch;
  gap: 12px;
  padding-top: 12px;
}

.ldg-detail-col {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 10px 12px;
  border: 1px solid var(--color-border-light);
  border-radius: 12px;
  background: var(--color-bg-card);
  box-shadow: var(--shadow-card);
  overflow: hidden;
}

.ldg-photo {
  flex: 0 0 24%;
}

.ldg-archive {
  flex: 1 1 38%;
}

.ldg-exam-col {
  flex: 1 1 38%;
}

.ldg-block-head {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 7px;
  padding-bottom: 9px;
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: 0.2px;
  color: var(--color-text-primary);
}

.ldg-count {
  margin-left: auto;
  padding: 2px 8px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  color: var(--color-primary-emphasis);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.ldg-bar {
  width: 3px;
  height: 14px;
  border-radius: 2px;
  background: linear-gradient(180deg, var(--color-primary-light), var(--color-primary));
}

/* 现场照片：主图 + 缩略图条，最多 5 张也能完整铺满栏高 */
.ldg-photo-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}

.ldg-photo-grid {
  width: 100%;
  height: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  gap: 8px;

  /* 2~5 张：首图为主图占满上方，其余排成 4 格缩略图条 */
  &.has-thumbs {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    grid-template-rows: minmax(0, 1fr) 50px;
  }
}

.ldg-photo-card {
  position: relative;
  min-width: 0;
  border: 1px solid var(--color-border-light);
  border-radius: 10px;
  background: var(--color-bg-soft);
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.16s, border-color 0.16s, box-shadow 0.16s, background 0.16s;

  &.is-hero {
    grid-column: 1 / -1;
    grid-row: 1;
  }

  &.is-thumb {
    grid-row: 2;
    height: 50px;
    border-radius: 7px;
  }

  &:hover {
    transform: translateY(-2px);
    border-color: var(--color-primary-light);
    box-shadow: var(--shadow-hover);
  }

  /* 悬停提示条，主题实心底 + 前景令牌，保证四主题可读 */
  &::after {
    content: '点击放大';
    position: absolute;
    inset: auto 0 0;
    padding: 4px 0;
    background: color-mix(in srgb, var(--color-primary) 88%, transparent);
    color: var(--color-on-primary);
    font-size: 11px;
    line-height: 1.4;
    text-align: center;
    opacity: 0;
    transform: translateY(100%);
    transition: opacity 0.18s, transform 0.18s;
  }

  &:hover::after {
    opacity: 1;
    transform: translateY(0);
  }

  &.is-active {
    background: var(--color-warning-bg);
    border-color: var(--color-primary);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 18%, transparent);
  }

  :deep(.sc-image) {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border-radius: 0;
    background: transparent;
  }
}

.ldg-photo-hint {
  flex: 0 0 auto;
  margin-top: 8px;
  padding-top: 7px;
  border-top: 1px dashed var(--color-border-light);
  font-size: 11px;
  line-height: 1.3;
  text-align: center;
  letter-spacing: 0.3px;
  color: var(--color-text-muted);
}

.ldg-none {
  grid-column: 1 / -1;
  padding: 20px 0;
  text-align: center;
  font-size: 12px;
  color: var(--color-text-muted);

  &--flat {
    grid-column: auto;
    padding: 12px 0;
  }
}

/* 培训档案：两列三行铺满栏高，避免底部留白 */
.ldg-info-grid {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-rows: minmax(0, 1fr);
  gap: 8px;
}

.ldg-info-cell {
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 7px 11px;
  border: 1px solid var(--color-border-light);
  border-radius: 8px;
  background: var(--color-bg-soft);
  transition: border-color 0.16s, background 0.16s;

  &:hover {
    border-color: color-mix(in srgb, var(--color-primary) 30%, transparent);
    background: var(--color-bg-hover);
  }
}

.ldg-info-label {
  display: block;
  font-size: 10.5px;
  line-height: 1.3;
  letter-spacing: 0.4px;
  color: var(--color-text-muted);
}

.ldg-info-value {
  display: block;
  margin-top: 4px;
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.45;
  color: var(--color-text-primary);
  word-break: break-all;

  &.is-warn {
    color: var(--color-warning);
    font-weight: 700;
  }
}

/* 考核结果：环形合格率 + 三数卡 + 底部标签，整体垂直居中 */
.ldg-exam-card {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 10px;
}

.ldg-exam-main {
  display: flex;
  align-items: center;
  gap: 14px;
}

.ldg-rate {
  --ring-color: var(--color-info);
  flex: 0 0 auto;

  &.is-ok {
    --ring-color: var(--color-success);
  }

  &.is-warn {
    --ring-color: var(--color-warning);
  }
}

.ldg-rate-ring {
  position: relative;
  width: 88px;
  height: 88px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: conic-gradient(var(--ring-color) var(--rate), color-mix(in srgb, var(--ring-color) 16%, transparent) 0);
  box-shadow: 0 0 18px color-mix(in srgb, var(--ring-color) 18%, transparent);
}

.ldg-rate-ring-inner {
  position: absolute;
  inset: 7px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--color-bg-card);
  box-shadow: var(--shadow-card);
}

.ldg-rate-value {
  font-size: 21px;
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--ring-color);

  small {
    margin-left: 1px;
    font-size: 11px;
    font-weight: 600;
  }
}

.ldg-rate-label {
  margin-top: 3px;
  font-size: 10.5px;
  letter-spacing: 0.3px;
  color: var(--color-text-muted);
}

.ldg-exam-nums {
  flex: 1 1 auto;
  min-width: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.ldg-num {
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 8px 4px;
  border-radius: 9px;
  background: var(--color-bg-soft);
  border: 1px solid var(--color-border-light);
  border-top: 2px solid var(--color-info);
  transition: transform 0.16s, box-shadow 0.16s;

  &:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow-card);
  }

  span {
    font-size: 10.5px;
    letter-spacing: 0.2px;
    color: var(--color-text-muted);
    white-space: nowrap;
  }

  b {
    margin-top: 4px;
    font-size: 20px;
    font-weight: 700;
    line-height: 1.1;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }

  &.is-warn {
    border-top-color: var(--color-warning);

    b {
      color: var(--color-warning);
    }
  }
}

.ldg-exam-foot {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding-top: 9px;
  border-top: 1px dashed var(--color-border-light);
}

.ldg-exam-foot .ldg-assess {
  margin-right: auto;
}

.ldg-tag {
  padding: 3px 12px;
  border: 1px solid transparent;
  border-radius: 12px;
  font-size: 12px;
  line-height: 1.5;
  transition: filter 0.16s;

  &:hover {
    filter: brightness(0.96);
  }

  &.tone-0 {
    color: var(--color-info);
    background: var(--color-info-bg);
    border-color: color-mix(in srgb, var(--color-info) 25%, transparent);
  }

  &.tone-2 {
    color: var(--color-success);
    background: var(--color-success-bg);
    border-color: color-mix(in srgb, var(--color-success) 25%, transparent);
  }
}

/* ========== 底部 ========== */
.ldg-foot {
  flex: 0 0 auto;
  height: 42px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 24px;
  border-top: 1px solid var(--color-border-light);
  background: var(--color-bg-soft);
  font-size: 12px;
  color: var(--color-text-muted);
}

.ldg-tips {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.ldg-tip-sep {
  display: inline-block;
  width: 1px;
  height: 12px;
  margin: 0 4px;
  background: var(--color-border);
}

.ldg-key {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 19px;
  padding: 0 5px;
  border: 1px solid var(--color-border);
  border-bottom-width: 2px;
  border-radius: 4px;
  background: var(--color-bg-card);
  color: var(--color-text-primary);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
}

.ldg-page {
  flex: 0 0 auto;
  min-width: 62px;
  padding: 3px 10px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 20%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-primary) 10%, transparent);
  color: var(--color-primary-emphasis);
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-align: center;
}

/* ========== 过渡 ========== */
.ldg-fade-enter-active,
.ldg-fade-leave-active {
  transition: opacity 0.24s ease;
}

.ldg-fade-enter-active .ldg-panel,
.ldg-fade-leave-active .ldg-panel {
  transition: transform 0.24s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.24s ease;
}

.ldg-fade-enter-from,
.ldg-fade-leave-to {
  opacity: 0;

  .ldg-panel {
    transform: translateY(14px) scale(0.985);
    opacity: 0;
  }
}
</style>

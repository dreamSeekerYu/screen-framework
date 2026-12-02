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
                共 {{ list.length }} 条记录·上半为主表，下半展示选中记录的档案概览、现场照片与考核结果
              </p>
            </div>
            <div class="ldg-head-actions">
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
                  <td><span class="ldg-ws">{{ r.workshop }}</span></td>
                  <td class="is-left" :title="r.topic">{{ r.topic || '—' }}</td>
                  <td>{{ r.trainer || '—' }}</td>
                  <td>{{ r.dateLabel || '—' }}</td>
                  <td>{{ r.traineeCount }}</td>
                  <td>{{ r.examCount }}</td>
                  <td :class="{ 'is-fail': r.passCount < r.examCount }">{{ r.passCount }}</td>
                  <td><span class="ldg-assess">{{ r.assess || '—' }}</span></td>
                  <td>
                    <span class="ldg-status" :class="r.status === '已完成' ? 'is-done' : 'is-doing'">
                      {{ r.status || '—' }}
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
                  <h3 :title="current.topic">{{ current.topic || '—' }}</h3>
                  <p>{{ current.monthLabel }} · {{ current.weekLabel }}</p>
                </div>
              </div>
              <div class="ldg-detail-meta">
                <span class="ldg-ws">{{ current.workshop || '—' }}</span>
                <span class="ldg-chip">{{ current.trainer || '培训人未填' }}</span>
                <span class="ldg-status" :class="current.status === '已完成' ? 'is-done' : 'is-doing'">
                  {{ current.status || '—' }}
                </span>
              </div>
            </div>

            <!-- 主体：左侧现场照片，右侧档案与考核 -->
            <div class="ldg-detail-body">
              <section class="ldg-photo">
                <div class="ldg-block-head">
                  <span class="ldg-bar"></span>培训现场照片
                  <span class="ldg-count">{{ current.images.length }} 张</span>
                </div>
                <div class="ldg-photo-scroll">
                  <div class="ldg-photo-grid">
                    <div
                      v-for="(img, i) in current.images"
                      :key="`img${i}`"
                      class="ldg-photo-card"
                      :class="{ 'is-active': activeImg === i }"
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
              </section>

              <div class="ldg-info-stack">
                <!-- 基本信息 -->
                <section class="ldg-block ldg-block--info">
                  <div class="ldg-block-head"><span class="ldg-bar"></span>基本信息</div>
                  <div v-if="infoCells.length" class="ldg-info-grid">
                    <div v-for="c in infoCells" :key="c.label" class="ldg-info-cell">
                      <span class="ldg-info-label">{{ c.label }}</span>
                      <span class="ldg-info-value" :class="{ 'is-warn': c.warn }">{{ c.value }}</span>
                    </div>
                  </div>
                  <div v-else class="ldg-none ldg-none--flat">暂无基本信息</div>
                </section>

                <!-- 考核结果 -->
                <section class="ldg-block ldg-block--exam">
                  <div class="ldg-block-head"><span class="ldg-bar"></span>考核结果</div>
                  <div class="ldg-exam">
                    <div class="ldg-rate" :class="passRate(current) < 100 ? 'is-warn' : 'is-ok'">
                      <div class="ldg-rate-value">{{ passRate(current) }}<small>%</small></div>
                      <div class="ldg-rate-label">合格率</div>
                    </div>
                    <div class="ldg-exam-nums">
                      <div class="ldg-num">
                        <span>培训人数</span>
                        <b>{{ current.traineeCount }}</b>
                        <!-- <em>人</em> -->
                      </div>
                      <div class="ldg-num">
                        <span>考核人数</span>
                        <b>{{ current.examCount }}</b>
                        <!-- <em>人</em> -->
                      </div>
                      <div class="ldg-num" :class="{ 'is-warn': current.passCount < current.examCount }">
                        <span>合格人数</span>
                        <b>{{ current.passCount }}</b>
                        <!-- <em>人</em> -->
                      </div>
                    </div>
                  </div>
                  <div class="ldg-exam-foot">
                    <span class="ldg-assess">考核方式：{{ current.assess || '—' }}</span>
                    <span v-if="current.type" class="ldg-tag tone-0">{{ current.type }}</span>
                    <span v-if="current.archive" class="ldg-tag tone-2">{{ current.archive }}</span>
                  </div>
                </section>
              </div>
            </div>
          </div>

          <!-- 底部提示 -->
          <div class="ldg-foot">
            <span>提示：点击表格行切换详情·上下方向键翻行·Esc 返回大屏·点击图片放大查看</span>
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
import { previewImage } from '@/utils/imagePreview.js'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  /** parseTraining() 解析出的记录（周期筛选后的明细） */
  records: { type: Array, default: () => [] },
  workshops: { type: Array, default: () => [] },
  title: { type: String, default: '培训明细台账' },
})
const emit = defineEmits(['update:modelValue'])

const activeWorkshop = ref('')
const activeIndex = ref(0)
const activeImg = ref(-1)
const tableWrapRef = ref(null)

/** 车间筛选项：优先用解析器给出的车间列表，缺失时从数据动态收集 */
const workshopList = computed(() => {
  if (props.workshops?.length) return [...props.workshops]
  return Array.from(new Set(props.records.map(r => r.workshop).filter(Boolean))).sort()
})

/** 主表数据：按车间筛选 */
const list = computed(() =>
  props.records.filter(r => !activeWorkshop.value || r.workshop === activeWorkshop.value)
)

const current = computed(() => list.value[activeIndex.value] || null)

const infoCells = computed(() => {
  const r = current.value
  if (!r) return []
  return [
    { label: '培训对象', value: r.audience },
    { label: '培训日期', value: r.dateLabel },
    { label: '统计周期', value: r.monthLabel ? `${r.monthLabel} · ${r.weekLabel}` : r.weekLabel },
    { label: '培训类型', value: r.type, warn: true },
    { label: '存档情况', value: r.archive },
    { label: '存档人', value: r.archiver },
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

watch(() => props.modelValue, (v) => {
  if (v) {
    activeWorkshop.value = ''
    activeIndex.value = 0
    activeImg.value = -1
    document.body.style.overflow = 'hidden'
    scrollActiveIntoView()
  } else {
    document.body.style.overflow = ''
  }
})

function onKeydown(e) {
  if (!props.modelValue) return
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    move(1)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    move(-1)
  } else if (e.key === 'Escape') {
    // 大图预览打开时，Esc 先交给预览关闭
    if (document.querySelector('.ui-preview-mask')) return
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
.ldg-mask {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: var(--overlay-bg);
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
  border-radius: 12px;
  box-shadow: 0 12px 48px rgba(0, 0, 0, 0.25), 0 4px 12px rgba(0, 0, 0, 0.12);
  border: 1px solid var(--color-border-light);
}

/* ========== 头部 ========== */
.ldg-head {
  flex: 0 0 auto;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 22px 12px;
}

.ldg-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  line-height: 1.25;
  color: var(--color-text-primary);
}

.ldg-sub {
  margin: 5px 0 0;
  font-size: 12px;
  line-height: 1.4;
  color: var(--color-text-muted);
}

.ldg-head-actions {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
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
}

.ldg-back {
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

  &:hover {
    background: var(--color-primary-dark);
  }
}

/* ========== 主表 ========== */
.ldg-table-wrap {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
}

.ldg-table {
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
    font-variant-numeric: tabular-nums;
  }

  td.is-fail {
    color: var(--color-danger);
    font-weight: 700;
  }

  tbody tr {
    cursor: pointer;
    transition: background 0.15s;

    &:hover td {
      background: var(--color-bg-hover);
    }

    &.is-active td {
      background: color-mix(in srgb, var(--color-primary) 10%, transparent);

      &.is-idx {
        box-shadow: inset 3px 0 0 var(--color-primary);
        color: var(--color-primary);
      }
    }
  }
}

.ldg-ws {
  display: inline-block;
  padding: 2px 9px;
  border-radius: 10px;
  font-size: 12px;
  color: var(--color-on-primary);
  background: var(--color-primary);
}

.ldg-assess {
  display: inline-block;
  padding: 2px 9px;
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

/* ========== 下半详情 ========== */
.ldg-detail {
  flex: 0 0 45%;
  min-height: 230px;
  display: flex;
  flex-direction: column;
  padding: 12px 22px;
  border-top: 1px solid var(--color-border-light);
  background: var(--color-bg-soft);
  overflow: hidden;
}

/* 概览条：当前记录的身份与关键标签 */
.ldg-detail-head {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--color-border-light);
}

.ldg-detail-title {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.ldg-detail-no {
  flex: 0 0 auto;
  min-width: 34px;
  height: 26px;
  padding: 0 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 13px;
  background: var(--color-primary);
  color: var(--color-on-primary);
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.ldg-detail-title-main {
  min-width: 0;

  h3 {
    margin: 0;
    font-size: 15px;
    font-weight: 700;
    line-height: 1.35;
    color: var(--color-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  p {
    margin: 2px 0 0;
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
  background: var(--color-bg-card);
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.4;
  white-space: nowrap;
}

/* 主体：左侧照片，右侧档案 + 考核 */
.ldg-detail-body {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  align-items: stretch;
  gap: 18px;
  padding-top: 12px;
}

.ldg-photo {
  flex: 0 0 34%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding-right: 18px;
  border-right: 1px solid var(--color-border-light);
  overflow: hidden;
}

.ldg-info-stack {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow: hidden;
}

.ldg-block {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;

  &--info {
    flex: 0 0 auto;
  }

  &--exam {
    flex: 1 1 auto;
  }
}

.ldg-block-head {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 7px;
  padding-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary);
}

.ldg-count {
  margin-left: auto;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--color-text-muted);
}

.ldg-bar {
  width: 3px;
  height: 14px;
  border-radius: 2px;
  background: var(--color-primary);
}

/* 现场照片 */
.ldg-photo-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
}

.ldg-photo-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  align-content: start;
}

.ldg-photo-card {
  position: relative;
  height: 104px;
  border: 1.5px solid transparent;
  border-radius: 10px;
  background: var(--color-bg-card);
  overflow: hidden;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;

  &.is-active {
    background: var(--color-warning-bg);
    border-color: var(--color-primary);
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

/* 基本信息 */
.ldg-info-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding: 11px 12px;
  border: 1px solid var(--color-border-light);
  border-radius: 10px;
  background: var(--color-bg-card);
}

.ldg-info-cell {
  min-width: 0;
  padding: 6px 9px;
  border-radius: 6px;
  background: var(--color-bg-soft);
}

.ldg-info-label {
  display: block;
  font-size: 11px;
  line-height: 1.3;
  color: var(--color-text-muted);
}

.ldg-info-value {
  display: block;
  margin-top: 3px;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--color-text-primary);
  word-break: break-all;

  &.is-warn {
    color: var(--color-warning);
    font-weight: 600;
  }
}

@media (max-width: 1500px) {
  .ldg-info-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

/* 考核结果 */
.ldg-exam {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  gap: 14px;
  padding: 11px 12px;
  border: 1px solid color-mix(in srgb, var(--color-info) 25%, transparent);
  border-radius: 10px;
  background: var(--color-info-bg);
}

.ldg-rate {
  flex: 0 0 132px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border-right: 1px solid var(--color-border-light);

  &.is-ok .ldg-rate-value {
    color: var(--color-success);
  }

  &.is-warn .ldg-rate-value {
    color: var(--color-warning);
  }
}

.ldg-rate-value {
  font-size: 30px;
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;

  small {
    margin-left: 2px;
    font-size: 14px;
    font-weight: 600;
  }
}

.ldg-rate-label {
  margin-top: 6px;
  font-size: 11.5px;
  color: var(--color-text-secondary);
}

.ldg-exam-nums {
  flex: 1 1 auto;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  align-content: center;
}

.ldg-num {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 0;
  padding: 8px 6px;
  border-radius: 8px;
  background: var(--color-bg-card);
  border-left: 3px solid var(--color-info);

  span {
    font-size: 11px;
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

  em {
    margin-top: 2px;
    font-size: 11px;
    font-style: normal;
    color: var(--color-text-muted);
  }

  &.is-warn {
    border-left-color: var(--color-warning);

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
  padding-top: 10px;
}

.ldg-tag {
  padding: 3px 12px;
  border-radius: 12px;
  font-size: 12px;
  line-height: 1.5;

  &.tone-0 {
    color: var(--color-info);
    background: var(--color-info-bg);
  }

  &.tone-2 {
    color: var(--color-success);
    background: var(--color-success-bg);
  }
}

/* ========== 底部 ========== */
.ldg-foot {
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

.ldg-page {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary);
  font-variant-numeric: tabular-nums;
}

/* ========== 过渡 ========== */
.ldg-fade-enter-active,
.ldg-fade-leave-active {
  transition: opacity 0.2s ease;
}

.ldg-fade-enter-from,
.ldg-fade-leave-to {
  opacity: 0;
}
</style>

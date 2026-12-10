<template>
  <div class="pt-screen">
    <ScreenHeader title="专题展示" subtitle="">
      <template #right>
        <div class="pt-toolbar">
          <label class="pt-auto">
            <input type="checkbox" v-model="autoPlay" @change="resetTimer" />
            <span>自动轮播</span>
          </label>
          <span class="pt-toolbar-label">停留</span>
          <PeriodSelect v-model="intervalSec" :options="intervalOptions" :show-all="false"
                        title="每页停留秒数" @update:model-value="resetTimer" />
          <button class="pt-present-btn" @click="openPresent" title="全屏放映 (F)" :disabled="!currentSlide">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
              <path d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 2v10h14V7H5zm3 2h8v2H8V9zm0 4h6v2H8v-2z" />
            </svg>
            <span>全屏放映</span>
          </button>
          <StatusTag type="info" effect="light" size="small" :text="`${decks.length} 个专题`" round />
        </div>
      </template>
    </ScreenHeader>

    <div v-if="loading" class="pt-state">数据加载中…</div>
    <div v-else-if="error" class="pt-state pt-state--err">加载失败：{{ error }}</div>
    <div v-else-if="!decks.length" class="pt-state pt-state--empty">
      <div class="pt-empty-icon">📽</div>
      <div class="pt-empty-title">暂无 PPT 专题</div>
      <div class="pt-empty-desc">把 .ppt / .pptx 文件放到共享目录，运行「数据转换+查看效果.bat」后自动展示</div>
    </div>
    <template v-else>
      <div class="pt-body">
        <!-- 左侧：专题列表（tab 切换） -->
        <ScreenCard class="pt-list-card" :show-corners="false">
          <template #title><div class="pt-card-title">专题列表</div></template>
          <template #subTitle><div class="pt-card-sub">来源：ppt/ 目录 · bat 自动拉取</div></template>
          <div class="pt-list">
            <button v-for="(d, i) in decks" :key="d.id" class="pt-list-item"
                    :class="{ active: i === deckIdx }" @click="selectDeck(i)">
              <span class="pt-list-no">{{ String(i + 1).padStart(2, '0') }}</span>
              <span class="pt-list-info">
                <span class="pt-list-name" :title="d.name">{{ d.name }}</span>
                <span class="pt-list-meta">{{ d.exported }} 页 · {{ d.file }}</span>
              </span>
              <span v-if="i === deckIdx" class="pt-list-playing" title="正在展示">
                <i></i><i></i><i></i>
              </span>
            </button>
          </div>
          <div class="pt-list-foot">
            <span class="pt-kbd">←</span><span class="pt-kbd">↑</span> 上一页
            <span class="pt-sep">·</span>
            <span class="pt-kbd">→</span><span class="pt-kbd">↓</span> 下一页
            <span class="pt-sep">·</span>
            <span class="pt-kbd">F</span> 放映
          </div>
        </ScreenCard>

        <!-- 右侧：当前专题幻灯片 -->
        <ScreenCard class="pt-stage-card" :show-corners="false">
          <template #title><div class="pt-card-title">{{ currentDeck?.name || '专题展示' }}</div></template>
          <template #subTitle>
            <div class="pt-card-sub">
              生成于 {{ manifest.generatedAt }} · 引擎 {{ manifest.engine || '—' }} ·
              第 {{ slideIdx + 1 }} / {{ currentDeck?.slides?.length || 0 }} 页
            </div>
          </template>
          <template #extra>
            <div class="pt-nav">
              <button class="pt-nav-btn" @click="goSlide(-1)" title="上一页 (← / ↑)">‹</button>
              <button class="pt-nav-btn" @click="goSlide(1)" title="下一页 (→ / ↓)">›</button>
              <button class="pt-nav-btn pt-nav-btn--up" @click="goSlide(-1)" title="上一页 (↑)">↑</button>
              <button class="pt-nav-btn pt-nav-btn--up" @click="goSlide(1)" title="下一页 (↓)">↓</button>
              <button class="pt-nav-btn pt-nav-btn--present" @click="openPresent" title="全屏放映 (F)" :disabled="!currentSlide">⛶</button>
            </div>
          </template>

          <div class="pt-stage-inner">
            <div class="pt-slide-wrap" @wheel.prevent="onWheel" @mousemove="hovering = true" @mouseleave="hovering = false">
              <Transition :name="slideTransition" mode="out-in">
                <img v-if="currentSlide" :key="currentDeck.id + '|' + currentSlide.src" :src="slideUrl(currentSlide.src)" class="pt-slide" alt="幻灯片" />
                <div v-else key="empty" class="pt-slide-empty">当前专题无可展示的幻灯片</div>
              </Transition>
              <div v-if="autoPlay && currentDeck?.slides?.length > 1" class="pt-progress">
                <div class="pt-progress-fill" :style="{ width: progressPercent + '%' }"></div>
              </div>
              <template v-if="currentSlide">
                <button class="pt-click-zone pt-click-zone--left" @click="goSlide(-1)" title="上一页"><span>‹</span></button>
                <button class="pt-click-zone pt-click-zone--right" @click="goSlide(1)" title="下一页"><span>›</span></button>
              </template>
            </div>
            <div class="pt-thumbs" ref="thumbsEl">
              <button v-for="s in currentDeck?.slides || []" :key="s.n" class="pt-thumb"
                      :class="{ active: s.n === slideIdx + 1 }" @click="selectSlide(s.n - 1)"
                      :title="`第 ${s.n} 页`">
                <img :src="slideUrl(s.src)" :alt="`第 ${s.n} 页`" />
                <span class="pt-thumb-no">{{ s.n }}</span>
              </button>
            </div>
          </div>
        </ScreenCard>
      </div>
    </template>

    <!-- 全屏放映：Teleport 到 body，仅展示幻灯片 -->
    <Teleport to="body">
      <Transition name="pt-present-fade">
        <div v-if="presenting" ref="presentStage" class="pt-present"
             @wheel.prevent="onWheel" @mousemove="showControls">
          <Transition :name="slideTransition" mode="out-in">
            <img v-if="currentSlide" :key="'present|' + currentDeck.id + '|' + currentSlide.src"
                 :src="slideUrl(currentSlide.src)" class="pt-present-img" alt="幻灯片" />
          </Transition>

          <button class="pt-present-zone pt-present-zone--left" @click="goSlide(-1)" title="上一页 (← / ↑)">
            <span class="pt-present-arrow">‹</span>
          </button>
          <button class="pt-present-zone pt-present-zone--right" @click="goSlide(1)" title="下一页 (→ / ↓)">
            <span class="pt-present-arrow">›</span>
          </button>

          <div class="pt-present-ui" :class="{ 'is-hidden': !controlsVisible }">
            <div class="pt-present-head">
              <div class="pt-present-title">{{ currentDeck?.name || '专题展示' }}</div>
              <div class="pt-present-meta">
                <span class="pt-present-count">{{ slideIdx + 1 }} / {{ currentDeck?.slides?.length || 0 }}</span>
                <button class="pt-present-exit" @click="closePresent" title="退出放映 (Esc)">退出放映 <span class="pt-kbd">Esc</span></button>
              </div>
            </div>
            <div class="pt-present-controls">
              <button class="pt-present-ctrl" @click="prevDeck" title="上一个专题">⏮</button>
              <button class="pt-present-ctrl" @click="goSlide(-1)" title="上一页">‹</button>
              <span class="pt-present-dots">
                <i v-for="s in currentDeck?.slides || []" :key="s.n" :class="{ on: s.n === slideIdx + 1 }"></i>
              </span>
              <button class="pt-present-ctrl" @click="goSlide(1)" title="下一页">›</button>
              <button class="pt-present-ctrl" @click="nextDeck" title="下一个专题">⏭</button>
            </div>
            <div v-if="autoPlay" class="pt-present-progress"><div :style="{ width: progressPercent + '%' }"></div></div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, nextTick, onMounted, onBeforeUnmount, watch } from 'vue'
import ScreenHeader from '@/components/layout/ScreenHeader.vue'
import ScreenCard from '@/components/common/ScreenCard.vue'
import StatusTag from '@/components/common/StatusTag.vue'
import PeriodSelect from '@/components/common/PeriodSelect.vue'
import { useFullscreen } from '@/composables/useFullscreen'
import { loadData } from '@/utils/dataLoader.js'

const BASE = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')

const loading = ref(true)
const error = ref('')
const manifest = ref({ generatedAt: '—', decks: [] })
const decks = computed(() => manifest.value.decks || [])
const deckIdx = ref(0)
const slideIdx = ref(0)
const autoPlay = ref(false)
const intervalSec = ref(8)
const intervalOptions = [
  { value: 5, label: '5 秒/页' },
  { value: 8, label: '8 秒/页' },
  { value: 12, label: '12 秒/页' },
  { value: 20, label: '20 秒/页' },
]

const currentDeck = computed(() => decks.value[deckIdx.value] || null)
const currentSlide = computed(() => currentDeck.value?.slides?.[slideIdx.value] || null)
const progressPercent = ref(0)
const slideTransition = ref('pt-next')
const hovering = ref(false)
const thumbsEl = ref(null)

/** 图片 URL：BASE + 路径，中文目录名逐段编码 */
function slideUrl(src) {
  if (!src) return ''
  return BASE + '/' + src.split('/').map(encodeURIComponent).join('/')
}

function setTransition(name) { slideTransition.value = name }

function selectDeck(i) {
  if (i === deckIdx.value) return
  setTransition(i > deckIdx.value ? 'pt-next' : 'pt-prev')
  deckIdx.value = i
  slideIdx.value = 0
  resetTimer()
  scrollThumbIntoView()
}

function selectSlide(i) {
  if (i === slideIdx.value) return
  setTransition(i > slideIdx.value ? 'pt-next' : 'pt-prev')
  slideIdx.value = i
  resetTimer()
  scrollThumbIntoView()
}

function scrollThumbIntoView() {
  nextTick(() => {
    const el = thumbsEl.value?.querySelector('.pt-thumb.active')
    el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
  })
}

/** dir: 1 下一页 / -1 上一页；跨专题时自动顺延 */
function move(dir) {
  if (!currentDeck.value?.slides?.length) return
  const len = currentDeck.value.slides.length
  if (dir > 0) {
    if (slideIdx.value < len - 1) {
      slideIdx.value++
    } else if (decks.value.length > 1) {
      setTransition('pt-next')
      deckIdx.value = (deckIdx.value + 1) % decks.value.length
      slideIdx.value = 0
    } else {
      slideIdx.value = 0
    }
  } else {
    if (slideIdx.value > 0) {
      slideIdx.value--
    } else if (decks.value.length > 1) {
      setTransition('pt-prev')
      deckIdx.value = (deckIdx.value - 1 + decks.value.length) % decks.value.length
      slideIdx.value = (currentDeck.value?.slides?.length || 1) - 1
    } else {
      slideIdx.value = len - 1
    }
  }
  progressPercent.value = 0
  scrollThumbIntoView()
}

/** 手动翻页：带方向过渡并重置轮播计时 */
function goSlide(dir) {
  setTransition(dir > 0 ? 'pt-next' : 'pt-prev')
  move(dir)
  resetTimer()
}

function prevDeck() {
  if (decks.value.length < 2) return
  setTransition('pt-prev')
  selectDeck((deckIdx.value - 1 + decks.value.length) % decks.value.length)
}
function nextDeck() {
  if (decks.value.length < 2) return
  setTransition('pt-next')
  selectDeck((deckIdx.value + 1) % decks.value.length)
}

let timer = null
let ticker = null

function resetTimer() {
  if (timer) { clearInterval(timer); timer = null }
  progressPercent.value = 0
  if (autoPlay.value && decks.value.length) {
    timer = setInterval(() => {
      setTransition('pt-next')
      move(1)
    }, intervalSec.value * 1000)
  }
}

/** 进度条每 100ms 更新，视觉反馈当前页停留进度 */
function startTicker() {
  ticker = setInterval(() => {
    if (!autoPlay.value) return
    const span = intervalSec.value * 1000
    const step = 100 / span * 100
    progressPercent.value = Math.min(100, progressPercent.value + step)
  }, 100)
}

// ---------- 全屏放映 ----------
const presentStage = ref(null)
const presenting = ref(false)
const controlsVisible = ref(true)
let hideTimer = null
const { exitFullscreen } = useFullscreen(() => presentStage.value)

function showControls() {
  controlsVisible.value = true
  if (hideTimer) clearTimeout(hideTimer)
  hideTimer = setTimeout(() => { controlsVisible.value = false }, 2600)
}

async function openPresent() {
  if (!currentSlide.value) return
  presenting.value = true
  showControls()
  await nextTick()
  try {
    if (!document.fullscreenElement) await presentStage.value?.requestFullscreen?.()
  } catch (e) {
    // 浏览器拒绝时降级为覆盖全视口的影院模式
    console.warn('放映全屏请求未获允许，使用影院模式', e)
  }
}

async function closePresent() {
  presenting.value = false
  if (hideTimer) { clearTimeout(hideTimer); hideTimer = null }
  try { await exitFullscreen() } catch { /* 忽略 */ }
  resetTimer()
}

watch(presenting, v => { if (v) showControls() })

let lastWheel = 0
function onWheel(e) {
  const now = Date.now()
  if (now - lastWheel < 350) return
  lastWheel = now
  goSlide(e.deltaY > 0 ? 1 : -1)
}

function onKey(e) {
  const tag = e.target?.tagName
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) return

  if (e.key === 'Escape') {
    if (presenting.value) { closePresent(); e.preventDefault() }
    return
  }
  switch (e.key) {
    case 'ArrowRight':
    case 'ArrowDown':
    case 'PageDown':
    case ' ':
      goSlide(1); e.preventDefault(); break
    case 'ArrowLeft':
    case 'ArrowUp':
    case 'PageUp':
      goSlide(-1); e.preventDefault(); break
    case 'Home':
      selectSlide(0); e.preventDefault(); break
    case 'End':
      selectSlide((currentDeck.value?.slides?.length || 1) - 1); e.preventDefault(); break
    case 'f':
    case 'F':
      presenting.value ? closePresent() : openPresent(); e.preventDefault(); break
  }
}

onMounted(async () => {
  try {
    manifest.value = await loadData('ppt-manifest.json')
    if (decks.value.length) {
      deckIdx.value = 0
      slideIdx.value = 0
    }
  } catch (e) {
    error.value = e.message || String(e)
  } finally {
    loading.value = false
    resetTimer()
    startTicker()
    window.addEventListener('keydown', onKey)
  }
})

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
  if (ticker) clearInterval(ticker)
  if (hideTimer) clearTimeout(hideTimer)
  window.removeEventListener('keydown', onKey)
})
</script>

<style scoped lang="scss">
.pt-screen { width: 100%; height: 100%; display: flex; flex-direction: column; overflow: hidden; padding: 0 var(--screen-gutter, 24px) var(--screen-bottom-space, 12px); }

.pt-toolbar {
  display: flex; align-items: center; gap: 10px;
  padding: 4px 6px 4px 12px;
  background: var(--color-bg-soft);
  border: 1px solid var(--color-border-light);
  border-radius: 20px;
}
.pt-toolbar-label { font-size: 12px; font-weight: 600; color: var(--color-text-secondary); white-space: nowrap; }
.pt-auto { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--color-text-secondary); cursor: pointer; user-select: none; }
.pt-auto input { accent-color: var(--color-primary); width: 15px; height: 15px; cursor: pointer; }
.pt-present-btn {
  display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px;
  font-size: 13px; cursor: pointer; color: var(--color-on-primary);
  background: var(--color-primary); border: 1px solid var(--color-primary); border-radius: 6px;
  transition: background 0.18s ease, transform 0.18s ease;
  &:hover:not(:disabled) { background: var(--color-primary-dark); transform: translateY(-1px); }
  &:disabled { opacity: 0.5; cursor: not-allowed; }
}

.pt-state {
  flex: 1; display: flex; align-items: center; justify-content: center;
  font-size: 20px; color: var(--color-text-secondary);
  &--err { color: var(--color-danger); }
  &--empty { flex-direction: column; gap: 10px; }
}
.pt-empty-icon { font-size: 56px; opacity: 0.65; }
.pt-empty-title { font-size: 24px; font-weight: 600; color: var(--color-text-primary); }
.pt-empty-desc { font-size: 15px; color: var(--color-text-muted); }

.pt-body {
  flex: 1; min-height: 0; display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: var(--screen-section-gap, 12px); padding: 0;
}

.pt-card-title { font-size: 18px; font-weight: 600; }
.pt-card-sub { font-size: 12px; color: var(--color-text-muted); }

.pt-list-card, .pt-stage-card { overflow: hidden; }

.pt-list {
  flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 8px;
  padding-right: 2px;
}
.pt-list-item {
  position: relative; flex: 0 0 auto; display: flex; align-items: center; gap: 10px;
  width: 100%; padding: 10px 12px; text-align: left; cursor: pointer;
  background: var(--color-bg-soft); color: var(--color-text-primary);
  border: 1px solid var(--color-border-light); border-radius: 8px;
  transition: all 0.22s ease;
  &:hover { background: var(--color-bg-hover); border-color: var(--color-primary-light); transform: translateX(2px); }
  &.active { background: var(--color-bg-hover); border-color: var(--color-primary); box-shadow: inset 3px 0 0 var(--color-primary); }
}
.pt-list-no {
  flex: 0 0 30px; height: 30px; display: inline-flex; align-items: center; justify-content: center;
  font-size: 13px; font-weight: 700; color: var(--color-on-primary);
  background: var(--color-primary); border-radius: 50%;
  transition: background 0.22s ease, transform 0.22s ease;
}
.pt-list-item:not(.active) .pt-list-no { background: var(--color-border); color: var(--color-text-secondary); }
.pt-list-item.active .pt-list-no { transform: scale(1.06); }
.pt-list-info { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 3px; }
.pt-list-name { font-size: 14px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pt-list-meta { font-size: 11px; color: var(--color-text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pt-list-playing { display: inline-flex; align-items: flex-end; gap: 2px; height: 14px; flex: 0 0 auto; }
.pt-list-playing i {
  width: 3px; height: 6px; border-radius: 1px; background: var(--color-primary);
  animation: pt-eq 0.9s ease-in-out infinite alternate;
  &:nth-child(2) { animation-delay: 0.25s; height: 12px; }
  &:nth-child(3) { animation-delay: 0.5s; height: 8px; }
}
@keyframes pt-eq { from { transform: scaleY(0.5); } to { transform: scaleY(1); } }

.pt-list-foot {
  flex: 0 0 auto; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--color-border-light);
  font-size: 11px; color: var(--color-text-muted); display: flex; align-items: center; gap: 4px; flex-wrap: wrap;
}
.pt-kbd {
  display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 18px; padding: 0 4px;
  font-size: 11px; line-height: 1; color: var(--color-text-secondary);
  background: var(--color-bg-soft); border: 1px solid var(--color-border); border-radius: 4px;
}
.pt-sep { margin: 0 4px; opacity: 0.5; }

.pt-nav { display: flex; gap: 6px; }
.pt-nav-btn {
  width: 34px; height: 30px; font-size: 20px; line-height: 1; cursor: pointer;
  color: var(--color-primary); background: var(--color-bg-soft);
  border: 1px solid var(--color-border); border-radius: 6px;
  transition: all 0.18s ease;
  &:hover:not(:disabled) { background: var(--color-bg-hover); border-color: var(--color-primary); }
  &:disabled { opacity: 0.4; cursor: not-allowed; }
  &--up { font-size: 15px; }
  &--present { font-size: 18px; }
}

.pt-stage-inner { height: 100%; display: flex; flex-direction: column; gap: 10px; min-height: 0; }
.pt-slide-wrap {
  position: relative; flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center;
  background: var(--color-bg-soft); border: 1px solid var(--color-border-light); border-radius: 8px; overflow: hidden;
}
.pt-slide { max-width: 100%; max-height: 100%; object-fit: contain; display: block; }
.pt-slide-empty { font-size: 18px; color: var(--color-text-muted); }

.pt-click-zone {
  position: absolute; top: 0; bottom: 0; width: 22%; display: flex; align-items: center;
  background: transparent; border: 0; cursor: pointer; color: var(--color-primary); opacity: 0;
  transition: opacity 0.2s ease;
  span { font-size: 54px; line-height: 1; text-shadow: 0 2px 10px rgba(0, 0, 0, 0.35); }
  &--left { left: 0; justify-content: flex-start; padding-left: 12px; }
  &--right { right: 0; justify-content: flex-end; padding-right: 12px; }
  &:hover, .pt-slide-wrap:hover & { opacity: 0.75; }
}

.pt-progress { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: var(--color-border-light); z-index: 2; }
.pt-progress-fill { height: 100%; background: var(--color-primary); transition: width 0.1s linear; }

.pt-thumbs {
  flex: 0 0 auto; display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px;
  scroll-behavior: smooth;
}
.pt-thumb {
  position: relative; flex: 0 0 118px; height: 68px; padding: 0; cursor: pointer;
  background: var(--color-bg-soft); border: 2px solid transparent; border-radius: 6px; overflow: hidden;
  transition: border-color 0.18s ease, transform 0.18s ease;
  &:hover { border-color: var(--color-primary-light); transform: translateY(-2px); }
  &.active { border-color: var(--color-primary); box-shadow: 0 0 0 2px var(--color-bg-hover); }
  img { width: 100%; height: 100%; object-fit: cover; display: block; }
}
.pt-thumb-no {
  position: absolute; right: 3px; bottom: 3px; min-width: 18px; height: 18px; padding: 0 4px;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 11px; color: #fff; background: rgba(0, 0, 0, 0.6); border-radius: 4px;
}

/* 方向性切换动画：下一页从右进、上一页从左进 */
.pt-next-enter-active, .pt-next-leave-active,
.pt-prev-enter-active, .pt-prev-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.pt-next-enter-from { opacity: 0; transform: translateX(26px); }
.pt-next-leave-to { opacity: 0; transform: translateX(-26px); }
.pt-prev-enter-from { opacity: 0; transform: translateX(-26px); }
.pt-prev-leave-to { opacity: 0; transform: translateX(26px); }

/* ---------- 全屏放映（Teleport 到 body，scoped 仍生效） ---------- */
.pt-present {
  position: fixed; inset: 0; z-index: 3000; background: #05070d;
  display: flex; align-items: center; justify-content: center; overflow: hidden;
}
.pt-present-img {
  max-width: 100vw; max-height: 100vh; object-fit: contain; display: block;
  box-shadow: 0 0 80px rgba(0, 0, 0, 0.6);
}
.pt-present-zone {
  position: absolute; top: 0; bottom: 0; width: 22%; display: flex; align-items: center;
  background: transparent; border: 0; cursor: pointer; color: rgba(255, 255, 255, 0.9);
  opacity: 0; transition: opacity 0.2s ease;
  &--left { left: 0; justify-content: flex-start; padding-left: 3vw; }
  &--right { right: 0; justify-content: flex-end; padding-right: 3vw; }
  &:hover { opacity: 1; }
}
.pt-present-arrow { font-size: 72px; line-height: 1; text-shadow: 0 2px 16px rgba(0, 0, 0, 0.8); }

.pt-present-ui {
  position: absolute; inset: 0; pointer-events: none;
  transition: opacity 0.35s ease;
  &.is-hidden { opacity: 0; }
  button { pointer-events: auto; }
}
.pt-present-head {
  position: absolute; top: 0; left: 0; right: 0; padding: 22px 32px;
  display: flex; align-items: flex-start; justify-content: space-between;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.6), transparent);
  color: #fff;
}
.pt-present-title { font-size: 20px; font-weight: 600; text-shadow: 0 1px 6px rgba(0, 0, 0, 0.8); }
.pt-present-meta { display: flex; align-items: center; gap: 18px; }
.pt-present-count { font-size: 16px; font-variant-numeric: tabular-nums; opacity: 0.9; }
.pt-present-exit {
  padding: 7px 14px; font-size: 13px; color: #fff; cursor: pointer;
  background: rgba(255, 255, 255, 0.12); border: 1px solid rgba(255, 255, 255, 0.3); border-radius: 6px;
  display: inline-flex; align-items: center; gap: 8px;
  &:hover { background: rgba(255, 255, 255, 0.22); }
  .pt-kbd { color: #fff; background: rgba(0, 0, 0, 0.3); border-color: rgba(255, 255, 255, 0.3); }
}
.pt-present-controls {
  position: absolute; bottom: 26px; left: 50%; transform: translateX(-50%);
  display: flex; align-items: center; gap: 12px; padding: 10px 18px;
  background: rgba(12, 16, 26, 0.72); border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 40px;
  backdrop-filter: blur(8px);
}
.pt-present-ctrl {
  width: 40px; height: 40px; font-size: 22px; line-height: 1; cursor: pointer; color: #fff;
  background: rgba(255, 255, 255, 0.1); border: 1px solid transparent; border-radius: 50%;
  transition: background 0.18s ease, transform 0.18s ease;
  &:hover { background: rgba(255, 255, 255, 0.26); transform: scale(1.08); }
}
.pt-present-dots { display: flex; align-items: center; gap: 6px; padding: 0 6px; max-width: 34vw; overflow: hidden; }
.pt-present-dots i {
  width: 7px; height: 7px; border-radius: 50%; background: rgba(255, 255, 255, 0.35);
  transition: all 0.2s ease;
  &.on { width: 20px; border-radius: 4px; background: #fff; }
}
.pt-present-progress { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: rgba(255, 255, 255, 0.16); }
.pt-present-progress > div { height: 100%; background: #fff; transition: width 0.1s linear; }

.pt-present-fade-enter-active, .pt-present-fade-leave-active { transition: opacity 0.28s ease; }
.pt-present-fade-enter-from, .pt-present-fade-leave-to { opacity: 0; }
</style>

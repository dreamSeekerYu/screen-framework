<template>
  <button
    ref="triggerRef"
    type="button"
    class="ps-trigger"
    :class="{ 'is-open': open }"
    :title="title"
    :aria-expanded="open"
    aria-haspopup="listbox"
    data-period-select
    @click.stop="toggle"
    @keydown="onTriggerKeydown"
  >
    <span class="ps-text">{{ currentLabel }}</span>
    <svg class="ps-arrow" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
      <path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.6"
            stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </button>

  <Teleport to="body">
    <Transition name="ps-pop">
      <div
        v-if="open"
        ref="menuRef"
        class="ps-menu"
        :style="menuStyle"
        role="listbox"
        data-period-select
        @click.stop
      >
        <button
          v-for="(op, i) in optionList"
          :key="op.value"
          type="button"
          class="ps-option"
          :class="{ 'is-active': op.value === modelValue, 'is-highlight': i === highlight }"
          role="option"
          :aria-selected="op.value === modelValue"
          @click="choose(op.value)"
          @mouseenter="highlight = i"
        >
          <span>{{ op.label }}</span>
          <svg v-if="op.value === modelValue" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
            <path d="M3 8l3.5 3.5L13 5" fill="none" stroke="currentColor" stroke-width="1.8"
                  stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({
  modelValue: { type: [String, Number], default: '' },
  options: { type: Array, default: () => [] },
  allLabel: { type: String, default: '全部' },
  /** 是否在菜单中显示「全部」项；纯选项型下拉可关闭 */
  showAll: { type: Boolean, default: true },
  title: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue'])

const open = ref(false)
const highlight = ref(0)
const triggerRef = ref(null)
const menuRef = ref(null)
const menuStyle = ref({})

const optionList = computed(() => [
  ...(props.showAll ? [{ value: 'all', label: props.allLabel }] : []),
  ...props.options.map((o) => {
    if (typeof o === 'string' || typeof o === 'number') return { value: o, label: String(o) }
    // 兼容解析器常见的 { key, label } 结构，避免漏掉 value 导致默认选中显示「全部」
    return { ...o, value: o.value ?? o.key, label: o.label ?? o.key }
  }),
])
const currentLabel = computed(() =>
  optionList.value.find(o => o.value === props.modelValue)?.label
  || (props.showAll ? props.allLabel : (optionList.value[0]?.label ?? '')))

function updatePosition() {
  const el = triggerRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const gap = 6
  const menu = menuRef.value
  const menuH = menu?.offsetHeight || 320
  const below = window.innerHeight - rect.bottom - gap
  const openUp = below < Math.min(menuH, 240) && rect.top > menuH + gap
  menuStyle.value = {
    right: `${Math.max(8, window.innerWidth - rect.right)}px`,
    minWidth: `${Math.max(150, rect.width)}px`,
    ...(openUp
      ? { bottom: `${window.innerHeight - rect.top + gap}px` }
      : { top: `${rect.bottom + gap}px` }),
  }
}

function onDocPointerDown(e) {
  if (triggerRef.value?.contains(e.target) || menuRef.value?.contains(e.target)) return
  close()
}

function onViewportChange() {
  if (open.value) updatePosition()
}

function openMenu() {
  if (open.value) return
  const idx = optionList.value.findIndex(o => o.value === props.modelValue)
  highlight.value = idx >= 0 ? idx : 0
  open.value = true
  document.addEventListener('pointerdown', onDocPointerDown)
  window.addEventListener('resize', onViewportChange)
  window.addEventListener('scroll', onViewportChange, true)
  nextTick(() => {
    updatePosition()
    scrollHighlightIntoView()
  })
}

function close() {
  if (!open.value) return
  open.value = false
  document.removeEventListener('pointerdown', onDocPointerDown)
  window.removeEventListener('resize', onViewportChange)
  window.removeEventListener('scroll', onViewportChange, true)
}

function toggle() {
  open.value ? close() : openMenu()
}

function choose(value) {
  emit('update:modelValue', value)
  close()
  triggerRef.value?.focus()
}

function scrollHighlightIntoView() {
  menuRef.value?.querySelectorAll('.ps-option')[highlight.value]
    ?.scrollIntoView({ block: 'nearest' })
}

function onTriggerKeydown(e) {
  if (!open.value) {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault()
      e.stopPropagation()
      openMenu()
    }
    return
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    e.stopPropagation()
    const step = e.key === 'ArrowDown' ? 1 : -1
    highlight.value = (highlight.value + step + optionList.value.length) % optionList.value.length
    scrollHighlightIntoView()
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    e.stopPropagation()
    choose(optionList.value[highlight.value].value)
  } else if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    close()
  } else if (e.key === 'Tab') {
    close()
  }
}

watch(() => props.modelValue, () => {
  if (open.value) close()
})

onBeforeUnmount(close)
</script>

<style scoped lang="scss">
.ps-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 118px;
  padding: 6px 12px 6px 14px;
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
  color: var(--color-text-primary);
  background: var(--color-bg-soft);
  border: 1px solid var(--color-border-light);
  border-radius: 20px;
  transition: border-color .2s, box-shadow .2s, background .2s;

  &:hover { border-color: var(--color-border); background: var(--color-bg-hover); }
  &:focus-visible { outline: 2px solid var(--color-primary-light); outline-offset: 2px; }
  &.is-open {
    border-color: var(--color-primary);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 14%, transparent);
  }
}

.ps-text {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.ps-arrow {
  flex: 0 0 auto;
  color: var(--color-text-muted);
  transition: transform .2s;
  .is-open & { transform: rotate(180deg); color: var(--color-primary); }
}

.ps-menu {
  position: fixed;
  z-index: 3200;
  max-width: min(320px, 80vw);
  max-height: min(320px, 60vh);
  padding: 5px;
  overflow-y: auto;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-bg-elevated);
  box-shadow: 0 12px 36px color-mix(in srgb, var(--color-primary) 18%, transparent), var(--shadow-card);
  scrollbar-width: thin;
  scrollbar-color: var(--color-border) transparent;

  &::-webkit-scrollbar { width: 5px; }
  &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; }
  &::-webkit-scrollbar-track { background: transparent; }
}

.ps-option {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  font-size: 12px;
  font-family: inherit;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
  color: var(--color-text-secondary);
  background: transparent;
  border: none;
  border-radius: 8px;
  transition: color .15s, background .15s;

  &:hover,
  &.is-highlight {
    color: var(--color-text-primary);
    background: var(--color-bg-hover);
  }

  &.is-active {
    color: var(--color-on-primary);
    background: var(--color-primary);
    font-weight: 600;
  }

  &:focus-visible { outline: 2px solid var(--color-primary-light); outline-offset: 1px; }
}

.ps-pop-enter-active,
.ps-pop-leave-active { transition: opacity .16s ease, transform .16s ease; }
.ps-pop-enter-from,
.ps-pop-leave-to { opacity: 0; transform: translateY(-4px); }
</style>

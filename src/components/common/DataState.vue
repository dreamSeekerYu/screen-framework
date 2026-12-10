<template>
  <template v-if="resolvedStatus === 'ready'">
    <slot />
  </template>
  <div v-else class="data-state" :class="`data-state--${resolvedStatus}`">
    <template v-if="resolvedStatus === 'loading'">
      <span class="data-state__spinner" aria-hidden="true"></span>
      <p class="data-state__text">{{ loadingText }}</p>
    </template>
    <template v-else-if="resolvedStatus === 'error'">
      <span class="data-state__icon data-state__icon--err" aria-hidden="true">!</span>
      <p class="data-state__text">{{ resolvedErrorText }}</p>
      <button v-if="retry" class="data-state__retry" type="button" @click="$emit('retry')">重试</button>
    </template>
    <template v-else>
      <span class="data-state__icon" aria-hidden="true">∅</span>
      <p class="data-state__text">{{ emptyText }}</p>
    </template>
  </div>
</template>

<script setup>
/**
 * 统一数据状态组件：加载中 / 加载失败 / 暂无数据。
 *
 * 推荐用法（包裹模式）：一个组件吃掉 loading / error / empty，正文放默认插槽，
 * 状态分支全部收在组件内部，页面不再写多段 v-if / v-else：
 *
 *   <DataState :loading="loading" :error="error" retry @retry="load">
 *     <ScreenHeader ... />
 *     ...
 *   </DataState>
 *
 * 兼容用法（纯展示模式）：显式 status，无插槽时默认显示 loading：
 *
 *   <DataState status="loading" />
 *   <DataState status="error" error-text="加载失败" retry @retry="load" />
 */
import { computed, useSlots } from 'vue'

const props = defineProps({
  status: { type: String, default: '' }, // 显式状态，优先级高于 loading / error / empty
  loading: { type: Boolean, default: false },
  // 注意：类型里不要包含 Boolean。Vue 对含 Boolean 的 prop 会把空字符串 '' 转成 true，
  // 而各业务页的 error 初始值是 ref('')，一旦转换就会误判为「加载失败」。
  error: { type: [String, Object, Number], default: '' },
  empty: { type: Boolean, default: false },
  loadingText: { type: String, default: '数据加载中…' },
  errorText: { type: String, default: '' },
  emptyText: { type: String, default: '暂无数据' },
  retry: { type: Boolean, default: false },
})
defineEmits(['retry'])

const slots = useSlots()

const resolvedStatus = computed(() => {
  if (props.status) return props.status
  if (props.loading) return 'loading'
  if (props.error) return 'error'
  if (props.empty) return 'empty'
  return slots.default ? 'ready' : 'loading'
})

const resolvedErrorText = computed(() => {
  if (props.errorText) return props.errorText
  if (typeof props.error === 'string' && props.error) return `数据加载失败：${props.error}`
  return '数据加载失败'
})
</script>

<style scoped lang="scss">
.data-state {
  width: 100%;
  height: 100%;
  min-height: 120px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--color-text-secondary);

  &__spinner {
    width: 34px;
    height: 34px;
    border: 3px solid var(--color-border-light);
    border-top-color: var(--color-primary);
    border-radius: 50%;
    animation: data-state-spin 0.9s linear infinite;
  }

  &__icon {
    width: 40px;
    height: 40px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    font-size: 22px;
    font-weight: 700;
    color: var(--color-text-muted);
    background: var(--color-bg-soft);
    border: 1px solid var(--color-border-light);

    &--err {
      color: var(--color-on-danger);
      background: var(--color-danger);
      border-color: transparent;
    }
  }

  &__text {
    font-size: $font-md;
    line-height: 1.5;
  }

  &__retry {
    padding: 6px 18px;
    border: 1px solid var(--color-primary);
    border-radius: $radius-md;
    background: var(--color-bg-hover);
    color: var(--color-primary);
    font-size: $font-sm;
    cursor: pointer;
    transition: background 0.2s ease;

    &:hover { background: var(--color-primary); color: var(--color-on-primary); }
  }
}

@keyframes data-state-spin {
  to { transform: rotate(360deg); }
}
</style>

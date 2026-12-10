<template>
  <div class="data-state" :class="`data-state--${status}`">
    <template v-if="status === 'loading'">
      <span class="data-state__spinner" aria-hidden="true"></span>
      <p class="data-state__text">{{ loadingText }}</p>
    </template>
    <template v-else-if="status === 'error'">
      <span class="data-state__icon data-state__icon--err" aria-hidden="true">!</span>
      <p class="data-state__text">{{ errorText }}</p>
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
 * 统一数据状态组件：加载中 / 加载失败 / 暂无数据
 * 各业务页用同一个组件替换各自散落的 `数据加载中…` / `xxx-state--err` 片段，
 * 保证四主题的图标、配色、间距与重试入口一致。
 */
defineProps({
  status: { type: String, default: 'loading' }, // loading | error | empty
  loadingText: { type: String, default: '数据加载中…' },
  errorText: { type: String, default: '数据加载失败' },
  emptyText: { type: String, default: '暂无数据' },
  retry: { type: Boolean, default: false }, // 是否显示重试按钮
})
defineEmits(['retry'])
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

<template>
  <slot v-if="!hasError" />
  <div v-else class="error-boundary">
    <div class="error-boundary__card">
      <div class="error-boundary__mark">!</div>
      <h3 class="error-boundary__title">页面渲染异常</h3>
      <p class="error-boundary__msg">{{ message }}</p>
      <button class="error-boundary__btn" type="button" @click="reset">重新加载</button>
    </div>
  </div>
</template>

<script setup>
import { ref, onErrorCaptured, watch } from 'vue'
import { useRoute } from 'vue-router'

/**
 * 全局渲染错误边界：捕获子树内的渲染/生命周期异常，展示友好提示而非整页白屏。
 * 路由切换时自动复位，避免上一页的错误状态残留到新页。
 */
const hasError = ref(false)
const message = ref('')
const route = useRoute()

onErrorCaptured((err) => {
  hasError.value = true
  message.value = err?.message || String(err)
  console.error('[ErrorBoundary] 捕获到渲染异常:', err)
  // 返回 false 阻止错误继续向上传播（否则 Vue 仍会在控制台抛出并可能卸载应用）
  return false
})

function reset() {
  hasError.value = false
  message.value = ''
  // 通过强制刷新当前路由对应视图来重新挂载子树
  window.location.reload()
}

watch(() => route.fullPath, () => {
  hasError.value = false
  message.value = ''
})
</script>

<style scoped lang="scss">
.error-boundary {
  width: 100%;
  height: 100%;
  min-height: 320px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--color-bg-page);

  &__card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    padding: 36px 48px;
    border-radius: $radius-lg;
    background: var(--color-bg-card);
    border: 1px solid var(--color-border);
    box-shadow: var(--shadow-card);
  }

  &__mark {
    width: 52px;
    height: 52px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    background: var(--color-danger);
    color: var(--color-on-danger);
    font-size: 28px;
    font-weight: 700;
  }

  &__title { font-size: $font-lg; color: var(--color-text-primary); font-weight: 600; }
  &__msg { font-size: $font-sm; color: var(--color-text-secondary); max-width: 520px; word-break: break-all; }

  &__btn {
    margin-top: 4px;
    padding: 8px 22px;
    border: none;
    border-radius: $radius-md;
    background: var(--color-primary);
    color: var(--color-on-primary);
    font-size: $font-sm;
    cursor: pointer;
    &:hover { background: var(--color-primary-light); }
  }
}
</style>

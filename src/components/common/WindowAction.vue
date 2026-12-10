<template>
  <div
    class="window-action"
    :class="{ 'window-action--close': !isDev }"
    :title="isDev ? (isFullscreen ? '退出全屏' : '进入全屏') : '关闭窗口'"
    @click="handleClick"
  >
    <!-- 开发态：全屏切换 -->
    <template v-if="isDev">
      <svg v-if="!isFullscreen" viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
        <path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" />
      </svg>
      <svg v-else viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
        <path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z" />
      </svg>
    </template>
    <!-- 构建态：关闭窗口 -->
    <svg v-else viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useFullscreen } from '@/composables/useFullscreen'

// 开发态保持全屏切换能力；构建产物改为关闭浏览器窗口
const isDev = import.meta.env.DEV
const BASE = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
const { isFullscreen, toggleFullscreen } = useFullscreen()
const closing = ref(false)

function closeWindow() {
  if (closing.value) return
  closing.value = true

  // 关键：window.close() 只能关脚本自己打开的窗口，对 kiosk 启动的大屏页面会被浏览器拦截。
  // 真正关闭窗口必须由拉起浏览器的本地服务（server.cjs）终止其进程；
  // 前端仍保留标准关闭与 about:blank 兜底，覆盖非本服务托管的场景。
  try {
    fetch(`${BASE}/__close_browser`, { method: 'POST', keepalive: true }).catch(() => {})
  } catch (e) { /* 非本服务托管时忽略 */ }

  try {
    window.close()
  } catch (e) { /* ignore */ }
  setTimeout(() => {
    if (window.closed) return
    try {
      window.open('about:blank', '_self')
      window.close()
    } catch (e) { /* ignore */ }
  }, 120)
}

function handleClick() {
  if (isDev) toggleFullscreen()
  else closeWindow()
}
</script>

<style scoped lang="scss">
.window-action {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--color-bg-card);
  border: 1px solid var(--color-border-light);
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: all 0.3s ease;
  flex: 0 0 auto;

  &:hover {
    color: var(--window-action-accent, var(--color-primary));
    border-color: var(--window-action-accent, var(--color-primary));
    background: var(--color-bg-hover);
  }

  // 关闭态悬停用危险色提示
  &.window-action--close:hover {
    color: var(--color-danger, #ff4d4f);
    border-color: var(--color-danger, #ff4d4f);
  }
}
</style>

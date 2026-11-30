import { ref, onMounted, onBeforeUnmount } from 'vue'

/**
 * 全屏切换组合式函数（项目统一入口）
 *
 * 特性：
 * - 状态由 fullscreenchange 事件驱动，按 Esc / F11 退出时 isFullscreen 也能正确回退
 * - 支持对指定元素全屏（如图片预览舞台），不传则对整页 documentElement 全屏
 * - 整页全屏后浏览器会触发 resize，缩放容器（ScreenContainer）自行监听并重算
 * - 组件卸载时自动移除监听，无残留
 * - 全屏被浏览器拒绝时安全降级，仅告警不中断
 *
 * @param {() => HTMLElement|null} [targetGetter] 返回要全屏的元素；默认整页
 * @returns {{ isFullscreen: import('vue').Ref<boolean>, toggleFullscreen: () => Promise<void>, exitFullscreen: () => Promise<void> }}
 */
export function useFullscreen(targetGetter = null) {
  const isFullscreen = ref(false)

  const syncState = () => {
    isFullscreen.value = !!document.fullscreenElement
  }

  const exitFullscreen = async () => {
    if (!document.fullscreenElement) return
    try {
      await document.exitFullscreen?.()
    } catch (e) {
      console.warn('退出全屏失败', e)
    }
  }

  const toggleFullscreen = async () => {
    if (document.fullscreenElement) {
      await exitFullscreen()
      return
    }
    try {
      const target = (typeof targetGetter === 'function' ? targetGetter() : null)
        || document.documentElement
      await target.requestFullscreen?.()
      // 不在此处直接赋值状态，统一由 fullscreenchange 回调同步，避免状态与真实情况不一致
    } catch (e) {
      console.warn('全屏切换失败', e)
    }
  }

  onMounted(() => {
    document.addEventListener('fullscreenchange', syncState)
    syncState() // 初始化：可能页面加载时已处于全屏
  })

  onBeforeUnmount(() => {
    document.removeEventListener('fullscreenchange', syncState)
  })

  return { isFullscreen, toggleFullscreen, exitFullscreen }
}

import { ref, onMounted, onBeforeUnmount } from 'vue'

/**
 * ============================================================
 * 全局 ESC / 全屏优先级守卫
 * ============================================================
 * 规则：ESC 优先关闭弹窗；没有弹窗时，ESC 才是退出全屏（浏览器强制行为）。
 *
 * Chrome 120 实测结论（决定了本实现方案）：
 *   - 全屏状态下按 ESC，浏览器自身消费 keydown（页面只收到 keyup），
 *     故 document keydown 的 preventDefault 无法阻止退出全屏；
 *   - ESC 退出全屏后，浏览器拒绝 requestFullscreen（冷却期，无法自动恢复）；
 *   - 因此「ESC 完全不退出全屏」在原生 Fullscreen API 下不可实现。
 *   - 但页面在全屏下仍能收到 keyup，可据此重放一个合成 keydown，
 *     让只监听 keydown 的弹窗照常关闭 —— 这就是「弹窗优先」的落点。
 *
 * 实现：
 *   1. fullscreenchange 记录「刚刚由 ESC 退出」（非按钮退出）。
 *   2. keyup Escape 时若检测到该状态，向 document 重放合成 keydown Escape，
 *      触发弹窗/下拉/导航器的关闭逻辑；随后清理状态。
 *   3. 按钮退出通过 intentionalExit 标记，不触发上述重放。
 */
let guardInstalled = false
let intentionalExit = false
let escExitPending = false

function installEscGuard() {
  if (guardInstalled || typeof document === 'undefined') return
  guardInstalled = true

  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) {
      escExitPending = false
      return
    }
    // 退出全屏：按钮主动退出不重放 ESC；其余（ESC）标记为待重放
    if (intentionalExit) {
      intentionalExit = false
      escExitPending = false
    } else {
      escExitPending = true
    }
  })

  document.addEventListener('keyup', e => {
    if (e.key !== 'Escape' || !escExitPending) return
    escExitPending = false
    // 全屏下 ESC 的 keydown 被浏览器吞掉，这里补发一次，保证弹窗等监听到并关闭
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }))
  })
}

/**
 * 全屏切换组合式函数（项目统一入口）
 *
 * 特性：
 * - ESC 弹窗优先：全屏中按 ESC，弹窗仍会收到（补发的）keydown 并关闭
 * - 无弹窗时按 ESC 退出全屏（浏览器强制行为，不可阻止）
 * - 退出全屏也可以点击全屏按钮
 * - 状态由 fullscreenchange 事件驱动，isFullscreen 始终与真实状态一致
 * - 支持对指定元素全屏（如图片预览舞台），不传则对整页 documentElement 全屏
 * - 组件卸载时自动移除监听，无残留
 * - 全屏被浏览器拒绝时安全降级，仅告警不中断
 *
 * @param {() => HTMLElement|null} [targetGetter] 返回要全屏的元素；默认整页
 * @returns {{ isFullscreen: import('vue').Ref<boolean>, toggleFullscreen: () => Promise<void>, exitFullscreen: () => Promise<void> }}
 */
export function useFullscreen(targetGetter = null) {
  installEscGuard()
  const isFullscreen = ref(false)

  const syncState = () => {
    isFullscreen.value = !!document.fullscreenElement
  }

  const exitFullscreen = async () => {
    if (!document.fullscreenElement) return
    intentionalExit = true // 按钮主动退出，避免 fullscreenchange 误判为 ESC
    try {
      await document.exitFullscreen?.()
    } catch (e) {
      intentionalExit = false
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

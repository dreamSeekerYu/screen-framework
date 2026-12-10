import { onMounted, onUnmounted, ref } from 'vue'

/**
 * 长跑资源守卫（7×24 大屏友好）
 * ------------------------------------------------------------------
 * 统一托管组件内的定时器 / 间隔 / 事件监听 / requestAnimationFrame，
 * 在 onUnmounted 时一次性全部清理，避免路由反复切换后遗留闭包造成内存泄漏。
 *
 * 页面可见性：document.hidden 时 isVisible=false，页面可在重绘/轮询逻辑里
 * 读取该值做节流，减少后台无谓渲染。
 *
 * 用法：
 *   const { setInterval, setTimeout, addListener, addRaf, isVisible, memorySnapshot } = useRuntimeGuard()
 *   setInterval(() => {...}, 1000)          // 组件卸载自动 clearInterval
 *   addListener(window, 'resize', fn)       // 组件卸载自动 removeEventListener
 *   addRaf(loop)                             // 受可见性约束的 raf 循环
 */
export function useRuntimeGuard() {
  const timers = new Set()
  const intervals = new Set()
  const listeners = []
  const rafs = new Set()
  const isVisible = ref(typeof document === 'undefined' ? true : !document.hidden)

  // ---------- 定时器托管 ----------
  const setTimeout = (fn, delay) => {
    const id = globalThis.setTimeout(() => {
      timers.delete(id)
      fn()
    }, delay)
    timers.add(id)
    return id
  }

  const setInterval = (fn, delay) => {
    const id = globalThis.setInterval(fn, delay)
    intervals.add(id)
    return id
  }

  const clearTimer = (id) => {
    if (timers.has(id)) { globalThis.clearTimeout(id); timers.delete(id) }
    if (intervals.has(id)) { globalThis.clearInterval(id); intervals.delete(id) }
  }

  // ---------- 事件监听托管 ----------
  const addListener = (target, event, handler, options) => {
    if (!target || !target.addEventListener) return
    target.addEventListener(event, handler, options)
    listeners.push({ target, event, handler, options })
  }

  // ---------- rAF 循环托管（隐藏页自动暂停） ----------
  const addRaf = (fn) => {
    let id = null
    let stopped = false
    const loop = (t) => {
      if (stopped) return
      if (isVisible.value) fn(t)
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    const stop = () => {
      stopped = true
      if (id !== null) cancelAnimationFrame(id)
      rafs.delete(stop)
    }
    rafs.add(stop)
    return stop
  }

  // ---------- 页面可见性 ----------
  const handleVisibility = () => { isVisible.value = !document.hidden }
  onMounted(() => {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility)
    }
  })
  onUnmounted(() => {
    for (const id of timers) globalThis.clearTimeout(id)
    for (const id of intervals) globalThis.clearInterval(id)
    for (const { target, event, handler, options } of listeners) {
      target.removeEventListener(event, handler, options)
    }
    for (const stop of rafs) stop()
    timers.clear(); intervals.clear(); rafs.length = 0; listeners.length = 0
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  })

  // ---------- 内存快照（仅 Chrome 系提供 performance.memory） ----------
  const memorySnapshot = () => {
    const mem = (typeof performance !== 'undefined' && performance.memory) || null
    if (!mem) return null
    return {
      usedJSHeapSize: mem.usedJSHeapSize,
      totalJSHeapSize: mem.totalJSHeapSize,
      jsHeapSizeLimit: mem.jsHeapSizeLimit,
      usedMB: +(mem.usedJSHeapSize / 1048576).toFixed(1),
      limitMB: +(mem.jsHeapSizeLimit / 1048576).toFixed(1),
    }
  }

  return {
    setTimeout, setInterval, clearTimer,
    addListener, addRaf,
    isVisible, memorySnapshot,
  }
}

/**
 * 全局长跑巡检器（单例，在 App.vue 挂载一次）。
 * 提供：内存趋势采样、页面可见性广播、手动 GC 提示（需 --js-flags=--expose-gc）。
 * 不会主动清理任何业务定时器，仅观测与告警，避免误伤。
 */
const state = {
  started: false,
  samples: [],
  maxSamples: 60,
  timerId: null,
}

export function startRuntimeMonitor() {
  if (state.started) return
  state.started = true
  // 每 60 秒采样一次内存，保留最近 60 个点（约 1 小时趋势）
  state.timerId = globalThis.setInterval(() => {
    const mem = (typeof performance !== 'undefined' && performance.memory) || null
    if (!mem) return
    state.samples.push({ t: Date.now(), usedMB: +(mem.usedJSHeapSize / 1048576).toFixed(1) })
    if (state.samples.length > state.maxSamples) state.samples.shift()
  }, 60000)

  if (import.meta.env.DEV && typeof window !== 'undefined') {
    window.__runtime = {
      snapshot: () => {
        const mem = (typeof performance !== 'undefined' && performance.memory) || null
        return mem ? { usedMB: +(mem.usedJSHeapSize / 1048576).toFixed(1), samples: [...state.samples] } : null
      },
      // 内存趋势：相邻采样差值，辅助判断是否存在持续上涨（疑似泄漏）
      trend: () => state.samples.slice(1).map((s, i) => +(s.usedMB - state.samples[i].usedMB).toFixed(1)),
    }
  }
}

export function stopRuntimeMonitor() {
  if (!state.started) return
  if (state.timerId !== null) globalThis.clearInterval(state.timerId)
  state.started = false
  state.timerId = null
  state.samples = []
}

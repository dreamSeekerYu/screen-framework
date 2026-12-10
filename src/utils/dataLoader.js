/**
 * 数据异步加载器：public/data/*.json
 *
 * 1. 不再静态 import JSON，避免 24MB 数据被打进主 chunk；
 * 2. 自带内存缓存 + 并发去重，同一文件多次调用只发一次请求；
 * 3. 自动对 sheets 做 indexSheet（与原 getDataFromJson 行为一致）；
 * 4. 自动兼容压缩版 JSON（styleId → 完整 style 回填）；
 * 5. 路径基于 import.meta.env.BASE_URL，部署到子目录也不会 404。
 */
import { indexSheet } from './getDataFromJson.js'

const BASE = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
const DATA_BASE = `${BASE}/data`

// 文件名 → 别名（给业务代码用短名）
const FILE_MAP = {
  main: '周报源数据.json',
  data: '周报源数据.json',
  pack: 'pack客户表现.json',
  plan: '周度工作计划.json',
  think: '周度思考.json',
  question: '重大质量异常闭环.json',
  cpk: '过程能力达标率.json',
  qc: 'qc人力.json',
  change: '变更明细.json',
}

// 整包 JSON 缓存（未 index 的原始结构）
const rawCache = new Map()
// indexSheet 之后的 sheet 缓存：key = `${fileName}#${sheetIndex}`
const sheetCache = new Map()
// 正在进行中的 fetch Promise（并发去重）
const pending = new Map()

// 缓存失效订阅者：数据缓存被清除时通知上层解析缓存（如 parsePack）一并失效
const invalidationListeners = new Set()

/**
 * 数据版本戳：每次 clearCache 自增。
 * 业务侧若把版本戳拼进请求 URL 或判断数据新鲜度，可直接读取该值。
 */
let dataVersion = 0
export function getDataVersion() {
  return dataVersion
}

function resolveFileName(name) {
  if (!name) return 'data.json'
  if (name.endsWith('.json')) return name
  return FILE_MAP[name] || name
}

/**
 * 拉取并返回整份原始 JSON（含 sheets 数组）
 * @param {string} [name='main'] 别名或文件名
 * @returns {Promise<Object>}
 */
export function loadData(name = 'main') {
  const file = resolveFileName(name)
  if (rawCache.has(file)) return Promise.resolve(rawCache.get(file))
  if (pending.has(file)) return pending.get(file)

  const url = `${DATA_BASE}/${encodeURIComponent(file)}`
  const p = fetch(url)
    .then(async (res) => {
      if (!res.ok) throw new Error(`[dataLoader] 加载失败 ${res.status}: ${url}`)
      const json = await res.json()
      // 兼容压缩版：把 styleId 还原为完整 style 挂到 cell 上（不破坏原工具函数）
      hydrateStyles(json)
      rawCache.set(file, json)
      pending.delete(file)
      return json
    })
    .catch((err) => {
      pending.delete(file)
      console.error(err)
      throw err
    })
  pending.set(file, p)
  return p
}

/**
 * 加载并 index 单个 sheet
 * @param {string} [name='main'] 数据别名
 * @param {number} [sheetIndex=0] sheet 下标
 * @returns {Promise<Object>} indexSheet 之后的 sheet
 */
export async function loadSheet(name = 'main', sheetIndex = 0) {
  const key = `${resolveFileName(name)}#${sheetIndex}`
  if (sheetCache.has(key)) return sheetCache.get(key)

  const json = await loadData(name)
  const raw = json.sheets?.[sheetIndex]
  if (!raw) throw new Error(`[dataLoader] ${name} 没有 sheet[${sheetIndex}]`)
  const sheet = indexSheet(raw)
  sheetCache.set(key, sheet)
  return sheet
}

/**
 * 预加载常用数据（首屏空闲时调用，不阻塞渲染）
 */
export function preloadAll() {
  return Promise.allSettled([
    loadData('main'),
    loadData('pack'),
    loadData('plan'),
  ])
}

/**
 * 清除数据缓存。
 * @param {string} [name] 别名或文件名；省略则清空全部缓存。
 *   - 指定名称时，仅移除该文件的原始缓存、相关 sheet 缓存与进行中的请求；
 *   - 未指定时，清空 rawCache / sheetCache / pending。
 * 清除后版本戳自增，并通知所有失效订阅者（上层解析缓存据此同步失效）。
 */
export function clearCache(name) {
  if (name) {
    const file = resolveFileName(name)
    rawCache.delete(file)
    pending.delete(file)
    const prefix = `${file}#`
    for (const key of sheetCache.keys()) {
      if (key.startsWith(prefix)) sheetCache.delete(key)
    }
  } else {
    rawCache.clear()
    sheetCache.clear()
    pending.clear()
  }
  dataVersion++
  for (const cb of invalidationListeners) {
    try { cb(name || null) } catch (e) { console.warn('[dataLoader] 失效订阅回调异常', e) }
  }
}

/**
 * 订阅缓存失效事件。返回取消订阅函数。
 * 用于让基于原始数据的二次解析缓存（如 parsePack）在底层数据刷新时同步失效。
 */
export function onCacheInvalidated(cb) {
  if (typeof cb !== 'function') return () => {}
  invalidationListeners.add(cb)
  return () => invalidationListeners.delete(cb)
}

/**
 * 强制重新拉取并刷新指定数据（先清除缓存再加载）。
 * 便于调试 / 热更新 / 数据变更后手动触发，无需刷新整页。
 */
export function reloadData(name = 'main') {
  clearCache(name)
  return loadData(name)
}

/**
 * 把压缩版 JSON 的 styleId 还原回 cell.style
 * （压缩时每个单元格的完整 style 被抽到 sheet.styles[] 数组，
 *  cell 只保留 styleId 索引；这里反向还原，保证下游 getDataFromJson
 *  中 cell.style.xxx / 富文本渲染 等仍能正常取值）
 */
function hydrateStyles(json) {
  if (!json || !Array.isArray(json.sheets)) return
  for (const sheet of json.sheets) {
    const styles = Array.isArray(sheet.styles) ? sheet.styles : null
    if (!styles) continue
    const cells = sheet.cells
    if (!cells) continue
    for (const ref in cells) {
      const cell = cells[ref]
      if (cell && typeof cell.styleId === 'number') {
        cell.style = styles[cell.styleId] || cell.style || null
      }
    }
  }
}

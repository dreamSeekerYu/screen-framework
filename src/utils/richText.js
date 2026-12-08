// 富文本取数：只关心「加粗 / 倾斜」两类人工标注，颜色、字号一律忽略（沿用弹窗主题色）。
// 数据来源：Excel→JSON 转换后 cell.richText.runs[]（局部标注）与 cell.style.font（整格标注）。
// 设计要点：
//   - 仅在确实含 bold/italic 时返回 runs，避免无谓的渲染开销；
//   - 渲染层用文本插值输出，不经 v-html，天然免疫注入；
//   - 普通文本字段不受影响（runs 为空时不挂字段）。

// 图片/照片/凭证/影像列不做富文本：单元格里多为文件名或图片占位，加粗/倾斜无意义。
// 与三个解析器的图片列识别规则保持一致（一次交检 IMAGE_HINT 等）。
const IMAGE_HEADER_RE = /图片|照片|凭证|影像|image|photo|pic/i
function isImageHeader(name) {
  return typeof name === 'string' && IMAGE_HEADER_RE.test(name)
}

/** 按表头名找列字母（sheet.headers: { 'A': '序号', ... }） */
function colLetterOf(sheet, headerName) {
  const headers = sheet?.headers || {}
  // 有些解析器直接以列字母作为 colMap 值（表头行结构复杂），此时原样返回
  if (/^[A-Z]{1,3}$/.test(headerName) && (headers[headerName] || !Object.keys(headers).length)) return headerName
  for (const [letter, name] of Object.entries(headers)) {
    if (name === headerName) return letter
  }
  return null
}

function markedRuns(runs) {
  return Array.isArray(runs) && runs.some(r => r?.bold || r?.italic) ? runs : null
}

// 按 sheet 缓存「列字母 → 取值 → 带标注 runs」，避免合并格回查时 O(n²)
const peerCache = new WeakMap()
function peerRuns(sheet, letter, needle) {
  let byCol = peerCache.get(sheet)
  if (!byCol) { byCol = new Map(); peerCache.set(sheet, byCol) }
  let byValue = byCol.get(letter)
  if (!byValue) {
    byValue = new Map()
    for (const [ref, c] of Object.entries(sheet.cells || {})) {
      if (!new RegExp('^' + letter + '\\d+$').test(ref)) continue
      const runs = markedRuns(c?.richText?.runs)
      if (!runs) continue
      const value = c?.text != null ? c.text : c?.value
      if (value == null) continue
      const key = String(value).trim()
      if (key && !byValue.has(key)) byValue.set(key, runs)
    }
    byCol.set(letter, byValue)
  }
  return byValue.get(needle) || null
}

/**
 * 取某行某列的富文本 runs（仅 bold/italic）。
 * @param {object} sheet 已 indexSheet 的 sheet
 * @param {number|string} rowNo Excel 行号
 * @param {string} headerName 表头名（来自 colMap[key]）
 * @returns {Array<{text:string,bold?:boolean,italic?:boolean}>|null}
 */
export function runsForCell(sheet, rowNo, headerName) {
  if (!sheet || !rowNo || !headerName) return null
  const letter = colLetterOf(sheet, headerName)
  if (!letter) return null

  let cell = sheet.cells?.[letter + rowNo]
  // 合并从属格：回退到主格取样式
  if (cell?.mergedMain && cell.mergedMain !== letter + rowNo) {
    cell = sheet.cells?.[cell.mergedMain] || cell
  }
  if (!cell) return null

  const runs = markedRuns(cell.richText?.runs)
  if (runs) return runs

  // 合并单元格：值被复制到每一行，但富文本只在原始格上。
  // 按取值在同列回查带标注的单元格（取第一个匹配），避免漏掉重点标注。
  const value = cell.text != null ? cell.text : cell.value
  if (value != null && String(value).trim()) {
    const peer = peerRuns(sheet, letter, String(value).trim())
    if (peer) return peer
  }

  // 整格加粗 / 倾斜（无分段 runs 时）
  const font = cell.style?.font
  if (font?.bold || font?.italic) {
    const value = cell.text != null ? cell.text : cell.value
    if (value != null && String(value)) {
      return [{ text: String(value), bold: !!font.bold, italic: !!font.italic }]
    }
  }
  return null
}

/**
 * 给记录挂富文本字段：record.<field>Rich = runs | null
 *
 * fields 省略时批量处理 colMap 中的全部逻辑键（推荐）——任何单元格只要 Excel
 * 里有加粗/倾斜标注都会自动带上，无需逐字段枚举。runsForCell 内部对无标注的
 * 单元格返回 null，因此无标注字段不会有任何渲染开销。
 *
 * 显式传 fields 仍保留，供只需要局部字段的特殊场景使用。
 * @param {object} sheet
 * @param {object} record 待挂字段的记录
 * @param {number|string} rowNo Excel 行号
 * @param {object} colMap 解析器列映射（逻辑键 → 表头名）
 * @param {string[]} [fields] 需要处理的逻辑键；省略=批量处理 colMap 全部键
 */
export function attachRich(sheet, record, rowNo, colMap, fields) {
  if (!record) return record
  const keys = Array.isArray(fields) && fields.length
    ? fields
    : Object.keys(colMap || {})
  for (const key of keys) {
    const header = colMap?.[key]
    if (typeof header !== 'string' || !header) continue
    if (isImageHeader(header)) continue // 图片列跳过
    record[key + 'Rich'] = runsForCell(sheet, rowNo, header)
  }
  return record
}

/**
 * 把 runs 按换行切成「每段一组 runs」，与 splitText 的按行拆分保持一致。
 * 供数组型字段（如整改措施列表）逐条渲染，空行过滤。
 */
export function runsByLines(runs) {
  if (!Array.isArray(runs) || !runs.length) return null
  const lines = [[]]
  for (const r of runs) {
    const parts = String(r.text ?? '').split(/\n+/)
    parts.forEach((part, i) => {
      if (i > 0) lines.push([])
      if (part) lines[lines.length - 1].push({ ...r, text: part })
    })
  }
  const out = lines.filter(g => g.length).map(g => g.length === 1 && !g[0].bold && !g[0].italic ? null : g)
  return out.length ? out : null
}

/** 给字符串数组（如整改措施列表）按取值挂对应的 runs，返回等长数组 */
export function runsForValues(sheet, rows, headerName, values) {
  const map = new Map()
  for (const row of rows || []) {
    const value = row?.[headerName] != null ? String(row[headerName]).trim() : ''
    if (!value || map.has(value)) continue
    const runs = runsForCell(sheet, row._row, headerName)
    if (runs) map.set(value, runs)
  }
  return (values || []).map(v => map.get(String(v).trim()) || null)
}

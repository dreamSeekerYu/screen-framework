/**
 * Excel 单元格引用解析公共工具
 * 统一散落在各解析器中的列号/行号/列字母转换，避免重复实现与口径漂移。
 * 列号均为 1-based（A=1, B=2, ... Z=26, AA=27）。
 */

/** 从引用（如 'B12'）中提取列号，1-based；无匹配返回 0 */
export function colOf(ref) {
  const m = /^([A-Z]+)/.exec(String(ref || ''))
  if (!m) return 0
  let c = 0
  for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64)
  return c
}

/** 从引用（如 'B12'）中提取行号；无匹配返回 0 */
export function rowOf(ref) {
  const m = /(\d+)$/.exec(String(ref || ''))
  return m ? parseInt(m[1], 10) : 0
}

/** 列字母 → 列号（1-based），如 'AT' → 46 */
export function colToIndex(col) {
  let n = 0
  for (const ch of String(col || '')) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n
}

/** 列号（1-based）→ 列字母，如 46 → 'AT' */
export function indexToCol(n) {
  let s = ''
  let num = Number(n) || 0
  while (num > 0) {
    const m = (num - 1) % 26
    s = String.fromCharCode(65 + m) + s
    num = Math.floor((num - 1) / 26)
  }
  return s
}

// 兼容别名：部分模块沿用 colNum / colLetter 命名
export const colNum = colToIndex
export const colLetter = indexToCol

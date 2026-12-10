/**
 * ============================================================
 * parse 公共基座（数据解析纯函数）
 * ============================================================
 * 集中各 parse*.js 反复实现的无副作用工具函数：
 *   - 文本/数值归一：pad2 / text / norm / toNum / num / validText / uniqueList
 *   - 日期与周次：excelSerialToDate / parseDate / isoWeek / dateInfo / localDate
 *   - 聚合：countBy
 *   - 表格引用：colName
 *
 * 设计原则：
 *   1. 全部为纯函数，不依赖 DOM / import.meta / 业务上下文；
 *   2. 行为与各文件现有实现保持一致，迁移时是无损替换；
 *   3. 各 parse 文件若需差异化（如 toNum 的错误值白名单），
 *      可在本地再包一层，不要修改基座以适配单一文件。
 *
 * 迁移策略：渐进式。新文件直接用基座；老文件可保留本地同名函数，
 *   待逐个核对行为一致后再删除本地定义改为 import，避免一次性大范围改动引入回归。
 */

/* ==================== 文本 / 数值归一 ==================== */

/** 两位补零 */
export const pad2 = (n) => String(n).padStart(2, '0')

/** 去空文本：null/undefined → ''，其余 trim */
export const text = (v) => (v == null ? '' : String(v).trim())

/** 归一化表头：去空白与换行（兼容「基地\n供应商」） */
export const norm = (v) => text(v).replace(/\s+/g, '')

/** Excel 错误值识别（#VALUE! / #DIV/0! 等） */
export const isExcelError = (v) => /^#(VALUE|N\/A|REF|DIV\/0|NAME|NUM|NULL)!?$/i.test(text(v))

/**
 * 宽松转数：剔除千分位/空白，错误值→0，非数→0。
 * 与 parseBlind / parseReview / parseIncoming 的 toNum 一致。
 */
export const toNum = (v) => {
  if (v == null || v === '' || v === '#VALUE!') return 0
  const n = Number(String(v).replace(/[^\d.\-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

/**
 * 严格转数：错误值/非数 → NaN，由调用方决定回填值。
 * 与 parseWeeklyDefect 的 num 一致。
 */
export const numStrict = (v) => {
  if (v == null || v === '') return 0
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN
  const s = text(v)
  if (/^#/.test(s)) return NaN
  const n = Number(s.replace(/[,，\s]/g, ''))
  return Number.isFinite(n) ? n : NaN
}

/**
 * 可空转数：错误值/空 → null，正常数返回数值。
 * 与 parsePack 的 num 一致（PPM 等允许缺失值）。
 */
export const numOrNull = (v) => {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'string' && v.trim().startsWith('#')) return null
  const n = Number(v)
  return Number.isNaN(n) ? null : n
}

/** 有效文本：过滤空值、Excel 错误值、占位符（—/-//） */
export const validText = (v) => {
  const s = text(v)
  if (!s) return ''
  if (isExcelError(s)) return ''
  if (/^(null|undefined|nan|—|-|\/)$/i.test(s)) return ''
  return s
}

/** 去重并去空，保持顺序 */
export const uniqueList = (items) => [...new Set((items || []).map(text).filter(Boolean))]

/* ==================== 日期 / 周次 ==================== */

/** Excel 序列号 → Date（1900 日期系统，25569 天偏移） */
export const excelSerialToDate = (n) => {
  const ms = Math.round((Number(n) - 25569) * 86400 * 1000)
  return new Date(ms)
}

/**
 * 解析日期：Excel 序列号 / YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD / YYYY年M月D日。
 * 无效返回 null。
 */
export const parseDate = (v) => {
  if (v == null || v === '') return null
  if (typeof v === 'number' || /^\d+(\.\d+)?$/.test(String(v).trim())) {
    const d = excelSerialToDate(v)
    return Number.isNaN(d.getTime()) ? null : d
  }
  const s = String(v).trim().replace(/[年月.]/g, '-').replace(/日/g, '')
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}

/** 本地日期（不用 toISOString，避免 UTC 时区差一天） */
export const localDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`

/** ISO 周（周一为一周起点） */
export const isoWeek = (d) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  return {
    year: t.getUTCFullYear(),
    week: Math.ceil(((t - yearStart) / 86400000 + 1) / 7),
  }
}

/** 日期派生信息（ISO 日期 / 标签 / 年月键等），各台账共用 */
export const dateInfo = (date) => {
  const month = date.getMonth() + 1
  return {
    dateIso: localDate(date),
    dateLabel: `${date.getFullYear()}/${pad2(month)}/${pad2(date.getDate())}`,
    year: date.getFullYear(),
    month,
    monthKey: `${date.getFullYear()}-${pad2(month)}`,
    monthLabel: `${date.getFullYear()}年${month}月`,
  }
}

/* ==================== 聚合 ==================== */

/** 按 getter 分组计数（支持权重），按值降序 + 名称中文排序 */
export const countBy = (records, getter, weight = () => 1) => {
  const m = new Map()
  for (const r of records) {
    const key = text(getter(r)) || '未分类'
    m.set(key, (m.get(key) || 0) + weight(r))
  }
  return [...m.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'zh-CN'))
}

/* ==================== 表格引用 ==================== */

/** 列序号 → 列字母（0 → A，26 → AA） */
export const colName = (i) => {
  let s = ''
  let n = i
  while (n >= 0) {
    s = String.fromCharCode(65 + (n % 26)) + s
    n = Math.floor(n / 26) - 1
  }
  return s
}

/**
 * ============================================================
 * 车间培训 JSON 解析器（完全数据驱动）
 * ============================================================
 * 设计目标：Excel 增减 sheet、增减列、列取值变化时，页面无需改代码。
 *
 * 数据约定（来自 Excel→JSON 转换工具）：
 *   - 顶层 { generatedAt, totalImages, sheets: [...] }
 *   - 每个 sheet 名即车间名（如 A1/A2/A3/M5/M6），数量可变
 *   - sheet.headers: { 'A': '序号', 'B': '日期', ... } 列字母→表头
 *   - sheet.rows: [{ _row, 日期, 培训类型, ... }]，图片列以 `<列名>_images: ['img_1']` 引用
 *   - sheet.images: [{ id, src, cell, row, col }]，src 可能与实际文件扩展名不符
 *
 * 关键能力：
 *   1. 列语义识别走「别名表 + 内容特征」，容错表头写错（源表 A2 的课题列写成 'A2'）
 *   2. 所有业务取值（培训类型/考核方式/完成情况…）从数据动态收集，绝不写死枚举
 *   3. 日期归一化：Excel 序列号 / 'YYYY-MM-DD' / 'YYYY/MM/DD' 统一解析
 *   4. 月度、ISO 周、周内 1-7（周一~周日）多维聚合
 *   5. 图片 URL 经 imgById 映射 + BASE_URL 拼接 + 扩展名兜底
 */
import { indexSheet } from './getDataFromJson.js'
import { attachRich } from './richText.js'

/** BASE_URL（支持子目录部署），与 dataLoader 保持同一来源 */
const BASE = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')

/** 列语义别名：仅用于「识别列」，不是数据取值白名单 */
const COLUMN_ALIASES = {
  seq:     ['序号', '编号', 'No', 'NO', 'no'],
  date:    ['日期', '培训日期', '培训时间', '时间'],
  trainer: ['培训人', '培训导师', '导师', '讲师', '培训讲师', '授课人'],
  type:    ['培训类型', '培训主题类型', '主题类型', '类型'],
  audience:['培训对象', '参训对象', '对象', '培训岗位'],
  topic:   ['培训课题', '培训主题', '课题', '主题', '培训内容', '培训项目'],
  status:  ['完成情况', '完成状态', '状态', '培训状态'],
  assess:  ['考核方式', '考核形式', '考核办法', '考核'],
  traineeCount: ['培训人数', '参训人数', '培训人次', '参与人数'],
  examCount:    ['考核人数', '参考人数', '抽查人数'],
  passCount:    ['考核合格人数', '合格人数', '通过人数'],
  archive: ['存档情况', '存档状态', '归档情况'],
  archiver:['存档人', '归档人'],
}

/** 周内序号显示名（1-7，周一=1）——这是日历常量，非业务取值 */
const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

/* ============================================================
 * 日期归一化
 * ============================================================ */
function excelSerialToDate(n) {
  // Excel 1900 日期系统：序列号 1 = 1900-01-01，基准 1899-12-30
  const ms = Math.round((Number(n) - 25569) * 86400 * 1000)
  return new Date(ms)
}
function parseDate(v) {
  if (v == null || v === '') return null
  // Excel 序列号（含小数）
  if (typeof v === 'number' || /^\d+(\.\d+)?$/.test(String(v).trim())) {
    const d = excelSerialToDate(v)
    return Number.isNaN(d.getTime()) ? null : d
  }
  // 常见字符串格式
  const s = String(v).trim().replace(/[年月]/g, '-').replace(/日/g, '')
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}
/** ISO 周：返回 { year, week }，跨年周边界正确 */
function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const day = t.getUTCDay() || 7 // 周日=7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((t - yearStart) / 86400000 + 1) / 7)
  return { year: t.getUTCFullYear(), week }
}
function pad2(n) { return String(n).padStart(2, '0') }

/* ============================================================
 * 列识别：别名优先，内容特征兜底
 * ============================================================ */
function matchColumn(header, aliasMap, used) {
  const h = String(header || '').trim()
  if (!h || used.has(h)) return null
  // 1) 精确 / 包含匹配别名
  for (const [key, names] of Object.entries(aliasMap)) {
    if (used.has(key)) continue
    if (names.some(n => h === n)) { used.add(key); return key }
  }
  return null
}

/** 识别一张 sheet 的列映射：{ 语义key: 实际表头 } */
function detectColumns(sheet) {
  const headers = sheet.headers || {}
  const usedKeys = new Set()
  const colMap = {}
  // 第一轮：别名精确匹配
  for (const h of Object.values(headers)) {
    const key = matchColumn(h, COLUMN_ALIASES, usedKeys)
    if (key) colMap[key] = h
  }
  // 第二轮：内容特征兜底（表头写错时，如 A2 的课题列写成 'A2'）
  // 培训课题列：文本列 + 高重复度（主题名重复出现），且尚未被识别
  if (!colMap.topic) {
    const candidates = Object.values(headers).filter(h => h && !Object.values(colMap).includes(h))
    let best = null, bestScore = 0
    for (const h of candidates) {
      const vals = (sheet.rows || []).map(r => String(r[h] ?? '').trim()).filter(Boolean)
      if (!vals.length) continue
      const uniq = new Set(vals)
      // 课题列特征：中文长文本、重复率中等（既非人名也非编号）
      const avgLen = vals.reduce((s, v) => s + v.length, 0) / vals.length
      const numRatio = vals.filter(v => /^\d+$/.test(v)).length / vals.length
      const score = (avgLen >= 6 && avgLen <= 40 ? 1 : 0) + (numRatio < 0.2 ? 1 : 0) + (uniq.size > 2 ? 1 : 0)
      if (score > bestScore) { bestScore = score; best = h }
    }
    if (best && bestScore >= 2) colMap.topic = best
  }
  // 图片列：按「含图片」识别，可多列
  colMap._imageCols = Object.values(headers).filter(h => h && /图片|照片|影像|附件/.test(String(h)))
  // 数值列别名再兜底：表头含「人数」但未精确匹配的
  for (const h of Object.values(headers)) {
    if (Object.values(colMap).flat().includes(h)) continue
    const hs = String(h)
    if (!colMap.traineeCount && /人数/.test(hs) && !/考核|合格/.test(hs)) colMap.traineeCount = h
    else if (!colMap.examCount && /考核人数|抽查人数/.test(hs)) colMap.examCount = h
    else if (!colMap.passCount && /合格人数|通过人数/.test(hs)) colMap.passCount = h
  }
  return colMap
}

function toNumber(v) {
  if (v == null || v === '') return 0
  const n = Number(String(v).replace(/[^\d.\-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

/**
 * 从一行解析图片（返回 {thumb, full, alt} 数组）。
 *
 * 转换工具会把 Excel 图片提取到 img/ 目录并做全局去重命名，导出 JSON 的
 * img.src / img.path 即为真实文件相对路径（如 'img/image1.png'）。
 * 与项目标准 getImgPath 保持一致：直接以 src 为准拼 BASE_URL，不根据 id
 * 序号推导文件名——不同 JSON 的图片 id 都从 1 开始，与磁盘文件名无对应关系。
 * 同一张源图在多处复用时 src 相同，这里按 URL 去重，避免重复展示。
 */
function resolveImages(row, colMap, sheet) {
  const out = []
  const seen = new Set()
  for (const col of colMap._imageCols || []) {
    const refs = row[`${col}_images`]
    const arr = Array.isArray(refs) ? refs : (refs ? [refs] : [])
    for (const ref of arr) {
      const img = sheet.imgById?.get(ref)
      if (!img) continue
      const src = String(img.src || img.path || '').replace(/^\/+/, '')
      if (!src) continue
      const url = `${BASE}/${src}`
      if (seen.has(url)) continue
      seen.add(url)
      out.push({ thumb: url, full: url, alt: img.descr || '培训现场照片' })
    }
  }
  return out
}

/* ============================================================
 * 聚合统计：输入一批记录，输出各维度统计
 * ============================================================ */
function countBy(records, getter) {
  const m = new Map()
  for (const r of records) {
    const key = String(getter(r) ?? '').trim() || '未分类'
    m.set(key, (m.get(key) || 0) + 1)
  }
  return [...m.entries()].map(([name, value]) => ({ name, value }))
}

export function aggregate(records) {
  const totalSessions = records.length
  const totalTrainees = records.reduce((s, r) => s + r.traineeCount, 0)
  const totalExam = records.reduce((s, r) => s + r.examCount, 0)
  const totalPass = records.reduce((s, r) => s + r.passCount, 0)
  const passRate = totalExam > 0 ? +(totalPass / totalExam * 100).toFixed(1) : 0

  // 车间维度
  const workshopMap = new Map()
  for (const r of records) {
    const w = workshopMap.get(r.workshop) || { name: r.workshop, count: 0, person: 0, exam: 0, pass: 0 }
    w.count++; w.person += r.traineeCount; w.exam += r.examCount; w.pass += r.passCount
    workshopMap.set(r.workshop, w)
  }
  const workshopDist = [...workshopMap.values()].sort((a, b) => b.count - a.count)

  // 周内 1-7（周一~周日）维度
  const weekdayMap = new Map()
  for (const r of records) {
    const d = r.weekday || 1
    const cur = weekdayMap.get(d) || { day: d, label: WEEKDAY_LABELS[d - 1] || `周${d}`, count: 0, person: 0 }
    cur.count++; cur.person += r.traineeCount
    weekdayMap.set(d, cur)
  }
  const weekdayDist = [...weekdayMap.entries()].sort((a, b) => a[0] - b[0]).map(([d, v]) => v)

  return {
    totalSessions,
    totalTrainees,
    totalExam,
    totalPass,
    passRate,
    workshopCount: workshopDist.length,
    workshopDist,
    typeDist: countBy(records, r => r.type),
    assessDist: countBy(records, r => r.assess),
    statusDist: countBy(records, r => r.status),
    archiveDist: countBy(records, r => r.archive),
    weekdayDist,
  }
}

/* ============================================================
 * 主解析入口
 * @param {Array} rawSheets 顶层 JSON 的 sheets 数组
 * @returns {Object} 解析后的完整数据模型
 * ============================================================ */
export function parseTraining(rawSheets = []) {
  const records = []
  const workshops = []
  const dynamicValues = {
    type: new Set(), assess: new Set(), status: new Set(),
    archive: new Set(), audience: new Set(), trainer: new Set(),
  }
  const columnsBySheet = {}

  for (const raw of rawSheets) {
    const sheet = indexSheet(raw) // 幂等：已有索引则复用
    const colMap = detectColumns(sheet)
    columnsBySheet[sheet.name] = colMap
    const workshop = String(sheet.name || '未命名').trim()
    workshops.push(workshop)

    for (const row of sheet.rows || []) {
      const dateVal = row[colMap.date]
      const date = parseDate(dateVal)
      if (!date) continue // 无有效日期的行不纳入统计（如空行/合计行）

      const type = String(row[colMap.topic] ?? '').trim()
      // 完全没有课题且没有任何数值的行，视为无效行
      const traineeCount = toNumber(row[colMap.traineeCount])
      const examCount = toNumber(row[colMap.examCount])
      const passCount = toNumber(row[colMap.passCount])
      if (!type && !traineeCount && !examCount) continue

      const iso = isoWeek(date)
      const month = date.getMonth() + 1
      const rec = attachRich(sheet, {
        id: `${sheet.name}-${row._row}`,
        workshop,
        rowNo: row._row,
        dateIso: `${date.getFullYear()}-${pad2(month)}-${pad2(date.getDate())}`,
        dateLabel: `${date.getFullYear()}/${pad2(month)}/${pad2(date.getDate())}`,
        year: date.getFullYear(),
        month,
        monthKey: `${date.getFullYear()}-${pad2(month)}`,
        monthLabel: `${date.getFullYear()}年${month}月`,
        week: iso.week,
        weekKey: `${iso.year}-W${pad2(iso.week)}`,
        weekLabel: `${iso.year}-W${pad2(iso.week)}`,
        weekday: date.getDay() || 7, // 1=周一 … 7=周日
        trainer: String(row[colMap.trainer] ?? '').trim(),
        type: String(row[colMap.type] ?? '').trim(),
        audience: String(row[colMap.audience] ?? '').trim(),
        topic: type,
        status: String(row[colMap.status] ?? '').trim(),
        assess: String(row[colMap.assess] ?? '').trim(),
        traineeCount,
        examCount,
        passCount,
        archive: String(row[colMap.archive] ?? '').trim(),
        archiver: String(row[colMap.archiver] ?? '').trim(),
        images: resolveImages(row, colMap, sheet),
      }, row._row, colMap)
      records.push(rec)
      for (const k of Object.keys(dynamicValues)) {
        if (rec[k]) dynamicValues[k].add(rec[k])
      }
    }
  }

  // 动态周期列表（按时间倒序，最新在前）
  const monthKeys = [...new Set(records.map(r => r.monthKey))].sort((a, b) => b.localeCompare(a))
  const weekKeys = [...new Set(records.map(r => r.weekKey))].sort((a, b) => b.localeCompare(a))
  const months = monthKeys.map(key => {
    const rs = records.filter(r => r.monthKey === key)
    const label = rs[0]?.monthLabel || key
    return { key, label, count: rs.length, stats: aggregate(rs) }
  })
  const weeks = weekKeys.map(key => {
    const rs = records.filter(r => r.weekKey === key)
    const label = rs[0]?.weekLabel || key
    return { key, label, count: rs.length, stats: aggregate(rs) }
  })

  // 全量统计
  const overall = aggregate(records)

  return {
    workshops,
    columnsBySheet,
    dynamicValues: Object.fromEntries(
      Object.entries(dynamicValues).map(([k, v]) => [k, [...v].sort((a, b) => a.localeCompare(b, 'zh-CN'))])
    ),
    records,
    months,
    weeks,
    overall,
    totalCount: records.length,
  }
}

/** 按周期 key 取统计（月度 key 或周度 key），空集返回全量 */
export function statsForPeriod(model, dimension, key) {
  if (!model) return null
  const list = dimension === 'week' ? model.weeks : model.months
  const found = list.find(p => p.key === key)
  if (found) return { ...found.stats, key: found.key, label: found.label }
  // 未指定或找不到 → 全量
  return { ...model.overall, key: 'all', label: dimension === 'week' ? '全部周次' : '全部月份' }
}

/** 取某周期下的明细记录 */
export function recordsForPeriod(model, dimension, key) {
  if (!model) return []
  if (!key || key === 'all') return model.records
  return model.records.filter(r => (dimension === 'week' ? r.weekKey : r.monthKey) === key)
}

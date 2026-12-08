/**
 * ============================================================
 * 错漏检明细台账 JSON 解析器（完全数据驱动）
 * ============================================================
 * 设计目标：Excel 增减 sheet / 增减列 / 列取值变化时，页面无需改代码。
 *
 * 数据约定（来自 Excel→JSON 转换工具）：
 *   - 顶层 { generatedAt, totalImages, sheets: [...] }
 *   - sheet.headers: { 'A': '序号', 'B': '统计周次', ... } 列字母→表头
 *   - sheet.rows: [{ _row, 序号, 工厂, ... }]
 *   - 同一条记录可占多行：首行含完整字段，续行仅补充整改措施 / 关键词标签，
 *     但转换工具会把合并单元格的值复制到每一行，因此必须按「序号」去重。
 *
 * 关键能力：
 *   1. 列识别走别名表 + 表头包含匹配，不依赖固定列字母
 *   2. 缺陷分类 / 产生工序 / 原因分类 / 措施类型 / 闭环状态等取值全部从数据动态收集
 *   3. 日期归一化：Excel 序列号 / 'YYYY-MM-DD' / 'YYYY/MM/DD' / 'YYYY.MM.DD'
 *   4. 月度（发现日期）与业务周次（统计周次）双维度聚合
 *   5. 图片从 row[列_images] 或 cell.images 提取，src 直接取 JSON 中的真实路径
 */
import { indexSheet } from './getDataFromJson.js'
import { colLetter } from './excelRef.js'
import { attachRich, runsForValues } from './richText.js'

const BASE = ((import.meta.env && import.meta.env.BASE_URL) || '/').replace(/\/$/, '')

/** 列语义别名：仅用于识别列，不是数据取值白名单 */
const COLUMN_ALIASES = {
  seq:          ['序号', '编号', 'No', 'NO', 'no'],
  weekNo:       ['统计周次', '周次', '周别', '统计周'],
  workshop:     ['工厂', '车间', '工厂车间', '所属车间'],
  line:         ['线别', '线体', '产线', '线号'],
  date:         ['发现日期', '日期', '发现时间', '时间'],
  category:     ['缺陷分类', '缺陷类型', '不良分类', '不良类型'],
  qty:          ['漏检数量', '数量', '件数', '不良数'],
  process:      ['产生工序', '产生工位', '流出工序', '工序'],
  foundProcess: ['被发现工序', '发现工序', '检出工序', '被发现工位'],
  attribute:    ['属性', '批量属性', '问题属性'],
  cause:        ['原因分类', '原因', '根因分类', '原因类别'],
  dept:         ['责任部门', '责任单位', '归属部门'],
  owner:        ['责任人', '负责人'],
  description:  ['问题描述', '问题描述及影响', '问题描述与影响', '描述'],
  action:       ['整改措施', '整改措施内容', '措施内容', '对策'],
  measure:      ['措施类型', '整改类型', '对策类型'],
  tags:         ['关键词标签', '关键词', '标签'],
  issueImg:     ['问题图片', '问题照片', '现场图片', '现场照片'],
  proofImg:     ['整改凭证', '整改图片', '凭证图片', '闭环凭证'],
  closer:       ['闭环责任人', '闭环负责人', '跟踪责任人'],
  dueDate:      ['承诺完成日', '完成日期', '计划完成日', '承诺日期'],
  status:       ['闭环状态', '状态', '整改状态'],
  remark:       ['备注', '说明', '补充'],
}

/* ============================================================
 * 基础工具
 * ============================================================ */
function excelSerialToDate(n) {
  const ms = Math.round((Number(n) - 25569) * 86400 * 1000)
  return new Date(ms)
}

function parseDate(v) {
  if (v == null || v === '') return null
  if (typeof v === 'number' || /^\d+(\.\d+)?$/.test(String(v).trim())) {
    const d = excelSerialToDate(v)
    return Number.isNaN(d.getTime()) ? null : d
  }
  const s = String(v).trim().replace(/[年月.]/g, '-').replace(/日/g, '')
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}

function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  return {
    year: t.getUTCFullYear(),
    week: Math.ceil(((t - yearStart) / 86400000 + 1) / 7),
  }
}

const pad2 = n => String(n).padStart(2, '0')
const text = v => (v == null ? '' : String(v).trim())
const toNumber = v => {
  if (v == null || v === '') return 0
  const n = Number(String(v).replace(/[^\d.\-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

/** 业务周次优先取「统计周次」，缺失时回退到日期 ISO 周 */
function weekInfo(rawWeek, date) {
  const m = text(rawWeek).match(/(\d+)/)
  if (m) {
    const n = Number(m[1])
    if (n >= 1 && n <= 53) {
      return { key: `${date.getFullYear()}-W${pad2(n)}`, label: text(rawWeek) || `W${n}`, no: n }
    }
  }
  const iso = isoWeek(date)
  return { key: `${iso.year}-W${pad2(iso.week)}`, label: `W${iso.week}`, no: iso.week }
}

function dateInfo(date) {
  const month = date.getMonth() + 1
  return {
    dateIso: `${date.getFullYear()}-${pad2(month)}-${pad2(date.getDate())}`,
    dateLabel: `${date.getFullYear()}/${pad2(month)}/${pad2(date.getDate())}`,
    year: date.getFullYear(),
    month,
    monthKey: `${date.getFullYear()}-${pad2(month)}`,
    monthLabel: `${date.getFullYear()}年${month}月`,
  }
}

/* ============================================================
 * 列识别
 * ============================================================ */
function matchColumn(header, used) {
  const h = text(header)
  if (!h || used.has(h)) return null
  // 精确匹配优先
  for (const [key, names] of Object.entries(COLUMN_ALIASES)) {
    if (used.has(key)) continue
    if (names.some(n => n === h)) { used.add(key); return key }
  }
  return null
}

function detectColumns(sheet) {
  const headers = sheet.headers || {}
  const used = new Set()
  const colMap = {}
  for (const h of Object.values(headers)) {
    const key = matchColumn(h, used)
    if (key) colMap[key] = h
  }
  // 包含匹配兜底（表头带括号/后缀时仍可识别）
  for (const [key, names] of Object.entries(COLUMN_ALIASES)) {
    if (colMap[key]) continue
    for (const h of Object.values(headers)) {
      const hs = text(h)
      if (!hs || Object.values(colMap).includes(h)) continue
      if (names.some(n => hs.includes(n))) { colMap[key] = h; break }
    }
  }
  // 列字母索引（图片列需要从 cell.images 取值）
  const letters = {}
  for (const [letter, h] of Object.entries(headers)) {
    if (h) letters[h] = letter
  }
  colMap._letters = letters
  colMap._imageCols = Object.values(headers).filter(h => h && /图片|照片|影像|凭证/.test(text(h)))
  return colMap
}

/* ============================================================
 * 图片解析：id 引用 / cell.images / dispimg 全部兼容
 * ============================================================ */
function resolveImages(row, colMap, sheet, header) {
  const out = []
  const seen = new Set()
  const col = colMap[header]
  if (!col) return out

  const refs = []
  const rowRefs = row[`${col}_images`]
  if (Array.isArray(rowRefs)) refs.push(...rowRefs)
  else if (rowRefs) refs.push(rowRefs)

  const letter = colMap._letters?.[col]
  const cell = letter ? sheet.cells?.[`${letter}${row._row}`] : null
  if (Array.isArray(cell?.images)) refs.push(...cell.images)

  for (const ref of refs) {
    const img = sheet.imgById?.get(ref)
    if (!img) continue
    const src = text(img.src || img.path || '').replace(/^\/+/, '')
    if (!src) continue
    const url = `${BASE}/${src}`
    if (seen.has(url)) continue
    seen.add(url)
    out.push({ thumb: url, full: url, alt: text(img.descr) || col })
  }
  return out
}

/** 把续行里的整改措施 / 关键词合并进同一条记录 */
function uniqueList(items) {
  return [...new Set(items.map(text).filter(Boolean))]
}

/* ============================================================
 * 聚合统计
 * @param {Array} records 明细记录
 * @param {Object} meta 全量维度字典（保证零缺陷车间/线体也出现）
 * ============================================================ */
function countBy(records, getter, weight = () => 1) {
  const m = new Map()
  for (const r of records) {
    const key = text(getter(r)) || '未分类'
    m.set(key, (m.get(key) || 0) + weight(r))
  }
  return [...m.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'zh-CN'))
}

export function aggregate(records = [], meta = {}) {
  const workshops = meta.workshops || []
  const lineCombos = meta.lineCombos || []
  const totalQty = records.reduce((s, r) => s + r.qty, 0)
  const totalCount = records.length
  const qtyRatio = (v, total) => (total > 0 ? +(v / total * 100).toFixed(1) : 0)

  // 车间维度：用全量车间打底，保证零数据车间也显示
  const wsMap = new Map(workshops.map(w => [w, { name: w, qty: 0, count: 0 }]))
  for (const r of records) {
    const cur = wsMap.get(r.workshop) || { name: r.workshop, qty: 0, count: 0 }
    cur.qty += r.qty
    cur.count += 1
    wsMap.set(r.workshop, cur)
  }
  const workshopDist = [...wsMap.values()].sort((a, b) => b.qty - a.qty)

  // 线体维度：工厂·线别组合
  const lineMap = new Map(lineCombos.map(l => [l, { name: l, qty: 0, count: 0, workshop: l.split('·')[0] }]))
  for (const r of records) {
    const cur = lineMap.get(r.lineKey) || { name: r.lineKey, qty: 0, count: 0, workshop: r.workshop }
    cur.qty += r.qty
    cur.count += 1
    lineMap.set(r.lineKey, cur)
  }
  const lineDist = [...lineMap.values()].sort((a, b) => b.qty - a.qty)

  const top2Qty = workshopDist.slice(0, 2).reduce((s, w) => s + w.qty, 0)
  const batchCount = records.filter(r => /批量/.test(r.attribute) && !/非批量/.test(r.attribute)).length
  const closedCount = records.filter(r => /已闭环|已完成|关闭/.test(r.status)).length
  const measureValues = records.flatMap(r => r.measures.length ? r.measures : (r.measure ? [r.measure] : []))
  const tagValues = records.flatMap(r => r.tags)

  return {
    totalQty,
    totalCount,
    workshopCount: workshopDist.filter(w => w.count > 0).length,
    lineCount: lineDist.filter(l => l.count > 0).length,
    zeroLineCount: lineDist.filter(l => l.count === 0).length,
    topWorkshop: workshopDist[0] || null,
    topLine: lineDist[0] || null,
    concentration: qtyRatio(top2Qty, totalQty),
    batchCount,
    closedCount,
    closeRate: qtyRatio(closedCount, totalCount),
    workshopDist,
    lineDist,
    categoryDist: countBy(records, r => r.category, r => r.qty),
    processDist: countBy(records, r => r.process, r => r.qty),
    foundDist: countBy(records, r => r.foundProcess, r => r.qty),
    causeDist: countBy(records, r => r.cause, r => r.qty),
    measureDist: countBy(measureValues.map(v => ({ name: v })), x => x.name),
    tagDist: countBy(tagValues.map(v => ({ name: v })), x => x.name),
    statusDist: countBy(records, r => r.status, r => 1),
    deptDist: countBy(records, r => r.dept, r => r.qty),
    attributeDist: countBy(records, r => r.attribute, r => 1),
    ownerDist: countBy(records, r => r.owner, r => r.qty),
  }
}

/* ============================================================
 * 主解析入口
 * @param {Array} rawSheets 顶层 JSON 的 sheets 数组
 * ============================================================ */
export function parseDefect(rawSheets = []) {
  const records = []
  const dynamic = new Map()
  const labels = {}
  const workshopsSet = new Set()
  const linesSet = new Set()
  const lineCombosSet = new Set()

  const addDynamic = (key, values) => {
    if (!values) return
    for (const v of Array.isArray(values) ? values : [values]) {
      const s = text(v)
      if (!s) continue
      if (!dynamic.has(key)) dynamic.set(key, new Set())
      dynamic.get(key).add(s)
    }
  }

  for (const raw of rawSheets || []) {
    const sheet = indexSheet(raw)
    const colMap = detectColumns(sheet)
    // 没有序号 / 日期 / 数量列的 sheet（如「基础数据」字典页）直接跳过
    if (!colMap.seq || !colMap.date || !colMap.qty) continue
    for (const key of ['seq', 'weekNo', 'workshop', 'line', 'date', 'category', 'qty', 'process',
      'foundProcess', 'attribute', 'cause', 'dept', 'owner', 'description', 'action', 'measure',
      'tags', 'issueImg', 'proofImg', 'closer', 'dueDate', 'status', 'remark']) {
      if (colMap[key] && !labels[key]) labels[key] = colMap[key]
    }

    // 按序号聚合物理行：首行提供完整字段，续行补充措施与标签
    const grouped = new Map()
    for (const row of sheet.rows || []) {
      const seq = text(row[colMap.seq])
      if (!seq || seq === 'NaN') continue
      if (!grouped.has(seq)) grouped.set(seq, [])
      grouped.get(seq).push(row)
    }

    for (const [seq, rows] of grouped) {
      const first = rows[0]
      const date = parseDate(first[colMap.date])
      if (!date) continue
      const qty = toNumber(first[colMap.qty])
      const category = text(first[colMap.category])
      const workshop = text(first[colMap.workshop]) || '未分类'
      const line = text(first[colMap.line]) || '未分类'
      if (!qty && !category) continue

      const d = dateInfo(date)
      const w = weekInfo(first[colMap.weekNo], date)
      const lineKey = `${workshop}·${line}`
      const rec = attachRich(sheet, {
        id: `${sheet.name}-${seq}`,
        seq,
        rowNo: first._row,
        workshop,
        line,
        lineKey,
        ...d,
        weekKey: w.key,
        weekLabel: w.label,
        weekNo: w.no,
        category,
        qty,
        process: text(first[colMap.process]),
        foundProcess: text(first[colMap.foundProcess]),
        attribute: text(first[colMap.attribute]),
        cause: text(first[colMap.cause]),
        dept: text(first[colMap.dept]),
        owner: text(first[colMap.owner]),
        description: text(first[colMap.description]),
        actions: uniqueList(rows.map(r => r[colMap.action])),
        measures: uniqueList(rows.map(r => r[colMap.measure])),
        tags: uniqueList(rows.map(r => r[colMap.tags])),
        issueImages: resolveImages(first, colMap, sheet, 'issueImg'),
        proofImages: resolveImages(first, colMap, sheet, 'proofImg'),
        closer: text(first[colMap.closer]),
        dueDate: (() => {
          const dd = parseDate(first[colMap.dueDate])
          return dd ? `${dd.getFullYear()}-${pad2(dd.getMonth() + 1)}-${pad2(dd.getDate())}` : ''
        })(),
        status: text(first[colMap.status]),
        remark: text(first[colMap.remark]),
      }, first._row, colMap)
      // 整改措施为多行聚合，逐条挂对应 runs
      rec.actionsRich = runsForValues(sheet, rows, colMap.action, rec.actions)
      records.push(rec)
      workshopsSet.add(workshop)
      linesSet.add(line)
      lineCombosSet.add(lineKey)

      addDynamic('category', category)
      addDynamic('process', rec.process)
      addDynamic('foundProcess', rec.foundProcess)
      addDynamic('cause', rec.cause)
      addDynamic('measure', rec.measures)
      addDynamic('tags', rec.tags)
      addDynamic('status', rec.status)
      addDynamic('attribute', rec.attribute)
      addDynamic('dept', rec.dept)
      addDynamic('owner', rec.owner)
      addDynamic('workshop', workshop)
      addDynamic('line', line)
    }
  }

  records.sort((a, b) => a.dateIso.localeCompare(b.dateIso) || a.seq.localeCompare(b.seq, 'zh-CN', { numeric: true }))

  const meta = {
    workshops: [...workshopsSet].sort((a, b) => a.localeCompare(b, 'zh-CN')),
    lines: [...linesSet].sort((a, b) => a.localeCompare(b, 'zh-CN')),
    lineCombos: [...lineCombosSet].sort((a, b) => a.localeCompare(b, 'zh-CN')),
    labels,
  }

  const monthKeys = [...new Set(records.map(r => r.monthKey))].sort((a, b) => b.localeCompare(a))
  const weekKeys = [...new Set(records.map(r => r.weekKey))].sort((a, b) => b.localeCompare(a))
  const months = monthKeys.map(key => {
    const rs = records.filter(r => r.monthKey === key)
    return { key, label: rs[0]?.monthLabel || key, count: rs.length, stats: aggregate(rs, meta) }
  })
  const weeks = weekKeys.map(key => {
    const rs = records.filter(r => r.weekKey === key)
    return { key, label: rs[0]?.weekLabel || key, count: rs.length, stats: aggregate(rs, meta) }
  })

  return {
    meta,
    labels,
    dynamicValues: Object.fromEntries(
      [...dynamic.entries()].map(([k, v]) => [k, [...v].sort((a, b) => a.localeCompare(b, 'zh-CN'))])
    ),
    records,
    months,
    weeks,
    overall: aggregate(records, meta),
    totalCount: records.length,
    generatedAt: rawSheets?.generatedAt || '',
  }
}

/** 按周期 key 取统计，空集返回全量 */
export function statsForPeriod(model, dimension, key) {
  if (!model) return null
  const list = dimension === 'week' ? model.weeks : model.months
  const found = list.find(p => p.key === key)
  if (found) return { ...found.stats, key: found.key, label: found.label }
  return {
    ...model.overall,
    key: 'all',
    label: dimension === 'week' ? '全部周次' : '全部月份',
  }
}

/** 取某周期下的明细记录 */
export function recordsForPeriod(model, dimension, key) {
  if (!model) return []
  if (!key || key === 'all') return model.records
  return model.records.filter(r => (dimension === 'week' ? r.weekKey : r.monthKey) === key)
}

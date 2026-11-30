/**
 * 体系变更管理（4M 变更）解析
 * 数据源：public/data/变更明细.json（Excel 转 JSON 服务导出，sheet「4M变更明细」）
 * 表头（R1）：序号 | 周度 | 工厂 | 线体 | 变更次数 | 本周完成情况 | 变更分类 | 变更事项 | 变更前 | 变更后 | 备注
 * 数据行：R2 起，每行一条变更记录（变更次数可能 >1）
 */
import { loadSheet } from './dataLoader.js'

/** 明细分类 → 大屏展示大类归一（源表手工填写，存在同义/细化写法） */
const TYPE_MAP = {
  '设备变更': '设备变更',
  '焊房振镜更换': '设备变更',
  'OCV探针更换': '设备变更',
  '物料变更': '物料变更',
  '工艺变更': '工艺变更',
  '工艺验证': '工艺变更',
  '工艺验证涂胶': '工艺变更',
  '检验方法': '检验方法',
  '检验方法变更': '检验方法',
  '测试方案': '测试方案',
  '测试方案变更': '测试方案',
  '电压范围': '参数调整',
  '电压范围变更': '参数调整',
}

/** 归一大类的固定排序与语义色（index 对应 chartC 色板顺序） */
const TYPE_ORDER = ['设备变更', '物料变更', '工艺变更', '参数调整', '测试方案', '检验方法']

function str(v) {
  if (v == null) return ''
  return String(v).trim()
}

function toNum(v) {
  const n = Number(str(v))
  return isFinite(n) ? n : 0
}

function weekNo(w) {
  const m = /W(\d+)/i.exec(str(w))
  return m ? Number(m[1]) : 0
}

function buildChanges(sheet) {
  const cells = sheet.cells || {}
  const maxRow = sheet.dimensions?.maxRow || 0
  const items = []
  for (let r = 2; r <= maxRow; r++) {
    const get = (col) => {
      const c = cells[`${col}${r}`]
      if (!c) return ''
      return typeof c === 'object' ? str(c.value) : str(c)
    }
    const content = get('H')
    if (!content) continue
    const category = get('G')
    const week = get('B')
    items.push({
      row: r,
      seq: toNum(get('A')) || r - 1,
      week,
      weekNo: weekNo(week),
      factory: get('C'),
      line: get('D'),
      count: toNum(get('E')) || 1,
      status: get('F') || '完成',
      category,
      type: TYPE_MAP[category] || category || '其他',
      content: content.replace(/^W\d+\s*/, ''), // 去掉事项开头冗余的周度前缀
      before: get('I'),
      after: get('J'),
      remark: get('K'),
    })
  }

  // 周度升序（W43 → W46），同周内按工厂 + 序号稳定排序
  const weeks = [...new Set(items.map((it) => it.week))].filter(Boolean)
    .sort((a, b) => weekNo(a) - weekNo(b))
  const latestWeek = weeks[weeks.length - 1] || ''
  items.sort((a, b) => a.weekNo - b.weekNo || (a.factory || '').localeCompare(b.factory || '') || a.seq - b.seq)

  const latestItems = items.filter((it) => it.week === latestWeek)
  const latestTotal = latestItems.reduce((s, it) => s + it.count, 0)
  const doneCount = items.filter((it) => it.status === '完成').length
  const factories = [...new Set(items.map((it) => it.factory))].filter(Boolean).sort()
  const typeDistAll = TYPE_ORDER
    .map((t) => ({ name: t, count: latestItems.filter((it) => it.type === t).reduce((s, it) => s + it.count, 0) }))
    .filter((d) => d.count > 0)
  const maxType = typeDistAll.reduce((mx, d) => Math.max(mx, d.count), 0)

  const factoryDist = factories
    .map((f) => ({ name: f, count: latestItems.filter((it) => it.factory === f).reduce((s, it) => s + it.count, 0) }))
    .sort((a, b) => b.count - a.count)

  // 周度趋势：每周各工厂变更次数
  const weekTrend = weeks.map((w) => {
    const wk = items.filter((it) => it.week === w)
    const byFactory = {}
    factories.forEach((f) => { byFactory[f] = wk.filter((it) => it.factory === f).reduce((s, it) => s + it.count, 0) })
    return { week: w, weekNo: weekNo(w), total: Object.values(byFactory).reduce((s, n) => s + n, 0), byFactory }
  })

  // 车间摘要（最新周）：变更数 + 高频类型 + 代表事项
  const summary = factoryDist.map((f) => {
    const fi = latestItems.filter((it) => it.factory === f.name)
    const typeCount = {}
    fi.forEach((it) => { typeCount[it.type] = (typeCount[it.type] || 0) + it.count })
    const topTypes = Object.entries(typeCount).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([t, n]) => `${t}${n}次`)
    const highlights = fi.slice(0, 4).map((it) => it.content.slice(0, 22))
    return { name: f.name, count: f.count, topTypes, highlights }
  })

  return {
    items,
    weeks,
    latestWeek,
    latestWeekNo: weekNo(latestWeek),
    factories,
    kpi: {
      latestTotal,
      latestCount: latestItems.length,
      totalAll: items.reduce((s, it) => s + it.count, 0),
      doneRate: items.length ? Math.round((doneCount / items.length) * 100) : 0,
      factoryCount: latestItems.filter((it) => it.factory).length ? factories.length : 0,
      topFactory: factoryDist[0] || null,
      topType: typeDistAll[0] || null,
    },
    typeDist: typeDistAll,
    factoryDist,
    weekTrend,
    summary,
    maxType,
  }
}

export async function loadChanges() {
  const sheet = await loadSheet('change', 0)
  const data = buildChanges(sheet)
  if (!data.items.length) throw new Error('变更明细.json 未解析到任何数据行')
  return data
}

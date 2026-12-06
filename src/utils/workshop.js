/**
 * 车间名称统一归一。
 *
 * 同一车间在不同数据源里写法不同：
 *   - 周报源数据（一次交检率段）：A1集成车间 / A2集成车间 / …
 *   - 一次交检 TOP 台账：A1 / A2 / …
 *
 * 归一为短名（A1 / A2 / …），让汇总数据与 TOP 台账共用同一车间维度。
 * 合计行保留，供周报取全量合计使用。
 */
export function normalizeWorkshop(value) {
  let s = String(value ?? '').trim()
  if (!s) return ''
  if (/^(合计|总计|小计)$/.test(s)) return s
  s = s.replace(/[\s\u3000]*集成车间[\s\u3000]*$/, '')
  s = s.replace(/[\s\u3000]*车间[\s\u3000]*$/, '')
  return s.trim()
}

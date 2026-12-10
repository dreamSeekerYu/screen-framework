import { ref, reactive, computed, onMounted } from 'vue'
import { loadPackData } from '@/utils/parsePack.js'
import { buildPackInsight } from '@/utils/packRiskRules.js'

/**
 * Pack 页面数据层：加载 pack 数据、派生客户列表与风险引擎结果
 */
export function usePackData() {
  const loading = ref(true)
  const loadError = ref('')
  const packData = reactive({
    asOf: '',
    customers: [],
    peak0km: { value: 0 },
    peak3m: { value: 0 },
    peak12m: { value: 0 },
    totalCustomers: 0
  })
  const activeClient = ref('A1')

  const a1 = computed(() => packData.customers.find(c => c.key === 'A1'))
  const a2 = computed(() => packData.customers.find(c => c.key === 'A2'))
  const a3 = computed(() => packData.customers.find(c => c.key === 'A3'))
  const m5 = computed(() => packData.customers.find(c => c.key === 'M5'))
  const m6 = computed(() => packData.customers.find(c => c.key === 'M6'))

  /** 当前选中客户：按 activeClient 动态取任意客户（含新增 sheet），不再限于 A1/A2/A3 */
  const currentCustomer = computed(() =>
    packData.customers.find(c => c.key === activeClient.value) || null
  )
  /** currentA 兼容别名：四周期(A型)客户直接用；老 M6 结构返回 null 由专用组件接管 */
  const currentA = computed(() => {
    const c = currentCustomer.value
    return c && !c.isM6 ? c : null
  })

  /** 客户选择项：全部由数据源生成，新增 sheet 自动进入 Tab */
  const clientTabs = computed(() =>
    (packData.customers || []).map(c => ({ key: c.key, label: c.meta.tabLabel || c.meta.name }))
  )

  /* ========== 风险规则引擎（问题清单/结论/建议/评分/雷达 全部数据驱动） ========== */
  const insight = computed(() => {
    if (!packData.customers.length) return null
    return buildPackInsight(packData.customers)
  })

  /** 按客户 key 取风险评分与等级 */
  function riskOf(custKey) {
    const r = insight.value?.riskScores.find(x => x.custKey === custKey)
    return r || { score: 100, level: 'success', text: '达标' }
  }
  const currentRisk = computed(() => currentCustomer.value
    ? riskOf(currentCustomer.value.key)
    : { score: 100, level: 'success', text: '达标' })

  async function load() {
    try {
      loading.value = true
      const d = await loadPackData()
      Object.assign(packData, d)
      // 默认选中第一个客户；若记住的 key 不在数据中则回退，避免空白页
      if (!packData.customers.find(c => c.key === activeClient.value) && packData.customers.length) {
        activeClient.value = packData.customers[0].key
      }
    } catch (e) {
      console.error(e)
      loadError.value = e.message || '未知错误'
    } finally {
      loading.value = false
    }
  }

  onMounted(load)

  return {
    loading,
    loadError,
    packData,
    activeClient,
    a1,
    a2,
    a3,
    m5,
    m6,
    currentCustomer,
    currentA,
    clientTabs,
    insight,
    riskOf,
    currentRisk,
    load
  }
}

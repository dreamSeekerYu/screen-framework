<template>
  <div class="pack-tab-panel">
    <PackClientTabs
      :clients="clients"
      :active-client="activeClient"
      :window-tabs="windowTabs"
      :time-window="timeWindow"
      @select-client="$emit('select-client', $event)"
      @select-window="$emit('select-window', $event)"
    />

    <!-- 四周期通用详情：A1/A2/A3/M5/新增sheet 统一走 0KM/3MIS/6MIS/12MIS 四周期 -->
    <PackADetail
      v-if="currentA"
      :customer="currentA"
      :risk="currentRisk"
      :charts="currentACharts"
      :weeks="currentAWeeks"
      :rows="currentARows"
      :conclusion="currentConclusion"
      @open-table="openTable('a')"
    />

    <!-- 老式 M6（外观/性能两维）专用详情：数据补齐四周期后会自动走上面的通用四周期视图 -->
    <PackM6Detail
      v-else-if="currentCustomer && currentCustomer.isM6"
      :customer="currentCustomer"
      :risk="currentRisk"
      :chart-option="m6ChartOption"
      :table-headers="m6TableHeaders"
      :table-rows="m6TableRows"
      :peak-delivery="m6PeakDelivery"
      :conclusion="m6Conclusion"
      @open-table="openTable('m6')"
    />

    <PackTableDetail
      v-model="tableOpen"
      :title="activeTable?.title || '详细数据表'"
      :headers="activeTable?.headers || []"
      :rows="activeTable?.rows || []"
      :customer-name="customerName"
      :risk-text="riskText"
    />
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import PackClientTabs from './PackClientTabs.vue'
import PackADetail from './PackADetail.vue'
import PackM6Detail from './PackM6Detail.vue'
import PackTableDetail from './PackTableDetail.vue'

const props = defineProps({
  clients: { type: Array, required: true },
  activeClient: { type: String, default: '' },
  windowTabs: { type: Array, required: true },
  timeWindow: { type: String, default: '' },

  currentCustomer: { type: Object, default: null },
  currentRisk: { type: Object, required: true },
  currentA: { type: Object, default: null },
  currentACharts: { type: Array, default: () => [] },
  currentAWeeks: { type: Array, default: () => [] },
  currentARows: { type: Array, default: () => [] },
  currentConclusion: { type: String, default: '' },

  m6: { type: Object, default: null },
  m6Risk: { type: Object, required: true },
  m6ChartOption: { type: Object, default: () => ({}) },
  m6TableHeaders: { type: Array, default: () => [] },
  m6TableRows: { type: Array, default: () => [] },
  m6PeakDelivery: { type: Object, default: () => ({ value: 0, week: '' }) },
  m6Conclusion: { type: String, default: '' },

  /** 规范化后的详细数据表（由 index.vue 透传） */
  aTable: { type: Object, default: null },
  m6Table: { type: Object, default: null },
})
const emit = defineEmits(['select-client', 'select-window', 'table-open-change'])

const tableOpen = ref(false)
const tableKind = ref('a')
const activeTable = computed(() => tableKind.value === 'm6' ? props.m6Table : props.aTable)

const customerName = computed(() =>
  props.currentCustomer?.meta?.fullName || props.currentCustomer?.meta?.name || '')
const riskText = computed(() => props.currentRisk
  ? `${props.currentRisk.text} · ${props.currentRisk.score}分` : '')

function openTable(kind) {
  tableKind.value = kind
  tableOpen.value = true
}

// 弹窗开合上报，供主页面在弹窗期间暂停轮播，避免客户被切走导致表格内容跳变
watch(tableOpen, v => emit('table-open-change', v))
</script>

<template>
  <!-- A1/A2/A3 详情：通用A型布局 -->
  <div v-if="customer" class="pack-detail-card">
    <div class="detail-head">
      <h3 class="detail-title">{{ customer.meta.fullName }} - 质量表现详情</h3>
      <div class="detail-head-actions">
        <button type="button" class="pack-table-entry" @click="$emit('open-table')">
          <span class="pte-icon">▦</span>
          <span class="pte-text">查看详细数据</span>
        </button>
        <StatusTag :type="risk.level" effect="light" size="small" :text="`${risk.text} · ${risk.score}分`" />
      </div>
    </div>

    <div class="detail-chart-grid">
      <ScreenCard v-for="p in charts" :key="p.key" class="detail-chart-block" :show-corners="false">
        <template #title>
          <div class="detail-sub-title">{{ p.title }}</div>
        </template>
        <div class="chart-box-h240">
          <BaseChart :option="p.option" />
        </div>
      </ScreenCard>
    </div>

    <div v-if="conclusion" class="detail-note note-blue">
      <h4>质量结论（由数据自动生成）</h4>
      <p>{{ conclusion }}</p>
    </div>
  </div>
</template>

<script setup>
import StatusTag from '@/components/common/StatusTag.vue'
import ScreenCard from '@/components/common/ScreenCard.vue'
import BaseChart from '@/components/chart/BaseChart.vue'

defineProps({
  customer: { type: Object, default: null },
  risk: { type: Object, required: true },
  charts: { type: Array, default: () => [] },
  weeks: { type: Array, default: () => [] },
  rows: { type: Array, default: () => [] },
  conclusion: { type: String, default: '' }
})
defineEmits(['open-table'])
</script>

<template>
  <div class="detail-toolbar">
    <div class="detail-toolbar__filters">
      <!-- 周期选择：统一标签 + PeriodSelect -->
      <label v-if="showPeriod" class="detail-toolbar__field">
        <span class="detail-toolbar__label">{{ dimension === 'week' ? '周次' : '月份' }}</span>
        <PeriodSelect :model-value="period" @update:model-value="$emit('update:period', $event)"
                      :options="periodOptions" :all-label="periodAllLabel"
                      :title="`选择${dimension === 'week' ? '周次' : '月份'}`" />
      </label>
      <!-- 车间选择：统一标签 + PeriodSelect -->
      <label v-if="showWorkshop" class="detail-toolbar__field">
        <span class="detail-toolbar__label">{{ workshopLabel }}</span>
        <PeriodSelect :model-value="workshop" @update:model-value="$emit('update:workshop', $event)"
                      :options="workshopOptions" :all-label="workshopAllLabel" title="选择车间" />
      </label>
      <!-- 各页差异化控件（tabs / 岗位 / 搜索 / 上下条导航等） -->
      <slot name="extra" />
    </div>
    <button class="detail-toolbar__back" type="button" @click="$emit('back')">返回大屏</button>
  </div>
</template>

<script setup>
import PeriodSelect from './PeriodSelect.vue'

/**
 * 明细弹窗通用工具栏：统一「周期 / 车间 / 返回」三件套的标签、间距与样式。
 * 各页特有控件（tab、岗位、搜索、翻页）通过 #extra 插槽插入，保留差异的同时消除重复。
 */
defineProps({
  dimension: { type: String, default: 'week' },
  period: { type: [String, Number], default: '' },
  periodOptions: { type: Array, default: () => [] },
  periodAllLabel: { type: String, default: '全部' },
  showPeriod: { type: Boolean, default: true },
  workshop: { type: [String, Number], default: '' },
  workshopOptions: { type: Array, default: () => [] },
  workshopAllLabel: { type: String, default: '全部车间' },
  workshopLabel: { type: String, default: '车间' },
  showWorkshop: { type: Boolean, default: true },
})
defineEmits(['update:period', 'update:workshop', 'back'])
</script>

<style scoped lang="scss">
.detail-toolbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
  flex-wrap: wrap;

  &__filters {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  &__field {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  &__label {
    font-size: $font-xs;
    color: var(--color-text-secondary);
    white-space: nowrap;
  }

  &__back {
    height: $font-xl + 4px;
    padding: 0 14px;
    border: 1px solid var(--color-border);
    border-radius: $radius-md;
    background: var(--color-bg-soft);
    color: var(--color-text-primary);
    font-size: $font-sm;
    font-family: inherit;
    cursor: pointer;
    transition: background 0.2s ease;

    &:hover { background: var(--color-bg-hover); color: var(--color-primary); }
  }
}
</style>

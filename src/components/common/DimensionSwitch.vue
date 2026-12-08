<template>
  <div class="dim-switch" role="group" aria-label="统计维度">
    <button
      v-for="d in options"
      :key="d.value"
      type="button"
      class="dim-switch__btn"
      :class="{ 'is-active': modelValue === d.value }"
      :aria-pressed="modelValue === d.value"
      @click="choose(d.value)"
    >{{ d.label }}</button>
  </div>
</template>

<script setup>
const props = defineProps({
  modelValue: { type: String, default: 'week' },
  options: {
    type: Array,
    default: () => [
      { value: 'week', label: '周度' },
      { value: 'month', label: '月度' },
    ],
  },
})
const emit = defineEmits(['update:modelValue'])

function choose(value) {
  if (value === props.modelValue) return
  emit('update:modelValue', value)
}
</script>

<style scoped lang="scss">
.dim-switch {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--color-border-light);
  border-radius: 20px;
  background: var(--color-bg-soft);
}

.dim-switch__btn {
  min-width: 52px;
  padding: 5px 12px;
  font-size: 12px;
  font-family: inherit;
  line-height: 1.4;
  white-space: nowrap;
  cursor: pointer;
  color: var(--color-text-secondary);
  background: transparent;
  border: none;
  border-radius: 16px;
  transition: color .18s, background .18s, box-shadow .18s;

  &:hover { color: var(--color-text-primary); background: var(--color-bg-hover); }

  &.is-active {
    color: var(--color-on-primary);
    background: var(--color-primary);
    font-weight: 600;
    box-shadow: 0 2px 8px color-mix(in srgb, var(--color-primary) 26%, transparent);
  }

  &:focus-visible { outline: 2px solid var(--color-primary-light); outline-offset: 2px; }
}
</style>

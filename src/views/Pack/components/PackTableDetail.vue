<template>
  <Teleport to="body">
    <Transition name="ptd-fade">
      <div v-if="modelValue" class="ptd-mask" @click.self="close">
        <div class="ptd-panel">
          <div class="ptd-head">
            <div class="ptd-head-main">
              <h2 class="ptd-title">{{ title }}</h2>
              <p class="ptd-sub">
                <b class="ptd-sub-count">{{ rowCount }}</b> 个周期 × {{ colCount }} 项指标 · 由近到远
                <span class="ptd-sep">·</span> {{ customerName || '客户' }}
                <span v-if="riskText" class="ptd-sep">·</span> {{ riskText }}
              </p>
            </div>
            <div class="ptd-head-actions">
              <DetailToolbar :show-period="false" :show-workshop="false" @back="close" />
            </div>
          </div>

          <div class="ptd-table-wrap">
            <table class="ptd-table">
              <colgroup>
                <col class="ptd-col-period" />
                <col v-for="(_, i) in dataCols" :key="i" />
              </colgroup>
              <thead>
                <tr>
                  <th v-for="(h, i) in headers" :key="i" :class="{ 'is-left': i === 0 }">
                    <template v-if="String(h).includes('\n')">
                      <span class="ptd-th-main">{{ String(h).split('\n')[0] }}</span>
                      <span class="ptd-th-sub">{{ String(h).split('\n')[1] }}</span>
                    </template>
                    <template v-else>{{ h }}</template>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, ri) in rows" :key="ri">
                  <td class="is-left is-name">{{ row.name }}</td>
                  <td v-for="(c, ci) in row.cells" :key="ci" :class="cellClass(c)">
                    <span v-if="c.pill" class="cc-status" :class="`status-${c.pill}`">{{ c.text }}</span>
                    <template v-else>{{ c.text }}</template>
                  </td>
                </tr>
                <tr v-if="!rows.length"><td class="ptd-empty" :colspan="headers.length">暂无数据</td></tr>
              </tbody>
            </table>
          </div>

          <div class="ptd-foot">
            <span class="ptd-tips">
              <kbd class="ptd-key">Esc</kbd> 返回大屏
              <i class="ptd-tip-sep"></i>
              指标、周期与目标均从 JSON 动态生成
            </span>
            <span class="ptd-page">{{ title }}</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount, watch } from 'vue'
import DetailToolbar from '@/components/common/DetailToolbar.vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  /** 弹窗标题（客户名 + 数据表） */
  title: { type: String, default: '详细数据表' },
  /** 表头（转置后）：['周期', ...指标名]；含 \n 时第二行为目标/单位副标注 */
  headers: { type: Array, default: () => [] },
  /** 行（转置后）：[{ name:周期, cells:[{ text, color, pill }] }] */
  rows: { type: Array, default: () => [] },
  customerName: { type: String, default: '' },
  riskText: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue'])

const rowCount = computed(() => props.rows.length)
const colCount = computed(() => Math.max(0, props.headers.length - 1))
const dataCols = computed(() => props.headers.slice(1))

function cellClass(c) {
  const cls = []
  if (c.color) cls.push(c.color)
  if (c.pill) cls.push('is-pill')
  return cls
}

function close() { emit('update:modelValue', false) }

function onKeydown(e) {
  if (!props.modelValue) return
  if (e.key === 'Escape') { e.preventDefault(); close() }
}

watch(() => props.modelValue, v => {
  document.body.style.overflow = v ? 'hidden' : ''
})
onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})
</script>

<style scoped lang="scss">
@mixin thin-scrollbar {
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--color-primary) 35%, transparent) transparent;
  &::-webkit-scrollbar { width: 7px; height: 7px; }
  &::-webkit-scrollbar-thumb { border-radius: 4px; background: color-mix(in srgb, var(--color-primary) 35%, transparent); }
  &::-webkit-scrollbar-track { background: transparent; }
}

.ptd-mask {
  position: fixed; inset: 0; z-index: 2000;
  background: var(--overlay-bg);
  backdrop-filter: blur(2px);
}
.ptd-panel {
  position: absolute; inset: 48px 72px;
  display: flex; flex-direction: column;
  background: var(--color-bg-card);
  color: var(--color-text-primary);
  border: 1px solid var(--color-border-light);
  border-radius: 14px;
  box-shadow: var(--shadow-dialog);
  overflow: hidden;
  &::before {
    content: ''; position: absolute; inset: 0 0 auto; height: 3px; z-index: 2;
    background: linear-gradient(90deg, var(--color-primary), var(--color-accent));
  }
}

.ptd-head {
  flex: 0 0 auto; display: flex; align-items: flex-start; justify-content: space-between;
  gap: 16px; padding: 18px 24px 14px;
}
.ptd-head-main { min-width: 0; }
.ptd-title { margin: 0; font-size: 20px; font-weight: 700; color: var(--color-text-primary); }
.ptd-sub { margin: 6px 0 0; font-size: 12px; color: var(--color-text-muted); }
.ptd-sub-count {
  display: inline-block; padding: 1px 8px; margin-right: 4px; border-radius: 10px;
  color: var(--color-on-primary); background: var(--color-primary); font-weight: 700;
}
.ptd-sep { margin: 0 4px; color: var(--color-border); }
.ptd-head-actions { flex: 0 0 auto; }

.ptd-table-wrap {
  flex: 1 1 auto; min-height: 0; overflow: auto; padding: 0 24px 8px;
  @include thin-scrollbar;
}
.ptd-table {
  width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0;
  .ptd-col-period { width: 108px; }
  th {
    position: sticky; top: 0; z-index: 1; padding: 10px 8px;
    background: var(--color-bg-soft); border-bottom: 1px solid var(--color-border);
    font-size: 12.5px; font-weight: 600; color: var(--color-text-primary); text-align: center; white-space: nowrap;
    .ptd-th-main { display: block; line-height: 1.3; }
    .ptd-th-sub { display: block; margin-top: 2px; font-size: 10.5px; font-weight: 500; color: var(--color-text-muted); }
  }
  td {
    padding: 7px 8px; border-bottom: 1px solid var(--color-border-light);
    font-size: 12.5px; line-height: 1.4; color: var(--color-text-primary); text-align: center;
    font-variant-numeric: tabular-nums; white-space: nowrap;
  }
  th.is-left, td.is-left { text-align: left; padding-left: 12px; }
  tbody tr:nth-child(even) td { background: color-mix(in srgb, var(--color-primary) 3%, transparent); }
  tbody tr:hover td { background: var(--color-bg-hover); }
  td.is-name {
    position: sticky; left: 0; z-index: 2; font-weight: 600; color: var(--color-primary);
    background: var(--color-bg-card);
    tbody tr:nth-child(even) & { background: color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card)); }
  }
  th.is-left { z-index: 3; background: var(--color-bg-soft); }
  td.is-pill { padding: 6px 10px; }
}

/* 颜色语义（与 pack.scss 同口径，弹窗 Teleport 到 body 故在此自带） */
.text-green  { color: var(--color-success); }
.text-orange { color: var(--color-warning); }
.text-red    { color: var(--color-danger); }
.text-blue   { color: var(--color-primary); }
.font        { font-weight: 600; }

.cc-status {
  display: inline-block; padding: 2px 10px; border-radius: 99px;
  font-size: $font-xs; font-weight: 600; white-space: nowrap;
  &.status-success, &.status-pass { background: var(--color-success-bg); color: var(--color-success); }
  &.status-warning { background: var(--color-warning-bg); color: var(--color-warning); }
  &.status-danger, &.status-fail { background: var(--color-danger-bg); color: var(--color-danger); }
  &.status-primary { background: var(--color-info-bg); color: var(--color-primary); }
}

.ptd-empty { padding: 48px 0 !important; color: var(--color-text-muted) !important; }

.ptd-foot {
  flex: 0 0 auto; height: 42px; display: flex; align-items: center; justify-content: space-between;
  padding: 0 24px; border-top: 1px solid var(--color-border-light);
  background: var(--color-bg-soft); font-size: 11.5px; color: var(--color-text-muted);
}
.ptd-tips { display: flex; align-items: center; gap: 6px; }
.ptd-tip-sep { width: 1px; height: 12px; background: var(--color-border); margin: 0 4px; }
.ptd-key {
  padding: 1px 6px; border: 1px solid var(--color-border); border-bottom-width: 2px; border-radius: 4px;
  background: var(--color-bg-card); color: var(--color-text-secondary); font-family: inherit; font-size: 10.5px;
}
.ptd-page { font-size: 11.5px; color: var(--color-text-secondary); }

.ptd-fade-enter-active, .ptd-fade-leave-active { transition: opacity .2s ease; }
.ptd-fade-enter-from, .ptd-fade-leave-to { opacity: 0; }
.ptd-fade-enter-active .ptd-panel, .ptd-fade-leave-active .ptd-panel { transition: transform .22s ease; }
.ptd-fade-enter-from .ptd-panel, .ptd-fade-leave-to .ptd-panel { transform: translateY(8px) scale(.99); }
</style>

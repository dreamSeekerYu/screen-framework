<template>
  <Dialog v-model="visible" width="94%" top="4vh" title="集成来料问题明细台账" :show-close="false">
    <template #header-extra>
      <span class="idt-head-count">TOP 重点问题口径 · {{ periodLabel }} · {{ tableRows.length }} 条记录</span>
    </template>

    <div class="idt">
      <!-- 控制栏 -->
      <div class="idt-bar">
        <div class="idt-tabs">
          <button :class="{ active: tab === 'problem' }" @click="switchTab('problem')">
            来料问题 <em>{{ model?.problems?.length || 0 }}</em>
          </button>
          <button :class="{ active: tab === 'claim' }" @click="switchTab('claim')">
            索赔台账 <em>{{ model?.claims?.length || 0 }}</em>
          </button>
        </div>
        <div class="idt-filters">
          <label class="idt-filter">
            <span>{{ dimension === 'week' ? '周次' : '月份' }}</span>
            <select v-model="selectedPeriod">
              <option value="all">全部{{ dimension === 'week' ? '周次' : '月份' }}</option>
              <option v-for="p in periods" :key="p.key" :value="p.key">{{ p.label }}</option>
            </select>
          </label>
          <label v-if="tab === 'problem'" class="idt-filter">
            <span>类别</span>
            <select v-model="activeCategory">
              <option value="all">全部类别</option>
              <option v-for="c in categories" :key="c" :value="c">{{ c }}</option>
            </select>
          </label>
          <label class="idt-filter">
            <span>车间</span>
            <select v-model="activeWorkshop">
              <option value="all">全部车间</option>
              <option v-for="w in workshopList" :key="w" :value="w">{{ w }}</option>
            </select>
          </label>
          <label class="idt-filter idt-filter--search">
            <span>搜索</span>
            <input v-model="keyword" type="text" placeholder="物料 / 供应商 / 问题描述" />
          </label>
          <button class="idt-close" @click="close">返回大屏</button>
        </div>
      </div>

      <!-- 上部主表 -->
      <div class="idt-table-wrap">
        <table v-if="tab === 'problem'" class="idt-table">
          <thead>
            <tr>
              <th style="width:4%">#</th>
              <th style="width:7%">周期</th>
              <th style="width:6%">类别</th>
              <th style="width:7%">车间</th>
              <th style="width:6%">线体</th>
              <th style="width:12%">物料/型号</th>
              <th style="width:9%">供应商</th>
              <th style="width:6%">不良数</th>
              <th style="width:8%">发生日期</th>
              <th style="width:8%">状态</th>
              <th style="width:27%">问题描述</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, i) in tableRows" :key="r.id" :class="{ 'is-active': i === activeIndex }" @click="selectRow(i)">
              <td class="is-idx">{{ i + 1 }}</td>
              <td>{{ r.weekLabel || r.monthLabel || '—' }}</td>
              <td><span class="idt-cat" :class="r.source === 'cell' ? 'is-cell' : 'is-other'">{{ r.category }}</span></td>
              <td>{{ r.workshop }}</td>
              <td>{{ r.line }}</td>
              <td class="is-left" :title="r.material || r.cellModel">{{ r.material || r.cellModel || '—' }}</td>
              <td :title="r.supplier">{{ r.supplier || '—' }}</td>
              <td class="is-qty">{{ r.qty }}</td>
              <td>{{ r.dateLabel }}</td>
              <td><span class="idt-status" :class="statusClass(r.status)">{{ r.status || '—' }}</span></td>
              <td class="is-left" :title="r.description">{{ r.description || '—' }}</td>
            </tr>
            <tr v-if="!tableRows.length"><td class="idt-empty" colspan="11">暂无匹配记录</td></tr>
          </tbody>
        </table>

        <table v-else class="idt-table">
          <thead>
            <tr>
              <th style="width:4%">#</th>
              <th style="width:12%">索赔编号</th>
              <th style="width:7%">周期</th>
              <th style="width:10%">供应商</th>
              <th style="width:13%">物料名称</th>
              <th style="width:8%">责任判定</th>
              <th style="width:8%">数量</th>
              <th style="width:8%">单价</th>
              <th style="width:9%">索赔金额</th>
              <th style="width:8%">状态</th>
              <th style="width:13%">异常描述</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, i) in tableRows" :key="r.id" :class="{ 'is-active': i === activeIndex }" @click="selectRow(i)">
              <td class="is-idx">{{ i + 1 }}</td>
              <td class="is-code" :title="r.claimNo">{{ r.claimNo }}</td>
              <td>{{ r.weekLabel || r.monthLabel || '—' }}</td>
              <td :title="r.supplier">{{ r.supplier || '—' }}</td>
              <td class="is-left" :title="r.material">{{ r.material || '—' }}</td>
              <td>{{ r.responsibility || '—' }}</td>
              <td class="is-qty">{{ r.qty || '—' }}</td>
              <td>{{ r.price ? '¥' + r.price : '—' }}</td>
              <td class="is-amount">{{ r.amount ? '¥' + r.amount.toLocaleString('zh-CN') : '待统计' }}</td>
              <td><span class="idt-status" :class="statusClass(r.status)">{{ r.status || '—' }}</span></td>
              <td class="is-left" :title="r.description">{{ r.description || '—' }}</td>
            </tr>
            <tr v-if="!tableRows.length"><td class="idt-empty" colspan="11">暂无匹配记录</td></tr>
          </tbody>
        </table>
      </div>

      <!-- 下部：选中记录详情 -->
      <div v-if="current" class="idt-detail">
        <div class="idt-detail-head">
          <div class="idt-detail-title">
            <span class="idt-detail-no">#{{ activeIndex + 1 }}</span>
            <div class="idt-detail-title-main">
              <h3 :title="current.description || current.claimNo">
                {{ tab === 'problem' ? (current.defectType || current.material || current.category) : current.claimNo }}
              </h3>
              <p v-if="tab === 'problem'">
                {{ current.workshop }} · {{ current.line }} · {{ current.dateLabel }} · {{ current.weekLabel }}
                <span v-if="current.monthLabel"> · {{ current.monthLabel }}</span>
              </p>
              <p v-else>
                {{ current.supplier }} · {{ current.material }} · {{ current.dateLabel }} · {{ current.weekLabel }}
              </p>
            </div>
          </div>
          <div class="idt-detail-meta">
            <template v-if="tab === 'problem'">
              <span class="idt-chip">{{ current.category }}</span>
              <span class="idt-chip idt-chip--danger">不良 {{ current.qty }} 件</span>
              <span class="idt-chip">进度 {{ current.progress }}%</span>
              <span class="idt-status" :class="statusClass(current.status)">{{ current.status || '—' }}</span>
            </template>
            <template v-else>
              <span class="idt-chip idt-chip--danger">¥{{ current.amount ? current.amount.toLocaleString('zh-CN') : '待统计' }}</span>
              <span class="idt-chip">{{ current.responsibility || '责任未定' }}</span>
              <span class="idt-status" :class="statusClass(current.status)">{{ current.status || '—' }}</span>
            </template>
          </div>
        </div>

        <div class="idt-detail-body">
          <!-- 信息格 -->
          <section class="idt-col idt-info">
            <div class="idt-block-head"><span class="idt-block-bar"></span>基础信息</div>
            <div class="idt-info-grid">
              <div v-for="c in infoCells" :key="c.label" class="idt-info-cell">
                <span class="idt-info-label">{{ c.label }}</span>
                <span class="idt-info-value" :class="{ 'is-warn': c.warn }">{{ c.value || '—' }}</span>
              </div>
            </div>
          </section>

          <template v-if="tab === 'problem'">
            <!-- 问题描述 + 原因 -->
            <section class="idt-col idt-desc">
              <div class="idt-block-head"><span class="idt-block-bar"></span>问题描述与原因</div>
              <div class="idt-text-block">
                <b>问题描述</b>
                <p>{{ current.description || '暂无问题描述' }}</p>
              </div>
              <div class="idt-text-block">
                <b>原因分析</b>
                <p>{{ current.cause || '暂无原因分析' }}</p>
              </div>
            </section>

            <!-- 整改措施 -->
            <section class="idt-col idt-action">
              <div class="idt-block-head"><span class="idt-block-bar"></span>整改措施</div>
              <div class="idt-text-block">
                <b>临时措施</b>
                <p>{{ current.tempAction || '暂无临时措施' }}</p>
              </div>
              <div class="idt-text-block">
                <b>长期措施</b>
                <p>{{ current.longAction || '暂无长期措施' }}</p>
              </div>
              <div v-if="current.remark" class="idt-text-block">
                <b>备注</b>
                <p>{{ current.remark }}</p>
              </div>
            </section>
          </template>

          <template v-else>
            <!-- 索赔详情 -->
            <section class="idt-col idt-desc">
              <div class="idt-block-head"><span class="idt-block-bar"></span>异常描述</div>
              <div class="idt-text-block">
                <p>{{ current.description || '暂无异常描述' }}</p>
              </div>
              <div class="idt-block-head"><span class="idt-block-bar"></span>发起依据</div>
              <div class="idt-text-block">
                <p>{{ current.basis || '暂无发起依据' }}</p>
              </div>
            </section>
            <section class="idt-col idt-action">
              <div class="idt-block-head"><span class="idt-block-bar"></span>金额与节点</div>
              <div class="idt-info-grid">
                <div class="idt-info-cell"><span class="idt-info-label">数量</span><span class="idt-info-value">{{ current.qty || '—' }}</span></div>
                <div class="idt-info-cell"><span class="idt-info-label">单价</span><span class="idt-info-value">{{ current.price ? '¥' + current.price : '—' }}</span></div>
                <div class="idt-info-cell"><span class="idt-info-label">金额</span><span class="idt-info-value is-warn">{{ current.amount ? '¥' + current.amount.toLocaleString('zh-CN') : '待统计' }}</span></div>
                <div class="idt-info-cell"><span class="idt-info-label">发起人</span><span class="idt-info-value">{{ current.owner || '—' }}</span></div>
                <div class="idt-info-cell"><span class="idt-info-label">目标日期</span><span class="idt-info-value">{{ current.dueDate || '—' }}</span></div>
                <div class="idt-info-cell"><span class="idt-info-label">责任判定</span><span class="idt-info-value">{{ current.responsibility || '—' }}</span></div>
              </div>
              <div v-if="current.remark" class="idt-text-block">
                <b>备注</b><p>{{ current.remark }}</p>
              </div>
            </section>
          </template>
        </div>
      </div>

      <!-- 底部提示 -->
      <div class="idt-foot">
        <span class="idt-tips">
          点击表格行切换详情
          <i class="idt-tip-sep"></i>
          <kbd class="idt-key">↑</kbd><kbd class="idt-key">↓</kbd> 翻行
          <i class="idt-tip-sep"></i>
          <kbd class="idt-key">Esc</kbd> 返回大屏
        </span>
        <span class="idt-page">{{ tableRows.length ? activeIndex + 1 : 0 }} / {{ tableRows.length }}</span>
      </div>
    </div>
  </Dialog>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import Dialog from '@/components/common/Dialog.vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  model: { type: Object, default: null },
  dimension: { type: String, default: 'week' },
  periods: { type: Array, default: () => [] },
  initialPeriod: { type: String, default: 'all' },
  title: { type: String, default: '集成来料问题明细台账' },
  /** 外部聚焦：从专题表格点击行时指定 tab 与记录 id */
  focusTab: { type: String, default: '' },
  focusId: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue'])

const visible = computed({
  get: () => props.modelValue,
  set: v => emit('update:modelValue', v),
})

const tab = ref('problem')
const activeIndex = ref(0)
const selectedPeriod = ref('all')
const activeCategory = ref('all')
const activeWorkshop = ref('all')
const keyword = ref('')

function defaultPeriodKey() {
  const keys = props.periods.map(p => p.key)
  if (props.initialPeriod && props.initialPeriod !== 'all' && keys.includes(props.initialPeriod)) return props.initialPeriod
  return keys[0] || 'all'
}

watch(() => props.modelValue, v => {
  if (v) {
    selectedPeriod.value = defaultPeriodKey()
    activeIndex.value = 0
    activeCategory.value = 'all'
    activeWorkshop.value = 'all'
    keyword.value = ''
    tab.value = props.focusTab === 'claim' ? 'claim' : 'problem'
    if (props.focusId) {
      // 聚焦模式下放开周期限制，确保目标记录一定在列表内
      selectedPeriod.value = 'all'
      nextTick(() => {
        const idx = tableRows.value.findIndex(r => r.id === props.focusId)
        if (idx >= 0) activeIndex.value = idx
      })
    }
  }
})

const periodLabel = computed(() => {
  if (selectedPeriod.value === 'all') return props.dimension === 'week' ? '全部周次' : '全部月份'
  return props.periods.find(p => p.key === selectedPeriod.value)?.label || selectedPeriod.value
})

const categories = computed(() => [...new Set((props.model?.problems || []).map(r => r.category).filter(Boolean))])

const workshopList = computed(() => {
  const base = tab.value === 'problem' ? (props.model?.problems || []) : (props.model?.claims || [])
  return [...new Set(base.map(r => r.workshop || r.supplier).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }))
})

const tableRows = computed(() => {
  const key = selectedPeriod.value
  const field = props.dimension === 'week' ? 'weekKey' : 'monthKey'
  const kw = keyword.value.trim().toLowerCase()
  const source = tab.value === 'problem'
    ? (props.model?.problems || [])
    : (props.model?.claims || [])
  return source.filter(r => {
    if (key !== 'all' && r[field] !== key) return false
    if (tab.value === 'problem' && activeCategory.value !== 'all' && r.category !== activeCategory.value) return false
    const ws = tab.value === 'problem' ? r.workshop : r.supplier
    if (activeWorkshop.value !== 'all' && ws !== activeWorkshop.value) return false
    if (kw) {
      const hay = [r.material, r.cellModel, r.supplier, r.description, r.claimNo, r.defectType, r.process, r.project]
        .filter(Boolean).join(' ').toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
  })
})

const current = computed(() => tableRows.value[activeIndex.value] || null)

const infoCells = computed(() => {
  const r = current.value
  if (!r) return []
  if (tab.value === 'claim') {
    return [
      { label: '索赔编号', value: r.claimNo },
      { label: '发生日期', value: r.dateLabel },
      { label: '需求周期', value: r.weekLabel },
      { label: '月份', value: r.monthLabel },
      { label: '物料编号', value: r.materialNo },
      { label: '发起人', value: r.owner },
      { label: '目标日期', value: r.dueDate },
      { label: '备注', value: r.remark },
    ].filter(c => c.value)
  }
  return [
    { label: '问题类别', value: r.category },
    { label: '车间', value: r.workshop },
    { label: '线体', value: r.line },
    { label: '项目/工序', value: [r.project, r.process].filter(Boolean).join(' · ') },
    { label: '物料名称', value: r.material },
    { label: '物料编号', value: r.materialNo },
    { label: '电芯型号', value: r.cellModel },
    { label: '基地', value: r.base },
    { label: '供应商', value: r.supplier },
    { label: '不良类型', value: r.defectType },
    { label: '责任人', value: r.owner },
    { label: '计划节点', value: r.dueDate },
    { label: '发生日期', value: r.dateLabel },
    { label: '备注', value: r.remark },
  ].filter(c => c.value)
})

function statusClass(s) {
  if (/已完成|已关闭|已赔付|关闭/.test(s || '')) return 'is-done'
  if (/待|拦截|分析|退回/.test(s || '')) return 'is-warn'
  return 'is-doing'
}

function switchTab(t) {
  tab.value = t
  activeIndex.value = 0
  activeWorkshop.value = 'all'
}
function selectRow(i) { activeIndex.value = i }
function close() { visible.value = false }

function onKeydown(e) {
  if (!props.modelValue) return
  if (e.key === 'Escape') { close(); return }
  if (e.key === 'ArrowDown') { e.preventDefault(); if (activeIndex.value < tableRows.value.length - 1) activeIndex.value++ }
  if (e.key === 'ArrowUp') { e.preventDefault(); if (activeIndex.value > 0) activeIndex.value-- }
}
watch(tableRows, () => { if (activeIndex.value >= tableRows.value.length) activeIndex.value = 0 })
onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
</script>

<style lang="scss" scoped>
.idt-head-count { font-size: 12px; color: var(--color-text-muted); margin-left: 12px; }
.idt { display: flex; flex-direction: column; gap: 12px; min-height: 60vh; }

.idt-bar { flex: 0 0 auto; width: 100%; min-height: 34px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.idt-tabs { display: flex; gap: 4px; padding: 3px; border: 1px solid var(--color-border-light); border-radius: 10px; background: var(--color-bg-soft);
  button { padding: 6px 16px; font-size: 12px; font-family: inherit; cursor: pointer; color: var(--color-text-secondary);
    background: transparent; border: none; border-radius: 8px; transition: all .2s;
    em { font-style: normal; margin-left: 5px; font-size: 10px; opacity: .7; }
    &:hover:not(.active) { color: var(--color-text-primary); background: var(--color-bg-hover); }
    &.active { color: var(--color-on-primary); background: var(--color-primary); font-weight: 600; }
  }
}
.idt-filters { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.idt-filter { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; color: var(--color-text-muted);
  span { white-space: nowrap; }
  select, input { padding: 5px 10px; font-size: 11px; font-family: inherit; color: var(--color-text-primary);
    background: var(--color-bg-soft); border: 1px solid var(--color-border-light); border-radius: 6px; outline: none;
    &:focus { border-color: var(--color-primary); }
  }
  &--search input { width: 180px; }
}
.idt-close { padding: 6px 14px; font-size: 11px; font-family: inherit; cursor: pointer; color: var(--color-text-primary);
  background: var(--color-bg-soft); border: 1px solid var(--color-border-light); border-radius: 6px;
  &:hover { border-color: var(--color-danger); color: var(--color-danger); }
}

.idt-table-wrap { flex: 0 0 auto; max-height: 40vh; overflow: auto; border: 1px solid var(--color-border-light); border-radius: 10px;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 6px; height: 6px; } &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; }
}
.idt-table { width: 100%; border-collapse: collapse; font-size: 11px; white-space: nowrap;
  th { position: sticky; top: 0; z-index: 2; padding: 9px 8px; text-align: center; font-weight: 600;
    color: var(--color-primary); background: var(--color-bg-elevated); border-bottom: 1px solid var(--color-border);
    box-shadow: 0 2px 6px color-mix(in srgb, var(--color-bg-elevated) 80%, transparent); }
  td { padding: 8px; text-align: center; color: var(--color-text-secondary); border-bottom: 1px solid var(--color-border-light); }
  tbody tr { cursor: pointer; transition: background .15s;
    &:hover { background: var(--color-bg-hover); }
    &.is-active { background: color-mix(in srgb, var(--color-primary) 12%, transparent);
      td { color: var(--color-text-primary); }
    }
  }
  .is-left { text-align: left; max-width: 240px; overflow: hidden; text-overflow: ellipsis; }
  .is-idx { color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
  .is-qty, .is-amount { font-weight: 700; color: var(--color-text-primary); font-variant-numeric: tabular-nums; }
  .is-amount { color: var(--color-danger); }
  .is-code { color: var(--color-primary); font-weight: 600; }
  .idt-empty { padding: 24px; color: var(--color-text-muted); }
}
.idt-cat { display: inline-block; padding: 2px 7px; border-radius: 10px; font-size: 10px; font-weight: 600;
  &.is-cell { color: var(--color-info); background: color-mix(in srgb, var(--color-info) 12%, transparent); }
  &.is-other { color: var(--color-accent); background: color-mix(in srgb, var(--color-accent) 12%, transparent); }
}
.idt-status { display: inline-block; padding: 2px 8px; border-radius: 10px; font-size: 10px; font-weight: 600; white-space: nowrap;
  &.is-done { color: var(--color-success); background: color-mix(in srgb, var(--color-success) 14%, transparent); }
  &.is-doing { color: var(--color-primary); background: color-mix(in srgb, var(--color-primary) 14%, transparent); }
  &.is-warn { color: var(--color-warning); background: color-mix(in srgb, var(--color-warning) 14%, transparent); }
}

.idt-detail { flex: 1; min-height: 0; border: 1px solid var(--color-border-light); border-radius: 10px;
  background: var(--color-bg-soft); overflow: hidden; display: flex; flex-direction: column; }
.idt-detail-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px;
  border-bottom: 1px solid var(--color-border-light); flex-wrap: wrap; }
.idt-detail-title { display: flex; align-items: center; gap: 10px; min-width: 0; }
.idt-detail-no { flex: 0 0 auto; min-width: 30px; height: 24px; padding: 0 8px; display: inline-flex; align-items: center; justify-content: center;
  border-radius: 12px; background: linear-gradient(90deg, var(--color-primary), var(--color-accent));
  color: var(--color-on-primary); font-size: 11px; font-weight: 700; }
.idt-detail-title-main { min-width: 0;
  h3 { margin: 0; font-size: 14px; font-weight: 700; color: var(--color-text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  p { margin: 2px 0 0; font-size: 11px; color: var(--color-text-muted); }
}
.idt-detail-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.idt-chip { padding: 3px 10px; border: 1px solid var(--color-border-light); border-radius: 12px; background: var(--color-bg-card);
  color: var(--color-text-secondary); font-size: 11px;
  &--danger { color: var(--color-danger); background: var(--color-danger-bg); border-color: transparent; font-weight: 700; }
}
.idt-detail-body { flex: 1; min-height: 0; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; padding: 16px; overflow-y: auto; }
.idt-col { min-width: 0; }
.idt-block-head { display: flex; align-items: center; gap: 6px; margin-bottom: 10px; font-size: 12px; font-weight: 700; color: var(--color-text-primary); }
.idt-block-bar { width: 3px; height: 13px; border-radius: 2px; background: var(--color-primary); }
.idt-info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.idt-info-cell { padding: 7px 9px; border: 1px solid var(--color-border-light); border-radius: 8px; background: var(--color-bg-card);
  display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.idt-info-label { font-size: 10px; color: var(--color-text-muted); }
.idt-info-value { font-size: 11.5px; font-weight: 600; color: var(--color-text-primary); word-break: break-all;
  &.is-warn { color: var(--color-warning); }
}
.idt-text-block { margin-bottom: 10px; padding: 9px 11px; border: 1px solid var(--color-border-light); border-left: 3px solid var(--color-primary);
  border-radius: 8px; background: var(--color-bg-card);
  b { display: block; font-size: 11px; color: var(--color-primary); margin-bottom: 4px; }
  p { margin: 0; font-size: 11.5px; line-height: 1.6; color: var(--color-text-secondary); word-break: break-all; }
}

.idt-foot { flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-top: 4px;
  font-size: 11px; color: var(--color-text-muted); }
.idt-tips { display: inline-flex; align-items: center; gap: 6px; }
.idt-tip-sep { width: 1px; height: 12px; background: var(--color-border); margin: 0 4px; }
.idt-key { padding: 1px 6px; border: 1px solid var(--color-border); border-radius: 4px; background: var(--color-bg-soft);
  font-family: inherit; font-size: 10px; color: var(--color-text-secondary); }
.idt-page { font-variant-numeric: tabular-nums; font-weight: 600; color: var(--color-text-secondary); }
</style>

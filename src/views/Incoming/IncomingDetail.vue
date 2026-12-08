<template>
  <Dialog v-model="visible" width="96%" top="2vh" title="来料问题明细台账" :show-close="true" :show-fullscreen="false">
    <template #header-extra>
     <div class="idt-bar">
        <div class="idt-tabs">
          <button :class="{ active: tab === 'cell' }" @click="switchTab('cell')">
            电芯来料 <em>{{ cellCount }}</em>
          </button>
          <button :class="{ active: tab === 'other' }" @click="switchTab('other')">
            其他来料 <em>{{ otherCount }}</em>
          </button>
          <button :class="{ active: tab === 'claim' }" @click="switchTab('claim')">
            索赔台账 <em>{{ claimCount }}</em>
          </button>
        </div>
        <div class="idt-filters">
          <label class="idt-filter">
            <span>{{ dimension === 'week' ? '周次' : '月份' }}</span>
            <PeriodSelect v-model="selectedPeriod" :options="periodSelectOptions" :all-label="allLabel"
                          :title="`选择${dimension === 'week' ? '周次' : '月份'}`" />
          </label>
          <label class="idt-filter">
            <span>{{ tab === 'claim' ? '供应商' : '车间' }}</span>
            <select v-model="activeWorkshop">
              <option value="all">全部</option>
              <option v-for="w in workshopList" :key="w" :value="w">{{ w }}</option>
            </select>
          </label>
          <label class="idt-filter idt-filter--search">
            <span>搜索</span>
            <input v-model="keyword" type="text" :placeholder="tab === 'cell' ? '型号 / 基地 / 问题描述' : '物料 / 供应商 / 问题描述'" />
          </label>
        </div>
      </div>
      <!-- <span class="idt-head-count">TOP 重点问题口径 · {{ tabLabel }} · {{ periodLabel }} · {{ tableRows.length }} 条记录</span> -->
    </template>

    <div class="idt">
      <!-- 主体：上部表格 + 下部详情 -->
      <div class="idt-main">
        <!-- 上部主表 -->
      <div class="idt-table-wrap">
        <table v-if="tab === 'cell'" class="idt-table">
          <thead>
            <tr>
              <th style="width:4%">#</th>
              <th style="width:7%">周期</th>
              <th style="width:7%">车间</th>
              <th style="width:6%">线体</th>
              <th style="width:8%">电芯型号</th>
              <th style="width:10%">基地 / 供应商</th>
              <th style="width:10%">不良类型</th>
              <th style="width:6%">不良数</th>
              <th style="width:8%">发生日期</th>
              <th style="width:8%">状态</th>
              <th style="width:24%">问题描述</th>
              <th style="width:6%">图片</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, i) in tableRows" :key="r.id" :class="{ 'is-active': i === activeIndex }" @click="selectRow(i)">
              <td class="is-idx">{{ i + 1 }}</td>
              <td>{{ r.weekLabel || r.monthLabel || '—' }}</td>
              <td><RichText :row="r" field="workshop" /></td>
              <td><RichText :row="r" field="line" /></td>
              <td class="is-code"><RichText :row="r" field="cellModel" fallback="—" /></td>
              <td :title="r.supplier || r.base"><RichText :row="r" field="supplier" :fallback="r.base || '—'" /></td>
              <td><RichText :row="r" field="defectType" fallback="—" /></td>
              <td class="is-qty">{{ r.qty }}</td>
              <td>{{ r.dateLabel }}</td>
              <td><span class="idt-status" :class="statusClass(r.status)"><RichText :row="r" field="status" fallback="—" /></span></td>
              <td class="is-left" :title="r.description"><RichText :row="r" field="description" fallback="—" /></td>
              <td class="is-images">{{ (r.images || []).length || '—' }}</td>
            </tr>
            <tr v-if="!tableRows.length"><td class="idt-empty" colspan="12">暂无匹配电芯来料记录</td></tr>
          </tbody>
        </table>

        <table v-else-if="tab === 'other'" class="idt-table">
          <thead>
            <tr>
              <th style="width:4%">#</th>
              <th style="width:7%">周期</th>
              <th style="width:7%">车间</th>
              <th style="width:6%">线体</th>
              <th style="width:10%">项目 / 工序</th>
              <th style="width:11%">物料名称</th>
              <th style="width:9%">物料编号</th>
              <th style="width:9%">供应商</th>
              <th style="width:6%">不良数</th>
              <th style="width:8%">发生日期</th>
              <th style="width:8%">状态</th>
              <th style="width:15%">问题描述</th>
              <th style="width:6%">图片</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, i) in tableRows" :key="r.id" :class="{ 'is-active': i === activeIndex }" @click="selectRow(i)">
              <td class="is-idx">{{ i + 1 }}</td>
              <td>{{ r.weekLabel || r.monthLabel || '—' }}</td>
              <td><RichText :row="r" field="workshop" /></td>
              <td><RichText :row="r" field="line" /></td>
              <td>{{ [r.project, r.process].filter(Boolean).join(' · ') || '—' }}</td>
              <td class="is-left" :title="r.material"><RichText :row="r" field="material" fallback="—" /></td>
              <td :title="r.materialNo"><RichText :row="r" field="materialNo" fallback="—" /></td>
              <td :title="r.supplier"><RichText :row="r" field="supplier" fallback="—" /></td>
              <td class="is-qty">{{ r.qty }}</td>
              <td>{{ r.dateLabel }}</td>
              <td><span class="idt-status" :class="statusClass(r.status)"><RichText :row="r" field="status" fallback="—" /></span></td>
              <td class="is-left" :title="r.description"><RichText :row="r" field="description" fallback="—" /></td>
              <td class="is-images">{{ (r.images || []).length || '—' }}</td>
            </tr>
            <tr v-if="!tableRows.length"><td class="idt-empty" colspan="13">暂无匹配其他来料记录</td></tr>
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
              <td class="is-code" :title="r.claimNo"><RichText :row="r" field="claimNo" /></td>
              <td>{{ r.weekLabel || r.monthLabel || '—' }}</td>
              <td :title="r.supplier"><RichText :row="r" field="supplier" fallback="—" /></td>
              <td class="is-left" :title="r.material"><RichText :row="r" field="material" fallback="—" /></td>
              <td><RichText :row="r" field="responsibility" fallback="—" /></td>
              <td class="is-qty">{{ r.qty || '—' }}</td>
              <td>{{ r.price ? '¥' + r.price : '—' }}</td>
              <td class="is-amount">{{ r.amount ? '¥' + r.amount.toLocaleString('zh-CN') : '待统计' }}</td>
              <td><span class="idt-status" :class="statusClass(r.status)"><RichText :row="r" field="status" fallback="—" /></span></td>
              <td class="is-left" :title="r.description"><RichText :row="r" field="description" fallback="—" /></td>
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
                <RichText v-if="tab !== 'claim'" :row="current" field="defectType" :fallback="current.material || current.category" />
                <RichText v-else :row="current" field="claimNo" />
              </h3>
              <p v-if="tab !== 'claim'">
                <RichText :row="current" field="workshop" /> · <RichText :row="current" field="line" /> · {{ current.dateLabel }} · {{ current.weekLabel }}
                <span v-if="current.monthLabel"> · {{ current.monthLabel }}</span>
              </p>
              <p v-else>
                <RichText :row="current" field="supplier" /> · <RichText :row="current" field="material" /> · {{ current.dateLabel }} · {{ current.weekLabel }}
              </p>
            </div>
          </div>
          <div class="idt-detail-meta">
            <template v-if="tab !== 'claim'">
              <span class="idt-chip"><RichText :row="current" field="category" /></span>
              <span class="idt-chip idt-chip--danger">不良 {{ current.qty }} 件</span>
              <span class="idt-chip">进度 {{ current.progress }}%</span>
              <span class="idt-status" :class="statusClass(current.status)"><RichText :row="current" field="status" fallback="—" /></span>
            </template>
            <template v-else>
              <span class="idt-chip idt-chip--danger">¥{{ current.amount ? current.amount.toLocaleString('zh-CN') : '待统计' }}</span>
              <span class="idt-chip"><RichText :row="current" field="responsibility" fallback="责任未定" /></span>
              <span class="idt-status" :class="statusClass(current.status)"><RichText :row="current" field="status" fallback="—" /></span>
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
                <span class="idt-info-value" :class="{ 'is-warn': c.warn }">
                  <RichText v-if="c.field" :row="current" :field="c.field" :fallback="c.fallback || '—'" />
                  <template v-else>{{ c.value || '—' }}</template>
                </span>
              </div>
            </div>
          </section>

          <template v-if="tab !== 'claim'">
            <!-- 问题描述 + 原因 -->
            <section class="idt-col idt-desc">
              <div class="idt-block-head"><span class="idt-block-bar"></span>问题描述与原因</div>
              <div class="idt-text-block">
                <b>问题描述</b>
                <p><RichText :row="current" field="description" fallback="暂无问题描述" /></p>
              </div>
              <div class="idt-text-block">
                <b>原因分析</b>
                <p><RichText :row="current" field="cause" fallback="暂无原因分析" /></p>
              </div>
            </section>

            <!-- 整改措施 -->
            <section class="idt-col idt-action">
              <div class="idt-block-head"><span class="idt-block-bar"></span>整改措施</div>
              <div class="idt-text-block">
                <b>临时措施</b>
                <p><RichText :row="current" field="tempAction" fallback="暂无临时措施" /></p>
              </div>
              <div class="idt-text-block">
                <b>长期措施</b>
                <p><RichText :row="current" field="longAction" fallback="暂无长期措施" /></p>
              </div>
              <div v-if="current.remark" class="idt-text-block">
                <b>备注</b>
                <p><RichText :row="current" field="remark" /></p>
              </div>
            </section>

            <!-- 现场 / 整改图片（统一 ImagePreviewGroup + Image） -->
            <section class="idt-col idt-gallery">
              <div class="idt-block-head">
                <span class="idt-block-bar"></span>现场与整改图片
                <span class="idt-gallery-count">{{ galleryImages.length }} 张</span>
              </div>
              <div v-if="galleryImages.length" class="idt-gallery-groups">
                <div v-for="grp in galleryGroups" :key="grp.kind" class="idt-gallery-group">
                  <div class="idt-gallery-group-title">
                    <span class="idt-gallery-kind" :class="grp.kind === '整改' ? 'is-fix' : 'is-scene'">{{ grp.kind }}</span>
                    <span>图片 {{ grp.items.length }} 张</span>
                  </div>
                  <ImagePreviewGroup>
                    <Image v-for="(img, i) in grp.items" :key="img.full + i" :src="img.full"
                           :alt="img.alt || grp.kind" :preview="galleryUrls"
                           :lazy="false" width="100%" height="88px" fit="cover" shape="rounded">
                      <template #error><span class="idt-gallery-err">图片加载失败</span></template>
                    </Image>
                  </ImagePreviewGroup>
                </div>
              </div>
              <div v-else class="idt-gallery-empty">该记录暂无现场图片</div>
            </section>
          </template>

          <template v-else>
            <!-- 索赔详情 -->
            <section class="idt-col idt-desc">
              <div class="idt-block-head"><span class="idt-block-bar"></span>异常描述</div>
              <div class="idt-text-block">
                <p><RichText :row="current" field="description" fallback="暂无异常描述" /></p>
              </div>
              <div class="idt-block-head"><span class="idt-block-bar"></span>发起依据</div>
              <div class="idt-text-block">
                <p><RichText :row="current" field="basis" fallback="暂无发起依据" /></p>
              </div>
            </section>
            <section class="idt-col idt-action">
              <div class="idt-block-head"><span class="idt-block-bar"></span>金额与节点</div>
              <div class="idt-info-grid">
                <div class="idt-info-cell"><span class="idt-info-label">数量</span><span class="idt-info-value">{{ current.qty || '—' }}</span></div>
                <div class="idt-info-cell"><span class="idt-info-label">单价</span><span class="idt-info-value">{{ current.price ? '¥' + current.price : '—' }}</span></div>
                <div class="idt-info-cell"><span class="idt-info-label">金额</span><span class="idt-info-value is-warn">{{ current.amount ? '¥' + current.amount.toLocaleString('zh-CN') : '待统计' }}</span></div>
                <!-- <div class="idt-info-cell"><span class="idt-info-label">发起人</span><span class="idt-info-value">{{ current.owner || '—' }}</span></div> -->
                <div class="idt-info-cell"><span class="idt-info-label">目标日期</span><span class="idt-info-value"><RichText :row="current" field="dueDate" fallback="—" /></span></div>
                <div class="idt-info-cell"><span class="idt-info-label">责任判定</span><span class="idt-info-value"><RichText :row="current" field="responsibility" fallback="—" /></span></div>
              </div>
              <div v-if="current.remark" class="idt-text-block">
                <b>备注</b><p><RichText :row="current" field="remark" /></p>
              </div>
            </section>
          </template>
        </div>
      </div>

      </div>
    </div>
  </Dialog>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import Dialog from '@/components/common/Dialog.vue'
import PeriodSelect from '@/components/common/PeriodSelect.vue'
import RichText from '@/components/common/RichText.vue'
import Image from '@/components/common/Image.vue'
import ImagePreviewGroup from '@/components/common/ImagePreviewGroup.vue'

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

const periodSelectOptions = computed(() => props.periods.map(p => ({ value: p.key, label: p.label })))
const allLabel = computed(() => props.dimension === 'week' ? '全部周次' : '全部月份')

const visible = computed({
  get: () => props.modelValue,
  set: v => emit('update:modelValue', v),
})

const tab = ref('cell')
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
    const focusRecord = props.focusId
      ? (props.model?.problems || []).find(r => r.id === props.focusId)
      : null
    tab.value = props.focusTab === 'claim'
      ? 'claim'
      : (focusRecord?.source === 'other' ? 'other' : 'cell')
    activeCategory.value = 'all'
    if (props.focusId) {
      // 聚焦模式下放开周期限制，确保目标记录一定在列表内
      selectedPeriod.value = 'all'
      activeWorkshop.value = 'all'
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

const problemRecords = computed(() => props.model?.problems || [])
const claimRecords = computed(() => props.model?.claims || [])
const cellCount = computed(() => problemRecords.value.filter(r => r.source === 'cell').length)
const otherCount = computed(() => problemRecords.value.filter(r => r.source === 'other').length)
const claimCount = computed(() => claimRecords.value.length)
const tabLabel = computed(() => ({
  cell: '电芯来料', other: '其他来料', claim: '索赔台账'
}[tab.value] || ''))

const categories = computed(() => [...new Set(problemRecords.value
  .filter(r => r.source === tab.value)
  .map(r => r.category)
  .filter(Boolean))])

const workshopList = computed(() => {
  const base = tab.value === 'claim' ? claimRecords.value : problemRecords.value.filter(r => r.source === tab.value)
  const pick = tab.value === 'claim' ? r => r.supplier : r => r.workshop
  return [...new Set(base.map(pick).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }))
})

const tableRows = computed(() => {
  const key = selectedPeriod.value
  const field = props.dimension === 'week' ? 'weekKey' : 'monthKey'
  const kw = keyword.value.trim().toLowerCase()
  const source = tab.value === 'claim'
    ? claimRecords.value
    : problemRecords.value.filter(r => r.source === tab.value)
  return source.filter(r => {
    if (key !== 'all' && r[field] !== key) return false
    if (tab.value !== 'claim' && activeCategory.value !== 'all' && r.category !== activeCategory.value) return false
    const ws = tab.value === 'claim' ? r.supplier : r.workshop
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
const galleryImages = computed(() => (tab.value === 'claim' ? [] : (current.value?.images || [])))
const galleryUrls = computed(() => galleryImages.value.map(i => i.full))
const galleryGroups = computed(() => {
  const groups = []
  for (const img of galleryImages.value) {
    const kind = img.kind === '整改' ? '整改' : '现场'
    let grp = groups.find(g => g.kind === kind)
    if (!grp) { grp = { kind, items: [] }; groups.push(grp) }
    grp.items.push(img)
  }
  // 现场在前、整改在后
  return groups.sort((a, b) => (a.kind === '现场' ? 0 : 1) - (b.kind === '现场' ? 0 : 1))
})

const infoCells = computed(() => {
  const r = current.value
  if (!r) return []
  if (tab.value === 'claim') {
    return [
      { label: '索赔编号', value: r.claimNo, field: 'claimNo' },
      { label: '发生日期', value: r.dateLabel },
      { label: '目标日期', value: r.dueDate, field: 'dueDate' },
      { label: '物料编号', value: r.materialNo, field: 'materialNo' },
      { label: '月份', value: r.monthLabel },
      { label: '需求周期', value: r.weekLabel },
      { label: '发起人', value: r.owner },
      // { label: '备注', value: r.remark },
    ].filter(c => c.value)
  }
  const base = [
    // { label: '问题类别', value: r.category },
    { label: '车间/线体', value: [r.workshop,r.line].filter(Boolean).join(' · ')  },
    // { label: '线体', value: r.line },
    { label: '不良数', value: r.qty ? `${r.qty} 件` : '' },
    { label: '责任人', value: r.owner, field: 'owner' },
    { label: '发生日期', value: r.dateLabel },
    { label: '计划节点', value: r.dueDate, field: 'dueDate' },
    // { label: '备注', value: r.remark },
  ]
  const detail = tab.value === 'cell'
    ? [
      { label: '项目', value: r.project, field: 'project' },
      { label: '不良类型', value: r.defectType, field: 'defectType' },
      { label: '供应商', value: r.supplier, field: 'supplier' },
      { label: '电芯型号', value: r.cellModel, field: 'cellModel' },
      { label: '基地', value: r.base, field: 'base' },
    ]
    : [
      { label: '项目/工序', value: [r.project, r.process].filter(Boolean).join(' · ') },
      { label: '物料名称', value: r.material, field: 'material' },
      { label: '供应商', value: r.supplier, field: 'supplier' },
      { label: '物料编号', value: r.materialNo, field: 'materialNo' },
    ]
  return [...base, ...detail].filter(c => c.value)
})

function statusClass(s) {
  if (/已完成|已关闭|已赔付|关闭/.test(s || '')) return 'is-done'
  if (/待|拦截|分析|退回/.test(s || '')) return 'is-warn'
  return 'is-doing'
}

function switchTab(t) {
  tab.value = t
  activeIndex.value = 0
  activeCategory.value = 'all'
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

/* 固定弹窗高度，页面级不滚动；只让表格与详情内部滚动
   注意：Dialog 使用 Teleport 到 body，scoped :deep() 匹配不到，需用全局样式 + idt-dialog 限定作用域 */

/* 整体：控制栏固定，主体上下分栏铺满剩余高度，杜绝页面级滚动 */
.idt { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; overflow: hidden; }
/* 上下布局：上部表格固定高度（内部滚动），下部详情占满剩余高度 */
.idt-main { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 40fr) minmax(0, 60fr); gap: 10px; }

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

.idt-table-wrap { min-height: 0; overflow: auto; border: 1px solid var(--color-border-light); border-radius: 10px;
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
  .is-images { color: var(--color-info); font-variant-numeric: tabular-nums; }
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

.idt-detail { min-height: 0; height: 100%; border: 1px solid var(--color-border-light); border-radius: 10px;
  background: var(--color-bg-soft); overflow: hidden; display: flex; flex-direction: column; }
.idt-detail-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px;
  border-bottom: 1px solid var(--color-border-light); flex-wrap: wrap; flex: 0 0 auto; }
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
.idt-detail-body { flex: 1; min-height: 0; display: grid; grid-template-columns: 1.05fr 1fr 1fr; grid-auto-rows: min-content; gap: 10px; padding: 10px 12px; overflow-y: auto;
  scrollbar-width: thin; scrollbar-color: var(--color-border) transparent;
  &::-webkit-scrollbar { width: 6px; } &::-webkit-scrollbar-thumb { background: var(--color-border); border-radius: 3px; }
}
.idt-col { min-width: 0; }
.idt-block-head { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; font-size: 12px; font-weight: 700; color: var(--color-text-primary); flex: 0 0 auto; }
.idt-block-bar { width: 3px; height: 13px; border-radius: 2px; background: var(--color-primary); }
.idt-info-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.idt-info-cell { padding: 5px 8px; border: 1px solid var(--color-border-light); border-radius: 7px; background: var(--color-bg-card);
  display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.idt-info-label { font-size: 9.5px; color: var(--color-text-muted); white-space: nowrap; }
.idt-info-value { font-size: 11px; font-weight: 600; color: var(--color-text-primary); word-break: break-all;
  &.is-warn { color: var(--color-warning); }
}
.idt-text-block { margin-bottom: 7px; padding: 7px 9px; border: 1px solid var(--color-border-light); border-left: 3px solid var(--color-primary);
  border-radius: 7px; background: var(--color-bg-card);
  b { display: block; font-size: 10.5px; color: var(--color-primary); margin-bottom: 3px; }
  p { margin: 0; font-size: 11px; line-height: 1.5; color: var(--color-text-secondary); word-break: break-all; }
}

.idt-foot { flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-top: 4px;
  font-size: 11px; color: var(--color-text-muted); }
.idt-tips { display: inline-flex; align-items: center; gap: 6px; }
.idt-tip-sep { width: 1px; height: 12px; background: var(--color-border); margin: 0 4px; }
.idt-key { padding: 1px 6px; border: 1px solid var(--color-border); border-radius: 4px; background: var(--color-bg-soft);
  font-family: inherit; font-size: 10px; color: var(--color-text-secondary); }
.idt-page { font-variant-numeric: tabular-nums; font-weight: 600; color: var(--color-text-secondary); }

/* 图片区：横跨详情三列，避免把详情挤成多屏 */
.idt-gallery { grid-column: 1 / -1; }
.idt-gallery-count { margin-left: auto; font-size: 10px; font-weight: 500; color: var(--color-text-muted); }
.idt-gallery-groups { display: flex; gap: 12px; flex-wrap: wrap; }
.idt-gallery-group { flex: 1 1 200px; min-width: 0; }
.idt-gallery-group-title { display: flex; align-items: center; gap: 6px; margin-bottom: 6px;
  font-size: 11px; color: var(--color-text-secondary); }
.idt-gallery-kind { padding: 1px 7px; border-radius: 8px; font-size: 10px; font-weight: 600;
  &.is-scene { background: color-mix(in srgb, var(--color-primary) 16%, transparent); color: var(--color-primary); }
  &.is-fix { background: color-mix(in srgb, #2fbf71 18%, transparent); color: #2fbf71; }
}
.idt-gallery-group :deep(.sc-image-preview-group) { display: flex; flex-wrap: wrap; gap: 6px; }
.idt-gallery-group :deep(.sc-image) { width: 124px !important; height: 88px !important; border: 1px solid var(--color-border-light); }
.idt-gallery-err { font-size: 10px; color: var(--color-text-muted); }
.idt-gallery-empty { padding: 12px; border: 1px dashed var(--color-border-light); border-radius: 8px;
  color: var(--color-text-muted); font-size: 11px; text-align: center; }
</style>

<!-- Dialog 经 Teleport 渲染到 body，scoped 样式无法穿透；用 :has(.idt) 精准命中本弹窗 -->
<style lang="scss">
.ui-dialog-mask:has(.idt) { overflow: hidden; }
.ui-dialog-mask:has(.idt) .ui-dialog { height: 94vh; max-height: 94vh; }
.ui-dialog-mask:has(.idt) .ui-dialog__body {
  flex: 1; min-height: 0; display: flex; flex-direction: column;
  overflow: hidden; padding: 12px 16px;
}
</style>

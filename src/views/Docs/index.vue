<template>
  <div class="docs">
    <header class="docs__head">
      <h1 class="docs__title">组件规范站</h1>
      <p class="docs__desc">公共组件的 props / 事件 / 主题变量速查。新增页面优先复用这里登记的组件，避免重复造轮子。</p>
      <div class="docs__summary">
        <span>{{ components.length }} 个公共组件</span>
        <span>{{ themeTokens.length }} 类布局令牌</span>
        <span>{{ utils.length }} 个工具基座</span>
      </div>
    </header>

    <!-- 组件清单 -->
    <section class="docs__section">
      <h2 class="docs__h2">一、公共组件</h2>
      <div class="docs__grid">
        <article v-for="c in components" :key="c.name" class="docs-card">
          <div class="docs-card__head">
            <h3 class="docs-card__name">{{ c.name }}</h3>
            <span class="docs-card__tag">{{ c.category }}</span>
          </div>
          <p class="docs-card__desc">{{ c.desc }}</p>
          <div class="docs-card__block">
            <h4 class="docs-card__label">Props</h4>
            <div v-if="c.props.length" class="docs-card__table">
              <div v-for="p in c.props" :key="p.name" class="docs-row">
                <code class="docs-row__name">{{ p.name }}</code>
                <code class="docs-row__type">{{ p.type }}</code>
                <span class="docs-row__def">{{ p.def }}</span>
              </div>
            </div>
            <p v-else class="docs-card__none">无 props</p>
          </div>
          <div class="docs-card__block">
            <h4 class="docs-card__label">事件</h4>
            <p class="docs-card__events">
              <code v-for="e in c.events" :key="e" class="docs-chip">{{ e }}</code>
              <span v-if="!c.events.length" class="docs-card__none">无</span>
            </p>
          </div>
          <div class="docs-card__block">
            <h4 class="docs-card__label">用法</h4>
            <pre class="docs-card__code">{{ c.usage }}</pre>
          </div>
        </article>
      </div>
    </section>

    <!-- 布局令牌 -->
    <section class="docs__section">
      <h2 class="docs__h2">二、布局与设计令牌</h2>
      <div class="docs-card docs-card--wide">
        <p class="docs-card__desc">统一在 <code>src/assets/styles/variables.scss</code> 定义，业务页只引用变量，禁止硬编码结构性间距/高度。</p>
        <div class="docs-card__table">
          <div v-for="t in themeTokens" :key="t.name" class="docs-row">
            <code class="docs-row__name">{{ t.name }}</code>
            <code class="docs-row__type">{{ t.value }}</code>
            <span class="docs-row__def">{{ t.desc }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 工具基座 -->
    <section class="docs__section">
      <h2 class="docs__h2">三、工具基座</h2>
      <div class="docs__grid">
        <article v-for="u in utils" :key="u.name" class="docs-card">
          <div class="docs-card__head">
            <h3 class="docs-card__name">{{ u.name }}</h3>
            <span class="docs-card__tag">util</span>
          </div>
          <p class="docs-card__desc">{{ u.desc }}</p>
          <pre class="docs-card__code">{{ u.usage }}</pre>
        </article>
      </div>
    </section>
  </div>
</template>

<script setup>
import { useThemeStore } from '@/stores/theme.js'

// 规范站只做静态展示，主题切换时由全局 CSS 变量自动生效
useThemeStore()

const components = [
  {
    name: 'ScreenCard', category: '布局',
    desc: '标准卡片容器，统一标题栏、标题色条与内边距。头部固定高度，消除有/无副标题导致的主体错位。',
    props: [
      { name: 'title', type: 'String', def: "''" },
      { name: 'subtitle', type: 'String', def: "''" },
      { name: 'showHeader', type: 'Boolean', def: 'true' },
    ], events: [],
    usage: '<ScreenCard title="标题" subtitle="副标题">\n  <BaseChart :option="opt" />\n</ScreenCard>',
  },
  {
    name: 'StatCardRow', category: 'KPI',
    desc: 'KPI 卡片行，统一定宽/自适应与 96px 行高，内部放 StatCard 或自定义 KPI 卡。',
    props: [
      { name: 'gap', type: 'Number', def: '12' },
      { name: 'minCardWidth', type: 'Number', def: '180' },
      { name: 'maxCardWidth', type: 'Number', def: '—' },
    ], events: [],
    usage: '<StatCardRow :gap="16" :min-card-width="200">\n  <StatCard ... />\n</StatCardRow>',
  },
  {
    name: 'SummaryBar', category: '结论',
    desc: '结论横幅，统一 54px 高度、图标与标签区间，支持 info/success/warning/danger 语义色。',
    props: [
      { name: 'type', type: 'String', def: "'info'" },
      { name: 'icon', type: 'String', def: "'check'" },
      { name: 'content', type: 'String', def: "''" },
      { name: 'tags', type: 'Array', def: '[]' },
    ], events: [],
    usage: '<SummaryBar type="warning" content="结论文案" :tags="tags" />',
  },
  {
    name: 'BaseChart', category: '图表',
    desc: 'ECharts 统一封装：数据量自适应、主题变量解析、防抖 resize、主题切换实例复用。',
    props: [
      { name: 'option', type: 'Object', def: 'required' },
      { name: 'loading', type: 'Boolean', def: 'false' },
      { name: 'initOptions', type: 'Object', def: '{}' },
    ], events: ['chart-ready', 'chart-click'],
    usage: '<BaseChart :option="opt" @chart-click="onClick" />',
  },
  {
    name: 'PeriodSelect', category: '控件',
    desc: '周期下拉：最新在前、最多 14 周/10 月，统一“全部”口径（最新在前由 period 工具保证）。',
    props: [
      { name: 'modelValue', type: 'String|Number', def: "''" },
      { name: 'options', type: 'Array', def: '[]' },
      { name: 'allLabel', type: 'String', def: "'全部'" },
      { name: 'showAll', type: 'Boolean', def: 'true' },
      { name: 'title', type: 'String', def: "''" },
    ], events: ['update:modelValue'],
    usage: '<PeriodSelect v-model="period" :options="opts" all-label="全部周次" />',
  },
  {
    name: 'DimensionSwitch', category: '控件',
    desc: '周/月维度切换器，全项目统一入口。',
    props: [
      { name: 'modelValue', type: 'String', def: "'week'" },
      { name: 'options', type: 'Array', def: '周/月' },
    ], events: ['update:modelValue'],
    usage: '<DimensionSwitch v-model="dimension" @update:modelValue="setDimension" />',
  },
  {
    name: 'DataState', category: '状态',
    desc: '三态包裹容器：一个组件吃下 loading / error / empty，正文放默认插槽；三者皆 false 时直接渲染插槽，页面不再写 v-if / v-else 链。显式 status 可覆盖派生结果，兼容纯展示用法。',
    props: [
      { name: 'loading / error / empty', type: 'Boolean', def: 'false' },
      { name: 'status', type: 'String', def: "''（显式指定时优先）" },
      { name: 'loadingText / errorText / emptyText', type: 'String', def: '内置文案' },
      { name: 'retry', type: 'Boolean', def: 'false' },
    ], events: ['retry'],
    usage: '<DataState :loading="loading" :error="error" :empty="!currentPeriod"\n  retry @retry="load">\n  <ScreenHeader ... />\n  ...\n</DataState>',
  },
  {
    name: 'DetailToolbar', category: '明细',
    desc: '明细弹窗通用工具栏：周期 + 车间 + 返回三件套，差异控件走 #extra 插槽。',
    props: [
      { name: 'dimension', type: 'String', def: "'week'" },
      { name: 'period / periodOptions', type: 'String / Array', def: "'' / []" },
      { name: 'workshop / workshopOptions', type: 'String / Array', def: "'' / []" },
      { name: 'showPeriod / showWorkshop', type: 'Boolean', def: 'true' },
    ], events: ['update:period', 'update:workshop', 'back'],
    usage: '<DetailToolbar v-model:period="p" :period-options="opts"\n  v-model:workshop="w" :workshop-options="ws" @back="close" />',
  },
  {
    name: 'ErrorBoundary', category: '状态',
    desc: '全局渲染错误边界，捕获子树异常展示友好提示，路由切换自动复位，避免整页白屏。',
    props: [], events: [],
    usage: '<ErrorBoundary>\n  <router-view />\n</ErrorBoundary>',
  },
]

const themeTokens = [
  { name: '--screen-gutter', value: '24px', desc: '页面左右安全边距（标题左边界基准）' },
  { name: '--screen-section-gap', value: '12px', desc: 'KPI / 结论栏 / 主体区间距' },
  { name: '--screen-bottom-space', value: '12px', desc: '页面底部安全边距' },
  { name: '--kpi-row-height', value: '96px', desc: 'KPI 卡片行统一高度' },
  { name: '--summary-bar-height', value: '54px', desc: '结论条统一高度' },
  { name: '--card-header-height', value: '36px', desc: '卡片头部固定高度' },
  { name: '--control-height', value: '32px', desc: '控件统一高度' },
  { name: '--dialog-pad-x', value: '22px', desc: '弹窗内部左右内边距' },
  { name: '--control-pad-x', value: '14px', desc: '按钮/控件水平内边距' },
  { name: '--radius-card', value: '12px', desc: '卡片/结论栏圆角' },
  { name: '--radius-control', value: '8px', desc: '按钮/输入框圆角' },
]

const utils = [
  {
    name: 'chartFactory',
    desc: '图表 option 工厂：createBarOpt / createLineOpt / createPieOpt，基于 chartTheme 骨架，业务只传数据与差异项。',
    usage: "import { createPieOpt } from '@/utils/chartFactory.js'\nconst opt = createPieOpt({ data, extra: { ... } })",
  },
  {
    name: 'chartTheme',
    desc: '图表视觉唯一来源：chartC 语义色 / paletteAt 系列色 / tooltipStyle / gridStyle / axisStyle 等样式片段。',
    usage: "import { chartC, paletteAt, tooltipStyle } from '@/utils/chartTheme.js'",
  },
  {
    name: 'chartAdapt',
    desc: '数据量自适应层：空数据占位、图例滚动、轴标签防重叠、饼图扇区多收标签，所有图表经 BaseChart 自动生效。',
    usage: '无需手动调用；页面可用 option.__adapt = false 关闭',
  },
  {
    name: 'parseBase',
    desc: '解析纯函数基座：pad2 / text / norm / toNum / numStrict / parseDate / isoWeek / countBy / colName 等，供 parse*.js 复用。',
    usage: "import { toNum, parseDate, countBy } from '@/utils/parseBase.js'",
  },
  {
    name: 'period',
    desc: '周期统一工具：PERIOD_LIMIT（14周/10月）/ limitPeriods / latestPeriodValue，最新在前。',
    usage: "import { limitPeriods, latestPeriodValue } from '@/utils/period.js'",
  },
  {
    name: 'dataLoader',
    desc: '异步数据加载：内存缓存 + 并发去重 + 子目录兼容；clearCache / reloadData / onCacheInvalidated 支持缓存失效。',
    usage: "import { loadData, clearCache, reloadData } from '@/utils/dataLoader.js'",
  },
  {
    name: 'useRuntimeGuard',
    desc: '长跑资源守卫：组件级定时器/监听/rAF 自动清理，页面可见性节流，全局内存趋势采样。',
    usage: "import { useRuntimeGuard } from '@/composables/useRuntimeGuard.js'\nconst { setInterval, addListener } = useRuntimeGuard()",
  },
]
</script>

<style scoped lang="scss">
.docs {
  max-width: 1400px;
  margin: 0 auto;
  padding: 40px 32px 80px;
  color: var(--color-text-primary);

  &__head { margin-bottom: 40px; }
  &__title { font-size: 28px; font-weight: 600; margin-bottom: 12px; }
  &__desc { font-size: 14px; color: var(--color-text-secondary); line-height: 1.6; }
  &__summary { display: flex; gap: 16px; margin-top: 16px; flex-wrap: wrap; }
  &__summary span {
    padding: 6px 14px; border-radius: $radius-md;
    background: var(--color-bg-soft); border: 1px solid var(--color-border-light);
    font-size: 13px; color: var(--color-primary);
  }
  &__section { margin-bottom: 48px; }
  &__h2 { font-size: 20px; font-weight: 600; margin-bottom: 20px; padding-left: 12px; border-left: 4px solid var(--color-primary); }
  &__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(400px, 1fr)); gap: 20px; }
}
.docs-card {
  padding: 20px; border-radius: $radius-lg;
  background: var(--color-bg-card); border: 1px solid var(--color-border); box-shadow: var(--shadow-card);
  &--wide { grid-column: 1 / -1; }
  &__head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
  &__name { font-size: 16px; font-weight: 600; color: var(--color-primary); }
  &__tag { font-size: 11px; padding: 2px 10px; border-radius: 10px; background: var(--color-bg-hover); color: var(--color-text-secondary); }
  &__desc { font-size: 13px; color: var(--color-text-secondary); line-height: 1.6; margin-bottom: 14px; }
  &__block { margin-top: 12px; }
  &__label { font-size: 12px; font-weight: 600; color: var(--color-text-primary); margin-bottom: 6px; }
  &__table { display: flex; flex-direction: column; gap: 4px; }
  &__events { display: flex; gap: 6px; flex-wrap: wrap; }
  &__none { font-size: 12px; color: var(--color-text-muted); }
  &__code {
    margin: 0; padding: 10px 12px; border-radius: $radius-md;
    background: var(--color-bg-soft); color: var(--color-text-secondary);
    font-size: 12px; line-height: 1.6; white-space: pre-wrap; word-break: break-all;
    font-family: 'SFMono-Regular', Consolas, monospace;
  }
}
.docs-row {
  display: grid; grid-template-columns: 150px 130px 1fr; gap: 8px; align-items: center;
  padding: 4px 0; border-bottom: 1px solid var(--color-border-light); font-size: 12px;
  &__name { color: var(--color-primary); font-size: 12px; }
  &__type { color: var(--color-warning); font-size: 11px; }
  &__def { color: var(--color-text-secondary); }
}
.docs-chip {
  font-size: 11px; padding: 2px 8px; border-radius: 10px;
  background: var(--color-bg-hover); color: var(--color-primary);
}
code { font-family: 'SFMono-Regular', Consolas, monospace; }
</style>

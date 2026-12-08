<template>
  <!--
    只还原 Excel 的「加粗 / 倾斜」两类人工标注；正文颜色与字号沿用所在容器样式，
    强调通过轻量底色 + 下划线增强识别。文本用插值输出，不经 v-html，天然免疫注入。

    两种用法：
      1) 显式：  <RichText :runs="r.descriptionRich" :text="r.description" />
      2) 批量：  <RichText :row="r" field="description" fallback="—" />
         批量模式下自动从 row[field+'Rich'] 取标注、row[field] 取显示文本。

    文本一致性保护：runs 拼出的文本与显示文本不一致时（如周次/日期等派生字段），
    降级为纯文本显示，避免把 runs 的原始文本错误地显示出来。
  -->
  <span class="rich-text">
    <template v-if="safeRuns">
      <template v-for="(r, i) in safeRuns" :key="i">
        <strong v-if="r.bold && r.italic"><em>{{ r.text }}</em></strong>
        <strong v-else-if="r.bold">{{ r.text }}</strong>
        <em v-else-if="r.italic">{{ r.text }}</em>
        <span v-else>{{ r.text }}</span>
      </template>
    </template>
    <template v-else>{{ display }}</template>
  </span>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  runs: { type: Array, default: null },
  text: { type: [String, Number], default: '' },
  // 批量模式：传 row + field 时自动取值，无需逐字段传 runs/text
  row: { type: Object, default: null },
  field: { type: String, default: '' },
  fallback: { type: String, default: '' },
})

const resolvedRuns = computed(() => {
  if (props.runs != null) return props.runs
  if (props.row && props.field) return props.row[props.field + 'Rich'] || null
  return null
})

const rawText = computed(() => {
  if (props.text !== '' && props.text != null) return props.text
  if (props.row && props.field) return props.row[props.field]
  return ''
})

const display = computed(() => {
  const t = rawText.value
  return (t === '' || t == null) ? props.fallback : String(t)
})

// 仅在 runs 文本与显示文本一致时才套用标注，防止派生字段（格式化后的值）显示错乱
const safeRuns = computed(() => {
  const runs = resolvedRuns.value
  if (!Array.isArray(runs) || !runs.length) return null
  const raw = rawText.value
  if (raw == null || raw === '') return null
  const disp = String(raw).trim()
  if (!disp) return null
  const runsText = runs.map(r => r?.text ?? '').join('')
  if (runsText.trim() === disp) return runs
  // 容忍纯空白差异（runs 常含换行/缩进），去空白后再比一次
  const squash = s => s.replace(/\s+/g, '')
  if (squash(runsText) === squash(disp)) return runs
  return null
})
</script>

<style scoped lang="scss">
.rich-text {
  // 继承容器字体/字号/正文色；人工标注用主题色底色 + 下划线增强识别，
  // 不干预 Excel 原本的字体颜色语义，也不改变整体版式。
  strong,
  em {
    color: inherit;
    background: var(--rich-emphasis-bg, rgba(47, 84, 235, 0.12));
    border-radius: 3px;
    padding: 0 3px;
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
    text-decoration-line: underline;
    text-decoration-color: var(--rich-emphasis-line, #2f54eb);
    text-decoration-thickness: 2px;
    text-underline-offset: 3px;
  }

  strong { font-weight: 800; }

  em {
    font-style: italic;
    text-decoration-style: dotted;
    text-decoration-thickness: 1.5px;
  }

  // 同时加粗 + 倾斜时只保留外层强调，避免底色叠加两次、下划线重复
  strong em {
    background: transparent;
    padding: 0;
    text-decoration: none;
  }
}
</style>

<template>
  <div ref="chartRef" class="base-chart"></div>
</template>

<script setup>
import { ref, onMounted, onUnmounted, watch, nextTick } from 'vue'
import echarts from '@/utils/echarts'
import { useResize } from '@/composables/useResize'
import { useThemeStore } from '@/stores/theme'
import { resolveCssVars } from '@/utils/color'
import { adaptChartOption } from '@/utils/chartAdapt'
import { scaleChartFonts } from '@/utils/fontScale'

const props = defineProps({
  // 图表配置项
  option: {
    type: Object,
    required: true
  },
  // 是否显示加载动画
  loading: {
    type: Boolean,
    default: false
  },
  // 初始化配置
  initOptions: {
    type: Object,
    default: () => ({})
  }
})

const emit = defineEmits(['chart-ready', 'chart-click'])

const chartRef = ref(null)
let chartInstance = null
const themeStore = useThemeStore()

// 初始化图表
const initChart = () => {
  if (!chartRef.value) return
  
  chartInstance = echarts.init(chartRef.value, null, props.initOptions)
  
  // 绑定点击事件
  chartInstance.on('click', (params) => {
    emit('chart-click', params)
  })
  
  // 设置初始配置：renderOption 在 initChart 之后定义，此处直接内联等价逻辑
  if (props.option) {
    const resolvedOption = resolveCssVars(scaleChartFonts(adaptChartOption(props.option)))
    chartInstance.setOption(resolvedOption)
  }

  // 控制加载动画
  if (props.loading) {
    chartInstance.showLoading()
  }

  emit('chart-ready', chartInstance)
}

// 统一渲染入口：先做数据量自适应，再解析主题变量，最后全量替换配置
const renderOption = () => {
  if (!chartInstance || !props.option) return
  const resolvedOption = resolveCssVars(scaleChartFonts(adaptChartOption(props.option)))
  // notMerge=true：全量替换，避免主题切换后残留旧系列的旧配色
  chartInstance.setOption(resolvedOption, true)
}

// 更新图表配置：一次数据流变化可能触发多次 deep watch，用 nextTick 合并为一次 setOption
let updatePending = false
const updateChart = () => {
  if (updatePending) return
  updatePending = true
  nextTick(() => {
    updatePending = false
    renderOption()
  })
}

// 响应窗口大小变化
const resizeChart = () => {
  chartInstance?.resize()
}

// 主题变化：复用现有实例，仅全量替换配置即可刷新主题色。
// 相比 dispose→init，避免画布重建、事件重绑与切换闪烁，降低大屏长跑时的实例抖动。
const handleThemeChange = () => {
  nextTick(() => {
    renderOption()
  })
}

// 监听option变化
watch(() => props.option, updateChart, { deep: true })

// 监听loading状态
watch(() => props.loading, (val) => {
  if (!chartInstance) return
  val ? chartInstance.showLoading() : chartInstance.hideLoading()
})

// 监听主题变化
watch(() => themeStore.currentTheme, handleThemeChange)

useResize(resizeChart)

onMounted(() => {
  initChart()
})

onUnmounted(() => {
  chartInstance?.dispose()
  chartInstance = null
})

// 暴露实例供外部调用
defineExpose({
  getInstance: () => chartInstance,
  resize: resizeChart
})
</script>

<style scoped lang="scss">
.base-chart {
  width: 100%;
  height: 100%;
}
</style>

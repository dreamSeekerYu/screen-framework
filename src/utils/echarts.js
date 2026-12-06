// ECharts 按需引入注册
import * as echarts from 'echarts/core'

// 引入图表类型（仅注册项目实际使用的类型，避免打包未用模块）
import { BarChart, LineChart, PieChart, GaugeChart, RadarChart, HeatmapChart } from 'echarts/charts'

// 引入组件
import {
  TitleComponent,
  TooltipComponent,
  LegendComponent,
  GridComponent,
  GraphicComponent,
  MarkPointComponent,
  MarkLineComponent,
  VisualMapComponent
} from 'echarts/components'

// 引入渲染器
import { CanvasRenderer } from 'echarts/renderers'

// 注册
echarts.use([
  // 图表
  BarChart,
  LineChart,
  PieChart,
  GaugeChart,
  RadarChart,
  HeatmapChart,
  // 组件
  TitleComponent,
  TooltipComponent,
  LegendComponent,
  GridComponent,
  GraphicComponent,
  MarkPointComponent,
  MarkLineComponent,
  VisualMapComponent,
  // 渲染器
  CanvasRenderer
])

export default echarts

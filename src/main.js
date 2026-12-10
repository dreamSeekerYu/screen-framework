import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import '@/assets/styles/global.scss'
import { clearCache, reloadData, getDataVersion } from '@/utils/dataLoader.js'

const app = createApp(App)

// 开发环境暴露数据缓存控制入口，便于热更新 / 调试时主动刷新数据而无需整页刷新
if (import.meta.env.DEV) {
  window.__dataCache = { clearCache, reloadData, getDataVersion }
}

// 注册 Pinia
app.use(createPinia())
// 注册路由
app.use(router)

app.mount('#app')

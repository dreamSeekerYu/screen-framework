import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import { scaleFontSize } from './src/utils/fontScale.js'

/**
 * 中距离可读性：编译期统一放大 CSS 中的小号 font-size。
 * - 源码无需改动 610 处硬编码字号，dev / build 均生效；
 * - 仅处理纯 px 字面量（项目全部字号均为 px，无 var/calc/em）；
 * - 放大规则集中在 fontScale.js，与图表侧共用，避免两处漂移。
 */
function readableFontScale() {
  return {
    postcssPlugin: 'readable-font-scale',
    Declaration(decl) {
      if (decl.prop !== 'font-size') return
      const match = /^\s*(\d+(?:\.\d+)?)px\s*$/.exec(decl.value)
      if (!match) return
      const original = parseFloat(match[1])
      const scaled = scaleFontSize(original)
      if (scaled !== original) decl.value = `${scaled}px`
    }
  }
}

/**
 * 构建完成后整理 dist：
 * 1. 清空大体积资源目录（data / excal / img / ppt），仅保留空文件夹。
 *    这些数据由 8888 文件服务（public/scripts/server.cjs）从 public 目录直接读取，
 *    无需也不应打进构建产物（合计约 65MB）。
 * 2. 删除收敛前遗留在 dist 根目录的旧脚本（convert.cjs / pptConvert.ps1 / pullFiles.cjs /
 *    server.cjs / run_log.txt）——它们已统一收敛到 scripts/ 目录，避免 --no-emptyOutDir
 *    构建时新旧两套同时出现、根目录显得凌乱。
 * 3. 清空 dist/scripts/run_log.txt：运行日志含开发机路径、IP 访问记录等，
 *    不应随 dist 分发给同事；保留空文件，运行时脚本以追加方式继续写入。
 * 注意：本插件只操作 dist，绝不触碰 public 下的源文件。
 */
function emptyDistAssetDirs() {
  const dirs = ['data', 'excal', 'img', 'ppt']
  // 已在 public/scripts 收敛、不再应出现在 dist 根目录的旧脚本文件
  const legacyRootFiles = ['convert.cjs', 'pptConvert.ps1', 'pullFiles.cjs', 'server.cjs', 'run_log.txt']
  return {
    name: 'empty-dist-asset-dirs',
    apply: 'build',
    closeBundle() {
      const distDir = fileURLToPath(new URL('./dist', import.meta.url))
      // 删除收敛前残留的根目录旧脚本（scripts/ 子目录里的同名文件保留）
      for (const name of legacyRootFiles) {
        const legacy = path.resolve(distDir, name)
        try {
          if (fs.existsSync(legacy)) fs.unlinkSync(legacy)
        } catch (e) {
          this.warn(`[empty-dist-asset-dirs] 删除 dist/${name} 失败: ${e.message}`)
        }
      }
      // 清空 dist 运行日志（保留空文件供脚本追加写入）
      const runLog = path.resolve(distDir, 'scripts/run_log.txt')
      try {
        fs.mkdirSync(path.dirname(runLog), { recursive: true })
        fs.writeFileSync(runLog, '')
      } catch (e) {
        this.warn(`[empty-dist-asset-dirs] 清空 dist/scripts/run_log.txt 失败: ${e.message}`)
      }
      for (const name of dirs) {
        const target = path.resolve(distDir, name)
        try {
          if (fs.existsSync(target)) {
            for (const entry of fs.readdirSync(target)) {
              const full = path.join(target, entry)
              if (fs.lstatSync(full).isDirectory()) {
                fs.rmSync(full, { recursive: true, force: true })
              } else {
                fs.unlinkSync(full)
              }
            }
          } else {
            // 保留空目录结构，便于部署侧确认路径存在
            fs.mkdirSync(target, { recursive: true })
          }
        } catch (e) {
          this.warn(`[empty-dist-asset-dirs] 清空 dist/${name} 失败: ${e.message}`)
        }
      }
    }
  }
}

export default defineConfig({
  plugins: [vue(), emptyDistAssetDirs()],
  resolve: {
    alias: {
      // 注意：package.json 中声明了 "type": "module"，本配置文件按 ESM 加载，
      // ESM 下不存在 __dirname，故使用 fileURLToPath + import.meta.url 解析绝对路径
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  server: {
    port: 8888,
    open: true,
    host: true
  },
  css: {
    postcss: {
      plugins: [readableFontScale()]
    },
    preprocessorOptions: {
      scss: {
        additionalData: `@use "@/assets/styles/variables.scss" as *;`
      }
    }
  },
  json: {
    // 禁止把 json 整体内联为 ES Module（避免意外 static import 再次把数据打进主包）
    stringify: false,
  },
  build: {
    outDir: 'dist',
    // gzip 前单 chunk 报警阈值
    chunkSizeWarningLimit: 1000,
    // 生产构建关闭 sourcemap（如需要调试可打开）
    sourcemap: false,
    // 启用 CSS 代码分割，避免样式被打入主包
    cssCodeSplit: true,
    // esbuild 压缩设置
    minify: 'esbuild',
    target: 'es2018',
    rollupOptions: {
      output: {
        // 分包策略：核心框架 / UI / ECharts 各自独立，便于浏览器缓存
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (/[\\/]echarts[\\/]/.test(id)) return 'echarts'
            if (/[\\/]vue[\\/]/.test(id) || /[\\/]vue-router[\\/]/.test(id) ||
                /[\\/]pinia[\\/]/.test(id)) return 'vue-vendor'
            return 'vendor'
          }
          // src/data 下的 json 已迁移到 public/data，理论上不会再出现；
          // 这里加一层保险，万一有残留 import，强制走异步 chunk，避免撑大主包
          if (id.includes('/src/data/') && id.endsWith('.json')) {
            return 'data-json'
          }
        },
        // 产物按类型分目录，便于 CDN 缓存策略
        chunkFileNames: 'assets/js/[name]-[hash].js',
        entryFileNames: 'assets/js/[name]-[hash].js',
        assetFileNames(assetInfo) {
          const name = assetInfo.name || ''
          if (/\.(png|jpe?g|gif|svg|webp|ico)$/i.test(name)) {
            return 'assets/img/[name]-[hash][extname]'
          }
          if (/\.css$/i.test(name)) {
            return 'assets/css/[name]-[hash][extname]'
          }
          if (/\.(woff2?|ttf|eot|otf)$/i.test(name)) {
            return 'assets/fonts/[name]-[hash][extname]'
          }
          return 'assets/[name]-[hash][extname]'
        },
      }
    }
  }
})

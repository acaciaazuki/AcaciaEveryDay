/// <reference types="vitest/config" />
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { acaciaPwa } from './scripts/vite-pwa.ts'
import { forbidInlineFontsPlugin, shouldInlineAsset } from './scripts/assets-inline.ts'

const isTest = Boolean(process.env.VITEST)

export default defineConfig({
  build: {
    // 字型一律輸出成同源檔案，不內嵌成 data: 網址（CSP font-src 'self' 不允許 data:，見 scripts/assets-inline.ts）
    assetsInlineLimit: shouldInlineAsset,
  },
  plugins: [
    react(),
    // 只在開發與正式建置時對含 React 元件（.tsx）與自訂 Hook（src/hooks、src/theme）的檔案執行 React Compiler；
    // 跳過純邏輯與大型文字檔，且單元測試直接走 Vite 原生 Oxc 極速轉譯 JSX
    ...(!isTest
      ? [
          babel({
            include: /(?:\.tsx|[/\\]src[/\\](?:hooks|theme)[/\\][^/\\]+\.ts)(?:$|\?)/,
            presets: [reactCompilerPreset()],
          }),
        ]
      : []),
    tailwindcss(),
    acaciaPwa(),
    forbidInlineFontsPlugin(),
  ],
  optimizeDeps: {
    // 啟動本機開發伺服器時預先打包核心相依套件，避免切換頁面時臨時重新打包重整
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/compiler-runtime',
      'react-router',
      'zustand',
      'zustand/middleware',
      'i18next',
      'react-i18next',
      'i18next-browser-languagedetector',
      'idb-keyval',
      '@radix-ui/react-dialog',
      'cmdk',
      'zod',
    ],
  },
  server: {
    warmup: {
      // 開發伺服器一啟動就在背景預熱首頁與各分頁模組，第一次點進分頁時不用現場等待 Babel 編譯
      clientFiles: ['./src/main.tsx', './src/app/Layout.tsx', './src/pages/*.tsx', './src/components/CommandPalette.tsx'],
    },
  },
  test: {
    // 限制並行 worker 數量，避免本機同時啟動過多 jsdom 程序造成記憶體擠壓（Swap）反而拖慢速度
    maxWorkers: 4,
    // 每個 worker 只建一次 jsdom，各測試檔仍在獨立的 VM 環境執行（彼此隔離）；
    // 預設的 forks 會替每個測試檔重建 jsdom，約佔總時間一半（本機約 35 秒 → 9 秒）
    pool: 'vmThreads',
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // src/app/theme.test.tsx 要讀 index.css 的原文（深色色票）；其他 CSS 照預設不處理，測試才快
    css: { include: [/index\.css/] },
  },
})

/// <reference types="vitest/config" />
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { acaciaPwa } from './scripts/vite-pwa.ts'

export default defineConfig({
  plugins: [react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss(), acaciaPwa()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // src/app/theme.test.tsx 要讀 index.css 的原文（深色色票）；其他 CSS 照預設不處理，測試才快
    css: { include: [/index\.css/] },
  },
})

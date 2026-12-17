/**
 * 字型檔不內嵌成 data: 網址（建置設定與建置檢查，只在 vite build 生效）。
 *
 * 原因：public/_headers 的 CSP 是 font-src 'self'，不允許 data:。Vite 預設會把 4096 bytes 以下的資源
 * 內嵌成 data: 網址，中文字體切出來的小字型子集就會被瀏覽器擋下（主控台大量錯誤，對應字元退回系統字型）。
 * 所以字型一律輸出成 /assets/ 下的同源檔案，不放寬 CSP。
 */
import type { Plugin } from 'vite'

const FONT_FILE_RE = /\.(woff2?|ttf|otf|eot)$/i

/** 給 Vite 的 build.assetsInlineLimit：字型回傳 false（不內嵌），其他資源回傳 undefined（沿用預設） */
export function shouldInlineAsset(filePath: string): boolean | undefined {
  return FONT_FILE_RE.test(filePath) ? false : undefined
}

/** 建置檢查：CSS 內若仍出現 data:font 網址，直接讓建置失敗，避免上線後主控台再度出現 CSP 錯誤 */
export function forbidInlineFontsPlugin(): Plugin {
  return {
    name: 'acacia-no-inline-fonts',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const [fileName, asset] of Object.entries(bundle)) {
        if (asset.type !== 'asset' || !fileName.endsWith('.css')) continue
        const css = typeof asset.source === 'string' ? asset.source : Buffer.from(asset.source).toString('utf8')
        if (/data:font\//.test(css)) {
          this.error(`${fileName} 內含 data:font 網址；字型必須是同源檔案，否則會被 CSP（font-src 'self'）擋下。`)
        }
      }
    },
  }
}

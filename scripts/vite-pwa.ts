/**
 * 建置時的 PWA 與安全檢查（只在 vite build 執行）：
 * 1. 產生離線 App Shell 的 Service Worker（dist/sw.js），預先快取這次建置的所有打包檔
 * 2. 檢查地點搜尋 Proxy（VITE_PLACES_PROXY_URL）的網域有沒有列在 public/_headers 的 CSP connect-src：
 *    沒列的話上線後地點搜尋會被 CSP 擋下，所以直接讓建置失敗，提醒要一起改 _headers
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import { buildServiceWorker, SHELL_STATIC } from '../src/pwa/serviceWorkerSource.ts'

/** 程式內建的地點搜尋 Proxy（跟 src/adapters/placesSearch.ts 一致） */
const DEFAULT_PLACES_PROXY = 'https://bold-cloud-4bb3.s3311453038.workers.dev'

/** 從 _headers 取出 CSP 某個指令的來源清單 */
export function cspSources(headers: string, directive: string): string[] {
  const line = headers.split('\n').find((l) => /^\s+Content-Security-Policy:/i.test(l))
  if (!line) return []
  const policy = line.slice(line.indexOf(':') + 1)
  const part = policy
    .split(';')
    .map((p) => p.trim().split(/\s+/))
    .find(([name]) => name === directive)
  return part ? part.slice(1) : []
}

/**
 * 不在 Service Worker install 階段預先全部下載、改由實際開啟時按需載入並寫入快取的次要資源：
 * - 第三方授權清單與授權全文（一般日常使用不會點開）
 * - 非預設語言翻譯檔（使用中的語言在啟動時已載入並快取）
 * - 各國國定假日資料檔（匯入該國假日時才載入）
 * - 字體分片（.woff2／.woff）：中文字體依 unicode-range 切成數百個小檔，瀏覽器只下載畫面上用到的字；
 *   全部預先下載會多出數十 MB。用到時由 Service Worker 的快取優先策略寫入快取，之後離線照樣可用
 */
const ON_DEMAND_ASSET_RE = /^assets\/(?:texts|LicensesDialog|LICENSE_raw|en|ja|ko|fr|de|AU|CA|CN|GB|HK|JP|KR|SG|TW|US)-[A-Za-z0-9_-]+\.js$/

const FONT_RE = /\.woff2?$/

export function shouldPrecacheAsset(fileName: string): boolean {
  return fileName.startsWith('assets/') && !fileName.endsWith('.map') && !FONT_RE.test(fileName) && !ON_DEMAND_ASSET_RE.test(fileName)
}

export function acaciaPwa(): Plugin {
  let proxy = DEFAULT_PLACES_PROXY
  let root = process.cwd()
  return {
    name: 'acacia-pwa',
    apply: 'build',
    configResolved(config) {
      root = config.root
      proxy = (config.env.VITE_PLACES_PROXY_URL as string | undefined) || DEFAULT_PLACES_PROXY
    },
    buildStart() {
      const headers = readFileSync(`${root}/public/_headers`, 'utf8')
      const origin = new URL(proxy).origin
      if (!cspSources(headers, 'connect-src').includes(origin)) {
        throw new Error(`地點搜尋 Proxy 的網域 ${origin} 沒有列在 public/_headers 的 CSP connect-src，上線後地點搜尋會被擋下。請把它加進 connect-src。`)
      }
    },
    generateBundle(_options, bundle) {
      const allAssets = Object.keys(bundle)
        .filter((f) => f.startsWith('assets/') && !f.endsWith('.map'))
        .sort()
        .map((f) => `/${f}`)
      const precacheAssets = Object.keys(bundle)
        .filter(shouldPrecacheAsset)
        .sort()
        .map((f) => `/${f}`)
      // 版本號包含所有打包檔與 public/ 固定檔案（開機腳本、manifest、圖示）的內容：任何檔案變動都會換新版 Service Worker
      const hash = createHash('sha256').update(allAssets.join('\n'))
      for (const file of SHELL_STATIC) {
        try {
          hash.update(readFileSync(`${root}/public${file}`))
        } catch {
          hash.update(`missing:${file}`)
        }
      }
      const version = hash.digest('hex').slice(0, 12)
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: buildServiceWorker({ version, assets: precacheAssets }) })
    },
  }
}

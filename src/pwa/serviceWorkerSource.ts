/**
 * 離線 App Shell 的 Service Worker 原始碼產生器（建置時由 scripts/vite-pwa.ts 產生 dist/sw.js）。
 *
 * 安全原則：
 * - 只處理「同源、GET、沒有帶 Authorization」的請求；Google 登入、Drive API、地點搜尋 Proxy、Google 字型等
 *   外部連線一律不攔截、不快取（瀏覽器照常直接連線）
 * - 只快取程式檔案（HTML、JS、CSS、圖示、manifest），不快取任何使用者資料（使用者資料在 IndexedDB）
 * - /assets/* 若伺服器回的是 HTML（部署期間檔案不存在時 Cloudflare 會回 index.html），不存進快取，
 *   避免把錯的內容永久留在快取裡；帶 cache: 'reload' 的請求（index.html 的打包檔自我修復）直接走網路
 *
 * 更新策略：
 * - 頁面（navigation）網路優先：有網路時永遠拿最新的 index.html，斷網才用快取的 App Shell
 * - /assets/* 檔名含內容雜湊，快取優先；manifest 與圖示先用快取、背景更新
 * - 新版 Service Worker 安裝完立刻接手（skipWaiting），並刪掉舊版的快取，不會卡在舊版
 */

/** 快取名稱前綴；「刪除所有資料」與「登出並清除本機資料」會清掉所有以 acacia 開頭的快取 */
export const SHELL_CACHE_PREFIX = 'acacia-shell-'

/** public/ 裡要預先快取的固定檔案：開機腳本、manifest 與圖示（manifest 與圖示的網址帶 ?v= 版本，比對時忽略查詢字串） */
export const SHELL_STATIC = [
  '/boot.js',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/favicon.ico',
  '/apple-touch-icon.png',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-192.png',
  '/icon-maskable-512.png',
] as const

/**
 * 產生 Service Worker 原始碼。
 * version：這次建置的版本（由打包檔清單算出，內容一變版本就變）；assets：要預先快取的打包檔路徑（以 / 開頭）
 */
export function buildServiceWorker({ version, assets }: { version: string; assets: readonly string[] }): string {
  const config = JSON.stringify({ cache: `${SHELL_CACHE_PREFIX}${version}`, assets: [...assets], statics: [...SHELL_STATIC] })
  return `/* ACACIA Everyday 離線 App Shell（建置時自動產生，請勿手動修改；原始碼在 src/pwa/serviceWorkerSource.ts） */
'use strict'
const CONFIG = ${config}
const CACHE = CONFIG.cache
const STATIC = new Set(CONFIG.statics)
const PRECACHE = ['/'].concat(CONFIG.statics, CONFIG.assets)

/** 能不能存進快取：成功、同源，而且 /assets/ 底下不能是 HTML（部署期間的錯誤回應） */
function cacheable(path, res) {
  if (!res || !res.ok || res.type !== 'basic' || res.redirected) return false
  if (path.startsWith('/assets/') && (res.headers.get('content-type') || '').includes('text/html')) return false
  return true
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    // 限制同時下載數（最多 6 個併發），避免改版時瞬間塞滿行動網路頻寬；單一檔案失敗不影響其他檔案
    const queue = PRECACHE.slice()
    const workers = Array.from({ length: Math.min(6, queue.length) }, async () => {
      while (queue.length > 0) {
        const path = queue.shift()
        if (!path) break
        try {
          const res = await fetch(path, { cache: 'reload' })
          if (cacheable(path, res)) await cache.put(path, res)
        } catch (e) {}
      }
    })
    await Promise.all(workers)
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(${JSON.stringify(SHELL_CACHE_PREFIX)}) && name !== CACHE) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})

/** 頁面：網路優先，成功時更新快取的 App Shell；斷網時用快取 */
async function shell(request) {
  const cache = await caches.open(CACHE)
  try {
    const res = await fetch(request)
    if (cacheable('/', res) && (res.headers.get('content-type') || '').includes('text/html')) await cache.put('/', res.clone())
    return res
  } catch (e) {
    const cached = await cache.match('/')
    if (cached) return cached
    throw e
  }
}

/** 打包檔：快取優先（檔名含雜湊，內容不會變） */
async function asset(request, path) {
  const cache = await caches.open(CACHE)
  const cached = await cache.match(path)
  if (cached) return cached
  const res = await fetch(request)
  if (cacheable(path, res)) await cache.put(path, res.clone())
  return res
}

/** manifest 與圖示：先用快取，背景向伺服器拿新版 */
async function staticFile(request, path, event) {
  const cache = await caches.open(CACHE)
  const cached = await cache.match(path)
  const update = fetch(request).then(async (res) => {
    if (cacheable(path, res)) await cache.put(path, res.clone())
    return res
  })
  if (cached) {
    event.waitUntil(update.catch(() => {}))
    return cached
  }
  return update
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  // 外部連線（Google 登入、Drive API、地點搜尋 Proxy、字型…）一律不碰
  if (url.origin !== self.location.origin) return
  if (request.headers.has('authorization')) return
  // 打包檔自我修復會用 cache: 'reload' 要求最新檔案：直接走網路
  if (request.cache === 'reload' || request.cache === 'no-store') return
  if (url.pathname === '/sw.js') return
  if (request.mode === 'navigate') return event.respondWith(shell(request))
  if (url.pathname.startsWith('/assets/')) return event.respondWith(asset(request, url.pathname))
  if (STATIC.has(url.pathname)) return event.respondWith(staticFile(request, url.pathname, event))
})
`
}

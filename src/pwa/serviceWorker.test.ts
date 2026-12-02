import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildServiceWorker, SHELL_STATIC } from './serviceWorkerSource'

const ORIGIN = 'https://acaciaeveryday.pages.dev'

/** 假的回應：Cache Storage 只收同源（type: basic）的成功回應 */
const res = (body: string, type = 'text/javascript', ok = true) => ({
  ok,
  type: 'basic',
  redirected: false,
  body,
  headers: new Headers({ 'content-type': type }),
  clone() {
    return this
  },
})
type FakeRes = ReturnType<typeof res>

/** 假的 Cache Storage */
function fakeCaches() {
  const store = new Map<string, Map<string, FakeRes>>()
  const open = async (name: string) => {
    if (!store.has(name)) store.set(name, new Map())
    const c = store.get(name)!
    return { put: async (k: string, v: FakeRes) => void c.set(k, v), match: async (k: string) => c.get(k) }
  }
  return { store, api: { open, keys: async () => [...store.keys()], delete: async (n: string) => store.delete(n) } }
}

/** 載入產生的 Service Worker 原始碼，收集它註冊的事件 */
function loadWorker(assets = ['/assets/index-abc.js', '/assets/index-abc.css']) {
  const handlers: Record<string, (e: unknown) => void> = {}
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, fn: (e: unknown) => void) => (handlers[type] = fn),
    skipWaiting: vi.fn(async () => {}),
    clients: { claim: vi.fn(async () => {}) },
  }
  const caches = fakeCaches()
  const network = vi.fn(async (input: string | { url: string }): Promise<FakeRes> => {
    const url = typeof input === 'string' ? input : input.url
    if (url.includes('/assets/broken')) return res('<html>', 'text/html; charset=utf-8')
    if (url === '/' || url.endsWith('/') || url.includes('/tasks')) return res('<html>新版</html>', 'text/html')
    return res(`內容 ${url}`)
  })
  new Function('self', 'caches', 'fetch', buildServiceWorker({ version: 'v2', assets }))(self, caches.api, network)
  /** 觸發 install／activate，等它做完 */
  const lifecycle = async (type: 'install' | 'activate') => {
    let done: Promise<unknown> = Promise.resolve()
    handlers[type]({ waitUntil: (p: Promise<unknown>) => (done = p) })
    await done
  }
  /** 觸發 fetch；回傳 Service Worker 的回應，沒有接手（交給瀏覽器直接連線）時回傳 null */
  const request = async (url: string, init: { method?: string; mode?: string; cache?: string; headers?: Record<string, string> } = {}) => {
    let responded = null as Promise<FakeRes> | null
    handlers.fetch({
      request: { url, method: init.method ?? 'GET', mode: init.mode ?? 'cors', cache: init.cache ?? 'default', headers: new Headers(init.headers) },
      respondWith: (p: Promise<FakeRes>) => (responded = p),
      waitUntil: () => {},
    })
    return responded ? await responded : null
  }
  return { self, caches, network, lifecycle, request }
}

describe('離線 App Shell（Service Worker）', () => {
  let sw: ReturnType<typeof loadWorker>
  beforeEach(() => {
    sw = loadWorker()
  })

  it('安裝時預先快取 App Shell、圖示、manifest 與這次建置的所有打包檔，並立刻接手', async () => {
    await sw.lifecycle('install')
    const cache = sw.caches.store.get('acacia-shell-v2')!
    expect([...cache.keys()].sort()).toEqual(['/', ...SHELL_STATIC, '/assets/index-abc.js', '/assets/index-abc.css'].sort())
    expect(sw.self.skipWaiting).toHaveBeenCalled()
  })

  it('打包檔若被伺服器回成 HTML（部署期間的錯誤回應）不存進快取', async () => {
    sw = loadWorker(['/assets/broken-1.js', '/assets/ok-1.js'])
    await sw.lifecycle('install')
    const cache = sw.caches.store.get('acacia-shell-v2')!
    expect(cache.has('/assets/ok-1.js')).toBe(true)
    expect(cache.has('/assets/broken-1.js')).toBe(false)
  })

  it('新版接手時刪掉舊版快取，不動其他網站或其他用途的快取', async () => {
    await sw.caches.api.open('acacia-shell-v1')
    await sw.caches.api.open('acacia-shell-v2')
    await sw.caches.api.open('someone-else')
    await sw.lifecycle('activate')
    expect([...sw.caches.store.keys()].sort()).toEqual(['acacia-shell-v2', 'someone-else'])
    expect(sw.self.clients.claim).toHaveBeenCalled()
  })

  it('絕不攔截或快取 Google 登入、Google API、地點搜尋 Proxy、字型等外部連線', async () => {
    for (const url of [
      'https://accounts.google.com/gsi/client',
      'https://www.googleapis.com/drive/v3/files?q=x',
      'https://oauth2.googleapis.com/revoke',
      'https://bold-cloud-4bb3.s3311453038.workers.dev',
      'https://fonts.googleapis.com/css2?family=DM+Sans',
      'https://fonts.gstatic.com/s/dmsans/x.woff2',
    ]) {
      expect(await sw.request(url), url).toBeNull()
    }
    expect(sw.network).not.toHaveBeenCalled()
  })

  it('不攔截非 GET、帶授權標頭、要求重新下載（打包檔自我修復）的請求，也不攔截 sw.js 本身', async () => {
    expect(await sw.request(`${ORIGIN}/assets/index-abc.js`, { method: 'POST' })).toBeNull()
    expect(await sw.request(`${ORIGIN}/assets/index-abc.js`, { headers: { Authorization: 'Bearer x' } })).toBeNull()
    expect(await sw.request(`${ORIGIN}/assets/index-abc.js`, { cache: 'reload' })).toBeNull()
    expect(await sw.request(`${ORIGIN}/sw.js`)).toBeNull()
  })

  it('頁面網路優先：有網路拿最新版並更新快取；斷網時用快取的 App Shell 秒開', async () => {
    await sw.lifecycle('install')
    const online = await sw.request(`${ORIGIN}/tasks`, { mode: 'navigate' })
    expect(online?.body).toBe('<html>新版</html>')
    sw.network.mockRejectedValue(new TypeError('offline'))
    const offline = await sw.request(`${ORIGIN}/calendar`, { mode: 'navigate' })
    expect(offline?.body).toBe('<html>新版</html>')
  })

  it('打包檔快取優先（斷網也能載入）；manifest 與圖示忽略 ?v= 版本參數，用快取並背景更新', async () => {
    await sw.lifecycle('install')
    sw.network.mockClear()
    sw.network.mockRejectedValue(new TypeError('offline'))
    expect((await sw.request(`${ORIGIN}/assets/index-abc.js`))?.body).toBe('內容 /assets/index-abc.js')
    expect((await sw.request(`${ORIGIN}/manifest.webmanifest?v=865bb7f7`))?.body).toBe('內容 /manifest.webmanifest')
    // 不在清單裡的同源檔案不處理，交給瀏覽器
    expect(await sw.request(`${ORIGIN}/og-image.png`)).toBeNull()
  })
})

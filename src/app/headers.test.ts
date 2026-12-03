import { describe, expect, it } from 'vitest'
import headersFile from '../../public/_headers?raw'
import redirectsFile from '../../public/_redirects?raw'
import indexHtml from '../../index.html?raw'

/** 解析 Cloudflare Pages 的 _headers：路徑一行、底下縮排的「名稱: 值」，# 開頭是註解 */
function parse(text: string) {
  const rules = new Map<string, Map<string, string>>()
  let current: Map<string, string> | null = null
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd()
    if (!line.trim() || line.trim().startsWith('#')) continue
    if (!/^\s/.test(line)) {
      current = new Map()
      rules.set(line.trim(), current)
    } else if (current) {
      const i = line.indexOf(':')
      current.set(line.slice(0, i).trim().toLowerCase(), line.slice(i + 1).trim())
    }
  }
  return rules
}

describe('Cloudflare Pages 回應標頭（public/_headers）', () => {
  const rules = parse(headersFile)
  const all = rules.get('/*')!

  it('所有頁面都有基本的安全標頭', () => {
    expect(all.get('x-content-type-options')).toBe('nosniff')
    expect(all.get('referrer-policy')).toBe('strict-origin-when-cross-origin')
    expect(all.get('x-frame-options')).toBe('DENY')
    expect(all.get('strict-transport-security')).toContain('max-age=31536000')
    expect(all.get('cross-origin-resource-policy')).toBe('same-origin')
  })

  it('不會擋到現有功能：Google 登入的彈出視窗、最愛地點的定位', () => {
    // same-origin 會讓 Google 登入的彈出視窗無法回傳結果
    expect(all.get('cross-origin-opener-policy')).toBe('same-origin-allow-popups')
    expect(all.get('permissions-policy')).toContain('geolocation=(self)')
  })

  it('只有檔名含雜湊的 /assets/* 長期快取；HTML 不快取（沿用 Cloudflare 預設，每次確認最新版）', () => {
    expect(rules.get('/assets/*')!.get('cache-control')).toBe('public, max-age=31536000, immutable')
    expect([...rules.values()].filter((r) => r.get('cache-control')?.includes('immutable'))).toHaveLength(1)
  })

  it('PWA 設定檔每次確認新版、型別正確；分享預覽圖短期快取（不是 immutable）', () => {
    const manifest = rules.get('/manifest.webmanifest')!
    expect(manifest.get('content-type')).toContain('application/manifest+json')
    expect(manifest.get('cache-control')).toContain('must-revalidate')
    expect(rules.get('/og-image.png')!.get('cache-control')).toMatch(/max-age=\d+/)
  })

  it('SPA 路由：直接開 /tasks、/calendar 等網址或重新整理都回 index.html（不會 404）', () => {
    const lines = redirectsFile.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
    expect(lines.map((l) => l.split(/\s+/))).toContainEqual(['/*', '/index.html', '200'])
  })

  describe('內容安全政策（CSP）', () => {
    const csp = all.get('content-security-policy') ?? ''
    /** 指令 → 來源清單 */
    const directives = new Map(
      csp
        .split(';')
        .map((p) => p.trim().split(/\s+/))
        .filter((p) => p[0])
        .map(([name, ...sources]) => [name, sources] as const),
    )
    const src = (name: string) => directives.get(name) ?? []

    it('有設定，而且預設只允許本站', () => {
      expect(csp).not.toBe('')
      expect(src('default-src')).toEqual(["'self'"])
    })

    it('禁止 eval、外掛物件、<base> 竄改與被其他網站嵌入；表單只能送回本站', () => {
      expect(csp).not.toContain('unsafe-eval')
      expect(src('script-src')).not.toContain("'unsafe-inline'")
      expect(src('object-src')).toEqual(["'none'"])
      expect(src('base-uri')).toEqual(["'self'"])
      expect(src('form-action')).toEqual(["'self'"])
      expect(src('frame-ancestors')).toEqual(["'none'"])
      // 不允許任何網站或萬用的 https: 來源（除了 Google 帳號頭像的子網域）
      for (const [name, sources] of directives) for (const s of sources) expect(['*', 'https:', 'http:'], `${name} ${s}`).not.toContain(s)
    })

    it('Google 登入：載入 GIS 腳本、樣式與登入框，撤銷授權與 Drive API 都能連線；頭像改為本機縮寫徽章、不開放外部圖片網域', () => {
      expect(src('script-src')).toContain('https://accounts.google.com/gsi/client')
      expect(src('style-src')).toContain('https://accounts.google.com')
      expect(src('frame-src')).toContain('https://accounts.google.com')
      expect(src('connect-src')).toEqual(expect.arrayContaining(['https://accounts.google.com', 'https://www.googleapis.com', 'https://oauth2.googleapis.com']))
      expect(src('img-src')).toEqual(["'self'", 'data:', 'blob:'])
      expect(src('img-src')).not.toContain('https://*.googleusercontent.com')
    })

    it('字型由站內自託管（不連 Google Fonts CDN），程式內建的地點搜尋 Proxy 在白名單內', () => {
      expect(src('font-src')).toEqual(["'self'"])
      expect(src('style-src')).not.toContain('https://fonts.googleapis.com')
      expect(src('font-src')).not.toContain('https://fonts.gstatic.com')
      // 跟 src/adapters/placesSearch.ts 的預設值一致；改用其他 Proxy 時，建置會檢查有沒有加進 connect-src
      expect(src('connect-src')).toContain('https://bold-cloud-4bb3.s3311453038.workers.dev')
      expect(indexHtml).not.toContain('fonts.googleapis.com')
      expect(indexHtml).not.toContain('fonts.gstatic.com')
    })

    it('程式碼裡所有連外網址的網域都在 connect-src 或 script-src 白名單內', () => {
      const files = import.meta.glob(['../**/*.ts', '../**/*.tsx', '!../**/*.test.*', '!../licenses/**', '!../pages/privacy/**'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
      // 只看實際用來連線的網址（fetch 與載入腳本），不看說明文字或連結
      const used = new Set<string>()
      for (const code of Object.values(files)) {
        for (const m of code.matchAll(/(?:fetch\(|\.src = |PROXY_URL = [^\n]*?|const api = )[`']?(https:\/\/[a-z0-9.-]+)/g)) used.add(m[1])
      }
      // Google 登入、Google API（Drive／使用者資料）、地點搜尋 Proxy
      expect([...used].sort()).toEqual(['https://accounts.google.com', 'https://bold-cloud-4bb3.s3311453038.workers.dev', 'https://www.googleapis.com'])
      // script-src 可能寫到路徑（例如 /gsi/client），比對時取來源的 origin
      const allowed = [...src('connect-src'), ...src('script-src')].map((x) => (x.startsWith('https://') ? new URL(x).origin : x))
      for (const origin of used) expect(allowed, origin).toContain(origin)
    })

    it('Service Worker 與 manifest 只能來自本站', () => {
      expect(src('worker-src')).toEqual(["'self'"])
      expect(src('manifest-src')).toEqual(["'self'"])
    })

    it('script-src 只允許本站與 Google 登入的那一支腳本；index.html 沒有任何內嵌腳本，不需要 unsafe-inline 或雜湊', () => {
      expect(src('script-src')).toEqual(["'self'", 'https://accounts.google.com/gsi/client'])
      // 所有 <script> 都要有 src（開機腳本在 /boot.js）
      const scripts = [...indexHtml.matchAll(/<script\b([^>]*)>/g)].map((m) => m[1])
      expect(scripts.length).toBeGreaterThan(0)
      for (const attrs of scripts) expect(attrs, attrs).toMatch(/\ssrc="/)
      expect(indexHtml).toContain('<script src="/boot.js"></script>')
      // 也沒有 onclick 這類行內事件
      expect(indexHtml).not.toMatch(/\son[a-z]+="/)
    })
  })

  it('Service Worker 與開機腳本每次向伺服器確認新版，才不會卡在舊版', () => {
    expect(rules.get('/sw.js')!.get('cache-control')).toBe('no-cache')
    expect(rules.get('/boot.js')!.get('cache-control')).toBe('no-cache')
  })

  it('原本的 5 項安全標頭都還在（加 CSP 沒有取代任何一項）', () => {
    for (const h of ['x-content-type-options', 'referrer-policy', 'x-frame-options', 'permissions-policy', 'cross-origin-opener-policy']) expect(all.has(h), h).toBe(true)
  })
})

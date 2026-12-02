import { describe, expect, it } from 'vitest'
import html from '../../index.html?raw'
import manifestText from '../../public/manifest.webmanifest?raw'

const SITE = 'https://acaciaeveryday.pages.dev'
const pngs = import.meta.glob('../../public/og-image.png', { query: '?inline', import: 'default', eager: true }) as Record<string, string>

/** 取出 <meta name|property="key" content="..."> 的內容 */
const meta = (key: string) => html.match(new RegExp(`<meta (?:name|property)="${key.replace(/[.:]/g, '\\$&')}" content="([^"]*)"`))?.[1]

describe('分享預覽與 SEO（index.html）', () => {
  it('有標題、描述，theme-color 跟頁面底色一致', () => {
    expect(html).toContain('<title>ACACIA Everyday — 讓今天留一點空白</title>')
    expect(meta('description')!.length).toBeGreaterThan(30)
    // 用頁面底色，讓手機狀態列跟畫面融合
    expect(meta('theme-color')).toBe('#f7faf8')
    expect(html).toContain(`<link rel="canonical" href="${SITE}/" />`)
  })

  it('Open Graph 與 Twitter Card 完整，圖片是正式網域的絕對網址', () => {
    for (const key of ['og:type', 'og:site_name', 'og:title', 'og:description', 'og:url', 'og:image', 'og:image:alt', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image']) {
      expect(meta(key), key).toBeTruthy()
    }
    expect(meta('og:url')).toBe(`${SITE}/`)
    expect(meta('og:image')).toBe(`${SITE}/og-image.png`)
    expect(meta('twitter:image')).toBe(meta('og:image'))
    expect(meta('twitter:card')).toBe('summary_large_image')
    expect(meta('og:title')).toBe('✿ ACACIA Everyday — 讓今天留一點空白')
    expect(meta('twitter:title')).toBe(meta('og:title'))
  })

  it('預覽圖存在而且是 1200×630 的 PNG', () => {
    const data = Object.values(pngs)[0]
    expect(data).toBeDefined()
    const bytes = Uint8Array.from(atob(data.split(',')[1]), (c) => c.charCodeAt(0))
    const view = new DataView(bytes.buffer)
    expect([view.getUint32(16), view.getUint32(20)]).toEqual([1200, 630])
    expect(Number(meta('og:image:width'))).toBe(1200)
    expect(Number(meta('og:image:height'))).toBe(630)
  })

  it('可以加到主畫面（iOS 與 Android）', () => {
    expect(meta('apple-mobile-web-app-capable')).toBe('yes')
    expect(html).toMatch(/<link rel="manifest" href="\/manifest\.webmanifest/)
    expect(html).toMatch(/<link rel="icon" type="image\/svg\+xml" href="\/favicon\.svg/)
    expect(html).toMatch(/<link rel="apple-touch-icon"/)
  })
})

describe('PWA manifest', () => {
  const m = JSON.parse(manifestText) as Record<string, unknown> & { shortcuts: { url: string; name: string }[] }

  it('獨立視窗、品牌色與底色', () => {
    expect(m.display).toBe('standalone')
    expect(m.theme_color).toBe('#f7faf8')
    expect(m.background_color).toBe('#f7faf8')
    expect(m.start_url).toBe('/')
  })

  it('桌面安裝：固定 id，一般圖示與 maskable 圖示分開宣告（不混寫在同一筆，Dock 圖示才不會被裁切）', () => {
    const icons = (m as unknown as { icons: { src: string; sizes: string; purpose: string; type: string }[] }).icons
    expect(m.id).toBe('/')
    for (const purpose of ['any', 'maskable']) {
      const sizes = icons.filter((i) => i.purpose === purpose && i.type === 'image/png').map((i) => i.sizes)
      expect(sizes, purpose).toEqual(expect.arrayContaining(['192x192', '512x512']))
    }
    for (const i of icons) expect(i.purpose.split(' '), i.src).toHaveLength(1)
  })

  it('manifest 列的每個圖示檔都存在；Apple 主畫面圖示 180×180 也有連結', () => {
    const files = import.meta.glob('../../public/*.{png,svg}', { query: '?url', import: 'default', eager: true }) as Record<string, string>
    const have = new Set(Object.keys(files).map((f) => f.replace('../../public', '')))
    const icons = (m as unknown as { icons: { src: string }[]; shortcuts: { icons: { src: string }[] }[] })
    for (const src of [...icons.icons, ...icons.shortcuts.flatMap((x) => x.icons)].map((i) => i.src.split('?')[0])) expect(have, src).toContain(src)
    for (const need of ['/favicon.svg', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/apple-touch-icon.png']) expect(have, need).toContain(need)
    expect(html).toMatch(/<link rel="apple-touch-icon" sizes="180x180" href="\/apple-touch-icon\.png/)
  })

  it('長按圖示的捷徑直達稍後辦與行事曆', () => {
    expect(m.shortcuts.map((s) => s.url)).toEqual(['/tasks', '/calendar'])
    for (const s of m.shortcuts) expect(s.name).toBeTruthy()
  })
})

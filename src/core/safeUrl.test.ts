import { describe, expect, it, vi } from 'vitest'
import { mapsUrl } from './places'
import { EXTERNAL_REL, externalLinkProps, openExternal, safeExternalUrl } from './safeUrl'

describe('外部連結安全', () => {
  it('只接受 http／https 網址', () => {
    expect(safeExternalUrl(' https://maps.app.goo.gl/abc ')).toBe('https://maps.app.goo.gl/abc')
    expect(safeExternalUrl('http://example.com')).toBe('http://example.com/')
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:x', 'file:///etc/passwd', 'not a url', '', null, 42]) {
      expect(safeExternalUrl(bad), String(bad)).toBeNull()
    }
  })

  it('地點導航：使用者填的危險網址改用 Google 地圖搜尋', () => {
    expect(mapsUrl({ name: '咖啡店', address: '台中', url: 'javascript:alert(document.cookie)' })).toBe('https://www.google.com/maps/search/?api=1&query=%E5%92%96%E5%95%A1%E5%BA%97%20%E5%8F%B0%E4%B8%AD')
    expect(mapsUrl({ name: 'x', url: 'https://maps.app.goo.gl/abc' })).toBe('https://maps.app.goo.gl/abc')
  })

  it('另開視窗一律切斷與本站的關聯（noopener noreferrer）', () => {
    expect(externalLinkProps).toEqual({ target: '_blank', rel: 'noopener noreferrer' })
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    expect(openExternal('https://example.com')).toBe(true)
    expect(open).toHaveBeenCalledWith('https://example.com/', '_blank', 'noopener,noreferrer')
    expect(openExternal('javascript:alert(1)')).toBe(false)
    expect(open).toHaveBeenCalledTimes(1)
    open.mockRestore()
    expect(EXTERNAL_REL.split(' ').sort()).toEqual(['noopener', 'noreferrer'])
  })

  it('原始碼裡另開視窗的連結都帶 noopener noreferrer，window.open 都帶 noopener', () => {
    const files = import.meta.glob(['../**/*.tsx', '../**/*.ts', '!../**/*.test.*'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    for (const [f, src] of Object.entries(files)) {
      for (const m of src.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)) expect(m[0], f).toMatch(/rel="(noopener noreferrer|noreferrer noopener)"/)
      for (const m of src.matchAll(/window\.open\(([^)]*)\)/g)) expect(m[1], f).toContain('noopener')
    }
  })
})

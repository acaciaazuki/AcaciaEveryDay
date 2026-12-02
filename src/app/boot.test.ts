import { describe, expect, it, vi } from 'vitest'
import bootJs from '../../public/boot.js?raw'
import { parseThemePref, resolveTheme, THEME_COLOR } from '../core/theme'

/**
 * 在乾淨的假環境執行 public/boot.js（跟瀏覽器一樣，整個檔案一次執行完）。
 * 不碰真正的 document，所以不會污染其他測試的 data-theme 與 colorScheme。
 */
function runBoot({ fontSize = null, theme = null, systemDark = false, withMeta = true }: { fontSize?: string | null; theme?: string | null; systemDark?: boolean; withMeta?: boolean } = {}) {
  const props: Record<string, string> = {}
  const listeners: string[] = []
  const root = { dataset: {} as Record<string, string>, style: { colorScheme: '', setProperty: (k: string, v: string) => (props[k] = v) } }
  const meta = { content: '#f7faf8', setAttribute: (_k: string, v: string) => (meta.content = v) }
  const store: Record<string, string | null> = { acacia_font_size: fontSize, acacia_theme: theme }
  const env = {
    window: { addEventListener: (type: string) => listeners.push(type), matchMedia: (q: string) => ({ matches: q === '(prefers-color-scheme: dark)' && systemDark }) },
    document: { getElementById: () => null, querySelectorAll: () => [], querySelector: (sel: string) => (withMeta && sel === 'meta[name="theme-color"]' ? meta : null), documentElement: root },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    localStorage: { getItem: (k: string) => store[k] ?? null },
    location: { reload: vi.fn() },
    fetch: vi.fn(),
  }
  new Function(...Object.keys(env), bootJs)(...Object.values(env))
  return { props, listeners, theme: root.dataset.theme, colorScheme: root.style.colorScheme, themeColor: meta.content }
}

describe('開機腳本（public/boot.js）', () => {
  it('整個檔案執行不會丟錯，並套用上次選的字體大小', () => {
    // 幾段 (function(){})() 之間少了分號時，後一段會被當成呼叫前一段的回傳值而丟錯
    expect(runBoot({ fontSize: 'xl' }).props['--fs']).toBe('1.3')
    expect(runBoot({ fontSize: 'sm' }).props['--fs']).toBe('0.9')
    expect(runBoot().props['--fs']).toBeUndefined()
  })

  it('掛上打包檔自我修復的監聽（載入錯誤、動態載入失敗、載入完成）', () => {
    expect(runBoot().listeners.sort()).toEqual(['error', 'load', 'vite:preloadError'])
  })

  describe('外觀主題：首屏就設定好，深色模式不閃白', () => {
    it('指定淺色或深色：不管系統設定', () => {
      expect(runBoot({ theme: 'dark' })).toMatchObject({ theme: 'dark', colorScheme: 'dark', themeColor: '#131917' })
      expect(runBoot({ theme: 'light', systemDark: true })).toMatchObject({ theme: 'light', colorScheme: 'light', themeColor: '#f7faf8' })
    })

    it('跟隨系統（或沒設定）：依系統的深淺色偏好', () => {
      expect(runBoot({ theme: 'system', systemDark: true })).toMatchObject({ theme: 'dark', colorScheme: 'dark', themeColor: '#131917' })
      expect(runBoot({ theme: null, systemDark: true })).toMatchObject({ theme: 'dark' })
      expect(runBoot({ theme: null, systemDark: false })).toMatchObject({ theme: 'light', colorScheme: 'light', themeColor: '#f7faf8' })
    })

    it('存的值壞掉時當作跟隨系統', () => {
      for (const bad of ['purple', 'DARK', '', '1']) {
        expect(runBoot({ theme: bad, systemDark: true }).theme, bad).toBe('dark')
        expect(runBoot({ theme: bad, systemDark: false }).theme, bad).toBe('light')
      }
    })

    it('找不到 theme-color 也照常設定主題，不會丟錯', () => {
      expect(runBoot({ theme: 'dark', withMeta: false }).theme).toBe('dark')
    })

    it('規則跟程式裡的 src/core/theme.ts 一致（兩邊改一邊會失敗）', () => {
      for (const saved of ['system', 'light', 'dark', 'bad', null]) {
        for (const systemDark of [true, false]) {
          const expected = resolveTheme(parseThemePref(saved), systemDark)
          const r = runBoot({ theme: saved, systemDark })
          expect(r.theme, `${saved}/${systemDark}`).toBe(expected)
          expect(r.themeColor).toBe(THEME_COLOR[expected])
        }
      }
    })
  })
})

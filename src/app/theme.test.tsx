import 'fake-indexeddb/auto'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import css from '../index.css?raw'
import { getContrastRatio } from '../core/contrast'
import { emptyAppData } from '../core/schema'
import { THEME_KEY } from '../core/theme'
import { ThemePicker } from '../components/ThemePicker'
import { resetThemeForTest, startThemeSync } from '../theme/runtime'
import { useAppStore } from '../store/useAppStore'
import { TasksPage } from '../pages/TasksPage'

/** 可以控制的系統深淺色偏好（matchMedia） */
function mockSystem(dark: boolean) {
  const listeners = new Set<() => void>()
  const mq = {
    get matches() {
      return state.dark
    },
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  }
  const state = { dark }
  vi.stubGlobal('matchMedia', () => mq)
  return {
    set(next: boolean) {
      state.dark = next
      listeners.forEach((l) => l())
    },
  }
}

const root = () => document.documentElement
const themeColor = () => document.querySelector('meta[name="theme-color"]')!.getAttribute('content')

describe('外觀主題（Forest Night 森林夜色）', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    const meta = document.createElement('meta')
    meta.name = 'theme-color'
    meta.content = '#eaf0ea'
    document.head.appendChild(meta)
    resetThemeForTest()
  })
  // 完整還原全域狀態，避免污染其他測試檔
  afterEach(() => {
    delete root().dataset.theme
    root().style.colorScheme = ''
    localStorage.removeItem(THEME_KEY)
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove())
    vi.unstubAllGlobals()
    resetThemeForTest()
  })

  it('三段切換：選深色立即套用（data-theme、color-scheme、theme-color），選回跟隨系統就依系統設定', () => {
    mockSystem(false)
    startThemeSync()
    render(<ThemePicker />)
    expect(screen.getByRole('radio', { name: '跟隨系統' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText('目前系統是淺色模式')).toBeInTheDocument()
    act(() => fireEvent.click(screen.getByRole('radio', { name: '深色' })))
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    expect(root().dataset.theme).toBe('dark')
    expect(root().style.colorScheme).toBe('dark')
    expect(themeColor()).toBe('#111a17')
    act(() => fireEvent.click(screen.getByRole('radio', { name: '跟隨系統' })))
    expect(localStorage.getItem(THEME_KEY)).toBeNull()
    expect(root().dataset.theme).toBe('light')
    expect(themeColor()).toBe('#eaf0ea')
  })

  it('跟隨系統時，系統切換深淺色立即跟著變；指定淺色時不受系統影響', () => {
    const system = mockSystem(false)
    startThemeSync()
    render(<ThemePicker />)
    act(() => system.set(true))
    expect(root().dataset.theme).toBe('dark')
    expect(screen.getByText('目前系統是深色模式')).toBeInTheDocument()
    act(() => fireEvent.click(screen.getByRole('radio', { name: '淺色' })))
    act(() => system.set(true))
    expect(root().dataset.theme).toBe('light')
  })

  it('另一個視窗改了主題（storage 事件）：這個視窗跟著更新', () => {
    mockSystem(false)
    startThemeSync()
    render(<ThemePicker />)
    act(() => {
      localStorage.setItem(THEME_KEY, 'dark')
      window.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY, newValue: 'dark' }))
    })
    expect(root().dataset.theme).toBe('dark')
    expect(themeColor()).toBe('#111a17')
    expect(screen.getByRole('radio', { name: '深色' })).toHaveAttribute('aria-checked', 'true')
  })

  it('深色模式下卡片換成同色系的深底淺字，舊顏色對應到最接近的色系，存檔的色碼不變', () => {
    mockSystem(true)
    startThemeSync()
    useAppStore.setState({ ...emptyAppData(), tasks: [{ id: 'a', title: '杏桃色的待辦', loc: '', date: '', time: '', done: false, bgColor: '#fde9d9', titleColor: '#8a4b25' }] })
    render(<MemoryRouter><TasksPage /></MemoryRouter>)
    const card = document.querySelector('[data-task="a"]') as HTMLElement
    // 舊的杏桃色對應到可可棕：深色模式顯示深色底、淺色字，色票名稱也用深色模式的名字
    expect(card).toHaveStyle({ background: '#76513b' })
    expect(screen.getByText('杏桃色的待辦')).toHaveStyle({ color: '#fff4e8' })
    fireEvent.click(screen.getByText('杏桃色的待辦'))
    const dialog = screen.getByRole('dialog')
    expect(dialog.querySelector('[data-color-preview]')).toHaveStyle({ background: '#76513b', color: '#fff4e8' })
    expect(within(within(dialog).getByRole('radiogroup', { name: '卡片背景色' })).getByRole('radio', { name: '可可棕' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().tasks[0]).toMatchObject({ bgColor: '#fde9d9', titleColor: '#8a4b25' })
  })
})

describe('深色模式色票（index.css）', () => {
  /** 取出某個選擇器區塊裡的變數 */
  const vars = (selector: string) => {
    const out = new Map<string, string>()
    let at = 0
    while ((at = css.indexOf(selector, at)) !== -1) {
      const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at))
      for (const m of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) out.set(m[1], m[2].trim())
      at += selector.length
    }
    return out
  }
  const dark = vars("html[data-theme='dark'] {")
  const light = vars(':root {')

  it('核心色票：畫布、卡片、浮層、主要文字與品牌綠都在深色區間，文字對比達 AA', () => {
    expect(dark.get('--color-oat')).toBe('#111a17')
    expect(dark.get('--color-paper')).toBe('#1a2722')
    expect(dark.get('--color-elevated')).toBe('#1f2d27')
    expect(dark.get('--color-sage-light')).toBe('#254237')
    expect(dark.get('--color-ink')).toBe('#e7f0ea')
    expect(dark.get('--color-sage')).toBe('#78ad96')
    expect(dark.get('--color-line')).toBe('#30443a')
    for (const [fg, bg] of [
      ['--color-ink', '--color-paper'],
      ['--color-muted', '--color-paper'],
      ['--color-sage', '--color-paper'],
      ['--color-on-sage', '--color-sage'],
      ['--color-sage-dark', '--color-sage-light'],
      ['--color-selected', '--color-sage-light'],
      ['--color-ink', '--color-field'],
      ['--color-muted', '--color-elevated'],
    ]) {
      expect(getContrastRatio(dark.get(fg), dark.get(bg))!, `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('原本寫死的色碼都改成變數：淺色與深色模式的文字在卡片上都達 WCAG AA 4.5:1', () => {
    // 變數可能指向語意色（例如 var(--color-muted)），依模式解析成實際色碼再算對比
    const lightAll = new Map([...vars('@theme {'), ...light])
    const darkAll = new Map([...lightAll, ...dark])
    const resolve = (all: Map<string, string>, v: string | undefined): string | undefined => {
      const ref = v?.match(/^var\((--[\w-]+)\)$/)
      return ref ? resolve(all, all.get(ref[1])) : v
    }
    const textVars = [...dark.keys()].filter((k) => k.startsWith('--hc-text-'))
    expect(textVars.length).toBeGreaterThan(20)
    for (const k of textVars) {
      const lv = resolve(lightAll, light.get(k))!
      const dv = resolve(darkAll, dark.get(k))!
      expect(getContrastRatio(lv, lightAll.get('--color-paper')!), `淺色 ${k} → ${lv}`).toBeGreaterThanOrEqual(4.5)
      expect(getContrastRatio(dv, dark.get('--color-paper')!), `深色 ${k} → ${dv}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('淺色文字色：主要、次要、輔助與問候區塊次要文字在實際背景上都達 4.5:1，Placeholder 不用透明度', () => {
    const t = vars('@theme {')
    expect(t.get('--color-ink')).toBe('#293a34')
    expect(t.get('--color-muted')).toBe('#56685f')
    expect(t.get('--color-faint')).toBe('#52665b')
    expect(t.get('--color-hero-muted')).toBe('#52665b')
    const bgs = ['--color-oat', '--color-paper', '--color-surface', '--color-field', '--color-elevated', '--color-sage-light', '--color-cal-weekend']
    for (const fg of ['--color-ink', '--color-muted', '--color-faint'])
      for (const bg of bgs) expect(getContrastRatio(t.get(fg)!, t.get(bg)!), `${fg} / ${bg}`).toBeGreaterThanOrEqual(4.5)
    for (const fg of ['--color-hero-ink', '--color-hero-muted']) expect(getContrastRatio(t.get(fg)!, t.get('--color-moss')!), fg).toBeGreaterThanOrEqual(4.5)
    expect(css).toMatch(/::placeholder \{\s*color: var\(--color-faint\);\s*opacity: 1;/)
  })

  it('元件不再寫死色碼（請用語意色或 --hc- 變數），深色模式才不會漏改', () => {
    const files = import.meta.glob(['../**/*.tsx', '!../**/*.test.*'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const bad = Object.entries(files).flatMap(([f, src]) =>
      [...src.matchAll(/(?<![\w-])(?:bg|text|border(?:-[tblrxy])?|ring|outline|divide|fill|stroke|placeholder|from|via|to)-\[#[0-9a-fA-F]{3,8}\]/g)].map((m) => `${f}: ${m[0]}`),
    )
    expect(bad).toEqual([])
  })
})

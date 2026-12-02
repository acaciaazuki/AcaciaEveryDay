import { describe, expect, it, vi } from 'vitest'
import bootJs from '../../public/boot.js?raw'

/** 在乾淨的環境執行 public/boot.js（跟瀏覽器一樣，整個檔案一次執行完） */
function runBoot(fontSize: string | null) {
  const props: Record<string, string> = {}
  const listeners: string[] = []
  const env = {
    window: { addEventListener: (type: string) => listeners.push(type) },
    document: { getElementById: () => null, querySelectorAll: () => [], documentElement: { style: { setProperty: (k: string, v: string) => (props[k] = v) } } },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    localStorage: { getItem: (k: string) => (k === 'acacia_font_size' ? fontSize : null) },
    location: { reload: vi.fn() },
    fetch: vi.fn(),
  }
  new Function(...Object.keys(env), bootJs)(...Object.values(env))
  return { props, listeners }
}

describe('開機腳本（public/boot.js）', () => {
  it('整個檔案執行不會丟錯，並套用上次選的字體大小', () => {
    // 兩段 (function(){})() 之間少了分號時，第二段會被當成呼叫第一段的回傳值而丟錯
    expect(runBoot('xl').props['--fs']).toBe('1.3')
    expect(runBoot('sm').props['--fs']).toBe('0.9')
    expect(runBoot(null).props['--fs']).toBeUndefined()
  })

  it('掛上打包檔自我修復的監聽（載入錯誤、動態載入失敗、載入完成）', () => {
    expect(runBoot(null).listeners.sort()).toEqual(['error', 'load', 'vite:preloadError'])
  })
})

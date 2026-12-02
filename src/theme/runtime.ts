import { useSyncExternalStore } from 'react'
import { parseThemePref, resolveTheme, THEME_COLOR, THEME_KEY, type Theme, type ThemePref } from '../core/theme'

/**
 * 外觀主題的執行期管理：
 * - 套用：<html data-theme>、color-scheme，並更新 <meta name="theme-color">（桌面 PWA 標題列、手機狀態列）
 * - 跟隨系統時，系統切換深淺色立即跟著變（prefers-color-scheme 的 change 事件）
 * - 多視窗：一個視窗改了偏好，其他視窗透過 localStorage 的 storage 事件同步
 * 首屏由 public/boot.js 先套用（不閃白）；這裡負責之後的變化。
 */

const QUERY = '(prefers-color-scheme: dark)'
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

export function readThemePref(): ThemePref {
  try {
    return parseThemePref(localStorage.getItem(THEME_KEY))
  } catch {
    return 'system'
  }
}

const media = () => {
  try {
    return typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY) : null
  } catch {
    return null
  }
}
export const systemPrefersDark = () => media()?.matches === true

export const currentTheme = (): Theme => resolveTheme(readThemePref(), systemPrefersDark())

/** 把主題套用到頁面（重複呼叫沒有副作用） */
export function applyTheme(theme: Theme = currentTheme()) {
  const root = document.documentElement
  root.dataset.theme = theme
  root.style.colorScheme = theme
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', THEME_COLOR[theme])
}

/** 改偏好：存起來、立即套用，並通知畫面（其他視窗由 storage 事件得知） */
export function setThemePref(pref: ThemePref) {
  try {
    if (pref === 'system') localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, pref)
  } catch {
    /* 無痕模式等無法儲存時，這次開著的期間照樣生效 */
  }
  applyTheme()
  notify()
}

let started = false
/** App 啟動時呼叫一次：套用目前主題，並開始監聽系統深淺色與其他視窗的變更 */
export function startThemeSync() {
  if (started) return
  started = true
  applyTheme()
  const mq = media()
  const onSystem = () => {
    if (readThemePref() === 'system') applyTheme()
    notify()
  }
  mq?.addEventListener?.('change', onSystem)
  window.addEventListener('storage', (e) => {
    if (e.key !== THEME_KEY && e.key !== null) return
    applyTheme()
    notify()
  })
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** 目前的偏好與實際主題（畫面用；值沒變就不會重畫） */
export function useThemePref(): ThemePref {
  return useSyncExternalStore(subscribe, readThemePref, () => 'system')
}
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, currentTheme, () => 'light')
}

/** 測試用：重設啟動狀態 */
export function resetThemeForTest() {
  started = false
  listeners.clear()
}

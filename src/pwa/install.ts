import { isNativeApp } from '../adapters/kv'

/**
 * 「安裝到電腦桌面」：判斷目前能怎麼安裝，並保存瀏覽器的安裝事件。
 *
 * - prompt：Chrome／Edge 等支援 beforeinstallprompt，按按鈕直接跳出系統安裝視窗
 * - safariMac：macOS Safari（17 起）用「分享 → 加入 Dock」
 * - ios：iPhone／iPad 用「分享 → 加入主畫面」
 * - installed：已經在桌面 App（獨立視窗）裡執行，或剛安裝完成
 * - unsupported：目前的瀏覽器不支援安裝（例如 Firefox 桌面版），提示改用 Chrome 或 Edge
 * - native：iOS App（Capacitor），本來就是 App，不顯示安裝入口
 */
export type InstallState = 'prompt' | 'safariMac' | 'ios' | 'installed' | 'unsupported' | 'native'

/** Chrome／Edge 的安裝事件（標準型別裡沒有） */
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export interface InstallEnv {
  native: boolean
  standalone: boolean
  hasPrompt: boolean
  installed: boolean
  userAgent: string
  maxTouchPoints: number
}

/** 依環境判斷安裝方式（純函式，方便測試） */
export function installStateOf(env: InstallEnv): InstallState {
  if (env.native) return 'native'
  if (env.standalone || env.installed) return 'installed'
  if (env.hasPrompt) return 'prompt'
  const ua = env.userAgent
  // iPadOS 13 起的 Safari 會偽裝成 Mac，用觸控點數區分
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && env.maxTouchPoints > 1)
  if (ios) return 'ios'
  const safari = /Safari\//.test(ua) && !/Chrome\/|Chromium\/|CriOS\/|Edg\/|OPR\/|Firefox\//.test(ua)
  if (safari && /Macintosh/.test(ua)) return 'safariMac'
  return 'unsupported'
}

/** 是否在桌面 App（獨立視窗）模式執行 */
export function isStandalone(): boolean {
  try {
    if (window.matchMedia?.('(display-mode: standalone)').matches) return true
    if (window.matchMedia?.('(display-mode: window-controls-overlay)').matches) return true
  } catch {
    /* 不支援 matchMedia 的環境 */
  }
  return (navigator as Navigator & { standalone?: boolean }).standalone === true
}

let deferred: BeforeInstallPromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

/**
 * App 啟動時呼叫一次：beforeinstallprompt 只會在載入初期觸發一次，要先接住保存，等使用者按「安裝」時再用。
 * 攔下預設行為會隱藏手機 Chrome 的安裝小橫幅，改由設定頁的入口提供（不打擾）。
 */
export function captureInstallPrompt() {
  if (isNativeApp()) return
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    installed = true
    notify()
  })
}

export const subscribeInstall = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** 目前的安裝狀態（給 useSyncExternalStore 用；回傳字串，值沒變就不會重畫） */
export const currentInstallState = (): InstallState =>
  installStateOf({
    native: isNativeApp(),
    standalone: isStandalone(),
    hasPrompt: deferred !== null,
    installed,
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
  })

/** 跳出系統安裝視窗；回傳使用者是否同意安裝（沒有可用的安裝事件時回傳 false） */
export async function promptInstall(): Promise<boolean> {
  const e = deferred
  if (!e) return false
  // 安裝事件只能用一次
  deferred = null
  notify()
  await e.prompt()
  const { outcome } = await e.userChoice
  if (outcome === 'accepted') installed = true
  notify()
  return outcome === 'accepted'
}

/** 測試用：重設保存的狀態 */
export function resetInstallForTest(event: BeforeInstallPromptEvent | null = null, done = false) {
  deferred = event
  installed = done
  notify()
}

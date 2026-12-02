import { isNativeApp } from '../adapters/kv'

/** 有網路時多久檢查一次新版（桌面 App 可能整天開著） */
const UPDATE_INTERVAL = 60 * 60 * 1000

/**
 * 註冊離線 App Shell 的 Service Worker（dist/sw.js，建置時產生）。
 * 只在正式建置的網頁版註冊：開發模式沒有 sw.js；iOS App 的程式本來就打包在 App 裡，不需要。
 * 新版安裝後會自動接手，下一次開啟或重新整理就是新版，不會打斷正在操作的畫面。
 */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || isNativeApp() || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        // 長時間開著的桌面 App：每小時、以及切回視窗時檢查一次新版
        const check = () => void reg.update().catch(() => {})
        setInterval(check, UPDATE_INTERVAL)
        document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
      })
      .catch(() => {
        /* 不支援或被瀏覽器拒絕時照常使用，只是沒有離線功能 */
      })
  })
}

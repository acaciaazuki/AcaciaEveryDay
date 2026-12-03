import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { isNativeApp } from './adapters/kv'
import { router } from './app/router'
import { AppErrorBoundary } from './components/ErrorScreen'
import { i18nReady } from './i18n'
import './index.css'
import { startAutoBackup } from './store/useBackupStore'
import { useConsentStore, whenConsented } from './store/useConsentStore'
import { startLegacySpacesMigration } from './store/legacySpacesMigration'
import { startTrashPurge } from './store/trashPurge'
import { useSyncStore } from './store/useSyncStore'
import { captureInstallPrompt } from './pwa/install'
import { registerServiceWorker } from './pwa/register'
import { startThemeSync } from './theme/runtime'

// 讀取使用條款同意紀錄；同意之前不碰 Google 登入、自動備份、同步、Service Worker 離線快取與持久儲存標記
void useConsentStore.getState().load()
whenConsented(() => {
  // 同一個分頁重新整理時，沿用尚未過期的 Google 登入
  void useSyncStore.getState().connect(false)
  // 自動備份：開啟網站時與資料變動後，距上次超過 12 小時就在背景建立快照
  startAutoBackup()
  // 舊版的共享行事曆資料：自己建立的共享行程轉成個人行程後清掉（只做一次，失敗就略過）
  startLegacySpacesMigration()
  // 「最近刪除」滿 30 天的行程自動永久刪除
  startTrashPurge()
  // 離線 App Shell：同意後才註冊（只快取本站程式檔案，不碰任何資料與外部連線）
  registerServiceWorker()
  // 網頁版：同意後才請瀏覽器把本站資料標記為「持續保存」，空間不足時不要自動清除（iOS App 資料在 App 檔案內，不需要）
  if (!isNativeApp()) void navigator.storage?.persist?.().catch(() => {})
})

// 外觀主題：boot.js 已在首屏套用，這裡接手跟隨系統深淺色與多視窗同步
startThemeSync()
// 「安裝到電腦桌面」：先接住瀏覽器只送一次的安裝事件（設定頁的安裝入口會用到）
captureInstallPrompt()

// 等目前語言的翻譯下載完成再畫畫面（繁體中文已打包，不用等）；下載失敗時照樣顯示，缺的文字會用繁體中文
void i18nReady.finally(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <RouterProvider router={router} />
    </AppErrorBoundary>
  </StrictMode>,
))

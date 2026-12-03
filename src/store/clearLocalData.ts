import { clearBackups } from '../adapters/backupStorage'
import { kv } from '../adapters/kv'
import { clearStateStorage, webStorage } from '../adapters/storage'
import { emptyAppData } from '../core/schema'
import { STATE_KEY, whileClearing } from './crossWindow'
import { useAppStore } from './useAppStore'
import { useBackupStore } from './useBackupStore'
import { useConsentStore } from './useConsentStore'

/**
 * localStorage 裡的小設定（語言、字體大小、主題、最近搜尋等）與 sessionStorage 裡的分頁暫存（Google 存取權杖、載入修復記號）
 * 都以 acacia 開頭；未同意使用條款按「不同意」時也會呼叫此函式清除暫存紀錄。
 */
export function clearLocalPrefs() {
  for (const store of [() => localStorage, () => sessionStorage]) {
    try {
      const s = store()
      for (const k of Object.keys(s)) if (k.startsWith('acacia')) s.removeItem(k)
    } catch {
      /* 無痕模式等情況可忽略 */
    }
  }
}

/** 離線快取（Service Worker 的 Cache Storage）：只有本站程式檔案，名稱以 acacia 開頭 */
async function clearOfflineCache() {
  try {
    if (typeof caches === 'undefined') return
    for (const name of await caches.keys()) if (name.startsWith('acacia')) await caches.delete(name)
  } catch {
    /* 不支援或被瀏覽器拒絕時略過：裡面沒有個人資料 */
  }
}

/** 一併註銷本站已註冊的 Service Worker，確保清除本機資料後不殘留背景腳本 */
async function unregisterServiceWorkers() {
  try {
    if (typeof navigator === 'undefined' || !navigator.serviceWorker?.getRegistrations) return
    const regs = await navigator.serviceWorker.getRegistrations()
    await Promise.all(regs.map((r) => r.unregister().catch(() => false)))
  } catch {
    /* 不支援或被瀏覽器拒絕時略過 */
  }
}

/**
 * 清除這台裝置上的所有 ACACIA 資料（不碰雲端）：主資料（含舊版留下的 acacia-spaces）、自動備份快照（含舊版共享空間快照）、
 * 小設定、分頁暫存、離線快取與已註冊的 Service Worker，最後清掉使用條款同意紀錄（畫面回到同意面板，跟第一次使用一樣）。
 * iOS App 會刪掉 Library/acacia/ 底下的對應資料夾，包含損毀資料另存的備查檔。
 */
export async function clearDeviceData() {
  // 清除期間凍結所有視窗的寫入：其他還開著的視窗（桌面 App、分頁）不會把舊資料寫回來；清完後它們會重新載入
  await whileClearing(async () => {
    await clearStateStorage()
    await clearBackups()
    // 舊版共享空間快照的位置（共享功能已移除，這裡只負責清掉）
    await kv('spacesBackups').clear()
    useBackupStore.getState().reset()
    useAppStore.setState(emptyAppData())
    clearLocalPrefs()
    await clearOfflineCache()
    await unregisterServiceWorkers()
    await useConsentStore.getState().reset()
  })
}

/**
 * 換帳號時「改用新帳號的雲端資料」：只清掉這台裝置上舊帳號的主資料與自動備份快照（不碰雲端）。
 * 使用條款同意紀錄、語言等偏好設定與登入狀態都保留。清除期間凍結所有視窗的寫入，其他視窗清完後重新載入。
 */
export async function clearAccountData() {
  await whileClearing(async () => {
    await webStorage.removeItem(STATE_KEY)
    await kv('state').del('acacia-spaces')
    await clearBackups()
    await kv('spacesBackups').clear()
    useBackupStore.getState().reset()
    useAppStore.setState(emptyAppData())
  })
}

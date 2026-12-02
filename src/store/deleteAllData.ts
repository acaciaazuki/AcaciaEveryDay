import { clearBackups } from '../adapters/backupStorage'
import { clearStateStorage } from '../adapters/storage'
import { BACKUP_DRIVE_FILE, deleteFile, DRIVE_FILE, findFile, LEGACY_DRIVE_FILE, SPACES_DRIVE_FILE } from '../adapters/drive'
import { emptyAppData } from '../core/schema'
import { useAppStore } from './useAppStore'
import { useBackupStore } from './useBackupStore'
import { useConsentStore } from './useConsentStore'
import { kv } from '../adapters/kv'
import { useSyncStore } from './useSyncStore'
import { STATE_KEY, whileClearing } from './crossWindow'
import { webStorage } from '../adapters/storage'

/** ACACIA 在 Google Drive 應用程式專用資料夾裡會用到的所有檔案（含舊版網站的同步檔、已移除的共享行事曆同步檔） */
export const CLOUD_FILES = [DRIVE_FILE, BACKUP_DRIVE_FILE, SPACES_DRIVE_FILE, LEGACY_DRIVE_FILE] as const

/**
 * localStorage 裡的小設定（語言、字體大小、最近搜尋）與 sessionStorage 裡的分頁暫存（Google 存取權杖、載入修復記號）
 * 都以 acacia 開頭
 */
function clearLocalPrefs() {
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

/**
 * 清除這台裝置上的所有 ACACIA 資料（不碰雲端）：主資料（含舊版留下的 acacia-spaces）、自動備份快照（含舊版共享空間快照）、
 * 小設定、分頁暫存、離線快取，最後清掉使用條款同意紀錄（畫面回到同意面板，跟第一次使用一樣）。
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

/**
 * 登出並清除這台電腦上的所有本機資料（共用電腦用）：向 Google 撤銷授權後清空本機，
 * 雲端（Drive）上的同步檔與備份完全不動，之後在自己的裝置登入還是拿得到。
 */
export async function signOutAndClearDevice() {
  await useSyncStore.getState().disconnect()
  await clearDeviceData()
}

/**
 * 刪除所有資料：
 * 1. 已登入 Google 時，先刪除 Drive 應用程式專用資料夾裡的同步檔、備份檔與舊版共享行事曆檔（失敗就停下來，本機資料不動）
 * 2. 登出並撤銷這次登入的授權
 * 3. 清除這台裝置上的所有資料與使用條款同意紀錄（clearDeviceData）
 * 回傳是否有刪到雲端資料
 */
export async function deleteAllData(): Promise<{ cloud: boolean }> {
  const { token, disconnect } = useSyncStore.getState()
  let cloud = false
  if (token) {
    for (const name of CLOUD_FILES) {
      // 同名檔案理論上只有一個，保險起見刪到找不到為止
      for (let id = await findFile(token, name), guard = 0; id && guard < 10; id = await findFile(token, name), guard++) {
        await deleteFile(token, id)
        cloud = true
      }
    }
    await disconnect()
  }
  await clearDeviceData()
  return { cloud }
}

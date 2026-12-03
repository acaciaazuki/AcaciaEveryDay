import { BACKUP_DRIVE_FILE, deleteFile, DRIVE_FILE, findFile, LEGACY_DRIVE_FILE, SPACES_DRIVE_FILE } from '../adapters/drive'
import { clearAccountData, clearDeviceData } from './clearLocalData'
import { useSyncStore } from './useSyncStore'

export { clearAccountData, clearDeviceData }

/** ACACIA 在 Google Drive 應用程式專用資料夾裡會用到的所有檔案（含舊版網站的同步檔、已移除的共享行事曆同步檔） */
export const CLOUD_FILES = [DRIVE_FILE, BACKUP_DRIVE_FILE, SPACES_DRIVE_FILE, LEGACY_DRIVE_FILE] as const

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

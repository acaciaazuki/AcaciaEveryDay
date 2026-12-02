import { useCallback, useState, useSyncExternalStore } from 'react'
import { currentInstallState, promptInstall, subscribeInstall, type InstallState } from '../pwa/install'

/**
 * 「安裝到電腦桌面」的狀態與動作（判斷規則在 src/pwa/install.ts）：
 * - state：prompt（Chrome／Edge 可一鍵安裝）、safariMac（加入 Dock）、ios（加入主畫面）、
 *   installed（已在桌面 App 視窗裡，或剛裝好）、unsupported、native（iOS App）
 * - install()：跳出系統安裝視窗（攔下的 beforeinstallprompt 事件呼叫 .prompt()），回傳使用者是否同意
 * 安裝完成（appinstalled）或切換到獨立視窗時，state 會自動更新。
 */
export function usePwaInstall(): { state: InstallState; installing: boolean; install: () => Promise<boolean> } {
  const state = useSyncExternalStore(subscribeInstall, currentInstallState, currentInstallState)
  const [installing, setInstalling] = useState(false)
  const install = useCallback(async () => {
    setInstalling(true)
    try {
      return await promptInstall()
    } finally {
      setInstalling(false)
    }
  }, [])
  return { state, installing, install }
}

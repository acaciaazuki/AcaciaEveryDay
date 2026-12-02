import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyAppData } from '../core/schema'

const revoked: (string | null)[] = []
vi.mock('../adapters/googleAuth', () => ({
  restoreToken: () => null,
  clearStoredToken: () => sessionStorage.removeItem('acacia_next_g_token'),
  signIn: async () => ({ token: 'tok', expiresAt: Date.now() + 3600_000 }),
  // 真正的 signOut 會清掉 sessionStorage 的權杖並向 Google 撤銷
  signOut: async (token: string | null) => {
    sessionStorage.removeItem('acacia_next_g_token')
    revoked.push(token)
  },
  fetchProfile: async () => ({ name: 'QQ' }),
}))

const deleted: string[] = []
vi.mock('../adapters/drive', () => ({
  DRIVE_FILE: 'acacia_data_v2.json',
  LEGACY_DRIVE_FILE: 'acacia_data.json',
  SPACES_DRIVE_FILE: 'acacia_spaces_v1.json',
  BACKUP_DRIVE_FILE: 'acacia_backup_v2.json',
  findFile: async () => 'cloud-file',
  download: async () => null,
  upload: async () => 'cloud-file',
  deleteFile: async (_t: string, id: string) => void deleted.push(id),
}))

const { useAppStore } = await import('./useAppStore')
const { useSyncStore } = await import('./useSyncStore')
const { useBackupStore } = await import('./useBackupStore')
const { signOutAndClearDevice } = await import('./deleteAllData')
const storage = await import('../adapters/backupStorage')
const { useConsentStore } = await import('./useConsentStore')

/** 假的 Cache Storage：記錄被刪掉的快取 */
function fakeCaches(names: string[]) {
  const left = new Set(names)
  vi.stubGlobal('caches', {
    keys: async () => [...left],
    delete: async (n: string) => left.delete(n),
  })
  return left
}

describe('登出並清除這台電腦上的所有本機資料（共用電腦）', () => {
  beforeEach(async () => {
    revoked.length = 0
    deleted.length = 0
    localStorage.clear()
    sessionStorage.clear()
    await storage.clearBackups()
    useBackupStore.getState().reset()
    useAppStore.setState(emptyAppData())
  })
  afterEach(() => vi.unstubAllGlobals())

  it('撤銷 Google 授權、清空本機資料／快照／偏好設定／分頁暫存／離線快取，但不刪雲端檔案', async () => {
    const cacheLeft = fakeCaches(['acacia-shell-abc', 'other-site-cache'])
    localStorage.setItem('acacia_lang', 'ja')
    localStorage.setItem('acacia_tasks_done_open', '1')
    localStorage.setItem('unrelated', 'keep')
    localStorage.setItem('acacia_last_account', 'user-1')
    sessionStorage.setItem('acacia_next_g_token', '{"token":"tok"}')
    useSyncStore.setState({ token: 'tok', status: 'synced', profile: { name: 'QQ' } })
    useAppStore.getState().addTask({ title: '私人待辦', loc: '', date: '', time: '' })
    await useBackupStore.getState().backupNow('manual')
    await useConsentStore.getState().accept()

    await signOutAndClearDevice()

    // 有向 Google 撤銷這次的權杖，同步狀態回到未登入
    expect(revoked).toEqual(['tok'])
    expect(useSyncStore.getState()).toMatchObject({ token: null, status: 'signedOut', profile: null })
    // 雲端（Drive）上的檔案一個都沒刪
    expect(deleted).toEqual([])
    // 本機全部清空
    expect(useAppStore.getState().tasks).toEqual([])
    expect(useAppStore.getState().updatedAt).toBe(0)
    expect((await storage.loadIndex()).snapshots).toEqual([])
    expect(localStorage.getItem('acacia_lang')).toBeNull()
    expect(localStorage.getItem('acacia_tasks_done_open')).toBeNull()
    expect(localStorage.getItem('unrelated')).toBe('keep')
    // 這台裝置綁定的帳號紀錄也清掉：下一個人登入時不會被當成換帳號
    expect(localStorage.getItem('acacia_last_account')).toBeNull()
    expect(sessionStorage.getItem('acacia_next_g_token')).toBeNull()
    // 只刪本站的離線快取
    expect([...cacheLeft]).toEqual(['other-site-cache'])
    // 回到第一次使用的同意畫面
    expect(useConsentStore.getState().status).toBe('required')
  })

  it('沒有登入時也能清除本機資料；瀏覽器不支援 Cache Storage 時照常完成', async () => {
    vi.stubGlobal('caches', undefined)
    useSyncStore.setState({ token: null, status: 'signedOut' })
    useAppStore.getState().addTask({ title: '本機', loc: '', date: '', time: '' })
    await signOutAndClearDevice()
    expect(revoked).toEqual([null])
    expect(useAppStore.getState().tasks).toEqual([])
    expect(deleted).toEqual([])
  })
})

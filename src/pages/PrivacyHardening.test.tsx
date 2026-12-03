import 'fake-indexeddb/auto'
import { createHash } from 'node:crypto'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { accountInitial, hashAccountId, sha256Hex } from '../core/accountHash'
import { emptyAppData } from '../core/schema'
import i18n from '../i18n'

const revoked: (string | null)[] = []
vi.mock('../adapters/googleAuth', () => ({
  restoreToken: () => null,
  clearStoredToken: () => {},
  signIn: async () => ({ token: 'tok-cloud', expiresAt: Date.now() + 3600_000 }),
  signOut: async (token: string | null) => void revoked.push(token),
  fetchProfile: async () => ({ name: '小八', sub: '10987654321' }),
  MissingDriveScopeError: class MissingDriveScopeError extends Error {},
}))

const cloudFiles = new Map<string, string>()
vi.mock('../adapters/drive', () => ({
  DRIVE_FILE: 'acacia_data_v2.json',
  LEGACY_DRIVE_FILE: 'acacia_data.json',
  SPACES_DRIVE_FILE: 'acacia_spaces_v1.json',
  BACKUP_DRIVE_FILE: 'acacia_backup_v2.json',
  isInsufficientPermission: () => false,
  findFile: async (_t: string, name: string) => (cloudFiles.has(name) ? `id:${name}` : null),
  download: async () => null,
  upload: async (_t: string, _id: string | null, name: string) => {
    cloudFiles.set(name, '{}')
    return `id:${name}`
  },
  deleteFile: async (_t: string, id: string) => {
    const name = id.replace(/^id:/, '')
    cloudFiles.delete(name)
  },
}))

const { useAppStore } = await import('../store/useAppStore')
const { useSyncStore } = await import('../store/useSyncStore')
const { useBackupStore } = await import('../store/useBackupStore')
const { clearDeviceData } = await import('../store/clearLocalData')
const { SyncPanel } = await import('../components/SyncPanel')

describe('隱私與第三方授權強化', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    revoked.length = 0
    cloudFiles.clear()
    localStorage.clear()
    sessionStorage.clear()
    useAppStore.setState(emptyAppData())
    useSyncStore.setState({ status: 'signedOut', token: null, fileId: null, profile: null, pending: false })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('SHA-256 實作與 Node 原生 crypto 完全一致，且帳號識別只輸出不可逆單向雜湊', () => {
    for (const sample of ['', 'abc', '109876543210987654321', '小八 ACACIA Everyday 台灣相思樹', 'a'.repeat(200)]) {
      expect(sha256Hex(sample)).toBe(createHash('sha256').update(sample, 'utf8').digest('hex'))
    }
    const h = hashAccountId('10987654321')
    expect(h).toBe(`sha256:${createHash('sha256').update('acacia-account-v1:10987654321', 'utf8').digest('hex')}`)
    expect(h).not.toContain('10987654321')
  })

  it('登入後顯示本機名稱首字徽章，不渲染任何外部大頭貼 <img>', () => {
    expect(accountInitial('小八')).toBe('小')
    expect(accountInitial('  acacia  ')).toBe('A')
    expect(accountInitial('')).toBeNull()

    useSyncStore.setState({ status: 'synced', token: 'tok-cloud', profile: { name: '小八', sub: '10987654321' }, lastSyncedAt: Date.now() })
    const { container } = render(<SyncPanel showHelp />)
    expect(screen.getByTestId('account-initial')).toHaveTextContent('小')
    expect(container.querySelector('img')).toBeNull()
  })

  it('清理舊版遺留雲端檔：只刪除 acacia_spaces_v1.json 與 acacia_data.json，保留 v2 同步檔與登入狀態', async () => {
    cloudFiles.set('acacia_data_v2.json', '{"v":2}')
    cloudFiles.set('acacia_backup_v2.json', '{"b":2}')
    cloudFiles.set('acacia_spaces_v1.json', '{"old":1}')
    cloudFiles.set('acacia_data.json', '{"v":1}')
    useSyncStore.setState({ status: 'synced', token: 'tok-cloud', profile: { name: '小八' }, lastSyncedAt: Date.now() })

    render(<SyncPanel showHelp />)
    await act(async () => {
      fireEvent.click(screen.getByTestId('clean-legacy-cloud'))
    })

    expect([...cloudFiles.keys()].sort()).toEqual(['acacia_backup_v2.json', 'acacia_data_v2.json'])
    expect(useSyncStore.getState().status).toBe('synced')
    expect(screen.getByText('已清理 2 個舊版遺留雲端檔。')).toBeInTheDocument()
  })

  it('清除雲端副本並停止同步（保留本機資料）：清空所有雲端檔並撤銷授權，本機待辦與快照完整保留', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    cloudFiles.set('acacia_data_v2.json', '{"v":2}')
    cloudFiles.set('acacia_backup_v2.json', '{"b":2}')
    cloudFiles.set('acacia_spaces_v1.json', '{"old":1}')
    useAppStore.getState().addTask({ title: '留在這台電腦的待辦', loc: '', date: '', time: '' })
    await useBackupStore.getState().backupNow('manual')
    useSyncStore.setState({ status: 'synced', token: 'tok-cloud', profile: { name: '小八' }, lastSyncedAt: Date.now() })

    render(<SyncPanel showHelp />)
    await act(async () => {
      fireEvent.click(screen.getByTestId('clear-cloud-keep-local'))
    })

    // 雲端全部刪除且已向 Google 撤銷授權、停止同步
    expect([...cloudFiles.keys()]).toEqual([])
    expect(revoked).toEqual(['tok-cloud'])
    expect(useSyncStore.getState()).toMatchObject({ status: 'signedOut', token: null, profile: null })
    // 本機資料與快照完全保留
    expect(useAppStore.getState().tasks.map((t) => t.title)).toEqual(['留在這台電腦的待辦'])
    expect(useBackupStore.getState().snapshots.length).toBe(1)
    expect(screen.getByText('已刪除 Google Drive 雲端副本並停止同步，這台裝置的本機資料已完整保留。')).toBeInTheDocument()
  })

  it('清除本機資料時一併呼叫 unregister() 註銷已安裝的 Service Worker', async () => {
    const unregisterA = vi.fn().mockResolvedValue(true)
    const unregisterB = vi.fn().mockResolvedValue(true)
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { getRegistrations: async () => [{ unregister: unregisterA }, { unregister: unregisterB }] },
    })

    await clearDeviceData()

    expect(unregisterA).toHaveBeenCalledTimes(1)
    expect(unregisterB).toHaveBeenCalledTimes(1)
  })
})

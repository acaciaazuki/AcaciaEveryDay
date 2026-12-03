import 'fake-indexeddb/auto'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import { emptyAppData, SCHEMA_VERSION, type AppData } from '../core/schema'
import { hashAccountId } from '../core/accountHash'

let currentSub = 'user-new'
const revoked: (string | null)[] = []
vi.mock('../adapters/googleAuth', () => ({
  restoreToken: () => null,
  clearStoredToken: () => {},
  signIn: async () => ({ token: `tok-${currentSub}`, expiresAt: Date.now() + 3600_000 }),
  signOut: async (token: string | null) => void revoked.push(token),
  fetchProfile: async () => ({ name: currentSub === 'user-new' ? '新的人' : '原本的人', sub: currentSub }),
  MissingDriveScopeError: class MissingDriveScopeError extends Error {},
}))

/** 假的 Google Drive：新帳號雲端上已經有自己的資料 */
const cloud = { file: null as string | null, uploads: 0, downloads: 0 }
vi.mock('../adapters/drive', () => ({
  DRIVE_FILE: 'acacia_data_v2.json',
  LEGACY_DRIVE_FILE: 'acacia_data.json',
  SPACES_DRIVE_FILE: 'acacia_spaces_v1.json',
  BACKUP_DRIVE_FILE: 'acacia_backup_v2.json',
  isInsufficientPermission: () => false,
  findFile: async () => (cloud.file ? 'file-1' : null),
  download: async () => {
    cloud.downloads++
    return JSON.parse(cloud.file!)
  },
  upload: async (_t: string, _id: string | null, _n: string, data: unknown) => {
    cloud.uploads++
    cloud.file = JSON.stringify(data)
    return 'file-1'
  },
}))

const { useAppStore } = await import('./useAppStore')
const { useSyncStore, LAST_ACCOUNT_KEY, lastAccount, needsAccountChoice } = await import('./useSyncStore')
const { AccountSwitchDialog } = await import('../components/AccountSwitchDialog')
const st = () => useAppStore.getState()
const titles = (d: Pick<AppData, 'tasks'>) => d.tasks.map((t) => t.title).sort()
const cloudTitles = () => titles(JSON.parse(cloud.file!) as AppData)

/** 新帳號雲端上已有的資料 */
const newAccountCloud = () =>
  JSON.stringify({
    ...emptyAppData(),
    schemaVersion: SCHEMA_VERSION,
    updatedAt: 1000,
    tasks: [{ id: 'n1', title: '新帳號的待辦', loc: '', date: '', time: '', done: false }],
    syncMeta: { base: 0, t: { 'tasks:n1': 1000 }, del: {} },
  })

describe('同一個視窗換 Google 帳號：不讓前一個人的資料混進新帳號', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    Object.assign(cloud, { file: newAccountCloud(), uploads: 0, downloads: 0 })
    revoked.length = 0
    currentSub = 'user-new'
    localStorage.clear()
    useAppStore.setState({ ...emptyAppData(), syncMeta: undefined })
    useSyncStore.setState({ status: 'signedOut', token: null, fileId: null, profile: null, pending: false })
  })

  it('登入的帳號跟上次不同、本機又有資料：同步暫停，不下載也不上傳，期間的修改也不會被合併進新帳號', async () => {
    localStorage.setItem(LAST_ACCOUNT_KEY, 'user-old')
    st().addTask({ title: '前一個人的記帳', loc: '', date: '', time: '' })
    await useSyncStore.getState().connect(true)
    expect(useSyncStore.getState()).toMatchObject({ status: 'accountChoice', token: null })
    expect([cloud.downloads, cloud.uploads]).toEqual([0, 0])
    // 等待選擇時又改了資料：自動上傳不會啟動（新帳號的權杖還沒交給同步）
    st().addTask({ title: '等待中的修改', loc: '', date: '', time: '' })
    await useSyncStore.getState().push()
    expect(cloud.uploads).toBe(0)
    expect(cloudTitles()).toEqual(['新帳號的待辦'])
  })

  it('選「改用新帳號的雲端資料」：先清掉本機舊帳號資料，再載入新帳號的雲端資料；新帳號雲端不會出現舊資料', async () => {
    localStorage.setItem(LAST_ACCOUNT_KEY, 'user-old')
    localStorage.setItem('acacia_lang', 'zh-TW')
    st().addTask({ title: '前一個人的記帳', loc: '', date: '', time: '' })
    await useSyncStore.getState().connect(true)
    await useSyncStore.getState().resolveAccountChoice('useCloud')
    expect(useSyncStore.getState()).toMatchObject({ status: 'synced', token: 'tok-user-new' })
    expect(titles(st())).toEqual(['新帳號的待辦'])
    expect(cloudTitles()).toEqual(['新帳號的待辦'])
    expect(lastAccount()).toBe(hashAccountId('user-new'))
    expect(localStorage.getItem(LAST_ACCOUNT_KEY)).toBe(hashAccountId('user-new'))
    expect(localStorage.getItem(LAST_ACCOUNT_KEY)).not.toContain('user-new')
    // 語言等偏好設定保留
    expect(localStorage.getItem('acacia_lang')).toBe('zh-TW')
  })

  it('選「合併進新帳號」：本機資料與新帳號雲端資料都保留', async () => {
    localStorage.setItem(LAST_ACCOUNT_KEY, 'user-old')
    st().addTask({ title: '離線時記的', loc: '', date: '', time: '' })
    await useSyncStore.getState().connect(true)
    await useSyncStore.getState().resolveAccountChoice('merge')
    expect(cloudTitles()).toEqual(['新帳號的待辦', '離線時記的'])
    expect(titles(st())).toEqual(['新帳號的待辦', '離線時記的'])
    expect(lastAccount()).toBe(hashAccountId('user-new'))
  })

  it('取消：撤銷新帳號的權杖，維持未登入，本機資料不變，舊帳號紀錄自動升級為單向雜湊', async () => {
    localStorage.setItem(LAST_ACCOUNT_KEY, 'user-old')
    st().addTask({ title: '前一個人的記帳', loc: '', date: '', time: '' })
    await useSyncStore.getState().connect(true)
    await useSyncStore.getState().resolveAccountChoice('cancel')
    expect(useSyncStore.getState()).toMatchObject({ status: 'signedOut', token: null })
    expect(revoked).toEqual(['tok-user-new'])
    expect(titles(st())).toEqual(['前一個人的記帳'])
    expect(lastAccount()).toBe(hashAccountId('user-old'))
  })

  it('第一次從純離線登入（沒有帳號紀錄）、同一個帳號、或本機沒有資料：照原本流程直接合併，不打擾', async () => {
    st().addTask({ title: '離線先記的', loc: '', date: '', time: '' })
    await useSyncStore.getState().connect(true)
    expect(useSyncStore.getState().status).toBe('synced')
    expect(lastAccount()).toBe(hashAccountId('user-new'))
    expect(cloudTitles()).toEqual(['新帳號的待辦', '離線先記的'])

    const local = st().exportData()
    expect(needsAccountChoice('user-new', hashAccountId('user-new'), local)).toBe(false)
    expect(needsAccountChoice('user-new', 'user-new', local)).toBe(false)
    expect(needsAccountChoice('user-x', hashAccountId('user-new'), { ...emptyAppData(), updatedAt: 0 })).toBe(false)
    expect(needsAccountChoice(undefined, hashAccountId('user-new'), local)).toBe(false)
    expect(needsAccountChoice('user-x', hashAccountId('user-new'), local)).toBe(true)
  })

  it('確認視窗清楚列出兩個選項；關掉視窗等於取消', async () => {
    localStorage.setItem(LAST_ACCOUNT_KEY, 'user-old')
    st().addTask({ title: '前一個人的記帳', loc: '', date: '', time: '' })
    await useSyncStore.getState().connect(true)
    render(<AccountSwitchDialog />)
    expect(screen.getByRole('dialog', { name: '登入了不同的 Google 帳號' })).toBeInTheDocument()
    expect(screen.getByText(/「新的人」跟這台裝置上次同步的帳號不同/)).toBeInTheDocument()
    expect(screen.getByText('改用新帳號的雲端資料（先清除這台裝置上的舊帳號資料）')).toBeInTheDocument()
    await act(async () => fireEvent.click(screen.getByText('將這台裝置目前的資料合併進新帳號')))
    expect(useSyncStore.getState().status).toBe('synced')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

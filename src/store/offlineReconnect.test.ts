import 'fake-indexeddb/auto'
import { act, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import { mergeAppData } from '../core/appMerge'
import { emptyAppData, type AppData, type Task } from '../core/schema'

vi.mock('../adapters/googleAuth', () => ({
  restoreToken: () => null,
  clearStoredToken: () => {},
  signIn: async () => ({ token: 'tok', expiresAt: Date.now() + 3600_000 }),
  signOut: async () => {},
  fetchProfile: async () => ({ name: 'QQ', sub: 'user-1' }),
  MissingDriveScopeError: class MissingDriveScopeError extends Error {},
}))

/**
 * 假的 Google Drive：存 JSON 字串（跟真的一樣是複本），記錄每次上傳。
 * beforeUpload 可以在上傳前插入「另一台裝置剛好先上傳」的情況，並回傳 412。
 */
const cloud = { file: null as string | null, offline: false, uploads: 0, downloads: 0 }
let beforeUpload: (() => void) | null = null
const offlineError = () => new TypeError('Failed to fetch')
vi.mock('../adapters/drive', () => ({
  DRIVE_FILE: 'acacia_data_v2.json',
  LEGACY_DRIVE_FILE: 'acacia_data.json',
  SPACES_DRIVE_FILE: 'acacia_spaces_v1.json',
  BACKUP_DRIVE_FILE: 'acacia_backup_v2.json',
  isInsufficientPermission: () => false,
  findFile: async () => {
    if (cloud.offline) throw offlineError()
    return cloud.file ? 'file-1' : null
  },
  download: async () => {
    if (cloud.offline) throw offlineError()
    cloud.downloads++
    return JSON.parse(cloud.file!)
  },
  upload: async (_t: string, _id: string | null, _n: string, data: unknown) => {
    if (cloud.offline) throw offlineError()
    if (beforeUpload) {
      const hook = beforeUpload
      beforeUpload = null
      hook()
      throw Object.assign(new Error('Drive 412'), { status: 412 })
    }
    cloud.uploads++
    cloud.file = JSON.stringify(data)
    return 'file-1'
  },
}))

const { useAppStore } = await import('./useAppStore')
const { useSyncStore } = await import('./useSyncStore')
const { StorageBadge } = await import('../components/StorageBadge')
const st = () => useAppStore.getState()
const cloudData = () => JSON.parse(cloud.file!) as AppData
const titles = (d: Pick<AppData, 'tasks'>) => d.tasks.map((t) => t.title).sort()
const add = (title: string) => st().addTask({ title, loc: '', date: '', time: '' })
const idOf = (title: string) => st().tasks.find((t) => t.title === title)!.id

/** 另一台裝置對雲端檔案做修改：每筆修改都附上它自己的修改時間（跟真的同步一樣） */
function otherDevice(edit: (d: AppData) => { tasks: Task[]; at: Record<string, number> }) {
  const d = cloudData()
  const { tasks, at } = edit(d)
  const meta = d.syncMeta ?? { base: 0, t: {}, del: {} }
  cloud.file = JSON.stringify({ ...d, tasks, updatedAt: Math.max(d.updatedAt, ...Object.values(at)), syncMeta: { ...meta, t: { ...meta.t, ...at } } })
}

const setOnline = (on: boolean) => {
  cloud.offline = !on
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => on })
  window.dispatchEvent(new Event(on ? 'online' : 'offline'))
}
const waitSync = async () => {
  for (let i = 0; i < 40 && (useSyncStore.getState().status === 'syncing' || useSyncStore.getState().status === 'connecting'); i++) await new Promise((r) => setTimeout(r, 25))
}

describe('雲端競態：上傳前雲端已被別處更新（412）', () => {
  beforeEach(() => {
    Object.assign(cloud, { file: null, offline: false, uploads: 0, downloads: 0 })
    beforeUpload = null
    useAppStore.setState({ ...emptyAppData(), syncMeta: undefined })
    useSyncStore.setState({ status: 'signedOut', token: null, fileId: null, profile: null, pending: false })
  })

  it('第一次上傳回 412：自動重新拉取新檔、合併兩邊的修改再上傳，雙方資料零遺失', async () => {
    add('筆電原有')
    await useSyncStore.getState().connect(true)
    expect(titles(cloudData())).toEqual(['筆電原有'])

    // 筆電新增一筆；上傳前另一個視窗／手機剛好先更新了雲端
    add('筆電新增')
    beforeUpload = () =>
      otherDevice((d) => ({
        tasks: [{ id: 'phone-1', title: '手機新增', loc: '', date: '', time: '', done: false }, ...d.tasks],
        at: { 'tasks:phone-1': Date.now() },
      }))
    const downloadsBefore = cloud.downloads
    await useSyncStore.getState().push()

    expect(useSyncStore.getState().status).toBe('synced')
    // 重新拉了一次雲端（412 之後）再上傳
    expect(cloud.downloads - downloadsBefore).toBe(2)
    expect(titles(cloudData())).toEqual(['手機新增', '筆電原有', '筆電新增'])
    expect(titles(st())).toEqual(['手機新增', '筆電原有', '筆電新增'])
    expect(useSyncStore.getState().pending).toBe(false)
  })

  it('一直衝突時最多重試 3 次就停下，標記同步失敗，本機資料不受影響', async () => {
    add('本機')
    await useSyncStore.getState().connect(true)
    add('第二筆')
    let conflicts = 0
    const always = () => {
      conflicts++
      beforeUpload = always
    }
    beforeUpload = always
    await useSyncStore.getState().push()
    beforeUpload = null
    expect(conflicts).toBe(3)
    expect(useSyncStore.getState().status).toBe('error')
    expect(titles(st())).toEqual(['本機', '第二筆'])
  })
})

describe('離線編輯 → 另一台裝置修改雲端 → 離線端恢復連線', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    Object.assign(cloud, { file: null, offline: false, uploads: 0, downloads: 0 })
    beforeUpload = null
    setOnline(true)
    useAppStore.setState({ ...emptyAppData(), syncMeta: undefined })
    useSyncStore.setState({ status: 'signedOut', token: null, fileId: null, profile: null, pending: false })
  })
  afterEach(() => setOnline(true))

  it('不同項目都保留；同一項目以較晚的修改為準；恢復連線時一定先拉取雲端再上傳', async () => {
    for (const t of ['A', 'B', 'E']) add(t)
    await useSyncStore.getState().connect(true)
    const syncedAt = Date.now()

    // 筆電離線：徽章顯示「離線編輯中」
    setOnline(false)
    render(createElement(MemoryRouter, null, createElement(StorageBadge)))
    st().updateTask(idOf('A'), { title: 'A 筆電離線改' })
    add('C 筆電離線新增')
    st().updateTask(idOf('E'), { title: 'E 筆電離線改（較早）' })
    await act(async () => {
      await useSyncStore.getState().push()
    })
    expect(useSyncStore.getState().pending).toBe(true)
    expect(screen.getByText('離線編輯中（恢復連線後自動合併）')).toBeInTheDocument()

    // 同時間，線上的手機修改了雲端：B（另一個項目）、A（比筆電早）、E（比筆電晚）
    const laptopEditedAt = st().syncMeta!.t[`tasks:${idOf('A 筆電離線改')}`]!
    otherDevice((d) => ({
      tasks: d.tasks.map((t) =>
        t.title === 'B' ? { ...t, title: 'B 手機改' } : t.title === 'A' ? { ...t, title: 'A 手機改（較早）' } : t.title === 'E' ? { ...t, title: 'E 手機改（較晚）' } : t,
      ),
      at: {
        [`tasks:${d.tasks.find((t) => t.title === 'B')!.id}`]: laptopEditedAt + 10,
        [`tasks:${d.tasks.find((t) => t.title === 'A')!.id}`]: syncedAt + 1 > laptopEditedAt ? laptopEditedAt - 1 : syncedAt + 1,
        [`tasks:${d.tasks.find((t) => t.title === 'E')!.id}`]: laptopEditedAt + 5000,
      },
    }))
    const before = cloud.downloads

    // 恢復連線：自動同步（online 事件），先拉取雲端再合併上傳
    await act(async () => {
      setOnline(true)
      await waitSync()
    })
    expect(cloud.downloads).toBeGreaterThan(before)
    expect(useSyncStore.getState()).toMatchObject({ status: 'synced', pending: false })
    const expected = ['A 筆電離線改', 'B 手機改', 'C 筆電離線新增', 'E 手機改（較晚）']
    expect(titles(cloudData())).toEqual(expected)
    expect(titles(st())).toEqual(expected)
    expect(screen.getByText('已連結雲端同步')).toBeInTheDocument()
  })

  it('兩邊合併的結果跟從另一邊合併一樣（每台裝置收斂到同一份資料）', async () => {
    add('甲')
    await useSyncStore.getState().connect(true)
    setOnline(false)
    st().updateTask(idOf('甲'), { title: '甲（筆電）' })
    const laptop = st().exportData()
    otherDevice((d) => ({ tasks: [...d.tasks, { id: 'p', title: '乙（手機）', loc: '', date: '', time: '', done: false }], at: { 'tasks:p': Date.now() } }))
    const phone = cloudData()
    const now = Date.now()
    expect(titles(mergeAppData(laptop, phone, now))).toEqual(titles(mergeAppData(phone, laptop, now)))
  })
})

import 'fake-indexeddb/auto'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import { MAX_IMPORT_BYTES } from '../core/importGuard'
import { emptyAppData } from '../core/schema'

const clearDevice = vi.fn(async () => {})
vi.mock('../store/deleteAllData', async (orig) => ({ ...(await orig<object>()), signOutAndClearDevice: () => clearDevice() }))

const { SyncPanel } = await import('./SyncPanel')
const { SettingsPage } = await import('../pages/SettingsPage')
const { useSyncStore } = await import('../store/useSyncStore')
const { useAppStore } = await import('../store/useAppStore')

describe('登出確認：共用電腦可以一併清除本機資料', () => {
  const disconnect = vi.fn(async () => {})
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    clearDevice.mockClear()
    disconnect.mockClear()
    useSyncStore.setState({ status: 'synced', token: 'tok', profile: { name: 'QQ' }, lastSyncedAt: Date.now(), disconnect })
  })
  afterEach(() => vi.restoreAllMocks())

  it('兩個選項都清楚列出；「僅中斷雲端連結」只登出、不清本機資料', () => {
    render(<SyncPanel />)
    fireEvent.click(screen.getByText('登出雲端帳號'))
    const dialog = screen.getByRole('dialog', { name: '登出 Google 帳號' })
    expect(within(dialog).getByText('登出並清除這台電腦上的所有本機資料')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByText('僅中斷雲端連結（保留這台電腦上的資料）'))
    expect(disconnect).toHaveBeenCalledTimes(1)
    expect(clearDevice).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('「登出並清除」再確認一次才執行；還有未同步的修改時提醒會消失', async () => {
    useSyncStore.setState({ status: 'error' })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    render(<SyncPanel />)
    fireEvent.click(screen.getByText('登出雲端帳號'))
    const clear = () => within(screen.getByRole('dialog')).getByText('登出並清除這台電腦上的所有本機資料')
    fireEvent.click(clear())
    expect(confirm.mock.calls[0][0]).toContain('還有修改沒有同步到雲端')
    expect(clearDevice).not.toHaveBeenCalled()
    await act(async () => fireEvent.click(clear()))
    expect(clearDevice).toHaveBeenCalledTimes(1)
    expect(disconnect).not.toHaveBeenCalled()
  })
})

describe('設定頁匯入：超大檔案溫和拒絕', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState({ ...emptyAppData(), tasks: [{ id: 'keep', title: '原本的待辦', loc: '', date: '', time: '', done: false }] })
  })
  afterEach(() => vi.restoreAllMocks())

  it('超過 10 MB 的檔案不讀取、不詢問，直接提示，原本的資料不變', async () => {
    const confirm = vi.spyOn(window, 'confirm')
    const { container } = render(<MemoryRouter><SettingsPage /></MemoryRouter>)
    const file = new File(['{}'], 'huge.json', { type: 'application/json' })
    Object.defineProperty(file, 'size', { value: MAX_IMPORT_BYTES + 1 })
    const text = vi.spyOn(file, 'text')
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } })
    await waitFor(() => expect(screen.getByText('這個檔案超過 10 MB，看起來不是 ACACIA 的備份檔，所以沒有匯入。資料沒有變動。')).toBeInTheDocument())
    expect(text).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
    expect(useAppStore.getState().tasks.map((t) => t.id)).toEqual(['keep'])
  })

  it('含 __proto__ 的檔案：危險鍵值被丟掉，其餘資料正常匯入', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { container } = render(<MemoryRouter><SettingsPage /></MemoryRouter>)
    const json = JSON.stringify({ ...emptyAppData(), updatedAt: 5, tasks: [{ id: 'n', title: '匯入的待辦', loc: '', date: '', time: '', done: false }] }).replace('"tasks":[', '"__proto__":{"polluted":true},"tasks":[')
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [new File([json], 'b.json')] } })
    await waitFor(() => expect(screen.getByText('已匯入資料')).toBeInTheDocument())
    expect(useAppStore.getState().tasks.map((t) => t.title)).toEqual(['匯入的待辦'])
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
})

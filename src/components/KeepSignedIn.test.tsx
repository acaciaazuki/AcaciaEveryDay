import 'fake-indexeddb/auto'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setNativeForTests } from '../adapters/kv'
import i18n from '../i18n'
import { useSyncStore } from '../store/useSyncStore'
import { SyncPanel } from './SyncPanel'

const preloadGis = vi.fn()
vi.mock('../adapters/googleAuth', () => ({
  restoreToken: () => null,
  signIn: async () => ({ token: 'tok', expiresAt: Date.now() + 3600_000 }),
  signOut: async () => {},
  clearStoredToken: () => {},
  MissingDriveScopeError: class extends Error {},
  fetchProfile: async () => ({ name: 'QQ' }),
  preloadGis: () => preloadGis(),
}))

describe('保持登入的畫面', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    setNativeForTests(false)
    preloadGis.mockReset()
  })
  afterEach(() => setNativeForTests(null))

  it('權杖到期：顯示保持登入中、溫和說明與「繼續同步」，不顯示錯誤；先載入 Google 登入程式', () => {
    const resume = vi.fn(async () => {})
    useSyncStore.setState({ status: 'resume', token: null, profile: { name: 'QQ', sub: 'user-1' }, resume })
    render(<SyncPanel showHelp />)
    expect(screen.getByRole('status')).toHaveTextContent('保持登入中')
    expect(document.querySelector('[data-keep-signed-in]')).toHaveTextContent('保持登入')
    expect(document.querySelector('[data-resume-help]')).toHaveTextContent('不會再問一次權限')
    expect(screen.queryByText(/同步失敗/)).toBeNull()
    expect(preloadGis).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '繼續同步' }))
    expect(resume).toHaveBeenCalled()
  })

  it('同步中的帳號名字旁顯示「保持登入」小標記；訪客模式不顯示', () => {
    useSyncStore.setState({ status: 'synced', token: 'tok', profile: { name: 'QQ' }, lastSyncedAt: Date.now() })
    const { unmount } = render(<SyncPanel />)
    expect(document.querySelector('[data-keep-signed-in]')).not.toBeNull()
    unmount()
    useSyncStore.setState({ status: 'signedOut', token: null, profile: null })
    render(<SyncPanel />)
    expect(document.querySelector('[data-keep-signed-in]')).toBeNull()
  })

  it('iOS App：不顯示保持登入標記', () => {
    setNativeForTests(true)
    useSyncStore.setState({ status: 'signedOut', token: null, profile: null })
    render(<SyncPanel showHelp />)
    expect(document.querySelector('[data-keep-signed-in]')).toBeNull()
  })
})

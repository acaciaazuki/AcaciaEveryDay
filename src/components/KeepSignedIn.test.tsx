import 'fake-indexeddb/auto'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setNativeForTests } from '../adapters/kv'
import i18n from '../i18n'
import { useSyncStore } from '../store/useSyncStore'
import { ResumeSyncPrompt } from './ResumeSyncPrompt'
import { StorageBadge } from './StorageBadge'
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

  it('有修改要同步：設定頁顯示溫和說明與「繼續同步」，不顯示錯誤；先載入 Google 登入程式', () => {
    const resume = vi.fn(async () => {})
    useSyncStore.setState({ status: 'resume', token: null, profile: { name: 'QQ', sub: 'user-1' }, resume })
    render(<SyncPanel showHelp />)
    expect(screen.getByRole('status')).toHaveTextContent('有修改還沒同步')
    expect(document.querySelector('[data-keep-signed-in]')).toHaveTextContent('保持登入')
    expect(document.querySelector('[data-resume-help]')).toHaveTextContent('不會再問一次權限')
    expect(screen.queryByText(/同步失敗/)).toBeNull()
    expect(preloadGis).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '繼續同步' }))
    expect(resume).toHaveBeenCalled()
  })

  it('待命中（沒有修改）：側欄不跳按鈕也不顯示說明，只有可點的「立即同步」', () => {
    const resume = vi.fn(async () => {})
    useSyncStore.setState({ status: 'standby', token: null, profile: { name: 'QQ', sub: 'user-1' }, lastSyncedAt: null, resume })
    render(<SyncPanel />)
    // 名字旁已有「保持登入」標記，狀態只說重點，不會在側欄被截斷
    expect(screen.getByRole('status')).toHaveTextContent('雲端可能有新資料')
    expect(screen.getByRole('status')).not.toHaveClass('truncate')
    expect(document.querySelector('[data-keep-signed-in]')).toHaveTextContent('保持登入')
    expect(document.querySelector('[data-resume-help]')).toBeNull()
    expect(document.querySelector('[data-resume-sync]')).toBeNull()
    fireEvent.click(document.querySelector('[data-sync-now]')!)
    expect(resume).toHaveBeenCalled()
  })

  it('一鍵恢復小提示：只在有修改且尚未按「稍後」時出現', () => {
    const resume = vi.fn(async () => {})
    const dismissResume = vi.fn(() => useSyncStore.setState({ askResume: false }))
    useSyncStore.setState({ status: 'standby', askResume: false, resume, dismissResume })
    const { rerender } = render(<ResumeSyncPrompt />)
    expect(document.querySelector('[data-resume-prompt]')).toBeNull()
    act(() => useSyncStore.setState({ status: 'resume', askResume: true }))
    rerender(<ResumeSyncPrompt />)
    expect(document.querySelector('[data-resume-prompt]')).toHaveTextContent('修改已存在這台裝置')
    fireEvent.click(screen.getByRole('button', { name: '稍後' }))
    expect(dismissResume).toHaveBeenCalled()
    expect(document.querySelector('[data-resume-prompt]')).toBeNull()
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

  it('待命中（登入已到期）：儲存徽章淡淡提示雲端可能有新資料，點一下才同步，不跳視窗', () => {
    const resume = vi.fn(async () => {})
    useSyncStore.setState({ status: 'standby', token: null, askResume: false, resume })
    render(<StorageBadge />)
    const badge = document.querySelector('[data-storage-badge="stale"]')!
    expect(badge).toHaveTextContent('雲端可能有新資料・點一下更新')
    expect(document.querySelector('[data-resume-prompt]')).toBeNull()
    expect(resume).not.toHaveBeenCalled()
    fireEvent.click(badge)
    expect(resume).toHaveBeenCalled()
  })
})

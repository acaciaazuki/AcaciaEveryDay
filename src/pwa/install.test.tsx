import 'fake-indexeddb/auto'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import { InstallAppCard } from '../components/InstallAppCard'
import { setNativeForTests } from '../adapters/kv'
import { installStateOf, resetInstallForTest, type BeforeInstallPromptEvent, type InstallEnv } from './install'

const UA = {
  chromeMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  edgeWin: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  safariMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
}
const env = (p: Partial<InstallEnv>): InstallEnv => ({ native: false, standalone: false, hasPrompt: false, installed: false, userAgent: UA.chromeMac, maxTouchPoints: 0, ...p })

describe('安裝狀態判斷', () => {
  it('已經在桌面 App（獨立視窗）裡，或剛裝好：顯示已安裝', () => {
    expect(installStateOf(env({ standalone: true, hasPrompt: true }))).toBe('installed')
    expect(installStateOf(env({ installed: true }))).toBe('installed')
  })

  it('Chrome／Edge 有安裝事件時可以一鍵安裝', () => {
    expect(installStateOf(env({ hasPrompt: true }))).toBe('prompt')
    expect(installStateOf(env({ hasPrompt: true, userAgent: UA.edgeWin }))).toBe('prompt')
  })

  it('macOS Safari 提示加入 Dock；iPhone 與偽裝成 Mac 的 iPad 提示加入主畫面', () => {
    expect(installStateOf(env({ userAgent: UA.safariMac }))).toBe('safariMac')
    expect(installStateOf(env({ userAgent: UA.iphone }))).toBe('ios')
    expect(installStateOf(env({ userAgent: UA.safariMac, maxTouchPoints: 5 }))).toBe('ios')
  })

  it('不支援安裝的瀏覽器（Firefox、尚未送出安裝事件的 Chrome）建議改用 Chrome／Edge', () => {
    expect(installStateOf(env({ userAgent: UA.firefox }))).toBe('unsupported')
    expect(installStateOf(env({ userAgent: UA.chromeMac }))).toBe('unsupported')
  })

  it('iOS App（Capacitor）本來就是 App，不顯示安裝入口', () => {
    expect(installStateOf(env({ native: true, hasPrompt: true }))).toBe('native')
  })
})

describe('設定頁「安裝到電腦桌面」', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    resetInstallForTest()
  })
  afterEach(() => {
    setNativeForTests(null)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('Chrome／Edge：按下按鈕跳出系統安裝視窗，同意後顯示已是桌面應用程式', async () => {
    const prompt = vi.fn(async () => {})
    resetInstallForTest(Object.assign(new Event('beforeinstallprompt'), { prompt, userChoice: Promise.resolve({ outcome: 'accepted' as const }) }) as BeforeInstallPromptEvent)
    render(<InstallAppCard />)
    await act(async () => fireEvent.click(screen.getByText('安裝電腦版 App')))
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(screen.getByText('目前已是桌面應用程式版本。')).toBeInTheDocument()
    expect(screen.queryByText('安裝電腦版 App')).not.toBeInTheDocument()
  })

  it('瀏覽器送出安裝事件後按鈕才出現（事件可能比畫面晚到）', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(UA.firefox)
    render(<InstallAppCard />)
    expect(screen.getByText(/目前的瀏覽器不支援安裝/)).toBeInTheDocument()
    act(() =>
      resetInstallForTest(
        Object.assign(new Event('beforeinstallprompt'), { prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'dismissed' as const }) }) as BeforeInstallPromptEvent,
      ),
    )
    expect(screen.getByText('安裝電腦版 App')).toBeInTheDocument()
  })

  it('macOS Safari 顯示「分享 → 加入 Dock」的簡短提示', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(UA.safariMac)
    render(<InstallAppCard />)
    expect(screen.getByText('在 Safari 點選網址列旁的「分享」按鈕 → 選「加入 Dock」。')).toBeInTheDocument()
  })

  it('已經在桌面 App 視窗裡：顯示「目前已是桌面應用程式版本」，沒有安裝按鈕', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(display-mode: standalone)' }) as MediaQueryList)
    render(<InstallAppCard />)
    expect(screen.getByText('目前已是桌面應用程式版本。')).toBeInTheDocument()
  })

  it('iOS App 裡整個區塊不顯示', () => {
    setNativeForTests(true)
    const { container } = render(<InstallAppCard />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('usePwaInstall', () => {
  beforeEach(() => resetInstallForTest())
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('Chromium：攔下的安裝事件呼叫 .prompt()，使用者同意後變成已安裝；安裝事件只能用一次', async () => {
    const { renderHook } = await import('@testing-library/react')
    const { usePwaInstall } = await import('../hooks/usePwaInstall')
    const prompt = vi.fn(async () => {})
    resetInstallForTest(Object.assign(new Event('beforeinstallprompt'), { prompt, userChoice: Promise.resolve({ outcome: 'accepted' as const }) }) as BeforeInstallPromptEvent)
    const { result } = renderHook(() => usePwaInstall())
    expect(result.current.state).toBe('prompt')
    let accepted = false
    await act(async () => {
      accepted = await result.current.install()
    })
    expect(accepted).toBe(true)
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(result.current.state).toBe('installed')
    await act(async () => {
      expect(await result.current.install()).toBe(false)
    })
    expect(prompt).toHaveBeenCalledTimes(1)
  })

  it('使用者在系統視窗按取消：不算安裝，按鈕回到不支援／等待下一次安裝事件', async () => {
    const { renderHook } = await import('@testing-library/react')
    const { usePwaInstall } = await import('../hooks/usePwaInstall')
    resetInstallForTest(Object.assign(new Event('beforeinstallprompt'), { prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'dismissed' as const }) }) as BeforeInstallPromptEvent)
    const { result } = renderHook(() => usePwaInstall())
    await act(async () => {
      expect(await result.current.install()).toBe(false)
    })
    expect(result.current.state).not.toBe('installed')
  })

  it('瀏覽器送出 appinstalled（從網址列安裝完成）：狀態自動變成已安裝', async () => {
    const { renderHook } = await import('@testing-library/react')
    const { usePwaInstall } = await import('../hooks/usePwaInstall')
    const { captureInstallPrompt } = await import('./install')
    captureInstallPrompt()
    const { result } = renderHook(() => usePwaInstall())
    act(() => {
      window.dispatchEvent(new Event('appinstalled'))
    })
    expect(result.current.state).toBe('installed')
  })

  it('iPhone 等不支援 beforeinstallprompt 的 navigator.standalone 模式也判斷為已安裝', async () => {
    const { renderHook } = await import('@testing-library/react')
    const { usePwaInstall } = await import('../hooks/usePwaInstall')
    vi.stubGlobal('matchMedia', () => ({ matches: false }) as unknown as MediaQueryList)
    Object.defineProperty(navigator, 'standalone', { configurable: true, value: true })
    const { result } = renderHook(() => usePwaInstall())
    expect(result.current.state).toBe('installed')
    Object.defineProperty(navigator, 'standalone', { configurable: true, value: undefined })
  })
})

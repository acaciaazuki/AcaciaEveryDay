import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyAppData } from '../core/schema'
import { hashAccountId } from '../core/accountHash'
import { KEEP_SIGNED_IN_KEY, TOKEN_KEY } from '../adapters/authSession'

const auth = vi.hoisted(() => ({
  signIn: vi.fn(async (_o?: { consent?: boolean; hint?: string }) => ({ token: 'tok', expiresAt: Date.now() + 3600_000 })),
  signOut: vi.fn(async (_t: string | null) => {}),
}))
vi.mock('../adapters/googleAuth', () => ({
  restoreToken: () => null,
  signIn: auth.signIn,
  signOut: auth.signOut,
  clearStoredToken: () => sessionStorage.removeItem('acacia_next_g_token'),
  MissingDriveScopeError: class extends Error {},
  fetchProfile: async () => ({ name: 'QQ', sub: 'user-1' }),
  preloadGis: () => {},
}))

const cloud = { file: null as unknown, uploads: 0, finds: 0, unauthorized: false }
vi.mock('../adapters/drive', () => ({
  DRIVE_FILE: 'acacia_data_v2.json',
  LEGACY_DRIVE_FILE: 'acacia_data.json',
  isInsufficientPermission: () => false,
  findFile: async () => {
    cloud.finds++
    if (cloud.unauthorized) throw Object.assign(new Error('Drive 401'), { status: 401 })
    return cloud.file ? 'file-1' : null
  },
  download: async () => {
    if (cloud.unauthorized) throw Object.assign(new Error('Drive 401'), { status: 401 })
    return cloud.file
  },
  upload: async (_t: string, _id: string | null, _n: string, data: unknown) => {
    cloud.uploads++
    cloud.file = data
    return 'file-1'
  },
  deleteFile: async () => {},
}))

const { useAppStore } = await import('./useAppStore')
const { useSyncStore, resetResumeSnoozeForTest } = await import('./useSyncStore')
const cw = await import('./crossWindow')

const addTask = (title: string) => useAppStore.getState().addTask({ title, loc: '', date: '', time: '' })

describe('保持登入', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    cloud.file = null
    cloud.uploads = 0
    cloud.finds = 0
    cloud.unauthorized = false
    auth.signIn.mockClear()
    auth.signOut.mockClear()
    resetResumeSnoozeForTest()
    useAppStore.setState(emptyAppData())
    useSyncStore.setState({ status: 'signedOut', token: null, expiresAt: null, fileId: null, profile: null, pending: false, askResume: false })
  })
  afterEach(() => {
    cw.setCrossWindowForTest(false)
  })

  it('登入成功後只記下「有登入」的記號（值是 1，不含權杖、帳號或姓名），權杖只在 sessionStorage', async () => {
    await useSyncStore.getState().connect(true)
    expect(useSyncStore.getState().status).toBe('synced')
    expect(localStorage.getItem(KEEP_SIGNED_IN_KEY)).toBe('1')
    for (const k of Object.keys(localStorage)) expect(localStorage.getItem(k)).not.toContain('tok')
    expect(sessionStorage.getItem(TOKEN_KEY)).toContain('tok')
  })

  it('重新打開瀏覽器（沒有權杖、有記號）：安靜待命，不跳提示也不會自己跳出 Google 視窗', async () => {
    localStorage.setItem(KEEP_SIGNED_IN_KEY, '1')
    await useSyncStore.getState().connect(false)
    expect(useSyncStore.getState()).toMatchObject({ status: 'standby', askResume: false })
    expect(auth.signIn).not.toHaveBeenCalled()
  })

  it('待命中修改資料：這時才跳出一鍵「繼續同步」，修改先存在本機', async () => {
    localStorage.setItem(KEEP_SIGNED_IN_KEY, '1')
    await useSyncStore.getState().connect(false)
    addTask('剛剛新增')
    expect(useSyncStore.getState()).toMatchObject({ status: 'resume', pending: true, askResume: true })
    expect(useAppStore.getState().tasks.map((t) => t.title)).toContain('剛剛新增')
    expect(cloud.uploads).toBe(0)
  })

  it('按「稍後」：提示關掉，10 分鐘內再修改也不再跳出，之後才再問', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      localStorage.setItem(KEEP_SIGNED_IN_KEY, '1')
      await useSyncStore.getState().connect(false)
      addTask('第一筆')
      useSyncStore.getState().dismissResume()
      addTask('第二筆')
      expect(useSyncStore.getState()).toMatchObject({ status: 'resume', askResume: false, pending: true })
      vi.setSystemTime(Date.now() + 11 * 60_000)
      addTask('第三筆')
      expect(useSyncStore.getState().askResume).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('從沒登入過（沒有記號）：維持訪客模式', async () => {
    await useSyncStore.getState().connect(false)
    expect(useSyncStore.getState().status).toBe('signedOut')
  })

  it('保持登入中的修改先記成待同步，按「繼續同步」帶上帳號提示，合併上傳', async () => {
    await useSyncStore.getState().connect(true)
    useSyncStore.setState({ status: 'standby', token: null, expiresAt: null })
    addTask('離線新增')
    expect(useSyncStore.getState().pending).toBe(true)
    expect(cloud.uploads).toBe(1)
    await useSyncStore.getState().resume()
    expect(auth.signIn).toHaveBeenLastCalledWith({ consent: false, hint: 'user-1' })
    expect(useSyncStore.getState().status).toBe('synced')
    expect(useSyncStore.getState().pending).toBe(false)
    expect((cloud.file as { tasks: { title: string }[] }).tasks.map((t) => t.title)).toContain('離線新增')
  })

  it('按「繼續同步」後關掉 Google 視窗或彈出視窗被擋：回到保持登入中，不顯示錯誤', async () => {
    await useSyncStore.getState().connect(true)
    useSyncStore.setState({ status: 'resume', token: null, expiresAt: null })
    auth.signIn.mockRejectedValueOnce(new Error('popup_failed_to_open'))
    await useSyncStore.getState().resume()
    expect(useSyncStore.getState()).toMatchObject({ status: 'standby', askResume: false })
    expect(useSyncStore.getState().profile?.name).toBe('QQ')
  })

  it('權杖到期後修改資料：不拿過期的權杖呼叫 Drive，保留待同步並跳出一鍵恢復', async () => {
    await useSyncStore.getState().connect(true)
    const finds = cloud.finds
    useSyncStore.setState({ expiresAt: Date.now() + 5_000, pending: true })
    await useSyncStore.getState().push()
    expect(cloud.finds).toBe(finds)
    expect(useSyncStore.getState()).toMatchObject({ status: 'resume', pending: true, askResume: true })
    expect(sessionStorage.getItem(TOKEN_KEY)).toBeNull()
  })

  it('權杖到期時只是切回視窗（沒有修改）：安靜待命，不跳提示', async () => {
    await useSyncStore.getState().connect(true)
    useSyncStore.setState({ expiresAt: Date.now() + 5_000, pending: false })
    await useSyncStore.getState().push()
    expect(useSyncStore.getState()).toMatchObject({ status: 'standby', askResume: false })
  })

  it('Drive 回 401（權杖被撤銷或過期）：溫和地改成保持登入中，而不是同步失敗', async () => {
    await useSyncStore.getState().connect(true)
    cloud.unauthorized = true
    useSyncStore.setState({ pending: true })
    await useSyncStore.getState().push()
    expect(useSyncStore.getState().status).toBe('resume')
  })

  it('登入後不設定時器：權杖還有效時什麼都不做，不會整點自己跳提示', async () => {
    vi.useFakeTimers()
    try {
      await useSyncStore.getState().connect(true)
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('登出：清掉保持登入記號與權杖，並撤銷權杖', async () => {
    await useSyncStore.getState().connect(true)
    await useSyncStore.getState().disconnect()
    expect(localStorage.getItem(KEEP_SIGNED_IN_KEY)).toBeNull()
    expect(sessionStorage.getItem(TOKEN_KEY)).toBeNull()
    expect(auth.signOut).toHaveBeenCalledWith('tok')
    await useSyncStore.getState().connect(false)
    expect(useSyncStore.getState().status).toBe('signedOut')
  })

  describe('跨分頁', () => {
    let peer: BroadcastChannel
    beforeEach(() => {
      cw.setCrossWindowForTest(true)
      peer = new BroadcastChannel('acacia-everyday')
    })
    afterEach(() => peer.close())

    it('新開的分頁向已登入的分頁借權杖，不用再按登入', async () => {
      peer.onmessage = (e: MessageEvent<{ type: string }>) => {
        if (e.data.type === 'token-request') {
          peer.postMessage({ type: 'token-share', from: 'other', token: 'peer-tok', expiresAt: Date.now() + 3000_000, account: hashAccountId('user-1') })
        }
      }
      await useSyncStore.getState().connect(false)
      expect(auth.signIn).not.toHaveBeenCalled()
      expect(useSyncStore.getState().status).toBe('synced')
      expect(useSyncStore.getState().token).toBe('peer-tok')
    })

    it('其他分頁分享的是不同帳號的權杖：不採用', async () => {
      await useSyncStore.getState().connect(true)
      useSyncStore.setState({ status: 'standby', token: null, expiresAt: null })
      peer.postMessage({ type: 'token-share', from: 'other', token: 'stranger', expiresAt: Date.now() + 3000_000, account: hashAccountId('user-2') })
      await new Promise((r) => setTimeout(r, 50))
      expect(useSyncStore.getState().status).toBe('standby')
      expect(useSyncStore.getState().token).toBeNull()
    })

    it('別的分頁按了「繼續同步」：保持登入中的分頁收到同帳號權杖後一起恢復', async () => {
      await useSyncStore.getState().connect(true)
      useSyncStore.setState({ status: 'resume', token: null, expiresAt: null })
      peer.postMessage({ type: 'token-share', from: 'other', token: 'fresh', expiresAt: Date.now() + 3000_000, account: hashAccountId('user-1') })
      await vi.waitFor(() => expect(useSyncStore.getState().status).toBe('synced'))
      expect(useSyncStore.getState().token).toBe('fresh')
    })

    it('其他分頁要權杖時，只分享還有效的權杖，帳號以雜湊標示', async () => {
      await useSyncStore.getState().connect(true)
      const got = new Promise<Record<string, unknown>>((resolve) => {
        peer.onmessage = (e: MessageEvent<Record<string, unknown>>) => {
          if (e.data.type === 'token-share') resolve(e.data)
        }
      })
      peer.postMessage({ type: 'token-request', from: 'other' })
      const msg = await got
      expect(msg.token).toBe('tok')
      expect(msg.account).toBe(hashAccountId('user-1'))
      expect(JSON.stringify(msg)).not.toContain('user-1"')
    })
  })
})

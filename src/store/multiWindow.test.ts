import 'fake-indexeddb/auto'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AppData } from '../core/schema'

/**
 * 同一台電腦同時開兩個視窗（桌面 App＋瀏覽器分頁）：
 * 用 vi.resetModules 載入兩份互相獨立的 store，共用同一個 IndexedDB（fake-indexeddb）、
 * 同一個 BroadcastChannel 與同一組 Web Locks，跟真的兩個視窗一樣。
 */

vi.mock('../adapters/googleAuth', () => ({
  restoreToken: () => null,
  clearStoredToken: () => {},
  signIn: async () => ({ token: 'tok', expiresAt: Date.now() + 3600_000 }),
  signOut: async () => {},
  fetchProfile: async () => ({ name: 'QQ', sub: 'user-1' }),
}))

const uploads: unknown[] = []
vi.mock('../adapters/drive', () => ({
  DRIVE_FILE: 'acacia_data_v2.json',
  LEGACY_DRIVE_FILE: 'acacia_data.json',
  SPACES_DRIVE_FILE: 'acacia_spaces_v1.json',
  BACKUP_DRIVE_FILE: 'acacia_backup_v2.json',
  findFile: async () => null,
  download: async () => null,
  upload: async (_t: string, _id: string | null, _n: string, data: unknown) => {
    uploads.push(data)
    return 'file-1'
  },
}))

/** 兩個視窗共用的 Web Locks（同源的鎖） */
beforeAll(() => {
  const queues = new Map<string, Promise<unknown>>()
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: (name: string, fn: () => Promise<unknown>) => {
        const run = (queues.get(name) ?? Promise.resolve()).then(fn)
        queues.set(
          name,
          run.catch(() => {}),
        )
        return run
      },
    },
  })
})

/** 一個視窗：各自獨立的一份 crossWindow 與 store 模組 */
interface Win {
  cw: typeof import('./crossWindow')
  app: (typeof import('./useAppStore'))['useAppStore']
  sync: (typeof import('./useSyncStore'))['useSyncStore']
  reload: ReturnType<typeof vi.fn>
}
const opened: Win[] = []

/** 開一個新視窗：載入獨立的一份 store，從本機儲存讀入資料 */
async function openWindow(): Promise<Win> {
  vi.resetModules()
  const cw = await import('./crossWindow')
  cw.setCrossWindowForTest(true)
  const reload = vi.fn()
  cw.setReloadForTest(reload)
  cw.onPeerMessage(() => {})
  const { useAppStore } = await import('./useAppStore')
  const { useSyncStore } = await import('./useSyncStore')
  await useAppStore.persist.rehydrate()
  const win: Win = { cw, app: useAppStore, sync: useSyncStore, reload }
  opened.push(win)
  return win
}

/** 等廣播、鎖與 IndexedDB 寫入都做完 */
const settle = async () => {
  for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 15))
}
const titles = (w: Win) => w.app.getState().tasks.map((t) => t.title).sort()
const stored = async (w: Win) => {
  const raw = (await w.app.persist.getOptions().storage!.getItem('acacia-next')) as { state: AppData } | null
  return (raw?.state.tasks ?? []).map((t) => t.title).sort()
}
const addTask = (w: Win, title: string) => w.app.getState().addTask({ title, loc: '', date: '', time: '' })
const idOf = (w: Win, title: string) => w.app.getState().tasks.find((t) => t.title === title)!.id

describe('同源雙視窗：本機資料不互相覆蓋', () => {
  afterEach(async () => {
    for (const w of opened.splice(0)) w.cw.setCrossWindowForTest(false)
    const { kv } = await import('../adapters/kv')
    await kv('state').clear()
  })

  it('視窗 B 新增待辦 X，停在舊資料的視窗 A 改了待辦 Y：X 與 Y 都完整保留（寫入前先逐筆合併）', async () => {
    const a = await openWindow()
    addTask(a, 'Y 原本')
    await settle()
    const b = await openWindow()
    expect(titles(b)).toEqual(['Y 原本'])

    // B 新增 X；A 收不到通知（模擬通知還沒到、A 還停在舊資料）
    a.cw.setCrossWindowForTest(false)
    addTask(b, 'X 新增')
    await settle()
    a.cw.setCrossWindowForTest(true)
    expect(titles(a)).toEqual(['Y 原本'])

    // A 修改 Y：以前會把 A 的整份舊資料寫回去，洗掉 X
    a.app.getState().updateTask(idOf(a, 'Y 原本'), { title: 'Y 改過' })
    await settle()
    expect(await stored(a)).toEqual(['X 新增', 'Y 改過'])
    // A 寫入時發現本機儲存有它沒有的 X，也合併回 A 的畫面；B 收到通知後拿到 Y 的修改
    expect(titles(a)).toEqual(['X 新增', 'Y 改過'])
    expect(titles(b)).toEqual(['X 新增', 'Y 改過'])
  })

  it('一個視窗的修改會透過廣播即時合併到另一個視窗；刪除也會同步，不會被另一個視窗寫回來', async () => {
    const a = await openWindow()
    const b = await openWindow()
    addTask(a, '買牛奶')
    addTask(b, '繳電費')
    await settle()
    expect(titles(a)).toEqual(['繳電費', '買牛奶'])
    expect(titles(b)).toEqual(['繳電費', '買牛奶'])

    b.app.getState().discardTask(idOf(b, '買牛奶'))
    await settle()
    expect(titles(a)).toEqual(['繳電費'])
    // A 之後再修改別的資料，也不會把已刪除的「買牛奶」寫回來（刪除標記會一起合併）
    addTask(a, '寄包裹')
    await settle()
    expect(await stored(a)).toEqual(['寄包裹', '繳電費'])
    expect(titles(b)).toEqual(['寄包裹', '繳電費'])
  })

  it('一個視窗改了每月結算日，另一個視窗跟著更新；停在舊設定的視窗修改其他資料也不會把結算日洗回 10 日', async () => {
    const a = await openWindow()
    const b = await openWindow()
    a.app.getState().setCycleStartDay(25)
    await settle()
    expect(b.app.getState().settings.cycleStartDay).toBe(25)
    // A 收不到通知時 B 又改回 1 日；A 停在 25 日的舊設定去改待辦，B 的 1 日不會被洗掉
    a.cw.setCrossWindowForTest(false)
    b.app.getState().setCycleStartDay(1)
    await settle()
    a.cw.setCrossWindowForTest(true)
    addTask(a, '順手記一筆')
    await settle()
    const raw = (await a.app.persist.getOptions().storage!.getItem('acacia-next')) as { state: AppData } | null
    expect(raw!.state.settings.cycleStartDay).toBe(1)
    expect(a.app.getState().settings.cycleStartDay).toBe(1)
  })

  it('不會無限來回寫入：合併別人資料而觸發的寫入不再廣播', async () => {
    const a = await openWindow()
    const b = await openWindow()
    const spy = vi.spyOn(BroadcastChannel.prototype, 'postMessage')
    addTask(a, '一筆')
    await settle()
    await settle()
    // A 寫入廣播一次；B 套用後的寫入是安靜的，不會再廣播回來
    expect(spy.mock.calls.filter(([m]) => (m as { type: string }).type === 'state')).toHaveLength(1)
    expect(titles(b)).toEqual(['一筆'])
    spy.mockRestore()
  })
})

describe('跨視窗登出、清除與換帳號', () => {
  afterEach(async () => {
    for (const w of opened.splice(0)) w.cw.setCrossWindowForTest(false)
    const { kv } = await import('../adapters/kv')
    await kv('state').clear()
    uploads.length = 0
  })

  it('A 登出時，B 立刻停止同步：丟掉權杖、取消等待中的自動上傳', async () => {
    const a = await openWindow()
    const b = await openWindow()
    a.sync.setState({ token: 'tok-a', status: 'synced', profile: { name: 'QQ', sub: 'user-1' } })
    b.sync.setState({ token: 'tok-b', status: 'synced', profile: { name: 'QQ', sub: 'user-1' } })
    // B 剛修改資料，1.2 秒後會自動上傳
    addTask(b, '還沒上傳')
    expect(b.sync.getState().pending).toBe(true)
    await a.sync.getState().disconnect()
    await settle()
    expect(b.sync.getState()).toMatchObject({ token: null, status: 'signedOut', profile: null, pending: false })
    await new Promise((r) => setTimeout(r, 1400))
    expect(uploads).toHaveLength(0)
  })

  it('另一個視窗登入不同的 Google 帳號：這個視窗停止同步，避免兩個帳號的資料混寫；同一個帳號不受影響', async () => {
    const a = await openWindow()
    const b = await openWindow()
    b.sync.setState({ token: 'tok-b', status: 'synced', profile: { name: 'QQ', sub: 'user-1' } })
    a.cw.broadcast({ type: 'signed-in', account: 'user-1' })
    await settle()
    expect(b.sync.getState().token).toBe('tok-b')
    a.cw.broadcast({ type: 'signed-in', account: 'user-2' })
    await settle()
    expect(b.sync.getState()).toMatchObject({ token: null, status: 'signedOut' })
  })

  it('A 清除本機資料期間，B 的寫入被凍結（不會把舊資料寫回去），清完後 B 重新載入', async () => {
    const a = await openWindow()
    const b = await openWindow()
    addTask(a, '共用電腦上的私人待辦')
    await settle()
    b.sync.setState({ token: 'tok-b', status: 'synced' })
    let duringClear: string[] = []
    await a.cw.whileClearing(async () => {
      await settle()
      const { kv } = await import('../adapters/kv')
      await kv('state').clear()
      // B 還開著，使用者剛好又改了資料：凍結中，不寫入
      addTask(b, '清除中的修改')
      await settle()
      duringClear = await stored(a)
    })
    await settle()
    expect(duringClear).toEqual([])
    expect(b.cw.isFrozen()).toBe(true)
    expect(b.reload).toHaveBeenCalled()
    expect(b.sync.getState().token).toBeNull()
  })
})

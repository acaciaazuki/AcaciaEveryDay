import { create } from 'zustand'
import { isNativeApp } from '../adapters/kv'
import * as driveApi from '../adapters/drive'
import { deleteFile, download, DRIVE_FILE, findFile, isInsufficientPermission, LEGACY_DRIVE_FILE, upload } from '../adapters/drive'
import { clearStoredToken, fetchProfile, MissingDriveScopeError, restoreToken, signIn, signOut, type GoogleProfile } from '../adapters/googleAuth'
import { clearSessionToken, forgetKeepSignedIn, isFresh, rememberKeepSignedIn, saveSessionToken, wantsKeepSignedIn, type StoredToken } from '../adapters/authSession'
import { migrate } from '../core/migrate'
import { mergeAppData, mergeAppDataWithDiff, trackChanges } from '../core/appMerge'
import { ACCOUNT_HASH_PREFIX, hashAccountId, normalizeStoredAccount } from '../core/accountHash'
import { purgeExpiredEvents } from '../core/trash'
import { purgeExpiredDeletedTasks } from '../core/tasks'
import type { AppData } from '../core/schema'
import { useAppStore } from './useAppStore'
import { clearAccountData } from './clearLocalData'
import { broadcast, canReachPeers, onPeerMessage, pullIntoMemory, withLock } from './crossWindow'

/**
 * needsPermission：已登入 Google，但沒有授權 Google 雲端硬碟（drive.appdata），要重新跳出權限勾選畫面
 * accountChoice：登入的帳號跟這台裝置上次同步的帳號不同，而且本機有資料：暫停同步，等使用者選擇怎麼處理
 * standby：保持登入中、目前沒有權杖（權杖到期或重新打開瀏覽器），也沒有待上傳的修改：安靜待命，單純瀏覽不打擾
 * resume：保持登入中、沒有權杖，而且有修改要同步：修改先存在本機，跳出一鍵「繼續同步」，
 *   已授權過的帳號不會再問一次權限（純前端的 Google 登入沒有 refresh token，彈出視窗又必須由使用者點擊開啟）
 */
export type SyncStatus = 'signedOut' | 'connecting' | 'syncing' | 'synced' | 'error' | 'needsPermission' | 'accountChoice' | 'standby' | 'resume'

/** 換帳號時的選擇：改用新帳號的雲端資料（先清掉本機舊資料）、把本機資料合併進新帳號、取消登入 */
export type AccountChoice = 'useCloud' | 'merge' | 'cancel'

/**
 * 這台裝置最近一次同步的 Google 帳號識別：只存單向 SHA-256 雜湊值（sha256:...，不含原始 sub、姓名或 Email）。
 * 存在 localStorage（acacia 開頭：「刪除所有資料」「登出並清除本機資料」會一起清掉）；登出時保留，
 * 下次換別的帳號登入才能提醒，避免共用電腦把前一個人的資料混進新帳號。
 * 若讀到舊版明文帳號識別碼，會在讀取時自動升級改存為單向雜湊。
 */
export const LAST_ACCOUNT_KEY = 'acacia_last_account'
export function lastAccount(): string | null {
  try {
    const raw = localStorage.getItem(LAST_ACCOUNT_KEY)
    if (!raw) return null
    if (raw.startsWith(ACCOUNT_HASH_PREFIX)) return raw
    const hashed = hashAccountId(raw)
    try {
      localStorage.setItem(LAST_ACCOUNT_KEY, hashed)
    } catch {
      /* 無痕模式等情況可忽略 */
    }
    return hashed
  } catch {
    return null
  }
}
function rememberAccount(sub: string | undefined) {
  if (!sub) return
  try {
    localStorage.setItem(LAST_ACCOUNT_KEY, hashAccountId(sub))
  } catch {
    /* 無痕模式等情況可忽略：只是少了換帳號提醒 */
  }
}

/** 本機是否有使用者自己的資料（範例資料不更新 updatedAt，只有範例時不算） */
export function hasLocalData(d: AppData): boolean {
  if (!d.updatedAt) return false
  return [d.events, d.tasks, d.shopping, d.places, d.reminders, d.archives, d.subscriptions, d.inventory, d.recurring, d.holidays].some((list) => list.length > 0)
}

/** 是否要先問使用者：上次同步的是另一個帳號，而且本機有資料。第一次登入（沒有紀錄）或同一個帳號都不打擾 */
export function needsAccountChoice(sub: string | undefined, last: string | null, local: AppData): boolean {
  const currentHash = sub ? hashAccountId(sub) : null
  const lastHash = normalizeStoredAccount(last)
  return !!currentHash && !!lastHash && currentHash !== lastHash && hasLocalData(local)
}

interface SyncState {
  status: SyncStatus
  profile: GoogleProfile | null
  lastSyncedAt: number | null
  token: string | null
  /** 目前權杖的到期時間（epoch ms）；快到期時先向其他分頁借新的，借不到就改成 resume */
  expiresAt: number | null
  fileId: string | null
  /** 本機有還沒上傳到雲端的修改（離線編輯中、上傳失敗或等待上傳） */
  pending: boolean
  connect: (interactive: boolean) => Promise<void>
  /** 強制顯示 Google 權限勾選畫面（prompt: 'consent'）重新授權，再同步一次 */
  reauthorize: () => Promise<void>
  /** 保持登入中按「繼續同步」：用同一個帳號重新取得權杖（不重問權限），把這段期間的修改合併上傳 */
  resume: () => Promise<void>
  /** 是否顯示「繼續同步」小提示（保持登入中又修改了資料時才出現） */
  askResume: boolean
  /** 按「稍後」：關掉提示，一段時間內再修改也不再跳出（修改照樣存在本機） */
  dismissResume: () => void
  disconnect: () => Promise<void>
  push: () => Promise<void>
  /** 換帳號時使用者的選擇（status 為 accountChoice 時才有作用） */
  resolveAccountChoice: (choice: AccountChoice) => Promise<void>
}

/** 等 IndexedDB 的本機資料載入完成，避免把尚未載入的空資料當成本機版本 */
const hydrated = () =>
  useAppStore.persist.hasHydrated() ? Promise.resolve() : new Promise<void>((r) => useAppStore.persist.onFinishHydration(() => r()))

let pushTimer: ReturnType<typeof setTimeout> | undefined
let pushing = false
/** 上傳期間又有修改：上傳完成後再同步一次，修改才不會漏掉 */
let pushAgain = false
let applyingRemote = false
/**
 * 等使用者選擇怎麼處理換帳號時，新帳號的權杖先放在這裡，不放進 store：
 * 自動上傳只看 store 的 token，在使用者決定之前，本機的任何修改都不會被合併進新帳號
 */
let pendingLogin: { token: StoredToken; profile: GoogleProfile } | null = null
/** 「繼續同步」提示按了「稍後」之後，到這個時間前再修改也不跳出 */
let resumeSnoozeUntil = 0
/** 按「稍後」後多久內不再跳出提示 */
export const RESUME_SNOOZE = 10 * 60_000
/** 測試用：清掉「稍後」的暫停時間 */
export function resetResumeSnoozeForTest() {
  resumeSnoozeUntil = 0
}
/** 用其他分頁分享的權杖登入（store 建立時指定） */
let connectFromPeer: ((t: StoredToken) => Promise<void>) | null = null

/** 別的分頁借出權杖時，至少要還剩多久 */
export const REFRESH_AHEAD = 2 * 60_000
/** 到期前多久就不再使用（避免同步到一半過期） */
const EXPIRY_MARGIN = 30_000
/** 等其他分頁回應的時間 */
const PEER_WAIT = 400

/** 帳號 sub 的單向雜湊（跨分頁比對用，不傳原始帳號 ID） */
const accountHashOf = (p: GoogleProfile | null | undefined) => (p?.sub ? hashAccountId(p.sub) : undefined)

/**
 * 向同源其他分頁借還有效的權杖（新開的分頁、權杖快到期時）。
 * mustMatch：這個分頁已知的帳號雜湊，只接受同一個帳號的權杖；minExpiry：只接受比這個時間更晚到期的權杖。
 */
function borrowPeerToken(mustMatch: string | undefined, minExpiry = 0): Promise<StoredToken | null> {
  if (!canReachPeers()) return Promise.resolve(null)
  return new Promise((resolve) => {
    let done = false
    const finish = (v: StoredToken | null) => {
      if (done) return
      done = true
      off()
      clearTimeout(timer)
      resolve(v)
    }
    const off = onPeerMessage((m) => {
      if (m.type !== 'token-share') return
      if (mustMatch && normalizeStoredAccount(m.account ?? null) !== mustMatch) return
      const t = { token: m.token, expiresAt: m.expiresAt }
      if (isFresh(t, REFRESH_AHEAD) && t.expiresAt > minExpiry) finish(t)
    })
    const timer = setTimeout(() => finish(null), PEER_WAIT)
    broadcast({ type: 'token-request' })
  })
}

/** Drive 回 401：權杖過期或被撤銷，要換新權杖（不是權限不足） */
const isUnauthorized = (e: unknown) => e instanceof Error && (e as { status?: number }).status === 401

/**
 * 跟雲端同步一次（登入與每次上傳都走這裡）：
 * 1. 下載雲端（沒有新版檔案時讀舊版 ACACIA 的備份）
 * 2. 跟本機逐筆合併（core/appMerge.ts）；兩台裝置各自離線修改的內容都會保留
 * 3. 合併結果跟本機不同時套用到本機（不觸發自動上傳）
 * 4. 合併結果跟雲端不同、或雲端還沒有新版檔案時上傳
 * 下載完到套用之間不會等待，期間的本機修改一定會被合併進去。
 */
async function syncWithDrive(token: string, knownFileId: string | null): Promise<string> {
  let fileId = knownFileId
  let duplicateIds: string[] = []
  if (!fileId) {
    fileId = await findFile(token, DRIVE_FILE)
    if (fileId) {
      try {
        if ('takeDuplicateIds' in driveApi && typeof driveApi.takeDuplicateIds === 'function') {
          duplicateIds = driveApi.takeDuplicateIds(fileId)
        }
      } catch {
        duplicateIds = []
      }
    }
  }
  let cloud: AppData | null = null
  if (fileId) {
    cloud = migrate(await download(token, fileId))
    // 若因兩台裝置首次同時登入產生多份同名同步檔，逐份下載合併，避免漏掉另一份裡的資料
    for (const dupId of duplicateIds) {
      try {
        const dup = migrate(await download(token, dupId))
        cloud = mergeAppData(cloud, dup, Date.now())
      } catch {
        /* 損毀的多餘同名檔略過 */
      }
    }
  } else {
    const legacyId = await findFile(token, LEGACY_DRIVE_FILE)
    if (legacyId) cloud = migrate(await download(token, legacyId))
  }

  const local = useAppStore.getState().exportData()
  // 本機從沒有改過資料（全新安裝、updatedAt 為 0）：直接用雲端，不把空資料合併進去
  // 合併時逐筆比較就順便知道結果跟本機、雲端是否相同，不必再把整份資料轉成字串比對（資料多時會卡住畫面）
  let { data: merged, sameAsLocal, sameAsRemote } = !cloud
    ? { data: local, sameAsLocal: true, sameAsRemote: false }
    : local.updatedAt === 0 && !local.syncMeta
      ? { data: cloud, sameAsLocal: false, sameAsRemote: true }
      : mergeAppDataWithDiff(local, cloud, Date.now())
  // 合併完順便清掉「最近刪除」滿 30 天的行程與回收桶滿 30 天的待辦（另一台裝置刪的也一樣），清理結果跟著寫回雲端
  const now = Date.now()
  const events = purgeExpiredEvents(merged.events, now)
  const tasks = purgeExpiredDeletedTasks(merged.tasks, now)
  if (events !== merged.events || tasks !== merged.tasks) {
    const purged = { ...merged, events: [...events], tasks: [...tasks] }
    const gone = new Set([...merged.events, ...merged.tasks].map((x) => x.id))
    for (const x of [...events, ...tasks]) gone.delete(x.id)
    // 清理用弱刪除標記：另一台裝置離線期間還原的較新狀態，下次同步時不會被這次清理蓋掉
    merged = { ...purged, syncMeta: trackChanges(merged, purged, now, { weakRemoval: (k) => gone.has(k.slice(k.indexOf(':') + 1)) }) }
    sameAsLocal = false
    sameAsRemote = false
  }
  if (!sameAsLocal) {
    applyingRemote = true
    useAppStore.setState(merged)
    applyingRemote = false
  }
  if (!fileId || !sameAsRemote || duplicateIds.length > 0) fileId = await upload(token, fileId, DRIVE_FILE, merged)
  for (const dupId of duplicateIds) {
    await deleteFile(token, dupId).catch(() => {})
  }
  return fileId
}

/** 是否為「沒有 Google 雲端硬碟權限」的錯誤：重試同一個 token 沒用，要請使用者重新授權 */
const needsPermission = (e: unknown) => e instanceof MissingDriveScopeError || isInsufficientPermission(e)

/** 雲端檔案在拉取之後被別的裝置或視窗改過（adapters/drive.ts 的版本比對，或伺服器回 412） */
const isConflict = (e: unknown) => e instanceof Error && (e as { status?: number }).status === 412

/** 衝突時最多重試幾次（每次都重新拉取、合併再上傳），以及重試前的等待（逐次加長，加上隨機錯開） */
export const CONFLICT_RETRIES = 3
const backoff = (attempt: number) => new Promise((r) => setTimeout(r, 250 * attempt + Math.random() * 250))

/**
 * 同步一次的完整流程（登入、自動上傳、恢復連線都走這裡），嚴格遵守「先拉後推」：
 * 1. 取得同源所有視窗共用的鎖（acacia-drive-sync）：桌面 App 與分頁不會同時上傳
 * 2. 先把本機儲存裡其他視窗剛寫的資料合併進記憶體
 * 3. 拉取雲端 → 逐筆合併 → 上傳；上傳前發現雲端已被別處更新時，重新拉取合併再上傳（最多 3 次）
 */
async function syncSafely(token: string, knownFileId: string | null): Promise<string> {
  return withLock('acacia-drive-sync', async () => {
    await pullIntoMemory()
    let fileId = knownFileId
    for (let attempt = 1; ; attempt++) {
      try {
        return await syncWithDrive(token, fileId)
      } catch (e) {
        if (!isConflict(e) || attempt >= CONFLICT_RETRIES) throw e
        console.warn(`雲端檔案已被其他裝置更新，重新拉取合併（第 ${attempt} 次）`)
        await backoff(attempt)
        fileId = null
      }
    }
  })
}

export const useSyncStore = create<SyncState>()((set, get) => {
  /** 權限不足：丟掉沒用的 token（自動上傳也會停下），保留頭像與名字，畫面改提示重新授權 */
  const markNeedsPermission = () => {
    clearTimeout(pushTimer)
    clearStoredToken()
    set({ status: 'needsPermission', token: null, expiresAt: null, fileId: null })
  }

  /**
   * 權杖到期且借不到新的：保留帳號名稱與待上傳的修改，改成保持登入中。
   * 沒有待上傳的修改時安靜待命（standby）；有修改時才請使用者按一下繼續（resume）。
   */
  const pauseForToken = () => {
    clearTimeout(pushTimer)
    clearStoredToken()
    const wantsWrite = get().pending
    set({ status: wantsWrite ? 'resume' : 'standby', token: null, expiresAt: null, askResume: wantsWrite && Date.now() >= resumeSnoozeUntil })
  }

  /**
   * 權杖快到期或被拒（401）時才處理（不設定時器，不靠整點保持連線）：
   * 先向其他分頁借同帳號、還有效的權杖，借不到就改成保持登入中。回傳是否換到了新權杖。
   * 同一時間只跑一次，自動上傳與 401 共用同一個結果。
   */
  let refreshing: Promise<boolean> | null = null
  const refreshOrPause = (): Promise<boolean> => {
    refreshing ??= (async () => {
      const { token, profile } = get()
      if (!token) return false
      const fresh = await borrowPeerToken(accountHashOf(profile))
      if (get().token !== token) return get().token !== null
      if (fresh && fresh.token !== token) {
        saveSessionToken(fresh)
        set({ token: fresh.token, expiresAt: fresh.expiresAt })
        return true
      }
      pauseForToken()
      return false
    })().finally(() => {
      refreshing = null
    })
    return refreshing
  }

  /**
   * 登入並同步。silent：沿用這個分頁或其他分頁已有的權杖，都沒有時若之前有登入就顯示「保持登入中」；
   * prompt：沒有權杖才跳出登入；consent：一律跳出 Google 權限勾選畫面（給漏勾 Google 雲端硬碟權限的使用者補勾）；
   * resume：保持登入中按「繼續同步」，帶上已知的帳號跳過選帳號畫面，已授權過就不再問權限。
   * given：其他分頁分享過來的權杖。
   */
  const connectWith = async (mode: 'silent' | 'prompt' | 'consent' | 'resume', given?: StoredToken) => {
    // iOS App 不支援 Google 登入（App 內嵌網頁不能做 OAuth），不嘗試連線，維持只存在本機
    if (isNativeApp()) return
    let stored = mode === 'consent' || mode === 'resume' ? null : (given ?? restoreToken())
    if (!stored && mode === 'silent') {
      // 新開的分頁：先問問已登入的其他分頁（不用再按一次登入）
      stored = await borrowPeerToken(undefined)
      if (get().status !== 'signedOut') return
      if (!stored) {
        // 之前有登入：安靜待命，不跳任何提示；要修改資料時才請使用者按一下繼續同步
        if (wantsKeepSignedIn()) set({ status: 'standby' })
        return
      }
    }
    const prevStatus = get().status
    const hint = mode === 'resume' ? get().profile?.sub : undefined
    set({ status: 'connecting' })
    try {
      await hydrated()
      const t = stored ?? (await signIn({ consent: mode === 'consent', hint }))
      const profile = await fetchProfile(t.token)
      if (!profile) throw new Error('profile')
      // 換了一個帳號、本機又有資料：先暫停，請使用者選擇（AccountSwitchDialog）
      if (needsAccountChoice(profile.sub, lastAccount(), useAppStore.getState().exportData())) {
        pendingLogin = { token: t, profile }
        return set({ status: 'accountChoice', profile })
      }
      await finishLogin(t, profile)
    } catch (e) {
      console.error('Drive 同步失敗', e)
      if (needsPermission(e)) return markNeedsPermission()
      // 按了「繼續同步」卻關掉 Google 視窗：當作「稍後」，一段時間內不再跳提示
      if (mode === 'resume') resumeSnoozeUntil = Date.now() + RESUME_SNOOZE
      // 重新授權時使用者關掉視窗：回到原本的「尚未授權」提示，不要變成未登入
      if (mode === 'consent' && prevStatus === 'needsPermission') return set({ status: 'needsPermission' })
      // 保持登入中：關掉 Google 視窗、彈出視窗被擋或權杖已失效，都回到「保持登入中」，不顯示錯誤碼
      set({ status: get().token ? 'error' : wantsKeepSignedIn() ? (get().pending ? 'resume' : 'standby') : 'signedOut', askResume: false })
    }
  }

  connectFromPeer = (t) => connectWith('silent', t)

  /** 開始同步這個帳號；成功後記下這台裝置綁定的帳號（保持登入），並通知其他視窗 */
  const finishLogin = async (t: StoredToken, profile: GoogleProfile) => {
    saveSessionToken(t)
    set({ token: t.token, expiresAt: t.expiresAt, profile, status: 'syncing', askResume: false })
    rememberKeepSignedIn()
    const fileId = await syncSafely(t.token, null)
    set({ fileId, status: 'synced', lastSyncedAt: Date.now(), pending: false })
    rememberAccount(profile.sub)
    const account = accountHashOf(profile)
    // 通知其他視窗：登入的是哪個帳號（傳送單向雜湊；不同帳號的視窗會自動停止同步，避免混寫）
    broadcast({ type: 'signed-in', account })
    // 同一個帳號、正在「保持登入中」的其他分頁一起恢復同步，不用每個分頁各按一次
    broadcast({ type: 'token-share', token: t.token, expiresAt: t.expiresAt, account })
  }

  return {
    status: 'signedOut',
    profile: null,
    lastSyncedAt: null,
    token: null,
    expiresAt: null,
    fileId: null,
    pending: false,
    askResume: false,

    /** 登入（interactive=false 時只嘗試沿用這個分頁或其他分頁已有的 token） */
    connect: async (interactive) => connectWith(interactive ? 'prompt' : 'silent'),

    reauthorize: async () => connectWith('consent'),

    resume: async () => {
      const { status } = get()
      if (status !== 'resume' && status !== 'standby') return
      set({ askResume: false })
      await connectWith('resume')
    },

    dismissResume: () => {
      resumeSnoozeUntil = Date.now() + RESUME_SNOOZE
      set({ askResume: false })
    },

    disconnect: async () => {
      clearTimeout(pushTimer)
      // 登出就不再保持登入：下次打開網站是訪客模式
      forgetKeepSignedIn()
      clearSessionToken()
      // 換帳號確認中就登出：撤銷暫存的新帳號權杖
      const waiting = pendingLogin
      pendingLogin = null
      if (waiting) await signOut(waiting.token.token)
      await signOut(get().token)
      set({ status: 'signedOut', profile: null, token: null, expiresAt: null, fileId: null, lastSyncedAt: null, pending: false, askResume: false })
      // 其他開著的視窗也停止同步（共用電腦登出後不會有視窗繼續用舊帳號上傳）
      broadcast({ type: 'signed-out' })
    },

    resolveAccountChoice: async (choice) => {
      const login = pendingLogin
      if (!login || get().status !== 'accountChoice') return
      pendingLogin = null
      if (choice === 'cancel') {
        forgetKeepSignedIn()
        await signOut(login.token.token)
        return set({ status: 'signedOut', profile: null, token: null, expiresAt: null, fileId: null, lastSyncedAt: null, pending: false })
      }
      try {
        if (choice === 'useCloud') {
          // 先清掉這台裝置上舊帳號的資料與快照（不碰任何雲端），再改用新帳號的雲端資料
          await clearAccountData()
        }
        await finishLogin(login.token, login.profile)
      } catch (e) {
        console.error('Drive 同步失敗', e)
        if (needsPermission(e)) return markNeedsPermission()
        set({ status: get().token ? 'error' : 'signedOut' })
      }
    },

    /** 上傳本機修改：先下載雲端合併（另一台裝置的修改不會被蓋掉），再上傳合併結果 */
    push: async () => {
      const { token, fileId, expiresAt } = get()
      if (!token) return
      // 權杖快到期：先換新的（向其他分頁借，借不到就改成「保持登入中」），不要用快過期的權杖開始同步
      if (expiresAt !== null && !isFresh({ token, expiresAt }, EXPIRY_MARGIN)) {
        await refreshOrPause()
        if (get().token && get().token !== token) return get().push()
        return
      }
      if (pushing) {
        pushAgain = true
        return
      }
      pushing = true
      set({ status: 'syncing' })
      try {
        do {
          pushAgain = false
          const id = await syncSafely(token, get().fileId ?? fileId)
          // 同步期間權杖被撤銷（例如別的視窗登出）：不要再把狀態改回已同步
          if (get().token !== token) return
          set({ fileId: id, status: 'synced', lastSyncedAt: Date.now(), pending: false })
        } while (pushAgain)
      } catch (e) {
        applyingRemote = false
        console.error('Drive 同步失敗', e)
        if (needsPermission(e)) markNeedsPermission()
        else if (isUnauthorized(e)) {
          // 權杖被拒（過期或被撤銷）：換到新權杖就再同步一次，換不到就溫和地請使用者按「繼續同步」
          pushing = false
          if ((await refreshOrPause()) && get().token !== token) await get().push()
        } else set({ status: 'error' })
      } finally {
        pushing = false
      }
    },
  }
})

/** 資料有變動時，1.2 秒後自動上傳（和舊版相同）；離線時先記成「待同步」，恢復連線後自動合併上傳 */
useAppStore.subscribe((s, prev) => {
  if (applyingRemote || s.updatedAt === prev.updatedAt) return
  // 保持登入中（沒有權杖）：修改先存在本機、記成待同步，這時才跳出一鍵「繼續同步」（按過「稍後」就先不打擾）
  const { status } = useSyncStore.getState()
  if (status === 'standby' || status === 'resume') {
    useSyncStore.setState({ status: 'resume', pending: true, askResume: Date.now() >= resumeSnoozeUntil })
    return
  }
  if (!useSyncStore.getState().token) return
  if (!useSyncStore.getState().pending) useSyncStore.setState({ pending: true })
  clearTimeout(pushTimer)
  pushTimer = setTimeout(() => void useSyncStore.getState().push(), 1200)
})

/**
 * 其他視窗登出、清除本機資料，或登入了另一個 Google 帳號：這個視窗立刻停止同步並丟掉自己的權杖。
 * 不再呼叫撤銷（權杖屬於這個視窗，登出的視窗已撤銷自己的；這裡只是不再使用）。
 */
function stopForPeer() {
  clearTimeout(pushTimer)
  clearStoredToken()
  useSyncStore.setState({ status: 'signedOut', profile: null, token: null, expiresAt: null, fileId: null, lastSyncedAt: null, pending: false, askResume: false })
}
onPeerMessage((m) => {
  const { token, profile, status, expiresAt } = useSyncStore.getState()
  if (m.type === 'signed-out' || m.type === 'clearing') {
    if (token || status === 'resume' || status === 'standby' || m.type === 'clearing') stopForPeer()
  } else if (m.type === 'token-request') {
    // 其他分頁沒有權杖：分享這個分頁還有效的權杖（帳號以雜湊標示，對方會自己比對）
    if (token && expiresAt !== null && status !== 'accountChoice' && isFresh({ token, expiresAt }, REFRESH_AHEAD)) {
      broadcast({ type: 'token-share', token, expiresAt, account: accountHashOf(profile) })
    }
  } else if (m.type === 'token-share') {
    // 「保持登入中」的分頁收到同帳號的新權杖：直接恢復同步（還不知道帳號時走一般登入流程，會檢查是不是換了帳號）
    if ((status !== 'resume' && status !== 'standby') || !isFresh({ token: m.token, expiresAt: m.expiresAt }, REFRESH_AHEAD)) return
    const mine = accountHashOf(profile)
    if (mine && normalizeStoredAccount(m.account ?? null) !== mine) return
    void connectFromPeer?.({ token: m.token, expiresAt: m.expiresAt })
  } else if (m.type === 'signed-in') {
    // 兩個視窗登入不同帳號時停止這個視窗的同步，避免把 A 帳號的資料合併進 B 帳號的雲端
    if (token && m.account && profile?.sub && normalizeStoredAccount(m.account) !== hashAccountId(profile.sub)) stopForPeer()
  }
})

/**
 * 同步時機只有「開啟 App」與「有修改」：不定時同步，也不在背景續期權杖。
 * - 恢復連線：有待上傳的修改才同步（一定先拉取雲端最新檔、合併後才上傳）
 * - 切回視窗（例如桌面 App 從背景回來，視同重新開啟）：距上次同步超過 10 分鐘才拉一次其他裝置的修改；
 *   權杖剛好到期時安靜改成待命，不跳提示
 */
export const ONLINE_RESYNC_GAP = 10 * 60_000
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    const { token, pending } = useSyncStore.getState()
    if (token && pending) void useSyncStore.getState().push()
  })
  document.addEventListener('visibilitychange', () => {
    const { token, lastSyncedAt } = useSyncStore.getState()
    if (document.visibilityState === 'visible' && token && navigator.onLine !== false && (!lastSyncedAt || Date.now() - lastSyncedAt > ONLINE_RESYNC_GAP)) {
      void useSyncStore.getState().push()
    }
  })
}

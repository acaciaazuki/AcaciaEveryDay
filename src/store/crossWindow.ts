import type { StateStorage } from 'zustand/middleware'
import { isNativeApp } from '../adapters/kv'
import { webStorage } from '../adapters/storage'
import { mergeAppDataWithDiff } from '../core/appMerge'
import { isDangerousKey } from '../core/importGuard'
import { sanitizeEvents, sanitizeInventory, sanitizePlaces, sanitizeDayOrders, sanitizeReminders, sanitizeSettings, sanitizeShopping, sanitizeSubscriptions, sanitizeTasks } from '../core/sanitize'
import { emptyAppData, type AppData } from '../core/schema'

/**
 * 同一台電腦同時開好幾個視窗（桌面 App＋瀏覽器分頁）時的本機資料保護。
 *
 * 問題：每個視窗各有一份記憶體裡的資料，存檔時 zustand persist 會把「整份」寫進 IndexedDB。
 * 視窗 A 停在舊資料時做任何一個修改，就會把視窗 B 剛新增的行程、待辦整個蓋掉。
 * （主資料存在 IndexedDB，不是 localStorage，所以沒有 storage 事件，改用 BroadcastChannel 通知。）
 *
 * 做法：
 * 1. 寫入前先合併：每次寫入都在 Web Locks（acacia-state-write）裡「讀出目前存的 → 跟要寫的逐筆合併 → 寫回」，
 *    沿用雲端同步的逐筆合併與刪除標記（core/appMerge.ts），不會整包覆蓋；所有視窗的寫入依序排隊
 * 2. 寫入後廣播：其他視窗收到後，把存的資料逐筆合併進自己的記憶體
 * 3. 防止迴圈：因為合併別人的資料而觸發的寫入不再廣播；合併結果相同時也不會再寫入記憶體
 * 4. 清除本機資料時先凍結所有視窗的寫入，清完再請其他視窗重新載入，避免被還開著的視窗寫回去
 * iOS App 只有一個視窗，直接寫入，不做這些。
 */

/** 主資料在本機儲存的名稱（zustand persist 的 name） */
export const STATE_KEY = 'acacia-next'
const CHANNEL = 'acacia-everyday'

/**
 * 是否啟用跨視窗合併與廣播。正式環境一律啟用；單元測試預設關閉（各測試會直接重設 store，
 * 不該把上一個測試存在 IndexedDB 的資料合併回來），跨視窗的測試再用 setCrossWindowForTest(true) 開啟。
 */
let enabled = import.meta.env.MODE !== 'test'
/**
 * 這個視窗最近一次與 IndexedDB 同步一致的原始字串快照：
 * 單一視窗日常操作時，IndexedDB 裡的內容就是這個視窗上次寫入的結果，比對相等即可直接寫入新狀態，
 * 省下每次打勾或編輯都重複執行兩次 JSON.parse、八大清單全量 sanitize 與逐筆合併的運算；
 * 一旦其他視窗改過 IndexedDB（字串不同），立刻走完整的逐筆合併流程，雙視窗安全性不變。
 */
let lastSyncedRaw: string | null = null
export function setCrossWindowForTest(on: boolean) {
  enabled = on
  lastSyncedRaw = null
}

/** 這個視窗的識別：自己送出的廣播不處理 */
export const windowId = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Math.random())

export type PeerMessage =
  | { type: 'state' }
  /** 這個視窗登出了（其他視窗也要停止同步，避免兩個帳號混寫） */
  | { type: 'signed-out' }
  /** 這個視窗登入了；account 是 Google 帳號的唯一識別（sub） */
  | { type: 'signed-in'; account?: string }
  /** 開始清除本機資料：其他視窗立刻停止寫入與同步 */
  | { type: 'clearing' }
  /** 清除完成：其他視窗重新載入 */
  | { type: 'cleared' }
  /** 這個視窗沒有可用的 Google 權杖（新開的分頁、權杖快到期）：請已登入的視窗分享 */
  | { type: 'token-request' }
  /**
   * 分享還有效的 Google 權杖給同源的其他視窗（保持登入：一個視窗按「繼續同步」，其他視窗一起恢復）。
   * account 是帳號 sub 的單向雜湊，收到的視窗只在帳號相同（或還沒登入）時才採用。
   */
  | { type: 'token-share'; token: string; expiresAt: number; account?: string }

type Envelope = PeerMessage & { from: string }

// ---------- Web Locks ----------

const localQueues = new Map<string, Promise<unknown>>()

/**
 * 取得同源所有視窗共用的鎖再執行（桌面 App 與瀏覽器分頁屬於同一個來源）。
 * 不支援 Web Locks 的環境（舊瀏覽器、測試）退回只在這個視窗內排隊。
 */
export function withLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? (navigator as Navigator & { locks?: LockManager }).locks : undefined
  if (locks?.request) return locks.request(name, fn) as Promise<T>
  const prev = localQueues.get(name) ?? Promise.resolve()
  const run = prev.then(fn, fn)
  localQueues.set(
    name,
    run.catch(() => {}),
  )
  return run
}

// ---------- 廣播 ----------

let channel: BroadcastChannel | null = null
const listeners = new Set<(m: PeerMessage) => void>()

const PEER_TYPES: ReadonlySet<string> = new Set(['state', 'signed-out', 'signed-in', 'clearing', 'cleared', 'token-request', 'token-share'])

function isValidEnvelope(v: unknown): v is Envelope {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false
  const o = v as Record<string, unknown>
  if (typeof o.from !== 'string' || !o.from || typeof o.type !== 'string' || !PEER_TYPES.has(o.type)) return false
  if ((o.type === 'signed-in' || o.type === 'token-share') && o.account !== undefined && typeof o.account !== 'string') return false
  if (o.type === 'token-share' && (typeof o.token !== 'string' || !o.token.trim() || typeof o.expiresAt !== 'number' || !Number.isFinite(o.expiresAt))) return false
  return true
}

function getChannel(): BroadcastChannel | null {
  if (channel || !enabled || typeof BroadcastChannel === 'undefined' || isNativeApp()) return channel
  channel = new BroadcastChannel(CHANNEL)
  // Node（測試環境）的 BroadcastChannel 會讓程式一直等，不要讓它擋住結束
  ;(channel as BroadcastChannel & { unref?: () => void }).unref?.()
  channel.onmessage = (e: MessageEvent<unknown>) => {
    const msg = e.data
    if (!isValidEnvelope(msg) || msg.from === windowId) return
    void handle(msg)
  }
  return channel
}

/** 通知同源的其他視窗 */
export function broadcast(msg: PeerMessage) {
  if (!enabled) return
  try {
    getChannel()?.postMessage({ ...msg, from: windowId } satisfies Envelope)
  } catch {
    /* 視窗正在關閉等情況：略過 */
  }
}

/** 目前能不能跟其他視窗溝通（測試、iOS App、不支援 BroadcastChannel 的瀏覽器都不行） */
export const canReachPeers = () => getChannel() !== null

/** 監聽其他視窗的通知（同步狀態用）；回傳取消函式 */
export function onPeerMessage(fn: (m: PeerMessage) => void) {
  getChannel()
  listeners.add(fn)
  return () => listeners.delete(fn)
}

// ---------- 凍結與重新載入 ----------

let frozen = false
let reloadTimer: ReturnType<typeof setTimeout> | undefined
/** 測試用：替換重新載入的動作 */
export let reloadPage = () => location.reload()
export function setReloadForTest(fn: () => void) {
  reloadPage = fn
}
export const isFrozen = () => frozen

/**
 * 清除本機資料期間凍結這個視窗的寫入（persist 的寫入會直接略過），完成後解除。
 * 清除前後會廣播 clearing／cleared，其他視窗也會凍結，並在清除完成後重新載入。
 */
export async function whileClearing(fn: () => Promise<void>) {
  broadcast({ type: 'clearing' })
  frozen = true
  try {
    await fn()
  } finally {
    frozen = false
    broadcast({ type: 'cleared' })
  }
}

async function handle(msg: Envelope) {
  if (msg.type === 'clearing') {
    frozen = true
    // 萬一清除的視窗中途被關掉、沒送出 cleared，15 秒後也重新載入，不會永遠凍結
    clearTimeout(reloadTimer)
    reloadTimer = setTimeout(() => reloadPage(), 15_000)
  } else if (msg.type === 'cleared') {
    clearTimeout(reloadTimer)
    reloadPage()
  }
  for (const l of listeners) l(msg)
  if (msg.type === 'state') await pullIntoMemory()
}

// ---------- 合併 ----------

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const COLLECTIONS = ['events', 'tasks', 'shopping', 'places', 'favorites', 'reminders', 'archives', 'subscriptions', 'inventory', 'recurring', 'holidays', 'dayOrders'] as const

/** 存的資料補齊缺少的欄位（舊版 App 寫的資料），格式壞掉的選用欄位清掉，才能安全地逐筆合併 */
function normalize(state: unknown): AppData {
  const base = emptyAppData()
  const s = isObj(state) ? state : {}
  const out = { ...base, ...s } as AppData & Record<string, unknown>
  for (const name of COLLECTIONS) if (!Array.isArray(out[name])) (out as Record<string, unknown>)[name] = []
  out.settings = sanitizeSettings({ ...base.settings, ...(isObj(s.settings) ? s.settings : {}) }) as AppData['settings']
  out.events = sanitizeEvents(out.events)
  out.tasks = sanitizeTasks(out.tasks)
  out.shopping = sanitizeShopping(out.shopping)
  out.inventory = sanitizeInventory(out.inventory)
  out.subscriptions = sanitizeSubscriptions(out.subscriptions)
  out.places = sanitizePlaces(out.places)
  out.reminders = sanitizeReminders(out.reminders)
  out.dayOrders = sanitizeDayOrders(out.dayOrders)
  if (typeof out.updatedAt !== 'number' || !Number.isFinite(out.updatedAt)) out.updatedAt = 0
  return out
}

/** persist 存的 JSON：{ state, version } */
function parseStored(raw: string | null): { state: AppData; rest: Record<string, unknown> } | null {
  if (!raw) return null
  const parsed: unknown = JSON.parse(raw, (key, value: unknown) => (isDangerousKey(key) ? undefined : value))
  if (!isObj(parsed)) return null
  return { state: normalize(parsed.state), rest: parsed }
}

interface MemoryBinding {
  get: () => AppData
  apply: (data: AppData) => void
}
let memory: MemoryBinding | null = null
let applying = false

/** useAppStore 建立後綁定：讀取與套用記憶體中的資料 */
export function bindMemory(binding: MemoryBinding) {
  memory = binding
}

/** 目前的寫入是不是因為套用別的視窗（或磁碟上較新）的資料而觸發的 */
export const isApplyingPeer = () => applying

function applyToMemory(data: AppData) {
  if (!memory) return
  applying = true
  try {
    memory.apply(data)
  } finally {
    applying = false
  }
}

/**
 * 把本機儲存裡的最新資料逐筆合併進這個視窗的記憶體（收到其他視窗的通知、雲端同步前呼叫）。
 * 合併結果跟記憶體一樣時什麼都不做；記憶體裡還沒存檔的修改也會保留。
 */
export async function pullIntoMemory(): Promise<boolean> {
  if (!enabled || !memory || isNativeApp() || frozen) return false
  let raw: string | null
  let stored: ReturnType<typeof parseStored>
  try {
    raw = await webStorage.getItem(STATE_KEY)
    if (raw === lastSyncedRaw) return false
    stored = parseStored(raw)
  } catch {
    return false
  }
  if (!stored || !memory || frozen) return false
  const r = mergeAppDataWithDiff(memory.get(), stored.state, Date.now())
  if (r.sameAsLocal) {
    if (r.sameAsRemote) lastSyncedRaw = raw
    return false
  }
  applyToMemory(r.data)
  lastSyncedRaw = raw
  return true
}

/**
 * 給 zustand persist 用的儲存：寫入主資料前先跟目前存的資料逐筆合併（在跨視窗的鎖裡進行）。
 * 合併出了記憶體沒有的資料（別的視窗剛寫的）時，寫完後再合併回記憶體；最後通知其他視窗。
 * 任何一步出錯都退回直接寫入，不會因此存不了檔。
 */
export const mergingStorage: StateStorage = {
  getItem: async (name) => {
    const raw = await webStorage.getItem(name)
    if (name === STATE_KEY) lastSyncedRaw = raw
    return raw
  },
  removeItem: (name) => {
    if (name === STATE_KEY) lastSyncedRaw = null
    return webStorage.removeItem(name)
  },
  setItem: (name, value) => {
    if (frozen) return
    if (!enabled || name !== STATE_KEY || isNativeApp()) return webStorage.setItem(name, value)
    // 這次寫入是不是因為套用別人的資料（不用再廣播，避免來回）
    const quiet = applying
    return withLock('acacia-state-write', async () => {
      let toWrite = value
      let gained = false
      try {
        const currentRaw = await webStorage.getItem(name)
        // 快速通道：IndexedDB 仍是這個視窗上次讀寫的版本（沒有其他視窗改動），直接寫入即可
        if (currentRaw !== null && currentRaw !== lastSyncedRaw) {
          const current = parseStored(currentRaw)
          const incoming = parseStored(value)
          if (current && incoming) {
            const r = mergeAppDataWithDiff(incoming.state, current.state, Date.now())
            if (!r.sameAsLocal) {
              toWrite = JSON.stringify({ ...incoming.rest, state: r.data })
              gained = true
            }
          }
        }
      } catch {
        toWrite = value
      }
      if (frozen) return
      await webStorage.setItem(name, toWrite)
      // 只有沒併入外部新資料時，記憶體才已經跟 toWrite 完全一致；有併入外部資料（gained）時交由後續 pullIntoMemory 套用進記憶體後再更新
      if (!gained) lastSyncedRaw = toWrite
      return gained
    }).then(async (gained) => {
      if (gained) await pullIntoMemory()
      if (!quiet) broadcast({ type: 'state' })
    })
  },
}

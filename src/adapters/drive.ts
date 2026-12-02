/**
 * Google Drive appData 讀寫。
 * 新版寫入 acacia_data_v2.json，不覆蓋舊版的 acacia_data.json，
 * 這樣舊網站在過渡期仍能照常同步；第一次登入時若沒有 v2 檔，會讀舊檔並轉換。
 */
export const DRIVE_FILE = 'acacia_data_v2.json'
export const LEGACY_DRIVE_FILE = 'acacia_data.json'
/** 自動備份槽：只放最新一份自動備份，跟同步檔分開，不會覆蓋 acacia_data_v2.json */
export const BACKUP_DRIVE_FILE = 'acacia_backup_v2.json'
/** 舊版共享行事曆的同步檔：功能已移除，不再讀寫；只在「刪除所有資料」時一併刪除 */
export const SPACES_DRIVE_FILE = 'acacia_spaces_v1.json'

export class DriveError extends Error {
  readonly status?: number
  /** Google 錯誤回應裡的原因代碼（例如 insufficientPermissions、ACCESS_TOKEN_SCOPE_INSUFFICIENT） */
  readonly reasons: readonly string[]
  constructor(message: string, status?: number, reasons: readonly string[] = []) {
    super(message)
    this.status = status
    this.reasons = reasons
  }
}

/** 權限不足的原因代碼：舊格式 errors[].reason 與新格式 details[].reason 都可能出現 */
const SCOPE_REASONS = new Set(['insufficientPermissions', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT'])

/**
 * 是否為「token 沒有 drive.appdata 權限」造成的 403：
 * 使用者登入時沒勾選 Google 雲端硬碟權限方塊就會這樣，重送同一個 token 不會好，必須重新授權。
 * Drive API 未啟用（accessNotConfigured）等其他 403 不算在內。
 */
export function isInsufficientPermission(e: unknown): boolean {
  return e instanceof DriveError && e.status === 403 && e.reasons.some((r) => SCOPE_REASONS.has(r))
}

/** 從 Google API 的錯誤內容取出所有原因代碼；內容不是 JSON 時回傳空陣列 */
async function errorReasons(res: Response): Promise<string[]> {
  try {
    const body = (await res.json()) as { error?: { errors?: { reason?: string }[]; details?: { reason?: string }[] } }
    return [...(body.error?.errors ?? []), ...(body.error?.details ?? [])].map((x) => x.reason).filter((r): r is string => typeof r === 'string')
  } catch {
    return []
  }
}

const api = 'https://www.googleapis.com'

async function call(token: string, url: string, init: RequestInit = {}) {
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...init.headers } })
  if (!res.ok) throw new DriveError(`Drive ${res.status}`, res.status, await errorReasons(res))
  return res
}

/** Drive 查詢字串跳脫：反斜線與單引號必須跳脫，避免檔名含特殊字元時破壞查詢語法 */
export const escapeDriveQuery = (s: string) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")

/** findFile 發現雲端有多份同名檔時暫存多餘的舊檔 id，讓同步層合併內容後順便清理 */
const duplicateFiles = new Map<string, string[]>()

/** 取出並清掉某個主檔案對應的多餘同名檔案 id */
export function takeDuplicateIds(primaryId: string): string[] {
  const extras = duplicateFiles.get(primaryId)
  if (!extras) return []
  duplicateFiles.delete(primaryId)
  return extras
}

export async function findFile(token: string, name: string): Promise<string | null> {
  const q = encodeURIComponent(`name = '${escapeDriveQuery(name)}' and trashed = false`)
  const res = await call(token, `${api}/drive/v3/files?spaces=appDataFolder&q=${q}&orderBy=modifiedTime%20desc&fields=files(id)&pageSize=10`)
  const data = (await res.json()) as { files?: { id: string }[] }
  const ids = (data.files ?? []).map((f) => f.id)
  if (ids.length > 1) duplicateFiles.set(ids[0]!, ids.slice(1))
  return ids[0] ?? null
}

/**
 * 雲端檔案已被其他裝置或視窗更新（上傳前比對版本號不一致，或伺服器回 412）。
 * 同步層收到後要重新「拉取 → 合併 → 上傳」，不可以直接覆蓋。
 */
export class DriveConflictError extends DriveError {
  constructor(message = 'Drive 檔案已被其他裝置更新') {
    super(message, 412)
    this.name = 'DriveConflictError'
  }
}

/**
 * 每個檔案「上次拉取時」的版本號。Drive API v3 沒有 etag，也不支援 If-Match／412 條件式更新，
 * 改用 v3 文件保證「每次變更都會遞增」的 version 欄位做樂觀鎖：
 * 下載時記下版本，上傳前再讀一次，不一樣就代表期間有人改過 → 丟出 DriveConflictError。
 * 這是「先讀再寫」的檢查，讀與寫之間仍有極短的空窗（Drive v3 的限制）；同一台電腦的多個視窗另由 Web Locks 排隊。
 */
const pulledVersion = new Map<string, string>()

/** 讀取檔案目前的版本號（只拿 metadata，不下載內容） */
export async function fileVersion(token: string, id: string): Promise<string | null> {
  const res = await call(token, `${api}/drive/v3/files/${id}?fields=id,version`)
  return ((await res.json()) as { version?: string }).version ?? null
}

/** 下載檔案內容，並記下下載前的版本號（先讀版本再讀內容：若期間被改，只會多一次保守的重試，不會漏掉衝突） */
export async function download(token: string, id: string): Promise<unknown> {
  const version = await fileVersion(token, id)
  const res = await call(token, `${api}/drive/v3/files/${id}?alt=media`)
  const data: unknown = await res.json()
  if (version) pulledVersion.set(id, version)
  else pulledVersion.delete(id)
  return data
}

/**
 * 建立或更新檔案，回傳檔案 id。
 * 更新既有檔案時：若這次有先下載過（記得版本號），上傳前確認雲端版本沒變，變了就丟 DriveConflictError；
 * 伺服器回 412 也一樣當作衝突。上傳成功後記下新的版本號。
 */
export async function upload(token: string, id: string | null, name: string, data: unknown): Promise<string> {
  if (id) {
    const expected = pulledVersion.get(id)
    if (expected !== undefined) {
      const current = await fileVersion(token, id)
      if (current !== null && current !== expected) throw new DriveConflictError()
    }
  }
  const boundary = `acacia-${crypto.randomUUID()}`
  const meta = id ? { name, mimeType: 'application/json' } : { name, mimeType: 'application/json', parents: ['appDataFolder'] }
  const part = (body: string) => `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${body}\r\n`
  const body = `${part(JSON.stringify(meta))}${part(JSON.stringify(data))}--${boundary}--`
  const url = id ? `${api}/upload/drive/v3/files/${id}?uploadType=multipart&fields=id,version` : `${api}/upload/drive/v3/files?uploadType=multipart&fields=id,version`
  let res: Response
  try {
    res = await call(token, url, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body })
  } catch (e) {
    if (e instanceof DriveError && e.status === 412) throw new DriveConflictError()
    throw e
  }
  const out = (await res.json()) as { id: string; version?: string }
  // 只追蹤同步時下載過的檔案（同步檔）；自動備份槽只放最新一份、本來就直接覆蓋，不做版本比對
  if (out.version && pulledVersion.has(out.id)) pulledVersion.set(out.id, out.version)
  return out.id
}

/** 刪除檔案（「刪除所有資料」用）。檔案已不存在時視為成功 */
export async function deleteFile(token: string, id: string): Promise<void> {
  const res = await fetch(`${api}/drive/v3/files/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok && res.status !== 404) throw new DriveError(`Drive ${res.status}`, res.status, await errorReasons(res))
}

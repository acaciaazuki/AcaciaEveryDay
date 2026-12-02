/**
 * 匯入資料的安全防護（JSON 備份匯入、雲端同步檔、本機快照共用）：
 * - 檔案大小上限：超過就不讀取、不解析，避免超大檔案把畫面（尤其是桌面 App 視窗）卡死
 * - 危險鍵值：__proto__、constructor、prototype 一律丟掉，避免竄改物件原型（prototype pollution）
 * - 筆數上限：單一清單（行程、待辦、記帳…）超過上限就拒絕，避免異常大的資料拖垮畫面與同步
 * 正常使用的資料遠低於這些上限（1 萬筆行程的 JSON 大約 2–3 MB）。
 */

/** 匯入檔案大小上限：10 MB */
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024
/** 單一清單的筆數上限 */
export const MAX_LIST_ITEMS = 50_000
/** 巢狀層數上限：正常資料最深不到 10 層，超過的當作異常資料 */
const MAX_DEPTH = 64

const DANGEROUS_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype'])
export const isDangerousKey = (key: string) => DANGEROUS_KEYS.has(key)

export type ImportErrorCode = 'tooLarge' | 'invalidJson' | 'tooDeep' | 'tooManyItems'

/** 匯入被擋下的原因（畫面依 code 顯示對應的溫和提示） */
export class ImportGuardError extends Error {
  readonly code: ImportErrorCode
  constructor(code: ImportErrorCode, detail?: string) {
    super(detail ? `${code}: ${detail}` : code)
    this.name = 'ImportGuardError'
    this.code = code
  }
}

/** 檔案大小檢查（在讀取內容之前呼叫） */
export function assertImportSize(bytes: number) {
  if (!Number.isFinite(bytes) || bytes > MAX_IMPORT_BYTES) throw new ImportGuardError('tooLarge', String(bytes))
}

/**
 * 解析 JSON 文字：先檢查大小，再用 reviver 在解析過程中丟掉危險鍵值。
 * JSON.parse 遇到 "__proto__" 會建立一般的自有屬性（不會改到原型），reviver 回傳 undefined 會把它刪掉。
 */
export function parseImportText(text: string): unknown {
  // 每個字元至少 1 位元組：字元數就超過上限的一定太大；可能超過時（中文 1 字 3 位元組）才實際計算位元組數
  if (text.length > MAX_IMPORT_BYTES) throw new ImportGuardError('tooLarge', String(text.length))
  if (text.length * 3 > MAX_IMPORT_BYTES) assertImportSize(new TextEncoder().encode(text).length)
  let data: unknown
  try {
    data = JSON.parse(text, (key, value: unknown) => (isDangerousKey(key) ? undefined : value))
  } catch (e) {
    throw new ImportGuardError('invalidJson', e instanceof Error ? e.message : String(e))
  }
  return sanitizeImported(data)
}

/** 讀取使用者選的備份檔：超過大小上限時不讀內容直接拒絕 */
export async function readImportFile(file: Pick<File, 'size' | 'text'>): Promise<unknown> {
  assertImportSize(file.size)
  return parseImportText(await file.text())
}

/**
 * 清理已經解析好的資料（例如雲端同步檔用 response.json() 讀進來的）：
 * 複製成不含危險鍵值的新物件，並檢查巢狀層數與每個陣列的筆數。不改動輸入。
 */
export function sanitizeImported(value: unknown, depth = 0): unknown {
  if (value === null || typeof value !== 'object') return value
  if (depth > MAX_DEPTH) throw new ImportGuardError('tooDeep')
  if (Array.isArray(value)) {
    if (value.length > MAX_LIST_ITEMS) throw new ImportGuardError('tooManyItems', String(value.length))
    return value.map((v) => sanitizeImported(v, depth + 1))
  }
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(value)) {
    if (isDangerousKey(key)) continue
    out[key] = sanitizeImported((value as Record<string, unknown>)[key], depth + 1)
  }
  return out
}

/**
 * 「保持登入」用到的本機紀錄（網頁版）。
 *
 * 前端的 Google 登入（GIS token client）拿不到 refresh token，存取權杖最長約一小時；
 * 所以「保持登入」做的是：
 * 1. 權杖只存在記憶體與這個分頁的 sessionStorage（跟原本一樣，不放 localStorage）
 * 2. localStorage 只記一個「這台裝置有登入」的記號（值固定是 '1'，不含權杖、帳號 ID、姓名或 Email）。
 *    下次打開網站時看到記號，就顯示「保持登入中」並提供一鍵「繼續同步」，不用從頭登入
 * 3. 同一個網站開著的其他分頁可以把還有效的權杖借給新分頁（BroadcastChannel，只在同源分頁之間）
 * 登出、取消登入、「刪除所有資料」都會清掉記號（key 以 acacia 開頭，會被一併清除）。
 */

export const KEEP_SIGNED_IN_KEY = 'acacia_keep_signed_in'
/** 權杖在這個分頁的暫存（sessionStorage；關閉分頁即消失） */
export const TOKEN_KEY = 'acacia_next_g_token'

export interface StoredToken {
  token: string
  expiresAt: number
}

/** 這台裝置上次是否有登入雲端同步（只是一個記號，不能拿來呼叫任何 Google API） */
export function wantsKeepSignedIn(): boolean {
  try {
    return localStorage.getItem(KEEP_SIGNED_IN_KEY) === '1'
  } catch {
    return false
  }
}

export function rememberKeepSignedIn() {
  try {
    localStorage.setItem(KEEP_SIGNED_IN_KEY, '1')
  } catch {
    /* 無痕模式等情況可忽略：只是下次要重新按登入 */
  }
}

export function forgetKeepSignedIn() {
  try {
    localStorage.removeItem(KEEP_SIGNED_IN_KEY)
  } catch {
    /* ignore */
  }
}

/** 權杖格式是否正確：其他分頁傳來的內容也用這個檢查 */
export function isStoredToken(v: unknown): v is StoredToken {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  return typeof o.token === 'string' && o.token.trim() !== '' && typeof o.expiresAt === 'number' && Number.isFinite(o.expiresAt)
}

/** 權杖距離到期還有多久以上才算可用（預設 1 分鐘，避免用到同步途中就過期的權杖） */
export const isFresh = (t: StoredToken | null | undefined, margin = 60_000, now = Date.now()): t is StoredToken => !!t && t.expiresAt > now + margin

/** 把權杖暫存到這個分頁（重新整理時沿用） */
export function saveSessionToken(t: StoredToken) {
  try {
    sessionStorage.setItem(TOKEN_KEY, JSON.stringify(t))
  } catch {
    /* 無痕模式等情況可忽略 */
  }
}

/** 清掉這個分頁暫存的權杖 */
export function clearSessionToken() {
  try {
    sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    /* ignore */
  }
}

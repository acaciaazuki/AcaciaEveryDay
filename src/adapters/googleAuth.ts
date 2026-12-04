/**
 * Google 登入轉接層（網頁版：Google Identity Services token client）。
 * iOS（Capacitor）不允許在 WebView 內做 Google OAuth，之後會換成原生登入外掛，
 * 只要提供同樣的 signIn / signOut / restore 介面即可。
 *
 * 純前端的 token client 不會給 refresh token，存取權杖約一小時到期；「保持登入」的做法見 authSession.ts。
 * Google 的權杖視窗一定要由使用者點擊開啟（不然會被瀏覽器擋下彈出視窗），所以到期後不在背景偷偷重新要權杖，
 * 而是提示使用者按一下「繼續同步」：已授權過的帳號只會閃一下 Google 視窗，不會再問一次權限。
 */
import { clearSessionToken, isStoredToken, saveSessionToken, TOKEN_KEY, type StoredToken } from './authSession'
export type { StoredToken } from './authSession'

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '204399136099-jruoq7f7671gb2q56kvhflpkq69ertve.apps.googleusercontent.com'
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
const SCOPES = `${DRIVE_SCOPE} https://www.googleapis.com/auth/userinfo.profile`

interface TokenResponse {
  access_token?: string
  expires_in?: number
  /** 使用者實際勾選同意的權限（以空白分隔）；Google 細部權限畫面允許只勾部分 */
  scope?: string
  error?: string
}
interface TokenClient {
  requestAccessToken: (o?: { prompt?: string; login_hint?: string }) => void
}
interface GoogleAccounts {
  oauth2: {
    initTokenClient: (cfg: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type: string }) => void }) => TokenClient
    revoke: (token: string, done: () => void) => void
  }
}
declare global {
  interface Window {
    google?: { accounts: GoogleAccounts }
  }
}

let gisPromise: Promise<GoogleAccounts> | null = null
function loadGis(): Promise<GoogleAccounts> {
  gisPromise ??= new Promise((resolve, reject) => {
    if (window.google?.accounts) return resolve(window.google.accounts)
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => (window.google?.accounts ? resolve(window.google.accounts) : reject(new Error('GIS 載入失敗')))
    s.onerror = () => {
      gisPromise = null
      reject(new Error('GIS 載入失敗'))
    }
    document.head.appendChild(s)
  })
  return gisPromise
}

/** 先載入 Google 登入程式（「保持登入中」時先準備好，按「繼續同步」時才不會因為等下載而被擋下彈出視窗） */
export function preloadGis() {
  void loadGis().catch(() => {})
}

export function restoreToken(): StoredToken | null {
  try {
    const raw = sessionStorage.getItem(TOKEN_KEY)
    if (!raw) return null
    const t: unknown = JSON.parse(raw)
    if (!isStoredToken(t)) {
      sessionStorage.removeItem(TOKEN_KEY)
      return null
    }
    return t.expiresAt > Date.now() + 60_000 ? t : null
  } catch {
    return null
  }
}

/** 登入成功，但使用者沒勾選 Google 雲端硬碟（drive.appdata）權限 */
export class MissingDriveScopeError extends Error {
  constructor() {
    super('drive.appdata 權限未授權')
    this.name = 'MissingDriveScopeError'
  }
}

/** 清掉這個分頁暫存的 token（權限不足時不再沿用，免得重新整理後又拿舊 token 去 403） */
export function clearStoredToken() {
  clearSessionToken()
}

/**
 * 跳出 Google 登入。consent=true 時強制顯示權限勾選畫面（prompt: 'consent'），
 * 讓先前漏勾 Google 雲端硬碟權限的使用者可以直接補勾，不必到 Google 帳號後台解除連結。
 * hint：已知是哪個 Google 帳號（帳號 sub，只放在記憶體）時帶給 Google，略過選擇帳號的畫面。
 */
export async function signIn({ consent = false, hint }: { consent?: boolean; hint?: string } = {}): Promise<StoredToken> {
  const accounts = await loadGis()
  return new Promise((resolve, reject) => {
    const client = accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPES,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(r.error ?? 'no token'))
        // 有回傳 scope 卻不含 drive.appdata：使用者漏勾權限方塊，之後呼叫 Drive 一定會 403
        if (r.scope !== undefined && !r.scope.split(' ').includes(DRIVE_SCOPE)) return reject(new MissingDriveScopeError())
        const t = { token: r.access_token, expiresAt: Date.now() + (r.expires_in ?? 3600) * 1000 }
        saveSessionToken(t)
        resolve(t)
      },
      error_callback: (e) => reject(new Error(e.type)),
    })
    client.requestAccessToken({ prompt: consent ? 'consent' : '', ...(hint && !consent ? { login_hint: hint } : {}) })
  })
}

export async function signOut(token: string | null) {
  clearStoredToken()
  if (!token) return
  const accounts = await loadGis().catch(() => null)
  accounts?.oauth2.revoke(token, () => {})
}

export interface GoogleProfile {
  /** Google 帳號的唯一識別（不會變）；用來判斷同一台電腦的兩個視窗是不是登入同一個帳號 */
  sub?: string
  name?: string
}

export async function fetchProfile(token: string): Promise<GoogleProfile | null> {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok) return null
  const raw = (await res.json()) as { sub?: unknown; name?: unknown }
  return {
    ...(typeof raw.sub === 'string' && raw.sub ? { sub: raw.sub } : {}),
    ...(typeof raw.name === 'string' && raw.name ? { name: raw.name } : {}),
  }
}

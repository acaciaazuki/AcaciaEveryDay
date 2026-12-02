/**
 * 外部連結的安全處理。
 * - 使用者輸入、匯入或從其他裝置同步來的網址，只接受 http／https：
 *   `javascript:`、`data:` 這類網址點了會在本站執行程式碼或顯示偽造內容，一律當作沒有網址。
 * - 另開視窗一律帶 noopener noreferrer：新視窗拿不到 window.opener（不能把本站導到釣魚頁），
 *   也不會把本站網址當成來源送出。桌面 App（獨立視窗）裡的外部連結也因此會開在瀏覽器，不會把 App 視窗帶離本站。
 */
export const EXTERNAL_REL = 'noopener noreferrer'

/** 另開視窗的外部連結屬性，直接展開到 <a> 上 */
export const externalLinkProps = { target: '_blank', rel: EXTERNAL_REL } as const

/** 只回傳 http／https 的網址（去掉前後空白）；其他協定、格式壞掉或空字串回傳 null */
export function safeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const text = raw.trim()
  if (!text) return null
  try {
    const url = new URL(text)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

/** 用程式開外部網址時（例如按鈕）：只開 http／https，並切斷與本站的關聯 */
export function openExternal(raw: unknown): boolean {
  const url = safeExternalUrl(raw)
  if (!url) return false
  window.open(url, '_blank', 'noopener,noreferrer')
  return true
}

/**
 * 觸發「當頁的主新增按鈕」（main 裡的 [data-quick-add]，例如記帳頁的「＋ 新增記帳」）：
 * 鍵盤快捷鍵 N 與手機底部導覽列的長按／雙擊共用。找不到（或按鈕停用）時呼叫 fallback（例如開今天的新增行程）。
 * 回傳是否找到當頁的新增按鈕。
 */
export function triggerQuickAdd(fallback?: () => void): boolean {
  const pageAdd = document.querySelector<HTMLButtonElement>('main [data-quick-add]')
  if (pageAdd && !pageAdd.disabled) {
    pageAdd.click()
    return true
  }
  fallback?.()
  return false
}

/**
 * 切換到另一個分頁後，等那一頁畫好（頁面程式按需下載可能要一點時間）再按下它的新增按鈕。
 * 每 100ms 檢查一次，最多等 timeoutMs；等不到就放棄，不會改開其他表單。回傳取消函式。
 */
export function quickAddWhenReady(isReady: () => boolean, timeoutMs = 4000): () => void {
  const started = Date.now()
  let timer: ReturnType<typeof setTimeout> | undefined
  const tick = () => {
    const btn = document.querySelector<HTMLButtonElement>('main [data-quick-add]')
    if (isReady() && btn && !btn.disabled) {
      btn.click()
      return
    }
    if (Date.now() - started < timeoutMs) timer = setTimeout(tick, 100)
  }
  timer = setTimeout(tick, 0)
  return () => clearTimeout(timer)
}

/**
 * 側邊欄綠色主按鈕跟著目前頁面變：在有自己新增按鈕的頁面（記帳簿、緩緩、庫存補給……），
 * 按鈕文字改成那一頁的「＋ 新增…」並直接打開那一頁的新增表單；其他頁面（今天、行事曆、生活、設定）維持「＋ 新增行程」。
 * 回傳要用的翻譯 key；沒有對應時回傳 null。
 */
const PAGE_ADD_LABEL: Record<string, string> = {
  '/shopping': 'shopping.add',
  '/tasks': 'tasks.add',
  '/inventory': 'inv.add',
  '/places': 'places.add',
  '/reminders': 'reminders.add',
  '/subscriptions': 'subs.add',
}

export function pageAddLabelKey(pathname: string): string | null {
  const base = '/' + (pathname.split('/')[1] ?? '')
  return PAGE_ADD_LABEL[base] ?? null
}

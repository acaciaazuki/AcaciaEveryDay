import { toLocalISO } from './date'
import { parseQuickTask } from './quickParse'
import { checkEnd } from './span'
import { defaultEventTimes, shiftEndTime } from './time'

/**
 * ⌘K 搜尋面板的「快速新增」：搜尋沒有結果，或輸入以「+」開頭時，底部直接列出
 * 「新增為緩緩待辦／今日行程／記帳」。這裡只放純函式（判斷要不要顯示、拆出金額），畫面在 CommandPalette。
 */

/** 開頭的「+」（含全形「＋」）代表「我要新增」，不是要搜尋 */
const PLUS = /^[+＋]/

export interface QuickCreateInput {
  /** 去掉開頭「+」與前後空白後的內容（新增時用這段文字） */
  text: string
  /** 是否以「+」開頭：是的話即使有搜尋結果也列出新增選項 */
  forced: boolean
}

/** 從搜尋框的內容取出新增用的文字；以「+」開頭時新增的內容不含「+」 */
export function quickCreateInput(query: string): QuickCreateInput {
  const trimmed = query.trim()
  if (!PLUS.test(trimmed)) return { text: trimmed, forced: false }
  return { text: trimmed.replace(PLUS, '').trim(), forced: true }
}

/** 是否要在面板底部列出新增選項：有內容，而且沒有搜尋結果或以「+」開頭 */
export function showQuickCreate(input: QuickCreateInput, hitCount: number): boolean {
  return input.text.length > 0 && (input.forced || hitCount === 0)
}

export interface SplitAmount {
  /** 拆掉金額後的品項名稱 */
  title: string
  /** 尾端的金額；沒有數字時不填 */
  amount?: number
}

/**
 * 尾端的金額：可接在名稱後面（「午餐120」）或用空白隔開（「午餐 120」），
 * 可以有千分位（1,200）、小數（45.5）、全形數字（１２０）、前面的幣別符號（$120、NT$120）與後面的「元」「塊」等單位。
 */
const TRAILING_AMOUNT =
  /^(.*?)\s*(?:NT\$|US\$|\$|＄|¥|￥|€|£|₩)?\s*([0-9０-９]{1,3}(?:[,，][0-9０-９]{3})+|[0-9０-９]+)(?:[.．]([0-9０-９]+))?\s*(?:元|塊錢|塊|圓|円|块|원|dollars?|yen|won|ntd|twd|usd|jpy|krw|eur)?$/i

/** 記帳用：把輸入尾端的數字拆出來當金額（「午餐 120」→ 品項「午餐」、金額 120）。整段都是數字時不拆，避免品項變成空白 */
export function splitAmount(text: string): SplitAmount {
  const trimmed = text.trim()
  const m = trimmed.match(TRAILING_AMOUNT)
  if (!m) return { title: trimmed }
  const title = m[1]!.trim()
  if (!title) return { title: trimmed }
  const whole = m[2]!.normalize('NFKC').replace(/[,，]/g, '')
  const frac = m[3] ? `.${m[3].normalize('NFKC')}` : ''
  const amount = Number(whole + frac)
  if (!Number.isFinite(amount)) return { title: trimmed }
  return { title, amount }
}

/** 緩緩待辦：跟快速新增欄一樣認出「明天下午三點」這類日期時間；沒寫日期就不排日期（放進緩緩，不硬塞到今天） */
export function quickTaskDraft(text: string, now: Date = new Date()): { title: string; date: string; time: string } {
  const p = parseQuickTask(text, now)
  return { title: p.title || text.trim(), date: p.date ?? '', time: p.time ?? '' }
}

/**
 * 今日行程：排在今天（文字裡寫了「明天」等日期就照寫的排）。
 * 寫了時間就從那個時間開始一小時（跨過午夜時結束日自動是隔天）；沒寫時間跟新增行程視窗一樣，
 * 今天從下一個整點或半點開始，其他日子 09:00–10:00
 */
export function quickEventDraft(
  text: string,
  now: Date = new Date(),
): { title: string; dateISO: string; endDateISO: string; start: string; end: string } {
  const p = parseQuickTask(text, now)
  const today = toLocalISO(now)
  const dateISO = p.date ?? today
  const { start, end } = p.time ? { start: p.time, end: shiftEndTime('00:00', p.time, '01:00') } : dateISO === today ? defaultEventTimes(now) : { start: '09:00', end: '10:00' }
  const ended = checkEnd({ dateISO, endDateISO: '', start, end })
  return { title: p.title || text.trim(), dateISO, endDateISO: ended.ok ? ended.endDateISO : '', start, end }
}

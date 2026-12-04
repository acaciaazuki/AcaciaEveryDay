import { addDays, toLocalISO } from './date'
import type { CalendarEvent } from './schema'
import { coversDay, spanOn } from './span'

/**
 * 行程提醒：在行程開始前幾分鐘提醒（存在行程的 remindMinutes）。
 * 只有有開始時間的行程才有提醒（整天行程沒有「開始前」）；重複行程每一期都提醒，略過的那一期不提醒。
 * 這裡只負責算「哪些提醒到時間了」，通知與畫面提示在 hooks/useEventReminderMonitor。
 */

/** 表單提供的選項（分鐘）：準時、5、10、15、30 分鐘、1、2 小時、1 天前 */
export const REMIND_OPTIONS = [0, 5, 10, 15, 30, 60, 120, 1440] as const
/** 最多提前一天 */
export const REMIND_MAX = 1440
/**
 * 錯過多久以內還補提醒：電腦睡眠、分頁在背景被暫停後醒來，10 分鐘內的提醒照樣跳出；
 * 再晚就不補，免得打開 App 時一次跳出一堆早就過去的提醒。
 */
export const REMIND_GRACE_MS = 10 * 60_000

export interface DueReminder {
  /** 同一期、同一個提前時間只提醒一次的識別字串 */
  key: string
  event: CalendarEvent
  /** 這一期的開始日 */
  dateISO: string
  /** 開始時間（HH:mm） */
  start: string
  minutes: number
}

const at = (iso: string, hhmm: string) => new Date(`${iso}T${hhmm}:00`)

/**
 * 在 (from, to] 這段時間到期的提醒（to 往前超過 REMIND_GRACE_MS 的不算）。
 * 開始日可能是今天或明天（提前一天的提醒），所以檢查 from 那天起到 to 隔天為止的每一天。
 */
export function dueEventReminders(events: readonly CalendarEvent[], from: Date, to: Date): DueReminder[] {
  const lower = Math.max(from.getTime(), to.getTime() - REMIND_GRACE_MS)
  const upper = to.getTime()
  if (upper <= lower) return []
  const out: DueReminder[] = []
  const firstDay = toLocalISO(new Date(lower))
  const lastDay = addDays(toLocalISO(to), 1)
  for (const e of events) {
    const minutes = e.remindMinutes
    if (minutes === undefined || e.deletedAt !== undefined || !e.start || !e.dateISO) continue
    for (let iso = firstDay; iso <= lastDay; iso = addDays(iso, 1)) {
      if (!coversDay(e, iso)) continue
      // 跨日行程只在第一天的開始時間提醒
      const pos = spanOn(e, iso).pos
      if (pos !== 'single' && pos !== 'start') continue
      const fireAt = at(iso, e.start).getTime() - minutes * 60_000
      if (fireAt > lower && fireAt <= upper) out.push({ key: `${e.id}@${iso}@${minutes}`, event: e, dateISO: iso, start: e.start, minutes })
    }
  }
  return out
}

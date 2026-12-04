import { useEffect } from 'react'
import { showNotification } from '../adapters/notify'
import { dueEventReminders, type DueReminder } from '../core/eventReminders'
import { formatTime } from '../core/time'
import i18n from '../i18n'
import { useAppStore } from '../store/useAppStore'
import { showToast } from '../store/useToastStore'

/** 上次檢查到的時間（毫秒）。重新整理或重開 App 時從這裡接著檢查，不會重複提醒，也能補上剛剛錯過的 */
const LAST_CHECK_KEY = 'acacia.eventReminders.lastCheck'
const CHECK_MS = 30_000

function readLastCheck(now: number): number {
  try {
    const v = Number(localStorage.getItem(LAST_CHECK_KEY))
    return Number.isFinite(v) && v > 0 && v <= now ? v : now
  } catch {
    return now
  }
}

function saveLastCheck(ms: number) {
  try {
    localStorage.setItem(LAST_CHECK_KEY, String(ms))
  } catch {
    // 無痕模式等存不了時，只是重新整理後不補提醒
  }
}

/** 提醒文字：「10 分鐘後開始：看牙醫（09:00）」「現在開始：…」「明天 09:00：…」 */
export function reminderText(r: DueReminder): string {
  const t = i18n.t.bind(i18n)
  const time = formatTime(r.start)
  const when = r.minutes === 0 ? t('event.remind.now') : r.minutes >= 1440 ? t('event.remind.tomorrow') : r.minutes >= 60 ? t('event.remind.inHours', { count: r.minutes / 60 }) : t('event.remind.inMinutes', { count: r.minutes })
  return t('event.remind.message', { when, title: r.event.title, time })
}

/**
 * App 開著（含背景分頁）時每 30 秒檢查一次行程提醒，到時間就跳系統通知（有允許時）與頁面內提示。
 * 網頁的限制：App 完全關掉時不會提醒。
 */
export function useEventReminderMonitor() {
  const hasAny = useAppStore((s) => s.events.some((e) => e.remindMinutes !== undefined && e.deletedAt === undefined))

  useEffect(() => {
    if (!hasAny) return
    const check = () => {
      const now = Date.now()
      const from = readLastCheck(now)
      saveLastCheck(now)
      for (const r of dueEventReminders(useAppStore.getState().events, new Date(from), new Date(now))) {
        const text = reminderText(r)
        showNotification(i18n.t('event.remind.notifyTitle'), text, `event:${r.key}`)
        showToast({ message: `⏰ ${text}`, duration: 15_000 })
      }
    }
    check()
    const timer = window.setInterval(check, CHECK_MS)
    // 從背景切回來時馬上檢查，不用等下一輪
    const onVisible = () => document.visibilityState === 'visible' && check()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [hasAny])
}

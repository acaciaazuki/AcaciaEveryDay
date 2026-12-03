import type { TFunction } from 'i18next'
import { freqOf } from './recurring'
import type { Recurring } from './schema'

type T = TFunction

/**
 * 固定支出的扣款頻率說明，例如「每月 10 日」「每星期一」「隔週星期五」「每季 15 日」「每年 12/15」。
 * 星期名稱用瀏覽器的 Intl 依介面語言產生，不用另外翻譯。
 */
export function scheduleText(r: Pick<Recurring, 'freq' | 'start' | 'day'>, t: T, lng: string): string {
  const freq = freqOf(r)
  if (freq === 'monthly') return t('recurring.dayLabel', { day: r.day })
  const start = new Date(`${r.start}T00:00`)
  if (freq === 'weekly' || freq === 'biweekly') return t(`recurring.schedule.${freq}`, { weekday: new Intl.DateTimeFormat(lng, { weekday: 'long' }).format(start) })
  if (freq === 'yearly') return t('recurring.schedule.yearly', { date: `${start.getMonth() + 1}/${start.getDate()}` })
  return t(`recurring.schedule.${freq}`, { day: start.getDate() })
}

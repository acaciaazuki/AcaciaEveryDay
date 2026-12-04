import { useTranslation } from 'react-i18next'
import { weekdayLabels } from '../components/reminderText'
import { WEEK_ORDER, isMonFri } from '../core/weekDays'

/** 卡片上的重複說明：「平日」「每週 一、三、五」；沒指定星期時回傳 undefined，沿用原本的「每週」 */
export function useWeekDaysText() {
  const { t, i18n } = useTranslation()
  return (days: readonly number[] | undefined) => {
    if (!days?.length) return undefined
    if (isMonFri(days)) return t('repeat.weekdays')
    const names = weekdayLabels(i18n.resolvedLanguage)
    return t('repeat.weeklyOn', { days: WEEK_ORDER.filter((d) => days.includes(d)).map((d) => names[d]).join(t('reminders.itemSep')) })
  }
}

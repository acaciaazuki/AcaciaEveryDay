import type { TFunction } from 'i18next'
import type { SeriesScope } from '../core/series'

/** 重複行程的修改範圍按鈕文字；「只改這次」寫出是哪一天 */
export const editSeriesLabel = (t: TFunction, scope: SeriesScope, occurrenceISO: string) => t(`event.series.scope.${scope}`, { date: occurrenceISO.slice(5).replace('-', '/') })

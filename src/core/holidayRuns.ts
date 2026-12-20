import { addDays } from './date'
import type { HolidayEntry } from './holidays'

/**
 * 國定假日的連假：放假日加上相鄰的週末，連續兩天以上就算一段連假（例如春節 2/4–2/10、
 * 228 星期日放假＋星期一補假再加上前面的星期六）。月曆可以把連假畫成一條連續橫條（設定頁可以關掉）。
 *
 * - 補班日（work）不算休息，週末遇到補班也會切斷連假
 * - 只有週末、沒有任何國定假日的不算
 * - 每個國家分開算（同時匯入好幾國時不會混在一起）
 */
export interface HolidayRun {
  /** 國家＋開始日 */
  id: string
  country: string
  start: string
  end: string
  /** 橫條上用的主要節日（見 mainHoliday） */
  main: HolidayEntry
}

/** 補假、調整放假、小年夜、前一天／後一天這類輔助名稱，不拿來當連假的名稱 */
const AUXILIARY = /^(補假|調整放假|补假|调整放假|小年夜)$|substitute|observed|振替|翌日|前日|전날|다음 날/i

const isWeekend = (iso: string) => {
  const d = new Date(`${iso}T00:00`).getDay()
  return d === 0 || d === 6
}

/** 連假裡最主要的節日：排除輔助名稱後出現最多天的；一樣多取最早的；全部都是輔助名稱時取第一天 */
export function mainHoliday(days: readonly HolidayEntry[]): HolidayEntry {
  const count = new Map<string, number>()
  for (const h of days) if (!AUXILIARY.test(h.name) && !AUXILIARY.test(h.en ?? '')) count.set(h.name, (count.get(h.name) ?? 0) + 1)
  let best: HolidayEntry | undefined
  for (const h of days) if (count.has(h.name) && (!best || count.get(h.name)! > count.get(best.name)!)) best = h
  return best ?? days[0]!
}

/** 依日期索引（見 core/holidays.ts 的 indexHolidays）找出和 from–to 有重疊的連假 */
export function holidayRuns(index: ReadonlyMap<string, readonly HolidayEntry[]>, from: string, to: string): HolidayRun[] {
  // 國家 → 日期 → 那天的假日
  const byCountry = new Map<string, Map<string, HolidayEntry>>()
  for (const list of index.values())
    for (const h of list) {
      const m = byCountry.get(h.country) ?? new Map<string, HolidayEntry>()
      m.set(h.date, h)
      byCountry.set(h.country, m)
    }
  const out: HolidayRun[] = []
  for (const [country, days] of byCountry) {
    const off = (iso: string) => {
      const h = days.get(iso)
      return h ? !h.work : isWeekend(iso)
    }
    const covered = new Set<string>()
    for (const h of [...days.values()].sort((a, b) => a.date.localeCompare(b.date))) {
      if (h.work || covered.has(h.date)) continue
      let start = h.date
      let end = h.date
      while (off(addDays(start, -1))) start = addDays(start, -1)
      while (off(addDays(end, 1))) end = addDays(end, 1)
      const holidays: HolidayEntry[] = []
      for (let d = start; d <= end; d = addDays(d, 1)) {
        covered.add(d)
        const x = days.get(d)
        if (x && !x.work) holidays.push(x)
      }
      if (start === end || end < from || start > to) continue
      out.push({ id: `${country}:${start}`, country, start, end, main: mainHoliday(holidays) })
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.country.localeCompare(b.country))
}

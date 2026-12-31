import { daysBetween, toLocalISO } from './date'

export interface BabyAge {
  /** 滿幾個月 */
  months: number
  /** 滿月之後又過了幾天 */
  days: number
  /** 今天剛好滿歲（出生當天不算） */
  birthday: boolean
  /** 距離下一次滿歲還有幾天 */
  toBirthday: number
}

/** 出生後第 n 個滿月日；那個月沒有這一天（例如 31 號出生遇到小月）就算月底 */
function monthMark(birthISO: string, n: number): string {
  const [y, m, d] = birthISO.split('-').map(Number) as [number, number, number]
  const last = new Date(y, m - 1 + n + 1, 0).getDate()
  return toLocalISO(new Date(y, m - 1 + n, Math.min(d, last)))
}

/** 到 todayISO 為止幾個月又幾天大；生日還沒到（未來日期）回傳 null */
export function babyAge(birthISO: string, todayISO: string): BabyAge | null {
  if (birthISO > todayISO) return null
  let months = (Number(todayISO.slice(0, 4)) - Number(birthISO.slice(0, 4))) * 12 + Number(todayISO.slice(5, 7)) - Number(birthISO.slice(5, 7))
  if (monthMark(birthISO, months) > todayISO) months -= 1
  const days = daysBetween(monthMark(birthISO, months), todayISO)
  const nextBirthday = monthMark(birthISO, (Math.floor(months / 12) + 1) * 12)
  return { months, days, birthday: days === 0 && months > 0 && months % 12 === 0, toBirthday: daysBetween(todayISO, nextBirthday) }
}

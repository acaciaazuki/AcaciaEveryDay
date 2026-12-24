import { DEFAULT_EVENT_TEXT } from './categories'
import { toLocalISO } from './date'
import { assertImportSize, ImportGuardError, MAX_LIST_ITEMS } from './importGuard'
import type { CalendarEvent, EventRecurrence } from './schema'
import { checkEnd } from './span'
import { normalizeWeekDays, weekDaysToSave } from './weekDays'

/**
 * 匯出標準 iCalendar（.ics，RFC 5545）：其他行事曆 App（Apple 行事曆、Google 日曆、Outlook…）都能匯入。
 * 純函式、不連網；匯出我的行事曆（personalIcsEvents）。
 *
 * - 有時間的行程用「浮動時間」（不帶時區，匯入後照當地時間顯示，跟 App 裡看到的一樣）
 * - 整天行程用 VALUE=DATE，結束日依規範是「隔天」（不含）
 * - 結束時間比開始早：視為跨過午夜，結束在隔天
 * - 沒有結束時間：當作 1 小時
 * - 換行用 CRLF，每行超過 75 個位元組就折行（UTF-8 不會切在字的中間）
 */
export interface IcsEvent {
  /** 穩定的識別碼：再次匯入時，行事曆 App 會更新同一筆而不是重複新增 */
  uid: string
  title: string
  dateISO: string
  /** 跨日行程的最後一天；空字串或省略表示同一天 */
  endDateISO?: string
  /** HH:mm；空字串表示整天 */
  start: string
  end: string
  location?: string
  note?: string
  /** 分類，匯入後有些 App 會顯示 */
  category?: string
  /** 重複週期（輸出為標準 RRULE） */
  recurrence?: EventRecurrence
  /** 每週重複的星期（輸出為 RRULE 的 BYDAY） */
  weekDays?: readonly number[]
  /** 單次略過的日期（輸出為標準 EXDATE） */
  excludedDates?: readonly string[]
  /** 重複的結束日（輸出為 RRULE 的 UNTIL） */
  untilISO?: string
}

const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (iso: string) => iso.replaceAll('-', '')
const hms = (hhmm: string) => `${hhmm.replace(':', '')}00`

/** ISO 日期加減天數（用 UTC 計算，不受夏令時間影響） */
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  const t = new Date(Date.UTC(y, m - 1, d + days))
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`
}

/** 文字欄位的跳脫：反斜線、分號、逗號、換行 */
export const escapeText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

/** 折行：每行最多 75 個位元組，續行以一個空白開頭 */
export function foldLine(line: string): string {
  const enc = new TextEncoder()
  const out: string[] = []
  let cur = ''
  let bytes = 0
  for (const ch of line) {
    const n = enc.encode(ch).length
    const limit = out.length === 0 ? 75 : 74 // 續行的開頭空白也算一個位元組
    if (bytes + n > limit) {
      out.push(cur)
      cur = ''
      bytes = 0
    }
    cur += ch
    bytes += n
  }
  out.push(cur)
  return out.join('\r\n ')
}

const stampOf = (now: Date) =>
  `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`

/** 有時間的行程沒有結束時間：預設 1 小時（跨過午夜時落在隔天） */
function plusOneHour(dateISO: string, start: string): { date: string; time: string } {
  const [h, m] = start.split(':').map(Number) as [number, number]
  return h >= 23 ? { date: addDays(dateISO, 1), time: `${pad(h - 23)}:${pad(m)}` } : { date: dateISO, time: `${pad(h + 1)}:${pad(m)}` }
}

const RRULE_FREQ: Record<Exclude<EventRecurrence, 'none'>, string> = {
  daily: 'DAILY',
  weekly: 'WEEKLY',
  monthly: 'MONTHLY',
  yearly: 'YEARLY',
}

function eventLines(e: IcsEvent, stamp: string): string[] {
  const lastDay = e.endDateISO || e.dateISO
  const lines = ['BEGIN:VEVENT', `UID:${escapeText(e.uid)}`, `DTSTAMP:${stamp}`]
  if (!e.start) {
    lines.push(`DTSTART;VALUE=DATE:${ymd(e.dateISO)}`, `DTEND;VALUE=DATE:${ymd(addDays(lastDay, 1))}`)
  } else {
    let endDate = lastDay
    let endTime = e.end
    if (!endTime) ({ date: endDate, time: endTime } = plusOneHour(lastDay, e.start))
    else if (lastDay === e.dateISO && endTime < e.start) endDate = addDays(lastDay, 1)
    lines.push(`DTSTART:${ymd(e.dateISO)}T${hms(e.start)}`, `DTEND:${ymd(endDate)}T${hms(endTime)}`)
  }
  if (e.recurrence && e.recurrence !== 'none') {
    const byDay = e.recurrence === 'weekly' && e.weekDays?.length ? `;BYDAY=${e.weekDays.map((d) => ICS_DAYS[d]).join(',')}` : ''
    // UNTIL 的格式要跟 DTSTART 一樣：整天是日期，有時間的是當地時間（到那天的最後一秒）
    const until = e.untilISO && e.untilISO >= e.dateISO ? `;UNTIL=${ymd(e.untilISO)}${e.start ? 'T235959' : ''}` : ''
    lines.push(`RRULE:FREQ=${RRULE_FREQ[e.recurrence]}${byDay}${until}`)
  }
  if (e.excludedDates?.length) lines.push(`EXDATE;VALUE=DATE:${e.excludedDates.map(ymd).join(',')}`)
  lines.push(`SUMMARY:${escapeText(e.title)}`)
  if (e.location) lines.push(`LOCATION:${escapeText(e.location)}`)
  if (e.note) lines.push(`DESCRIPTION:${escapeText(e.note)}`)
  if (e.category) lines.push(`CATEGORIES:${escapeText(e.category)}`)
  lines.push('END:VEVENT')
  return lines
}

/** 產生整份 .ics 文字 */
export function buildIcs(events: readonly IcsEvent[], options: { calendarName: string; now?: Date }): string {
  const stamp = stampOf(options.now ?? new Date())
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ACACIA Everyday//Calendar Export//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(options.calendarName)}`,
    ...events.flatMap((e) => eventLines(e, stamp)),
    'END:VCALENDAR',
  ]
  return lines.map(foldLine).join('\r\n') + '\r\n'
}

/** 匯出檔名：acacia-calendar-YYYY-MM-DD.ics（使用裝置當地日期，避免清晨 UTC 時差偏移） */
export const icsFileName = (now = new Date()) => `acacia-calendar-${toLocalISO(now)}.ics`

/** 我的行事曆（不含「最近刪除」）轉成 .ics 行程 */
export const personalIcsEvents = (events: readonly CalendarEvent[]): IcsEvent[] =>
  events
    .filter((e) => e.deletedAt === undefined && e.dateISO)
    .map((e) => ({
      uid: `${e.id}@personal.acacia-everyday`,
      title: e.title,
      dateISO: e.dateISO,
      endDateISO: e.endDateISO ?? '',
      start: e.start,
      end: e.end,
      note: e.note,
      recurrence: e.recurrence,
      ...(e.recurrence === 'weekly' && e.weekDays?.length ? { weekDays: e.weekDays } : {}),
      ...(e.excludedDates?.length ? { excludedDates: e.excludedDates } : {}),
      ...(e.untilISO ? { untilISO: e.untilISO } : {}),
    }))
    .sort((a, b) => (a.dateISO + a.start).localeCompare(b.dateISO + b.start))

/** 反跳脫 RFC 5545 文字欄位 */
export const unescapeIcsText = (s: string) =>
  s.replace(/\\([\\;,nN])/g, (_, ch: string) => (ch === 'n' || ch === 'N' ? '\n' : ch))

function parseIcsDateTime(rawVal: string, params: string): { dateISO: string; time: string; allDay: boolean } | null {
  const v = rawVal.trim()
  const isDateOnly = /VALUE=DATE\b/i.test(params) || /^\d{8}$/.test(v)
  if (isDateOnly) {
    const m = /^(\d{4})(\d{2})(\d{2})/.exec(v)
    if (!m) return null
    return { dateISO: `${m[1]}-${m[2]}-${m[3]}`, time: '', allDay: true }
  }
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i.exec(v)
  if (!m) return null
  if (m[7]) {
    // UTC 時間轉成裝置當地時區的日期與時間
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? '0')))
    return {
      dateISO: `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`,
      time: `${pad(dt.getHours())}:${pad(dt.getMinutes())}`,
      allDay: false,
    }
  }
  return { dateISO: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}`, allDay: false }
}

/** RFC 5545 的星期代碼，索引跟 Date.getDay() 一樣（0 = 星期日） */
const ICS_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const

/** 每週重複的 BYDAY（例如 MO,WE,FR）；有「第幾個星期幾」這種寫法或看不懂時不採用，維持跟開始日同一天 */
function parseByDay(rrule: string): number[] | undefined {
  const m = /(?:^|;)BYDAY=([^;]+)/i.exec(rrule)
  if (!m) return undefined
  const out: number[] = []
  for (const code of m[1].split(',')) {
    const i = ICS_DAYS.indexOf(code.trim().toUpperCase() as (typeof ICS_DAYS)[number])
    if (i < 0) return undefined
    out.push(i)
  }
  return normalizeWeekDays(out)
}

/** 重複的結束日（UNTIL）；沒有或看不懂時回傳 undefined */
function parseUntil(rrule: string): string | undefined {
  const m = /(?:^|;)UNTIL=([^;]+)/i.exec(rrule)
  return m ? parseIcsDateTime(m[1], '')?.dateISO : undefined
}

function parseRrule(rrule: string): EventRecurrence | undefined {
  const m = /(?:^|;)FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)\b/i.exec(rrule)
  if (!m) return undefined
  const f = m[1].toUpperCase()
  return f === 'DAILY' ? 'daily' : f === 'WEEKLY' ? 'weekly' : f === 'MONTHLY' ? 'monthly' : 'yearly'
}

/**
 * 解析標準 iCalendar（.ics）文字，回傳可寫入行事曆的行程陣列（自動略過已取消 STATUS:CANCELLED 的項目）。
 * 具備檔案大小與筆數防護（與 JSON 匯入共用上限）。
 */
export function parseIcs(text: string): Omit<CalendarEvent, 'id'>[] {
  assertImportSize(new TextEncoder().encode(text).length)
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('Invalid iCalendar file')
  const unfolded = text.replace(/\r?\n[ \t]/g, '')
  const lines = unfolded.split(/\r?\n/)
  const out: Omit<CalendarEvent, 'id'>[] = []

  let inEvent = false
  let fields: Map<string, { params: string; value: string }> = new Map()
  let exdates: string[] = []

  for (const line of lines) {
    const trimmed = line.trim()
    if (/^BEGIN:VEVENT$/i.test(trimmed)) {
      inEvent = true
      fields = new Map()
      exdates = []
      continue
    }
    if (/^END:VEVENT$/i.test(trimmed)) {
      if (inEvent) {
        inEvent = false
        const status = fields.get('STATUS')?.value.trim().toUpperCase()
        const dtStart = fields.get('DTSTART')
        if (status !== 'CANCELLED' && dtStart) {
          const startParsed = parseIcsDateTime(dtStart.value, dtStart.params)
          if (startParsed) {
            const dtEnd = fields.get('DTEND')
            const endParsed = dtEnd ? parseIcsDateTime(dtEnd.value, dtEnd.params) : null
            let endDateISO = ''
            let end = ''
            if (startParsed.allDay) {
              if (endParsed) {
                const inclusiveLast = addDays(endParsed.dateISO, -1)
                if (inclusiveLast > startParsed.dateISO) endDateISO = inclusiveLast
              }
            } else if (endParsed && !endParsed.allDay) {
              end = endParsed.time
              if (endParsed.dateISO > startParsed.dateISO) endDateISO = endParsed.dateISO
            } else {
              end = plusOneHour(startParsed.dateISO, startParsed.time).time
            }
            const checked = checkEnd({ dateISO: startParsed.dateISO, endDateISO, start: startParsed.time, end })
            const summary = unescapeIcsText(fields.get('SUMMARY')?.value ?? '').trim() || '(Untitled)'
            const desc = unescapeIcsText(fields.get('DESCRIPTION')?.value ?? '').trim()
            const loc = unescapeIcsText(fields.get('LOCATION')?.value ?? '').trim()
            const note = [loc, desc].filter(Boolean).join('\n')
            const rrule = fields.get('RRULE')?.value
            const recurrence = rrule ? parseRrule(rrule) : undefined
            const weekDays = rrule && recurrence === 'weekly' ? weekDaysToSave('weekly', parseByDay(rrule), startParsed.dateISO) : undefined
            const excludedDates = [...new Set(exdates)].sort()
            const until = rrule && recurrence ? parseUntil(rrule) : undefined
            if (out.length >= MAX_LIST_ITEMS) throw new ImportGuardError('tooManyItems', String(out.length + 1))
            out.push({
              title: summary.slice(0, 200),
              dateISO: startParsed.dateISO,
              ...(checked.ok && checked.endDateISO ? { endDateISO: checked.endDateISO } : {}),
              start: startParsed.time,
              end: checked.ok ? end : '',
              note: note.slice(0, 2000),
              titleColor: DEFAULT_EVENT_TEXT,
              bgColor: '#eaf6ef',
              ...(recurrence && { recurrence }),
              ...(weekDays && { weekDays }),
              ...(excludedDates.length > 0 && { excludedDates }),
              ...(until && until >= startParsed.dateISO && { untilISO: until }),
            })
          }
        }
      }
      continue
    }
    if (!inEvent) continue
    const colon = line.indexOf(':')
    if (colon <= 0) continue
    const rawKey = line.slice(0, colon)
    const value = line.slice(colon + 1)
    const semi = rawKey.indexOf(';')
    const name = (semi === -1 ? rawKey : rawKey.slice(0, semi)).trim().toUpperCase()
    const params = semi === -1 ? '' : rawKey.slice(semi + 1)
    if (name === 'EXDATE') {
      for (const part of value.split(',')) {
        const parsedEx = parseIcsDateTime(part, params)
        if (parsedEx) exdates.push(parsedEx.dateISO)
      }
      continue
    }
    if (!fields.has(name)) fields.set(name, { params, value })
  }
  return out
}

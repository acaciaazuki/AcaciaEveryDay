import { addDays, toLocalISO } from './date'

/**
 * 快速新增待辦時，從文字裡認出日期與時間（例如「明天下午三點去郵局」→ 明天 15:00「去郵局」）。
 * 支援繁中、日文與英文常見說法；認不出來就原樣當標題，不會猜。
 * 只認「一看就知道是日期時間」的寫法，避免把「三點水」「5 個」這類內容誤判。
 */
export interface QuickParsed {
  title: string
  date?: string
  time?: string
}

const ZH_NUM: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }

/** 「十二」「二十三」「7」「０７」→ 數字；認不出回傳 NaN */
function toNum(raw: string): number {
  const s = raw.normalize('NFKC')
  if (/^\d+$/.test(s)) return Number(s)
  if (!/^[零〇一二兩两三四五六七八九十]+$/.test(s)) return NaN
  if (s === '十') return 10
  const i = s.indexOf('十')
  if (i === -1) return s.length === 1 ? ZH_NUM[s]! : NaN
  const tens = i === 0 ? 1 : ZH_NUM[s[0]!]!
  const ones = i === s.length - 1 ? 0 : ZH_NUM[s[i + 1]!]!
  return tens * 10 + ones
}

const NUM = '[0-9０-９]{1,2}|[零〇一二兩两三四五六七八九十]{1,3}'
const pad = (n: number) => String(n).padStart(2, '0')

/** 星期幾：0＝日 … 6＝六 */
const ZH_WEEK: Record<string, number> = { 日: 0, 天: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 }
const JA_WEEK: Record<string, number> = { 日: 0, 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6 }
const EN_WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

/** 從 today 起算下一個星期 wd（含今天）；nextWeek 時跳到下週那一天 */
function weekdayFrom(today: Date, wd: number, nextWeek: boolean): string {
  const iso = toLocalISO(today)
  const cur = today.getDay()
  if (nextWeek) {
    // 下週以星期一為一週開始：先到下週一，再往後數
    const toNextMon = ((8 - cur) % 7) || 7
    return addDays(iso, toNextMon + ((wd + 6) % 7))
  }
  return addDays(iso, (wd - cur + 7) % 7)
}

/** M/D：今年還沒過就是今年，已經過了就是明年 */
function monthDay(today: Date, m: number, d: number): string | undefined {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return undefined
  let y = today.getFullYear()
  const probe = new Date(y, m - 1, d)
  if (probe.getMonth() !== m - 1) return undefined
  if (toLocalISO(probe) < toLocalISO(today)) y += 1
  return `${y}-${pad(m)}-${pad(d)}`
}

/** 依時段把 12 小時制換成 24 小時制 */
function withPeriod(h: number, period: string | undefined): number {
  if (!period) return h
  if (/下午|晚上|傍晚|夜裡|夜|午後|pm/i.test(period)) return h < 12 ? h + 12 : h
  if (/中午|正午/.test(period)) return h < 6 ? h + 12 : h
  if (/凌晨|上午|早上|午前|am/i.test(period)) return h === 12 ? 0 : h
  return h
}

type Rule = { re: RegExp; date?: (m: RegExpMatchArray, today: Date) => string | undefined; time?: (m: RegExpMatchArray, hasDate: boolean) => string | undefined }

/**
 * 「兩點」「三點」也可能是「注意兩點」這類內容：中文數字又沒有上午／下午、也沒有日期時不當成時間；
 * 阿拉伯數字（9點）或有時段、有日期時才認
 */
const trustHour = (m: RegExpMatchArray, hasDate: boolean) => hasDate || !!m[1] || /[0-9０-９]/.test(m[2]!)

const hm = (h: number, mi: number) => (h >= 0 && h <= 23 && mi >= 0 && mi <= 59 ? `${pad(h)}:${pad(mi)}` : undefined)

const DATE_RULES: Rule[] = [
  { re: /大後天/, date: (_, d) => addDays(toLocalISO(d), 3) },
  { re: /後天|明後日|あさって/, date: (_, d) => addDays(toLocalISO(d), 2) },
  { re: /明天|明日|あした|あす/, date: (_, d) => addDays(toLocalISO(d), 1) },
  { re: /今天|今日|きょう/, date: (_, d) => toLocalISO(d) },
  { re: /(下|下個)(?:週|周|星期|禮拜|礼拜)([一二三四五六日天])/, date: (m, d) => weekdayFrom(d, ZH_WEEK[m[2]!]!, true) },
  { re: /(?:這|这|本)?(?:週|周|星期|禮拜|礼拜)([一二三四五六日天])/, date: (m, d) => weekdayFrom(d, ZH_WEEK[m[1]!]!, false) },
  { re: /来週の?([日月火水木金土])曜日?/, date: (m, d) => weekdayFrom(d, JA_WEEK[m[1]!]!, true) },
  { re: /([日月火水木金土])曜日/, date: (m, d) => weekdayFrom(d, JA_WEEK[m[1]!]!, false) },
  { re: new RegExp(`(${NUM})\\s*月\\s*(${NUM})\\s*[日號号]`), date: (m, d) => monthDay(d, toNum(m[1]!), toNum(m[2]!)) },
  { re: /(?<![\d/])([0-9０-９]{1,2})\s*\/\s*([0-9０-９]{1,2})(?![\d/])/, date: (m, d) => monthDay(d, toNum(m[1]!), toNum(m[2]!)) },
  { re: /\btomorrow\b/i, date: (_, d) => addDays(toLocalISO(d), 1) },
  { re: /\btoday\b/i, date: (_, d) => toLocalISO(d) },
  { re: /\bnext\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i, date: (m, d) => weekdayFrom(d, EN_WEEK.indexOf(m[1]!.toLowerCase()), true) },
  { re: /\b(?:on\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i, date: (m, d) => weekdayFrom(d, EN_WEEK.indexOf(m[1]!.toLowerCase()), false) },
]

const PERIOD = '(凌晨|早上|上午|中午|正午|下午|傍晚|晚上|夜裡|午前|午後|夜)?'
const TIME_RULES: Rule[] = [
  // 下午三點半、晚上 7 點 15 分、9點
  {
    re: new RegExp(`${PERIOD}\\s*(${NUM})\\s*[點点]\\s*(?:(半)|(${NUM})\\s*分?)?`),
    time: (m, hasDate) => (trustHour(m, hasDate) ? hm(withPeriod(toNum(m[2]!), m[1]), m[3] ? 30 : m[4] ? toNum(m[4]) : 0) : undefined),
  },
  // 午後3時半、9時15分
  {
    re: new RegExp(`${PERIOD}\\s*(${NUM})\\s*時\\s*(?:(半)|(${NUM})\\s*分)?`),
    time: (m, hasDate) => (trustHour(m, hasDate) ? hm(withPeriod(toNum(m[2]!), m[1]), m[3] ? 30 : m[4] ? toNum(m[4]) : 0) : undefined),
  },
  // 下午 3:30、15:00
  { re: new RegExp(`${PERIOD}\\s*(?<![\\d:])([0-9０-９]{1,2})[:：]([0-9０-９]{2})(?![\\d:])`), time: (m) => hm(withPeriod(toNum(m[2]!), m[1]), toNum(m[3]!)) },
  // 3pm、at 10:30am
  { re: /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i, time: (m) => hm(withPeriod(Number(m[1]), m[3]), m[2] ? Number(m[2]) : 0) },
]

/** 拿掉的片段先換成記號，之後才能把緊貼著它的連接詞（在、的、の、に、at）一起清掉 */
const GAP = '\uE000'

/** 拿掉認出來的片段，順便清掉前後多出來的空白與「在、的、at」這類連接詞 */
function cut(text: string, m: RegExpMatchArray): string {
  const i = m.index ?? 0
  return `${text.slice(0, i)}${GAP}${text.slice(i + m[0].length)}`
}

export function parseQuickTask(input: string, today: Date = new Date()): QuickParsed {
  let text = input.trim()
  let date: string | undefined
  let time: string | undefined
  for (const r of DATE_RULES) {
    const m = text.match(r.re)
    if (!m) continue
    const v = r.date!(m, today)
    if (!v) continue
    date = v
    text = cut(text, m)
    break
  }
  for (const r of TIME_RULES) {
    const m = text.match(r.re)
    if (!m) continue
    const v = r.time!(m, !!date)
    if (!v) continue
    time = v
    text = cut(text, m)
    break
  }
  if (!date && !time) return { title: input.trim() }
  const title = text
    // 記號前面的「要在、在、於、に、at、on」與後面的「的、の、に、で」都是連接日期時間用的
    .replace(/(?:要在|在|於|于|に|\bat|\bon)\s*\uE000/gi, GAP)
    .replace(/\uE000\s*(?:的|の|に|で)/g, GAP)
    .replace(/\uE000+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,，、:：-]+|[\s,，、:：-]+$/g, '')
    .trim()
  // 整句只有日期時間（例如「明天下午三點」）時保留原文當標題，免得變成空白待辦
  if (!title) return { title: input.trim() }
  // 只有時間沒有日期：排在今天
  return { title, date: date ?? toLocalISO(today), time }
}

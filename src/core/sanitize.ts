import { isValidEventIcon } from './eventIcons'
import { babySchema, MAX_BABIES, paySchema, type CalendarEvent } from './schema'
import { normalizeWeekDays } from './weekDays'

/**
 * 本機資料讀回時的保守清理（zustand persist 讀 IndexedDB／iOS 檔案時不經過 Zod）。
 * 只處理會影響畫面的兩個選用欄位，格式不對時當作沒有，其他欄位（包含使用者自訂的內容與日後新增的欄位）一律原樣保留：
 * - deletedAt 不是有效的毫秒時間：當作沒有刪除（否則行程會同時從行事曆與「最近刪除」消失）
 * - endDateISO 不是 YYYY-MM-DD 或空字串：當作同一天
 * 沒有要清理的時候回傳原本的陣列；不是陣列就原樣回傳（不在這裡猜測或丟掉資料）。
 */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const validDeletedAt = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0
const validEndDate = (v: unknown) => v === '' || (typeof v === 'string' && ISO_DATE.test(v))
/** weekDays 必須是 0–6 整數組成、沒有重複的非空陣列 */
const validWeekDays = (v: unknown) => Array.isArray(v) && normalizeWeekDays(v)?.length === v.length
const EVENT_RECURRENCE_SET: ReadonlySet<unknown> = new Set(['none', 'daily', 'weekly', 'monthly', 'yearly'])

export function sanitizeEvents<T>(events: T): T {
  if (!Array.isArray(events)) return events
  let changed = false
  const out = events.map((e: unknown) => {
    if (!isObj(e)) return e
    const badDeleted = 'deletedAt' in e && e.deletedAt !== undefined && !validDeletedAt(e.deletedAt)
    const badEnd = 'endDateISO' in e && e.endDateISO !== undefined && !validEndDate(e.endDateISO)
    const badRec = 'recurrence' in e && e.recurrence !== undefined && !EVENT_RECURRENCE_SET.has(e.recurrence)
    const badIcon = 'icon' in e && e.icon !== undefined && !isValidEventIcon(e.icon)
    const badRemind = 'remindMinutes' in e && e.remindMinutes !== undefined && !(Number.isInteger(e.remindMinutes) && (e.remindMinutes as number) >= 0 && (e.remindMinutes as number) <= 1440)
    const badWeek = 'weekDays' in e && e.weekDays !== undefined && !validWeekDays(e.weekDays)
    const rawEx = 'excludedDates' in e ? e.excludedDates : undefined
    const badEx =
      rawEx !== undefined &&
      (!Array.isArray(rawEx) || rawEx.length === 0 || rawEx.some((d) => typeof d !== 'string' || !ISO_DATE.test(d)))
    const badUntil = 'untilISO' in e && e.untilISO !== undefined && !(typeof e.untilISO === 'string' && ISO_DATE.test(e.untilISO))
    if (!badDeleted && !badEnd && !badRec && !badIcon && !badEx && !badWeek && !badRemind && !badUntil) return e
    changed = true
    const copy = { ...e }
    if (badDeleted) delete copy.deletedAt
    if (badEnd) delete copy.endDateISO
    if (badRec) delete copy.recurrence
    if (badIcon) delete copy.icon
    if (badWeek) delete copy.weekDays
    if (badRemind) delete copy.remindMinutes
    if (badUntil) delete copy.untilISO
    if (badEx) {
      if (Array.isArray(rawEx)) {
        const valid = rawEx.filter((d): d is string => typeof d === 'string' && ISO_DATE.test(d))
        if (valid.length > 0) copy.excludedDates = valid
        else delete copy.excludedDates
      } else {
        delete copy.excludedDates
      }
    }
    return copy as unknown as CalendarEvent
  })
  return (changed ? out : events) as T
}

const TASK_RECURRENCE_SET: ReadonlySet<unknown> = new Set(['none', 'daily', 'weekly', 'monthly', 'yearly'])
const validDuration = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 24 * 60
const validSubtask = (v: unknown) => isObj(v) && typeof v.id === 'string' && v.id !== '' && typeof v.title === 'string'

/**
 * 待辦的保守清理（跟 sanitizeEvents 一樣只在本機讀回時使用）。只處理新版加的選用欄位，格式不對時當作沒有：
 * - deletedAt 不是有效的毫秒時間：當作沒有刪除（不讓待辦從清單與回收桶同時消失）
 * - durationMinutes 不是 1–1440 的整數：當作沒填（今天頁改用預設 30 分鐘）
 * - recurrence 不認得：當作不重複
 * - subtasks 不是陣列：當作沒有；陣列裡格式不對的細項略過，done 不是布林值時當作未完成
 * - nextId 不是字串：當作沒有
 * 舊資料沒有這些欄位時原樣保留；沒有要清理的時候回傳原本的陣列。
 */
export function sanitizeTasks<T>(tasks: T): T {
  if (!Array.isArray(tasks)) return tasks
  let changed = false
  const out = tasks.map((t: unknown) => {
    if (!isObj(t)) return t
    const copy: Record<string, unknown> = { ...t }
    let dirty = false
    const drop = (k: string) => {
      delete copy[k]
      dirty = true
    }
    if (copy.deletedAt !== undefined && !validDeletedAt(copy.deletedAt)) drop('deletedAt')
    if (copy.note !== undefined && (typeof copy.note !== 'string' || copy.note === '')) drop('note')
    if (copy.durationMinutes !== undefined && !validDuration(copy.durationMinutes)) drop('durationMinutes')
    if (copy.recurrence !== undefined && !TASK_RECURRENCE_SET.has(copy.recurrence)) drop('recurrence')
    if (copy.doneAt !== undefined && !validDeletedAt(copy.doneAt)) drop('doneAt')
    if (copy.nextId !== undefined && typeof copy.nextId !== 'string') drop('nextId')
    if (copy.weekDays !== undefined && !validWeekDays(copy.weekDays)) drop('weekDays')
    if (copy.removedSubtasks !== undefined && !(Array.isArray(copy.removedSubtasks) && copy.removedSubtasks.every((x) => typeof x === 'string'))) drop('removedSubtasks')
    if (copy.subtasks !== undefined) {
      if (!Array.isArray(copy.subtasks)) drop('subtasks')
      else {
        const list = copy.subtasks as unknown[]
        const fixed = list.filter(validSubtask).map((s) => {
          const x = s as Record<string, unknown>
          const badDone = typeof x.done !== 'boolean'
          const badT = x.t !== undefined && !validDeletedAt(x.t)
          if (!badDone && !badT) return s
          const copy: Record<string, unknown> = { ...x, ...(badDone && { done: false }) }
          if (badT) delete copy.t
          return copy
        })
        if (fixed.length !== list.length || fixed.some((s, i) => s !== list[i])) {
          copy.subtasks = fixed
          dirty = true
        }
      }
    }
    if (!dirty) return t
    changed = true
    return copy
  })
  return (changed ? out : tasks) as T
}

/**
 * 設定的保守清理（本機讀回時使用，跟 sanitizeEvents 一樣不經過 Zod）：
 * 每月記帳結算起始日不是 1–31 的整數時拿掉（當作預設的 10 日），薪水與寶寶設定格式不對的也拿掉，其他設定原樣保留。
 */
export function sanitizeSettings<T>(settings: T): T {
  if (!isObj(settings)) return settings
  const badCycle = settings.cycleStartDay !== undefined && !(typeof settings.cycleStartDay === 'number' && Number.isInteger(settings.cycleStartDay) && settings.cycleStartDay >= 1 && settings.cycleStartDay <= 31)
  const badBudget = settings.monthlyBudget !== undefined && !(typeof settings.monthlyBudget === 'number' && Number.isFinite(settings.monthlyBudget) && settings.monthlyBudget >= 0 && settings.monthlyBudget <= 1_000_000_000)
  const badOnlyPaid = settings.budgetOnlyPaid !== undefined && typeof settings.budgetOnlyPaid !== 'boolean'
  const badPlaceOnline = settings.placeSearchOnline !== undefined && typeof settings.placeSearchOnline !== 'boolean'
  const badHolidayBars = settings.holidayBars !== undefined && typeof settings.holidayBars !== 'boolean'
  const badPay = settings.pay !== undefined && !paySchema.safeParse(settings.pay).success
  const babies = settings.babies
  const badBabies = babies !== undefined && !(Array.isArray(babies) && babies.length <= MAX_BABIES && babies.every((b) => babySchema.safeParse(b).success))
  if (!badCycle && !badBudget && !badOnlyPaid && !badPlaceOnline && !badHolidayBars && !badPay && !badBabies) return settings
  const copy: Record<string, unknown> = { ...settings }
  if (badCycle) delete copy.cycleStartDay
  if (badBudget) delete copy.monthlyBudget
  if (badOnlyPaid) delete copy.budgetOnlyPaid
  if (badPlaceOnline) delete copy.placeSearchOnline
  if (badHolidayBars) delete copy.holidayBars
  if (badPay) delete copy.pay
  if (badBabies) {
    const good = Array.isArray(babies) ? babies.filter((b) => babySchema.safeParse(b).success).slice(0, MAX_BABIES) : []
    if (good.length) copy.babies = good
    else delete copy.babies
  }
  return copy as T
}

const finiteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const nonNegNum = (v: unknown): v is number => finiteNum(v) && v >= 0

/** 記帳清單的保守清理：金額與選用數量欄位損毀時修復為安全數值，不影響其他自訂欄位與參照相等性 */
export function sanitizeShopping<T>(shopping: T): T {
  if (!Array.isArray(shopping)) return shopping
  let changed = false
  const out = shopping.map((e: unknown) => {
    if (!isObj(e)) return e
    const badAmt = !finiteNum(e.amt)
    const badQty = e.quantity !== undefined && !(finiteNum(e.quantity) && e.quantity > 0)
    const badUnitPrice = e.unitPrice !== undefined && !finiteNum(e.unitPrice)
    const badDone = typeof e.done !== 'boolean'
    const invoiceNo = e.invoiceNo === undefined ? undefined : typeof e.invoiceNo === 'string' ? e.invoiceNo.replace(/\s/g, '').toUpperCase() : ''
    const badInvoice = invoiceNo !== undefined && invoiceNo !== e.invoiceNo
    if (!badAmt && !badQty && !badUnitPrice && !badDone && !badInvoice) return e
    changed = true
    const copy: Record<string, unknown> = { ...e }
    if (badAmt) copy.amt = 0
    if (badQty) delete copy.quantity
    if (badUnitPrice) delete copy.unitPrice
    if (badDone) copy.done = Boolean(e.done)
    // 發票號碼：去空白轉大寫後符合 AB12345678 才保留，否則移除
    if (badInvoice) {
      if (invoiceNo && INVOICE_NO.test(invoiceNo)) copy.invoiceNo = invoiceNo
      else delete copy.invoiceNo
    }
    return copy
  })
  return (changed ? out : shopping) as T
}

const INVOICE_NO = /^[A-Z]{2}\d{8}$/

/** 歷史歸檔的保守清理：每一期的記帳用 sanitizeShopping 處理；沒有要清理的時候回傳原本的陣列 */
export function sanitizeArchives<T>(archives: T): T {
  if (!Array.isArray(archives)) return archives
  let changed = false
  const out = archives.map((a: unknown) => {
    if (!isObj(a) || !Array.isArray(a.expenses)) return a
    const expenses = sanitizeShopping(a.expenses)
    if (expenses === a.expenses) return a
    changed = true
    return { ...a, expenses }
  })
  return (changed ? out : archives) as T
}

/** 庫存用品的保守清理：庫存與週期數值損毀時回到安全預設值 */
export function sanitizeInventory<T>(inventory: T): T {
  if (!Array.isArray(inventory)) return inventory
  let changed = false
  const out = inventory.map((x: unknown) => {
    if (!isObj(x)) return x
    const badStock = !nonNegNum(x.stock)
    const badMin = !nonNegNum(x.minStock)
    const badCycle = !nonNegNum(x.cycleDays)
    const badPao = !nonNegNum(x.paoMonths)
    if (!badStock && !badMin && !badCycle && !badPao) return x
    changed = true
    const copy: Record<string, unknown> = { ...x }
    if (badStock) copy.stock = 0
    if (badMin) copy.minStock = 1
    if (badCycle) copy.cycleDays = 0
    if (badPao) copy.paoMonths = 0
    return copy
  })
  return (changed ? out : inventory) as T
}

/** 訂閱清單的保守清理：金額不是有限數字時重設為 0 */
export function sanitizeSubscriptions<T>(subscriptions: T): T {
  if (!Array.isArray(subscriptions)) return subscriptions
  let changed = false
  const out = subscriptions.map((s: unknown) => {
    if (!isObj(s)) return s
    if (finiteNum(s.amount)) return s
    changed = true
    return { ...s, amount: 0 }
  })
  return (changed ? out : subscriptions) as T
}

/** 最愛地點的保守清理：座標超出範圍或不是有限數字時移除座標欄位 */
export function sanitizePlaces<T>(places: T): T {
  if (!Array.isArray(places)) return places
  let changed = false
  const out = places.map((p: unknown) => {
    if (!isObj(p)) return p
    const badLat = p.lat !== undefined && !(finiteNum(p.lat) && p.lat >= -90 && p.lat <= 90)
    const badLng = p.lng !== undefined && !(finiteNum(p.lng) && p.lng >= -180 && p.lng <= 180)
    if (!badLat && !badLng) return p
    changed = true
    const copy: Record<string, unknown> = { ...p }
    if (badLat) delete copy.lat
    if (badLng) delete copy.lng
    return copy
  })
  return (changed ? out : places) as T
}

/** 防遺漏提醒的保守清理：座標或清單欄位損毀時修復 */
export function sanitizeReminders<T>(reminders: T): T {
  if (!Array.isArray(reminders)) return reminders
  let changed = false
  const out = reminders.map((r: unknown) => {
    if (!isObj(r)) return r
    const badLat = r.lat !== undefined && !(finiteNum(r.lat) && r.lat >= -90 && r.lat <= 90)
    const badLng = r.lng !== undefined && !(finiteNum(r.lng) && r.lng >= -180 && r.lng <= 180)
    const badItems = !Array.isArray(r.items)
    const badDays = !Array.isArray(r.customDays)
    if (!badLat && !badLng && !badItems && !badDays) return r
    changed = true
    const copy: Record<string, unknown> = { ...r }
    if (badLat) delete copy.lat
    if (badLng) delete copy.lng
    if (badItems) copy.items = []
    if (badDays) copy.customDays = []
    return copy
  })
  return (changed ? out : reminders) as T
}

/** 行事曆每天的手動排序：只留日期格式正確、ids 是字串陣列的紀錄，同一天重複時保留最後一筆 */
export function sanitizeDayOrders<T>(orders: T): T {
  if (!Array.isArray(orders)) return [] as unknown as T
  const valid = orders.filter(
    (o: unknown) => isObj(o) && typeof o.date === 'string' && ISO_DATE.test(o.date) && Array.isArray(o.ids) && o.ids.every((x) => typeof x === 'string'),
  ) as { date: string }[]
  const last = new Map(valid.map((o) => [o.date, o]))
  const out = [...last.values()]
  return (out.length === orders.length ? orders : out) as unknown as T
}

/** 每天的日記：只留日期格式正確、內容是文字的紀錄，同一天重複時保留最後一篇 */
export function sanitizeDiary<T>(diary: T): T {
  if (!Array.isArray(diary)) return [] as unknown as T
  const valid = diary.filter((d: unknown) => isObj(d) && typeof d.date === 'string' && ISO_DATE.test(d.date) && typeof d.text === 'string') as { date: string }[]
  const last = new Map(valid.map((d) => [d.date, d]))
  const out = [...last.values()]
  return (out.length === diary.length ? diary : out) as unknown as T
}

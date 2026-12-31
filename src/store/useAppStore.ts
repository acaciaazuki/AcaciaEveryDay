import { create } from 'zustand'
import { trackChanges, withoutSamples } from '../core/appMerge'
import { createJSONStorage, persist } from 'zustand/middleware'
import { bindMemory, mergingStorage } from './crossWindow'
import { archiveCurrent, archiveEnded, periodOf, restoreArchive as restoreArchiveData } from '../core/archive'
import { clearCountry, importSets, type HolidayFile, type ImportResult } from '../core/holidays'
import { addCustomCat, removeCustomCat } from '../core/invCategories'
import { restocked, toggleShoppingStock, type StockChange } from '../core/inventory'
import { addInventoryToShopping as addToShoppingList, completeShoppingItem as completeShopping, recordExpenseAndRestock as recordAndRestock, restockOnly as restockOnlyCore, type FollowUp } from '../core/shoppingBridge'
import { migrate } from '../core/migrate'
import { sanitizeEvents, sanitizeInventory, sanitizePlaces, sanitizeDayOrders, sanitizeDiary, sanitizeReminders, sanitizeSettings, sanitizeShopping, sanitizeTasks, sanitizeSubscriptions, sanitizeArchives } from '../core/sanitize'
import { isDangerousKey } from '../core/importGuard'
import { DEFAULT_BUDGET, DEFAULT_CYCLE_START_DAY, normalizeCycleDay, normalizeMonthlyBudget } from '../core/expenses'
import { isSubscriptionLogged, subscriptionToExpense } from '../core/subscriptions'
import { validateExpenseBatch } from '../core/multiDayExpenses'
import { applyInvoiceImport, revertInvoiceImport, type InvoiceImportPayload, type InvoiceImportSummary } from '../core/einvoiceApply'
import { purgeExpiredEvents } from '../core/trash'
import { editSeries as editSeriesCore, endSeriesBefore, type SeriesScope } from '../core/series'
import { writeDiary } from '../core/dayExtras'
import { moveOverdueToToday, purgeExpiredDeletedTasks, restoreTasks as restoreTaskList, softDeleteTasks, stampSubtasks, toggleTaskDone, unscheduleOverdue } from '../core/tasks'
import { toLocalISO } from '../core/date'
import type { PlaceSort } from '../core/placeSort'
import { buildImports, importedKeys, rollbackInstallment, rollbackInstallments, type ImportPick } from '../core/recurring'
import { DEFAULT_CURRENCY, MAX_BABIES, MAX_BUSY_PERIODS, emptyAppData, newId, type AppData, type Baby, type BusyPeriod, type PaySetting, type FontSize, type CalendarEvent, type Expense, type InventoryItem, type Place, type Recurring, type Reminder, type Subscription, type Task } from '../core/schema'

type TaskInput = Omit<Task, 'id' | 'done'>
type ExpenseInput = Omit<Expense, 'id' | 'done'>
/** 多日新增的結果：ok 時帶回新記帳的 id（duplicate 表示這個提交代號已經新增過，沒有再建立） */
export type AddExpensesResult = { ok: true; ids: string[]; duplicate: boolean } | { ok: false; error: 'invalid' }
type EventInput = Omit<CalendarEvent, 'id'>
type PlaceInput = Omit<Place, 'id'>
type ReminderInput = Omit<Reminder, 'id'>
export type SubscriptionInput = Omit<Subscription, 'id'>
export type InventoryInput = Omit<InventoryItem, 'id'>
export type RecurringInput = Omit<Recurring, 'id'>

interface Actions {
  /** 新增一筆行程；回傳新行程的 id（「轉為正式行程」的復原用） */
  addEvent: (input: EventInput) => string
  /** 一次新增多筆（批次建立）；回傳新行程的 id，給「復原」使用 */
  addEvents: (inputs: EventInput[]) => string[]
  updateEvent: (id: string, patch: Partial<EventInput>) => void
  /**
   * 修改重複行程的某一期（見 core/series.ts）：只改這次、這次和之後、整個系列。occurrenceISO 是那一期原本的開始日。
   * 回傳復原函式：把原本的系列放回去，並移除這次另外建立的行程
   */
  editSeries: (id: string, occurrenceISO: string, draft: EventInput, scope: SeriesScope) => () => void
  /** 從這一期起不再重複，之前的紀錄都留著；回傳復原函式 */
  endSeries: (id: string, occurrenceISO: string) => () => void
  /** 批次修改多筆行程的圖示（傳 undefined 恢復依關鍵字自動匹配，傳 'none' 設為無圖示） */
  updateEventsIcon: (ids: readonly string[], icon: string | undefined) => void
  /** 週期重複行程單次請假／略過指定日期（YYYY-MM-DD），不刪除整個系列 */
  skipEventOnDate: (id: string, dateISO: string) => void
  /** 取消略過指定日期（供請假後的「復原」使用） */
  unskipEventOnDate: (id: string, dateISO: string) => void
  /** 刪除：移到「最近刪除」（記下刪除時間），30 天內可以還原 */
  removeEvent: (id: string) => void
  /** 一次刪除多筆（批次刪除）：一樣移到「最近刪除」 */
  removeEvents: (ids: readonly string[]) => void
  /**
   * 把刪掉的行程放回（復原、從「最近刪除」還原）：還在清單裡的清掉刪除時間；已經不在的原樣加回。
   * 正常（沒有刪除）的同一個 id 略過。
   */
  restoreEvents: (events: readonly CalendarEvent[]) => void
  /** 直接從清單移除、不進「最近刪除」：永久刪除，或取消剛建立的行程（批次建立的復原、移到其他行事曆） */
  discardEvents: (ids: readonly string[]) => void
  /** 清掉在「最近刪除」滿 30 天的行程與回收桶滿 30 天的待辦；回傳清掉的筆數 */
  purgeTrash: (now?: number) => number
  addPlace: (input: PlaceInput) => void
  updatePlace: (id: string, patch: Partial<PlaceInput>) => void
  removePlace: (id: string) => void
  /** 最愛地點的自訂順序：傳入新的 id 順序（漏掉的地點依原順序補在最後） */
  reorderPlaces: (ids: string[]) => void
  /** 最愛地點的排序方式 */
  setPlaceSort: (sort: PlaceSort) => void
  addReminder: (input: ReminderInput) => void
  updateReminder: (id: string, patch: Partial<ReminderInput>) => void
  removeReminder: (id: string) => void
  /** 新增一筆待辦；回傳新待辦的 id（「轉為緩緩待辦」的復原用） */
  addTask: (input: TaskInput) => string
  updateTask: (id: string, patch: Partial<TaskInput>) => void
  /**
   * 勾選／取消勾選。設有重複週期的待辦完成時自動建立下一期（依原本的預定日期往後推），回傳下一期；
   * todayISO 預設是今天（測試可以指定）
   */
  toggleTask: (id: string, todayISO?: string) => Task | undefined
  /** 勾選／取消勾選一個細項 */
  toggleSubtask: (taskId: string, subtaskId: string) => void
  /** 刪除：移到回收桶（記下刪除時間），30 天內可以復原 */
  removeTask: (id: string) => void
  /** 一次移到回收桶（例如「清理已完成」）；回傳移入的筆數 */
  removeTasks: (ids: readonly string[]) => number
  /** 從回收桶復原 */
  restoreTask: (id: string) => void
  /** 永久刪除（不經過回收桶，或從回收桶刪掉） */
  discardTask: (id: string) => void
  /**
   * 逾期未完成的待辦批次重排：'today' 改到今天、'unscheduled' 清掉日期與時間（退回不限期）。
   * ids 指定只處理哪幾筆（null 表示全部逾期的）；回傳處理的筆數
   */
  rescheduleOverdue: (mode: 'today' | 'unscheduled', todayISO: string, ids?: readonly string[] | null) => number
  addExpense: (input: ExpenseInput) => string
  /**
   * 多日新增：一次寫入好幾筆「各自獨立」的記帳（見 core/multiDayExpenses.ts），全部成功或全部不寫入。
   * submitKey 是表單打開時產生的提交代號：同一個代號再送一次（連點、重送）不會重複建立，直接回傳上次建立的 id。
   */
  addExpenses: (items: Omit<Expense, 'id'>[], submitKey: string) => AddExpensesResult
  updateExpense: (id: string, patch: Partial<ExpenseInput>) => void
  /** 直接修改已歸檔歷史記帳簿中的單筆記帳（若改了日期跨越週期，會自動移往對應週期或回當期清單） */
  updateArchivedExpense: (periodStart: string, expenseId: string, patch: Partial<ExpenseInput>) => void
  /** 直接刪除已歸檔歷史記帳簿中的單筆記帳（若為分期款會同步退回期數） */
  removeArchivedExpense: (periodStart: string, expenseId: string) => void
  /** 打勾／取消打勾；對得到庫存用品時會自動補進（或扣回）庫存，回傳庫存變動 */
  toggleExpense: (id: string) => StockChange | undefined
  removeExpense: (id: string) => void
  /**
   * 復原剛刪除的單筆記帳：放回本期清單，或指定 archivedPeriodStart 放回那一期的歸檔（歸檔已經空掉被移除時重新建立）。
   * recurring 是刪除前的分期範本：刪除時退回了期數的話，連同期數與完成狀態一起還原。已經存在同一個 id 時不重複加入。
   */
  restoreExpense: (expense: Expense, opts?: { archivedPeriodStart?: string; recurring?: Recurring }) => void
  /** 批次管理：一次修改好幾筆記帳（例如批次加入的固定支出） */
  updateExpenses: (ids: string[], patch: Partial<ExpenseInput>) => void
  /** 批次管理：一次刪除好幾筆記帳，刪到最新的分期款時把期數退回 */
  removeExpenses: (ids: string[]) => void
  addSubscription: (input: SubscriptionInput) => void
  updateSubscription: (id: string, patch: Partial<SubscriptionInput>) => void
  removeSubscription: (id: string) => void
  /** 將一筆訂閱的指定扣款日寫進記帳清單（已結清）；若該扣款日已入帳則回傳 null 不重複新增 */
  recordSubscriptionExpense: (subId: string, chargeDate: string) => Expense | null
  addInventory: (input: InventoryInput) => void
  updateInventory: (id: string, patch: Partial<InventoryInput>) => void
  removeInventory: (id: string) => void
  /** 使用 −1／補充 +1；庫存不會小於 0 */
  adjustStock: (id: string, delta: number) => void
  /**
   * 今天更換了：上次更換日改成今天，重新開始倒數。
   * 設有開封後保存期限（paoMonths > 0）時，開封日也一起改成今天，回傳更換前的開封日（給「保留原開封日」復原）；
   * 沒有同步開封日時 prevOpenedDate 是 undefined。換上的那一個從庫存扣掉（used；庫存是 0 時不扣）。
   * prev 是更換前的欄位，復原時整組放回去
   */
  markReplaced: (id: string, todayISO: string) => { prevOpenedDate?: string; used: number; prev: Pick<InventoryItem, 'lastReplaced' | 'openedDate' | 'stock'> } | undefined
  /**
   * 把待補貨的用品寫進購物清單（記帳清單的一筆：品名＋建議數量，金額先記 0），
   * 並記下連結。已經在清單中（還沒買）就不重複加入。回傳加入的數量，沒加入回傳 0
   */
  addInventoryToShopping: (id: string, todayISO: string, time: string) => number
  /**
   * 購物清單打勾買到（不自動補庫存），回傳收尾小條要用的資訊；已經打勾或找不到時回傳 undefined。
   * 補庫存與記帳交給 recordExpenseAndRestock／restockOnly（見 core/shoppingBridge.ts）
   */
  completeShoppingItem: (id: string, todayISO?: string) => FollowUp | undefined
  /** 收尾小條「記帳」：把金額寫回這一筆（已記過帳不重複），restock 為 true 時同步補回連動用品。回傳是否有記帳與補進的數量 */
  recordExpenseAndRestock: (id: string, amount: number, restock: boolean, todayISO: string, time?: string, expiry?: string) => { recorded: boolean; restocked: number }
  /** 收尾小條「僅補庫存」：不記帳，只把買到的數量補進連動用品，回傳補進的數量 */
  restockOnly: (id: string, expiry?: string) => number
  /** 購物清單那一筆已打勾：把買到的數量補進庫存，並解除連結。回傳補進的數量 */
  restockFromShopping: (id: string) => number
  /** 新增自訂庫存分類（名稱請先用 validateCatName 驗證），回傳新分類 id */
  addInvCategory: (name: string) => string
  /** 刪除自訂庫存分類，原本屬於它的用品改歸「其他」；回傳改歸的用品數。內建分類不可刪 */
  removeInvCategory: (id: string) => number
  /** 庫存分類的順序；傳 null 恢復預設順序 */
  setInvCatOrder: (keys: string[] | null) => void
  /** 回傳新範本的 id（新增記帳的「固定週期」存檔後要立刻帶入這一批） */
  addRecurring: (input: RecurringInput) => string
  updateRecurring: (id: string, patch: Partial<RecurringInput>) => void
  removeRecurring: (id: string) => void
  /**
   * 批次把固定支出寫進今天所在週期的記帳清單。已完成、本期已帶入過的範本會略過；
   * 分期款期數加 1。回傳實際加入的筆數
   */
  /** 回傳加入了幾筆記帳，以及這次付完最後一期、自動標記完成的範本名稱 */
  /** 回傳加入筆數、付完最後一期的範本名稱，以及其中屬於之後各期（到期才出現在記帳清單）的筆數 */
  importRecurring: (picks: ImportPick[], todayISO: string) => { count: number; completed: string[]; later: number }
  /** 把某國某幾年的國定假日寫進行事曆（同國家同年份整份替換，不會重複）。回傳新增、更新、略過的年份 */
  importHolidays: (file: HolidayFile, years: number[]) => Omit<ImportResult, 'sets'>
  /** 清除某國匯入的所有假日 */
  clearHolidays: (country: string) => void
  /** 匯入國定假日用的國家 */
  setHolidayCountry: (country: string) => void
  /** 記錄行事曆某一天的手動排序（傳入當天全部項目的順序） */
  setDayOrder: (date: string, ids: string[]) => void
  /** 寫某一天的日記；清空就移除那一天 */
  setDiary: (date: string, text: string) => void
  /** 清除某一天的手動排序，恢復依時間排序 */
  clearDayOrder: (date: string) => void
  setFontSize: (size: FontSize) => void
  /** 預設貨幣（三碼 ISO，例如 TWD、USD）。只影響顯示與新增時的預設值，不改動已存的資料 */
  setCurrency: (currency: string) => void
  /** 今天頁節奏的起床與就寢時間；null 回到預設 07:00–23:00 */
  setRhythm: (rhythm: { wake: string; sleep: string } | null) => void
  /** 平日固定上班時段；傳 null 代表關閉 */
  /** 儲存自訂固定時段（最多 3 組）；同時移除舊的 workHours，空清單代表都沒設定 */
  setBusyPeriods: (periods: BusyPeriod[]) => void
  /** 每月記帳結算起始日（1–31）；預設的 10 日不另外存，資料跟加這個設定之前完全一樣 */
  setCycleStartDay: (day: number) => void
  /** 每月記帳預算（0 代表隱藏預算進度條；null 代表恢復預設 20,000） */
  setMonthlyBudget: (budget: number | null) => void
  /** 預算進度是否只計算已打勾（已購／已結清）的項目 */
  setBudgetOnlyPaid: (onlyPaid: boolean) => void
  /** 最愛地點新增表單是否啟用線上關鍵字搜尋（false 時退回純本機網址解析與手動輸入） */
  setPlaceSearchOnline: (online: boolean) => void
  /** 月曆的國定假日連假是否畫成連續橫條（預設開啟，關掉時才存 false） */
  setHolidayBars: (on: boolean) => void
  /** 薪水累積設定；傳 null 移除 */
  setPay: (pay: PaySetting | null) => void
  /** 寶寶月齡的名單；傳空陣列移除 */
  setBabies: (babies: Baby[]) => void
  /** 側邊欄某個區塊的自訂順序；傳 null 恢復預設順序 */
  setNavOrder: (section: string, keys: string[] | null) => void
  /** 歸檔記帳：'ended' 把已結束週期的記帳收進年度記帳簿，'current' 立即封存本期。回傳歸檔的筆數 */
  archiveShopping: (mode: 'ended' | 'current', todayISO: string) => number
  /** 把某個歸檔還原回記帳清單 */
  restoreArchive: (start: string) => void
  /**
   * 電子發票批次匯入（見 core/einvoiceApply.ts）：依發票日期自動分流到本期清單或歷史封存、補發票號碼、作廢沖銷，
   * 一次原子更新。回傳統計摘要與 undo（一鍵復原到匯入前）
   */
  importInvoices: (payload: InvoiceImportPayload, todayISO?: string) => InvoiceImportSummary & { undo: () => void }
  /** 匯入（舊版或新版 JSON），失敗時丟出錯誤、不覆蓋現有資料 */
  importData: (raw: unknown) => void
  exportData: () => AppData
}

export type AppState = AppData & Actions

const touch = () => ({ updatedAt: Date.now() })

/** 目前的每月記帳結算起始日：沒設定或格式壞掉時是預設的 10 日 */
export const cycleStartDayOf = (settings: Pick<AppData['settings'], 'cycleStartDay'>) => normalizeCycleDay(settings.cycleStartDay)
/** 目前的每月記帳預算：0 代表隱藏預算條，沒設定時是預設 20,000 */
export const monthlyBudgetOf = (settings: Pick<AppData['settings'], 'monthlyBudget'>) => normalizeMonthlyBudget(settings.monthlyBudget)

/**
 * 自動清理（滿 30 天）時要用「弱刪除標記」的紀錄 key（見 core/appMerge.ts 的 TrackOptions）。
 * 只在 purgeTrash 執行的那一次 setState 期間有值。
 */
let weakRemovals: ReadonlySet<string> | null = null

/**
 * 多日新增已經用過的提交代號 → 當時建立的記帳 id。只放在記憶體：用途是擋掉同一次表單的連點與重送，
 * 不需要同步或保存；保留最近 50 個就夠了。
 */
const submittedBatches = new Map<string, string[]>()
const SUBMITTED_BATCH_LIMIT = 50

export const useAppStore = create<AppState>()(
  persist(
    (rawSet, getState) => {
      /**
       * 所有修改都經過這裡：比對修改前後，自動更新逐筆同步用的修改紀錄（syncMeta，見 core/appMerge.ts）。
       * 從外部呼叫 useAppStore.setState（例如同步套用雲端合併結果）不經過這裡，修改紀錄以合併結果為準。
       */
      const setState = (partial: Partial<AppState> | ((s: AppState) => Partial<AppState>)) =>
        rawSet((s) => {
          const patch = typeof partial === 'function' ? partial(s) : partial
          const next = { ...s, ...patch }
          const syncMeta = trackChanges(s, next, Date.now(), {
            ...(weakRemovals && { weakRemoval: (k: string) => weakRemovals!.has(k) }),
          })
          // 資料沒變（例如只改了畫面狀態）時沿用原本的修改紀錄，不重建
          return syncMeta === s.syncMeta ? patch : { ...patch, syncMeta }
        })
      return {
      ...emptyAppData(),

      addEvent: (input) => {
        const id = newId()
        setState((s) => ({ events: [...s.events, { ...input, id }], ...touch() }))
        return id
      },
      addEvents: (inputs) => {
        const created = inputs.map((i) => ({ ...i, id: newId() }))
        setState((s) => ({ events: [...s.events, ...created], ...touch() }))
        return created.map((e) => e.id)
      },
      updateEvent: (id, patch) =>
        setState((s) => ({
          events: s.events.map((x) => {
            if (x.id !== id) return x
            const merged = { ...x, ...patch }
            if ('icon' in patch && !patch.icon) delete merged.icon
            if ('excludedDates' in patch && (!patch.excludedDates || patch.excludedDates.length === 0)) delete merged.excludedDates
            return merged
          }),
          ...touch(),
        })),
      editSeries: (id, occurrenceISO, draft, scope) => {
        const before = getState().events
        const original = before.find((e) => e.id === id)
        if (!original) return () => undefined
        const had = new Set(before.map((e) => e.id))
        const after = editSeriesCore(before, id, occurrenceISO, draft, scope, newId)
        const created = new Set(after.filter((e) => !had.has(e.id)).map((e) => e.id))
        setState({ events: after, ...touch() })
        return () => setState((s) => ({ events: s.events.filter((e) => !created.has(e.id)).map((e) => (e.id === id ? original : e)), ...touch() }))
      },
      endSeries: (id, occurrenceISO) => {
        const original = getState().events.find((e) => e.id === id)
        const ended = original && endSeriesBefore(original, occurrenceISO)
        if (!original || !ended) return () => undefined
        const put = (next: CalendarEvent) => setState((s) => ({ events: s.events.map((e) => (e.id === id ? next : e)), ...touch() }))
        put(ended)
        return () => put(original)
      },
      skipEventOnDate: (id, dateISO) => {
        if (!dateISO) return
        setState((s) => ({
          events: s.events.map((x) => {
            if (x.id !== id) return x
            const prev = x.excludedDates ?? []
            if (prev.includes(dateISO)) return x
            return { ...x, excludedDates: [...prev, dateISO].sort() }
          }),
          ...touch(),
        }))
      },
      unskipEventOnDate: (id, dateISO) => {
        if (!dateISO) return
        setState((s) => ({
          events: s.events.map((x) => {
            if (x.id !== id || !x.excludedDates?.includes(dateISO)) return x
            const next = x.excludedDates.filter((d) => d !== dateISO)
            if (next.length > 0) return { ...x, excludedDates: next }
            const { excludedDates: _drop, ...rest } = x
            void _drop
            return rest
          }),
          ...touch(),
        }))
      },
      updateEventsIcon: (ids, icon) => {
        if (ids.length === 0) return
        const target = new Set(ids)
        const normalized = icon?.trim() || undefined
        setState((s) => ({
          events: s.events.map((x) => {
            if (!target.has(x.id)) return x
            if (normalized === undefined) {
              if (x.icon === undefined) return x
              const { icon: _drop, ...rest } = x
              void _drop
              return rest
            }
            return x.icon === normalized ? x : { ...x, icon: normalized }
          }),
          ...touch(),
        }))
      },
      removeEvent: (id) => getState().removeEvents([id]),
      removeEvents: (ids) => {
        const drop = new Set(ids)
        const at = Date.now()
        setState((s) => ({ events: s.events.map((x) => (drop.has(x.id) && x.deletedAt === undefined ? { ...x, deletedAt: at } : x)), ...touch() }))
      },
      restoreEvents: (events) =>
        setState((s) => {
          const back = new Map(events.map((e) => [e.id, e]))
          const have = new Set(s.events.map((x) => x.id))
          const revived = s.events.map((x) => {
            if (!back.has(x.id) || x.deletedAt === undefined) return x
            const { deletedAt: _deletedAt, ...rest } = x
            void _deletedAt
            return rest
          })
          const added = events.filter((x) => !have.has(x.id)).map(({ deletedAt: _d, ...rest }) => (void _d, rest))
          return { events: [...revived, ...added], ...touch() }
        }),
      discardEvents: (ids) => {
        const drop = new Set(ids)
        setState((s) => ({ events: s.events.filter((x) => !drop.has(x.id)), ...touch() }))
      },
      purgeTrash: (now = Date.now()) => {
        const { events, tasks } = getState()
        const nextEvents = purgeExpiredEvents(events, now)
        const nextTasks = purgeExpiredDeletedTasks(tasks, now)
        if (nextEvents === events && nextTasks === tasks) return 0
        const gone = (name: string, before: readonly { id: string }[], after: readonly { id: string }[]) => {
          const left = new Set(after.map((x) => x.id))
          return before.filter((x) => !left.has(x.id)).map((x) => `${name}:${x.id}`)
        }
        weakRemovals = new Set([...gone('events', events, nextEvents), ...gone('tasks', tasks, nextTasks)])
        try {
          setState({ events: [...nextEvents], tasks: [...nextTasks], ...touch() })
        } finally {
          weakRemovals = null
        }
        return events.length - nextEvents.length + tasks.length - nextTasks.length
      },
      addPlace: (input) => setState((s) => ({ places: [{ id: newId(), ...input }, ...s.places], ...touch() })),
      updatePlace: (id, patch) =>
        setState((s) => ({ places: s.places.map((x) => (x.id === id ? { ...x, ...patch } : x)), ...touch() })),
      removePlace: (id) =>
        setState((s) => ({ places: s.places.filter((x) => x.id !== id), favorites: s.favorites.filter((f) => f !== id), ...touch() })),
      reorderPlaces: (ids) =>
        setState((s) => {
          const byId = new Map(s.places.map((p) => [p.id, p]))
          const seen = new Set<string>()
          const next: Place[] = []
          for (const id of ids) {
            const p = byId.get(id)
            if (p && !seen.has(id)) {
              next.push(p)
              seen.add(id)
            }
          }
          for (const p of s.places) if (!seen.has(p.id)) next.push(p)
          if (next.every((p, i) => p === s.places[i])) return {}
          return { places: next, ...touch() }
        }),
      setPlaceSort: (sort) =>
        setState((s) => (s.settings.placeSort === sort || (!s.settings.placeSort && sort === 'custom') ? {} : { settings: { ...s.settings, placeSort: sort }, ...touch() })),

      addReminder: (input) => setState((s) => ({ reminders: [{ id: newId(), ...input }, ...s.reminders], ...touch() })),
      updateReminder: (id, patch) =>
        setState((s) => ({ reminders: s.reminders.map((x) => (x.id === id ? { ...x, ...patch } : x)), ...touch() })),
      removeReminder: (id) => setState((s) => ({ reminders: s.reminders.filter((x) => x.id !== id), ...touch() })),

      addTask: (input) => {
        const id = newId()
        setState((s) => ({ tasks: [{ id, done: false, ...input }, ...s.tasks], ...touch() }))
        return id
      },
      updateTask: (id, patch) => {
        const now = Date.now()
        // 細項記下修改時間與刪除紀錄，兩台裝置離線同時修改時才能逐項合併（core/tasks.ts 的 stampSubtasks）
        setState((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? stampSubtasks(t, { ...t, ...patch }, now) : t)), ...touch() }))
      },
      toggleTask: (id, todayISO = toLocalISO()) => {
        const r = toggleTaskDone(getState().tasks, id, todayISO, newId)
        setState({ tasks: r.tasks, ...touch() })
        return r.created
      },
      toggleSubtask: (taskId, subtaskId) =>
        setState((s) => ({
          tasks: s.tasks.map((t) =>
            t.id === taskId && t.subtasks ? stampSubtasks(t, { ...t, subtasks: t.subtasks.map((x) => (x.id === subtaskId ? { ...x, done: !x.done } : x)) }, Date.now()) : t,
          ),
          ...touch(),
        })),
      removeTask: (id) => void getState().removeTasks([id]),
      removeTasks: (ids) => {
        const before = getState().tasks
        const after = softDeleteTasks(before, ids, Date.now())
        const n = after.filter((t, i) => t !== before[i]).length
        if (n > 0) setState({ tasks: after, ...touch() })
        return n
      },
      restoreTask: (id) => setState((s) => ({ tasks: restoreTaskList(s.tasks, [id]), ...touch() })),
      discardTask: (id) => setState((s) => ({ tasks: s.tasks.filter((t) => t.id !== id), ...touch() })),
      rescheduleOverdue: (mode, todayISO, ids = null) => {
        const before = getState().tasks
        const after = (mode === 'today' ? moveOverdueToToday : unscheduleOverdue)(before, ids, todayISO)
        if (after === before) return 0
        setState({ tasks: [...after], ...touch() })
        return after.filter((t, i) => t !== before[i]).length
      },

      addExpense: (input) => {
        const id = newId()
        setState((s) => ({ shopping: [{ ...input, id, done: false }, ...s.shopping], ...touch() }))
        return id
      },
      addExpenses: (items, submitKey) => {
        const prev = submittedBatches.get(submitKey)
        if (prev) return { ok: true, ids: prev, duplicate: true }
        const created: Expense[] = items.map((x) => ({ ...x, id: newId() }))
        // 先整批檢查再寫入：任何一筆不合格就一筆都不寫，不會出現只新增一部分的情況
        if (!validateExpenseBatch(created)) return { ok: false, error: 'invalid' }
        const ids = created.map((e) => e.id)
        submittedBatches.set(submitKey, ids)
        if (submittedBatches.size > SUBMITTED_BATCH_LIMIT) submittedBatches.delete(submittedBatches.keys().next().value!)
        // 跟單筆新增一樣放在清單最前面（日期早的排後面，畫面上仍依清單順序顯示）
        setState((s) => ({ shopping: [...[...created].reverse(), ...s.shopping], ...touch() }))
        return { ok: true, ids, duplicate: false }
      },
      updateExpense: (id, patch) =>
        setState((s) => ({ shopping: s.shopping.map((x) => (x.id === id ? { ...x, ...patch } : x)), ...touch() })),
      updateArchivedExpense: (periodStart, expenseId, patch) =>
        setState((s) => {
          const arch = s.archives.find((a) => a.start === periodStart)
          const existing = arch?.expenses.find((e) => e.id === expenseId)
          if (!arch || !existing) return {}
          const updated: Expense = { ...existing, ...patch, id: expenseId }
          const cycleDay = cycleStartDayOf(s.settings)
          const current = periodOf(toLocalISO(new Date()), cycleDay)

          // 若日期改到本期或未來：移回當期 shopping 清單
          if (!updated.date || updated.date >= current.start) {
            const nextArchives = s.archives
              .map((a) => (a.start === periodStart ? { ...a, expenses: a.expenses.filter((e) => e.id !== expenseId) } : a))
              .filter((a) => a.expenses.length > 0)
            return { shopping: [updated, ...s.shopping], archives: nextArchives, ...touch() }
          }

          const dest = periodOf(updated.date, cycleDay)
          if (dest.start === periodStart) {
            return {
              archives: s.archives.map((a) =>
                a.start === periodStart ? { ...a, expenses: a.expenses.map((e) => (e.id === expenseId ? updated : e)) } : a,
              ),
              ...touch(),
            }
          }

          // 日期改到另一個歷史週期：從原歸檔移出並併入目標週期歸檔
          const map = new Map(
            s.archives
              .map((a) => (a.start === periodStart ? { ...a, expenses: a.expenses.filter((e) => e.id !== expenseId) } : a))
              .filter((a) => a.expenses.length > 0)
              .map((a) => [a.start, a] as const),
          )
          const destArch = map.get(dest.start)
          map.set(dest.start, {
            start: dest.start,
            end: dest.end,
            archivedAt: destArch?.archivedAt ?? Date.now(),
            expenses: [...(destArch?.expenses.filter((e) => e.id !== expenseId) ?? []), updated],
          })
          return {
            archives: [...map.values()].sort((a, b) => b.start.localeCompare(a.start)),
            ...touch(),
          }
        }),
      removeArchivedExpense: (periodStart, expenseId) =>
        setState((s) => {
          const arch = s.archives.find((a) => a.start === periodStart)
          const removed = arch?.expenses.find((e) => e.id === expenseId)
          if (!arch || !removed) return {}
          const nextArchives = s.archives
            .map((a) => (a.start === periodStart ? { ...a, expenses: a.expenses.filter((e) => e.id !== expenseId) } : a))
            .filter((a) => a.expenses.length > 0)
          return {
            archives: nextArchives,
            ...(removed.recurringId ? { recurring: rollbackInstallment(s.recurring, removed) } : {}),
            ...touch(),
          }
        }),
      toggleExpense: (id) => {
        const { shopping, inventory } = getState()
        const r = toggleShoppingStock(shopping, inventory, id)
        setState({ shopping: r.shopping, inventory: r.inventory, ...touch() })
        return r.change
      },
      removeExpense: (id) =>
        setState((s) => {
          const removed = s.shopping.find((x) => x.id === id)
          return {
            shopping: s.shopping.filter((x) => x.id !== id),
            // 刪掉剛帶入的分期款時把期數退回，重新帶入才不會跳號
            ...(removed?.recurringId ? { recurring: rollbackInstallment(s.recurring, removed) } : {}),
            ...touch(),
          }
        }),
      restoreExpense: (expense, opts = {}) =>
        setState((s) => {
          const exists = s.shopping.some((x) => x.id === expense.id) || s.archives.some((a) => a.expenses.some((x) => x.id === expense.id))
          if (exists) return {}
          // 刪除時退回了分期期數：還原成刪除前的範本期數與完成狀態（範本已被刪掉就不處理）
          const snap = opts.recurring
          const recurring =
            expense.recurringId && snap && snap.id === expense.recurringId
              ? s.recurring.map((r) => (r.id === snap.id ? { ...r, ...(snap.installments && { installments: snap.installments }), done: snap.done } : r))
              : s.recurring
          const start = opts.archivedPeriodStart
          if (!start) return { shopping: [expense, ...s.shopping], recurring, ...touch() }
          const arch = s.archives.find((a) => a.start === start)
          const archives = arch
            ? s.archives.map((a) => (a.start === start ? { ...a, expenses: [...a.expenses, expense] } : a))
            : [...s.archives, { ...periodOf(expense.date || start, cycleStartDayOf(s.settings)), start, archivedAt: Date.now(), expenses: [expense] }].sort((a, b) => b.start.localeCompare(a.start))
          return { archives, recurring, ...touch() }
        }),

      updateExpenses: (ids, patch) => {
        const set = new Set(ids)
        setState((s) => ({ shopping: s.shopping.map((x) => (set.has(x.id) ? { ...x, ...patch } : x)), ...touch() }))
      },
      removeExpenses: (ids) => {
        const set = new Set(ids)
        setState((s) => {
          const removed = s.shopping.filter((x) => set.has(x.id))
          return { shopping: s.shopping.filter((x) => !set.has(x.id)), recurring: rollbackInstallments(s.recurring, removed), ...touch() }
        })
      },

      addRecurring: (input) => {
        const id = newId()
        setState((s) => ({ recurring: [...s.recurring, { id, ...input }], ...touch() }))
        return id
      },
      updateRecurring: (id, patch) =>
        setState((s) => ({ recurring: s.recurring.map((x) => (x.id === id ? { ...x, ...patch } : x)), ...touch() })),
      removeRecurring: (id) => setState((s) => ({ recurring: s.recurring.filter((x) => x.id !== id), ...touch() })),
      importRecurring: (picks, todayISO) => {
        const { recurring, shopping, archives } = getState()
        const period = periodOf(todayISO, cycleStartDayOf(getState().settings))
        const r = buildImports(recurring, picks, period, importedKeys(shopping, archives))
        if (r.expenses.length === 0) return { count: 0, completed: [], later: 0 }
        setState((s) => ({ shopping: [...r.expenses, ...s.shopping], recurring: r.templates, ...touch() }))
        return { count: r.expenses.length, completed: r.completed.map((x) => x.name), later: r.expenses.filter((e) => e.date > period.end).length }
      },

      addSubscription: (input) =>
        setState((s) => ({ subscriptions: [{ id: newId(), ...input }, ...s.subscriptions], subscriptionsSeeded: true, ...touch() })),
      updateSubscription: (id, patch) =>
        setState((s) => ({ subscriptions: s.subscriptions.map((x) => (x.id === id ? { ...x, ...patch } : x)), ...touch() })),
      removeSubscription: (id) => setState((s) => ({ subscriptions: s.subscriptions.filter((x) => x.id !== id), ...touch() })),
      recordSubscriptionExpense: (subId, chargeDate) => {
        const { subscriptions, shopping, archives } = getState()
        const sub = subscriptions.find((x) => x.id === subId)
        if (!sub || !chargeDate || isSubscriptionLogged(subId, chargeDate, shopping, archives)) return null
        const created: Expense = { id: newId(), ...subscriptionToExpense(sub, chargeDate) }
        setState((s) => ({ shopping: [created, ...s.shopping], ...touch() }))
        return created
      },

      addInventory: (input) =>
        setState((s) => ({ inventory: [{ id: newId(), ...input }, ...s.inventory], inventorySeeded: true, ...touch() })),
      updateInventory: (id, patch) =>
        setState((s) => ({ inventory: s.inventory.map((x) => (x.id === id ? { ...x, ...patch } : x)), ...touch() })),
      removeInventory: (id) => setState((s) => ({ inventory: s.inventory.filter((x) => x.id !== id), ...touch() })),
      adjustStock: (id, delta) =>
        setState((s) => ({ inventory: s.inventory.map((x) => (x.id !== id ? x : delta > 0 ? restocked(x, delta) : { ...x, stock: Math.max(0, x.stock + delta) })), ...touch() })),
      markReplaced: (id, todayISO) => {
        const item = getState().inventory.find((x) => x.id === id)
        if (!item) return undefined
        const syncOpened = item.paoMonths > 0
        const used = Math.min(1, item.stock)
        setState((s) => ({
          inventory: s.inventory.map((x) => (x.id === id ? { ...x, lastReplaced: todayISO, stock: x.stock - used, ...(syncOpened && { openedDate: todayISO }) } : x)),
          ...touch(),
        }))
        const prev = { lastReplaced: item.lastReplaced, openedDate: item.openedDate, stock: item.stock }
        return { used, prev, ...(syncOpened && { prevOpenedDate: item.openedDate }) }
      },
      addInventoryToShopping: (id, todayISO, time) => {
        const { inventory, shopping, settings } = getState()
        const r = addToShoppingList({ shopping, inventory }, id, { id: newId(), todayISO, time, currency: settings.currency || DEFAULT_CURRENCY })
        if (!r.created || !r.expense) return 0
        setState({ shopping: r.state.shopping, inventory: r.state.inventory, ...touch() })
        return r.expense.quantity ?? 1
      },
      completeShoppingItem: (id, todayISO) => {
        const { inventory, shopping } = getState()
        const r = completeShopping({ shopping, inventory }, id, todayISO)
        if (!r.followUp) return undefined
        setState({ shopping: r.state.shopping, ...touch() })
        return r.followUp
      },
      recordExpenseAndRestock: (id, amount, restock, todayISO, time, expiry) => {
        const { inventory, shopping } = getState()
        const r = recordAndRestock({ shopping, inventory }, id, { amount, restock, todayISO, time, expiry })
        if (r.recorded) setState({ shopping: r.state.shopping, inventory: r.state.inventory, ...touch() })
        return { recorded: r.recorded, restocked: r.restocked }
      },
      restockOnly: (id, expiry) => {
        const { inventory, shopping } = getState()
        const r = restockOnlyCore({ shopping, inventory }, id, expiry)
        if (r.restocked > 0) setState({ shopping: r.state.shopping, inventory: r.state.inventory, ...touch() })
        return r.restocked
      },
      restockFromShopping: (id) => {
        const { inventory, shopping } = getState()
        const item = inventory.find((x) => x.id === id)
        const linked = item?.shoppingId ? shopping.find((e) => e.id === item.shoppingId) : undefined
        if (!item || !linked) return 0
        const qty = linked.quantity && linked.quantity > 0 ? linked.quantity : 1
        // 舊資料（自動入庫之前就打勾的）才會走到這裡；記下入庫記號，之後取消打勾才扣得回來、也不會再入庫一次
        if (linked.stockedItemId) return 0
        setState((s) => ({
          inventory: s.inventory.map((x) => (x.id === id ? { ...restocked(x, qty), shoppingId: undefined } : x)),
          shopping: s.shopping.map((e) => (e.id === linked.id ? { ...e, stockedItemId: id, stockedQty: qty } : e)),
          ...touch(),
        }))
        return qty
      },
      addInvCategory: (name) => {
        const id = `c_${newId()}`
        setState((s) => ({ invCats: addCustomCat(s.invCats, name, id), ...touch() }))
        return id
      },
      removeInvCategory: (id) => {
        const { invCats, inventory } = getState()
        if (!invCats.custom.some((c) => c.id === id)) return 0
        const r = removeCustomCat(invCats, inventory, id)
        setState({ invCats: r.invCats, inventory: r.inventory, ...touch() })
        return r.moved
      },
      setInvCatOrder: (keys) => setState((s) => ({ invCats: { ...s.invCats, order: keys ?? [] }, ...touch() })),

      importHolidays: (file, years) => {
        const { sets, ...result } = importSets(getState().holidays, file, years, Date.now())
        if (result.added.length || result.updated.length) setState({ holidays: sets, ...touch() })
        return result
      },
      clearHolidays: (country) => setState((s) => ({ holidays: clearCountry(s.holidays, country), ...touch() })),
      setDayOrder: (date, ids) =>
        setState((s) => ({ dayOrders: [...s.dayOrders.filter((o) => o.date !== date), { date, ids: [...ids] }], ...touch() })),
      clearDayOrder: (date) =>
        setState((s) => (s.dayOrders.some((o) => o.date === date) ? { dayOrders: s.dayOrders.filter((o) => o.date !== date), ...touch() } : s)),
      setDiary: (date, text) => {
        const before = getState().diary
        const diary = writeDiary(before, date, text)
        if (diary !== before) setState({ diary: [...diary], ...touch() })
      },
      setHolidayCountry: (holidayCountry) => setState((s) => ({ settings: { ...s.settings, holidayCountry }, ...touch() })),

      setFontSize: (fontSize) => setState((s) => ({ settings: { ...s.settings, fontSize }, ...touch() })),
      setCurrency: (currency) => setState((s) => ({ settings: { ...s.settings, currency }, ...touch() })),
      setCycleStartDay: (day) =>
        setState((s) => {
          const next = normalizeCycleDay(day)
          if (next === cycleStartDayOf(s.settings)) return {}
          const { cycleStartDay: _prev, ...base } = s.settings
          void _prev
          return { settings: next === DEFAULT_CYCLE_START_DAY ? base : { ...base, cycleStartDay: next }, ...touch() }
        }),
      setMonthlyBudget: (budget) =>
        setState((s) => {
          const { monthlyBudget: _prev, ...base } = s.settings
          void _prev
          if (budget === null) return s.settings.monthlyBudget === undefined ? {} : { settings: base, ...touch() }
          const next = normalizeMonthlyBudget(budget)
          if (s.settings.monthlyBudget === next || (s.settings.monthlyBudget === undefined && next === DEFAULT_BUDGET)) return {}
          return { settings: next === DEFAULT_BUDGET ? base : { ...base, monthlyBudget: next }, ...touch() }
        }),
      setBudgetOnlyPaid: (onlyPaid) =>
        setState((s) => {
          if (Boolean(s.settings.budgetOnlyPaid) === onlyPaid) return {}
          const { budgetOnlyPaid: _prev, ...base } = s.settings
          void _prev
          return { settings: onlyPaid ? { ...base, budgetOnlyPaid: true } : base, ...touch() }
        }),
      setPlaceSearchOnline: (online) =>
        setState((s) => {
          const current = s.settings.placeSearchOnline !== false
          if (current === online) return {}
          const { placeSearchOnline: _prev, ...base } = s.settings
          void _prev
          return { settings: online ? base : { ...base, placeSearchOnline: false }, ...touch() }
        }),
      setHolidayBars: (on) =>
        setState((s) => {
          if ((s.settings.holidayBars !== false) === on) return {}
          const { holidayBars: _prev, ...base } = s.settings
          void _prev
          return { settings: on ? base : { ...base, holidayBars: false }, ...touch() }
        }),
      setRhythm: (rhythm) =>
        setState((s) => {
          const { rhythm: _prev, ...base } = s.settings
          void _prev
          return { settings: rhythm ? { ...base, rhythm } : base, ...touch() }
        }),
      setBusyPeriods: (periods) =>
        setState((s) => {
          const { workHours: _prev, busyPeriods: _old, ...base } = s.settings
          void _prev
          void _old
          return { settings: periods.length ? { ...base, busyPeriods: periods.slice(0, MAX_BUSY_PERIODS) } : base, ...touch() }
        }),
      setPay: (pay) =>
        setState((s) => {
          const { pay: _prev, ...base } = s.settings
          void _prev
          return { settings: pay ? { ...base, pay } : base, ...touch() }
        }),
      setBabies: (babies) =>
        setState((s) => {
          const { babies: _prev, ...base } = s.settings
          void _prev
          return { settings: babies.length ? { ...base, babies: babies.slice(0, MAX_BABIES) } : base, ...touch() }
        }),
      setNavOrder: (section, keys) =>
        setState((s) => {
          const { [section]: _old, ...rest } = s.settings.navOrder ?? {}
          void _old
          const navOrder = keys ? { ...rest, [section]: keys } : rest
          const { navOrder: _prev, ...base } = s.settings
          void _prev
          return { settings: Object.keys(navOrder).length ? { ...base, navOrder } : base, ...touch() }
        }),

      archiveShopping: (mode, todayISO) => {
        const { shopping, archives } = getState()
        const r = (mode === 'ended' ? archiveEnded : archiveCurrent)(shopping, archives, todayISO, Date.now(), cycleStartDayOf(getState().settings))
        if (r.count === 0) return 0
        setState({ shopping: r.shopping, archives: r.archives, ...touch() })
        return r.count
      },
      restoreArchive: (start) => {
        const { shopping, archives } = getState()
        const r = restoreArchiveData(shopping, archives, start)
        setState({ shopping: r.shopping, archives: r.archives, ...touch() })
      },

      importInvoices: (payload, todayISO = toLocalISO()) => {
        const { shopping, archives, settings } = getState()
        const r = applyInvoiceImport(shopping, archives, payload, { todayISO, cycleStartDay: cycleStartDayOf(settings), now: Date.now(), newId })
        const changed = r.summary.added + r.summary.attached + r.summary.voided > 0
        if (changed) setState({ shopping: r.shopping, archives: r.archives, ...touch() })
        let undone = false
        const undo = () => {
          if (!changed || undone) return
          undone = true
          setState((s) => ({ ...revertInvoiceImport(s.shopping, s.archives, r.undo), ...touch() }))
        }
        return { ...r.summary, undo }
      },

      importData: (raw) => setState(migrate(raw)),
      exportData: () => {
        const { schemaVersion, settings, events, tasks, shopping, places, favorites, reminders, archives, subscriptions, subscriptionsSeeded, inventory, inventorySeeded, invCats, recurring, holidays, dayOrders, diary, updatedAt, syncMeta } = getState()
        return { schemaVersion, settings, events, tasks, shopping, places, favorites, reminders, archives, subscriptions, subscriptionsSeeded, inventory, inventorySeeded, invCats, recurring, holidays, dayOrders, diary, updatedAt, ...(syncMeta && { syncMeta }) }
      },
    }
    },
    {
      name: 'acacia-next',
      // 寫入前先跟本機儲存裡的最新資料逐筆合併：同時開好幾個視窗時，不會互相把對方的修改蓋掉（見 store/crossWindow.ts）
      storage: createJSONStorage(() => mergingStorage, {
        reviver: (key, value) => (isDangerousKey(key) ? undefined : value),
      }),
      partialize: (s) => s.exportData(),
      // 舊版存的 settings 沒有新欄位（例如 currency），合併時補上預設值，不讓整個 settings 被蓋掉
      // 各清單的數值與選用欄位格式壞掉時保守修復（見 core/sanitize.ts），其他欄位原樣保留
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState>
        return {
          ...current,
          ...p,
          ...(p.events && { events: sanitizeEvents(p.events) }),
          ...(p.tasks && { tasks: sanitizeTasks(p.tasks) }),
          ...(p.shopping && { shopping: sanitizeShopping(p.shopping) }),
          ...(p.archives && { archives: sanitizeArchives(p.archives) }),
          ...(p.inventory && { inventory: withoutSamples({ subscriptions: [], inventory: sanitizeInventory(p.inventory) }).inventory }),
          ...(p.subscriptions && { subscriptions: withoutSamples({ subscriptions: sanitizeSubscriptions(p.subscriptions), inventory: [] }).subscriptions }),
          ...(p.places && { places: sanitizePlaces(p.places) }),
          ...(p.reminders && { reminders: sanitizeReminders(p.reminders) }),
          ...(p.dayOrders && { dayOrders: sanitizeDayOrders(p.dayOrders) }),
          ...(p.diary && { diary: sanitizeDiary(p.diary) }),
          settings: sanitizeSettings({ ...current.settings, ...p.settings }),
        }
      },
      version: 2,
    },
  ),
)

// 跨視窗合併：讓 crossWindow 讀取與套用這個視窗記憶體裡的資料（套用時不經過修改紀錄，以合併結果為準）
bindMemory({
  get: () => useAppStore.getState().exportData(),
  apply: (data) => useAppStore.setState(data),
})

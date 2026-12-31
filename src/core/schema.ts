import { isValidEventIcon } from './eventIcons'
import { z } from 'zod'
import { EXPENSE_CATEGORIES, PLACE_CATEGORY_KEYS } from './categories'
import { PLACE_SORTS } from './placeSort'

/**
 * 關閉 Zod 的 JIT（動態產生驗證程式）：Zod 預設會試著執行 Function('') 判斷能不能用，
 * 在網站的內容安全政策（CSP，禁止 unsafe-eval）下這個試探會在 Console 留下違規紀錄。
 * 資料量不大，不用 JIT 的速度差異感受不到。必須在任何 parse 之前設定，所以放在 schema 模組最上面。
 */
z.config({ jitless: true })

export const SCHEMA_VERSION = 2

const id = z.string().min(1)
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal(''))
const hhmm = z.string().regex(/^\d{2}:\d{2}$/).or(z.literal(''))
const color = z.string().optional()
/** 每週重複的星期清單：格式不對時當作沒有（跟開始日同一天） */
const weekDaysField = z.array(z.number().int().min(0).max(6)).min(1).max(7).optional().catch(undefined)
/** 跟下面的 DEFAULT_CURRENCY 相同；範本 schema 定義在前面，先用這個常數 */
const DEFAULT_CURRENCY_CODE = 'TWD'

/** 行程的重複週期：none 等同沒設定（單次行程） */
export const EVENT_RECURRENCES = ['none', 'daily', 'weekly', 'monthly', 'yearly'] as const
export type EventRecurrence = (typeof EVENT_RECURRENCES)[number]

export const eventSchema = z.object({
  id,
  title: z.string(),
  dateISO: isoDate,
  /**
   * 跨日行程的結束日（例如大夜班、家庭旅遊）；沒有或空字串表示同一天（舊資料不用遷移）。
   * end 是這一天的結束時間；跨午夜的行程 end 會早於 start（見 core/span.ts）。
   */
  endDateISO: isoDate.or(z.literal('')).optional().catch(undefined),
  start: hhmm,
  end: hhmm,
  note: z.string().default(''),
  titleColor: color,
  bgColor: color,
  /** 手動選的圖示（內建圖示 key、Lucide 圖示名稱、自訂 Emoji，或 'none' 代表無圖示）；不認得的值回退為自動判斷 */
  icon: z.string().trim().refine(isValidEventIcon).optional().catch(undefined),
  /** 重複週期（每天／每週／每月／每年）；舊資料沒有時當作單次行程 */
  recurrence: z.enum(EVENT_RECURRENCES).optional().catch(undefined),
  /** 每週重複時在哪幾天（0 = 星期日 … 6 = 星期六，見 core/weekDays.ts）；沒有時跟開始日同一天 */
  weekDays: weekDaysField,
  /** 開始前幾分鐘提醒（0 = 準時，最多 1440 = 一天前，見 core/eventReminders.ts）；沒有表示不提醒 */
  remindMinutes: z.number().int().min(0).max(1440).optional().catch(undefined),
  /** 週期重複行程單次請假／略過的日期（YYYY-MM-DD）；舊資料沒有時視為無略過日期 */
  excludedDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional().catch(undefined),
  /**
   * 重複行程的結束日（最後一期最晚在這一天開始）；沒有表示一直重複。早於 dateISO 時忽略（見 core/span.ts）。
   * 「這次和之後都改」會讓原本的系列停在前一天，過去的紀錄才不會跟著變
   */
  untilISO: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  /** 上班班次：薪水設定的上班時間來源是「行事曆標記的班次」時，只算有這個標記的行程（見 core/pay.ts） */
  shift: z.boolean().optional().catch(undefined),
  /** 在行事曆當天清單置頂（重複行程每天都置頂）；舊資料沒有時視為未置頂 */
  pinned: z.boolean().optional().catch(undefined),
  /**
   * 移到「最近刪除」的時間（毫秒）；沒有這個欄位表示正常的行程（舊資料不用遷移）。
   * 30 天後自動永久刪除（見 core/trash.ts）。格式壞掉時當作沒有刪除，不讓整份資料讀取失敗。
   */
  deletedAt: z.number().int().nonnegative().optional().catch(undefined),
})

/** 待辦的重複週期：none 等同沒設定 */
export const TASK_RECURRENCES = ['none', 'daily', 'weekly', 'monthly', 'yearly'] as const
export type TaskRecurrence = (typeof TASK_RECURRENCES)[number]
/** 預估時長的上限（分鐘）：一整天 */
export const TASK_DURATION_MAX = 24 * 60

/** 待辦的細項（子任務清單） */
export const subtaskSchema = z.object({
  id,
  title: z.string(),
  done: z.boolean().default(false),
  /**
   * 這個細項最後修改的時間（毫秒）。兩台裝置離線時同時改了同一筆待辦，合併時細項逐項取較新的（見 core/appMerge.ts）。
   * 舊資料沒有這個欄位，當作 0。
   */
  t: z.number().int().nonnegative().optional().catch(undefined),
})

/**
 * 待辦（緩緩）。新增的欄位全部是選填：舊資料沒有這些欄位不用遷移，
 * 格式壞掉時當作沒有（.catch），不讓整份資料讀取失敗。
 */
export const taskSchema = z.object({
  id,
  title: z.string(),
  loc: z.string().default(''),
  /** 備註（選填，可貼繳費網址、診所電話、單號等）；舊資料沒有時視為無備註 */
  note: z.string().optional().catch(undefined),
  date: isoDate.default(''),
  time: hhmm.default(''),
  done: z.boolean().default(false),
  titleColor: color,
  bgColor: color,
  /** 預估時長（分鐘）。有日期與時間、但沒有時長的待辦，今天頁以 30 分鐘計算（見 core/tasks.ts） */
  durationMinutes: z.number().int().min(1).max(TASK_DURATION_MAX).optional().catch(undefined),
  /** 細項清單；卡片上顯示「✓ 2/4」 */
  subtasks: z.array(subtaskSchema).optional().catch(undefined),
  /** 重複週期（每天／每週／每月／每年；平日、週末存成每週加 weekDays）：完成時自動建立下一期 */
  recurrence: z.enum(TASK_RECURRENCES).optional().catch(undefined),
  /** 每週重複時在哪幾天（同行程的 weekDays）；沒有時跟原本的日期同一天 */
  weekDays: weekDaysField,
  /**
   * 刪掉的細項 id（最多保留最近 100 個）。合併兩台裝置的細項時，用來分辨「對方刪掉了」與「這邊新增的」，
   * 刪掉的細項不會因為另一台裝置還留著而復活。
   */
  removedSubtasks: z.array(z.string()).optional().catch(undefined),
  /** 完成後自動建立的下一期待辦 id：取消再勾選時不會重複建立 */
  nextId: z.string().optional().catch(undefined),
  /** 勾選完成的時間（毫秒）；取消勾選時清掉。沒有日期的緩緩靠它知道是哪一天完成的（行事曆回顧用），舊資料沒有這個欄位 */
  doneAt: z.number().int().nonnegative().optional().catch(undefined),
  /**
   * 移到回收桶的時間（毫秒，跟行程的 deletedAt 相同格式）；沒有表示正常的待辦。
   * 30 天後自動永久刪除（見 core/tasks.ts 的 purgeExpiredDeletedTasks）
   */
  deletedAt: z.number().int().nonnegative().optional().catch(undefined),
})

export const expenseSchema = z.object({
  id,
  title: z.string(),
  amt: z.number().default(0),
  store: z.string().default(''),
  /** 內建類別代碼 */
  cat: z.enum(EXPENSE_CATEGORIES).default('other'),
  /** cat 為 other 時，使用者自訂的類別名稱（不翻譯） */
  customCat: z.string().optional(),
  /** 數量與單價（選填）。amt 永遠是總金額，舊資料沒有這兩個欄位 */
  quantity: z.number().optional(),
  unitPrice: z.number().optional(),
  /**
   * 這一筆的貨幣：三碼 ISO 幣別（TWD、USD…）或使用者自訂的幣別符號（฿、RM、點…）。
   * 舊資料沒有這個欄位，顯示與統計時當作設定頁的預設貨幣（跟加這個欄位之前的畫面一模一樣）。
   */
  currency: z.string().trim().min(1).max(8).optional(),
  date: isoDate.default(''),
  time: hhmm.default(''),
  done: z.boolean().default(false),
  titleColor: color,
  bgColor: color,
  /** 備註（選填）。從固定支出批次帶入時可以填，例如「本期含漫遊費」 */
  note: z.string().optional(),
  /**
   * 付款方式（選填，自由輸入，例如「信用卡」「LINE Pay」「現金」）。舊資料沒有這個欄位，畫面上當作未填；
   * 格式壞掉時當作沒有，不讓整份資料讀取失敗。多日新增時每一筆各自存一份，之後可以單獨修改
   */
  payment: z.string().optional().catch(undefined),
  /** 從哪一個固定支出範本帶入；手動新增的記帳沒有 */
  recurringId: z.string().optional(),
  /** 帶入的是哪一期（週期開始日）。「範本 id＋週期」用來判斷本期是否已加入，避免重複 */
  recurringPeriod: isoDate.optional(),
  /** 分期款帶入時是第幾期，刪掉這一筆時用來退回範本的期數 */
  installment: z.number().int().min(1).optional(),
  /** 從哪一個訂閱服務一鍵入帳（搭配 date 避免同一次扣款重複記進記帳簿） */
  subscriptionId: z.string().optional(),
  /**
   * 打勾（買到）時自動補進哪一個庫存用品、補了多少。用來避免重複入庫：
   * 有這兩個欄位就代表這一筆已經入庫過；取消打勾時依此扣回並清掉。舊資料沒有這兩個欄位
   */
  stockedItemId: z.string().optional(),
  stockedQty: z.number().optional(),
  /**
   * 電子發票號碼（兩碼大寫英文＋八碼數字，例如 AB12345678），從電子發票 CSV 匯入時寫入，用來避免重複匯入與作廢沖銷。
   * 舊資料沒有這個欄位；格式不對時當作沒有。載具號碼與商店統編一律不存。
   */
  invoiceNo: z.string().regex(/^[A-Z]{2}\d{8}$/).optional().catch(undefined),
  /**
   * 從哪一個庫存用品加入購物清單（單向備查，見 core/shoppingBridge.ts）。用品被刪掉不影響這一筆；
   * 舊資料沒有這個欄位，連動時改用庫存的 shoppingId 或同名比對。格式壞掉時當作沒有
   */
  sourceInventoryId: z.string().min(1).optional().catch(undefined),
  /**
   * 透過打勾後的「順便記一筆」確認金額的時間（毫秒）。有這個欄位就代表這一筆已經記過帳，
   * 再按一次記帳不會重複寫入；取消打勾也不會清掉，帳目金額保留在記帳簿。舊資料沒有這個欄位
   */
  loggedAt: z.number().int().nonnegative().optional().catch(undefined),
  /**
   * 幫誰代購／代墊（選填，自由輸入，例如「小惠姊」）。填了就代表這筆錢之後要跟對方收回，清單上顯示「待轉帳」；
   * 舊資料沒有這個欄位。格式壞掉時當作沒有，不讓整份資料讀取失敗
   */
  owedBy: z.string().trim().min(1).max(40).optional().catch(undefined),
  /** 代購／代墊的錢已經收回（已結清）。只有 owedBy 有值時才有意義；舊資料沒有這個欄位 */
  owedSettled: z.boolean().optional().catch(undefined),
})

/**
 * 週期固定支出範本：每期都要付的款項（手機月費、信用卡分期、貸款、管理費、保險月繳…）。
 * 範本本身不算支出，在「新增記帳」的「固定週期」分頁存檔時，或之後在記帳簿的「固定支出」帶入，才會寫成記帳。
 */
/** 固定支出的扣款頻率（順序就是表單選單的順序） */
export const RECURRING_FREQS = ['weekly', 'biweekly', 'monthly', 'bimonthly', 'quarterly', 'semiannual', 'yearly'] as const
export type RecurringFreq = (typeof RECURRING_FREQS)[number]

export const recurringSchema = z.object({
  id,
  name: z.string(),
  cat: z.enum(EXPENSE_CATEGORIES).default('other'),
  customCat: z.string().optional(),
  amount: z.number().min(0).default(0),
  /** 跟記帳一樣：三碼 ISO 幣別或自訂符號 */
  currency: z.string().trim().min(1).max(8).default(DEFAULT_CURRENCY_CODE),
  /** 每月扣款／入帳日（1–31）。小於 10 的日期落在週期的下個月；該月沒有那一天時用月底 */
  day: z.number().int().min(1).max(31).default(10),
  /**
   * 扣款頻率：每週、隔週、每月、每兩個月、每季、每半年、每年。舊資料沒有這個欄位時是每月（用 day）；
   * 值壞掉時也當每月，不會讓整份資料讀不進來
   */
  freq: z.enum(RECURRING_FREQS).default('monthly').catch('monthly'),
  /**
   * 首次扣款日（YYYY-MM-DD），每月以外的頻率從這天起重複：每週／隔週是同一個星期幾，以月計算的是同一天（該月沒有那天時用月底）。
   * 每月不用這個欄位；格式壞掉時忽略（當作每月用 day 計算）
   */
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  note: z.string().default(''),
  /**
   * 舊欄位：批次加入時一次從本期起連續產生幾個月（1–12）。舊資料沒有這個欄位時當 1。
   * 現在改用 batchCount（次數）；這裡仍存 min(次數, 12)，讓還沒更新的舊版 App 讀得進來
   */
  batchMonths: z.number().int().min(1).max(12).default(1).catch(1),
  /** 批次加入時一次從本期起加幾次扣款（上限依頻率，見 BATCH_COUNT_MAX）。沒有時沿用 batchMonths */
  batchCount: z.number().int().min(1).max(52).optional().catch(undefined),
  /**
   * 分期（選填）：total 總期數、next 下一次帶入是第幾期（＝已付到第幾期＋1）。
   * 表單上顯示的是「已付到第幾期」(next − 1)，儲存仍用 next，舊資料不用轉換。
   * 帶入後 next 加 1，超過 total 就自動標記完成
   */
  installments: z.object({ total: z.number().int().min(1), next: z.number().int().min(1) }).optional(),
  /** 已完成（分期繳清或不再扣款）：不會出現在批次帶入清單 */
  done: z.boolean().default(false),
  /** 卡片背景色與文字顏色（選填，沒有就用分類配色）；批次帶入的記帳也會沿用 */
  titleColor: color,
  bgColor: color,
})

export const placeSchema = z.object({
  id,
  name: z.string(),
  cat: z.enum(PLACE_CATEGORY_KEYS as [string, ...string[]]).default('other'),
  address: z.string().default(''),
  hours: z.string().default(''),
  note: z.string().default(''),
  url: z.string().default(''),
  bgColor: color,
  /** 卡片文字顏色（選填，舊資料沒有就是預設樣式） */
  titleColor: color,
  /**
   * 座標（選填），給「依距離排序」用。來源：使用者在地點表單貼上的座標或地圖連結，
   * 或地點搜尋結果有附座標時一起帶入。舊資料沒有這兩個欄位，會試著從 url 抓，抓不到就當距離未知
   */
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
})

export const FONT_SIZES = ['sm', 'md', 'lg', 'xl'] as const
export type FontSize = (typeof FONT_SIZES)[number]
/** 文字縮放倍率，對應 CSS 變數 --fs */
export const FONT_SCALE: Record<FontSize, number> = { sm: 0.9, md: 1, lg: 1.15, xl: 1.3 }

/** 設定頁「預設貨幣」提供的幣別（第一個是預設值）；資料本身接受任何三碼 ISO 幣別 */
export const CURRENCIES = ['TWD', 'USD', 'JPY', 'EUR', 'CNY', 'HKD', 'KRW', 'GBP'] as const
export const DEFAULT_CURRENCY = 'TWD'
const currencyCode = z.string().regex(/^[A-Z]{3}$/)

/** 自訂固定時段最多幾組 */
export const MAX_BUSY_PERIODS = 3
/** 自訂固定時段名稱的長度上限 */
export const BUSY_PERIOD_NAME_MAX = 20
const strictHHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)

/**
 * 一組自訂固定時段：名稱可以留白（畫面上會顯示預設名稱），沒選任何星期時不會生效。
 * - start／end：這幾天的固定忙碌時段（選填，要嘛兩個都有且開始早於結束，要嘛都沒有）
 * - wake／sleep：這幾天自己的起床與就寢時間（選填，要嘛兩個都有且不相同，要嘛都沒有；沒有時沿用平常的作息）
 */
export const busyPeriodSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().catch('').transform((v) => v.slice(0, BUSY_PERIOD_NAME_MAX)),
    enabled: z.boolean().catch(true),
    days: z
      .array(z.number().int().min(0).max(6))
      .catch([])
      .transform((d) => [...new Set(d)].sort((a, b) => a - b)),
    start: strictHHMM.optional(),
    end: strictHHMM.optional(),
    wake: strictHHMM.optional(),
    sleep: strictHHMM.optional(),
  })
  // 結束時間早於開始時間代表跨過午夜（例如大夜班 22:00–06:00），延續到隔天；開始等於結束不算
  .refine((p) => (p.start === undefined && p.end === undefined) || (!!p.start && !!p.end && p.start !== p.end))
  .refine((p) => (p.wake === undefined && p.sleep === undefined) || (!!p.wake && !!p.sleep && p.wake !== p.sleep))

/** 薪水金額（月薪或時薪）的上限 */
export const PAY_AMOUNT_MAX = 1_000_000_000
/** 每班不計薪的休息時間上限（分鐘） */
export const PAY_BREAK_MAX = 600

/**
 * 薪水累積的設定（今天頁「本月已經賺到」，計算見 core/pay.ts）。沒有這個欄位代表沒開啟。
 * - type：monthly 月薪｜hourly 時薪
 * - accrual（只有月薪用）：month 整個月每分鐘累積｜work 只在上班時間累積
 * - source（時薪，或月薪的 work）：上班時間看哪裡。periods 固定時段（periodIds 指定哪幾組）｜events 行事曆標記的班次
 * - breakMinutes（只有時薪用）：每班扣掉不計薪的休息時間
 */
export const paySchema = z.object({
  type: z.enum(['monthly', 'hourly']),
  amount: z.number().min(0).max(PAY_AMOUNT_MAX),
  accrual: z.enum(['month', 'work']).default('month'),
  source: z.enum(['periods', 'events']).default('periods'),
  periodIds: z.array(z.string()).default([]),
  breakMinutes: z.number().int().min(0).max(PAY_BREAK_MAX).default(0),
})

/** 寶寶最多幾位、稱呼的長度上限 */
export const MAX_BABIES = 5
export const BABY_NAME_MAX = 20

/** 今天頁「寶寶月齡」的一位：稱呼與生日（月齡計算見 core/babyAge.ts） */
export const babySchema = z.object({
  id: z.string().min(1),
  name: z.string().catch('').transform((v) => v.slice(0, BABY_NAME_MAX)),
  birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

export const settingsSchema = z.object({
  fontSize: z.enum(FONT_SIZES).default('md'),
  /** 預設貨幣：記帳金額的顯示幣別，也是新增訂閱時預先帶入的幣別。不做匯率換算 */
  currency: currencyCode.default(DEFAULT_CURRENCY),
  /**
   * 側邊欄各區塊的自訂順序：{ 區塊名稱: 項目 key 陣列 }，例如 { collect: ['inventory', 'shopping', …] }。
   * 沒有時用預設順序；讀取時會忽略已移除的項目、補上新項目（見 core/navOrder.ts）
   */
  navOrder: z.record(z.string(), z.array(z.string())).optional(),
  /** 匯入國定假日時選的國家（ISO 3166 兩碼，例如 TW、JP）。沒有時依瀏覽器時區與語言推測，不會用到位置 */
  holidayCountry: z.string().regex(/^[A-Z]{2}$/).optional(),
  /**
   * 最愛地點的排序方式（自訂／種類／距離／今日營業）。沒有時是自訂順序。
   * 自訂順序本身就是 places 陣列的順序，不另外存。
   * 不認得的值（例如之後新版加的排序方式同步回舊版）當作沒設定，不讓整份資料讀取失敗
   */
  placeSort: z.enum(PLACE_SORTS).optional().catch(undefined),
  /**
   * 每月記帳結算起始日（1–31）：週期是每月這一天到下個月這一天的前一天，月份沒有這一天時從月底開始。
   * 沒有時用預設的 10 日（加這個設定之前的固定規則），讀取一律經過 core/expenses.ts 的 normalizeCycleDay。
   * 格式壞掉（不是整數、小於 1 或大於 31）時當作沒設定，不讓整份資料讀取失敗；同步時跟其他設定一樣逐欄位取較新的
   */
  cycleStartDay: z.number().int().min(1).max(31).optional().catch(undefined),
  /**
   * 每月記帳預算金額（預設貨幣）：
   * - undefined：未設定，沿用預設的 20,000
   * - 0：使用者選擇「不顯示預算進度條」
   * - 正數：使用者自訂的每期預算上限
   */
  monthlyBudget: z.number().min(0).max(1_000_000_000).optional().catch(undefined),
  /** 為 true 時，預算進度條只計算已打勾（已購／已結清）的項目，未打勾的待買預估不計入預算進度 */
  budgetOnlyPaid: z.boolean().optional().catch(undefined),
  /** 最愛地點新增表單是否啟用線上關鍵字搜尋（未設定預設為 true；設為 false 時僅使用本機解析地圖網址／座標與手動填寫，不發送任何地點搜尋請求） */
  placeSearchOnline: z.boolean().optional().catch(undefined),
  /** 月曆是否把國定假日的連假（含相鄰週末）畫成連續橫條（未設定預設為 true；false 時每天各顯示一個假日標籤，見 core/holidayRuns.ts） */
  holidayBars: z.boolean().optional().catch(undefined),
  /**
   * 今天頁「節奏」的起床與就寢時間（24 小時制 "HH:mm"）。沒有時用預設 07:00–23:00。
   * 就寢早於或等於起床代表睡到隔天（例如 01:00）。格式不對的值當作沒設定
   */
  rhythm: z
    .object({ wake: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), sleep: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) })
    .refine((r) => r.wake !== r.sleep)
    .optional()
    .catch(undefined),
  /**
   * 平日（週一到週五）固定上班／日常忙碌時段（24 小時制 "HH:mm"，開始要早於結束）。
   * 沒有這個欄位代表沒開啟；格式不對或開始不早於結束時也當作沒設定（舊資料不受影響）
   */
  workHours: z
    .object({ start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) })
    .refine((w) => w.start < w.end)
    .optional()
    .catch(undefined),
  /** 薪水累積；沒有表示沒開啟，格式不對時當作沒設定 */
  pay: paySchema.optional().catch(undefined),
  /** 寶寶月齡（最多 5 位）；格式不對的那一位會被略過，其他照常保留 */
  babies: z
    .array(z.unknown())
    .transform((list) =>
      list
        .map((x) => babySchema.safeParse(x))
        .filter((r) => r.success)
        .map((r) => r.data!)
        .slice(0, MAX_BABIES),
    )
    .optional()
    .catch(undefined),
  /**
   * 自訂固定時段（最多 3 組，例如上班、暑假、出國旅遊）：每組有名稱、啟用開關、星期（0 是星期日、6 是星期六），以及選填的忙碌時段與自己的起床、就寢時間。
   * 有這個欄位時取代舊的 workHours；格式不對或開始不早於結束的那一組會被略過，其他組照常保留
   */
  busyPeriods: z
    .array(z.unknown())
    .transform((list) =>
      list
        .map((x) => busyPeriodSchema.safeParse(x))
        .filter((r) => r.success)
        .map((r) => r.data!)
        .slice(0, MAX_BUSY_PERIODS),
    )
    .optional()
    .catch(undefined),
})

export type BusyPeriod = z.infer<typeof busyPeriodSchema>
export type PaySetting = z.infer<typeof paySchema>
export type Baby = z.infer<typeof babySchema>

export const REMINDER_RADII = [100, 300, 500] as const
export const REMINDER_DAYS = ['every', 'weekdays', 'weekends', 'custom'] as const

/** 防遺漏提醒：到（或離開）某個地點、符合星期與時段時，提醒要帶的隨身物品 */
export const reminderSchema = z.object({
  id,
  place: z.string().default(''),
  /** 地點座標；沒有座標的規則會保留但不會被偵測 */
  lat: z.number().optional(),
  lng: z.number().optional(),
  /** 從最愛地點帶入時記下來源，純參考用 */
  placeId: z.string().optional(),
  radius: z.union([z.literal(100), z.literal(300), z.literal(500)]).default(300),
  trigger: z.enum(['arrive', 'leave']).default('leave'),
  days: z.enum(REMINDER_DAYS).default('every'),
  /** days 為 custom 時使用，0 是星期日、6 是星期六 */
  customDays: z.array(z.number().int().min(0).max(6)).default([]),
  start: hhmm.default(''),
  end: hhmm.default(''),
  items: z.array(z.string()).default([]),
  enabled: z.boolean().default(true),
  /** 卡片背景色與文字顏色（選填，舊資料沒有就是預設樣式） */
  titleColor: color,
  bgColor: color,
})

export const SUB_CYCLES = ['monthly', 'quarterly', 'yearly'] as const
export const SUB_STATUSES = ['active', 'paused', 'cancelled'] as const
export const SUB_CATEGORIES = ['entertainment', 'tools', 'work', 'learning', 'life', 'other'] as const
/** 訂閱表單下拉選單提供的幣別，跟設定頁的預設貨幣同一份清單 */
export const SUB_CURRENCIES = CURRENCIES

/** 訂閱與續費：定期扣款的服務（Netflix、iCloud…） */
export const subscriptionSchema = z.object({
  id,
  name: z.string(),
  /** 方案（Pro、Plus、學生、試用、親友分享…），自由輸入 */
  plan: z.string().default(''),
  cat: z.enum(SUB_CATEGORIES).default('other'),
  cycle: z.enum(SUB_CYCLES).default('monthly'),
  amount: z.number().default(0),
  currency: currencyCode.default(DEFAULT_CURRENCY),
  /** 下次扣款日。過了之後畫面會依週期自動往後推算，不必手動改 */
  nextDate: isoDate.default(''),
  payment: z.string().default(''),
  status: z.enum(SUB_STATUSES).default('active'),
  note: z.string().default(''),
  /** 卡片背景色與文字顏色（選填，舊資料沒有就是預設樣式） */
  titleColor: color,
  bgColor: color,
})

/**
 * 庫存內建分類（也是預設排列順序）。key 會存進使用者資料，不要改名；
 * 新增內建分類時，讀取舊的自訂排序會自動補進去（見 core/invCategories.ts）
 */
export const INV_CATEGORIES = ['personal', 'home', 'kitchen', 'chilled', 'pantry', 'health', 'skincare', 'stationery', 'other'] as const

/** 自訂分類名稱的長度上限（字元數） */
export const INV_CAT_NAME_MAX = 12

/** 使用者自訂的庫存分類 */
export const invCustomCatSchema = z.object({
  /** 以 c_ 開頭，跟內建分類的 key 不會重複 */
  id: z.string().regex(/^c_/),
  name: z.string().min(1),
})

/** 庫存分類的使用者設定：自訂分類與排序（order 空陣列代表用預設順序） */
export const invCatsSchema = z.object({
  custom: z.array(invCustomCatSchema).default([]),
  order: z.array(z.string()).default([]),
})

/** 庫存與到期提醒：家裡的備品與耗材（牙刷、衛生紙、洗碗精…） */
export const inventoryItemSchema = z.object({
  id,
  name: z.string(),
  /** 內建分類 key 或自訂分類 id；找不到的（例如已刪除的自訂分類）畫面上當「其他」 */
  cat: z.string().min(1).default('home'),
  /** 單位（支、包、瓶…），自由輸入 */
  unit: z.string().default(''),
  /** 目前庫存與最低安全庫存量：庫存低於安全庫存就算待補貨（等於安全庫存算足夠） */
  stock: z.number().min(0).default(0),
  minStock: z.number().min(0).default(1),
  /** 上次更換日與更換週期（天）。週期 0 代表不追蹤更換 */
  lastReplaced: isoDate.default(''),
  cycleDays: z.number().int().min(0).default(0),
  /** 未開封有效期限（選填） */
  expiry: isoDate.default(''),
  /** 開封日與開封後可用月數（PAO，0 代表不追蹤） */
  openedDate: isoDate.default(''),
  paoMonths: z.number().int().min(0).default(0),
  note: z.string().default(''),
  /** 加入購物清單時記下那一筆的 id，用來顯示「已在購物清單中」 */
  shoppingId: z.string().optional(),
  /**
   * 常備目標存量（選填）：加入購物清單時建議買到這個數量（目標 − 目前庫存，至少 1）。
   * 舊資料沒有這個欄位，沿用安全庫存量 minStock 計算。格式壞掉時當作沒有
   */
  targetQuantity: z.number().min(0).optional().catch(undefined),
  /** 記帳時預設用的支出分類（選填）；沒有時依用品分類自動對應（core/inventory.ts 的 invToExpense） */
  defaultCategoryId: z.enum(EXPENSE_CATEGORIES).optional().catch(undefined),
  /** 最近一次透過「順便記一筆」記下的單價（選填），下次打勾時預先帶入金額 */
  lastUnitPrice: z.number().min(0).optional().catch(undefined),
  /** 卡片背景色與文字顏色（選填，舊資料沒有就是預設樣式） */
  titleColor: color,
  bgColor: color,
})

/** 匯入的國定假日中的一天（唯讀，不能在行事曆編輯） */
export const holidayDaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** 當地名稱（例如 春節、元日、Christmas Day） */
  name: z.string(),
  /** 英文名稱（有的話，英文介面優先顯示） */
  en: z.string().optional(),
  /** 補班／调休上班日：放假日以外，週末要上班的那一天 */
  work: z.boolean().optional(),
})

/** 某國某一年匯入的國定假日。「國家＋年份」唯一，重新匯入時整份替換，所以不會重複 */
export const holidaySetSchema = z.object({
  country: z.string().regex(/^[A-Z]{2}$/),
  year: z.number().int(),
  /** official：政府公告（含補假、補班）｜rules：依法定規則推算 */
  source: z.enum(['official', 'rules']),
  importedAt: z.number().default(0),
  days: z.array(holidayDaySchema),
})

/** 一個已結算的記帳週期。start 是週期開始日，同時也是這筆歸檔的識別，年度記帳簿依 start 的年份歸屬 */
export const archiveSchema = z.object({
  start: isoDate,
  end: isoDate,
  archivedAt: z.number().default(0),
  expenses: z.array(expenseSchema),
})

/**
 * 逐筆同步用的修改紀錄（見 core/appMerge.ts）。可省略：舊版 App 讀到會忽略、寫回時不帶，
 * 新版讀到沒有這個欄位的資料時，以整份的 updatedAt 當作每一筆的時間（跟舊版行為一樣）。
 * - base：開始記錄之前的資料，一律當作這個時間修改的
 * - t：每筆紀錄／每個設定欄位最後修改的時間，key 例如 `events:<id>`、`places:$order`、`settings:currency`、`field:invCats`
 * - del：刪除標記，key 同上，值是刪除時間；太舊的會清掉（見 TOMBSTONE_TTL）
 */
export const syncMetaSchema = z.object({
  base: z.number().default(0),
  t: z.record(z.string(), z.number()).default({}),
  del: z.record(z.string(), z.number()).default({}),
})

/**
 * 行事曆某一天的手動排序（見 core/dayOrder.ts）：ids 是當天清單項目的順序（行程 id、購物為 `shop-` 開頭）。
 * 不在清單裡的項目依原本的時間順序排在後面；已刪除的 id 直接略過。
 */
export const dayOrderSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ids: z.array(z.string()),
})

/** 日記一篇最多幾個字 */
export const DIARY_MAX = 5000

/** 行事曆「這一天」的日記：一天一篇，清空就刪掉那一天的紀錄 */
export const diarySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  text: z.string().max(DIARY_MAX),
})

export const appDataSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  /** 使用者設定（字體大小…），舊資料沒有時補預設值 */
  settings: settingsSchema.default({ fontSize: 'md', currency: DEFAULT_CURRENCY }),
  events: z.array(eventSchema),
  tasks: z.array(taskSchema),
  shopping: z.array(expenseSchema),
  places: z.array(placeSchema),
  favorites: z.array(id),
  reminders: z.array(reminderSchema).default([]),
  /** 已歸檔的記帳週期；舊版資料沒有這個欄位，讀進來時補空陣列 */
  archives: z.array(archiveSchema).default([]),
  /** 訂閱與續費；舊資料沒有這個欄位，讀進來時補空陣列 */
  subscriptions: z.array(subscriptionSchema).default([]),
  /** 是否已經帶入過範例訂閱（只帶一次，刪光後不會再出現） */
  subscriptionsSeeded: z.boolean().default(false),
  /** 庫存與到期提醒；舊資料沒有這個欄位，讀進來時補空陣列 */
  inventory: z.array(inventoryItemSchema).default([]),
  /** 是否已經帶入過範例用品（只帶一次） */
  inventorySeeded: z.boolean().default(false),
  /** 庫存分類的自訂分類與排序；舊資料沒有這個欄位，讀進來時補預設值 */
  invCats: invCatsSchema.default({ custom: [], order: [] }),
  /** 週期固定支出範本；舊資料沒有這個欄位，讀進來時補空陣列 */
  recurring: z.array(recurringSchema).default([]),
  /** 匯入的國定假日；舊資料沒有這個欄位，讀進來時補空陣列 */
  holidays: z.array(holidaySetSchema).default([]),
  /** 行事曆每天的手動排序；舊資料沒有這個欄位，讀進來時補空陣列 */
  dayOrders: z.array(dayOrderSchema).default([]),
  /** 每天的日記；舊資料沒有這個欄位，讀進來時補空陣列 */
  diary: z.array(diarySchema).default([]),
  updatedAt: z.number(),
  /** 逐筆同步的修改紀錄；舊資料沒有 */
  syncMeta: syncMetaSchema.optional(),
})

export type CalendarEvent = z.infer<typeof eventSchema>
export type Task = z.infer<typeof taskSchema>
export type Subtask = z.infer<typeof subtaskSchema>
export type Expense = z.infer<typeof expenseSchema>
export type Settings = z.infer<typeof settingsSchema>
export type Reminder = z.infer<typeof reminderSchema>
export type Subscription = z.infer<typeof subscriptionSchema>
export type SubCycle = (typeof SUB_CYCLES)[number]
export type SubStatus = (typeof SUB_STATUSES)[number]
export type SubCategory = (typeof SUB_CATEGORIES)[number]
export type InventoryItem = z.infer<typeof inventoryItemSchema>
export type InvCategory = (typeof INV_CATEGORIES)[number]
export type InvCustomCat = z.infer<typeof invCustomCatSchema>
export type InvCats = z.infer<typeof invCatsSchema>
export type Recurring = z.infer<typeof recurringSchema>
export type HolidayDay = z.infer<typeof holidayDaySchema>
export type HolidaySet = z.infer<typeof holidaySetSchema>
export type Archive = z.infer<typeof archiveSchema>
export type Place = z.infer<typeof placeSchema>
export type DayOrder = z.infer<typeof dayOrderSchema>
export type DiaryEntry = z.infer<typeof diarySchema>
export type AppData = z.infer<typeof appDataSchema>
export type SyncMeta = z.infer<typeof syncMetaSchema>

export const emptyAppData = (): AppData => ({
  schemaVersion: SCHEMA_VERSION,
  settings: { fontSize: 'md', currency: DEFAULT_CURRENCY },
  events: [],
  tasks: [],
  shopping: [],
  places: [],
  favorites: [],
  reminders: [],
  archives: [],
  subscriptions: [],
  subscriptionsSeeded: false,
  inventory: [],
  inventorySeeded: false,
  invCats: { custom: [], order: [] },
  recurring: [],
  holidays: [],
  dayOrders: [],
  diary: [],
  updatedAt: 0,
})

export const newId = (): string => crypto.randomUUID()

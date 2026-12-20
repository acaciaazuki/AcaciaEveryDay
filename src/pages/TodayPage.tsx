import { cloneElement, isValidElement, useCallback, useMemo, useState, type FormEvent, type ReactElement, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { BATCH_NOTES as ALL_BATCH_NOTES } from '../i18n/cross'
import { Link, useSearchParams } from 'react-router'
import { Button } from '../components/Button'
import { Icon, IconBadge } from '../components/AcaciaIcons'
import { EventChipIcon, EventIconBadge } from '../components/EventIcon'
import { resolveEventIcon } from '../core/eventIcons'
import { EventDialog, RhythmDialog, TaskDialog } from '../components/LazyDialogs'
import { HolidayCard } from '../components/HolidayAgenda'
import { Toast } from '../components/Toast'
import { TodayHero } from '../components/TodayHero'
import { ShoppingBadge, ShoppingCard, ShoppingDetailDialog } from '../components/ShoppingAgenda'
import { addDays, dateRange, daysBetween, isValidISODate, toLocalISO } from '../core/date'
import { formatCurrency } from '../core/format'
import type { CalendarEvent, Task } from '../core/schema'
import { agendaOn, indexAgendaByDays, type AgendaItem, type ShoppingEntry } from '../core/shoppingAgenda'
import { isSubscriptionLogged, SUB_STYLE, upcoming as upcomingSubscriptions } from '../core/subscriptions'
import { busyBlocksOn, busyBlocksWithin, busyCarryOn, dayTime, freeGap, greetingKey, hours, isOvernightBlock, logicalToday, rhythmOn, type BusyBlock } from '../core/today'
import { useRangeText } from '../hooks/useRangeText'
import { isDue, isLow } from '../core/inventory'
import { formatTime, formatTimeRange, nowHHMM as nowHHMMOf, toHHMM } from '../core/time'
import { useNow } from '../hooks/useNow'
import { useShoppingByDate } from '../hooks/useShoppingAgenda'
import { useHolidaysByDate } from '../hooks/useHolidays'
import type { HolidayEntry } from '../core/holidays'
import { useAppStore } from '../store/useAppStore'
import { liveEvents } from '../core/trash'
import { isPastTime, liveTasks, prioritizeQuickTasks, scheduledTasksOn, type ScheduledTask } from '../core/tasks'
import { spanDayIndex } from '../core/span'
import { todayAlso, type TodayAlsoItem } from '../core/todayAlso'
import { parseQuickTask } from '../core/quickParse'
import { QuickParseHint } from '../components/QuickParseHint'
import { useThemedColors } from '../theme/useThemedColors'
import { isUnsetBg } from '../core/cardPalette'
import { DEFAULT_EVENT_TEXT, DEFAULT_TEXT_COLOR } from '../core/categories'

type View = 'day' | 'week' | 'two'
/** 時間軸的一列：行程、購物記帳，或排了時間的待辦（來源標示「待辦」，點了前往緩緩） */
type TimelineItem = AgendaItem | { kind: 'task'; id: string; start: string; entry: ScheduledTask }
/** 單日時間軸的一列：再加上自訂固定時段（開始的淡色區段與結束的小節點） */
type FlowItem = (TimelineItem | { kind: 'work'; id: string; name: string; start: string; end: string } | { kind: 'workEnd'; id: string; name: string; start: string }) & {
  /** 隔天凌晨、還在今天清醒區間裡的項目（就寢在隔天凌晨時，列在「午夜」分隔線下面） */
  nextDay?: boolean
}
/** 整天行程（沒有時間，或跨日行程中間的日子）：不放進時間軸，改成標題下方的小膠囊 */
const isAllDayItem = (it: TimelineItem) => it.kind === 'event' && !it.span.start && !it.span.end
/** 15 分鐘以內（或只有開始時間）的同日行程：畫成單行的小節點，跟一般卡片區分 */
const isShortItem = (it: TimelineItem) =>
  it.kind === 'event' && it.span.pos === 'single' && !!it.span.start && (!it.span.end || diffMin(it.span.start, it.span.end) <= 15)
/**
 * 把上班時段插進時間軸：開始處放淡色區段、下班時間放一個小節點，下班後的空檔才從下班節點開始標示。
 * 都排在同一時間開始的項目前面；跨日行程（排在最前面、沒有開始時間）維持在最上方
 */
function withWorkBand(rest: FlowItem[], blocks: readonly BusyBlock[], carry: readonly BusyBlock[] = []): FlowItem[] {
  const insert = (list: FlowItem[], item: FlowItem) => {
    const at = list.findIndex((it) => it.start && it.start >= item.start)
    return at < 0 ? [...list, item] : [...list.slice(0, at), item, ...list.slice(at)]
  }
  let list = rest
  for (const b of blocks) {
    list = insert(list, { kind: 'work', id: `work-${b.id}`, name: b.name, start: b.start, end: b.end })
    // 跨午夜的時段（例如大夜班 22:00–06:00）結束在隔天，這一天不放結束節點
    if (!isOvernightBlock(b)) list = insert(list, { kind: 'workEnd', id: `work-end-${b.id}`, name: b.name, start: b.end })
  }
  // 前一天跨午夜延續過來的時段：只在結束時間放結束節點，之後的空檔從這裡開始
  for (const b of carry) list = insert(list, { kind: 'workEnd', id: `work-carry-end-${b.id}`, name: b.name, start: b.end })
  return list
}
const hm = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}
/**
 * 時間軸的排序位置（當天的分鐘數）：前一天延續過來或整天進行中的段落、沒有時間的項目是 -1，排在最上面；
 * 其餘依實際開始時間，今天晚上開始的跨午夜行程排在它的開始時間，不再一律置頂。
 */
function flowKey(it: FlowItem): number {
  if (it.kind === 'event' && (it.span.pos === 'end' || it.span.pos === 'middle')) return -1
  if (!it.start) return -1
  return hm(it.start) + (it.nextDay ? 24 * 60 : 0)
}
/** 這一項在當天結束的分鐘數（算空檔用）：延續到明天的段落算到 24:00，沒有時長的項目以開始時間計 */
function flowEnd(it: FlowItem): number {
  if (it.nextDay) return 2 * 24 * 60
  if (it.kind === 'event') {
    if (it.span.pos === 'start' || it.span.pos === 'middle') return 24 * 60
    const end = it.span.end || it.span.start
    return end ? hm(end) : -1
  }
  if (it.kind === 'task') return hm(it.entry.end)
  if (it.kind === 'work') return isOvernightBlock(it) ? 24 * 60 : hm(it.end)
  return it.start ? hm(it.start) : -1
}
/** 時間軸的垂直連接線位置（第二欄中央） */
const LINE_X = 'left-[calc(48px*var(--fs)+0.75rem+18px*var(--fs)-1px)]'
const ROW = 'relative grid grid-cols-[calc(48px*var(--fs))_calc(36px*var(--fs))_1fr] gap-x-3'
const VIEW_DAYS: Record<View, number> = { day: 1, week: 7, two: 14 }
const VIEWS: View[] = ['day', 'week', 'two']
/** 今天頁的日程：重複的跨午夜行程在同一天的兩段（前一期延續過來、這一期開始）都列出來 */
const TODAY_AGENDA = { allSegments: true } as const
// 相對今天的天數 → 翻譯 key（昨天、明天、後天、大後天）
const RELATIVE: Record<number, string> = { [-1]: 'yesterday', 1: 'tomorrow', 2: 'dayAfter', 3: 'threeDays' }

/** 卡片：白色紙卡、細邊框加輕陰影，內距手機 22px、平板以上 28px */
const card = 'rounded-[20px] border border-line bg-paper px-5.5 py-6 shadow-card sm:p-7'
/** 卡片標題：17px、字重明確 */
const cardTitle = 'text-[length:calc(17px*var(--fs))] font-bold tracking-wide'

/**
 * 批次新增時自動寫進備註的「批次建立」（所有介面語言）在今天的時間軸上不顯示：
 * 它不是使用者寫的備註，只是建立方式的標記；行程資料與行事曆裡的備註欄位都不變。
 */
const BATCH_NOTES = new Set(ALL_BATCH_NOTES)
const shownNote = (note: string) => (BATCH_NOTES.has(note.trim()) ? '' : note)
/** 卡片右上角與底部的小連結（查看完整日程、新增行程、調整、全部、新增待辦），跟著字體設定縮放 */
const linkBtn = 'text-[length:calc(14px*var(--fs))] font-semibold text-sage hover:text-sage-dark'
/** 字級 14px（跟著字體設定縮放） */
const TEXT_14 = 'text-[length:calc(14px*var(--fs))]'

/**
 * 今天頁的行程與待辦一律用固定的柔和底色，不套用使用者選的卡片背景色與文字顏色
 * （卡片顏色只在行事曆、緩緩等頁面顯示）。深色模式照舊依主題轉換。
 */
const TODAY_EVENT_BG = '#f1f5f1'
const TODAY_TASK_BG = '#f6f5f0'
const TODAY_ACCENT = '#93b8a4'

/**
 * 今天頁行程卡左側 4px 色條：卡片底色維持柔和的 TODAY_EVENT_BG，色條則用行程自己選的色票主色，一眼認得出是哪一類行程。
 * 有選卡片底色時用該色票（深淺色模式各自對應清楚的色條）；只改了文字顏色時用文字色；都沒設定的維持原本的鼠尾草綠。
 */
function todayAccent(tc: ReturnType<typeof useThemedColors>, e: Pick<CalendarEvent, 'bgColor' | 'titleColor'>): string | undefined {
  const customTitle = !!e.titleColor && e.titleColor !== DEFAULT_EVENT_TEXT && e.titleColor !== DEFAULT_TEXT_COLOR
  if (isUnsetBg(e.bgColor) && !customTitle) return tc.fg(TODAY_ACCENT)
  return tc.accent(e.bgColor, e.titleColor, customTitle ? e.titleColor! : TODAY_ACCENT)
}

export function TodayPage() {
  const { t, i18n } = useTranslation()
  const tc = useThemedColors()
  const range = useRangeText()
  // 「最近刪除」裡的行程不顯示
  const allEvents = useAppStore((s) => liveEvents(s.events))
  // 回收桶裡的待辦不算
  const tasks = useAppStore((s) => liveTasks(s.tasks))
  const toggleTask = useAppStore((s) => s.toggleTask)
  const settings = useAppStore((s) => s.settings)
  const [editingRhythm, setEditingRhythm] = useState(false)
  const [editing, setEditing] = useState<CalendarEvent | 'new' | null>(null)
  const [editingOccurrence, setEditingOccurrence] = useState<string | undefined>(undefined)
  const [toast, setToast] = useState<string | null>(null)
  const clearToast = useCallback(() => setToast(null), [])
  const handleToggleTimelineTask = (task: Task) => {
    const created = toggleTask(task.id, todayISO)
    if (created) setToast(t('tasks.recurrence.created', { date: created.date }))
  }
  // 時間軸與「順手完成」上的待辦點了直接在這一頁打開編輯，不用跳到緩緩
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [offset, setOffset] = useState(0) // 目前看的日期，相對今天的天數
  const [view, setView] = useState<View>('day')
  // 網址帶 ?date=YYYY-MM-DD（例如從行事曆「在時間軸查看這天」過來）：切到單日檢視並對準那一天；
  // 之後按往前／往後／回到今天時照常切換，並把網址參數清掉，不會卡在那一天
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const dateParam = params.get('date')
  // 參數變了才套用一次（在渲染時同步，不另外觸發一輪 effect）
  const [appliedDate, setAppliedDate] = useState<string | null>(null)
  if (dateParam !== appliedDate) {
    setAppliedDate(dateParam)
    if (dateParam && isValidISODate(dateParam)) {
      setView('day')
      // 以「今天」（晚睡時就寢前仍是前一天）為基準算位移，網址指定的日期才會剛好對上
      setOffset(daysBetween(logicalToday(now, settings).iso, dateParam))
    }
  }
  const clearDateParam = () => {
    if (!params.has('date')) return
    setParams(
      (p) => {
        p.delete('date')
        return p
      },
      { replace: true },
    )
  }
  const goTo = (next: number) => {
    clearDateParam()
    setOffset(next)
  }
  // 購物記帳連動進來的行程（唯讀）
  const shopByDate = useShoppingByDate()
  const [viewingShop, setViewingShop] = useState<ShoppingEntry | null>(null)
  // 匯入的國定假日（唯讀），顯示在時間軸最上面
  const holidaysByDate = useHolidaysByDate()

  const periodSetting = useMemo(
    () => ({ rhythm: settings.rhythm, busyPeriods: settings.busyPeriods, workHours: settings.workHours }),
    [settings.rhythm, settings.busyPeriods, settings.workHours],
  )
  // 「今天」：就寢在隔天凌晨時，到就寢時間之前都還算前一天（nowMin 是現在換成那一天的分鐘數，可能超過 1440）
  const { iso: todayISO, nowMin } = logicalToday(now, periodSetting)
  const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  const viewISO = addDays(todayISO, offset)
  const span = VIEW_DAYS[view]
  const days = useMemo(() => dateRange(viewISO, span), [viewISO, span])
  // 一次建好當期所有日期（1／7／14 天）的行程與購物索引，避免統計與時間軸重複掃描全部行程
  const agendaByDate = useMemo(() => indexAgendaByDays(allEvents, shopByDate, days, TODAY_AGENDA), [allEvents, shopByDate, days])
  // 節奏與空檔（core/today.ts 的 dayTime）：一天是起床到就寢的清醒區間，扣掉行程、排了時間的待辦
  // （沒填時長算 30 分鐘）與固定時段，重疊只算一次。跨午夜的行程依實際起訖計算：
  // 前一晚延續過來的只扣落在今天區間裡的部分，就寢在隔天凌晨時，隔天凌晨的行程也算在今天。
  // 每一天的作息可能不同：有啟用的組別設了自己的起床與就寢時間時，那幾天改用組別的時間
  const { wake, sleep, from: rhythmFrom } = rhythmOn(periodSetting, viewISO)
  // 今天的自由時間只算「從現在到就寢」還剩多少（已經過去的時段不算空檔）；
  // 「排得很滿」的語氣仍依整天的空檔判斷，免得晚上打開就被說成很忙
  const { timelineByDate, rangeCount, rhythm, freeMinutes, fullFreeMinutes, viewFreeMinutes } = useMemo(() => {
    const tlMap = new Map<string, TimelineItem[]>()
    let count = 0
    let free = 0
    let fullFree = 0
    const dayInput = { events: allEvents, tasks, settings: periodSetting }
    let viewRhythm = dayTime(dayInput, viewISO)
    let viewFree = viewRhythm.freeMinutes
    for (const d of days) {
      const dayAgenda = agendaByDate.get(d) ?? agendaOn(allEvents, shopByDate, d, TODAY_AGENDA)
      // 「個行程」只算真正的行程；購物記帳只是順便顯示在時間軸上，不算進行程數
      for (const item of dayAgenda) if (item.kind === 'event') count++
      const dayTasks = scheduledTasksOn(tasks, d)
      const r = dayTime(dayInput, d, d === todayISO ? nowMin : undefined)
      const dayFree = r.remainingMinutes
      free += dayFree
      fullFree += r.freeMinutes
      if (d === viewISO) {
        viewRhythm = r
        viewFree = dayFree
      }

      // 依實際時間排：前一天延續過來的段落排最上面，今天晚上開始的跨午夜行程排在它的開始時間（月曆仍把跨日置頂）
      const extra = dayTasks.map((x): TimelineItem => ({ kind: 'task', id: `task-${x.task.id}`, start: x.start, entry: x }))
      const list: TimelineItem[] = [...dayAgenda, ...extra]
      const order = new Map(list.map((i, n) => [i, n]))
      list.sort((a, b) => flowKey(a) - flowKey(b) || order.get(a)! - order.get(b)!)
      tlMap.set(d, list)
    }
    return { timelineByDate: tlMap, rangeCount: count, rhythm: viewRhythm, freeMinutes: free, fullFreeMinutes: fullFree, viewFreeMinutes: viewFree }
  }, [days, agendaByDate, allEvents, shopByDate, tasks, viewISO, periodSetting, todayISO, nowMin])
  const passedMinutes = Math.max(0, rhythm.totalMinutes - rhythm.busyMinutes - viewFreeMinutes)

  const timeline = (d: string): TimelineItem[] => timelineByDate.get(d) ?? []
  const items = timeline(viewISO)
  // 單日檢視：整天行程拿出來做成膠囊；其餘依時間排，再插入當天生效的自訂固定時段
  const work = busyBlocksOn(periodSetting, viewISO)
  // 扣空檔用：這一天被固定時段佔用的時間（含前一天跨午夜延續過來的那段）
  const workWithin = busyBlocksWithin(periodSetting, viewISO)
  const allDayItems = items.filter(isAllDayItem)
  // 就寢在隔天凌晨（或今天的行程拖過午夜）時，隔天 00:00 到區間結尾之間的行程也列在今天，放在「午夜」分隔線下面；
  // 自由時間已經算在今天（core/today.ts 的 dayTime），隔天不會重複扣
  const nextISO = addDays(viewISO, 1)
  const nextFlow: FlowItem[] =
    view === 'day' && rhythm.hi > 24 * 60
      ? [
          ...agendaOn(allEvents, shopByDate, nextISO, TODAY_AGENDA),
          ...scheduledTasksOn(tasks, nextISO).map((x): TimelineItem => ({ kind: 'task', id: `task-${x.task.id}`, start: x.start, entry: x })),
        ]
          .filter((it) => !isAllDayItem(it) && flowKey(it) >= 0 && hm(it.start) < rhythm.hi - 24 * 60)
          .map((it, n) => [it, n] as const)
          .sort(([a, x], [b, y]) => flowKey(a) - flowKey(b) || x - y)
          .map(([it]) => ({ ...it, id: `next-${it.id}`, nextDay: true }))
      : []
  const flow = [...withWorkBand(items.filter((it) => !isAllDayItem(it)), work, busyCarryOn(periodSetting, viewISO)), ...nextFlow]
  // 每一項之後的空檔從「目前為止最晚的結束時間」算起
  let latestEnd = -1
  const gapFrom = flow.map((it) => (latestEnd = Math.max(latestEnd, flowEnd(it))))
  const yesterdayISO = addDays(viewISO, -1)
  const carryLabel = (startISO: string) =>
    startISO === yesterdayISO ? t('today.relative.yesterday') : new Intl.DateTimeFormat(i18n.resolvedLanguage, { month: 'numeric', day: 'numeric' }).format(new Date(`${startISO}T00:00`))
  const openTasks = useMemo(() => tasks.filter((x) => !x.done), [tasks])
  // 時間軸最上方的「今天也要留意」：沒排時間的緩緩、這天扣款的訂閱、要補貨或快到期的用品（只有看今天時）
  const subscriptions = useAppStore((s) => s.subscriptions)
  const inventory = useAppStore((s) => s.inventory)
  const shoppingAll = useAppStore((s) => s.shopping)
  const archives = useAppStore((s) => s.archives)
  const also = useMemo(
    () => todayAlso({ tasks, subscriptions, inventory, shopping: shoppingAll, archives }, viewISO, todayISO),
    [tasks, subscriptions, inventory, shoppingAll, archives, viewISO, todayISO],
  )
  const hasDayContent = items.length > 0 || nextFlow.length > 0 || also.items.length > 0
  // 時間軸裡列出的緩緩（含放不下、收在「還有 N 個」裡的），右邊的「順手完成」不再重複列出
  const alsoTaskIds = useMemo(
    () => new Set(todayAlso({ tasks, subscriptions: [], inventory: [], shopping: [], archives: [] }, todayISO, todayISO, Infinity, 0).items.map((x) => (x.kind === 'task' ? x.task.id : ''))),
    [tasks, todayISO],
  )
  const lng = i18n.resolvedLanguage
  const { dateLabel, weekdayDateLabel } = useMemo(() => {
    const d = new Date(`${viewISO}T00:00`)
    return {
      dateLabel: new Intl.DateTimeFormat(lng, { dateStyle: 'full' }).format(d),
      weekdayDateLabel: new Intl.DateTimeFormat(lng, { month: 'long', day: 'numeric', weekday: 'long' }).format(d),
    }
  }, [lng, viewISO])
  const title =
    offset === 0
      ? t(`today.greeting.${greetingKey(now.getHours())}`)
      : RELATIVE[offset]
        ? t(`today.relative.${RELATIVE[offset]}`)
        : weekdayDateLabel

  return (
    // 內容最寬約 1180px、在可用寬度裡置中：寬螢幕兩側留白，不把卡片拉得扁長
    <div data-today-page className="mx-auto w-full max-w-[1180px]">
      <TodayHero
        dateLabel={dateLabel}
        greeting={title}
        night={offset === 0 && ['evening', 'night'].includes(greetingKey(now.getHours()))}
        onPrev={() => goTo(offset - span)}
        onNext={() => goTo(offset + span)}
        onBackToToday={offset !== 0 ? () => goTo(0) : undefined}
        // 鼓勵文字依安排多寡換句：完全空白、排得很滿（平均每天空檔不到 2 小時）、一般
        mood={rangeCount === 0 && openTasks.length === 0 ? 'empty' : fullFreeMinutes < 120 * span ? 'busy' : 'normal'}
        stats={[
          { value: rangeCount, label: t('today.statEvents') },
          { value: openTasks.length, label: t('today.statTasks') },
          { value: `${hours(freeMinutes)}h`, label: offset === 0 && view === 'day' ? t('today.statFreeLeft') : t('today.statFree'), onClick: () => setEditingRhythm(true), hint: t('today.statFreeHint', { h: hours(freeMinutes) }) },
        ]}
        rhythm={
          view === 'day'
            ? {
                range:
                  rhythmFrom !== undefined
                    ? t('today.rhythmFrom', { range: `${formatTime(rhythm.start)} – ${formatTime(rhythm.end)}`, name: rhythmFrom || t('rhythm.periodUnnamed') })
                    : `${formatTime(rhythm.start)} – ${formatTime(rhythm.end)}`,
                rangeHint: rhythm.extended ? t('today.rhythmExtended', { wake: formatTime(wake), sleep: formatTime(sleep) }) : undefined,
                busyMinutes: rhythm.busyMinutes,
                totalMinutes: rhythm.totalMinutes,
                busyText: t('today.busy', { h: hours(rhythm.busyMinutes) }),
                // 今天已經過去、沒排行程的時間：不算進去的話，「已安排 2 小時」跟「還有 0.6 小時空檔」會對不起來
                ...(passedMinutes > 0 ? { passedMinutes, passedText: t('today.passed', { h: hours(passedMinutes) }) } : {}),
                freeText: t('today.free', { h: hours(viewFreeMinutes) }),
                // 計算基準說清楚：作息區間扣掉已安排（今天再扣掉已經過去的時間），就是自由時間
                basisText: t(passedMinutes > 0 ? 'today.freeBasisToday' : 'today.freeBasis', { range: `${formatTime(rhythm.start)}–${formatTime(rhythm.end)}` }),
                onEdit: () => setEditingRhythm(true),
              }
            : undefined
        }
        // 只在手機顯示（681px 以上改用側邊欄）；行事曆從底部導覽列進入，不另放「查看月曆」
        actions={
          <Button
            size="page"
            data-quick-add
            aria-keyshortcuts="n"
            title={t('common.quickAddShortcut')}
            onClick={() => {
              setEditingOccurrence(undefined)
              setEditing('new')
            }}
          >
            {t('today.addEvent')}
          </Button>
        }
      />

      {/*
        卡片的排法（作息已經整合進上方橫幅）：
        - 手機與中屏：時間軸 → 順手完成 → 即將扣款的訂閱
        - 1001–1279px：時間軸在上方橫跨整列，順手完成與訂閱在下方並排
        - 1280px 以上：時間軸在左（約 70%），順手完成與訂閱疊在右欄（340px）
      */}
      <div className="grid gap-6 min-[1280px]:grid-cols-[minmax(0,1fr)_340px] min-[1280px]:gap-7">
        <section className={`${card} min-[1280px]:col-[1] min-[1280px]:row-[1] min-[1280px]:self-start`}>
          <div className="mb-7 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
            <h2 className={cardTitle}>{offset === 0 && view === 'day' ? t('today.timeline') : t('today.timelineOther')}</h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
              <div role="group" aria-label={t('today.viewLabel')} className="flex rounded-full bg-[color:var(--hc-bg-f1efe9)] p-1">
                {VIEWS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => {
                      clearDateParam()
                      setView(v)
                    }}
                    className={`rounded-full px-3.5 py-1.5 font-bold whitespace-nowrap transition ${TEXT_14} ${view === v ? 'bg-sage-light text-selected shadow-soft' : 'text-muted hover:text-ink'}`}
                  >
                    {t(`today.view.${v}`)}
                  </button>
                ))}
              </div>
              <Link to="/calendar" className={linkBtn}>
                {t('today.fullSchedule')}
              </Link>
            </div>
          </div>
          {view === 'day' && (holidaysByDate.get(viewISO)?.length ?? 0) > 0 && (
            <ul className="mb-4 grid gap-3">
              {holidaysByDate.get(viewISO)!.map((h) => (
                <li key={h.id}>
                  <HolidayCard holiday={h} />
                </li>
              ))}
            </ul>
          )}
          {view !== 'day' ? (
            <RangeList
              days={days}
              agenda={timeline}
              holidays={(d) => holidaysByDate.get(d) ?? []}
              lng={lng}
              todayISO={todayISO}
              onEdit={(e, d) => {
                setEditingOccurrence(d)
                setEditing(e)
              }}
              onToggleTask={handleToggleTimelineTask}
              onOpenTask={setEditingTask}
              onShop={setViewingShop}
            />
          ) : !hasDayContent ? (
            <button
              type="button"
              onClick={() => {
                setEditingOccurrence(undefined)
                setEditing('new')
              }}
              className="font-wenkai w-full rounded-xl border border-dashed border-line py-8 text-center text-muted hover:bg-oat"
            >
              {offset === 0 ? t('today.timelineEmpty') : t('today.timelineEmptyOther')}
            </button>
          ) : (
            <>
              {allDayItems.length > 0 && (
                <ul aria-label={t('today.allDay')} data-today-allday className="mb-5 flex flex-wrap gap-2">
                  {allDayItems.map((it) => {
                    if (it.kind !== 'event') return null
                    const e = it.event
                    const c = tc.card(TODAY_EVENT_BG, undefined)
                    const chipIcon = resolveEventIcon(e)
                    // 跨日行程畫成整列的橫條，標出「第幾天／共幾天」
                    const dayOf = spanDayIndex(e, viewISO)
                    return (
                      <li key={it.id} className={dayOf ? 'basis-full' : undefined} data-today-multiday={dayOf ? e.id : undefined}>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOccurrence(viewISO)
                            setEditing(e)
                          }}
                          className={`inline-flex max-w-full items-center gap-2 border border-line/70 text-left text-[length:calc(13px*var(--fs))] font-semibold transition hover:-translate-y-px ${dayOf ? 'w-full rounded-xl px-4 py-2' : 'rounded-full px-3.5 py-1.5'}`}
                          style={{ background: c.bg, color: c.text || 'var(--color-ink)' }}
                        >
                          {/* 有圖示就顯示行程本身的小圖示，選「無圖示」時維持原本的色點 */}
                          {chipIcon ? <EventChipIcon icon={chipIcon} /> : <i aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: tc.fg(TODAY_ACCENT) }} />}
                          <span className="truncate">{e.title}</span>
                          <small className={`shrink-0 text-[length:calc(11px*var(--fs))] font-normal text-muted ${dayOf ? 'ml-auto tabular-nums' : ''}`}>
                            {dayOf ? t('today.also.dayOf', dayOf) : t('calendar.shopping.allDay')}
                          </small>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
              {also.items.length > 0 && (
                <TodayAlsoList
                  items={also.items}
                  moreTasks={also.moreTasks}
                  moreInv={also.moreInv}
                  isToday={offset === 0}
                  lng={lng}
                  hasFlow={flow.length > 0}
                  onToggleTask={handleToggleTimelineTask}
                  onOpenTask={setEditingTask}
                />
              )}
              {flow.length > 0 && (
                <ol className="grid gap-4">
                  {withNowMarker(offset === 0 ? { hhmm: nowHHMM, min: nowMin } : null, flow, (it, i) => {
                    const next = flow.at(i + 1)
                    const line = next && <span aria-hidden className={`absolute top-[calc(36px*var(--fs)+0.25rem)] -bottom-2 w-0.5 bg-[color:var(--hc-bg-e1eae5)] ${LINE_X}`} />
                    // 跟下一項之間真正空出來的時間（扣掉上班時段，上班時間不算「留給自己的空檔」）：
                    // 從目前為止最晚的結束時間算起（被包在大行程裡的小行程不會算出假的空檔），而且不早於起床
                    // 隔天凌晨的項目：時間欄標「明天 00:30」
                    const nextLabel = it.nextDay ? `${t('today.relative.tomorrow')} ${formatTime(it.start)}` : undefined
                    const gapAfter = () => {
                      const from = Math.max(gapFrom[i] ?? -1, rhythm.lo)
                      const to = next && !next.nextDay && flowKey(next) >= 0 ? hm(next.start) : -1
                      const gap = from >= 0 && from < 24 * 60 && to > from ? freeGap(toHHMM(Math.floor(from / 60), from % 60), next!.start, workWithin) : 0
                      return (
                        gap >= 30 && (
                          <p className="col-start-3 flex items-center gap-1.5 py-1.5 pl-1 text-[length:calc(12px*var(--fs))] text-[color:var(--hc-text-939b96)]">
                            <Icon name="cloud" className="size-[1.8em]" />
                            {t('today.gap')} · {hours(gap)}h
                          </p>
                        )
                      )
                    }
                    if (it.kind === 'work')
                      return (
                        <li key={it.id} data-today-work className={`${ROW} items-start`}>
                          <TimelineTime hhmm={it.start} />
                          <span aria-hidden className="relative z-10 grid size-[calc(36px*var(--fs))] place-items-center rounded-full bg-[color:var(--hc-bg-f1efe9)] text-[color:var(--hc-text-939b96)] ring-4 ring-paper">
                            <Icon name="work" className="size-[1.3em]" />
                          </span>
                          {line}
                          <button
                            type="button"
                            onClick={() => setEditingRhythm(true)}
                            title={t('rhythm.periodsTitle')}
                            className="flex flex-wrap items-baseline gap-x-2 rounded-xl border border-dashed border-[color:var(--hc-line-d9d5ca)] bg-[color:var(--hc-bg-f1efe9)]/55 px-4 py-2.5 text-left text-[length:calc(12.5px*var(--fs))] text-[color:var(--hc-text-939b96)] hover:bg-[color:var(--hc-bg-f1efe9)]"
                          >
                            <b className="font-semibold text-[color:var(--hc-text-66726c)]">{it.name || t('today.workBand')}</b>
                            <span className="tabular-nums">{formatTimeRange(it.start, it.end)}</span>
                          </button>
                        </li>
                      )
                    if (it.kind === 'workEnd')
                      return (
                        <li key={it.id} data-today-work-end className={`${ROW} items-center`}>
                          <TimelineTime hhmm={it.start} compact />
                          <span aria-hidden className={`absolute -top-2 w-0.5 bg-[color:var(--hc-bg-e1eae5)] ${next ? '-bottom-2' : 'bottom-1/2'} ${LINE_X}`} />
                          <span aria-hidden className="relative z-10 mx-auto size-[calc(10px*var(--fs))] rounded-full border-2 border-[color:var(--hc-line-d9d5ca)] bg-paper ring-4 ring-paper" />
                          <span className="px-2 text-[length:calc(12.5px*var(--fs))] text-[color:var(--hc-text-939b96)]">{it.name ? t('today.workEndNamed', { name: it.name }) : t('today.workEnd')}</span>
                          {gapAfter()}
                        </li>
                      )
                    if (it.kind === 'task')
                      return (
                        <li key={it.id} className={`${ROW} items-start`}>
                          <TimelineTime hhmm={it.start} label={nextLabel} />
                          <span aria-hidden className="relative z-10 grid size-[calc(36px*var(--fs))] place-items-center rounded-full bg-[color:var(--hc-bg-eef6f0)] text-sage-dark ring-4 ring-paper">
                            <Icon name="tasks" className="size-[1.4em]" />
                          </span>
                          {line}
                          <TimelineTaskCard entry={it.entry} onToggle={handleToggleTimelineTask} onOpen={setEditingTask} />
                        </li>
                      )
                    if (it.kind === 'shopping')
                      return (
                        <li key={it.id} className={`${ROW} items-start`}>
                          <TimelineTime hhmm={it.start} label={nextLabel} />
                          <ShoppingBadge className="relative z-10 ring-4 ring-paper" expense={it.entry.expense} />
                          {line}
                          <ShoppingCard entry={it.entry} onOpen={setViewingShop} />
                        </li>
                      )
                    const e = it.event
                    const open = () => {
                      setEditingOccurrence(viewISO)
                      setEditing(e)
                    }
                    // 前一天延續過來的段落：時間欄標「昨天」或開始日期，卡片上方標出從哪裡接續
                    const carry = it.span.pos === 'end' ? carryLabel(it.segStartISO ?? e.dateISO) : ''
                    if (isShortItem(it))
                      return (
                        <li key={it.id} data-today-milestone className={`${ROW} items-center`}>
                          <TimelineTime hhmm={it.span.start} compact label={nextLabel} />
                          {/* 小節點：跟一般行程、記帳項目一樣畫行程本身的圓形圖示，連接線從上方穿過 */}
                          <span aria-hidden className={`absolute -top-2 w-0.5 bg-[color:var(--hc-bg-e1eae5)] ${next ? '-bottom-2' : 'bottom-1/2'} ${LINE_X}`} />
                          <EventIconBadge event={e} className="relative z-10 ring-4 ring-paper" />
                          <button type="button" onClick={open} className="flex min-w-0 flex-wrap items-baseline gap-x-2 rounded-lg px-2 py-1 text-left hover:bg-oat">
                            <span className="text-[length:calc(14px*var(--fs))] font-semibold">{e.title}</span>
                            <small className="text-[length:calc(12px*var(--fs))] text-muted tabular-nums">
                              {range(e)} {shownNote(e.note) && `· ${e.note}`}
                            </small>
                          </button>
                          {gapAfter()}
                        </li>
                      )
                    return (
                      <li key={it.id} className={`${ROW} items-start`}>
                        <TimelineTime hhmm={it.span.start} label={carry || nextLabel} />
                        <EventIconBadge event={e} className="relative z-10 ring-4 ring-paper" />
                        {/* 垂直時間軸線：從這顆徽章連到下一顆 */}
                        {line}
                        <button
                          type="button"
                          onClick={open}
                          className="rounded-xl border-l-4 px-5 py-4 text-left transition hover:-translate-y-px"
                          data-today-event={e.id}
                          data-span-pos={it.span.pos}
                          style={{ background: tc.bg(TODAY_EVENT_BG), borderLeftColor: todayAccent(tc, e) }}
                        >
                          {carry && (
                            <small data-today-span-from className="mb-2 block border-t-2 border-dashed border-[color:var(--hc-line-d9d5ca)] pt-1.5 text-[length:calc(11.5px*var(--fs))] text-muted tabular-nums">
                              {t('today.spanFrom', { when: [carry, e.start && formatTime(e.start)].filter(Boolean).join(' ') })}
                            </small>
                          )}
                          <span className="flex items-start justify-between gap-2">
                            <h3 className="text-[length:calc(15px*var(--fs))] font-bold text-ink">{e.title}</h3>
                            <ModuleTag kind="event" />
                          </span>
                          <small className="mt-1.5 block text-[length:calc(12.5px*var(--fs))] text-muted tabular-nums">
                            {range(e)} {shownNote(e.note) && `· ${e.note}`}
                          </small>
                          {it.span.pos === 'start' && (
                            <small data-today-span-until className="mt-2 block border-b-2 border-dashed border-[color:var(--hc-line-d9d5ca)] pb-1.5 text-[length:calc(11.5px*var(--fs))] text-muted">
                              {t('today.spanUntil')}
                            </small>
                          )}
                        </button>
                        {gapAfter()}
                      </li>
                    )
                  })}
                </ol>
              )}
            </>
          )}
          {(view !== 'day' || hasDayContent) && (
            <button
              type="button"
              onClick={() => {
                setEditingOccurrence(undefined)
                setEditing('new')
              }}
              className={`${linkBtn} mt-6`}
            >
              {t('today.addEvent')}
            </button>
          )}
        </section>

        <div className="grid content-start gap-6 min-[1001px]:grid-cols-2 min-[1001px]:items-start min-[1280px]:col-[2] min-[1280px]:row-[1] min-[1280px]:grid-cols-1 min-[1280px]:gap-7">
          <QuickTasks
            onOpen={setEditingTask}
            // 看今天的單日時間軸時，今天和之前日期的緩緩已經列在時間軸裡，這裡不重複
            inTimeline={offset === 0 && view === 'day' ? alsoTaskIds : undefined}
          />
          <UpcomingSubscriptionsCard todayISO={todayISO} lng={lng} onToast={setToast} />
        </div>

      </div>

      {editing && (
        <EventDialog
          key={editing === 'new' ? 'new' : `${editing.id}-${editingOccurrence ?? ''}`}
          event={editing === 'new' ? null : editing}
          date={viewISO}
          occurrenceDate={editing === 'new' ? undefined : editingOccurrence}
          onClose={() => {
            setEditing(null)
            setEditingOccurrence(undefined)
          }}
        />
      )}
      {editingTask && <TaskDialog key={editingTask.id} task={editingTask} onClose={() => setEditingTask(null)} />}
      {editingRhythm && <RhythmDialog onClose={() => setEditingRhythm(false)} />}
      {viewingShop && <ShoppingDetailDialog entry={viewingShop} onClose={() => setViewingShop(null)} />}
      {toast && <Toast message={toast} onDone={clearToast} />}
    </div>
  )
}

/** 時間軸左側的時間（24 小時制） */
/**
 * 今天的時間軸插入「現在」標記：放在第一個還沒開始的項目前面（全都開始了就放最後）。
 * 標記不算進 flow，空檔與連接線仍依前後兩個真正的項目計算。
 */
function withNowMarker(now: { hhmm: string; min: number } | null, flow: FlowItem[], render: (it: FlowItem, i: number) => ReactNode) {
  // 隔天凌晨的項目淡一點顯示
  const rendered = flow.map((it, i) => {
    const node = render(it, i)
    if (!it.nextDay || !isValidElement(node)) return node
    const el = node as ReactElement<{ className?: string }>
    return cloneElement(el, { className: `${el.props.className ?? ''} opacity-75`, 'data-today-next-day': '' } as Partial<{ className: string }>)
  })
  // 插入的標記：「午夜」分隔線放在第一個隔天凌晨的項目前面；「現在」依排序位置插入
  // （前一天延續過來的段落永遠早於現在；晚睡過了午夜時 min 超過 1440，排在隔天凌晨的項目之間）
  const marks: { at: number; order: number; node: ReactNode }[] = []
  const firstNext = flow.findIndex((it) => it.nextDay)
  if (firstNext >= 0) marks.push({ at: firstNext, order: 0, node: <MidnightDivider key="midnight" /> })
  if (now) {
    const at = flow.findIndex((it) => flowKey(it) > now.min)
    marks.push({ at: at < 0 ? flow.length : at, order: now.min >= 24 * 60 ? -1 : 1, node: <NowMarker key="now" hhmm={now.hhmm} last={at < 0} /> })
  }
  // 從後面插回去；同一個位置時，還沒過午夜的「現在」排在分隔線前面，過了午夜的排在後面
  for (const m of marks.sort((a, b) => b.at - a.at || a.order - b.order)) rendered.splice(m.at, 0, m.node)
  return rendered
}

/** 「午夜」分隔線：下面是隔天凌晨、還在今天清醒時間裡的行程 */
function MidnightDivider() {
  const { t } = useTranslation()
  return (
    <li data-today-midnight className={`${ROW} items-center`}>
      <time dateTime="00:00" className="text-[length:calc(13px*var(--fs))] leading-tight font-semibold text-muted tabular-nums">
        00:00
      </time>
      <span aria-hidden className={`absolute -top-2 -bottom-2 w-0.5 bg-[color:var(--hc-bg-e1eae5)] ${LINE_X}`} />
      <span aria-hidden className="relative z-10 mx-auto size-[calc(8px*var(--fs))] rounded-full bg-[color:var(--hc-line-d9d5ca)] ring-4 ring-paper" />
      <span className="flex items-center gap-2 text-[length:calc(12.5px*var(--fs))] font-semibold text-muted">
        {t('today.midnight')}
        <i aria-hidden className="h-0 flex-1 border-t border-dashed border-[color:var(--hc-line-d9d5ca)]" />
      </span>
    </li>
  )
}

function NowMarker({ hhmm, last }: { hhmm: string; last: boolean }) {
  const { t } = useTranslation()
  return (
    <li data-today-now aria-label={t('today.nowAt', { time: formatTime(hhmm) })} className={`${ROW} items-center`}>
      <time dateTime={hhmm} className="text-[length:calc(13px*var(--fs))] leading-tight font-bold text-sage-dark tabular-nums">
        {formatTime(hhmm)}
      </time>
      <span aria-hidden className={`absolute -top-2 w-0.5 bg-[color:var(--hc-bg-e1eae5)] ${last ? 'bottom-1/2' : '-bottom-2'} ${LINE_X}`} />
      <span aria-hidden className="relative z-10 mx-auto size-[calc(12px*var(--fs))] rounded-full bg-sage ring-4 ring-paper" />
      <span className="flex items-center gap-2 text-[length:calc(12.5px*var(--fs))] font-bold text-sage-dark">
        {t('today.now')}
        <i aria-hidden className="h-px flex-1 bg-sage/40" />
      </span>
    </li>
  )
}

function TimelineTime({ hhmm, compact = false, label }: { hhmm: string; compact?: boolean; label?: string }) {
  const { t } = useTranslation()
  // 前一天延續過來的段落：標「昨天」或開始日期，不顯示「整天」
  if (label) return <span data-today-time-carry className="pt-2 text-[length:calc(12px*var(--fs))] leading-tight font-semibold text-muted">{label}</span>
  // 沒有時間的購物記帳當作整天
  if (!hhmm) return <span className="pt-1.5 text-xs leading-tight font-bold text-muted">{t('calendar.shopping.allDay')}</span>
  return (
    <time dateTime={hhmm} className={`${compact ? '' : 'pt-2'} text-[length:calc(13px*var(--fs))] leading-tight font-semibold text-[color:var(--hc-text-6f7a74)] tabular-nums`}>
      {formatTime(hhmm)}
    </time>
  )
}

/** 一週／兩週檢視：依日期分組列出行程，沒有行程的日子只留一行 */
function RangeList({
  days,
  agenda,
  holidays,
  lng,
  todayISO,
  onEdit,
  onToggleTask,
  onOpenTask,
  onShop,
}: {
  days: string[]
  agenda: (iso: string) => TimelineItem[]
  holidays: (iso: string) => HolidayEntry[]
  lng: string | undefined
  todayISO: string
  onEdit: (e: CalendarEvent, dayISO: string) => void
  onToggleTask: (task: Task) => void
  onOpenTask: (task: Task) => void
  onShop: (x: ShoppingEntry) => void
}) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const range = useRangeText()
  const fmt = useMemo(() => new Intl.DateTimeFormat(lng, { month: 'numeric', day: 'numeric', weekday: 'short' }), [lng])
  return (
    <ol className="grid gap-1.5">
      {days.map((d) => {
        const evs = agenda(d)
        const hols = holidays(d)
        const label = fmt.format(new Date(`${d}T00:00`))
        const isToday = d === todayISO
        return (
          <li key={d} className="grid grid-cols-[calc(96px*var(--fs))_1fr] items-start gap-3">
            <div className={`pt-2 text-xs font-bold ${isToday ? 'text-sage-dark' : 'text-muted'}`}>
              {label}
              {isToday && <span className="mt-1 block w-fit rounded-full bg-sage px-1.5 py-px text-[length:calc(10px*var(--fs))] text-on-sage">{t('today.todayBadge')}</span>}
            </div>
            {evs.length === 0 && hols.length === 0 ? (
              <span className="py-2 text-[length:calc(11px*var(--fs))] text-[color:var(--hc-text-a5b0aa)]">{t('today.rangeEmpty')}</span>
            ) : (
              <ul className="grid gap-1.5">
                {hols.map((h) => (
                  <li key={h.id}>
                    <HolidayCard compact holiday={h} />
                  </li>
                ))}
                {evs.map((it) => {
                  if (it.kind === 'task')
                    return (
                      <li key={it.id}>
                        <TimelineTaskCard compact entry={it.entry} onToggle={onToggleTask} onOpen={onOpenTask} />
                      </li>
                    )
                  if (it.kind === 'shopping')
                    return (
                      <li key={it.id}>
                        <ShoppingCard compact entry={it.entry} onOpen={onShop} />
                      </li>
                    )
                  const e = it.event
                  return (
                  <li key={it.id}>
                    <button
                      type="button"
                      onClick={() => onEdit(e, d)}
                      className="w-full rounded-xl border-l-4 px-3 py-2 text-left transition hover:-translate-y-px"
                      data-today-event={e.id}
                      style={{ background: tc.bg(TODAY_EVENT_BG), borderLeftColor: todayAccent(tc, e) }}
                    >
                      <strong className="block text-[length:calc(13px*var(--fs))] text-ink">
                        {e.title}
                      </strong>
                      <small className="text-[length:calc(11px*var(--fs))] text-muted">
                        {range(e)} {shownNote(e.note) && `· ${e.note}`}
                      </small>
                    </button>
                  </li>
                  )
                })}
              </ul>
            )}
          </li>
        )
      })}
    </ol>
  )
}

/**
 * 時間軸上排了時間的待辦：標示來源「待辦」與預估時段，左側可直接一鍵打勾完成，點文字在這一頁原地打開編輯。
 */
function TimelineTaskCard({ entry, compact = false, onToggle, onOpen }: { entry: ScheduledTask; compact?: boolean; onToggle: (task: Task) => void; onOpen: (task: Task) => void }) {
  const { t } = useTranslation()
  const { task, start, end } = entry
  const tc = useThemedColors()
  // 今天有指定時間、時間已過還沒完成：標上「已過指定時間」，看起來不像一般的靜態文字
  const now = useNow()
  const pastTime = isPastTime(task, toLocalISO(now), nowHHMMOf(now))
  return (
    <div
      className={`flex items-start gap-2.5 rounded-xl border border-dashed border-[color:var(--hc-line-cfdcd4)] text-left transition hover:-translate-y-px ${compact ? 'px-3 py-2' : 'px-4 py-3.5'}`}
      style={{ background: tc.bg(TODAY_TASK_BG) }}
    >
      <button
        type="button"
        aria-label={`${t('tasks.markDone')}：${task.title}`}
        title={t('tasks.markDone')}
        onClick={() => onToggle(task)}
        className="tap-target mt-1 grid size-5 shrink-0 place-items-center rounded-full border-2 border-[color:var(--hc-line-cfd8d3)] bg-paper/70 text-on-sage hover:border-sage"
      />
      <button
        type="button"
        data-timeline-task={task.id}
        title={t('today.editTask', { title: task.title })}
        onClick={() => onOpen(task)}
        className="block min-w-0 flex-1 text-left"
      >
        <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-paper/70 px-2 py-0.5 text-[length:calc(10.5px*var(--fs))] font-bold text-sage-dark">
          <Icon name="tasks" className="size-[1.3em]" />
          {t('today.taskSource')}
        </span>
        <strong className={`block font-bold ${compact ? 'text-[length:calc(13px*var(--fs))]' : 'text-[length:calc(15px*var(--fs))]'}`} style={{ color: 'var(--color-ink)' }}>
          {task.title}
        </strong>
        {pastTime && (
          <span data-past-time className="mt-1 inline-flex items-center gap-1 rounded-full bg-[color:var(--hc-bg-f3ecdf)] px-2 py-0.5 text-[length:calc(10.5px*var(--fs))] font-semibold text-[color:var(--hc-text-7d6a48)]">
            <Icon name="clock" className="size-[1.3em]" />
            {t('tasks.pastTime.badge')}
          </span>
        )}
        <small className="mt-1 block text-[length:calc(12px*var(--fs))] text-muted tabular-nums">
          {formatTime(start)}–{formatTime(end)}
          {task.loc && ` · ${task.loc}`}
        </small>
      </button>
    </div>
  )
}

function diffMin(a: string, b: string) {
  const m = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5))
  return m(b) - m(a)
}

function QuickTasks({
  className = '',
  onOpen,
  inTimeline,
}: {
  className?: string
  onOpen: (task: Task) => void
  /** 已經列在時間軸「今天也要留意」的緩緩 id，這裡不重複列出 */
  inTimeline?: ReadonlySet<string>
}) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const tasks = useAppStore((s) => liveTasks(s.tasks))
  const toggleTask = useAppStore((s) => s.toggleTask)
  const addTask = useAppStore((s) => s.addTask)
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const inventory = useAppStore((s) => s.inventory)
  const lowCount = inventory.filter(isLow).length
  // 側邊欄「庫存與提醒」的數字還包含即將到期／該汰換的用品；這裡把差額說清楚，兩邊數字才對得起來
  const todayISO = toLocalISO(useNow())
  // 今天到期 → 已逾期 → 有排近期日期 → 未排期，取前 5 筆
  const top = useMemo(() => prioritizeQuickTasks(inTimeline ? tasks.filter((x) => !inTimeline.has(x.id)) : tasks, todayISO, 5), [tasks, todayISO, inTimeline])
  const hiddenCount = inTimeline?.size ?? 0
  const dueCount = inventory.filter((x) => !isLow(x) && isDue(x, todayISO)).length

  // 沒寫日期就排今天；寫了「明天下午三點」就照寫的排
  const parsed = parseQuickTask(title)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    addTask({ title: parsed.title, loc: '', date: parsed.date ?? toLocalISO(), time: parsed.time ?? '' })
    setTitle('')
    setOpen(false)
  }

  return (
    <section className={`${card} ${className}`}>
      <div className="mb-5 flex items-center justify-between">
        <h2 className={cardTitle}>{t('today.quick')}</h2>
        <Link to="/tasks" className={linkBtn}>
          {t('today.all')}
        </Link>
      </div>
      {lowCount + dueCount > 0 && (
        <Link data-inv-alert to="/inventory" className="mb-2 flex items-start gap-2 rounded-xl bg-[color:var(--hc-bg-eef6f0)] px-3.5 py-2.5 text-[length:calc(12px*var(--fs))] font-semibold text-sage-dark hover:bg-sage-light">
          <Icon name="box" className="mt-px size-[1.4em] shrink-0" />
          <span className="min-w-0">
            {lowCount > 0 ? t('today.lowStock', { count: lowCount }) : t('today.dueStock', { count: dueCount })}
            {lowCount > 0 && dueCount > 0 && (
              <small data-inv-alert-extra className="mt-0.5 block text-[length:calc(11px*var(--fs))] font-medium text-muted">
                {t('today.dueStockAlso', { count: dueCount, total: lowCount + dueCount })}
              </small>
            )}
          </span>
        </Link>
      )}
      {top.length === 0 ? (
        lowCount + dueCount === 0 && (
          <p className="py-2.5 text-[length:calc(11px*var(--fs))] text-[color:var(--hc-text-a5b0aa)]">{hiddenCount > 0 ? t('today.quickInTimeline') : t('today.quickEmpty')}</p>
        )
      ) : (
        <ul>
          {top.map((task) => (
            <li
              key={task.id}
              className="mb-2 flex items-center gap-3 rounded-xl px-3.5 py-3 last:mb-0"
              style={{ background: tc.bg(TODAY_TASK_BG) }}
            >
              <button type="button" aria-label={t('tasks.markDone')} onClick={() => toggleTask(task.id)} className="size-4.5 shrink-0 rounded-full border-2 border-[color:var(--hc-line-cfd8d3)] bg-paper/60 hover:border-sage" />
              <button
                type="button"
                data-quick-task={task.id}
                aria-label={t('today.editTask', { title: task.title })}
                onClick={() => onOpen(task)}
                className="min-w-0 flex-1 text-left text-[length:calc(14px*var(--fs))] font-semibold hover:text-sage-dark"
              >
                {task.title}
              </button>
            </li>
          ))}
        </ul>
      )}
      {open ? (
        <form onSubmit={submit} className="mt-4 flex gap-2">
          <input
            autoFocus
            aria-label={t('today.quickPlaceholder')}
            placeholder={t('today.quickPlaceholder')}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
            aria-describedby={parsed.date ? 'today-quick-parse' : undefined}
            className="min-w-0 flex-1 rounded-(--radius-control) border border-line bg-field px-3 py-2 text-[length:calc(13px*var(--fs))] outline-none focus:border-sage"
          />
          <Button type="submit">{t('common.add')}</Button>
        </form>
      ) : null}
      {open && <QuickParseHint parsed={parsed} id="today-quick-parse" />}
      {!open && (
        <button type="button" onClick={() => setOpen(true)} className={`${linkBtn} mt-4`}>
          {t('today.quickAdd')}
        </button>
      )}
    </section>
  )
}

/** 3 天內（含今天、明天、後天）即將扣款的訂閱提醒，只在有到期項目時顯示，並可一鍵記進帳本 */
function UpcomingSubscriptionsCard({ todayISO, lng, onToast }: { todayISO: string; lng: string | undefined; onToast: (msg: string) => void }) {
  const { t } = useTranslation()
  const subs = useAppStore((s) => s.subscriptions)
  const shopping = useAppStore((s) => s.shopping)
  const archives = useAppStore((s) => s.archives)
  const recordSubscriptionExpense = useAppStore((s) => s.recordSubscriptionExpense)
  const dueSoon = useMemo(() => upcomingSubscriptions(subs, todayISO, 3), [subs, todayISO])
  if (dueSoon.length === 0) return null

  const dueText = (days: number) => (days === 0 ? t('subs.soon.today') : days === 1 ? t('subs.soon.tomorrow') : t('subs.soon.inDays', { count: days }))

  return (
    <section data-today-subs-soon className={card}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-[length:calc(15px*var(--fs))] font-bold">
          <Icon name="subscription" className="text-sage" />
          {t('today.subsSoon.title')}
        </h2>
        <Link to="/subscriptions" className={linkBtn}>
          {t('today.subsSoon.manage')}
        </Link>
      </div>
      <ul className="grid gap-2.5">
        {dueSoon.map(({ sub, date, daysLeft }) => {
          const logged = isSubscriptionLogged(sub.id, date, shopping, archives)
          const st = SUB_STYLE[sub.cat]
          return (
            <li key={sub.id} className="flex items-center justify-between gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full" style={{ background: st.bg, color: st.fg }}>
                  <Icon name={st.icon} className="size-[1.2em]" />
                </span>
                <div className="min-w-0">
                  <strong className="block truncate text-[length:calc(13.5px*var(--fs))] font-bold">{sub.name}</strong>
                  <small className="block text-[length:calc(11px*var(--fs))] text-muted tabular-nums">
                    {dueText(daysLeft)} · {formatCurrency(sub.amount, sub.currency, lng ?? 'zh-TW')}
                  </small>
                </div>
              </div>
              {sub.amount > 0 && (
                logged ? (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-sage-light px-2.5 py-1 text-[length:calc(10.5px*var(--fs))] font-bold text-sage-dark">
                    <Icon name="check" className="size-[1.1em]" />
                    {t('subs.recordedBadge')}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const created = recordSubscriptionExpense(sub.id, date)
                      if (created) onToast(t('subs.recordedToast', { name: sub.name, date }))
                    }}
                    className="shrink-0 rounded-full border border-sage/40 bg-paper px-2.5 py-1 text-[length:calc(11px*var(--fs))] font-bold text-sage-dark transition hover:border-sage hover:bg-sage-light"
                  >
                    {t('subs.recordExpense')}
                  </button>
                )
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** 時間軸上每一列右上角的小標籤：一眼看出來自哪個功能（行程、緩緩、訂閱、庫存） */
const MODULE_TAG = {
  event: { bg: '#e3f1ea', fg: '#3f7a5c', key: 'today.also.tagEvent' },
  task: { bg: '#fff1c1', fg: '#80621a', key: 'today.also.tagTask' },
  sub: { bg: '#ece6fb', fg: '#66529f', key: 'today.also.tagSub' },
  inv: { bg: '#ffe6d1', fg: '#a8522e', key: 'today.also.tagInv' },
} as const
/** 「今天也要留意」左側圓形徽章的粉彩底色（跟圖示庫的貼紙一樣鎖定原色） */
const ALSO_BADGE = { task: '#fff1c1', sub: '#e4dbfa', inv: '#ffe3c4' } as const

function ModuleTag({ kind }: { kind: keyof typeof MODULE_TAG }) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const m = MODULE_TAG[kind]
  return (
    <span data-module-tag={kind} className="shrink-0 rounded-full px-2 py-0.5 text-[length:calc(10.5px*var(--fs))] font-bold whitespace-nowrap" style={{ background: tc.bg(m.bg), color: tc.fg(m.fg) }}>
      {t(m.key)}
    </span>
  )
}

/**
 * 時間軸最上方的「今天也要留意」：沒排時間的緩緩、這天扣款的訂閱、要補貨或快到期的用品。
 * 跟時間軸同一套三欄排法（左邊時間、中間圓形徽章、右邊卡片），每一列標出來自哪個功能。
 * 之前日期沒完成的緩緩只輕輕寫「之前排的，慢慢來就好」，不用紅字標逾期。
 */
function TodayAlsoList({
  items,
  moreTasks,
  moreInv,
  isToday,
  lng,
  hasFlow,
  onToggleTask,
  onOpenTask,
}: {
  items: TodayAlsoItem[]
  moreTasks: number
  moreInv: number
  isToday: boolean
  lng: string | undefined
  hasFlow: boolean
  onToggleTask: (task: Task) => void
  onOpenTask: (task: Task) => void
}) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const when = (it: TodayAlsoItem) => {
    if (it.kind === 'task') return it.earlier ? t('today.also.whenEarlier') : t('today.also.whenAllDay')
    if (it.kind === 'sub') return isToday ? t('today.todayBadge') : t('today.also.whenAllDay')
    if (!it.due) return t('today.also.whenRestock')
    return it.due.daysLeft <= 0 ? t('today.todayBadge') : t('today.also.whenDays', { count: it.due.daysLeft })
  }
  const invText = (it: Extract<TodayAlsoItem, { kind: 'inv' }>) => {
    // 該更換的用品（牙刷、濾心）說「該更換」，有期限的說「到期」
    const r = it.due?.kind === 'replace'
    const due = it.due
      ? it.due.daysLeft < 0
        ? t(r ? 'today.also.invReplacePast' : 'today.also.invPast')
        : it.due.daysLeft === 0
          ? t(r ? 'today.also.invReplaceToday' : 'today.also.invDueToday')
          : t(r ? 'today.also.invReplaceIn' : 'today.also.invDueIn', { count: it.due.daysLeft })
      : ''
    return [it.low ? t('today.also.invLow') : '', due].filter(Boolean).join(' · ')
  }
  const cardCls = 'flex min-w-0 items-start gap-2.5 rounded-xl border border-line px-4 py-3 text-left transition hover:-translate-y-px'
  const titleCls = 'block min-w-0 flex-1 text-[length:calc(14px*var(--fs))] font-bold text-ink'
  const subCls = 'mt-0.5 block text-[length:calc(12px*var(--fs))] text-muted tabular-nums'

  return (
    <div className={hasFlow ? 'mb-6' : ''}>
      <h3 className="mb-3 text-[length:calc(12px*var(--fs))] font-bold tracking-wide text-[color:var(--hc-text-8c9993)]">{t('today.also.title')}</h3>
      <ul aria-label={t('today.also.title')} data-today-also className="grid gap-3">
        {items.map((it) => (
          <li key={it.id} data-today-also-item={it.kind} className={`${ROW} items-start`}>
            <span className="pt-2 text-[length:calc(12px*var(--fs))] leading-tight font-bold text-muted">{when(it)}</span>
            <IconBadge name={it.kind === 'task' ? 'tasks' : it.kind === 'sub' ? 'subscription' : 'inventory'} bg={ALSO_BADGE[it.kind]} />
            {it.kind === 'task' ? (
              <div className={cardCls} style={{ background: tc.bg(TODAY_TASK_BG) }}>
                <button
                  type="button"
                  aria-label={`${t('tasks.markDone')}：${it.task.title}`}
                  title={t('tasks.markDone')}
                  onClick={() => onToggleTask(it.task)}
                  className="tap-target mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 border-[color:var(--hc-line-cfd8d3)] bg-paper/70 hover:border-sage"
                />
                <button type="button" data-also-task={it.task.id} title={t('today.editTask', { title: it.task.title })} onClick={() => onOpenTask(it.task)} className="block min-w-0 flex-1 text-left">
                  <span className="flex items-start gap-2">
                    <strong className={titleCls}>{it.task.title}</strong>
                    <ModuleTag kind="task" />
                  </span>
                  {(it.earlier || it.task.loc) && <small className={subCls}>{it.earlier ? t('today.also.earlier') : it.task.loc}</small>}
                </button>
              </div>
            ) : it.kind === 'sub' ? (
              <Link to="/subscriptions" data-also-sub={it.sub.id} className={`${cardCls} bg-surface`}>
                <span className="block min-w-0 flex-1">
                  <span className="flex items-start gap-2">
                    <strong className={titleCls}>{it.sub.name}</strong>
                    <ModuleTag kind="sub" />
                  </span>
                  <small className={subCls}>
                    {t('today.also.subCharge', { amount: formatCurrency(it.sub.amount, it.sub.currency, lng ?? 'zh-TW') })}
                    {it.logged && ` · ${t('subs.recordedBadge')}`}
                  </small>
                </span>
              </Link>
            ) : (
              <Link to="/inventory" data-also-inv={it.item.id} className={`${cardCls} bg-surface`}>
                <span className="block min-w-0 flex-1">
                  <span className="flex items-start gap-2">
                    <strong className={titleCls}>{it.item.name}</strong>
                    <ModuleTag kind="inv" />
                  </span>
                  <small className={subCls}>{invText(it)}</small>
                </span>
              </Link>
            )}
          </li>
        ))}
      </ul>
      {(moreTasks > 0 || moreInv > 0) && (
        <p className="mt-2 flex flex-wrap gap-x-4 pl-[calc(48px*var(--fs)+36px*var(--fs)+1.5rem)]">
          {moreTasks > 0 && (
            <Link to="/tasks" className={linkBtn}>
              {t('today.also.moreTasks', { count: moreTasks })}
            </Link>
          )}
          {moreInv > 0 && (
            <Link to="/inventory" className={linkBtn}>
              {t('today.also.moreInv', { count: moreInv })}
            </Link>
          )}
        </p>
      )}
    </div>
  )
}

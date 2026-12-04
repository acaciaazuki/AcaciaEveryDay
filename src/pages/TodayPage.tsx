import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { BATCH_NOTES as ALL_BATCH_NOTES } from '../i18n/cross'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { Icon } from '../components/AcaciaIcons'
import { EventIconBadge } from '../components/EventIcon'
import { EventDialog, RhythmDialog } from '../components/LazyDialogs'
import { HolidayCard } from '../components/HolidayAgenda'
import { Toast } from '../components/Toast'
import { TodayHero } from '../components/TodayHero'
import { WeatherArt } from '../components/WeatherArt'
import { ShoppingBadge, ShoppingCard, ShoppingDetailDialog } from '../components/ShoppingAgenda'
import { addDays, dateRange, toLocalISO } from '../core/date'
import { formatCurrency } from '../core/format'
import type { CalendarEvent, Task } from '../core/schema'
import { agendaOn, indexAgendaByDays, type AgendaItem, type ShoppingEntry } from '../core/shoppingAgenda'
import { isSubscriptionLogged, SUB_STYLE, upcoming as upcomingSubscriptions } from '../core/subscriptions'
import { busyTimesOnDay, dayRhythm, greetingKey, hours, rhythmTimes } from '../core/today'
import { useRangeText } from '../hooks/useRangeText'
import { isLow } from '../core/inventory'
import { formatTime } from '../core/time'
import { useNow } from '../hooks/useNow'
import { useShoppingByDate } from '../hooks/useShoppingAgenda'
import { useHolidaysByDate } from '../hooks/useHolidays'
import type { HolidayEntry } from '../core/holidays'
import { useAppStore } from '../store/useAppStore'
import { liveEvents } from '../core/trash'
import { liveTasks, scheduledTasksOn, type ScheduledTask } from '../core/tasks'
import { useThemedColors } from '../theme/useThemedColors'

type View = 'day' | 'week' | 'two'
/** 時間軸的一列：行程、購物記帳，或排了時間的待辦（來源標示「待辦」，點了前往稍後辦） */
type TimelineItem = AgendaItem | { kind: 'task'; id: string; start: string; entry: ScheduledTask }
const VIEW_DAYS: Record<View, number> = { day: 1, week: 7, two: 14 }
const VIEWS: View[] = ['day', 'week', 'two']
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
/** 卡片右上角與底部的小連結（查看完整日程、加一個行程、調整、全部、新增待辦），跟著字體設定縮放 */
const linkBtn = 'text-[length:calc(14px*var(--fs))] font-semibold text-sage hover:text-sage-dark'
/** 字級 14px（跟著字體設定縮放） */
const TEXT_14 = 'text-[length:calc(14px*var(--fs))]'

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
  const { wake, sleep } = rhythmTimes(settings)
  const [editingRhythm, setEditingRhythm] = useState(false)
  const [editing, setEditing] = useState<CalendarEvent | 'new' | null>(null)
  const [editingOccurrence, setEditingOccurrence] = useState<string | undefined>(undefined)
  const [toast, setToast] = useState<string | null>(null)
  const clearToast = useCallback(() => setToast(null), [])
  const handleToggleTimelineTask = (task: Task) => {
    const created = toggleTask(task.id, todayISO)
    if (created) setToast(t('tasks.recurrence.created', { date: created.date }))
  }
  const [offset, setOffset] = useState(0) // 目前看的日期，相對今天的天數
  const [view, setView] = useState<View>('day')
  // 購物記帳連動進來的行程（唯讀）
  const shopByDate = useShoppingByDate()
  const [viewingShop, setViewingShop] = useState<ShoppingEntry | null>(null)
  // 匯入的國定假日（唯讀），顯示在時間軸最上面
  const holidaysByDate = useHolidaysByDate()

  const now = useNow()
  const todayISO = toLocalISO(now)
  const viewISO = addDays(todayISO, offset)
  const span = VIEW_DAYS[view]
  const days = useMemo(() => dateRange(viewISO, span), [viewISO, span])
  // 一次建好當期所有日期（1／7／14 天）的行程與購物索引，避免統計與時間軸重複掃描全部行程
  const agendaByDate = useMemo(() => indexAgendaByDays(allEvents, shopByDate, days), [allEvents, shopByDate, days])
  // 節奏與空檔：依當天的個人行程，加上排了時間的待辦（沒填時長算 30 分鐘）計算
  // 跨日（含跨午夜）的行程只算這一天那一段；待辦跟行程重疊的時段只算一次（dayRhythm 會合併重疊），不會重複扣除
  const { timelineByDate, rangeCount, rhythm, freeMinutes } = useMemo(() => {
    const tlMap = new Map<string, TimelineItem[]>()
    let count = 0
    let free = 0
    let viewRhythm = dayRhythm([], wake, sleep)
    for (const d of days) {
      const dayAgenda = agendaByDate.get(d) ?? agendaOn(allEvents, shopByDate, d)
      // 「個行程」只算真正的行程；購物記帳只是順便顯示在時間軸上，不算進行程數
      for (const item of dayAgenda) if (item.kind === 'event') count++
      const dayTasks = scheduledTasksOn(tasks, d)
      const busy = [...busyTimesOnDay(allEvents, d), ...dayTasks.map(({ start, end }) => ({ start, end }))]
      const r = dayRhythm(busy, wake, sleep)
      free += r.freeMinutes
      if (d === viewISO) viewRhythm = r

      if (dayTasks.length === 0) {
        tlMap.set(d, dayAgenda)
      } else {
        // 跨日行程維持排在最前面（跟行事曆一樣），其餘依開始時間穩定排序
        const isMulti = (i: TimelineItem) => i.kind === 'event' && i.span.pos !== 'single'
        const list: TimelineItem[] = dayAgenda
        const extra = dayTasks.map((x): TimelineItem => ({ kind: 'task', id: `task-${x.task.id}`, start: x.start, entry: x }))
        const multi = list.filter(isMulti)
        const rest = [...list.filter((i) => !isMulti(i)), ...extra]
        const order = new Map(rest.map((i, n) => [i, n]))
        rest.sort((a, b) => a.start.localeCompare(b.start) || order.get(a)! - order.get(b)!)
        tlMap.set(d, [...multi, ...rest])
      }
    }
    return { timelineByDate: tlMap, rangeCount: count, rhythm: viewRhythm, freeMinutes: free }
  }, [days, agendaByDate, allEvents, shopByDate, tasks, wake, sleep, viewISO])

  const timeline = (d: string): TimelineItem[] => timelineByDate.get(d) ?? []
  const items = timeline(viewISO)
  const openTasks = useMemo(() => tasks.filter((x) => !x.done), [tasks])
  const lng = i18n.resolvedLanguage
  const { dateLabel, shortDate, weekdayDateLabel } = useMemo(() => {
    const d = new Date(`${viewISO}T00:00`)
    return {
      dateLabel: new Intl.DateTimeFormat(lng, { dateStyle: 'full' }).format(d),
      shortDate: new Intl.DateTimeFormat(lng, { month: 'long', day: 'numeric' }).format(d),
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
        onPrev={() => setOffset(offset - span)}
        onNext={() => setOffset(offset + span)}
        onBackToToday={offset !== 0 ? () => setOffset(0) : undefined}
        // 鼓勵文字依安排多寡換句：完全空白、排得很滿（平均每天空檔不到 2 小時）、一般
        mood={rangeCount === 0 && openTasks.length === 0 ? 'empty' : freeMinutes < 120 * span ? 'busy' : 'normal'}
        stats={[
          { value: rangeCount, label: t('today.statEvents') },
          { value: openTasks.length, label: t('today.statTasks') },
          { value: `${hours(freeMinutes)}h`, label: t('today.statFree') },
        ]}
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
        三張卡片的排法：
        - 手機與中屏：時間軸 → 今天的節奏 → 順手完成，先看當下的行程，節奏與待辦在下方輔助
        - 1001–1279px：時間軸在上方橫跨整列，節奏、順手完成在下方並排
        - 1280px 以上：時間軸在左（約 70%），節奏與順手完成疊在右欄（340px）
      */}
      <div className="grid gap-6 min-[1001px]:grid-cols-2 min-[1280px]:grid-cols-[minmax(0,1fr)_340px] min-[1280px]:grid-rows-[auto_1fr] min-[1280px]:gap-7">
        <section className={`${card} min-[1001px]:col-[1/-1] min-[1280px]:col-[1] min-[1280px]:row-[1/3] min-[1280px]:self-start`}>
          <div className="mb-7 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
            <h2 className={cardTitle}>{offset === 0 && view === 'day' ? t('today.timeline') : t('today.timelineOther')}</h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
              <div role="group" aria-label={t('today.viewLabel')} className="flex rounded-full bg-[color:var(--hc-bg-f1efe9)] p-1">
                {VIEWS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                    className={`rounded-full px-3.5 py-1.5 font-bold whitespace-nowrap transition ${TEXT_14} ${view === v ? 'bg-sage-light text-sage-dark shadow-soft' : 'text-muted hover:text-ink'}`}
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
              onShop={setViewingShop}
            />
          ) : items.length === 0 ? (
            <button
              type="button"
              onClick={() => {
                setEditingOccurrence(undefined)
                setEditing('new')
              }}
              className="w-full rounded-xl border border-dashed border-line py-8 text-center text-muted hover:bg-oat"
            >
              {offset === 0 ? t('today.timelineEmpty') : t('today.timelineEmptyOther')}
            </button>
          ) : (
            <ol className="grid gap-4">
              {items.map((it, i) => {
                const next = items.at(i + 1)
                if (it.kind === 'task')
                  return (
                    <li key={it.id} className="relative grid grid-cols-[calc(48px*var(--fs))_calc(36px*var(--fs))_1fr] items-start gap-x-3">
                      <TimelineTime hhmm={it.start} />
                      <span aria-hidden className="relative z-10 grid size-[calc(36px*var(--fs))] place-items-center rounded-full bg-[color:var(--hc-bg-eef6f0)] text-sage-dark ring-4 ring-paper">
                        <Icon name="tasks" className="size-[1.4em]" />
                      </span>
                      {next && <span aria-hidden className="absolute top-[calc(36px*var(--fs)+0.25rem)] -bottom-2 left-[calc(48px*var(--fs)+0.75rem+18px*var(--fs)-1px)] w-0.5 bg-[color:var(--hc-bg-e1eae5)]" />}
                      <TimelineTaskCard entry={it.entry} onToggle={handleToggleTimelineTask} />
                    </li>
                  )
                if (it.kind === 'shopping')
                  return (
                    <li key={it.id} className="relative grid grid-cols-[calc(48px*var(--fs))_calc(36px*var(--fs))_1fr] items-start gap-x-3">
                      <TimelineTime hhmm={it.start} />
                      <ShoppingBadge className="relative z-10 ring-4 ring-paper" />
                      {next && <span aria-hidden className="absolute top-[calc(36px*var(--fs)+0.25rem)] -bottom-2 left-[calc(48px*var(--fs)+0.75rem+18px*var(--fs)-1px)] w-0.5 bg-[color:var(--hc-bg-e1eae5)]" />}
                      <ShoppingCard entry={it.entry} onOpen={setViewingShop} />
                    </li>
                  )
                const e = it.event
                // 跨日行程用這一天那一段的結束時間（第一天到午夜，不算空檔）
                const endHere = it.span.end
                const gap = next && endHere && next.start > endHere ? diffMin(endHere, next.start) : 0
                return (
                  <li key={e.id} className="relative grid grid-cols-[calc(48px*var(--fs))_calc(36px*var(--fs))_1fr] items-start gap-x-3">
                    <TimelineTime hhmm={it.span.start} />
                    <EventIconBadge event={e} className="relative z-10 ring-4 ring-paper" />
                    {/* 垂直時間軸線：從這顆徽章連到下一顆 */}
                    {next && <span aria-hidden className="absolute top-[calc(36px*var(--fs)+0.25rem)] -bottom-2 left-[calc(48px*var(--fs)+0.75rem+18px*var(--fs)-1px)] w-0.5 bg-[color:var(--hc-bg-e1eae5)]" />}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingOccurrence(viewISO)
                        setEditing(e)
                      }}
                      className="rounded-xl border-l-4 px-5 py-4 text-left transition hover:-translate-y-px"
                      style={{ background: tc.card(e.bgColor || '#f1f5f1', e.titleColor).bg, borderLeftColor: tc.fg(e.titleColor || '#93b8a4') }}
                    >
                      <h3 className="text-[length:calc(15px*var(--fs))] font-bold" style={{ color: tc.card(e.bgColor || '#f1f5f1', e.titleColor).text || 'var(--color-ink)' }}>
                        {e.title}
                      </h3>
                      <small className="mt-1.5 block text-[length:calc(12.5px*var(--fs))] text-muted tabular-nums">
                        {range(e)} {shownNote(e.note) && `· ${e.note}`}
                      </small>
                    </button>
                    {gap >= 30 && (
                      <p className="col-start-3 flex items-center gap-1.5 py-1.5 pl-1 text-[length:calc(12px*var(--fs))] text-[color:var(--hc-text-939b96)]">
                        <Icon name="cloud" className="size-[1.8em]" />
                        {t('today.gap')} · {hours(gap)}h
                      </p>
                    )}
                  </li>
                )
              })}
            </ol>
          )}
          {(view !== 'day' || items.length > 0) && (
            <button
              type="button"
              onClick={() => {
                setEditingOccurrence(undefined)
                setEditing('new')
              }}
              className={`${linkBtn} mt-6`}
            >
              {t('today.addOne')}
            </button>
          )}
        </section>

        <section className={`${card} min-[1280px]:col-[2] min-[1280px]:row-[1]`}>
          <div className="mb-5 flex items-center justify-between gap-2">
            <h2 className={cardTitle}>{offset === 0 ? t('today.rhythm') : t('today.rhythmOn', { date: shortDate })}</h2>
            <button type="button" onClick={() => setEditingRhythm(true)} aria-label={t('rhythm.edit')} className={linkBtn}>
              {t('rhythm.editShort')}
            </button>
          </div>
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <strong className="text-[length:calc(20px*var(--fs))] font-semibold tracking-wide tabular-nums">
                {formatTime(rhythm.start)} <span className="font-normal text-[color:var(--hc-text-a8b1ac)]">–</span> {formatTime(rhythm.end)}
              </strong>
              {/* 有行程早於起床或晚於就寢時，區間跟著行程延伸，並註明原本設定的作息 */}
              <small data-rhythm-range className="mt-1 block text-[length:calc(12px*var(--fs))] text-muted">
                {rhythm.extended ? t('today.rhythmExtended', { wake: formatTime(wake), sleep: formatTime(sleep) }) : t('today.rhythmRange')}
              </small>
            </div>
            <WeatherArt variant="night" cloud={false} className="w-[calc(52px*var(--fs))] shrink-0" />
          </div>
          <div
            role="meter"
            aria-label={t('today.busy', { h: hours(rhythm.busyMinutes) })}
            aria-valuemin={0}
            aria-valuemax={rhythm.totalMinutes}
            aria-valuenow={rhythm.busyMinutes}
            className="mb-4 h-2.5 overflow-hidden rounded-full bg-[color:var(--hc-bg-ebe8e0)]"
          >
            <div className="h-full rounded-full bg-sage transition-[width] duration-500" style={{ width: `${(rhythm.busyMinutes / rhythm.totalMinutes) * 100}%` }} />
          </div>
          {/* 圖例：深綠＝已安排、淺色＝空檔 */}
          <div className="flex flex-wrap justify-between gap-x-4 gap-y-2 text-[length:calc(12.5px*var(--fs))] text-[color:var(--hc-text-66726c)]">
            <span className="inline-flex items-center gap-2">
              <i aria-hidden className="size-2.5 rounded-full bg-sage" />
              {t('today.busy', { h: hours(rhythm.busyMinutes) })}
            </span>
            <span className="inline-flex items-center gap-2 font-semibold text-sage-dark">
              <i aria-hidden className="size-2.5 rounded-full bg-[color:var(--hc-bg-ebe8e0)] ring-1 ring-[color:var(--hc-line-d9d5ca)]" />
              {t('today.free', { h: hours(rhythm.freeMinutes) })}
            </span>
          </div>
        </section>

        <div className="grid content-start gap-6 min-[1280px]:col-[2] min-[1280px]:row-[2] min-[1280px]:gap-7">
          <QuickTasks />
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
      {editingRhythm && <RhythmDialog onClose={() => setEditingRhythm(false)} />}
      {viewingShop && <ShoppingDetailDialog entry={viewingShop} onClose={() => setViewingShop(null)} />}
      {toast && <Toast message={toast} onDone={clearToast} />}
    </div>
  )
}

/** 時間軸左側的時間（24 小時制） */
function TimelineTime({ hhmm }: { hhmm: string }) {
  const { t } = useTranslation()
  // 沒有時間的購物記帳當作整天
  if (!hhmm) return <span className="pt-1.5 text-xs leading-tight font-bold text-muted">{t('calendar.shopping.allDay')}</span>
  return (
    <time dateTime={hhmm} className="pt-2 text-[length:calc(13px*var(--fs))] leading-tight font-semibold text-[color:var(--hc-text-6f7a74)] tabular-nums">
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
  onShop,
}: {
  days: string[]
  agenda: (iso: string) => TimelineItem[]
  holidays: (iso: string) => HolidayEntry[]
  lng: string | undefined
  todayISO: string
  onEdit: (e: CalendarEvent, dayISO: string) => void
  onToggleTask: (task: Task) => void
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
                        <TimelineTaskCard compact entry={it.entry} onToggle={onToggleTask} />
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
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => onEdit(e, d)}
                      className="w-full rounded-xl border-l-4 px-3 py-2 text-left transition hover:-translate-y-px"
                      style={{ background: tc.card(e.bgColor || '#f1f5f1', e.titleColor).bg, borderLeftColor: tc.fg(e.titleColor || '#93b8a4') }}
                    >
                      <strong className="block text-[length:calc(13px*var(--fs))]" style={{ color: tc.card(e.bgColor || '#f1f5f1', e.titleColor).text || 'var(--color-ink)' }}>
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
 * 時間軸上排了時間的待辦：標示來源「待辦」與預估時段，左側可直接一鍵打勾完成，點文字前往稍後辦編輯。
 */
function TimelineTaskCard({ entry, compact = false, onToggle }: { entry: ScheduledTask; compact?: boolean; onToggle: (task: Task) => void }) {
  const { t } = useTranslation()
  const { task, start, end } = entry
  const cardStyle = useThemedColors().card(task.bgColor && task.bgColor !== '#ffffff' ? task.bgColor : '#f6f5f0', task.titleColor)
  return (
    <div
      className={`flex items-start gap-2.5 rounded-xl border border-dashed border-[color:var(--hc-line-cfdcd4)] text-left transition hover:-translate-y-px ${compact ? 'px-3 py-2' : 'px-4 py-3.5'}`}
      style={{ background: cardStyle.bg }}
    >
      <button
        type="button"
        aria-label={`${t('tasks.markDone')}：${task.title}`}
        title={t('tasks.markDone')}
        onClick={() => onToggle(task)}
        className="tap-target mt-1 grid size-5 shrink-0 place-items-center rounded-full border-2 border-[color:var(--hc-line-cfd8d3)] bg-paper/70 text-on-sage hover:border-sage"
      />
      <Link
        to={`/tasks?open=${encodeURIComponent(task.id)}`}
        data-timeline-task={task.id}
        className="block min-w-0 flex-1"
      >
        <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-paper/70 px-2 py-0.5 text-[length:calc(10.5px*var(--fs))] font-bold text-sage-dark">
          <Icon name="tasks" className="size-[1.3em]" />
          {t('today.taskSource')}
        </span>
        <strong className={`block font-bold ${compact ? 'text-[length:calc(13px*var(--fs))]' : 'text-[length:calc(15px*var(--fs))]'}`} style={{ color: cardStyle.text || 'var(--color-ink)' }}>
          {task.title}
        </strong>
        <small className="mt-1 block text-[length:calc(12px*var(--fs))] text-muted tabular-nums">
          {formatTime(start)}–{formatTime(end)}
          {task.loc && ` · ${task.loc}`}
        </small>
      </Link>
    </div>
  )
}

function diffMin(a: string, b: string) {
  const m = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5))
  return m(b) - m(a)
}

function QuickTasks({ className = '' }: { className?: string }) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const tasks = useAppStore((s) => liveTasks(s.tasks))
  const toggleTask = useAppStore((s) => s.toggleTask)
  const addTask = useAppStore((s) => s.addTask)
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const top = tasks.filter((x) => !x.done).slice(0, 5)
  const inventory = useAppStore((s) => s.inventory)
  const lowCount = inventory.filter(isLow).length

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    addTask({ title: title.trim(), loc: '', date: toLocalISO(), time: '' })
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
      {lowCount > 0 && (
        <Link to="/tasks" className="mb-2 flex items-center gap-2 rounded-xl bg-[color:var(--hc-bg-eef6f0)] px-3.5 py-2.5 text-[length:calc(12px*var(--fs))] font-semibold text-sage-dark hover:bg-sage-light">
          <Icon name="box" className="size-[1.4em] shrink-0" />
          {t('today.lowStock', { count: lowCount })}
        </Link>
      )}
      {top.length === 0 ? (
        lowCount === 0 && <p className="py-2.5 text-[length:calc(11px*var(--fs))] text-[color:var(--hc-text-a5b0aa)]">{t('today.quickEmpty')}</p>
      ) : (
        <ul>
          {top.map((task) => (
            <li
              key={task.id}
              className="mb-2 flex items-center gap-3 rounded-xl px-3.5 py-3 last:mb-0"
              style={(({ bg, text }) => ({ background: bg, color: text }))(tc.card(task.bgColor && task.bgColor !== '#ffffff' ? task.bgColor : '#f6f5f0', task.titleColor || undefined))}
            >
              <button type="button" aria-label={t('tasks.markDone')} onClick={() => toggleTask(task.id)} className="size-4.5 shrink-0 rounded-full border-2 border-[color:var(--hc-line-cfd8d3)] bg-paper/60 hover:border-sage" />
              <span className="text-[length:calc(14px*var(--fs))] font-semibold">{task.title}</span>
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
            className="min-w-0 flex-1 rounded-(--radius-control) border border-line bg-oat px-3 py-2 text-[length:calc(13px*var(--fs))] outline-none focus:border-sage"
          />
          <Button type="submit">{t('common.add')}</Button>
        </form>
      ) : (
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
            <li key={sub.id} className="flex items-center justify-between gap-2.5 rounded-xl border border-line bg-oat/70 px-3.5 py-2.5">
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

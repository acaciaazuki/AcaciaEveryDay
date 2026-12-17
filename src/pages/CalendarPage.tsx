import { useCallback, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '../components/AcaciaIcons'
import { BatchEventsDialog } from '../components/BatchEventsDialog'
import { MenuButton } from '../components/MenuButton'
import { Toast } from '../components/Toast'
import { TrashDialog } from '../components/TrashDialog'
import { spanChipClass } from '../components/spanChip'
import { spanTimeText, type DaySpan } from '../core/span'
import { useRangeText } from '../hooks/useRangeText'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { EventDialog } from '../components/EventDialog'
import { EventChipIcon, EventIconPicker } from '../components/EventIcon'
import { HolidayCard, HolidayChip, HolidayImportDialog, PhoneHolidayChip } from '../components/HolidayAgenda'
import { MonthNav } from '../components/MonthNav'
import { PageHead } from '../components/PageHead'
import { ShoppingCard, ShoppingChip, ShoppingDetailDialog } from '../components/ShoppingAgenda'
import { PhoneTaskChip, TaskChip, TaskDayCard } from '../components/TaskAgenda'
import { datedTasksByDate } from '../core/tasks'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { monthCells, shiftMonth, weekdayNames } from '../core/calendar'
import { addDays, toLocalISO } from '../core/date'
import { resolveEventIcon } from '../core/eventIcons'
import type { CalendarEvent } from '../core/schema'
import { formatTime, formatTimeRange } from '../core/time'
import { agendaOn, indexAgendaByDays, type ShoppingEntry } from '../core/shoppingAgenda'
import { applyDayOrder, dayOrderMap, isPinned, moveInDay } from '../core/dayOrder'
import { useNow } from '../hooks/useNow'
import { SHOP_STYLE, useShoppingByDate, useShoppingLabel } from '../hooks/useShoppingAgenda'
import { useOpenFromUrl } from '../hooks/useOpenFromUrl'
import { useChipCapacity, visibleChips } from '../hooks/useChipCapacity'
import { HOLIDAY_STYLE, useHolidaysByDate } from '../hooks/useHolidays'
import { useAppStore } from '../store/useAppStore'
import { CalendarBatchBar } from '../components/CalendarBatchBar'
import { TriCheckbox } from '../components/TriCheckbox'
import { deleteSelection, personalKey, updateSelectionIcon, type BatchSelectable } from '../store/calendarBatch'
import { liveEvents } from '../core/trash'
import { useThemedColors } from '../theme/useThemedColors'

// 每天最多顯示的行程標籤數，超過的折成「還有 X 個」；桌面滿版時改依格子實際高度計算
// 量不到格子高度時（測試環境）的列數：含「還有 X 個」那一列，超過時顯示 6 筆＋「還有 X 個」
const MAX_CHIPS = 7

export function CalendarPage() {
  const { t, i18n } = useTranslation()
  const tc = useThemedColors()
  const range = useRangeText()
  /** 月曆標籤的時間：同一天只顯示開始時間；跨日顯示這一天那一段（22:30 →、→ 02:00，中間的日子不顯示） */
  const chipTime = (span: DaySpan) => (span.pos === 'single' ? (span.start ? formatTime(span.start) : '') : spanTimeText(span))
  // 「最近刪除」裡的行程不顯示
  const events = useAppStore((s) => liveEvents(s.events))
  const now = useNow()
  const todayISO = toLocalISO(now)
  const [ym, setYm] = useState(() => ({ year: now.getFullYear(), month: now.getMonth() }))
  const [selected, setSelected] = useState(todayISO)
  const [editing, setEditing] = useState<CalendarEvent | 'new' | null>(null)
  const [editingOccurrence, setEditingOccurrence] = useState<string | undefined>(undefined)
  // 點日期打開「這一天」：列出當天全部行程與新增入口（桌面是置中對話框，手機是底部彈出面板）
  const [dayOpen, setDayOpen] = useState(false)
  // 手機寬度：「這一天」改用底部面板，面板裡可以切換前後一天
  const isPhone = useMediaQuery('(max-width: 639px)')
  const tasks = useAppStore((s) => s.tasks)
  const tasksByDate = useMemo(() => datedTasksByDate(tasks), [tasks])
  const toggleTask = useAppStore((s) => s.toggleTask)
  const swipeRef = useRef<{ x: number; y: number } | null>(null)
  const openDay = (iso: string) => {
    setSelected(iso)
    setDayOpen(true)
  }
  /** 手機面板切換前後一天；跨月時月曆跟著換月 */
  const shiftDay = (n: number) => {
    const next = addDays(selected, n)
    setSelected(next)
    const [y, m] = next.split('-').map(Number)
    if (y && m && (y !== ym.year || m - 1 !== ym.month)) setYm({ year: y, month: m - 1 })
  }
  /** 從「這一天」裡點開某一筆時，先收起這一天，避免兩層對話框疊在一起 */
  const fromDay =
    <T,>(fn: (x: T) => void) =>
    (x: T) => {
      setDayOpen(false)
      fn(x)
    }
  const [batchOpen, setBatchOpen] = useState(false)
  // 「最近刪除」：刪掉的行程保留 30 天
  const [trashOpen, setTrashOpen] = useState(false)
  // 批次建立後的提示：可以一鍵復原（刪除剛建立的行程）
  // 提示（批次建立、批次刪除）：undo 有值時顯示「復原」
  const [batchToast, setBatchToast] = useState<{ message: string; undo?: () => void; undone?: string } | null>(null)
  const updateEvent = useAppStore((s) => s.updateEvent)
  const discardEvents = useAppStore((s) => s.discardEvents)
  // 批次管理模式：行程前出現勾選框、每天有「全選當天」、底部有操作列；一般瀏覽時都不顯示
  const [managing, setManaging] = useState(false)
  const [picked, setPicked] = useState<Map<string, BatchSelectable>>(() => new Map())
  const [iconBatchOpen, setIconBatchOpen] = useState(false)
  const [batchIcon, setBatchIcon] = useState<string | undefined>(undefined)
  const closeBatchToast = useCallback(() => setBatchToast(null), [])
  // 匯入的國定假日：唯讀，排在每天最前面
  const holidaysByDate = useHolidaysByDate()
  const [holidayOpen, setHolidayOpen] = useState(false)
  // 購物記帳連動進來的行程：只能看，點開是唯讀詳情
  const shopByDate = useShoppingByDate()
  const [viewingShop, setViewingShop] = useState<ShoppingEntry | null>(null)
  const shopLabel = useShoppingLabel()
  const shopChip = tc.card(SHOP_STYLE.bg, SHOP_STYLE.fg)
  // ⌘K 搜尋結果導過來時開啟
  useOpenFromUrl(events, (e) => {
    const [y, m] = e.dateISO.split('-').map(Number)
    if (y && m) setYm({ year: y, month: m - 1 })
    if (e.dateISO) setSelected(e.dateISO)
    setEditing(e)
  })

  const cells = useMemo(() => monthCells(ym.year, ym.month), [ym.year, ym.month])
  // 當月有幾週（4–6），桌面滿版時每週平均分配高度
  const weeks = Math.ceil(cells.length / 7)
  const gridRef = useRef<HTMLDivElement>(null)
  const maxChips = useChipCapacity(gridRef, MAX_CHIPS, weeks)
  // 一次建好整個月 35–42 格的日程索引：點選日期、開關對話框或批次勾選時都不必重掃全部行程
  // 置頂的行程排最前面，其餘依使用者在當天排好的順序（見 core/dayOrder.ts；「今天」頁仍依時間）
  const dayOrders = useAppStore((s) => s.dayOrders)
  const setDayOrder = useAppStore((s) => s.setDayOrder)
  const clearDayOrder = useAppStore((s) => s.clearDayOrder)
  const orderByDay = useMemo(() => dayOrderMap(dayOrders), [dayOrders])
  const monthAgenda = useMemo(() => {
    const raw = indexAgendaByDays(events, shopByDate, cells.filter((c): c is string => c !== null))
    for (const [iso, items] of raw) raw.set(iso, applyDayOrder(items, orderByDay.get(iso)))
    return raw
  }, [events, shopByDate, cells, orderByDay])
  const dayItems = useMemo(
    () => monthAgenda.get(selected) ?? applyDayOrder(agendaOn(events, shopByDate, selected), orderByDay.get(selected)),
    [monthAgenda, events, shopByDate, selected, orderByDay],
  )
  const moveItem = (id: string, dir: -1 | 1) => {
    const ids = moveInDay(dayItems, id, dir)
    if (ids) setDayOrder(selected, ids)
  }
  const togglePin = (e: CalendarEvent) => updateEvent(e.id, { pinned: e.pinned ? undefined : true })

  /** 某一天可以批次操作的行程：我的行事曆的行程（購物連動排除） */
  const selectablesOn = (iso: string): BatchSelectable[] =>
    (monthAgenda.get(iso) ?? agendaOn(events, shopByDate, iso)).flatMap((it): BatchSelectable[] => (it.kind === 'event' ? [{ key: personalKey(it.event.id), event: it.event }] : []))
  const togglePick = (x: BatchSelectable) =>
    setPicked((prev) => {
      const next = new Map(prev)
      if (next.has(x.key)) next.delete(x.key)
      else next.set(x.key, x)
      return next
    })
  /** 全選當天：勾選時把當天可以操作的全部加入；取消時全部移除 */
  const pickDay = (list: BatchSelectable[], on: boolean) =>
    setPicked((prev) => {
      const next = new Map(prev)
      for (const x of list) {
        if (on) next.set(x.key, x)
        else next.delete(x.key)
      }
      return next
    })
  const dayState = (list: BatchSelectable[]): 'all' | 'some' | 'none' => {
    const n = list.filter((x) => picked.has(x.key)).length
    return n === 0 ? 'none' : n === list.length ? 'all' : 'some'
  }
  const stopManaging = () => {
    setManaging(false)
    setIconBatchOpen(false)
    setPicked(new Map())
  }
  const runDelete = () => {
    const r = deleteSelection([...picked.values()])
    setPicked(new Map())
    setBatchToast({ message: t('calendar.manage.deleted', { count: r.count }), undo: r.undo, undone: t('calendar.manage.undone') })
  }
  const runBatchIcon = () => {
    const r = updateSelectionIcon([...picked.values()], batchIcon)
    setIconBatchOpen(false)
    setPicked(new Map())
    setBatchToast({ message: t('calendar.manage.iconUpdated', { count: r.count }), undo: r.undo, undone: t('calendar.manage.undone') })
  }
  const dayHolidays = holidaysByDate.get(selected) ?? []
  const dayTasks = tasksByDate.get(selected) ?? []
  const selectedLabel = useMemo(
    () => new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'full' }).format(new Date(`${selected}T00:00`)),
    [i18n.resolvedLanguage, selected],
  )

  /** 選中那天的內容：桌面在置中對話框裡，手機在底部面板裡 */
  const dayContent = (
    <>
      {dayHolidays.length > 0 && (
        <ul className="mb-2 grid gap-2">
          {dayHolidays.map((h) => (
            <li key={h.id}>
              <HolidayCard compact holiday={h} />
            </li>
          ))}
        </ul>
      )}
      {dayItems.length === 0 && dayTasks.length === 0 ? (
        <p className="font-wenkai py-2 text-[length:calc(13px*var(--fs))] text-muted">{t('calendar.dayEmpty')}</p>
      ) : managing ? (
        <ManageDayList
          items={dayItems}
          pickable={selectablesOn(selected)}
          picked={picked}
          dayLabel={selectedLabel}
          dayState={dayState}
          onToggle={togglePick}
          onPickDay={pickDay}
        />
      ) : (
        <ul className="grid gap-2">
          {dayItems.map((it, idx) => {
            const label = it.kind === 'shopping' ? shopLabel(it.entry) : it.event.title
            // 只能跟同一組（置頂／未置頂）的鄰居交換位置
            const canUp = idx > 0 && isPinned(dayItems[idx - 1]) === isPinned(it)
            const canDown = idx < dayItems.length - 1 && isPinned(dayItems[idx + 1]) === isPinned(it)
            const controls = (
              <DayItemControls
                label={label}
                pinned={it.kind === 'event' ? isPinned(it) : undefined}
                onTogglePin={it.kind === 'event' ? () => togglePin(it.event) : undefined}
                showMove={dayItems.length > 1}
                canUp={canUp}
                canDown={canDown}
                onMove={(dir) => moveItem(it.id, dir)}
              />
            )
            if (it.kind === 'shopping')
              return (
                <li key={it.id} data-day-item={it.id} className="flex items-center gap-1">
                  <div className="min-w-0 flex-1">
                    <ShoppingCard compact entry={it.entry} onOpen={fromDay(setViewingShop)} />
                  </div>
                  {controls}
                </li>
              )
            const e = it.event
            const resolvedIcon = resolveEventIcon(e)
            return (
            <li key={e.id} data-day-item={e.id} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setEditingOccurrence(selected)
                  fromDay(setEditing)(e)
                }}
                className="min-w-0 flex-1 rounded-xl border-l-4 px-3 py-2.5 text-left"
                {...tc.pickedAttr(e.bgColor, e.titleColor)}
                style={{ background: tc.pick(e.bgColor, e.titleColor, '#f2f8f4').bg, color: tc.pick(e.bgColor, e.titleColor, '#f2f8f4').text, borderLeftColor: tc.accent(e.bgColor, e.titleColor, e.titleColor || '#75b799') }}
              >
                <strong className="flex items-center gap-1.5 text-[length:calc(13px*var(--fs))]" style={{ color: tc.pick(e.bgColor, e.titleColor, '#f2f8f4').text || 'var(--color-ink)' }}>
                  <EventChipIcon icon={resolvedIcon} />
                  <span className="min-w-0 truncate">{e.title}</span>
                  {e.pinned && (
                    <span data-pinned-mark className="shrink-0 text-sage" title={t('calendar.order.pinned')}>
                      <PushPinGlyph className="size-[1em]" />
                    </span>
                  )}
                </strong>
                <small className="text-[length:calc(11px*var(--fs))] text-muted">
                  {range(e)} {e.note && `· ${e.note}`}
                </small>
              </button>
              {controls}
            </li>
            )
          })}
        </ul>
      )}
      {!managing && dayTasks.length > 0 && (
        <ul data-day-tasks className={`grid gap-2 ${dayItems.length > 0 ? 'mt-2' : ''}`}>
          {dayTasks.map((task) => (
            <li key={task.id}>
              <TaskDayCard task={task} onToggle={(x) => toggleTask(x.id, todayISO)} />
            </li>
          ))}
        </ul>
      )}
      {!managing && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={() => fromDay(setEditing)('new')} className="text-xs font-semibold text-sage hover:text-sage-dark">
            {t('calendar.addOnDay')}
          </button>
          {orderByDay.has(selected) && (
            <button type="button" data-reset-order onClick={() => clearDayOrder(selected)} className="text-xs font-medium text-muted hover:text-ink">
              {t('calendar.order.reset')}
            </button>
          )}
        </div>
      )}
    </>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHead
        title={t('calendar.title')}
        actions={
          <>
              {/* 批次新增與批次管理合成一顆「批次」；批次管理進行中時換成「完成」 */}
              {managing ? (
                <Button variant="ghost" size="page" aria-pressed onClick={stopManaging} className="border-sage! bg-sage-light! text-sage-dark">
                  {t('calendar.manage.done')}
                </Button>
              ) : (
                <MenuButton
                  caret
                  label={t('calendar.batchMenu')}
                  items={[
                    { key: 'add', label: t('calendar.batch'), onSelect: () => setBatchOpen(true) },
                    { key: 'manage', label: t('calendar.manage.start'), onSelect: () => setManaging(true) },
                  ]}
                />
              )}
              {/* 不常用的國定假日匯入與最近刪除收進「⋯ 更多」 */}
              <MenuButton
                label={<Icon name="more" className="size-[1.5em]" />}
                ariaLabel={t('calendar.moreMenu')}
                className="px-4!"
                items={[
                  { key: 'holidays', label: t('holidays.open'), onSelect: () => setHolidayOpen(true) },
                  { key: 'trash', label: t('trash.open'), onSelect: () => setTrashOpen(true) },
                ]}
              />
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
                {t('calendar.add')}
              </Button>
          </>
        }
      />
      {managing && <p data-manage-hint className="-mt-2 mb-3 text-xs text-muted">{t('calendar.manage.hint')}</p>}

      {/* 所有寬度：月曆卡片與日期網格向下撐滿視窗剩餘高度（手機到底部導覽列上方、桌面到視窗底部 24px） */}
      <section className="flex min-h-0 flex-1 flex-col rounded-(--radius-card) bg-paper p-3 shadow-card sm:p-5 min-[1001px]:p-6">
          <MonthNav
            year={ym.year}
            month={ym.month}
            onShift={(d) => setYm(shiftMonth(ym.year, ym.month, d))}
            onToday={() => {
              setYm({ year: now.getFullYear(), month: now.getMonth() })
              setSelected(todayISO)
            }}
          />
          <div
            ref={gridRef}
            role="grid"
            data-weeks={weeks}
            style={{ '--weeks': weeks } as CSSProperties}
            // 週列依當月週數平均分配（1fr）；最小高度：手機 5.5rem（放得下 3 筆精簡標籤）、平板 5rem、桌面 4.5rem，極矮的視窗才會整頁捲動
            className="mt-3 grid flex-1 grid-cols-7 grid-rows-[auto_repeat(var(--weeks),minmax(var(--row-min),1fr))] gap-0.5 [--row-min:5.5rem] sm:mt-4 sm:gap-1 min-[640px]:[--row-min:5rem] min-[1001px]:[--row-min:4.5rem]!"
          >
            {weekdayNames(i18n.resolvedLanguage).map((w, i) => (
              <div key={i} role="columnheader" className="pb-1 text-center text-[length:calc(11px*var(--fs))] font-bold text-muted">
                {w}
              </div>
            ))}
            {cells.map((iso, i) => {
              if (!iso) return <div key={`pad-${i}`} />
              // 每週從星期日開始，第 0 欄是日、第 6 欄是六
              const weekend = i % 7 === 0 || i % 7 === 6
              const evs = monthAgenda.get(iso) ?? []
              const cellTasks = managing ? [] : (tasksByDate.get(iso) ?? [])
              const hols = holidaysByDate.get(iso) ?? []
              // 放假日（不含補班）的日期數字用假日色
              const isHoliday = hols.some((h) => !h.work)
              // 桌機：國定假日一律顯示，其餘行程與待辦依剩下的列數顯示，放不下才出現「還有 X 個」
              const chipRoom = Math.max(0, visibleChips(hols.length + evs.length + cellTasks.length, maxChips) - hols.length)
              const isSel = iso === selected
              const isToday = iso === todayISO
              const pickable = managing ? selectablesOn(iso) : []
              return (
                <div
                  key={iso}
                  role="gridcell"
                  aria-selected={isSel}
                  tabIndex={0}
                  // contain:size 讓格子內容不影響列高，週列只依 1fr 平均分配（也避免「標籤數 ↔ 格子高度」互相撐大）。
                  // p-2 加 !：Tailwind 產生的 CSS 裡 sm: 排在 min-[1001px]: 之後，不加會被 sm:p-1.5 蓋掉
                  aria-label={t('calendar.openDay', { date: iso })}
                  onClick={() => openDay(iso)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return
                    e.preventDefault()
                    openDay(iso)
                  }}
                  className={`min-h-0 cursor-pointer overflow-hidden rounded-lg border p-0.5 text-left transition [contain:size] sm:p-1.5 min-[1001px]:p-2! ${
                    isSel ? `border-sage ${weekend ? 'bg-cal-weekend' : 'bg-sage-light/60'}` : `border-transparent ${weekend ? 'bg-cal-weekend hover:bg-cal-weekend-hover' : 'hover:bg-surface'}`
                  }`}
                >
                  <div className="mb-px flex items-center gap-1 sm:mb-1">
                    <div
                      className={`grid size-5 place-items-center sm:size-6 rounded-full text-xs font-bold ${isToday ? 'bg-sage-light text-selected ring-1 ring-sage' : ''}`}
                      style={isHoliday && !isToday ? { color: HOLIDAY_STYLE.day } : undefined}
                    >
                      {Number(iso.slice(8))}
                    </div>
                    {/* 批次管理：全選當天（三態）；當天沒有可以操作的行程時不顯示 */}
                    {pickable.length > 0 && <TriCheckbox state={dayState(pickable)} label={t('calendar.manage.selectDay', { date: iso })} onChange={(on) => pickDay(pickable, on)} />}
                  </div>
                  {/* 手機寬度：精簡標籤只顯示標題（不顯示時間），整格點下去開「這一天」面板，標籤本身不攔截點擊 */}
                  <div data-phone-chips className="pointer-events-none grid gap-[2px] sm:hidden">
                    {[
                      ...hols.map((h) => <PhoneHolidayChip key={h.id} holiday={h} />),
                      ...evs.map((it) =>
                        it.kind === 'shopping' ? (
                          <PhoneChip key={it.id} label={shopLabel(it.entry)} colors={shopChip} dashed />
                        ) : (
                          <PhoneChip
                            key={it.id}
                            label={it.event.title}
                            colors={tc.pick(it.event.bgColor, it.event.titleColor, '#eaf6ef', '#263633')}
                            picked={managing && picked.has(personalKey(it.event.id))}
                          />
                        ),
                      ),
                      ...cellTasks.map((task) => <PhoneTaskChip key={task.id} task={task} />),
                    ].flatMap((chip, n, all) => {
                      const shown = visibleChips(all.length, maxChips, 1)
                      return n < shown ? [chip] : n === shown ? [<span key="more" data-phone-more className="px-0.5 text-[length:calc(9px*var(--fs))] leading-[0.875rem] font-medium text-muted">{t('calendar.moreShort', { count: all.length - shown })}</span>] : []
                    })}
                  </div>
                  <div className="hidden gap-[3px] sm:grid">
                    {hols.map((h) => (
                      <HolidayChip key={h.id} holiday={h} />
                    ))}
                    {evs.slice(0, chipRoom).map((it) => {
                      if (managing) {
                        const x = it.kind === 'event' ? pickable.find((p) => p.key === personalKey(it.event.id)) : undefined
                        if (x) return <PickChip key={it.id} item={x} picked={picked.has(x.key)} onToggle={() => togglePick(x)} />
                      }
                      // 批次管理時不能選的（購物連動）淡化、不能點
                      if (it.kind === 'shopping') {
                        const chip = <ShoppingChip key={it.id} entry={it.entry} onOpen={setViewingShop} />
                        return managing ? <span key={it.id} data-unpickable className="pointer-events-none grid opacity-40">{chip}</span> : chip
                      }
                      const e = it.event
                      const timeText = chipTime(it.span)
                      const resolvedIcon = resolveEventIcon(e)
                      const chipLabel = `${timeText ? `${timeText} ` : ''}${e.title}`
                      return (
                      <button
                        key={e.id}
                        type="button"
                        aria-label={chipLabel}
                        title={chipLabel}
                        onClick={(ev) => {
                          ev.stopPropagation()
                          setEditingOccurrence(iso)
                          setEditing(e)
                        }}
                        data-span={it.span.pos}
                        className={`flex w-full min-w-0 items-center gap-0.5 overflow-hidden ${spanChipClass(it.span)} px-1.5 py-px text-left text-[length:calc(11px*var(--fs))] leading-[1.125rem] font-medium`}
                        style={(({ bg, text }) => ({ background: bg, color: text }))(tc.pick(e.bgColor, e.titleColor, '#eaf6ef', '#263633'))}
                      >
                        {/* 行事曆版面一律 24 小時制；圖示放在時間與標題之間（或整天行程最前面），尺寸與對齊完全比照國定假日標籤 */}
                        {timeText && (
                          <>
                            <span className="shrink-0">{timeText}</span>{' '}
                          </>
                        )}
                        <EventChipIcon icon={resolvedIcon} />
                        <span className="min-w-0 truncate">{e.title}</span>
                      </button>
                      )
                    })}
                    {cellTasks.slice(0, Math.max(0, chipRoom - evs.length)).map((task) => (
                      <TaskChip key={task.id} task={task} />
                    ))}
                    {evs.length + cellTasks.length > chipRoom && (
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation()
                          openDay(iso)
                        }}
                        className="justify-self-start rounded px-1.5 text-[length:calc(11px*var(--fs))] leading-[1.125rem] text-muted hover:bg-sage-light hover:text-selected"
                      >
                        {t('calendar.more', { count: evs.length + cellTasks.length - chipRoom })}
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
      </section>

      {dayOpen && (
        <Dialog
          open
          onOpenChange={(o) => !o && setDayOpen(false)}
          title={selectedLabel}
          sheet={isPhone}
          headerAction={
            isPhone && (
              <>
                <button type="button" onClick={() => shiftDay(-1)} aria-label={t('calendar.prevDay')} className="tap-target grid size-8 shrink-0 place-items-center rounded-full border border-line text-sage-dark">
                  ‹
                </button>
                <button type="button" onClick={() => shiftDay(1)} aria-label={t('calendar.nextDay')} className="tap-target grid size-8 shrink-0 place-items-center rounded-full border border-line text-sage-dark">
                  ›
                </button>
              </>
            )
          }
        >
          {isPhone ? (
            // 手機底部面板：左右滑動或按箭頭切換前後一天
            <div
              data-day-sheet
              onTouchStart={(e) => {
                const p = e.touches[0]
                swipeRef.current = p ? { x: p.clientX, y: p.clientY } : null
              }}
              onTouchEnd={(e) => {
                const from = swipeRef.current
                const p = e.changedTouches[0]
                swipeRef.current = null
                if (!from || !p) return
                const dx = p.clientX - from.x
                // 水平距離夠長、而且比垂直捲動明顯，才當作左右滑動
                if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(p.clientY - from.y) * 1.5) return
                shiftDay(dx < 0 ? 1 : -1)
              }}
            >
              {dayContent}
            </div>
          ) : (
            dayContent
          )}
        </Dialog>
      )}

      {editing && (
        <EventDialog
          key={editing === 'new' ? 'new' : `${editing.id}-${editingOccurrence ?? ''}`}
          event={editing === 'new' ? null : editing}
          date={selected}
          occurrenceDate={editing === 'new' ? undefined : editingOccurrence}
          onClose={() => {
            setEditing(null)
            setEditingOccurrence(undefined)
          }}
        />
      )}
      {viewingShop && <ShoppingDetailDialog entry={viewingShop} onClose={() => setViewingShop(null)} />}
      {holidayOpen && <HolidayImportDialog onClose={() => setHolidayOpen(false)} />}
      {batchOpen && (
        <BatchEventsDialog
          initialYear={ym.year}
          initialMonth={ym.month}
          onClose={() => setBatchOpen(false)}
          onCreated={({ ids, title }) =>
            setBatchToast({
              message: t('calendar.batchForm.created', { count: ids.length, title }),
              // 取消剛建立的行程：直接移除，不進「最近刪除」
              undo: () => discardEvents(ids),
              undone: t('calendar.batchForm.undone', { count: ids.length }),
            })
          }
        />
      )}
      {managing && (
        <>
          {/* 預留操作列的高度，月曆底部不會被擋住 */}
          <div aria-hidden className="h-20 shrink-0" />
          <CalendarBatchBar
            count={picked.size}
            onChangeIcon={() => {
              const first = [...picked.values()][0]?.event.icon
              setBatchIcon(first)
              setIconBatchOpen(true)
            }}
            onDelete={runDelete}
            onClear={() => setPicked(new Map())}
            onDone={stopManaging}
          />
        </>
      )}
      {iconBatchOpen && (
        <Dialog open onOpenChange={(o) => !o && setIconBatchOpen(false)} title={t('calendar.manage.iconDialogTitle', { count: picked.size })}>
          <div className="grid gap-4">
            <EventIconPicker value={batchIcon} onChange={setBatchIcon} />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setIconBatchOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button onClick={runBatchIcon}>{t('calendar.manage.applyIcon')}</Button>
            </div>
          </div>
        </Dialog>
      )}
      {trashOpen && <TrashDialog onClose={() => setTrashOpen(false)} />}
      {batchToast && (
        <Toast
          key={batchToast.message}
          message={batchToast.message}
          onDone={closeBatchToast}
          raised={managing}
          // 有復原按鈕時多留一點時間
          duration={batchToast.undo ? 8000 : 2600}
          action={
            batchToast.undo && {
              label: t('calendar.batchForm.undo'),
              onClick: () => {
                batchToast.undo!()
                // 按鈕會先關掉這個提示，下一輪再顯示「已復原」
                const undone = batchToast.undone
                if (undone) setTimeout(() => setBatchToast({ message: undone }))
              },
            }
          }
        />
      )}
    </div>
  )
}

/** 手機月曆格子裡的行程精簡標籤：小色塊只顯示標題，字小一號、不顯示時間；批次管理時已勾選的加外框 */
function PhoneChip({ label, colors, dashed = false, picked = false }: { label: string; colors: { bg?: string; text?: string }; dashed?: boolean; picked?: boolean }) {
  const tc = useThemedColors()
  const c = colors
  return (
    <span
      data-phone-chip
      className={`block truncate rounded-sm px-0.5 text-[length:calc(9px*var(--fs))] leading-[0.875rem] font-medium ${dashed ? 'border border-dashed' : ''} ${picked ? 'ring-1 ring-sage' : ''}`}
      style={{ background: c.bg, color: c.text, borderColor: dashed ? tc.bg(SHOP_STYLE.border) : undefined }}
    >
      {label}
    </span>
  )
}

/** 批次管理：行程標籤（月曆格子裡），前面有勾選框；點一下切換選取，不會打開編輯 */
function PickChip({ item, picked, onToggle }: { item: BatchSelectable; picked: boolean; onToggle: () => void }) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const { title, start, bgColor, titleColor } = pickView(item)
  const resolvedIcon = resolveEventIcon(item.event)
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={picked}
      aria-label={t('calendar.manage.select', { title })}
      data-pick={item.key}
      onClick={(ev) => {
        ev.stopPropagation()
        onToggle()
      }}
      className={`flex w-full min-w-0 items-center gap-0.5 overflow-hidden rounded px-1 py-px text-left text-[length:calc(11px*var(--fs))] leading-[1.125rem] font-medium ${picked ? 'ring-1 ring-sage' : ''}`}
      style={(({ bg, text }) => ({ background: bg, color: text }))(tc.pick(bgColor, titleColor, '#eaf6ef', '#263633'))}
    >
      <span aria-hidden className={`mr-0.5 grid size-3 shrink-0 place-items-center rounded-sm border ${picked ? 'border-sage bg-sage text-on-sage' : 'border-[color:var(--hc-line-b9c4be)] bg-paper'}`}>
        {picked && <Icon name="check" className="size-full" />}
      </span>
      {start && <span className="shrink-0">{formatTime(start)} </span>}
      <EventChipIcon icon={resolvedIcon} />
      <span className="min-w-0 truncate">{title}</span>
    </button>
  )
}

/** 標籤與清單共用：顯示用的名稱、時間與顏色 */
function pickView(item: BatchSelectable) {
  const e = item.event
  return { title: e.title, start: e.start, end: e.end, bgColor: e.bgColor, titleColor: e.titleColor, fg: e.titleColor || '#263633' }
}

/** 批次管理：「這一天」的清單，可以選取的行程前面有勾選框，最上面是全選當天；不能選的淡化顯示 */
function ManageDayList({
  items,
  pickable,
  picked,
  dayLabel,
  dayState,
  onToggle,
  onPickDay,
}: {
  items: ReturnType<typeof agendaOn>
  pickable: BatchSelectable[]
  picked: Map<string, BatchSelectable>
  dayLabel: string
  dayState: (list: BatchSelectable[]) => 'all' | 'some' | 'none'
  onToggle: (x: BatchSelectable) => void
  onPickDay: (list: BatchSelectable[], on: boolean) => void
}) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  return (
    <div className="grid gap-2">
      {pickable.length > 0 && (
        <label className="flex items-center gap-2 text-xs font-medium text-muted">
          <TriCheckbox state={dayState(pickable)} label={t('calendar.manage.selectDay', { date: dayLabel })} onChange={(on) => onPickDay(pickable, on)} />
          {t('calendar.manage.selectAllDay')}
        </label>
      )}
      <ul className="grid gap-2">
        {items.map((it) => {
          const x = it.kind === 'event' ? pickable.find((p) => p.key === personalKey(it.event.id)) : undefined
          if (!x)
            return (
              <li key={it.id} data-unpickable className="pointer-events-none opacity-40">
                {it.kind === 'shopping' ? <ShoppingCard compact entry={it.entry} onOpen={() => {}} /> : null}
              </li>
            )
          const v = pickView(x)
          return (
            <li key={it.id}>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border-l-4 px-3 py-2.5" {...tc.pickedAttr(v.bgColor, v.titleColor)} style={{ background: tc.pick(v.bgColor, v.titleColor, '#eaf6ef', '#263633').bg, color: tc.pick(v.bgColor, v.titleColor, '#eaf6ef', '#263633').text, borderLeftColor: tc.accent(v.bgColor, v.titleColor, v.fg) }}>
                <input type="checkbox" checked={picked.has(x.key)} onChange={() => onToggle(x)} aria-label={t('calendar.manage.select', { title: v.title })} className="size-4 accent-sage" />
                <span className="min-w-0">
                  <strong className="block text-[length:calc(13px*var(--fs))]" style={{ color: tc.pick(v.bgColor, v.titleColor, '#eaf6ef', '#263633').text }}>
                    {v.title}
                  </strong>
                  <small className="text-[length:calc(11px*var(--fs))] text-muted">
                    {formatTimeRange(v.start, v.end) || t('event.allDay')}
                  </small>
                </span>
              </label>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** 圖釘圖示（置頂用；內建的 pin 是地點標記，意思不同） */
function PushPinGlyph({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden focusable="false" className={className}>
      <path d="M15.5 3.5a1 1 0 0 1 1.4 0l3.6 3.6a1 1 0 0 1 0 1.4l-1.2 1.2a1 1 0 0 1-1 .25l-3 3 .3 3.2a1 1 0 0 1-.3.8l-.9.9a1 1 0 0 1-1.4 0L9.4 14.2 5 18.6a.9.9 0 0 1-1.3-1.3l4.4-4.4-3.6-3.6a1 1 0 0 1 0-1.4l.9-.9a1 1 0 0 1 .8-.3l3.2.3 3-3a1 1 0 0 1 .25-1z" />
    </svg>
  )
}

/** 上／下箭頭 */
function ChevronGlyph({ dir }: { dir: -1 | 1 }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false" className="size-4">
      <path d={dir === -1 ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} />
    </svg>
  )
}

/** 當天清單每一項右邊的排序按鈕：置頂（只有行程）、上移、下移 */
function DayItemControls({
  label,
  pinned,
  onTogglePin,
  showMove,
  canUp,
  canDown,
  onMove,
}: {
  label: string
  pinned?: boolean
  onTogglePin?: () => void
  showMove: boolean
  canUp: boolean
  canDown: boolean
  onMove: (dir: -1 | 1) => void
}) {
  const { t } = useTranslation()
  const btn = 'grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-oat hover:text-ink disabled:pointer-events-none disabled:opacity-25'
  return (
    <div data-day-controls className="flex shrink-0 items-center">
      {onTogglePin ? (
        <button
          type="button"
          data-pin-toggle
          aria-pressed={pinned}
          aria-label={t(pinned ? 'calendar.order.unpin' : 'calendar.order.pin', { title: label })}
          title={t(pinned ? 'calendar.order.unpin' : 'calendar.order.pin', { title: label })}
          onClick={onTogglePin}
          className={`${btn} ${pinned ? 'text-sage' : ''}`}
        >
          <PushPinGlyph className={`size-4 ${pinned ? '' : 'opacity-60'}`} />
        </button>
      ) : (
        // 購物沒有置頂，留空位讓上下箭頭對齊
        <span aria-hidden className="size-8 shrink-0" />
      )}
      {showMove && (
        <>
          <button type="button" data-move="up" disabled={!canUp} aria-label={t('calendar.order.up', { title: label })} title={t('calendar.order.up', { title: label })} onClick={() => onMove(-1)} className={btn}>
            <ChevronGlyph dir={-1} />
          </button>
          <button type="button" data-move="down" disabled={!canDown} aria-label={t('calendar.order.down', { title: label })} title={t('calendar.order.down', { title: label })} onClick={() => onMove(1)} className={btn}>
            <ChevronGlyph dir={1} />
          </button>
        </>
      )}
    </div>
  )
}

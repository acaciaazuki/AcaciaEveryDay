import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { DEFAULT_EVENT_TEXT } from '../core/categories'
import { toLocalISO } from '../core/date'
import { EVENT_RECURRENCES, TASK_DURATION_MAX, type CalendarEvent } from '../core/schema'
import { WEEKDAYS_MON_FRI, WEEKENDS_SAT_SUN, isMonFri, isWeekend, weekDaysToSave } from '../core/weekDays'
import { REMIND_OPTIONS } from '../core/eventReminders'
import { notifyState, requestNotify } from '../adapters/notify'
import { useAppStore } from '../store/useAppStore'
import { showToast } from '../store/useToastStore'
import { editSeriesLabel } from './seriesText'
import { isSeries, seriesScopes, upcomingOccurrence, type SeriesScope } from '../core/series'
import { checkEnd, occurrenceStartOn, shiftEndDate } from '../core/span'
import { defaultEventTimes, isAllDay, parseHHMM, shiftEndTime } from '../core/time'
import { AllDayToggle } from './AllDayToggle'
import { Button } from './Button'
import { CardColorPicker } from './CardColorPicker'
import { Dialog } from './Dialog'
import { EventIconPicker, EventPreviewIcon } from './EventIcon'
import { Field } from './Field'
import { SavedPlaceChips } from './SavedPlaceChips'
import { ShiftToggle } from './ShiftToggle'
import { usesShiftEvents } from '../core/pay'
import { TimeField } from './TimeField'
import { WeekDayPicker } from './WeekDayPicker'

/** 重複週期的選項：「平日」是每週重複＋星期一到五，畫面上單獨列出方便選 */
/** 重複週期選項：不重複、每天、每週、平日、週末、每月、每年（平日、週末存成「每週」加指定星期幾） */
const REPEAT_CHOICES = [...EVENT_RECURRENCES.slice(0, 3), 'weekdays', 'weekends', ...EVENT_RECURRENCES.slice(3)] as const
import { useThemedColors } from '../theme/useThemedColors'

type Draft = Omit<CalendarEvent, 'id'>

/** 行程新增 / 編輯，今天頁與行事曆共用；occurrenceDate 為從月曆或時間軸點開某一天週期實例時的日期 */
export function EventDialog({
  event,
  date,
  occurrenceDate,
  initialDraft,
  onClose,
}: {
  event: CalendarEvent | null
  date?: string
  occurrenceDate?: string
  initialDraft?: Partial<Draft>
  onClose: () => void
}) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const addEvent = useAppStore((s) => s.addEvent)
  const shiftPay = useAppStore((s) => usesShiftEvents(s.settings.pay))
  const updateEvent = useAppStore((s) => s.updateEvent)
  const removeEvent = useAppStore((s) => s.removeEvent)
  const addTask = useAppStore((s) => s.addTask)
  const skipEventOnDate = useAppStore((s) => s.skipEventOnDate)
  const editSeries = useAppStore((s) => s.editSeries)
  const endSeries = useAppStore((s) => s.endSeries)
  // 重複行程：正在看的是從哪一天開始的那一期。表單顯示這一期的日期，不是系列第一天
  const [occurrence] = useState(() =>
    event && isSeries(event) ? (occurrenceDate ? (occurrenceStartOn(event, occurrenceDate) ?? occurrenceDate) : upcomingOccurrence(event, toLocalISO())) : '',
  )
  // 按下儲存後，選要改哪些（只改這次、這次和之後、整個系列）
  const [choosing, setChoosing] = useState<{ data: Draft; scopes: SeriesScope[] } | null>(null)
  // 按下「複製行程」後切換為新增模式，保留目前已填的標題、時間、顏色與圖示
  const [duplicated, setDuplicated] = useState(false)
  const activeEvent = duplicated ? null : event
  const editing = !!activeEvent
  // 新增今天的行程：預設從下一個整點或半點開始；其他日子維持 09:00–10:00
  const [newTimes] = useState(() => ((date ?? toLocalISO()) === toLocalISO() ? defaultEventTimes() : { start: '09:00', end: '10:00' }))
  const [draft, setDraft] = useState<Draft>(() => {
    if (!event) return { title: '', dateISO: date ?? toLocalISO(), ...newTimes, note: '', titleColor: DEFAULT_EVENT_TEXT, bgColor: '#eaf6ef', ...initialDraft }
    const { id: _id, ...rest } = event
    void _id
    return occurrence ? { ...rest, dateISO: occurrence, endDateISO: shiftEndDate(event.dateISO, occurrence, event.endDateISO ?? '') } : rest
  })
  // 整天：不存時間；切回來時還原原本填的時間
  const initialTimes = event
  const [allDay, setAllDay] = useState(() => !!initialTimes && isAllDay(initialTimes))
  const [times, setTimes] = useState(() => (initialTimes && !isAllDay(initialTimes) ? { start: initialTimes.start, end: initialTimes.end } : newTimes))
  const [error, setError] = useState('')
  const [notify, setNotify] = useState(notifyState)
  const remindId = useId()
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))
  // 同一天、結束時間早於開始時間：提示會跨過午夜，結束在隔天（儲存時自動處理，不擋下）
  const endCheck = checkEnd({ dateISO: draft.dateISO, endDateISO: draft.endDateISO ?? '', start: allDay ? '' : times.start, end: allDay ? '' : times.end })
  const overnight = endCheck.ok && endCheck.overnight ? endCheck.endDateISO : ''

  const saveSeries = (data: Draft, scope: SeriesScope) => {
    if (!activeEvent) return
    const undo = editSeries(activeEvent.id, occurrence, data, scope)
    showToast({ message: t(`event.series.done.${scope}`, { title: data.title }), action: { label: t('trash.undo'), onClick: undo } })
    onClose()
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const title = draft.title.trim()
    if (!title) return setError(t('event.titleRequired'))
    const { start, end } = allDay ? { start: '', end: '' } : times
    // 結束日期＋時間要晚於開始；同一天結束時間較早（例如 22:30～02:00）視為跨過午夜，結束日自動是隔天
    const ended = checkEnd({ dateISO: draft.dateISO, endDateISO: draft.endDateISO ?? '', start, end })
    if (!ended.ok) return setError(t('event.endBeforeStart'))
    const recurrence = draft.recurrence && draft.recurrence !== 'none' ? draft.recurrence : undefined
    const icon = draft.icon?.trim() || undefined
    const weekDays = weekDaysToSave(recurrence, draft.weekDays, draft.dateISO)
    // 整天行程沒有開始時間，不存提醒
    const remindMinutes = start ? draft.remindMinutes : undefined
    const untilISO = recurrence && draft.untilISO && draft.untilISO >= draft.dateISO ? draft.untilISO : undefined
    // 整天行程沒有時數，不能當上班班次
    const shift = start && draft.shift ? true : undefined
    const data: Draft = { ...draft, title, start, end, endDateISO: ended.endDateISO, recurrence, weekDays, remindMinutes, icon, untilISO, shift, note: draft.note.trim() }
    if (activeEvent && occurrence) {
      // 重複行程：先問要改哪些，過去的紀錄才不會跟著變；只有一種可能時直接套用
      const scopes = seriesScopes(activeEvent, data, occurrence)
      if (scopes.length > 1) return setChoosing({ data, scopes })
      return saveSeries(data, scopes[0]!)
    }
    if (activeEvent) updateEvent(activeEvent.id, data)
    else addEvent(data)
    onClose()
  }

  // 轉為緩緩待辦：用目前表單的內容（含還沒儲存的修改）建立「不限期」的待辦（不帶日期、時間與重複規則，
  // 才不會又出現在行事曆上，看起來像原行程沒被移走），原行程移到「最近刪除」；提示裡可以一鍵復原
  const convertToTask = () => {
    if (!activeEvent) return
    const title = draft.title.trim()
    if (!title) return setError(t('event.titleRequired'))
    const ps = parseHHMM(allDay ? '' : times.start)
    const pe = parseHHMM(allDay ? '' : times.end)
    const sameDay = !draft.endDateISO || draft.endDateISO === draft.dateISO
    // 只有同一天、結束晚於開始時才換算成預估時長（分鐘）
    const minutes = ps && pe && sameDay ? pe.h * 60 + pe.m - (ps.h * 60 + ps.m) : 0
    const durationMinutes = minutes > 0 ? Math.min(minutes, TASK_DURATION_MAX) : undefined
    const note = draft.note.trim()
    const taskId = addTask({
      title,
      loc: '',
      date: '',
      time: '',
      ...(durationMinutes && { durationMinutes }),
      ...(note && { note }),
      bgColor: draft.bgColor,
      titleColor: draft.titleColor,
    })
    const original = activeEvent
    // 重複行程只轉走這一次，其他日子照舊
    if (occurrence) skipEventOnDate(original.id, occurrence)
    else removeEvent(original.id)
    showToast({
      message: t('event.convert.done', { title }),
      action: {
        label: t('trash.undo'),
        onClick: () => {
          const st = useAppStore.getState()
          st.discardTask(taskId)
          if (occurrence) st.unskipEventOnDate(original.id, occurrence)
          else st.restoreEvents([original])
        },
      },
    })
    onClose()
  }

  const isRepeating = Boolean(activeEvent?.recurrence && activeEvent.recurrence !== 'none')
  const skipTarget = occurrence || occurrenceDate || date || activeEvent?.dateISO || ''
  const dialogTitle = duplicated ? t('event.duplicatedTitle') : activeEvent ? t('event.editTitle') : t('event.newTitle')

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={dialogTitle}>
      <form onSubmit={submit} className="grid gap-4">
        {/* 預覽：跟月曆上的行程卡片一樣的底色、文字色與時間，儲存前就看得到實際效果 */}
        <div
          data-event-preview
          {...tc.pickedAttr(draft.bgColor, draft.titleColor)}
          className="flex items-center gap-2.5 rounded-(--radius-control) border-l-4 px-4 py-3 text-sm font-bold"
          style={(({ bg, text }) => ({ background: bg, color: text, borderLeftColor: tc.accent(draft.bgColor, draft.titleColor, draft.titleColor || '#75b799') }))(tc.pick(draft.bgColor, draft.titleColor, '#eaf6ef', '#263633'))}
        >
          <EventPreviewIcon title={draft.title} icon={draft.icon} />
          <span className="min-w-0 flex-1 truncate">{draft.title.trim() || t('event.preview')}</span>
          <span className="shrink-0 text-xs font-medium text-muted tabular-nums">{allDay ? t('event.allDay') : [times.start, times.end].filter(Boolean).join('–')}</span>
        </div>
        <Field label={t('event.title')} placeholder={t('event.titlePlaceholder')} value={draft.title} onChange={(e) => set({ title: e.target.value })} autoFocus />
        <div className="grid gap-3 min-[30rem]:grid-cols-2">
          {/* 開始日期改了，結束日期跟著平移（保持天數）；沒設結束日期時就跟開始日期同一天 */}
          <Field
            label={t('event.date')}
            type="date"
            value={draft.dateISO}
            onChange={(e) => set({ dateISO: e.target.value, endDateISO: shiftEndDate(draft.dateISO, e.target.value, draft.endDateISO ?? '') })}
          />
          <Field
            label={t('event.endDate')}
            type="date"
            min={draft.dateISO}
            value={draft.endDateISO || draft.dateISO}
            onChange={(e) => set({ endDateISO: e.target.value && e.target.value !== draft.dateISO ? e.target.value : '' })}
          />
        </div>
        <div className="grid gap-2">
          <AllDayToggle checked={allDay} onChange={setAllDay} />
          {!allDay && (shiftPay || draft.shift) && <ShiftToggle checked={!!draft.shift} onChange={(shift) => set({ shift })} />}
          {!allDay && (
            <div className="grid gap-3 min-[30rem]:grid-cols-2">
              {/* 改開始時間時維持原本的時長，結束時間自動跟著平移；單獨改結束時間則建立新的時長 */}
              <TimeField label={t('event.start')} value={times.start} onChange={(start) => setTimes((x) => ({ start, end: shiftEndTime(x.start, start, x.end) }))} />
              <TimeField label={t('event.end')} value={times.end} onChange={(end) => setTimes((x) => ({ ...x, end }))} />
            </div>
          )}
          {!allDay && (
            <div className="grid min-w-0 gap-1.5 text-xs font-medium text-muted">
              <label htmlFor={remindId}>{t('event.remind.label')}</label>
              <select
                id={remindId}
                data-event-remind
                className="h-10 rounded-(--radius-control) border border-line bg-field px-3 text-sm font-normal text-ink outline-none focus:border-sage"
                value={draft.remindMinutes ?? ''}
                onChange={(e) => {
                  const v = e.target.value === '' ? undefined : Number(e.target.value)
                  set({ remindMinutes: v })
                  // 第一次設定提醒時才請瀏覽器詢問通知權限（必須在使用者操作時呼叫）
                  if (v !== undefined && notifyState() === 'default') void requestNotify().then(setNotify)
                }}
              >
                <option value="">{t('event.remind.none')}</option>
                {[...new Set([...REMIND_OPTIONS, ...(draft.remindMinutes !== undefined ? [draft.remindMinutes] : [])])]
                  .sort((a, b) => a - b)
                  .map((m) => (
                    <option key={m} value={m}>
                      {m === 0 ? t('event.remind.atStart') : m === 1440 ? t('event.remind.dayBefore') : m % 60 === 0 ? t('event.remind.hoursBefore', { count: m / 60 }) : t('event.remind.minutesBefore', { count: m })}
                    </option>
                  ))}
              </select>
              {draft.remindMinutes !== undefined && (
                <span data-remind-hint className="font-normal text-[length:calc(11px*var(--fs))]">
                  {t(notify === 'granted' ? 'event.remind.hint' : notify === 'default' ? 'event.remind.hintAsk' : 'event.remind.hintNoNotify')}
                </span>
              )}
            </div>
          )}
          {overnight && (
            <p data-overnight className="text-xs text-sage-dark">
              {t('event.overnightHint', { date: overnight })}
            </p>
          )}
        </div>
        <div className="grid gap-1.5 text-xs font-medium text-muted">
          {t('event.recurrence.label')}
          <div role="radiogroup" aria-label={t('event.recurrence.label')} className="flex flex-wrap gap-1.5">
            {REPEAT_CHOICES.map((r) => {
              const weekly = draft.recurrence === 'weekly'
              const on =
                r === 'weekdays'
                  ? weekly && isMonFri(draft.weekDays)
                  : r === 'weekends'
                    ? weekly && isWeekend(draft.weekDays)
                    : r === 'weekly'
                      ? weekly && !isMonFri(draft.weekDays) && !isWeekend(draft.weekDays)
                      : (draft.recurrence ?? 'none') === r
              return (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() =>
                    set(
                      r === 'weekdays'
                        ? { recurrence: 'weekly', weekDays: [...WEEKDAYS_MON_FRI] }
                        : r === 'weekends'
                          ? { recurrence: 'weekly', weekDays: [...WEEKENDS_SAT_SUN] }
                          : r === 'none'
                            ? { recurrence: undefined, weekDays: undefined }
                            : { recurrence: r, weekDays: undefined },
                    )
                  }
                  className={`h-8 rounded-full border px-3 text-xs font-bold transition-colors ${on ? 'border-sage bg-sage-light text-selected' : 'border-line bg-oat text-muted hover:bg-sage-light/60'}`}
                >
                  {t(`event.recurrence.${r}`)}
                </button>
              )
            })}
          </div>
          {draft.recurrence === 'weekly' && <WeekDayPicker baseISO={draft.dateISO} value={draft.weekDays} onChange={(weekDays) => set({ weekDays })} />}
          {draft.recurrence && draft.recurrence !== 'none' && (
            <Field label={t('event.series.until')} type="date" min={draft.dateISO} value={draft.untilISO ?? ''} onChange={(e) => set({ untilISO: e.target.value || undefined })} />
          )}
        </div>
        {error && <p className="-mt-2 text-xs text-[color:var(--hc-text-c2583d)]">{error}</p>}
        <CardColorPicker bgColor={draft.bgColor} titleColor={draft.titleColor} previewText={draft.title} showPreview={false} onChange={set} />
        <EventIconPicker value={draft.icon} onChange={(icon) => set({ icon })} title={draft.title} note={draft.note} />
        <div className="grid gap-2">
          <Field label={t('event.note')} placeholder={t('event.notePlaceholder')} value={draft.note} onChange={(e) => set({ note: e.target.value })} />
          <SavedPlaceChips
            selectedName={draft.note}
            onPick={(placeName) => {
              const cur = draft.note.trim()
              if (!cur) set({ note: placeName })
              else if (!cur.includes(placeName)) set({ note: `${cur} · ${placeName}` })
            }}
          />
        </div>
        {/* 按鈕列固定在視窗底部：表單很長時照樣看得到「儲存」 */}
        {/* 視窗有 pb-6 下內距，黏在 -bottom-6 才會貼齊視窗底邊，下方不露出表單內容 */}
        <div data-dialog-actions className="sticky -bottom-6 z-10 -mx-6 -mb-6 mt-2 flex flex-wrap items-center gap-2 border-t border-line bg-elevated px-6 py-3">
          {choosing ? (
            <div data-series-scope role="group" aria-label={t('event.series.ask')} className="grid w-full gap-2">
              <p className="text-[length:calc(13px*var(--fs))] font-bold text-ink">{t('event.series.ask')}</p>
              <p className="text-[length:calc(12px*var(--fs))] text-muted">{t('event.series.keepPast')}</p>
              <div className="flex flex-wrap gap-2">
                {choosing.scopes.map((s, i) => (
                  <Button key={s} variant={i === 0 ? 'primary' : 'ghost'} className="min-h-11" onClick={() => saveSeries(choosing.data, s)}>
                    {editSeriesLabel(t, s, occurrence)}
                  </Button>
                ))}
                <Button variant="ghost" className="ml-auto min-h-11" onClick={() => setChoosing(null)}>
                  {t('event.series.back')}
                </Button>
              </div>
            </div>
          ) : (
          <>
          {editing && (
            <>
              <Button
                variant="danger"
                onClick={() => {
                  // 移到「最近刪除」，提示裡可以直接復原（30 天內也能從「最近刪除」還原）
                  if (!activeEvent) return
                  removeEvent(activeEvent.id)
                  const original = activeEvent
                  showToast({
                    message: t('trash.moved'),
                    action: {
                      label: t('trash.undo'),
                      onClick: () => {
                        useAppStore.getState().restoreEvents([original])
                      },
                    },
                  })
                  onClose()
                }}
              >
                {isRepeating ? t('event.deleteSeries') : t('common.delete')}
              </Button>
              {isRepeating && skipTarget && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    if (!activeEvent) return
                    const targetId = activeEvent.id
                    const targetTitle = activeEvent.title
                    const shortDate = skipTarget.slice(5).replace('-', '/')
                    skipEventOnDate(targetId, skipTarget)
                    showToast({
                      message: t('event.skippedToast', { date: shortDate, title: targetTitle }),
                      action: {
                        label: t('trash.undo'),
                        onClick: () => {
                          useAppStore.getState().unskipEventOnDate(targetId, skipTarget)
                        },
                      },
                    })
                    onClose()
                  }}
                >
                  {t('event.skipDate', { date: skipTarget.slice(5).replace('-', '/') })}
                </Button>
              )}
              {isRepeating && activeEvent && occurrence > activeEvent.dateISO && (
                <Button
                  variant="ghost"
                  data-end-series
                  onClick={() => {
                    const undo = endSeries(activeEvent.id, occurrence)
                    showToast({ message: t('event.series.ended', { title: activeEvent.title }), action: { label: t('trash.undo'), onClick: undo } })
                    onClose()
                  }}
                >
                  {t('event.series.end')}
                </Button>
              )}
              <Button
                variant="ghost"
                onClick={() => {
                  const targetDate = occurrenceDate || date || draft.dateISO
                  setDuplicated(true)
                  set({
                    dateISO: targetDate,
                    endDateISO: shiftEndDate(draft.dateISO, targetDate, draft.endDateISO ?? ''),
                    excludedDates: undefined,
                  })
                }}
              >
                {t('event.duplicate')}
              </Button>
              <Button variant="ghost" data-convert-to-task onClick={convertToTask}>
                {t('event.convert.button')}
              </Button>
            </>
          )}
          <Button variant="ghost" className="ml-auto" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit">{t('common.save')}</Button>
          </>
          )}
        </div>
      </form>
    </Dialog>
  )
}

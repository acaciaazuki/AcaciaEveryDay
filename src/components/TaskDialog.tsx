import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { DEFAULT_TEXT_COLOR } from '../core/categories'
import { toLocalISO } from '../core/date'
import { newId, TASK_RECURRENCES, type Subtask, type Task, type TaskRecurrence } from '../core/schema'
import { taskDraftToEvent, type TaskDraft } from '../core/taskConvert'
import { cleanSubtasks, TASK_DURATION_OPTIONS } from '../core/tasks'
import { WEEKDAYS_MON_FRI, WEEKENDS_SAT_SUN, isMonFri, isWeekend, weekDaysToSave } from '../core/weekDays'
import { useAppStore } from '../store/useAppStore'
import { showToast } from '../store/useToastStore'
import { Button } from './Button'
import { CardColorPicker } from './CardColorPicker'
import { Dialog } from './Dialog'
import { Field } from './Field'
import { SavedPlaceChips } from './SavedPlaceChips'
import { TimeField } from './TimeField'
import { WeekDayPicker } from './WeekDayPicker'

/** 重複週期選項：平日、週末存成「每週」加指定星期幾 */
const TASK_REPEAT_CHOICES = [...TASK_RECURRENCES.slice(0, 3), 'weekdays', 'weekends', ...TASK_RECURRENCES.slice(3)] as const

type Draft = TaskDraft
const blank: Draft = { title: '', loc: '', date: '', time: '', titleColor: DEFAULT_TEXT_COLOR, bgColor: '#ffffff' }

const selectClass = 'w-full min-w-0 rounded-(--radius-control) border border-line bg-field px-3 py-2.5 text-sm font-normal text-ink outline-none focus:border-sage'

/** 新增／編輯待辦（緩緩頁與今天頁共用；今天頁按需載入，見 LazyDialogs） */
export function TaskDialog({ task, onClose, onDeleted }: { task: Task | null; onClose: () => void; onDeleted?: () => void }) {
  const { t } = useTranslation()
  const addTask = useAppStore((s) => s.addTask)
  const updateTask = useAppStore((s) => s.updateTask)
  const removeTask = useAppStore((s) => s.removeTask)
  const addEvent = useAppStore((s) => s.addEvent)
  const [draft, setDraft] = useState<Draft>(() => {
    if (!task) return blank
    const { id: _id, done: _done, deletedAt: _del, nextId: _next, ...rest } = task
    void _id
    void _done
    void _del
    void _next
    return { ...blank, ...rest }
  })
  const [error, setError] = useState('')
  const [newSub, setNewSub] = useState('')
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))
  const subtasks = draft.subtasks ?? []
  const setSubtasks = (list: Subtask[]) => set({ subtasks: list })


  const addSub = () => {
    const v = newSub.trim()
    if (!v) return
    setSubtasks([...subtasks, { id: newId(), title: v, done: false }])
    setNewSub('')
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const title = draft.title.trim()
    if (!title) return setError(t('tasks.form.titleRequired'))
    const trimmedNote = draft.note?.trim()
    const data: Draft = {
      ...draft,
      title,
      loc: draft.loc.trim(),
      note: trimmedNote ? trimmedNote : undefined,
      subtasks: cleanSubtasks(draft.subtasks),
      recurrence: draft.recurrence && draft.recurrence !== 'none' ? draft.recurrence : undefined,
      weekDays: weekDaysToSave(draft.recurrence, draft.weekDays, draft.date || toLocalISO()),
      durationMinutes: draft.durationMinutes || undefined,
    }
    if (task) updateTask(task.id, data)
    else addTask(data)
    onClose()
  }

  // 轉為正式行程：用目前表單的內容（含還沒儲存的修改）建立行程，原本的待辦移到回收桶；提示裡可以一鍵復原
  const convertToEvent = () => {
    if (!task) return
    const title = draft.title.trim()
    if (!title) return setError(t('tasks.form.titleRequired'))
    const eventId = addEvent(taskDraftToEvent({ ...draft, title }, t('tasks.subtasks.title')))
    removeTask(task.id)
    showToast({
      message: t('tasks.convert.done', { title }),
      action: {
        label: t('trash.undo'),
        onClick: () => {
          const st = useAppStore.getState()
          st.discardEvents([eventId])
          st.restoreTask(task.id)
        },
      },
    })
    onClose()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={task ? t('tasks.form.editTitle') : t('tasks.form.newTitle')}>
      <form onSubmit={submit} className="grid gap-4" data-task-form>
        <Field label={t('tasks.form.title')} placeholder={t('tasks.form.titlePlaceholder')} value={draft.title} onChange={(e) => set({ title: e.target.value })} autoFocus />
        {error && <p className="-mt-2 text-xs text-[color:var(--hc-text-c2583d)]">{error}</p>}
        <div className="grid gap-2">
          <Field label={t('tasks.form.loc')} value={draft.loc} onChange={(e) => set({ loc: e.target.value })} />
          <SavedPlaceChips selectedName={draft.loc} onPick={(loc) => set({ loc })} />
        </div>
        <label className="grid min-w-0 gap-1.5 text-xs font-medium text-muted">
          {t('tasks.form.note')}
          <textarea
            rows={2}
            placeholder={t('tasks.form.notePlaceholder')}
            value={draft.note ?? ''}
            onChange={(e) => set({ note: e.target.value })}
            className="w-full min-w-0 resize-y rounded-(--radius-control) border border-line bg-field px-3 py-2 text-sm font-normal text-ink outline-none focus:border-sage"
          />
        </label>
        <div className="grid gap-3 min-[30rem]:grid-cols-2">
          <Field label={t('tasks.form.date')} type="date" value={draft.date} onChange={(e) => set({ date: e.target.value })} />
          <TimeField optional label={t('tasks.form.time')} value={draft.time} onChange={(time) => set({ time })} />
        </div>
        <div className="grid gap-3 min-[30rem]:grid-cols-2">
          <label className="grid min-w-0 gap-1.5 text-xs font-medium text-muted">
            {t('tasks.form.duration')}
            <select className={selectClass} value={draft.durationMinutes ?? ''} onChange={(e) => set({ durationMinutes: e.target.value ? Number(e.target.value) : undefined })}>
              <option value="">{t('tasks.form.durationNone')}</option>
              {[...new Set([...TASK_DURATION_OPTIONS, ...(draft.durationMinutes ? [draft.durationMinutes] : [])])]
                .sort((a, b) => a - b)
                .map((m) => (
                  <option key={m} value={m}>
                    {t('tasks.form.minutes', { count: m })}
                  </option>
                ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5 text-xs font-medium text-muted">
            {t('tasks.form.recurrence')}
            <select
              className={selectClass}
              value={
                draft.recurrence === 'weekly' && isMonFri(draft.weekDays)
                  ? 'weekdays'
                  : draft.recurrence === 'weekly' && isWeekend(draft.weekDays)
                    ? 'weekends'
                    : (draft.recurrence ?? 'none')
              }
              onChange={(e) => {
                const v = e.target.value as TaskRecurrence | 'weekdays' | 'weekends'
                set(
                  v === 'weekdays'
                    ? { recurrence: 'weekly', weekDays: [...WEEKDAYS_MON_FRI] }
                    : v === 'weekends'
                      ? { recurrence: 'weekly', weekDays: [...WEEKENDS_SAT_SUN] }
                      : { recurrence: v, weekDays: undefined },
                )
              }}
            >
              {/* 不重複、每天、每週、平日、週末、每月、每年（跟行程的重複週期一樣） */}
              {TASK_REPEAT_CHOICES.map((r) => (
                <option key={r} value={r}>
                  {t(`tasks.recurrence.${r}`)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {draft.recurrence === 'weekly' && (
          <div className="-mt-2 grid gap-1.5 text-xs font-medium text-muted">
            {t('repeat.daysLabel')}
            <WeekDayPicker baseISO={draft.date || toLocalISO()} value={draft.weekDays} onChange={(weekDays) => set({ weekDays })} />
          </div>
        )}
        {draft.time && !draft.durationMinutes && <p className="-mt-2 text-[length:calc(11px*var(--fs))] text-muted">{t('tasks.form.durationHint')}</p>}

        <fieldset className="grid gap-2">
          <legend className="mb-1.5 text-xs font-medium text-muted">{t('tasks.subtasks.title')}</legend>
          {subtasks.length > 0 && (
            <ul className="grid gap-1.5">
              {subtasks.map((s, i) => (
                <li key={s.id} className="flex items-center gap-2">
                  {/* 勾選框本身只有 16px：外面包一層 label，點周圍 44×44 的範圍也能勾選 */}
                  <label className="tap-target grid size-6 shrink-0 cursor-pointer place-items-center">
                    <input
                      type="checkbox"
                      aria-label={t('tasks.subtasks.toggle', { title: s.title })}
                      checked={s.done}
                      onChange={() => setSubtasks(subtasks.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))}
                      className="size-4 accent-sage"
                    />
                  </label>
                  <input
                    aria-label={t('tasks.subtasks.item', { n: i + 1 })}
                    value={s.title}
                    onChange={(e) => setSubtasks(subtasks.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
                    className={`min-w-0 flex-1 rounded-(--radius-control) border border-line bg-field px-2.5 py-1.5 text-sm outline-none focus:border-sage ${s.done ? 'text-muted line-through' : ''}`}
                  />
                  <button
                    type="button"
                    aria-label={t('tasks.subtasks.remove', { title: s.title })}
                    onClick={() => setSubtasks(subtasks.filter((_, j) => j !== i))}
                    className="tap-target grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-[color:var(--hc-bg-fff4f1)] hover:text-[color:var(--hc-text-c2583d)]"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <input
              aria-label={t('tasks.subtasks.new')}
              placeholder={t('tasks.subtasks.placeholder')}
              value={newSub}
              onChange={(e) => setNewSub(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return
                e.preventDefault()
                addSub()
              }}
              className="min-w-0 flex-1 rounded-(--radius-control) border border-line bg-field px-2.5 py-1.5 text-sm outline-none focus:border-sage"
            />
            <Button variant="ghost" onClick={addSub}>
              {t('tasks.subtasks.add')}
            </Button>
          </div>
        </fieldset>

        <CardColorPicker bgColor={draft.bgColor} titleColor={draft.titleColor} previewText={draft.title} onChange={set} />
        <div className="mt-2 flex flex-wrap gap-2">
          {task && (
            <Button
              variant="danger"
              onClick={() => {
                removeTask(task.id)
                onDeleted?.()
                onClose()
              }}
            >
              {t('tasks.trash.moveTo')}
            </Button>
          )}
          {task && (
            <Button variant="ghost" data-convert-to-event onClick={convertToEvent}>
              {t('tasks.convert.button')}
            </Button>
          )}
          <Button variant="ghost" className="ml-auto" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit">{t('common.save')}</Button>
        </div>
      </form>
    </Dialog>
  )
}


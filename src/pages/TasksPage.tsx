import { Icon, IconBadge } from '../components/AcaciaIcons'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Button } from '../components/Button'
import { ColorSwatches, TextColorSwatches } from '../components/ColorSwatches'
import { Dialog } from '../components/Dialog'
import { Field } from '../components/Field'
import { TimeField } from '../components/TimeField'
import { WeekDayPicker } from '../components/WeekDayPicker'
import { useWeekDaysText } from '../hooks/useWeekDaysText'
import { WEEKDAYS_MON_FRI, isMonFri, weekDaysToSave } from '../core/weekDays'
import { PageHead } from '../components/PageHead'
import { SavedPlaceChips } from '../components/SavedPlaceChips'
import { StorageBadge } from '../components/StorageBadge'
import { Toast } from '../components/Toast'
import { externalLinkProps, safeExternalUrl } from '../core/safeUrl'
import { lowStockReminders } from '../core/inventory'
import { useInvCategories } from '../hooks/useInvCategories'
import { toLocalISO } from '../core/date'
import { useNow } from '../hooks/useNow'
import { DEFAULT_TEXT_COLOR, TASK_PALETTES } from '../core/categories'
import { getContrastRatio, isReadable, MIN_CONTRAST, parseHex, suggestTextColor } from '../core/contrast'
import { newId, TASK_RECURRENCES, type Subtask, type Task, type TaskRecurrence } from '../core/schema'
import { cleanSubtasks, isOverdue, liveTasks, overdueTasks, subtaskProgress, TASK_DURATION_OPTIONS, trashedTasks } from '../core/tasks'
import { trashDaysLeft } from '../core/trash'
import { useOpenFromUrl } from '../hooks/useOpenFromUrl'
import { formatTime } from '../core/time'
import { useAppStore } from '../store/useAppStore'
import { purgeTrashNow } from '../store/trashPurge'
import { useThemedColors } from '../theme/useThemedColors'

type Draft = Omit<Task, 'id' | 'done' | 'deletedAt' | 'nextId'>
const blank: Draft = { title: '', loc: '', date: '', time: '', titleColor: DEFAULT_TEXT_COLOR, bgColor: '#ffffff' }

/** 「已完成」區塊的展開狀態（每台裝置各自記住；key 以 acacia 開頭，「刪除所有資料」會一起清掉） */
const DONE_OPEN_KEY = 'acacia_tasks_done_open'
const readDoneOpen = () => {
  try {
    return localStorage.getItem(DONE_OPEN_KEY) === '1'
  } catch {
    return false
  }
}
const writeDoneOpen = (open: boolean) => {
  try {
    localStorage.setItem(DONE_OPEN_KEY, open ? '1' : '0')
  } catch {
    // 無痕模式等無法寫入時只是不記住，不影響操作
  }
}

export function TasksPage() {
  const { t } = useTranslation()
  const allTasks = useAppStore((s) => s.tasks)
  // 回收桶裡的待辦不顯示在清單（也不能從搜尋結果開啟）
  const tasks = liveTasks(allTasks)
  const toggleTask = useAppStore((s) => s.toggleTask)
  const rescheduleOverdue = useAppStore((s) => s.rescheduleOverdue)
  const removeTasks = useAppStore((s) => s.removeTasks)
  const [editing, setEditing] = useState<Task | 'new' | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const clearToast = useCallback(() => setToast(null), [])
  const [doneOpen, setDoneOpen] = useState(readDoneOpen)
  useOpenFromUrl(tasks, setEditing)
  // 進到稍後辦時順便清掉回收桶滿 30 天的待辦（App 啟動與同步時也會清）
  useEffect(() => purgeTrashNow(), [])

  const now = useNow()
  const todayISO = toLocalISO(now)
  const pending = tasks.filter((x) => !x.done)
  const done = tasks.filter((x) => x.done)
  const overdue = overdueTasks(pending, todayISO)

  const toggle = (task: Task) => {
    const created = toggleTask(task.id, todayISO)
    if (created) setToast(t('tasks.recurrence.created', { date: created.date }))
  }
  const toggleDoneOpen = () => {
    setDoneOpen(!doneOpen)
    writeDoneOpen(!doneOpen)
  }
  const clearCompleted = () => {
    const n = removeTasks(done.map((x) => x.id))
    if (n > 0) setToast(t('tasks.trash.movedMany', { count: n }))
  }

  return (
    <>
      <PageHead
        title={t('tasks.title')}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <StorageBadge />
            <Button size="page" data-quick-add aria-keyshortcuts="n" title={t('common.quickAddShortcut')} onClick={() => setEditing('new')}>
              {t('tasks.add')}
            </Button>
          </div>
        }
      />

      <LowStockSection />

      {tasks.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid gap-6">
          {/* 清單有東西之後也保留快速新增，想到什麼打一行按 Enter 就好 */}
          <QuickAddForm className="w-full" />
          {overdue.length > 0 && (
            <section
              data-overdue-triage
              aria-labelledby="overdue-title"
              className="rounded-(--radius-card) border border-[color:var(--hc-line-e8dfcc)] bg-[color:var(--hc-bg-f7f2e8)] p-4 shadow-soft sm:px-5"
            >
              <h2 id="overdue-title" className="text-[length:calc(14px*var(--fs))] font-bold text-ink">
                {t('tasks.overdue.title', { count: overdue.length })}
              </h2>
              <p className="mt-1 text-[length:calc(12px*var(--fs))] text-[color:var(--hc-text-7d7462)]">{t('tasks.overdue.hint')}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  onClick={() => {
                    const n = rescheduleOverdue('today', todayISO)
                    if (n > 0) setToast(t('tasks.overdue.movedToday', { count: n }))
                  }}
                >
                  {t('tasks.overdue.moveToday')}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    const n = rescheduleOverdue('unscheduled', todayISO)
                    if (n > 0) setToast(t('tasks.overdue.unscheduled', { count: n }))
                  }}
                >
                  {t('tasks.overdue.unschedule')}
                </Button>
              </div>
            </section>
          )}

          {pending.length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-bold text-muted">
                {t('tasks.pending')} · {pending.length}
              </h2>
              <TaskList
                list={pending}
                todayISO={todayISO}
                onToggle={toggle}
                onEdit={setEditing}
                onMoveToday={(task) => {
                  if (rescheduleOverdue('today', todayISO, [task.id]) > 0) setToast(t('tasks.overdue.movedToday', { count: 1 }))
                }}
              />
            </section>
          )}

          {done.length > 0 && (
            <section data-done-section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <button type="button" aria-expanded={doneOpen} onClick={toggleDoneOpen} className="inline-flex items-center gap-1.5 text-sm font-bold text-muted hover:text-ink">
                  <span aria-hidden className={`inline-block transition-transform ${doneOpen ? 'rotate-90' : ''}`}>
                    ›
                  </span>
                  {t('tasks.completedCount', { count: done.length })}
                </button>
                <button type="button" onClick={clearCompleted} className="text-[length:calc(12px*var(--fs))] font-semibold text-sage hover:text-sage-dark">
                  {t('tasks.clearCompleted')}
                </button>
              </div>
              {doneOpen && <TaskList list={done} todayISO={todayISO} onToggle={toggle} onEdit={setEditing} />}
            </section>
          )}
        </div>
      )}

      <TrashSection tasks={allTasks} onToast={setToast} />

      {editing && (
        <TaskDialog
          key={editing === 'new' ? 'new' : editing.id}
          task={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onDeleted={() => setToast(t('tasks.trash.moved'))}
        />
      )}
      {toast && <Toast message={toast} onDone={clearToast} />}
    </>
  )
}

function TaskList({
  list,
  todayISO,
  onToggle,
  onEdit,
  onMoveToday,
}: {
  list: Task[]
  todayISO: string
  onToggle: (task: Task) => void
  onEdit: (task: Task) => void
  onMoveToday?: (task: Task) => void
}) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const weekDaysText = useWeekDaysText()
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3">
      {list.map((task) => {
        const progress = subtaskProgress(task)
        const late = isOverdue(task, todayISO)
        const repeat = task.recurrence && task.recurrence !== 'none' ? task.recurrence : null
        return (
          <li
            key={task.id}
            data-task={task.id}
            className="flex items-start gap-3 rounded-(--radius-card) border border-line p-4 shadow-soft"
            style={{ background: tc.card(task.bgColor || '#fff', task.titleColor).bg }}
          >
            <button
              type="button"
              aria-label={task.done ? t('tasks.markUndone') : t('tasks.markDone')}
              onClick={() => onToggle(task)}
              className={`tap-target mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 text-[length:calc(10px*var(--fs))] text-on-sage ${task.done ? 'border-sage bg-sage' : 'border-[color:var(--hc-line-cfd8d3)] bg-paper/60'}`}
            >
              {task.done && <Icon name="check" className="size-[1.3em]" />}
            </button>
            <div className="min-w-0 flex-1">
              <button type="button" className="w-full text-left" onClick={() => onEdit(task)}>
                <h3 className={`font-bold ${task.done ? 'line-through opacity-50' : ''}`} style={{ color: tc.card(task.bgColor || '#fff', task.titleColor).text }}>
                  {task.title}
                </h3>
                <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[length:calc(11px*var(--fs))] text-muted" style={task.titleColor ? { color: tc.card(task.bgColor || '#fff', task.titleColor).text, opacity: 0.78 } : undefined}>
                  {task.loc && (
                    <span className="inline-flex items-center gap-1">
                      <Icon name="pin" className="size-[1.5em]" /> {task.loc}
                    </span>
                  )}
                  {(task.date || task.time) && (
                    <span className="inline-flex items-center gap-1">
                      <Icon name="calendar" className="size-[1.5em]" /> {task.date} {formatTime(task.time)}
                      {task.durationMinutes ? ` · ${t('tasks.form.minutes', { count: task.durationMinutes })}` : ''}
                    </span>
                  )}
                  {repeat && (
                    <span className="inline-flex items-center gap-1">
                      <Icon name="recurring" className="size-[1.5em]" /> {(repeat === 'weekly' && weekDaysText(task.weekDays)) || t(`tasks.recurrence.${repeat}`)}
                    </span>
                  )}
                  {progress && (
                    <span data-subtask-progress aria-label={t('tasks.subtasks.progress', { done: progress.done, total: progress.total })}>
                      <Icon name="check" className="mr-0.5 inline size-[1.3em] align-[-0.2em]" />
                      {progress.done}/{progress.total}
                    </span>
                  )}
                </p>
              </button>
              {task.note && (
                <TaskNote
                  note={task.note}
                  color={task.titleColor ? tc.card(task.bgColor || '#fff', task.titleColor).text : undefined}
                />
              )}
              {late && onMoveToday && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[color:var(--hc-bg-f3ecdf)] px-2 py-0.5 text-[length:calc(10.5px*var(--fs))] font-semibold text-[color:var(--hc-text-7d6a48)]">{t('tasks.overdue.badge')}</span>
                  <button type="button" onClick={() => onMoveToday(task)} className="text-[length:calc(11.5px*var(--fs))] font-bold text-sage hover:text-sage-dark">
                    {t('tasks.overdue.moveOneToday')}
                  </button>
                </div>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/** 快速新增：只填名稱、按 Enter 就加進不限期的稍後辦（空白狀態與清單上方共用） */
function QuickAddForm({ className = '' }: { className?: string }) {
  const { t } = useTranslation()
  const addTask = useAppStore((s) => s.addTask)
  const [title, setTitle] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const v = title.trim()
    if (!v) return
    addTask({ title: v, loc: '', date: '', time: '' })
    setTitle('')
  }
  return (
      <form data-tasks-quick-add onSubmit={submit} className={`flex gap-2 ${className}`}>
        <input
          aria-label={t('tasks.quickAdd')}
          placeholder={t('tasks.form.titlePlaceholder')}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="min-w-0 flex-1 rounded-(--radius-control) border border-line bg-oat px-3 py-2.5 text-sm outline-none focus:border-sage"
        />
        <Button type="submit">{t('common.add')}</Button>
      </form>
  )
}

/** 第一次進來、還沒有任何待辦時：溫柔的空白狀態＋快速新增 */
function EmptyState() {
  const { t } = useTranslation()
  return (
    <section data-tasks-empty className="grid justify-items-center gap-4 rounded-(--radius-card) bg-paper px-6 py-10 text-center shadow-card">
      <EmptyArt />
      <p className="max-w-[26em] text-[length:calc(14px*var(--fs))] leading-relaxed text-[color:var(--hc-text-5f6b65)]">{t('tasks.empty')}</p>
      <QuickAddForm className="w-full max-w-[420px]" />
    </section>
  )
}

/** 空白狀態的小插畫：一朵雲和一枝鼠尾草葉（純裝飾） */
function EmptyArt() {
  return (
    <svg aria-hidden width="132" height="92" viewBox="0 0 132 92" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="66" cy="84" rx="44" ry="5" fill="#eef3ef" />
      <path d="M38 46c-9 0-15-6-15-13s6-13 14-13c2-9 10-15 20-15 9 0 17 6 19 14 1 0 2-1 4-1 8 0 14 6 14 14s-6 14-14 14H38z" fill="#dff2e9" />
      <path d="M50 30c3-2 7-2 10 0M74 26c2-1 5-1 7 1" fill="none" stroke="#b9d9c8" strokeWidth="2" strokeLinecap="round" />
      <path d="M92 82C90 70 86 60 78 52" fill="none" stroke="#7d9a86" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M86 66c-9-1-14-7-15-14 8 0 14 5 15 14z" fill="#527b67" opacity=".85" />
      <path d="M89 74c2-9 9-13 16-13-1 8-7 13-16 13z" fill="#7fb69c" />
      <path d="M82 57c-5-6-4-13 0-18 4 5 5 12 0 18z" fill="#93c2ab" />
      <circle cx="104" cy="22" r="3" fill="#f2d58a" />
      <circle cx="112" cy="32" r="1.8" fill="#f2d58a" opacity=".7" />
    </svg>
  )
}

/** 回收桶：刪除的待辦保留 30 天，可以復原或永久刪除 */
function TrashSection({ tasks, onToast }: { tasks: readonly Task[]; onToast: (msg: string) => void }) {
  const { t } = useTranslation()
  const restoreTask = useAppStore((s) => s.restoreTask)
  const discardTask = useAppStore((s) => s.discardTask)
  const [open, setOpen] = useState(false)
  // 打開頁面時的時間：剩餘天數在頁面開著的期間不跳動（打開之後才刪除的，從刪除時間算，不會多出一天）
  const [now] = useState(() => Date.now())
  const entries = trashedTasks(tasks)
  if (entries.length === 0) return null
  return (
    <section data-task-trash className="mt-8 border-t border-line pt-5">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="inline-flex items-center gap-1.5 text-sm font-bold text-muted hover:text-ink">
        <span aria-hidden className={`inline-block transition-transform ${open ? 'rotate-90' : ''}`}>
          ›
        </span>
        {t('tasks.trash.title', { count: entries.length })}
      </button>
      {open && (
        <>
          <p className="mt-2 text-[length:calc(12px*var(--fs))] text-muted">{t('tasks.trash.intro')}</p>
          <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3">
            {entries.map((task) => (
              <li key={task.id} data-trash-task={task.id} className="grid gap-2 rounded-(--radius-control) border border-dashed border-line bg-paper/70 p-3">
                <div className="grid gap-0.5">
                  <span className="truncate text-[length:calc(14px*var(--fs))] font-semibold text-[color:var(--hc-text-6f7a74)]">{task.title}</span>
                  <span className="text-[length:calc(12px*var(--fs))] text-muted">{t('trash.daysLeft', { count: trashDaysLeft(task.deletedAt, Math.max(now, task.deletedAt)) })}</span>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      restoreTask(task.id)
                      onToast(t('tasks.trash.restored', { title: task.title }))
                    }}
                  >
                    {t('tasks.trash.restore')}
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => {
                      if (!window.confirm(t('trash.purgeConfirm', { title: task.title }))) return
                      discardTask(task.id)
                    }}
                  >
                    {t('trash.purge')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

/**
 * 庫存不足提醒：不存成待辦，每次依庫存與購物清單即時算出來。
 * 補貨到安全庫存（例如購物清單打勾自動入庫）後就自動消失，不會留下殘留的待辦
 */
function LowStockSection() {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const inventory = useAppStore((s) => s.inventory)
  const shopping = useAppStore((s) => s.shopping)
  const addToShopping = useAppStore((s) => s.addInventoryToShopping)
  const cats = useInvCategories()
  const now = useNow()
  const [toast, setToast] = useState<string | null>(null)
  const clearToast = useCallback(() => setToast(null), [])
  const list = lowStockReminders(inventory, shopping)
  if (list.length === 0) return toast ? <Toast message={toast} onDone={clearToast} /> : null
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

  return (
    <section className="mb-6 rounded-(--radius-card) border border-line bg-[color:var(--hc-bg-f3f8f4)] p-4 shadow-soft" aria-labelledby="low-stock-title">
      <h2 id="low-stock-title" className="flex items-center gap-2 text-sm font-bold text-sage-dark">
        <Icon name="box" className="size-[1.4em]" />
        {t('tasks.lowStock.title')} · {list.length}
      </h2>
      <p className="mt-1 text-[length:calc(11px*var(--fs))] text-muted">{t('tasks.lowStock.hint')}</p>
      <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3">
        {list.map(({ item, need, pending }) => {
          const st = cats.of(item.cat)
          const unit = item.unit || t('inv.defaultUnit')
          return (
            <li key={item.id} className="grid content-start gap-2.5 rounded-xl border border-l-4 border-line bg-paper p-3.5" style={{ borderLeftColor: tc.fg(st.fg) }}>
              <div className="flex items-start gap-3">
                <IconBadge name={st.icon} bg={st.bg} />
                <Link to={`/inventory?open=${item.id}`} className="min-w-0 flex-1" aria-label={t('tasks.lowStock.openItem', { name: item.name })}>
                  <strong className="block truncate text-sm">{item.name}</strong>
                  <small className="mt-0.5 block text-[length:calc(11px*var(--fs))] text-muted">
                    {t('tasks.lowStock.detail', { stock: item.stock, min: item.minStock, need, unit })}
                  </small>
                </Link>
              </div>
              {pending ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-(--radius-control) bg-sage-light px-3 py-1.5 text-xs font-bold text-sage-dark">
                    <Icon name="check" className="size-[1.2em]" />
                    {t('tasks.lowStock.inList', { count: pending.quantity ?? 1, unit })}
                  </span>
                  <Link to={`/shopping?open=${pending.id}`} className="ml-auto text-xs font-bold text-sage-dark underline-offset-2 hover:underline">
                    {t('tasks.lowStock.goShopping')}
                  </Link>
                </div>
              ) : (
                <Button
                  className="justify-self-end px-3! py-1.5!"
                  onClick={() => {
                    const n = addToShopping(item.id, toLocalISO(now), time)
                    if (n > 0) setToast(t('inv.toast.added', { name: item.name, count: n, unit }))
                  }}
                >
                  {t('inv.action.addToList', { count: need, unit })}
                </Button>
              )}
            </li>
          )
        })}
      </ul>
      {toast && <Toast message={toast} onDone={clearToast} />}
    </section>
  )
}

/** 色票與選色器用的 6 碼色碼；格式不對時用預設值 */
const hex6 = (v: string | undefined, fallback: string) => {
  const rgb = parseHex(v)
  return rgb ? `#${rgb.map((x) => x.toString(16).padStart(2, '0')).join('')}` : fallback
}

const selectClass = 'w-full min-w-0 rounded-(--radius-control) border border-line bg-oat px-3 py-2.5 text-sm font-normal text-ink outline-none focus:border-sage'

function TaskDialog({ task, onClose, onDeleted }: { task: Task | null; onClose: () => void; onDeleted: () => void }) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const addTask = useAppStore((s) => s.addTask)
  const updateTask = useAppStore((s) => s.updateTask)
  const removeTask = useAppStore((s) => s.removeTask)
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

  const bg = hex6(draft.bgColor, '#ffffff')
  const text = hex6(draft.titleColor, DEFAULT_TEXT_COLOR)
  // 預覽與對比檢查都用「目前主題實際看到的顏色」：深色模式時是夜間轉換後的配色（存的仍是日間色碼）
  const shown = tc.card(bg, text)
  const readable = isReadable(shown.text ?? text, shown.bg ?? bg)
  const ratio = getContrastRatio(shown.text ?? text, shown.bg ?? bg)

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

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={task ? t('tasks.form.editTitle') : t('tasks.form.newTitle')}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label={t('tasks.form.title')} placeholder={t('tasks.form.titlePlaceholder')} value={draft.title} onChange={(e) => set({ title: e.target.value })} autoFocus />
        {error && <p className="-mt-2 text-xs text-[color:var(--hc-text-c2583d)]">{error}</p>}
        <div className="grid gap-2">
          <Field label={t('tasks.form.loc')} value={draft.loc} onChange={(e) => set({ loc: e.target.value })} />
          <SavedPlaceChips selectedName={draft.loc} onPick={(loc) => set({ loc })} />
        </div>
        <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-muted">
          {t('tasks.form.note')}
          <textarea
            rows={2}
            placeholder={t('tasks.form.notePlaceholder')}
            value={draft.note ?? ''}
            onChange={(e) => set({ note: e.target.value })}
            className="w-full min-w-0 resize-y rounded-(--radius-control) border border-line bg-oat px-3 py-2 text-sm font-normal text-ink outline-none focus:border-sage"
          />
        </label>
        <div className="grid gap-3 min-[30rem]:grid-cols-2">
          <Field label={t('tasks.form.date')} type="date" value={draft.date} onChange={(e) => set({ date: e.target.value })} />
          <TimeField optional label={t('tasks.form.time')} value={draft.time} onChange={(time) => set({ time })} />
        </div>
        <div className="grid gap-3 min-[30rem]:grid-cols-2">
          <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-muted">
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
          <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-muted">
            {t('tasks.form.recurrence')}
            <select
              className={selectClass}
              value={draft.recurrence === 'weekly' && isMonFri(draft.weekDays) ? 'weekdays' : (draft.recurrence ?? 'none')}
              onChange={(e) => {
                const v = e.target.value as TaskRecurrence | 'weekdays'
                set(v === 'weekdays' ? { recurrence: 'weekly', weekDays: [...WEEKDAYS_MON_FRI] } : { recurrence: v, weekDays: undefined })
              }}
            >
              {TASK_RECURRENCES.map((r) => (
                <option key={r} value={r}>
                  {t(`tasks.recurrence.${r}`)}
                </option>
              ))}
              <option value="weekdays">{t('repeat.weekdays')}</option>
            </select>
          </label>
        </div>
        {draft.recurrence === 'weekly' && (
          <div className="-mt-2 grid gap-1.5 text-xs font-semibold text-muted">
            {t('repeat.daysLabel')}
            <WeekDayPicker baseISO={draft.date || toLocalISO()} value={draft.weekDays} onChange={(weekDays) => set({ weekDays })} />
          </div>
        )}
        {draft.time && !draft.durationMinutes && <p className="-mt-2 text-[length:calc(11px*var(--fs))] text-muted">{t('tasks.form.durationHint')}</p>}

        <fieldset className="grid gap-2">
          <legend className="mb-1.5 text-xs font-semibold text-muted">{t('tasks.subtasks.title')}</legend>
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
                    className={`min-w-0 flex-1 rounded-(--radius-control) border border-line bg-oat px-2.5 py-1.5 text-sm outline-none focus:border-sage ${s.done ? 'text-muted line-through' : ''}`}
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
              className="min-w-0 flex-1 rounded-(--radius-control) border border-line bg-oat px-2.5 py-1.5 text-sm outline-none focus:border-sage"
            />
            <Button variant="ghost" onClick={addSub}>
              {t('tasks.subtasks.add')}
            </Button>
          </div>
        </fieldset>

        <div className="grid gap-1.5 text-xs font-semibold text-muted">
          {t('tasks.form.palette')}
          <div role="group" aria-label={t('tasks.form.palette')} className="flex flex-wrap gap-2">
            {TASK_PALETTES.map((p) => {
              const on = bg === p.bg && text === p.txt
              return (
                <button
                  key={p.key}
                  type="button"
                  aria-pressed={on}
                  aria-label={t(`colors.palette.${p.key}`)}
                  title={t(`colors.palette.${p.key}`)}
                  onClick={() => set({ bgColor: p.bg, titleColor: p.txt })}
                  className={`rounded-full border px-3 py-1.5 text-[length:calc(11.5px*var(--fs))] font-bold ${on ? 'border-sage ring-2 ring-sage/30' : 'border-line'}`}
                  style={(({ bg, text }) => ({ background: bg, color: text }))(tc.card(p.bg, p.txt))}
                >
                  {t(`colors.palette.${p.key}`)}
                </button>
              )
            })}
          </div>
        </div>
        <div className="grid gap-1.5 text-xs font-semibold text-muted">
          {t('tasks.form.color')}
          <ColorSwatches label={t('tasks.form.color')} value={draft.bgColor} onChange={(c) => set({ bgColor: c.bg })} />
        </div>
        <div className="grid gap-1.5 text-xs font-semibold text-muted">
          {t('tasks.form.textColor')}
          <TextColorSwatches label={t('tasks.form.textColor')} value={draft.titleColor ?? DEFAULT_TEXT_COLOR} onChange={(c) => set({ titleColor: c })} />
        </div>
        <div className="flex flex-wrap gap-4 text-xs font-semibold text-muted">
          <label className="inline-flex items-center gap-2">
            <input type="color" value={bg} onChange={(e) => set({ bgColor: e.target.value })} className="size-8 cursor-pointer rounded-full border border-line bg-paper p-0.5" />
            {t('tasks.form.customBg')}
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="color" value={text} onChange={(e) => set({ titleColor: e.target.value })} className="size-8 cursor-pointer rounded-full border border-line bg-paper p-0.5" />
            {t('tasks.form.customText')}
          </label>
        </div>
        {!readable && (
          <div data-contrast-warning role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-(--radius-control) bg-[color:var(--hc-bg-f7f2e8)] px-3 py-2.5 text-[length:calc(12px*var(--fs))] text-[color:var(--hc-text-6f624a)]">
            <span className="min-w-0 flex-1">
              {t('tasks.form.lowContrast', { ratio: ratio ? ratio.toFixed(1) : '', min: MIN_CONTRAST })}
            </span>
            <button type="button" onClick={() => set({ titleColor: suggestTextColor(text, bg) })} className="font-bold text-sage-dark hover:underline">
              {t('tasks.form.autoContrast')}
            </button>
          </div>
        )}
        <div className="rounded-(--radius-control) border border-line px-4 py-3 text-sm font-bold" data-color-preview style={{ background: shown.bg, color: shown.text }}>
          {draft.title || t('tasks.form.preview')}
        </div>
        <div className="mt-2 flex gap-2">
          {task && (
            <Button
              variant="danger"
              onClick={() => {
                removeTask(task.id)
                onDeleted()
                onClose()
              }}
            >
              {t('tasks.trash.moveTo')}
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

const URL_SPLIT_RE = /(https?:\/\/[^\s<>"']+)/g

/** 待辦備註：純文字保留換行，遇到安全的 http(s) 網址自動轉為另開分頁的可點擊連結 */
function TaskNote({ note, color }: { note: string; color?: string }) {
  const parts = note.split(URL_SPLIT_RE)
  return (
    <p
      data-task-note
      className="mt-1.5 text-[length:calc(12px*var(--fs))] leading-relaxed break-words whitespace-pre-line text-muted"
      style={color ? { color, opacity: 0.85 } : undefined}
    >
      {parts.map((part, idx) => {
        if (idx % 2 === 1) {
          const href = safeExternalUrl(part)
          if (href) {
            return (
              <a
                key={idx}
                href={href}
                {...externalLinkProps}
                className="font-semibold text-sage-dark underline underline-offset-2 hover:text-sage"
              >
                {part}
              </a>
            )
          }
        }
        return <span key={idx}>{part}</span>
      })}
    </p>
  )
}

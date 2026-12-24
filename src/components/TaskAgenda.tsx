import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { Task } from '../core/schema'
import { taskSpan } from '../core/tasks'
import { formatTime } from '../core/time'
import { useThemedColors } from '../theme/useThemedColors'
import { Icon } from './AcaciaIcons'

/** 待辦卡片的配色：沒自訂背景時用淡米色，跟今天頁時間軸一致 */
function useTaskColors(task: Task) {
  return useThemedColors().pick(task.bgColor, task.titleColor, '#f6f5f0')
}

const taskHref = (task: Task) => `/tasks?open=${encodeURIComponent(task.id)}`

/** 時間文字：有排時間顯示時段，沒有就留空（整天） */
function useTaskTime() {
  const { t } = useTranslation()
  return (task: Task) => {
    const span = taskSpan(task)
    return span ? `${formatTime(span.start)}–${formatTime(span.end)}` : t('calendar.shopping.allDay')
  }
}

/** 月曆格子裡的待辦小標籤（虛線框、前面有待辦圖示），點了前往緩緩編輯 */
export function TaskChip({ task }: { task: Task }) {
  const c = useTaskColors(task)
  const { t } = useTranslation()
  const label = `${task.time ? `${task.time} ` : ''}${task.title}${task.done ? `（${t('calendar.taskDone')}）` : ''}`
  return (
    <Link
      to={taskHref(task)}
      data-calendar-task={task.id}
      title={label}
      aria-label={label}
      onClick={(e) => e.stopPropagation()}
      data-done={task.done || undefined}
      className={`flex w-full min-w-0 items-center gap-0.5 overflow-hidden rounded border border-dashed border-[color:var(--hc-line-cfdcd4)] px-1 py-px text-left text-[length:calc(11px*var(--fs))] leading-[1.125rem] font-medium ${task.done ? 'opacity-60' : ''}`}
      style={{ background: c.bg, color: c.text }}
    >
      {task.time && <span className="shrink-0">{task.time}</span>}
      <Icon name={task.done ? 'check' : 'tasks'} className="size-[1.3em] shrink-0" />
      <span className={`min-w-0 truncate ${task.done ? 'line-through' : ''}`}>{task.title}</span>
    </Link>
  )
}

/** 手機月曆格子裡的待辦精簡標籤：只顯示標題、不能點（整格點下去開「這一天」面板） */
export function PhoneTaskChip({ task }: { task: Task }) {
  const c = useTaskColors(task)
  return (
    <span
      data-phone-task={task.id}
      className={`block truncate rounded-sm border border-dashed border-[color:var(--hc-line-cfdcd4)] px-0.5 text-[length:calc(9px*var(--fs))] leading-[0.875rem] font-medium ${task.done ? 'line-through opacity-60' : ''}`}
      style={{ background: c.bg, color: c.text }}
    >
      {task.title}
    </span>
  )
}

/** 當日清單裡的待辦卡片：左邊一鍵完成，點文字前往緩緩編輯 */
export function TaskDayCard({ task, onToggle }: { task: Task; onToggle: (task: Task) => void }) {
  const { t } = useTranslation()
  const c = useTaskColors(task)
  const tc = useThemedColors()
  const timeText = useTaskTime()
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-dashed border-[color:var(--hc-line-cfdcd4)] px-3 py-2.5" {...tc.pickedAttr(task.bgColor, task.titleColor)} style={{ background: c.bg, color: c.text }}>
      <button
        type="button"
        aria-label={`${t(task.done ? 'tasks.markUndone' : 'tasks.markDone')}：${task.title}`}
        aria-pressed={task.done}
        title={t(task.done ? 'tasks.markUndone' : 'tasks.markDone')}
        onClick={() => onToggle(task)}
        className={`tap-target mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 hover:border-sage ${task.done ? 'border-sage bg-sage text-on-sage' : 'border-[color:var(--hc-line-cfd8d3)] bg-paper/70'}`}
      >
        {task.done && <Icon name="check" className="size-full" />}
      </button>
      <Link to={taskHref(task)} data-day-task={task.id} className="block min-w-0 flex-1">
        <strong className="flex items-center gap-1.5 text-[length:calc(13px*var(--fs))]" style={{ color: c.text || 'var(--color-ink)' }}>
          <Icon name="tasks" className="size-[1.3em] shrink-0" />
          <span className={`min-w-0 truncate ${task.done ? 'line-through opacity-70' : ''}`}>{task.title}</span>
        </strong>
        <small className="text-[length:calc(11px*var(--fs))] text-muted tabular-nums">
          {t('today.taskSource')} · {task.done ? t('calendar.taskDone') : timeText(task)}
          {task.loc && ` · ${task.loc}`}
        </small>
      </Link>
    </div>
  )
}

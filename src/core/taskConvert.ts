import { addDays, toLocalISO } from './date'
import type { CalendarEvent, Task } from './schema'
import { DEFAULT_TASK_MINUTES } from './tasks'
import { parseHHMM, toHHMM } from './time'
import { weekDaysToSave } from './weekDays'

/** 待辦表單的內容（不含 id、完成狀態與回收桶欄位） */
export type TaskDraft = Omit<Task, 'id' | 'done' | 'deletedAt' | 'nextId'>

/**
 * 待辦轉成行程時的備註：地點、原本的備註與細項（[x] 表示已完成、[ ] 表示未完成）都寫進行程備註，不會因為轉換而遺失。
 * subtasksLabel 是「細項」的翻譯文字。
 */
export function taskToEventNote(draft: Pick<TaskDraft, 'loc' | 'note' | 'subtasks'>, subtasksLabel: string): string {
  const subs = (draft.subtasks ?? []).filter((s) => s.title.trim())
  return [
    draft.loc.trim(),
    draft.note?.trim() ?? '',
    subs.length ? `${subtasksLabel}：${subs.map((s) => `${s.done ? '[x]' : '[ ]'} ${s.title.trim()}`).join('、')}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * 待辦表單內容 → 行程：沒填日期記在今天；有時間時依預估時長（沒填算 30 分鐘）算出結束時間，跨過午夜時結束日是隔天；
 * 沒填時間就是整天行程。
 */
export function taskDraftToEvent(draft: TaskDraft, subtasksLabel: string, todayISO = toLocalISO()): Omit<CalendarEvent, 'id'> {
  const dateISO = draft.date || todayISO
  const p = parseHHMM(draft.time)
  let start = ''
  let end = ''
  let endDateISO = ''
  if (p) {
    const s = p.h * 60 + p.m
    const e = s + (draft.durationMinutes ?? DEFAULT_TASK_MINUTES)
    start = toHHMM(p.h, p.m)
    end = toHHMM(Math.floor((e % 1440) / 60), e % 60)
    if (e >= 1440) endDateISO = addDays(dateISO, Math.floor(e / 1440))
  }
  const recurrence = draft.recurrence && draft.recurrence !== 'none' ? draft.recurrence : undefined
  return {
    title: draft.title.trim(),
    dateISO,
    ...(endDateISO && { endDateISO }),
    start,
    end,
    note: taskToEventNote(draft, subtasksLabel),
    bgColor: draft.bgColor,
    titleColor: draft.titleColor,
    ...(recurrence && { recurrence, weekDays: weekDaysToSave(recurrence, draft.weekDays, dateISO) }),
  }
}

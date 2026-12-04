import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { emptyAppData } from '../core/schema'
import i18n from '../i18n'
import { TasksPage } from '../pages/TasksPage'
import { useAppStore } from '../store/useAppStore'
import { EventDialog } from './EventDialog'

describe('重複週期：平日與自訂星期', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it('行程選「平日」存成每週一到五；改選每週再挑星期三、五', () => {
    const { unmount } = render(<EventDialog event={null} date="2026-12-07" onClose={() => {}} />)
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('要做什麼？'), { target: { value: '晨會' } })
    fireEvent.click(within(dialog).getByRole('radio', { name: '平日（一到五）' }))
    expect(within(dialog).getByRole('radio', { name: '平日（一到五）' })).toHaveAttribute('aria-checked', 'true')
    expect(within(dialog).getByRole('radio', { name: '每週' })).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().events[0]).toMatchObject({ recurrence: 'weekly', weekDays: [1, 2, 3, 4, 5] })
    unmount()

    render(<EventDialog event={null} date="2026-12-07" onClose={() => {}} />)
    const d2 = screen.getByRole('dialog')
    fireEvent.change(within(d2).getByLabelText('要做什麼？'), { target: { value: '游泳' } })
    fireEvent.click(within(d2).getByRole('radio', { name: '每週' }))
    const picker = within(d2).getByRole('group', { name: '在星期幾重複' })
    // 預設只有開始日（星期一），而且最後一天按不掉
    expect(within(picker).getByRole('button', { name: '週一' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(picker).getByRole('button', { name: '週一' })).toBeDisabled()
    fireEvent.click(within(picker).getByRole('button', { name: '週三' }))
    fireEvent.click(within(picker).getByRole('button', { name: '週五' }))
    fireEvent.click(within(d2).getByText('儲存'))
    expect(useAppStore.getState().events.find((e) => e.title === '游泳')).toMatchObject({ recurrence: 'weekly', weekDays: [1, 3, 5] })
  })

  it('只選開始日那一天的每週行程不額外存星期（跟舊版一樣）', () => {
    render(<EventDialog event={null} date="2026-12-07" onClose={() => {}} />)
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('要做什麼？'), { target: { value: '倒垃圾' } })
    fireEvent.click(within(dialog).getByRole('radio', { name: '每週' }))
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().events[0].recurrence).toBe('weekly')
    expect(useAppStore.getState().events[0].weekDays).toBeUndefined()
  })

  it('待辦選「平日」後卡片顯示「平日（一到五）」', () => {
    render(<MemoryRouter><TasksPage /></MemoryRouter>)
    fireEvent.click(screen.getByText('＋ 新增待辦'))
    fireEvent.change(screen.getByLabelText('待辦事項'), { target: { value: '吃藥' } })
    fireEvent.change(screen.getByLabelText('重複'), { target: { value: 'weekdays' } })
    expect(screen.getByRole('group', { name: '在星期幾重複' })).toBeInTheDocument()
    fireEvent.click(screen.getByText('儲存'))
    expect(useAppStore.getState().tasks[0]).toMatchObject({ recurrence: 'weekly', weekDays: [1, 2, 3, 4, 5] })
    expect(screen.getByText(/平日（一到五）/)).toBeInTheDocument()
  })
})

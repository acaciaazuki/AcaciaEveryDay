import 'fake-indexeddb/auto'
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyAppData } from '../core/schema'
import { useEventReminderMonitor } from '../hooks/useEventReminderMonitor'
import i18n from '../i18n'
import { useAppStore } from '../store/useAppStore'
import { useToastStore } from '../store/useToastStore'
import { EventDialog } from './EventDialog'

describe('行程提醒', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
    localStorage.clear()
    useToastStore.getState().clear()
  })
  afterEach(() => vi.useRealTimers())

  it('對話框可以選提醒時間並存檔；整天行程沒有提醒選項，也不會存', () => {
    const { unmount } = render(<EventDialog event={null} date="2026-12-07" onClose={() => {}} />)
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('要做什麼？'), { target: { value: '看牙醫' } })
    fireEvent.change(within(dialog).getByLabelText('提醒'), { target: { value: '10' } })
    // 測試環境沒有系統通知：說明只會在畫面上提示
    expect(within(dialog).getByText(/通知沒有開啟/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().events[0].remindMinutes).toBe(10)
    unmount()

    const saved = useAppStore.getState().events[0]
    render(<EventDialog event={saved} onClose={() => {}} />)
    const edit = screen.getByRole('dialog')
    expect(within(edit).getByLabelText('提醒')).toHaveValue('10')
    fireEvent.click(within(edit).getByRole('switch', { name: '整天' }))
    expect(within(edit).queryByLabelText('提醒')).not.toBeInTheDocument()
    fireEvent.click(within(edit).getByText('儲存'))
    expect(useAppStore.getState().events[0].remindMinutes).toBeUndefined()
  })

  it('App 開著時到時間跳出提示，同一期不重複', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(new Date('2026-12-07T08:49:40'))
    useAppStore.setState({ events: [{ id: 'e1', title: '看牙醫', dateISO: '2026-12-07', start: '09:00', end: '10:00', note: '', remindMinutes: 10 }] })
    renderHook(() => useEventReminderMonitor())
    expect(useToastStore.getState().toast).toBeFalsy()
    act(() => void vi.advanceTimersByTime(30_000))
    expect(useToastStore.getState().toast?.message).toBe('⏰ 10 分鐘後開始：看牙醫（09:00）')
    act(() => useToastStore.getState().clear())
    act(() => void vi.advanceTimersByTime(60_000))
    expect(useToastStore.getState().toast).toBeFalsy()
  })
})

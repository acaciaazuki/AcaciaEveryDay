import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import '../i18n'
import i18n from '../i18n'
import { addDays, toLocalISO } from '../core/date'
import { emptyAppData } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { TodayPage } from './TodayPage'
import { TasksPage } from './TasksPage'

describe('TasksPage', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it('新增、完成一筆待辦', () => {
    render(<MemoryRouter><TasksPage /></MemoryRouter>)
    expect(screen.getByText('今天還很寬敞，想到什麼再隨時記下來就好。')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增緩緩' }))
    fireEvent.change(screen.getByLabelText('緩緩事項'), { target: { value: '買牛奶' } })
    fireEvent.click(screen.getByText('儲存'))
    expect(screen.getByText('買牛奶')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('標記為完成'))
    expect(useAppStore.getState().tasks[0].done).toBe(true)
    expect(screen.getByText('已完成 (1)')).toBeInTheDocument()
  })

  it('沒有標題時不能儲存', () => {
    render(<MemoryRouter><TasksPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增緩緩' }))
    fireEvent.click(screen.getByText('儲存'))
    expect(screen.getByText('請輸入緩緩事項')).toBeInTheDocument()
    expect(useAppStore.getState().tasks).toHaveLength(0)
  })

  it('背景色與文字色可以分開選，並同步到今天頁', () => {
    render(<MemoryRouter><TasksPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增緩緩' }))
    fireEvent.change(screen.getByLabelText('緩緩事項'), { target: { value: '寄信' } })
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(within(dialog).getByRole('radiogroup', { name: '卡片背景色' })).getByRole('radio', { name: '海岸晨曦' }))
    const text = within(dialog).getByRole('radiogroup', { name: '文字顏色' })
    // 選背景色時文字先帶同色系，再另外改成梅紫
    expect(within(text).getByRole('radio', { name: '海岸晨曦' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(within(text).getByRole('radio', { name: '梅子奶霜' }))
    fireEvent.click(screen.getByText('儲存'))
    expect(useAppStore.getState().tasks[0]).toMatchObject({ bgColor: '#244e70', titleColor: '#f7eef5' })
    expect(screen.getByText('寄信')).toHaveStyle({ color: '#5a3d53' })
  })

  it('舊資料沒有文字色時沿用預設；今天頁不套用卡片顏色', () => {
    useAppStore.setState({
      tasks: [
        { id: 'old', title: '舊待辦', loc: '', date: '', time: '', done: false },
        { id: 'new', title: '新待辦', loc: '', date: '', time: '', done: false, bgColor: '#625477', titleColor: '#edf4fa' },
      ],
    })
    const { unmount } = render(<MemoryRouter><TasksPage /></MemoryRouter>)
    expect(screen.getByText('舊待辦').style.color).toBe('')
    unmount()
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    const li = screen.getByText('新待辦').closest('li')!
    expect(li).toHaveStyle({ background: '#f6f5f0' })
    expect(li.style.color).toBe('')
    expect(screen.getByText('舊待辦').closest('li')).toBeInTheDocument()
  })

  it('待完成依日期分組：前幾天、今天、之後、不限期；組內依日期時間排，不限期維持加入順序', () => {
    const today = toLocalISO()
    const task = (id: string, date: string, time = '') => ({ id, title: id, loc: '', date, time, done: false })
    useAppStore.setState({
      tasks: [task('無期1', ''), task('後天', addDays(today, 2)), task('今天沒時間', today), task('昨天', addDays(today, -1)), task('今天早上', today, '08:00'), task('明天', addDays(today, 1)), task('無期2', '')],
    })
    render(<MemoryRouter><TasksPage /></MemoryRouter>)
    const groups = [...document.querySelectorAll('[data-task-group]')].map((g) => [g.getAttribute('data-task-group'), [...g.querySelectorAll('[data-task]')].map((x) => x.getAttribute('data-task'))])
    expect(groups).toEqual([
      ['earlier', ['昨天']],
      ['today', ['今天早上', '今天沒時間']],
      ['later', ['明天', '後天']],
      ['anytime', ['無期1', '無期2']],
    ])
    expect(screen.getByRole('group', { name: /^不限期/ })).toBeInTheDocument()
  })
})

import 'fake-indexeddb/auto'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import i18n from '../i18n'
import { addDays, toLocalISO } from '../core/date'
import { emptyAppData, type Task } from '../core/schema'
import { TRASH_RETENTION_MS } from '../core/trash'
import { useAppStore } from '../store/useAppStore'
import { useSyncStore } from '../store/useSyncStore'
import { TasksPage } from './TasksPage'
import { TodayPage } from './TodayPage'

const today = () => toLocalISO()
const task = (p: Partial<Task> & { id: string }): Task => ({ title: p.id, loc: '', date: '', time: '', done: false, ...p })
const renderTasks = () => render(<MemoryRouter><TasksPage /></MemoryRouter>)

describe('緩緩：無壓力重排、回收桶與色彩防呆', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
    useSyncStore.setState({ status: 'signedOut' })
    localStorage.removeItem('acacia_tasks_done_open')
  })
  afterEach(() => vi.restoreAllMocks())

  it('新增入口只有右上角的「新增緩緩」：沒有另一個快速新增框，空白狀態與有待辦時都一樣', () => {
    renderTasks()
    expect(screen.getByText('今天還很寬敞，想到什麼再隨時記下來就好。')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(document.querySelector('[data-tasks-quick-add]')).toBeNull()
    // 用按鈕新增第一件，有待辦之後同樣沒有快速新增框
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增緩緩' }))
    const dialog = screen.getByRole('dialog', { name: '新增緩緩' })
    fireEvent.change(within(dialog).getByLabelText('緩緩事項'), { target: { value: '回覆信件' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().tasks[0]).toMatchObject({ title: '回覆信件' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('回覆信件')).toBeInTheDocument()
    expect(document.querySelector('[data-tasks-quick-add]')).toBeNull()
    expect(screen.getAllByRole('button', { name: '＋ 新增緩緩' })).toHaveLength(1)
  })

  it('顯示資料儲存狀態：未登入是本機、登入後是雲端同步', () => {
    renderTasks()
    expect(screen.getByText('本機離線儲存')).toBeInTheDocument()
    act(() => useSyncStore.setState({ status: 'synced' }))
    expect(screen.getByText('已連結雲端同步').closest('a')).toHaveAttribute('href', '/settings')
  })

  it('逾期提示卡：一鍵全部移到今天', () => {
    useAppStore.setState({ tasks: [task({ id: 'a', date: addDays(today(), -2) }), task({ id: 'b', date: addDays(today(), -5) }), task({ id: 'c', date: addDays(today(), 1) })] })
    renderTasks()
    const card = screen.getByText('☁️ 有 2 件前幾天的事還沒完成，想怎麼安排？').closest('section')!
    fireEvent.click(within(card).getByText('移到今天'))
    const s = useAppStore.getState().tasks
    expect(s.find((t) => t.id === 'a')!.date).toBe(today())
    expect(s.find((t) => t.id === 'b')!.date).toBe(today())
    expect(s.find((t) => t.id === 'c')!.date).toBe(addDays(today(), 1))
    expect(screen.queryByText(/前幾天的事還沒完成/)).not.toBeInTheDocument()
  })

  it('逾期提示卡：退回不限期；單筆卡片可以只改到今天', () => {
    useAppStore.setState({ tasks: [task({ id: 'a', date: addDays(today(), -2), time: '09:00' }), task({ id: 'b', date: addDays(today(), -3) })] })
    renderTasks()
    fireEvent.click(within(document.querySelector('[data-task="b"]') as HTMLElement).getByText('改到今天'))
    expect(useAppStore.getState().tasks.find((t) => t.id === 'b')!.date).toBe(today())
    fireEvent.click(screen.getByText('退回不限期的「緩緩」'))
    expect(useAppStore.getState().tasks.find((t) => t.id === 'a')).toMatchObject({ date: '', time: '' })
  })

  it('已完成摺疊：預設收合、記住展開；清理已完成移到回收桶，可以復原與永久刪除', () => {
    useAppStore.setState({ tasks: [task({ id: 'p', title: '還沒做' }), task({ id: 'd', title: '做完了', done: true })] })
    const { unmount } = renderTasks()
    expect(screen.queryByText('做完了')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('已完成 (1)'))
    expect(screen.getByText('做完了')).toBeInTheDocument()
    expect(localStorage.getItem('acacia_tasks_done_open')).toBe('1')
    unmount()
    renderTasks()
    expect(screen.getByText('做完了')).toBeInTheDocument()

    fireEvent.click(screen.getByText('清理已完成（移到回收桶）'))
    expect(useAppStore.getState().tasks.find((t) => t.id === 'd')!.deletedAt).toBeGreaterThan(0)
    expect(screen.queryByText('已完成 (1)')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('回收桶（保留 30 天）・1'))
    const item = document.querySelector('[data-trash-task="d"]') as HTMLElement
    expect(within(item).getByText('剩餘 30 天')).toBeInTheDocument()
    fireEvent.click(within(item).getByText('復原'))
    expect(useAppStore.getState().tasks.find((t) => t.id === 'd')!.deletedAt).toBeUndefined()

    act(() => useAppStore.getState().removeTask('d'))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    fireEvent.click(within(document.querySelector('[data-trash-task="d"]') as HTMLElement).getByText('永久刪除'))
    expect(useAppStore.getState().tasks.map((t) => t.id)).toEqual(['p'])
  })

  it('從編輯視窗刪除是移到回收桶；回收桶滿 30 天的在進頁面時自動清掉', () => {
    useAppStore.setState({ tasks: [task({ id: 'a', title: '寄包裹' }), task({ id: 'old', title: '很久以前', deletedAt: Date.now() - TRASH_RETENTION_MS - 1000 })] })
    renderTasks()
    expect(useAppStore.getState().tasks.map((t) => t.id)).toEqual(['a'])
    fireEvent.click(screen.getByText('寄包裹'))
    fireEvent.click(screen.getByText('移到回收桶'))
    expect(useAppStore.getState().tasks[0].deletedAt).toBeGreaterThan(0)
    expect(screen.getByText('今天還很寬敞，想到什麼再隨時記下來就好。')).toBeInTheDocument()
    expect(screen.getByText('回收桶（保留 30 天）・1')).toBeInTheDocument()
  })

  it('新增細項與重複週期；卡片顯示細項進度，完成後自動建立下一期', () => {
    renderTasks()
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增緩緩' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('緩緩事項'), { target: { value: '大掃除' } })
    fireEvent.change(within(dialog).getByLabelText('日期'), { target: { value: today() } })
    fireEvent.change(within(dialog).getByLabelText('重複'), { target: { value: 'weekly' } })
    for (const s of ['擦窗戶', '拖地', '   ']) {
      fireEvent.change(within(dialog).getByLabelText('新增細項'), { target: { value: s } })
      fireEvent.keyDown(within(dialog).getByLabelText('新增細項'), { key: 'Enter' })
    }
    fireEvent.click(within(dialog).getByLabelText('完成細項：擦窗戶'))
    fireEvent.click(within(dialog).getByText('儲存'))

    const saved = useAppStore.getState().tasks[0]
    expect(saved).toMatchObject({ title: '大掃除', recurrence: 'weekly' })
    expect(saved.subtasks!.map((s) => [s.title, s.done])).toEqual([
      ['擦窗戶', true],
      ['拖地', false],
    ])
    expect(screen.getByLabelText('細項完成 1/2')).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('標記為完成'))
    const list = useAppStore.getState().tasks
    expect(list).toHaveLength(2)
    expect(list[0]).toMatchObject({ title: '大掃除', date: addDays(today(), 7), done: false })
    expect(list[0].subtasks!.every((s) => !s.done)).toBe(true)
    expect(screen.getByText(`已建立下一期（${addDays(today(), 7)}）`)).toBeInTheDocument()
  })

  it('已移除柔和色票組與自訂選色器；只有 10 色，任何搭配都清楚易讀，不需要對比提示', () => {
    renderTasks()
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增緩緩' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByRole('button', { name: '松針深綠' })).toBeNull()
    expect(within(dialog).queryByLabelText('自訂背景色')).toBeNull()
    fireEvent.change(within(dialog).getByLabelText('緩緩事項'), { target: { value: '練琴' } })
    fireEvent.click(within(within(dialog).getByRole('radiogroup', { name: '卡片背景色' })).getByRole('radio', { name: '森林晨光' }))
    fireEvent.click(within(within(dialog).getByRole('radiogroup', { name: '文字顏色' })).getByRole('radio', { name: '苔蘚晨霧' }))
    expect(dialog.querySelector('[data-contrast-warning]')).toBeNull()
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().tasks[0]).toMatchObject({ bgColor: '#285c48', titleColor: '#f3f6e9' })
  })
})

describe('今天頁：排了時間的今日待辦納入時間軸與自由時間', () => {
  beforeEach(async () => {
    // 固定在起床前：今天的自由時間只算「從現在到就寢」，起床前才等於整天的空檔
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-08T06:00:00'))
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })
  afterEach(() => vi.useRealTimers())

  it('有時間的今日待辦顯示在時間軸並標示「待辦」，從自由時間扣除（沒填時長算 30 分鐘）', () => {
    useAppStore.setState({
      tasks: [
        task({ id: 'call', title: '打電話給牙醫', date: today(), time: '10:00' }),
        task({ id: 'read', title: '讀書', date: today(), time: '20:00', durationMinutes: 90 }),
        task({ id: 'done', title: '已完成的', date: today(), time: '11:00', done: true }),
        task({ id: 'trash', title: '刪掉的', date: today(), time: '12:00', deletedAt: 1 }),
        task({ id: 'free', title: '沒時間的', date: today() }),
      ],
    })
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    const call = document.querySelector('[data-timeline-task="call"]') as HTMLElement
    expect(within(call).getByText('緩緩')).toBeInTheDocument()
    expect(within(call).getByText('打電話給牙醫')).toBeInTheDocument()
    // 點了在今天頁原地打開編輯，不再跳到緩緩
    expect(call).not.toHaveAttribute('href')
    expect(document.querySelector('[data-timeline-task="read"]')).not.toBeNull()
    for (const id of ['done', 'trash', 'free']) expect(document.querySelector(`[data-timeline-task="${id}"]`)).toBeNull()
    // 預設作息 07:00–23:00 共 16 小時，扣掉 0.5 + 1.5 小時
    expect(screen.getByText('已安排 2 小時')).toBeInTheDocument()
    expect(screen.getByText('還有 14 小時空檔')).toBeInTheDocument()
    // 回收桶裡的待辦不算進今天的待辦數
    expect(screen.queryByText('刪掉的')).not.toBeInTheDocument()
  })

  it('待辦與行程重疊的時段不重複扣除', () => {
    useAppStore.setState({
      events: [{ id: 'e', title: '開會', dateISO: today(), start: '10:00', end: '11:00', note: '' }],
      tasks: [task({ id: 't', title: '會議紀錄', date: today(), time: '10:30' })],
    })
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    expect(screen.getByText('已安排 1 小時')).toBeInTheDocument()
  })
})

describe('今天頁：時間軸上的待辦原地編輯', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-08T06:00:00'))
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })
  afterEach(() => vi.useRealTimers())

  it('點 [data-timeline-task="call"] 在目前頁面打開待辦編輯對話框，存檔後更新待辦', async () => {
    useAppStore.setState({ tasks: [task({ id: 'call', title: '打電話給牙醫', date: today(), time: '10:00' })] })
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    fireEvent.click(document.querySelector('[data-timeline-task="call"]') as HTMLElement)
    const dialog = await screen.findByRole('dialog', { name: '編輯緩緩' })
    expect(within(dialog).getByLabelText('緩緩事項')).toHaveValue('打電話給牙醫')
    fireEvent.change(within(dialog).getByLabelText('緩緩事項'), { target: { value: '打電話給牙醫（改約）' } })
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().tasks[0]!.title).toBe('打電話給牙醫（改約）')
  })

  it('「順手完成」的待辦文字點了也原地打開編輯', async () => {
    useAppStore.setState({ tasks: [task({ id: 'buy', title: '買牛奶', date: '' })] })
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '編輯緩緩「買牛奶」' }))
    expect(await screen.findByRole('dialog', { name: '編輯緩緩' })).toBeInTheDocument()
  })
})

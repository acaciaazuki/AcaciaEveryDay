import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '../i18n'
import { addDays, toLocalISO } from '../core/date'
import { buildIcs, parseIcs, personalIcsEvents } from '../core/ics'
import { emptyAppData } from '../core/schema'
import { searchAll } from '../core/search'
import { coversDay } from '../core/span'
import { useAppStore } from '../store/useAppStore'
import { CalendarPage } from './CalendarPage'
import { ShoppingPage } from './ShoppingPage'
import { TasksPage } from './TasksPage'
import { TodayPage } from './TodayPage'

describe('六大日常使用體驗升級整合驗證', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it('1 & 2. 記帳頁支援自訂或隱藏每月預算、只計已購進預算、顯示已購／待買預估明細與清單／分類篩選', () => {
    const today = toLocalISO()
    useAppStore.setState({
      shopping: [
        { id: 's1', title: '超市買菜', amt: 600, store: '全聯', cat: 'food', date: today, time: '10:00', done: true },
        { id: 's2', title: '想買外套', amt: 2400, store: '', cat: 'clothing', date: today, time: '12:00', done: false },
      ],
    })
    render(<MemoryRouter><ShoppingPage /></MemoryRouter>)

    // 同時有已購與待買項目時，顯示清楚的已購／待買預估明細
    expect(screen.getByTestId('period-split')).toHaveTextContent('已購 NT$600')
    expect(screen.getByTestId('period-split')).toHaveTextContent('待買預估 NT$2,400')

    // 待買／已購篩選切換
    const list = screen.getByRole('list', { name: '記帳清單' })
    expect(list.querySelectorAll('[data-expense-row]')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: '待買' }))
    expect(list.querySelectorAll('[data-expense-row]')).toHaveLength(1)
    expect(within(list).getByText('想買外套')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '全部' }))

    // 點選上方分類小計膠囊篩選該分類
    fireEvent.click(screen.getByRole('button', { name: /^食 / }))
    expect(list.querySelectorAll('[data-expense-row]')).toHaveLength(1)
    expect(within(list).getByText('超市買菜')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '清除分類篩選' }))
    expect(list.querySelectorAll('[data-expense-row]')).toHaveLength(2)

    // 調整每月預算為 1,000 並開啟「只將已購項目計入預算進度」：600 / 1000 = 60.0%
    fireEvent.click(screen.getByRole('button', { name: '調整每月預算' }))
    const dialog = screen.getByRole('dialog', { name: '每月記帳預算' })
    fireEvent.change(within(dialog).getByLabelText(/每期預算上限/), { target: { value: '1000' } })
    fireEvent.click(within(dialog).getByLabelText(/只將「已購（已打勾）」項目計入預算進度/))
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(screen.getByText('預算進度 60.0%')).toBeInTheDocument()

    // 隱藏預算進度條
    fireEvent.click(screen.getByRole('button', { name: '調整每月預算' }))
    const dialog2 = screen.getByRole('dialog', { name: '每月記帳預算' })
    fireEvent.click(within(dialog2).getByLabelText('顯示預算進度條'))
    fireEvent.click(within(dialog2).getByText('儲存'))
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '設定預算' })).toBeInTheDocument()
  })

  it('3 & 6. 待辦支援備註安全連結、最愛地點一鍵帶入，且可在今天頁時間軸直接打勾完成', () => {
    const today = toLocalISO()
    useAppStore.setState({
      places: [{ id: 'p1', name: '家醫科診所', cat: 'clinic', address: '', hours: '', note: '', url: '' }],
    })
    const { unmount } = render(<MemoryRouter><TasksPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增緩緩' }))
    const dlg = screen.getByRole('dialog')
    fireEvent.change(within(dlg).getByLabelText('緩緩事項'), { target: { value: '回診拿藥' } })
    // 從最愛地點一鍵帶入地點
    fireEvent.click(within(dlg).getByRole('button', { name: '家醫科診所' }))
    expect((within(dlg).getByLabelText('地點') as HTMLInputElement).value).toBe('家醫科診所')
    fireEvent.change(within(dlg).getByLabelText('日期'), { target: { value: today } })
    fireEvent.change(within(dlg).getByPlaceholderText('HH'), { target: { value: '14' } })
    fireEvent.change(within(dlg).getByPlaceholderText('mm'), { target: { value: '30' } })
    fireEvent.change(within(dlg).getByLabelText('備註（選填）'), { target: { value: '掛號頁 https://clinic.example.com/book 記得帶健保卡' } })
    fireEvent.click(within(dlg).getByText('儲存'))

    const link = screen.getByRole('link', { name: 'https://clinic.example.com/book' })
    expect(link).toHaveAttribute('href', 'https://clinic.example.com/book')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')

    // 全域搜尋也能搜到待辦備註
    const hits = searchAll(useAppStore.getState(), '健保卡', 'tasks', { money: String, expenseCat: () => '', placeCat: () => '' })
    expect(hits).toHaveLength(1)
    expect(hits[0]?.snippet?.text).toContain('健保卡')
    unmount()

    // 在今天頁時間軸直接打勾完成待辦
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    expect(document.querySelector('[data-timeline-task]')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '標記為完成：回診拿藥' }))
    expect(useAppStore.getState().tasks[0]?.done).toBe(true)
    expect(document.querySelector('[data-timeline-task]')).toBeNull()
  })

  it('4 & 6. 週期重複行程可單日請假略過（含 .ics EXDATE 匯出入），且支援複製行程與帶入最愛地點', async () => {
    const today = toLocalISO()
    const nextWeek = addDays(today, 7)
    useAppStore.setState({
      places: [{ id: 'p2', name: '市立圖書館', cat: 'bookstore', address: '', hours: '', note: '', url: '' }],
      events: [{ id: 'ev1', title: '每週讀書會', dateISO: today, start: '19:00', end: '21:00', note: '', recurrence: 'weekly' }],
    })

    render(<MemoryRouter><CalendarPage /></MemoryRouter>)
    // 點開今天這筆週期行程，選擇「只略過今天」
    fireEvent.click(screen.getAllByRole('button', { name: /每週讀書會/ })[0]!)
    const dlg = await screen.findByRole('dialog')
    const shortToday = today.slice(5).replace('-', '/')
    fireEvent.click(within(dlg).getByRole('button', { name: `只略過 ${shortToday}` }))

    const updated = useAppStore.getState().events[0]!
    expect(updated.excludedDates).toEqual([today])
    expect(coversDay(updated, today)).toBe(false)
    expect(coversDay(updated, nextWeek)).toBe(true)

    // .ics 匯出與匯入完整保留 EXDATE
    const ics = buildIcs(personalIcsEvents([updated]), { calendarName: 'ACACIA' })
    expect(ics).toContain('EXDATE;VALUE=DATE:')
    const roundtrip = parseIcs(ics)
    expect(roundtrip[0]?.excludedDates).toEqual([today])

    // 重新點開下週的同一系列行程，測試「複製行程」＋帶入最愛地點
    useAppStore.getState().unskipEventOnDate('ev1', today)
    // 月底最後一週跑測試時，這個月只剩今天這一筆，要等畫面更新後才找得到
    fireEvent.click((await screen.findAllByRole('button', { name: /每週讀書會/ }))[0]!)
    const dlg2 = await screen.findByRole('dialog')
    fireEvent.click(within(dlg2).getByRole('button', { name: '複製行程' }))
    expect(screen.getByRole('dialog', { name: '新增行程（複製）' })).toBeInTheDocument()
    fireEvent.click(within(dlg2).getByRole('button', { name: '市立圖書館' }))
    fireEvent.click(within(dlg2).getByText('儲存'))
    expect(useAppStore.getState().events).toHaveLength(2)
    expect(useAppStore.getState().events[1]?.id).not.toBe('ev1')
    expect(useAppStore.getState().events[1]?.note).toBe('市立圖書館')
  })

  it('5. 3 天內即將扣款的訂閱在今天頁溫柔提醒，並可一鍵記進記帳簿且不重複入帳', () => {
    const tomorrow = addDays(toLocalISO(), 1)
    useAppStore.setState({
      subscriptionsSeeded: true,
      subscriptions: [
        { id: 'sub1', name: 'Netflix', plan: '高級方案', cat: 'entertainment', cycle: 'monthly', amount: 390, currency: 'TWD', nextDate: tomorrow, payment: '信用卡', status: 'active', note: '' },
      ],
    })
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    const card = document.querySelector('[data-today-subs-soon]') as HTMLElement
    expect(card).not.toBeNull()
    expect(within(card).getByText('Netflix')).toBeInTheDocument()
    expect(within(card).getByText(/明天扣款/)).toBeInTheDocument()

    fireEvent.click(within(card).getByRole('button', { name: '記進記帳簿' }))
    expect(useAppStore.getState().shopping).toHaveLength(1)
    expect(useAppStore.getState().shopping[0]).toMatchObject({
      title: 'Netflix（高級方案）',
      amt: 390,
      cat: 'leisure',
      date: tomorrow,
      done: true,
      subscriptionId: 'sub1',
    })
    expect(within(card).getByText('已記帳')).toBeInTheDocument()
    // 再次呼叫 store 不會重複新增第二筆
    expect(useAppStore.getState().recordSubscriptionExpense('sub1', tomorrow)).toBeNull()
    expect(useAppStore.getState().shopping).toHaveLength(1)
  })
})

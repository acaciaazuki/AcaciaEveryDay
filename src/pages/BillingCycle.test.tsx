import 'fake-indexeddb/auto'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import { emptyAppData, type Expense } from '../core/schema'
import { cycleStartDayOf, useAppStore } from '../store/useAppStore'
import { ShoppingPage } from './ShoppingPage'
import { SettingsPage } from './SettingsPage'

const ex = (id: string, date: string, amt: number, cat: Expense['cat']): Expense => ({ id, title: id, amt, store: '', cat, currency: 'TWD', date, time: '12:00', done: true })
const st = () => useAppStore.getState()

describe('自訂每月記帳結算日', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    // 今天是 2026-12-02（只假造日期，計時器照常）
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 2, 12, 0))
    useAppStore.setState({ ...emptyAppData(), syncMeta: undefined })
  })
  afterEach(() => vi.useRealTimers())

  it('記帳頁改成每月 1 日後，本期區間、總支出與分類小計立刻依新週期重新計算', () => {
    useAppStore.setState({
      shopping: [ex('十一月底的午餐', '2026-11-28', 30, 'food'), ex('十二月的晚餐', '2026-12-01', 100, 'food'), ex('十二月的外套', '2026-12-05', 50, 'clothing')],
    })
    render(<MemoryRouter><ShoppingPage /></MemoryRouter>)
    const period = () => screen.getByRole('region', { name: /^本期/ })
    // 預設 10 日：11/10–12/09，三筆都算
    expect(period()).toHaveTextContent('本期記帳（11/10 – 12/09）')
    expect(within(period()).getByTestId('period-total')).toHaveTextContent('180')
    expect(within(period()).getByRole('list', { name: '分類小計' })).toHaveTextContent('食: NT$130')

    fireEvent.click(screen.getByRole('button', { name: '調整每月記帳結算日' }))
    const dialog = screen.getByRole('dialog', { name: '每月記帳結算日' })
    fireEvent.change(within(dialog).getByLabelText('每一期從每月幾號開始'), { target: { value: '1' } })
    // 按儲存前先即時預覽
    expect(within(dialog).getByText('這一期：12/01 – 12/31')).toBeInTheDocument()
    expect(cycleStartDayOf(st().settings)).toBe(10)
    act(() => fireEvent.click(within(dialog).getByText('儲存')))

    expect(cycleStartDayOf(st().settings)).toBe(1)
    expect(period()).toHaveTextContent('本期記帳（12/01 – 12/31）')
    expect(within(period()).getByTestId('period-total')).toHaveTextContent('150')
    const cats = within(period()).getByRole('list', { name: '分類小計' })
    expect(cats).toHaveTextContent('食: NT$100')
    expect(cats).toHaveTextContent('NT$50')
  })

  it('記帳頁按取消不會改設定；設定頁的選單直接生效，選回 10 日就不另外存（資料跟改版前一樣）', () => {
    render(<MemoryRouter><ShoppingPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '調整每月記帳結算日' }))
    fireEvent.change(screen.getByLabelText('每一期從每月幾號開始'), { target: { value: '25' } })
    fireEvent.click(within(screen.getByRole('dialog')).getByText('取消'))
    expect(st().settings.cycleStartDay).toBeUndefined()

    render(<MemoryRouter><SettingsPage /></MemoryRouter>)
    const select = screen.getAllByLabelText('每一期從每月幾號開始').at(-1)!
    fireEvent.change(select, { target: { value: '25' } })
    expect(st().settings.cycleStartDay).toBe(25)
    expect(st().syncMeta!.t['settings:cycleStartDay']).toBeGreaterThan(0)
    expect(screen.getAllByText('這一期：11/25 – 12/24').length).toBeGreaterThan(0)
    fireEvent.change(select, { target: { value: '10' } })
    expect(st().settings).not.toHaveProperty('cycleStartDay')
  })

  it('壞掉的值不會被存進去；歸檔與固定支出帶入都依自訂結算日', () => {
    st().setCycleStartDay(99)
    expect(st().settings).not.toHaveProperty('cycleStartDay')
    st().setCycleStartDay(1)
    useAppStore.setState({ shopping: [ex('十一月', '2026-11-28', 30, 'food'), ex('十二月', '2026-12-01', 100, 'food')] })
    // 1 日結算：11/28 屬於已結束的 11 月週期，自動歸檔到 2026-11-01 那一期
    expect(st().archiveShopping('ended', '2026-12-02')).toBe(1)
    expect(st().archives.map((a) => [a.start, a.end])).toEqual([['2026-11-01', '2026-11-30']])
    expect(st().shopping.map((e) => e.id)).toEqual(['十二月'])
  })

  it('換帳號清除舊資料、或刪除所有資料後，結算日回到預設 10 日', async () => {
    st().setCycleStartDay(25)
    const { clearAccountData } = await import('../store/deleteAllData')
    await clearAccountData()
    expect(cycleStartDayOf(st().settings)).toBe(10)
    expect(st().settings).not.toHaveProperty('cycleStartDay')
  })
})

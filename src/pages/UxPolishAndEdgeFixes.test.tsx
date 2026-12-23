import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { backupFileName } from '../adapters/downloadJson'
import { Layout } from '../app/Layout'
import { csvFileName } from '../core/csv'
import { icsFileName } from '../core/ics'
import { findSimilarPlaces } from '../core/places'
import { openStatus } from '../core/placeSort'
import { emptyAppData } from '../core/schema'
import { missedCharges } from '../core/subscriptions'
import i18n from '../i18n'
import { PlacesPage } from './PlacesPage'
import { ShoppingPage } from './ShoppingPage'
import { SubscriptionsPage } from './SubscriptionsPage'
import { useAppStore } from '../store/useAppStore'
import { useConsentStore } from '../store/useConsentStore'
import { hasLocalData } from '../store/useSyncStore'

describe('四大順手體驗細節與底層時區／跨月邊界修復', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
    useConsentStore.setState({ status: 'accepted', record: null, pending: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('清晨 00:00–07:59 匯出檔名使用本地日期，不會因 UTC 時差偏移成前一天；hasLocalData 涵蓋假日', () => {
    // 本地時間 2026-12-04 05:25（在 UTC+8 環境下，toISOString() 會是 2026-12-03T21:25Z）
    const earlyMorning = new Date(2026, 11, 4, 5, 25, 0)
    expect(backupFileName(earlyMorning)).toBe('acacia-2026-12-04.json')
    expect(icsFileName(earlyMorning)).toBe('acacia-calendar-2026-12-04.ics')
    expect(csvFileName(earlyMorning)).toBe('acacia-expenses-2026-12-04.csv')

    expect(
      hasLocalData({
        ...emptyAppData(),
        updatedAt: 100,
        holidays: [{ country: 'TW', year: 2026, source: 'official', importedAt: 100, days: [{ date: '2026-01-01', name: '元旦' }] }],
      }),
    ).toBe(true)
  })

  it('跨夜營業時間：就算昨天寫有午休「休息」字眼（11:30–14:00 休息 18:00–02:00），凌晨 01:00 仍正確判為營業中', () => {
    const hours = '星期五: 11:30–14:00 休息 18:00–02:00\n星期六: 11:30–22:00'
    // 2026-12-05 是星期六凌晨 01:00（延續星期五晚間跨夜場）
    expect(openStatus(hours, new Date(2026, 11, 5, 1, 0))).toEqual({ state: 'open' })
    // 凌晨 02:30 則進入星期六「稍後營業（11:30）」
    expect(openStatus(hours, new Date(2026, 11, 5, 2, 30))).toEqual({ state: 'later', opensAt: '11:30' })
  })

  it('最愛地點：重複收藏防呆可一鍵切換編輯舊卡片，且卡片「＋ 排入行程」直接帶入店名與地址新增行程', async () => {
    useAppStore.setState({
      ...emptyAppData(),
      places: [
        {
          id: 'p1',
          name: '春水堂 創始店（四維店）',
          cat: 'restaurant',
          address: '台中市西區四維街30號',
          hours: '星期一: 08:30–22:00',
          note: '珍珠奶茶必點',
          url: '',
        },
      ],
    })

    expect(findSimilarPlaces({ name: '春水堂創始店' }, useAppStore.getState().places).map((x) => x.id)).toEqual(['p1'])

    render(
      <MemoryRouter>
        <PlacesPage />
      </MemoryRouter>,
    )

    // 1. 新增相似店名 → 跳溫和提醒並可一鍵切換編輯舊卡片
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增地點' }))
    fireEvent.change(screen.getByLabelText('地點名稱'), { target: { value: '春水堂創始店' } })
    const warn = screen.getByText(/這個地點可能已經收藏過囉/).closest('[data-duplicate-place-warning]')!
    expect(warn).toBeInTheDocument()
    fireEvent.click(within(warn as HTMLElement).getByRole('button', { name: '直接編輯舊卡片' }))
    expect(screen.getByRole('dialog', { name: '編輯地點' })).toBeInTheDocument()
    expect(screen.getByLabelText('地點名稱')).toHaveValue('春水堂 創始店（四維店）')
    fireEvent.click(screen.getByRole('button', { name: '取消' }))

    // 2. 點擊卡片「＋ 排入行程」→ 打開行程對話框並自動帶入店名與地址
    fireEvent.click(screen.getByRole('button', { name: '＋ 排入行程' }))
    const evDialog = await screen.findByRole('dialog', { name: '新增行程' })
    expect(within(evDialog).getByLabelText('要做什麼？')).toHaveValue('春水堂 創始店（四維店）')
    expect(within(evDialog).getByLabelText(/備註/)).toHaveValue('台中市西區四維街30號 · 星期一: 08:30–22:00')
    fireEvent.click(within(evDialog).getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().events[0]).toMatchObject({
      title: '春水堂 創始店（四維店）',
    })
  })

  it('購物清單：$0 補貨項目打勾買完時在下方展開收尾小條，輸入金額按 Enter 即可補記實際花費', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 4, 10, 0))
    useAppStore.setState({
      ...emptyAppData(),
      inventory: [{ id: 'inv1', name: '抽取式衛生紙', cat: 'home', unit: '串', stock: 1, minStock: 3, lastReplaced: '', cycleDays: 0, expiry: '', openedDate: '', paoMonths: 0, note: '' }],
    })
    useAppStore.getState().addInventoryToShopping('inv1', '2026-12-04', '10:00')

    render(
      <MemoryRouter>
        <ShoppingPage />
      </MemoryRouter>,
    )

    // 打勾買完 $0 項目：不跳視窗，直接在那一筆下方問「順便記一筆？」
    fireEvent.click(screen.getByRole('button', { name: '標記為已購' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    const bar = screen.getByRole('group', { name: /順便記一筆/ })
    const amount = within(bar).getByLabelText('輸入金額')
    expect(amount).toHaveAttribute('inputmode', 'decimal')
    fireEvent.change(amount, { target: { value: '139' } })
    fireEvent.keyDown(amount, { key: 'Enter' })

    expect(useAppStore.getState().shopping[0]).toMatchObject({ title: '抽取式衛生紙', amt: 139, done: true })
    expect(useAppStore.getState().inventory[0]).toMatchObject({ stock: 3 })
  })

  it('歷史歸檔記帳簿：支援跨期搜尋、單筆點擊回頭修改，以及補記上期舊帳即時提示與自動展開', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 4, 10, 0)) // 本期為 2026-11-10 ~ 2026-12-09
    useAppStore.setState({
      ...emptyAppData(),
      archives: [
        {
          start: '2026-10-10',
          end: '2026-11-09',
          archivedAt: 1000,
          expenses: [
            { id: 'old1', title: '高鐵車票', amt: 700, store: '台灣高鐵', cat: 'transport', date: '2026-10-25', time: '09:00', done: true },
            { id: 'old2', title: '超商咖啡', amt: 55, store: '全家', cat: 'food', date: '2026-10-26', time: '08:30', done: true },
          ],
        },
      ],
    })

    render(
      <MemoryRouter>
        <ShoppingPage />
      </MemoryRouter>,
    )

    // 1. 歷史記帳簿搜尋：輸入「高鐵」只顯示符合的一筆並自動展開
    const searchInput = screen.getByTestId('ledger-search')
    fireEvent.change(searchInput, { target: { value: '高鐵' } })
    expect(screen.getByText('高鐵車票')).toBeInTheDocument()
    expect(screen.queryByText('超商咖啡')).not.toBeInTheDocument()

    // 2. 點擊歷史帳目直接修改金額為 790
    fireEvent.click(screen.getByText('高鐵車票'))
    const editDialog = screen.getByRole('dialog', { name: '編輯記帳' })
    fireEvent.change(within(editDialog).getByLabelText(/^總金額/), { target: { value: '790' } })
    fireEvent.click(within(editDialog).getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().archives[0]?.expenses.find((e) => e.id === 'old1')?.amt).toBe(790)
    fireEvent.change(searchInput, { target: { value: '' } })

    // 3. 補記一筆上個月（2026-11-05）忘記記的帳：表單顯示歸屬週期提示，儲存後自動收進該期歷史記帳簿
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增記帳' }))
    const addDialog = screen.getByRole('dialog', { name: '新增購物記帳' })
    fireEvent.change(within(addDialog).getByLabelText('購買項目'), { target: { value: '補記十月電費' } })
    fireEvent.change(within(addDialog).getByLabelText(/^總金額/), { target: { value: '1200' } })
    fireEvent.change(within(addDialog).getByLabelText('日期'), { target: { value: '2026-11-05' } })
    expect(within(addDialog).getByText(/2026-10-10 – 2026-11-09/)).toBeInTheDocument()
    fireEvent.click(within(addDialog).getByRole('button', { name: '儲存' }))

    expect(useAppStore.getState().archives[0]?.expenses.some((e) => e.title === '補記十月電費' && e.amt === 1200)).toBe(true)
  })

  it('跨月未開 App 的訂閱漏記偵測：顯示已過期未入帳扣款並可一鍵補記進記帳簿', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 4, 10, 0))
    useAppStore.setState({
      ...emptyAppData(),
      subscriptionsSeeded: true,
      subscriptions: [
        { id: 'sub1', name: 'Netflix', plan: '高級', cat: 'entertainment', cycle: 'monthly', amount: 390, currency: 'TWD', nextDate: '2026-10-31', payment: '信用卡', status: 'active', note: '' },
      ],
    })

    // 10/31 與 11/30（31 號在 11 月自動取月底 11/30）皆在最近 62 天內且尚未入帳
    const missed = missedCharges(useAppStore.getState().subscriptions, '2026-12-04', [], [])
    expect(missed.map((m) => m.date)).toEqual(['2026-11-30', '2026-10-31'])

    render(
      <MemoryRouter>
        <SubscriptionsPage />
      </MemoryRouter>,
    )
    const section = document.querySelector('[data-missed-subs]') as HTMLElement
    expect(section).not.toBeNull()
    fireEvent.click(within(section).getAllByRole('button', { name: '補記帳' })[0]!)
    expect(useAppStore.getState().shopping[0]).toMatchObject({ subscriptionId: 'sub1', date: '2026-11-30', amt: 390 })
  })

  it('全站單鍵快捷鍵 N：在記帳頁按 N 直接打開「新增購物記帳」；在對話框或輸入框內按 N 不會誤觸', async () => {
    useAppStore.setState({
      ...emptyAppData(),
      archives: [
        {
          start: '2026-10-10',
          end: '2026-11-09',
          archivedAt: 1000,
          expenses: [{ id: 'old1', title: '高鐵車票', amt: 700, store: '台灣高鐵', cat: 'transport', date: '2026-10-25', time: '09:00', done: true }],
        },
      ],
    })
    const router = createMemoryRouter(
      [
        {
          path: '/',
          Component: Layout,
          children: [{ path: 'shopping', Component: ShoppingPage }],
        },
      ],
      { initialEntries: ['/shopping'] },
    )
    render(<RouterProvider router={router} />)

    // 在搜尋輸入框內按 n 不會誤觸快捷鍵
    const ledgerSearch = screen.getByTestId('ledger-search')
    fireEvent.keyDown(ledgerSearch, { key: 'n' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // 未聚焦輸入框時按 n 直接打開「新增購物記帳」
    fireEvent.keyDown(window, { key: 'n' })
    const dialog = await screen.findByRole('dialog', { name: '新增購物記帳' })
    expect(dialog).toBeInTheDocument()

    // 對話框已開啟時再按 N 不會重複觸發或報錯
    fireEvent.keyDown(window, { key: 'n' })
    fireEvent.click(within(dialog).getByRole('button', { name: '取消' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

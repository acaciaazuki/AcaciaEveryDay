import 'fake-indexeddb/auto'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes, useLocation } from 'react-router'
import { useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Layout } from '../app/Layout'
import { EventDialog } from '../components/EventDialog'
import { GlobalToast } from '../components/GlobalToast'
import { PageHead } from '../components/PageHead'
import { TaskDialog } from '../components/TaskDialog'
import { addDays, toLocalISO } from '../core/date'
import { datedTasksByDate } from '../core/tasks'
import { emptyAppData, type CalendarEvent, type Expense, type Task } from '../core/schema'
import i18n from '../i18n'
import { useAppStore } from '../store/useAppStore'
import { useConsentStore } from '../store/useConsentStore'
import { useToastStore } from '../store/useToastStore'
import { fixtureInventory } from '../test/fixtures'
import { CalendarPage } from './CalendarPage'
import { InventoryPage } from './InventoryPage'
import { ShoppingPage } from './ShoppingPage'
import { TodayPage } from './TodayPage'

const today = () => toLocalISO()
const ex = (id: string, title: string, extra: Partial<Expense> = {}): Expense => ({ id, title, amt: 100, store: '', cat: 'food', currency: 'TWD', date: today(), time: '12:00', done: true, ...extra })
const ev = (id: string, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({ id, title: id, dateISO: today(), start: '10:00', end: '11:00', note: '', ...extra })
const task = (p: Partial<Task> & { id: string }): Task => ({ title: p.id, loc: '', date: '', time: '', done: false, ...p })
const toastUndo = () => fireEvent.click(screen.getByRole('button', { name: '復原' }))

/** 關閉時真的把對話框拿掉（才看得到對話框後面的提示） */
function Closable({ children }: { children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(true)
  return open ? <>{children(() => setOpen(false))}</> : null
}

function LocationProbe() {
  const loc = useLocation()
  return <p data-testid="loc">{loc.pathname + loc.search}</p>
}

beforeEach(async () => {
  await i18n.changeLanguage('zh-TW')
  useAppStore.setState(emptyAppData())
  useToastStore.setState({ toast: null })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('記帳簿：刪除可復原、商店建議與清單搜尋', () => {
  const renderShop = () =>
    render(
      <MemoryRouter initialEntries={['/shopping']}>
        <ShoppingPage />
        <GlobalToast />
      </MemoryRouter>,
    )

  it('刪除記帳不跳確認視窗：直接刪除、關閉對話框，提示「已刪除」並可一鍵復原', () => {
    const confirm = vi.spyOn(window, 'confirm')
    useAppStore.setState({ shopping: [ex('bread', '麵包'), ex('milk', '牛奶')] })
    renderShop()
    fireEvent.click(screen.getByText('麵包'))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '刪除' }))
    expect(confirm).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(useAppStore.getState().shopping.map((x) => x.id)).toEqual(['milk'])
    expect(screen.getByText('已刪除「麵包」')).toBeInTheDocument()
    toastUndo()
    expect(useAppStore.getState().shopping.map((x) => x.id).sort()).toEqual(['bread', 'milk'])
  })

  it('商店欄位：歷史商店依次數排成建議清單，下方的最愛地點膠囊一鍵帶入', () => {
    useAppStore.setState({
      shopping: [ex('1', 'a', { store: '7-11' }), ex('2', 'b', { store: '全聯' }), ex('3', 'c', { store: '全聯' })],
      places: [{ id: 'p1', name: '好市多', cat: 'other', address: '', hours: '', note: '', url: '' }],
    })
    renderShop()
    fireEvent.click(document.querySelector<HTMLButtonElement>('[data-quick-add]')!)
    const dialog = screen.getByRole('dialog')
    const options = [...dialog.querySelectorAll('[data-store-suggestions] option')].map((o) => o.getAttribute('value'))
    expect(options).toEqual(['全聯', '7-11'])
    const storeInput = dialog.querySelector<HTMLInputElement>('input[list]')!
    expect(dialog.querySelector('[data-store-suggestions]')!.id).toBe(storeInput.getAttribute('list'))
    fireEvent.click(within(dialog.querySelector<HTMLElement>('[data-saved-place-chips]')!).getByRole('button', { name: /好市多/ }))
    expect(storeInput).toHaveValue('好市多')
  })

  it('清單標題列的放大鏡：即時篩選品名、商店、備註、付款方式與分類，Esc 收起並清空', () => {
    useAppStore.setState({
      shopping: [ex('1', '拿鐵', { store: '星巴克' }), ex('2', '便當', { note: '公司附近' }), ex('3', '計程車', { cat: 'transport', payment: '悠遊卡' })],
    })
    renderShop()
    const rows = () => [...document.querySelectorAll('[data-expense-row] strong')].map((x) => x.textContent)
    expect(rows()).toHaveLength(3)
    fireEvent.click(document.querySelector<HTMLButtonElement>('[data-shopping-search-toggle]')!)
    const input = document.querySelector<HTMLInputElement>('[data-shopping-search]')!
    expect(input).toHaveFocus()
    fireEvent.change(input, { target: { value: '星巴克' } })
    expect(rows()).toEqual(['拿鐵'])
    fireEvent.change(input, { target: { value: '公司' } })
    expect(rows()).toEqual(['便當'])
    fireEvent.change(input, { target: { value: '悠遊' } })
    expect(rows()).toEqual(['計程車'])
    fireEvent.change(input, { target: { value: '行' } })
    expect(rows()).toEqual(['計程車'])
    fireEvent.click(screen.getByRole('button', { name: '清除搜尋' }))
    expect(input).toHaveValue('')
    fireEvent.change(input, { target: { value: '拿鐵' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(document.querySelector('[data-shopping-search]')).toBeNull()
    expect(rows()).toHaveLength(3)
  })
})

describe('今天頁：色條、指定日期與待辦排序', () => {
  it('行程卡底色一致，有選色的行程左側色條用自己的主色，沒選色的維持預設色條', () => {
    useAppStore.setState({ events: [ev('plain', { start: '09:00', end: '10:00' }), ev('colored', { bgColor: '#625477', titleColor: '#fff4e8' })] })
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    const plain = document.querySelector<HTMLElement>('[data-today-event="plain"]')!
    const colored = document.querySelector<HTMLElement>('[data-today-event="colored"]')!
    expect(colored.style.background).toBe(plain.style.background)
    expect(plain.style.borderLeftColor).not.toBe('')
    expect(colored.style.borderLeftColor).not.toBe(plain.style.borderLeftColor)
  })

  it('網址帶 ?date=YYYY-MM-DD 時直接顯示那一天的時間軸；按「回到今天」回到今天並清掉參數', () => {
    const target = addDays(today(), 3)
    useAppStore.setState({ events: [ev('later', { dateISO: target }), ev('now')] })
    render(
      <MemoryRouter initialEntries={[`/?date=${target}`]}>
        <TodayPage />
        <LocationProbe />
      </MemoryRouter>,
    )
    expect(document.querySelector('[data-today-event="later"]')).not.toBeNull()
    expect(document.querySelector('[data-today-event="now"]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /回到今天|今天/ }))
    expect(document.querySelector('[data-today-event="now"]')).not.toBeNull()
    expect(screen.getByTestId('loc')).toHaveTextContent(/^\/$/)
  })

  it('網址日期格式不對時照常顯示今天', () => {
    useAppStore.setState({ events: [ev('now')] })
    render(<MemoryRouter initialEntries={['/?date=2026-02-30']}><TodayPage /></MemoryRouter>)
    expect(document.querySelector('[data-today-event="now"]')).not.toBeNull()
  })

  it('今天和之前日期的緩緩列在時間軸「今天也要留意」（今天的在前），順手完成只放近期與未排期，不重複', () => {
    useAppStore.setState({
      tasks: [task({ id: '未排期' }), task({ id: '下週', date: addDays(today(), 5) }), task({ id: '逾期', date: addDays(today(), -2) }), task({ id: '今天', date: today() })],
    })
    render(<MemoryRouter><TodayPage /></MemoryRouter>)
    expect([...document.querySelectorAll('[data-also-task] strong')].map((x) => x.textContent)).toEqual(['今天', '逾期'])
    expect([...document.querySelectorAll('[data-quick-task]')].map((x) => x.textContent)).toEqual(['下週', '未排期'])
    // 之前日期的緩緩只輕輕提醒，不用紅字標逾期
    expect(screen.getByText('之前排的，慢慢來就好')).toBeInTheDocument()
  })
})

describe('行程 ↔ 緩緩一鍵互轉', () => {
  it('行程轉為緩緩待辦：變成不限期（不帶日期、時間），帶入時長、備註與顏色，原行程移到最近刪除，也不會再出現在行事曆；復原時移除待辦並放回行程', () => {
    const e = ev('dentist', { title: '看牙醫', dateISO: '2026-12-21', start: '14:00', end: '15:30', note: '帶健保卡', bgColor: '#625477', titleColor: '#fff4e8' })
    useAppStore.setState({ events: [e] })
    render(
      <MemoryRouter>
        <Closable>{(close) => <EventDialog event={e} onClose={close} />}</Closable>
        <GlobalToast />
      </MemoryRouter>,
    )
    fireEvent.click(document.querySelector<HTMLButtonElement>('[data-convert-to-task]')!)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(useAppStore.getState().tasks[0]).toMatchObject({ title: '看牙醫', date: '', time: '', durationMinutes: 90, note: '帶健保卡', bgColor: '#625477', titleColor: '#fff4e8' })
    expect(useAppStore.getState().events[0]!.deletedAt).toBeDefined()
    expect(datedTasksByDate(useAppStore.getState().tasks).size).toBe(0)
    expect(screen.getByText('已轉為不限期的緩緩待辦「看牙醫」')).toBeInTheDocument()
    toastUndo()
    expect(useAppStore.getState().tasks).toHaveLength(0)
    expect(useAppStore.getState().events[0]!.deletedAt).toBeUndefined()
  })

  it('待辦轉為正式行程：依預估時長算出結束時間、地點與細項合併進備註，原待辦移到回收桶；復原時移除行程並放回待辦', () => {
    const t = task({ id: 'call', title: '打電話給房東', loc: '家裡', date: '2026-12-22', time: '09:00', durationMinutes: 45, note: '問修水管', subtasks: [{ id: 's', title: '約時間', done: false }] })
    useAppStore.setState({ tasks: [t] })
    render(
      <MemoryRouter>
        <Closable>{(close) => <TaskDialog task={t} onClose={close} />}</Closable>
        <GlobalToast />
      </MemoryRouter>,
    )
    fireEvent.click(document.querySelector<HTMLButtonElement>('[data-convert-to-event]')!)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(useAppStore.getState().events[0]).toMatchObject({ title: '打電話給房東', dateISO: '2026-12-22', start: '09:00', end: '09:45', note: '家裡 · 問修水管 · 細項清單：[ ] 約時間' })
    expect(useAppStore.getState().tasks[0]!.deletedAt).toBeDefined()
    expect(screen.getByText('已轉為正式行程「打電話給房東」')).toBeInTheDocument()
    toastUndo()
    expect(useAppStore.getState().events).toHaveLength(0)
    expect(useAppStore.getState().tasks[0]!.deletedAt).toBeUndefined()
  })
})

describe('行事曆：跳到時間軸與拖曳改期', () => {
  const cellOf = (iso: string) => screen.getAllByRole('gridcell').find((c) => c.getAttribute('aria-label')?.includes(iso))!

  it('「這一天」標題旁的「在時間軸查看這天 →」：關掉面板並前往今天頁的那一天', () => {
    render(
      <MemoryRouter initialEntries={['/calendar']}>
        <Routes>
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>,
    )
    fireEvent.click(cellOf(today()))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '在時間軸查看這天 →' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('loc')).toHaveTextContent(`/?date=${today()}`)
  })

  it('把行程膠囊拖到另一天：改期（跨日行程的結束日一起平移），提示可以復原', () => {
    const d = today()
    const target = d.slice(8) === '15' ? d.slice(0, 8) + '16' : d.slice(0, 8) + '15'
    useAppStore.setState({ events: [ev('trip', { title: '出差', endDateISO: '' }), ev('one', { title: '午餐', start: '12:00', end: '13:00' })] })
    render(<MemoryRouter><CalendarPage /></MemoryRouter>)
    const chip = [...document.querySelectorAll<HTMLElement>('[data-draggable]')].find((x) => x.textContent?.includes('午餐'))!
    const dataTransfer = { setData: vi.fn(), effectAllowed: '', dropEffect: '' }
    fireEvent.dragStart(chip, { dataTransfer })
    fireEvent.dragOver(cellOf(target), { dataTransfer })
    expect(cellOf(target)).toHaveAttribute('data-drop-target')
    fireEvent.drop(cellOf(target), { dataTransfer })
    expect(useAppStore.getState().events.find((x) => x.id === 'one')!.dateISO).toBe(target)
    expect(screen.getByText(`已將「午餐」移至 ${target.slice(5).replace('-', '/')}`)).toBeInTheDocument()
    toastUndo()
    expect(useAppStore.getState().events.find((x) => x.id === 'one')!.dateISO).toBe(d)
  })

  it('跨日行程拖曳時結束日一起平移', () => {
    const d = today()
    const start = d.slice(0, 8) + '05'
    const target = d.slice(0, 8) + '10'
    useAppStore.setState({ events: [ev('trip', { title: '出差', dateISO: start, endDateISO: d.slice(0, 8) + '07', start: '', end: '' })] })
    render(<MemoryRouter><CalendarPage /></MemoryRouter>)
    const bar = [...document.querySelectorAll<HTMLElement>('[data-draggable]')].find((x) => x.textContent?.includes('出差'))!
    const dataTransfer = { setData: vi.fn(), effectAllowed: '', dropEffect: '' }
    fireEvent.dragStart(bar, { dataTransfer })
    fireEvent.dragOver(cellOf(target), { dataTransfer })
    fireEvent.drop(cellOf(target), { dataTransfer })
    expect(useAppStore.getState().events[0]).toMatchObject({ dateISO: target, endDateISO: d.slice(0, 8) + '12' })
  })
})

describe('庫存：合併提示與開封日同步', () => {
  const list = () => screen.getByRole('list', { name: '用品清單' })
  const cardOf = (name: string) => within(list()).getByText(name).closest('li')!
  const stockOf = (id: string) => useAppStore.getState().inventory.find((x) => x.id === id)!.stock

  it('連點「使用」合併成一則提示（−2，剩幾包），按復原一次還原到連點前的庫存；換成補充顯示 +N', () => {
    useAppStore.setState({ inventory: fixtureInventory(today()) })
    render(<MemoryRouter><InventoryPage /></MemoryRouter>)
    const use = () => fireEvent.click(screen.getByRole('button', { name: '抽取式衛生紙 使用 -1' }))
    use()
    use()
    expect(stockOf('inv-tissue')).toBe(0)
    expect(screen.getByText('抽取式衛生紙庫存 −2（剩 0 包）')).toBeInTheDocument()
    toastUndo()
    expect(stockOf('inv-tissue')).toBe(2)
    // 換成另一個用品就重新計算
    fireEvent.click(screen.getByRole('button', { name: '牙刷 補充 +1' }))
    fireEvent.click(screen.getByRole('button', { name: '牙刷 補充 +1' }))
    expect(screen.getByText('牙刷庫存 +2（共 5 支）')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '牙刷 使用 -1' }))
    expect(screen.getByText('牙刷庫存 +1（共 4 支）')).toBeInTheDocument()
  })

  it('有開封後保存期限的用品按「今天已更換」：開封日同步改成今天，提示可「保留原開封日」', () => {
    const inv = fixtureInventory(today()).map((x) => (x.id === 'inv-bodywash' ? { ...x, cycleDays: 30, lastReplaced: addDays(today(), -40) } : x))
    const before = inv.find((x) => x.id === 'inv-bodywash')!.openedDate
    useAppStore.setState({ inventory: inv })
    render(<MemoryRouter><InventoryPage /></MemoryRouter>)
    fireEvent.click(within(cardOf('沐浴乳')).getByRole('button', { name: '今天已更換' }))
    expect(useAppStore.getState().inventory.find((x) => x.id === 'inv-bodywash')).toMatchObject({ lastReplaced: today(), openedDate: today() })
    expect(screen.getByText('已記錄更換並同步更新開封日：「沐浴乳」')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '保留原開封日' }))
    expect(useAppStore.getState().inventory.find((x) => x.id === 'inv-bodywash')).toMatchObject({ lastReplaced: today(), openedDate: before })
  })

  it('沒有開封後保存期限的用品：只記錄更換，開封日不動', () => {
    useAppStore.setState({ inventory: fixtureInventory(today()) })
    render(<MemoryRouter><InventoryPage /></MemoryRouter>)
    fireEvent.click(within(cardOf('牙刷')).getByRole('button', { name: '今天已更換' }))
    expect(screen.queryByRole('button', { name: '保留原開封日' })).toBeNull()
    expect(useAppStore.getState().inventory.find((x) => x.id === 'inv-toothbrush')).toMatchObject({ lastReplaced: today(), openedDate: '' })
  })
})

describe('Layout：手機搜尋鈕與底部導覽快速新增', () => {
  const added: string[] = []
  const Page = ({ name }: { name: string }) => (
    <PageHead
      title={name}
      actions={
        <button type="button" data-quick-add onClick={() => added.push(name)}>
          新增
        </button>
      }
    />
  )
  const renderLayout = (path: string) => {
    const router = createMemoryRouter(
      [
        {
          path: '/',
          Component: Layout,
          children: [
            { index: true, element: <Page name="今天" /> },
            { path: 'tasks', element: <Page name="緩緩" /> },
            { path: 'shopping', element: <Page name="記帳" /> },
          ],
        },
      ],
      { initialEntries: [path] },
    )
    render(<RouterProvider router={router} />)
    return router
  }
  const tab = (to: string) => document.querySelector<HTMLElement>(`nav [data-mobile-tab="${to}"]`)!

  beforeEach(() => {
    added.length = 0
    useConsentStore.setState({ status: 'accepted', record: null, pending: [] })
  })

  it('不再有浮在內容右上角的搜尋鈕；手機搜尋鈕放在頁面標題列的按鈕列（新增按鈕左邊），點了打開搜尋', async () => {
    renderLayout('/tasks')
    const main = screen.getByRole('main')
    expect(main.querySelector('.float-right')).toBeNull()
    const actions = main.querySelector<HTMLElement>('[data-page-head-actions]')!
    const btns = [...actions.querySelectorAll('button')]
    expect(btns[0]).toHaveAttribute('data-mobile-search')
    expect(btns[0]).toHaveClass('min-[681px]:hidden')
    expect(btns[1]).toHaveAttribute('data-quick-add')
    fireEvent.click(btns[0]!)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('已在這個分頁時快速點兩下：打開當頁的新增表單；只點一下照常不動作', () => {
    renderLayout('/tasks')
    fireEvent.click(tab('/tasks'))
    expect(added).toEqual([])
    fireEvent.click(tab('/tasks'))
    expect(added).toEqual(['緩緩'])
  })

  it('在其他分頁點兩下只是切換分頁，不會打開新增表單', () => {
    const router = renderLayout('/tasks')
    fireEvent.click(tab('/'))
    expect(router.state.location.pathname).toBe('/')
    expect(added).toEqual([])
  })

  it('長按目前分頁：直接打開新增表單；手指移動超過 10px 取消', () => {
    vi.useFakeTimers()
    renderLayout('/tasks')
    fireEvent.pointerDown(tab('/tasks'), { clientX: 10, clientY: 10 })
    fireEvent.pointerMove(tab('/tasks'), { clientX: 30, clientY: 10 })
    act(() => vi.advanceTimersByTime(500))
    expect(added).toEqual([])
    fireEvent.pointerDown(tab('/tasks'), { clientX: 10, clientY: 10 })
    act(() => vi.advanceTimersByTime(450))
    expect(added).toEqual(['緩緩'])
    // 放開時的那一下不當成一般點按，也擋掉長按選單
    const menu = fireEvent.contextMenu(tab('/tasks'))
    expect(menu).toBe(false)
    fireEvent.pointerUp(tab('/tasks'))
    fireEvent.click(tab('/tasks'))
    expect(added).toEqual(['緩緩'])
  })

  it('長按其他分頁：先切過去，畫面好了再自動打開那一頁的新增表單', () => {
    vi.useFakeTimers()
    const router = renderLayout('/tasks')
    fireEvent.pointerDown(tab('/'), { clientX: 10, clientY: 10 })
    act(() => vi.advanceTimersByTime(450))
    expect(router.state.location.pathname).toBe('/')
    act(() => vi.advanceTimersByTime(300))
    expect(added).toEqual(['今天'])
  })

  it('底部導覽只有今天、行事曆、緩緩、生活四格；在記帳頁時「生活」是選取狀態，長按「生活」不會打開新增表單', () => {
    vi.useFakeTimers()
    const router = renderLayout('/shopping')
    const bar = document.querySelector<HTMLElement>('nav:has([data-mobile-tab])')!
    expect([...bar.querySelectorAll('[data-mobile-tab]')].map((a) => a.textContent)).toEqual(['今天', '行事曆', '緩緩', '生活'])
    expect(tab('/life')).toHaveClass('text-selected')
    expect(tab('/tasks')).toHaveClass('text-muted')
    fireEvent.pointerDown(tab('/life'), { clientX: 10, clientY: 10 })
    act(() => vi.advanceTimersByTime(800))
    expect(router.state.location.pathname).toBe('/shopping')
    expect(added).toEqual([])
  })
})

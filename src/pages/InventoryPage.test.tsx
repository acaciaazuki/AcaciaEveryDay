import 'fake-indexeddb/auto'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toLocalISO } from '../core/date'
import { emptyAppData } from '../core/schema'
import i18n from '../i18n'
import { useAppStore } from '../store/useAppStore'
import { fixtureInventory } from '../test/fixtures'
import { InventoryPage } from './InventoryPage'

/**
 * 多數測試沿用 4 筆固定用品（見 test/fixtures.ts），清單是空的時先放進去。
 * 要測空白狀態請傳 { fixtures: false }。
 */
const renderPage = ({ fixtures = true } = {}) => {
  if (fixtures && useAppStore.getState().inventory.length === 0) useAppStore.setState({ inventory: fixtureInventory(toLocalISO()) })
  return render(
    <MemoryRouter>
      <InventoryPage />
    </MemoryRouter>,
  )
}
const list = () => screen.getByRole('list', { name: '用品清單' })
const cardOf = (name: string) => within(list()).getByText(name).closest('li')!

describe('庫存與提醒頁', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })
  afterEach(() => vi.restoreAllMocks())

  it('沒有任何範例資料：第一次進入清單是空的，也沒有載入範例的按鈕', () => {
    renderPage({ fixtures: false })
    expect(useAppStore.getState().inventory).toHaveLength(0)
    expect(screen.getByText(/還沒有用品/)).toBeInTheDocument()
    expect(screen.queryByText('載入範例資料')).toBeNull()
  })

  it('儀表板顯示統計', () => {
    renderPage()
    expect(useAppStore.getState().inventory).toHaveLength(4)
    for (const n of ['洗碗海綿', '牙刷', '抽取式衛生紙', '沐浴乳']) expect(within(list()).getByText(n)).toBeInTheDocument()
    expect(within(cardOf('牙刷')).getAllByText('已逾期 5 天').length).toBeGreaterThan(0)
    // 即期 3 項、待補貨 2 項、需要注意 4 項
    const board = screen.getByRole('heading', { name: '慢慢來，一切都會剛剛好' }).closest('section')!
    expect(within(board).getByText('3 項')).toBeInTheDocument()
    expect(within(board).getByText('2 項')).toBeInTheDocument()
    expect(within(board).getByText('4 項')).toBeInTheDocument()
  })

  it('依急迫程度排序：同時要汰換與補貨的排最前面並標示「最優先」，期限與庫存兩種狀態都看得到', () => {
    renderPage()
    const names = within(list())
      .getAllByRole('listitem')
      .filter((li) => li.parentElement === list())
      .map((li) => li.querySelector('strong')!.textContent)
    // 洗碗海綿（4 天後該換＋待補貨）→ 牙刷（逾期 5 天）→ 沐浴乳（3 天後到期）→ 衛生紙（只缺貨）
    expect(names).toEqual(['洗碗海綿', '牙刷', '沐浴乳', '抽取式衛生紙'])
    const sponge = cardOf('洗碗海綿')
    expect(sponge).toHaveAttribute('data-top-priority', 'true')
    expect(within(sponge).getByText('最優先')).toBeInTheDocument()
    expect(within(sponge).getByText('即將到期')).toBeInTheDocument()
    expect(within(sponge).getByText('待補貨')).toBeInTheDocument()
    expect(within(cardOf('牙刷')).queryByText('最優先')).toBeNull()
    expect(cardOf('牙刷')).not.toHaveAttribute('data-top-priority')
    // 清單標題與排序說明
    expect(screen.getByRole('heading', { name: '優先處理' })).toBeInTheDocument()
    expect(screen.getByText('依急迫程度')).toBeInTheDocument()
  })

  it('摘要區：總數說明、需要注意的用品卡與重複計算說明', () => {
    renderPage()
    expect(document.querySelector('[data-attention-summary]')).toHaveTextContent('4 項用品需要注意')
    expect(document.querySelector('[data-attention-summary]')).toHaveTextContent('有 1 項同時需要汰換與補貨')
    const total = screen.getByRole('button', { name: /^需要注意的用品/ })
    expect(total).toHaveAttribute('aria-pressed', 'true')
    expect(within(total).getByText('全部 4 項用品')).toBeInTheDocument()
    expect(document.querySelector('[data-overlap-note]')).toHaveTextContent('兩格相加（5 項）會多於需要注意的 4 項')
  })

  it('加入購物清單：寫入建議數量、跳出提示、按鈕變成已在購物清單中，不會重複加入', () => {
    renderPage()
    fireEvent.click(within(cardOf('抽取式衛生紙')).getByRole('button', { name: /加入購物清單/ }))
    const { shopping, inventory } = useAppStore.getState()
    expect(shopping).toHaveLength(1)
    expect(shopping[0]).toMatchObject({ title: '抽取式衛生紙', quantity: 2, amt: 0, cat: 'housing', done: false, currency: 'TWD' })
    expect(inventory.find((x) => x.name === '抽取式衛生紙')?.shoppingId).toBe(shopping[0]!.id)
    expect(screen.getByRole('status')).toHaveTextContent('已加入購物清單：抽取式衛生紙 × 2 包')
    expect(within(cardOf('抽取式衛生紙')).getByText(/已在購物清單中/)).toBeInTheDocument()
    expect(within(cardOf('抽取式衛生紙')).queryByRole('button', { name: /加入購物清單/ })).toBeNull()
    expect(useAppStore.getState().addInventoryToShopping(inventory.find((x) => x.name === '抽取式衛生紙')!.id, '2026-11-22', '12:00')).toBe(0)
  })

  it('購物清單打勾後自動補進庫存，用品卡回到可再加入購物清單', () => {
    renderPage()
    fireEvent.click(within(cardOf('抽取式衛生紙')).getByRole('button', { name: /加入購物清單/ }))
    act(() => {
      useAppStore.getState().toggleExpense(useAppStore.getState().shopping[0]!.id)
    })
    const x = useAppStore.getState().inventory.find((i) => i.name === '抽取式衛生紙')!
    expect(x.stock).toBe(4)
    expect(x.shoppingId).toBeUndefined()
    expect(within(cardOf('抽取式衛生紙')).getByText('庫存充足')).toBeInTheDocument()
    expect(within(cardOf('抽取式衛生紙')).queryByRole('button', { name: /已買到/ })).toBeNull()
  })

  it('舊資料（自動入庫前就打勾的）仍可一鍵補進庫存，且只補一次', () => {
    renderPage()
    fireEvent.click(within(cardOf('抽取式衛生紙')).getByRole('button', { name: /加入購物清單/ }))
    act(() => {
      useAppStore.setState((st) => ({ shopping: st.shopping.map((e) => ({ ...e, done: true })) }))
    })
    fireEvent.click(within(cardOf('抽取式衛生紙')).getByRole('button', { name: /已買到，補進庫存 \+2/ }))
    const { inventory, shopping } = useAppStore.getState()
    const x = inventory.find((i) => i.name === '抽取式衛生紙')!
    expect(x.stock).toBe(4)
    expect(x.shoppingId).toBeUndefined()
    expect(shopping[0]).toMatchObject({ stockedItemId: x.id, stockedQty: 2 })
    // 之後取消打勾會扣回
    act(() => {
      useAppStore.getState().toggleExpense(shopping[0]!.id)
    })
    expect(useAppStore.getState().inventory.find((i) => i.name === '抽取式衛生紙')!.stock).toBe(2)
  })

  it('使用 -1／補充 +1 會更新庫存，今天已更換會重設倒數', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '牙刷 使用 -1' }))
    fireEvent.click(screen.getByRole('button', { name: '沐浴乳 補充 +1' }))
    const get = (n: string) => useAppStore.getState().inventory.find((x) => x.name === n)!
    expect(get('牙刷').stock).toBe(2)
    expect(get('沐浴乳').stock).toBe(3)
    fireEvent.click(within(cardOf('牙刷')).getByRole('button', { name: '今天已更換' }))
    expect(within(cardOf('牙刷')).queryByText(/已逾期/)).toBeNull()
  })

  it('分頁篩選與搜尋', () => {
    renderPage()
    // 統計卡就是篩選：點「庫存不足」只看待補貨，卡片亮起；再點一次回到全部
    const low = screen.getByRole('button', { name: /^庫存不足/ })
    fireEvent.click(low)
    expect(low).toHaveAttribute('aria-pressed', 'true')
    expect(within(list()).queryByText('牙刷')).toBeNull()
    expect(within(list()).getByText('洗碗海綿')).toBeInTheDocument()
    fireEvent.click(low)
    expect(low).toHaveAttribute('aria-pressed', 'false')
    expect(within(list()).getByText('牙刷')).toBeInTheDocument()
    // 不再有重複的狀態膠囊列
    expect(screen.queryByRole('group', { name: '篩選用品' })).toBeNull()
    fireEvent.change(screen.getByLabelText('搜尋用品'), { target: { value: '廚房' } })
    expect(within(list()).getAllByRole('listitem').filter((li) => li.parentElement === list())).toHaveLength(1)
    expect(within(list()).getByText('洗碗海綿')).toBeInTheDocument()
  })

  it('新增用品', () => {
    renderPage({ fixtures: false })
    fireEvent.click(screen.getByText('＋ 新增用品'))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('用品名稱'), { target: { value: '洗碗精' } })
    fireEvent.change(within(dialog).getByLabelText('目前庫存'), { target: { value: '0' } })
    fireEvent.change(within(dialog).getByLabelText('安全庫存'), { target: { value: '1' } })
    fireEvent.change(within(dialog).getByLabelText('更換週期（天）'), { target: { value: '60' } })
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().inventory[0]).toMatchObject({ name: '洗碗精', stock: 0, minStock: 1, cycleDays: 60 })
    expect(within(cardOf('洗碗精')).getByText('待補貨')).toBeInTheDocument()
  })
})

describe('庫存卡片顏色', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState({ ...emptyAppData(), inventorySeeded: true })
  })

  it('可以從 10 色選卡片背景色，存檔後用品卡套用', () => {
    renderPage()
    fireEvent.click(screen.getByText('＋ 新增用品'))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('用品名稱'), { target: { value: '洗碗精' } })
    // 只選背景色時，文字自動用同色系的淺色版
    fireEvent.click(within(within(dialog).getByRole('radiogroup', { name: '卡片背景色' })).getByRole('radio', { name: '森林晨光' }))
    expect(within(dialog).getByTestId('card-color-preview')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByText('儲存'))
    const [saved] = useAppStore.getState().inventory
    const li = cardOf('洗碗精')
    expect(saved).toMatchObject({ bgColor: '#285c48', titleColor: '#f0f6ef' })
    expect(li).toHaveStyle({ color: 'rgb(37, 69, 54)' })
    expect(li.getAttribute('style')).toMatch(/background: rgb\(231, 241, 232\)/)
  })

})

describe('庫存分類：新增、刪除、排序', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState({ ...emptyAppData(), inventorySeeded: true })
  })
  afterEach(() => vi.restoreAllMocks())

  const openNew = () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增用品' }))
    return screen.getByRole('dialog')
  }
  const pickCat = (dialog: HTMLElement, label: string) => {
    fireEvent.click(within(dialog).getByRole('combobox', { name: '分類' }))
    fireEvent.click(within(dialog).getByRole('option', { name: label }))
  }

  it('分類選單有低溫食材與常溫食材', () => {
    const d = openNew()
    fireEvent.click(within(d).getByRole('combobox', { name: '分類' }))
    expect(within(d).getByRole('option', { name: '低溫食材' })).toBeInTheDocument()
    expect(within(d).getByRole('option', { name: '常溫食材' })).toBeInTheDocument()
  })

  it('選「其他」才出現自訂分類；新增後自動選取並存進用品，重複與空白會提示', () => {
    const d = openNew()
    expect(within(d).queryByLabelText('自訂分類')).toBeNull()
    pickCat(d, '其他')
    const input = within(d).getByLabelText('自訂分類')
    fireEvent.click(within(d).getByRole('button', { name: '新增' }))
    expect(within(d).getByText('請輸入分類名稱')).toBeInTheDocument()
    fireEvent.change(input, { target: { value: '廚房耗材' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(within(d).getByText('已經有同名的分類了')).toBeInTheDocument()
    fireEvent.change(input, { target: { value: '寵物用品' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    const custom = useAppStore.getState().invCats.custom
    expect(custom).toHaveLength(1)
    expect(within(d).getByRole('combobox', { name: '分類' })).toHaveTextContent('寵物用品')
    fireEvent.change(within(d).getByLabelText('用品名稱'), { target: { value: '貓砂' } })
    fireEvent.click(within(d).getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().inventory[0]).toMatchObject({ name: '貓砂', cat: custom[0]!.id })
    expect(within(list()).getByText('寵物用品')).toBeInTheDocument()
  })

  it('刪除自訂分類先確認，用品改歸「其他」；取消就不刪', () => {
    useAppStore.getState().addInvCategory('寵物用品')
    const id = useAppStore.getState().invCats.custom[0]!.id
    useAppStore.getState().addInventory({ name: '貓砂', cat: id, unit: '', stock: 1, minStock: 1, lastReplaced: '', cycleDays: 0, expiry: '', openedDate: '', paoMonths: 0, note: '' })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '分類設定' }))
    const d = screen.getByRole('dialog', { name: '分類設定' })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    fireEvent.click(within(d).getByRole('button', { name: '刪除分類「寵物用品」' }))
    expect(confirm).toHaveBeenLastCalledWith(expect.stringContaining('1 個用品'))
    expect(useAppStore.getState().invCats.custom).toHaveLength(1)
    fireEvent.click(within(d).getByRole('button', { name: '刪除分類「寵物用品」' }))
    expect(useAppStore.getState().invCats.custom).toHaveLength(0)
    expect(useAppStore.getState().inventory[0]!.cat).toBe('other')
  })

  it('分類設定可以上下移動排序並恢復預設，新增用品的選單跟著變', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '分類設定' }))
    const d = screen.getByRole('dialog', { name: '分類設定' })
    expect(within(d).getByRole('button', { name: '恢復預設順序' })).toBeDisabled()
    fireEvent.click(within(d).getByRole('button', { name: '上移「低溫食材」' }))
    const order = useAppStore.getState().invCats.order
    expect(order.indexOf('chilled')).toBeLessThan(order.indexOf('kitchen'))
    fireEvent.click(within(d).getByRole('button', { name: '恢復預設順序' }))
    expect(useAppStore.getState().invCats.order).toEqual([])
  })

  it('依分類篩選：下拉選單列出所有分類（含自訂、空的分類）與數量，依使用者排序', () => {
    const base = { unit: '', stock: 5, minStock: 1, lastReplaced: '', cycleDays: 0, expiry: '', openedDate: '', paoMonths: 0, note: '' }
    useAppStore.setState({ inventorySeeded: true })
    const pet = useAppStore.getState().addInvCategory('寵物用品')
    useAppStore.getState().addInventory({ ...base, name: '冷凍水餃', cat: 'chilled' })
    useAppStore.getState().addInventory({ ...base, name: '米', cat: 'pantry' })
    useAppStore.getState().addInventory({ ...base, name: '貓砂', cat: pet })
    renderPage()
    const box = screen.getByRole('combobox', { name: '依分類篩選' })
    expect(box).toHaveTextContent('所有分類')
    fireEvent.click(box)
    const opts = within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent)
    expect(opts[0]).toBe('所有分類3')
    expect(opts).toContain('低溫食材1')
    expect(opts).toContain('廚房耗材0')
    expect(opts).toContain('寵物用品1')
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: /低溫食材/ }))
    expect(within(list()).getByText('冷凍水餃')).toBeInTheDocument()
    expect(within(list()).queryByText('米')).toBeNull()
    fireEvent.click(box)
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: /寵物用品/ }))
    expect(within(list()).getByText('貓砂')).toBeInTheDocument()
    expect(within(list()).queryByText('冷凍水餃')).toBeNull()
    fireEvent.click(box)
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: /所有分類/ }))
    expect(within(list()).getByText('米')).toBeInTheDocument()
  })
})

describe('用品單位', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState({ ...emptyAppData(), inventorySeeded: true })
  })

  const openNew = () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增用品' }))
    return screen.getByRole('dialog')
  }

  it('從選單挑常用單位', () => {
    const d = openNew()
    fireEvent.change(within(d).getByLabelText('用品名稱'), { target: { value: '洗碗精' } })
    fireEvent.change(within(d).getByRole('combobox', { name: '單位' }), { target: { value: '瓶' } })
    expect(within(d).queryByLabelText('自訂單位')).toBeNull()
    fireEvent.click(within(d).getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().inventory[0]).toMatchObject({ name: '洗碗精', unit: '瓶' })
  })

  it('選「其他…」可以自己輸入單位，之後會出現在選單裡', () => {
    const d = openNew()
    fireEvent.change(within(d).getByLabelText('用品名稱'), { target: { value: '鮪魚罐頭' } })
    fireEvent.change(within(d).getByRole('combobox', { name: '單位' }), { target: { value: '__custom__' } })
    const input = within(d).getByLabelText('自訂單位')
    fireEvent.change(input, { target: { value: ' 罐 ' } })
    fireEvent.click(within(d).getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().inventory[0]).toMatchObject({ name: '鮪魚罐頭', unit: '罐' })
    expect(within(cardOf('鮪魚罐頭')).getByText('安全庫存 1 罐')).toBeInTheDocument()

    // 再新增一項：用過的自訂單位直接在選單裡
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增用品' }))
    const d2 = screen.getByRole('dialog')
    const select = within(d2).getByRole('combobox', { name: '單位' })
    expect(within(select).getByRole('option', { name: '罐' })).toBeInTheDocument()
    expect(within(select).getAllByRole('option').at(-1)).toHaveTextContent('其他…')
  })

  it('編輯自訂單位的用品時，選單顯示原本的單位', () => {
    useAppStore.getState().addInventory({ name: '麵粉', cat: 'pantry', unit: '公斤', stock: 1, minStock: 1, lastReplaced: '', cycleDays: 0, expiry: '', openedDate: '', paoMonths: 0, note: '' })
    renderPage()
    fireEvent.click(within(list()).getByText('麵粉'))
    expect(within(screen.getByRole('dialog')).getByRole('combobox', { name: '單位' })).toHaveValue('公斤')
  })
})

import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import { billingPeriod, shiftPeriod } from '../core/expenses'
import { emptyAppData, type Recurring } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { ShoppingPage } from './ShoppingPage'

const tpl = (id: string, patch: Partial<Recurring> = {}): Recurring => ({ id, name: id, cat: 'housing', amount: 1000, currency: 'TWD', day: 10, batchMonths: 1, freq: 'monthly', note: '', done: false, ...patch })
const page = (url = '/shopping') => render(<MemoryRouter initialEntries={[url]}><ShoppingPage /></MemoryRouter>)
/** 從「＋ 新增記帳」切到「固定週期」分頁 */
const openRecurringTab = () => {
  fireEvent.click(screen.getByRole('button', { name: '＋ 新增記帳' }))
  fireEvent.click(screen.getByRole('button', { name: '固定週期' }))
}

describe('ShoppingPage：週期固定支出', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it('沒有範本時引導新增：從固定支出視窗打開「固定週期」分頁，存檔時一併加入本期', () => {
    page()
    fireEvent.click(screen.getByRole('button', { name: '管理固定支出' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByText('＋ 新增固定支出'))
    const dialog = screen.getByRole('dialog', { name: '新增購物記帳' })
    expect(within(dialog).getByRole('button', { name: '固定週期' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.change(screen.getByLabelText('項目名稱'), { target: { value: '保險月繳' } })
    fireEvent.click(screen.getByRole('combobox', { name: '分類' }))
    fireEvent.click(screen.getByRole('option', { name: /保險/ }))
    fireEvent.change(screen.getByLabelText('預設金額（NT$）'), { target: { value: '2300' } })
    fireEvent.change(screen.getByLabelText('每月扣款日'), { target: { value: '15' } })
    expect(screen.getByLabelText('儲存後立即加入這一批扣款')).toBeChecked()
    fireEvent.click(screen.getByText('儲存'))
    expect(useAppStore.getState().recurring[0]).toMatchObject({ name: '保險月繳', cat: 'insurance', amount: 2300, day: 15 })
    expect(useAppStore.getState().shopping).toHaveLength(1)
    expect(useAppStore.getState().shopping[0]).toMatchObject({ title: '保險月繳', amt: 2300, recurringId: useAppStore.getState().recurring[0]!.id })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText('已加入 1 筆固定支出')).toBeInTheDocument()
  })

  it('頂部「新增固定支出」圖示按鈕直接打開「固定週期」新增表單，不必先開固定支出清單', () => {
    page()
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增固定支出' }))
    const dialog = screen.getByRole('dialog', { name: '新增購物記帳' })
    expect(within(dialog).getByRole('button', { name: '固定週期' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('dialog', { name: '固定支出' })).toBeNull()
  })

  it('取消「立即加入」時只存範本，之後在固定支出視窗一鍵帶入', () => {
    page()
    openRecurringTab()
    fireEvent.change(screen.getByLabelText('項目名稱'), { target: { value: '管理費' } })
    fireEvent.change(screen.getByLabelText('預設金額（NT$）'), { target: { value: '1500' } })
    fireEvent.click(screen.getByLabelText('儲存後立即加入這一批扣款'))
    fireEvent.click(screen.getByText('儲存'))
    expect(useAppStore.getState().shopping).toHaveLength(0)
    expect(screen.getByText('已儲存固定支出「管理費」')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '管理固定支出' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('checkbox', { name: '管理費' })).toBeChecked()
    fireEvent.click(within(dialog).getByText('確認加入（1 筆）'))
    expect(useAppStore.getState().shopping).toHaveLength(1)
  })

  it('三個分頁可以互相切換：從固定週期切回單筆或多日，已填的名稱與分類會帶過去', () => {
    page()
    openRecurringTab()
    fireEvent.change(screen.getByLabelText('項目名稱'), { target: { value: '午餐' } })
    fireEvent.click(screen.getByRole('combobox', { name: '分類' }))
    fireEvent.click(screen.getByRole('option', { name: /食/ }))
    fireEvent.click(screen.getByRole('button', { name: '多日' }))
    expect(screen.getByRole('button', { name: '多日' })).toHaveAttribute('aria-pressed', 'true')
    expect((screen.getByLabelText('支出名稱') as HTMLInputElement).value).toBe('午餐')
    fireEvent.click(screen.getByRole('button', { name: '固定週期' }))
    expect((screen.getByLabelText('項目名稱') as HTMLInputElement).value).toBe('午餐')
    fireEvent.click(screen.getByRole('button', { name: '單筆' }))
    expect(screen.getByRole('button', { name: '單筆' })).toHaveAttribute('aria-pressed', 'true')
    expect((screen.getByLabelText('購買項目') as HTMLInputElement).value).toBe('午餐')
    expect(screen.getByRole('combobox', { name: '分類' }).textContent).toContain('食')
  })

  it('微調金額後批次加入，計入本期總額與分類；再開一次顯示「本期已加入」', () => {
    useAppStore.setState({ recurring: [tpl('房租', { amount: 12000, day: 10 }), tpl('手機', { cat: 'other', customCat: '通訊', amount: 599, day: 5, note: '含漫遊' }), tpl('舊分期', { done: true })] })
    page()
    fireEvent.click(screen.getByRole('button', { name: '管理固定支出' }))
    let dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByText('舊分期')).toBeNull()
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(2)
    expect(within(dialog).getAllByLabelText('本期金額（NT$）')).toHaveLength(2)
    const phone = within(dialog).getByRole('checkbox', { name: '手機' }).closest('li')!
    fireEvent.change(within(phone).getByLabelText('本期金額（NT$）'), { target: { value: '650' } })
    fireEvent.click(within(dialog).getByText('確認加入（2 筆）'))

    const p = billingPeriod()
    const { shopping } = useAppStore.getState()
    expect(shopping).toHaveLength(2)
    for (const e of shopping) expect(e.date >= p.start && e.date <= p.end).toBe(true)
    expect(shopping.find((e) => e.title === '手機')).toMatchObject({ amt: 650, note: '含漫遊', customCat: '通訊' })
    expect(screen.getByTestId('period-total').textContent).toBe('NT$12,650')
    expect(screen.getByText('已加入 2 筆固定支出')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '管理固定支出' }))
    dialog = screen.getByRole('dialog')
    expect(within(dialog).getAllByText('本期已加入')).toHaveLength(2)
    expect(within(dialog).getAllByRole('checkbox').every((c) => (c as HTMLInputElement).disabled)).toBe(true)
    expect(within(dialog).getByText('確認加入（0 筆）').closest('button')).toBeDisabled()
  })

  it('表單：選每週扣款、首次扣款日與批次次數，預覽並在存檔時加入對應筆數', () => {
    const p = billingPeriod()
    page()
    openRecurringTab()
    fireEvent.change(screen.getByLabelText('項目名稱'), { target: { value: '才藝課' } })
    fireEvent.change(screen.getByLabelText('預設金額（NT$）'), { target: { value: '800' } })
    fireEvent.change(screen.getByLabelText('扣款頻率'), { target: { value: 'weekly' } })
    expect(screen.queryByLabelText('每月扣款日')).toBeNull()
    fireEvent.change(screen.getByLabelText('首次扣款日'), { target: { value: p.start } })
    fireEvent.change(screen.getByLabelText('一次批次加幾次'), { target: { value: '5' } })
    expect(screen.getByTestId('batch-preview').textContent).toMatch(new RegExp(`這次會加入 5 筆：${p.start} 到 `))
    fireEvent.click(screen.getByRole('button', { name: '儲存' }))
    expect(useAppStore.getState().recurring[0]).toMatchObject({ name: '才藝課', freq: 'weekly', start: p.start, batchCount: 5, batchMonths: 5 })
    expect(useAppStore.getState().shopping).toHaveLength(5)
    expect(screen.getByText(/已加入 5 筆固定支出/)).toBeInTheDocument()
    // 範本清單顯示每週的排程
    const weekday = new Intl.DateTimeFormat('zh-TW', { weekday: 'long' }).format(new Date(`${p.start}T00:00`))
    fireEvent.click(screen.getByRole('button', { name: '管理固定支出' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(new RegExp(`每${weekday}`))).toBeInTheDocument()
    expect(within(dialog).getByText('這幾次都已加入')).toBeInTheDocument()
  })

  it('表單：每兩個月最多 12 次、每季 8 次、每年 2 次，換頻率時超過上限自動調低', () => {
    page()
    openRecurringTab()
    const times = () => screen.getByLabelText('一次批次加幾次') as HTMLInputElement
    fireEvent.change(screen.getByLabelText('扣款頻率'), { target: { value: 'bimonthly' } })
    fireEvent.change(times(), { target: { value: '12' } })
    expect(times().max).toBe('12')
    fireEvent.change(screen.getByLabelText('扣款頻率'), { target: { value: 'quarterly' } })
    expect(times().value).toBe('8')
    expect(times().max).toBe('8')
    fireEvent.change(screen.getByLabelText('扣款頻率'), { target: { value: 'yearly' } })
    expect(times().value).toBe('2')
    fireEvent.change(times(), { target: { value: '3' } })
    fireEvent.change(screen.getByLabelText('項目名稱'), { target: { value: '年費' } })
    fireEvent.submit(screen.getByRole('button', { name: '儲存' }).closest('form')!)
    expect(screen.getByText('批次次數請填 1 到 2 的整數')).toBeInTheDocument()
  })

  it('每年扣款的範本本期沒輪到時，加入下一次扣款並放在之後各期', () => {
    const next = shiftPeriod(billingPeriod(), 6).start
    useAppStore.setState({ recurring: [tpl('年費', { freq: 'yearly', start: next })] })
    page()
    fireEvent.click(screen.getByRole('button', { name: '管理固定支出' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('checkbox')).toBeChecked()
    expect(within(dialog).getByText(`${next} 扣款`)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByText('確認加入（1 筆）'))
    expect(useAppStore.getState().shopping[0]).toMatchObject({ date: next })
    expect(screen.getByText(/其中 1 筆屬於之後各期/)).toBeInTheDocument()
  })

  it('從搜尋結果的網址直接打開範本編輯', () => {
    useAppStore.setState({ recurring: [tpl('r1', { name: '管理費' })] })
    page('/shopping?recurring=r1')
    expect(screen.getByRole('dialog', { name: '編輯固定支出' })).toBeInTheDocument()
    expect((screen.getByLabelText('項目名稱') as HTMLInputElement).value).toBe('管理費')
  })

  it('表單：設定批次次數與分期（共分幾期／已付到第幾期），驗證已付不能大於總期數', () => {
    page()
    openRecurringTab()
    fireEvent.change(screen.getByLabelText('項目名稱'), { target: { value: '手機分期' } })
    fireEvent.change(screen.getByLabelText('預設金額（NT$）'), { target: { value: '1000' } })
    expect((screen.getByLabelText('一次批次加幾次') as HTMLInputElement).value).toBe('1')
    fireEvent.change(screen.getByLabelText('一次批次加幾次'), { target: { value: '13' } })
    // 瀏覽器原生的 min/max 檢查會先擋；這裡直接送出表單，確認程式端的驗證也會擋
    fireEvent.submit(screen.getByText('儲存').closest('form')!)
    expect(screen.getByText('批次次數請填 1 到 12 的整數')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('一次批次加幾次'), { target: { value: '3' } })

    fireEvent.click(screen.getByLabelText('分期付款'))
    fireEvent.change(screen.getByLabelText('共分幾期'), { target: { value: '6' } })
    fireEvent.change(screen.getByLabelText('已付到第幾期'), { target: { value: '7' } })
    fireEvent.submit(screen.getByText('儲存').closest('form')!)
    expect(screen.getByText('已付到第幾期要介於 0 到共分幾期之間')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('已付到第幾期'), { target: { value: '2' } })
    expect(screen.getByTestId('installment-status').textContent).toBe('第 2 / 6 期 · 還有 4 期')
    fireEvent.click(screen.getByText('儲存'))
    expect(useAppStore.getState().recurring[0]).toMatchObject({ name: '手機分期', batchMonths: 3, batchCount: 3, freq: 'monthly', installments: { total: 6, next: 6 }, done: false })

    // 存檔時一併加入：從第 3 期開始一次加 3 筆
    expect(useAppStore.getState().shopping.map((e) => e.installment).sort()).toEqual([3, 4, 5])
    expect(screen.getByText('已加入 3 筆固定支出（其中 2 筆屬於之後各期，到期時會自動出現在記帳清單）')).toBeInTheDocument()
    // 固定支出視窗顯示目前進度
    fireEvent.click(screen.getByRole('button', { name: '管理固定支出' }))
    expect(within(screen.getByRole('dialog')).getByText('第 5 / 6 期')).toBeInTheDocument()
  })

  it('編輯舊分期：已付到第幾期由下一期換算，付完最後一期時提示完成', () => {
    useAppStore.setState({ recurring: [tpl('r1', { name: '信用卡分期', batchMonths: 2, freq: 'monthly', installments: { total: 6, next: 5 } })] })
    page('/shopping?recurring=r1')
    expect((screen.getByLabelText('已付到第幾期') as HTMLInputElement).value).toBe('4')
    expect((screen.getByLabelText('一次批次加幾次') as HTMLInputElement).value).toBe('2')
    // 存檔後回到固定支出視窗
    fireEvent.click(screen.getByText('儲存'))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/本次第 5–6 期 · 付完最後一期/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByText('確認加入（2 筆）'))
    expect(useAppStore.getState().recurring[0]).toMatchObject({ done: true, installments: { next: 7 } })
    expect(screen.getByText(/「信用卡分期」已付完最後一期，已標記完成。/)).toBeInTheDocument()
  })

  describe('一次批次加入好幾個月：記帳清單每期只顯示該期的款項', () => {
    afterEach(() => vi.useRealTimers())

    it('加入 3 個月後清單只出現本期那一筆，其餘收在「之後各期」，展開可看各期小計並編輯', () => {
      // 固定在本期 20 日：15 日的房租已經過了，留在清單上（今天之後的預排款項會收進頂部橫幅）
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(`${billingPeriod().start.slice(0, 8)}20T09:00`))
      useAppStore.setState({ recurring: [tpl('房租', { amount: 12000, day: 15, batchMonths: 3 })] })
      page()
      fireEvent.click(screen.getByRole('button', { name: '管理固定支出' }))
      fireEvent.click(within(screen.getByRole('dialog')).getByText('確認加入（3 筆）'))

      // 資料照樣一次寫入 3 筆
      expect(useAppStore.getState().shopping).toHaveLength(3)
      expect(screen.getByText('已加入 3 筆固定支出（其中 2 筆屬於之後各期，到期時會自動出現在記帳清單）')).toBeInTheDocument()

      // 清單與本期總額只有本期
      const list = screen.getByRole('list', { name: '記帳清單' })
      expect(list.querySelectorAll('[data-expense-row]')).toHaveLength(1)
      expect(screen.getByText('1 筆')).toBeInTheDocument()
      expect(screen.getByTestId('period-total').textContent).toBe('NT$12,000')

      // 之後各期預設收合
      const toggle = screen.getByRole('button', { name: /之後各期已排定 2 筆/ })
      expect(toggle).toHaveAttribute('aria-expanded', 'false')
      expect(document.querySelector('[data-upcoming-period]')).toBeNull()
      fireEvent.click(toggle)
      expect(toggle).toHaveAttribute('aria-expanded', 'true')

      const p = billingPeriod()
      const fmt = (iso: string) => iso.slice(5).replace('-', '/')
      for (const k of [1, 2]) {
        const q = shiftPeriod(p, k)
        const card = screen.getByRole('region', { name: `${fmt(q.start)} – ${fmt(q.end)}` })
        expect(within(card).getByText('房租')).toBeInTheDocument()
        expect(within(card).getAllByText('NT$12,000').length).toBeGreaterThan(0)
      }
      // 點之後某一期的款項可以先編輯（例如調整金額或刪除）
      fireEvent.click(within(screen.getByRole('region', { name: `${fmt(shiftPeriod(p, 1).start)} – ${fmt(shiftPeriod(p, 1).end)}` })).getByRole('button', { name: /房租/ }))
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })

    it('到了下一期，那一期的款項自動出現在記帳清單（上一期自動歸檔）', () => {
      useAppStore.setState({ recurring: [tpl('房租', { amount: 12000, day: 15, batchMonths: 3 })] })
      const p = billingPeriod()
      useAppStore.getState().importRecurring([{ id: '房租', amount: 12000, note: '' }], p.start)
      const next = shiftPeriod(p, 1)
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(`${next.start.slice(0, 8)}20T09:00`))
      page()
      const list = screen.getByRole('list', { name: '記帳清單' })
      expect(list.querySelectorAll('[data-expense-row]')).toHaveLength(1)
      expect(list.querySelector(`[data-expense-day^="${next.start.slice(0, 7)}"]`)).not.toBeNull()
      expect(screen.getByRole('button', { name: /之後各期已排定 1 筆/ })).toBeInTheDocument()
      // 上一期那筆已收進年度記帳簿，不在清單上
      expect(useAppStore.getState().archives.flatMap((a) => a.expenses)).toHaveLength(1)
    })
  })
})

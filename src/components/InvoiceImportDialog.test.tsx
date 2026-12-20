import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '../i18n'
import { toLocalISO } from '../core/date'
import { emptyAppData } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { useToastStore } from '../store/useToastStore'
import { InvoiceImportDialog } from './InvoiceImportDialog'

// 完全匿名的合成資料（假載具 /TEST001、假統編、假發票號碼）
const today = toLocalISO().replace(/-/g, '')
const csv = [
  '表頭=M|載具名稱|載具號碼|發票日期|商店統編|商店店名|發票號碼|總金額|發票狀態|',
  `M|手機條碼|/TEST001|${today}|00000000|統一超商股份有限公司|AB12345678|90|開立|`,
  'D|AB12345678|45|鮮乳|',
  'D|AB12345678|45|鮮乳|',
  `M|手機條碼|/TEST001|${today}|00000000|測試早餐店|AB12345679|75|開立|`,
  'D|AB12345679|75|蛋餅|',
  '',
].join('\n')

/** jsdom 的 File 不一定有 arrayBuffer，補上讀取方法 */
function csvFile(name: string, text: string): File {
  const bytes = new TextEncoder().encode(text)
  const f = new File([bytes], name, { type: 'text/csv' })
  Object.defineProperty(f, 'arrayBuffer', { value: async () => bytes.buffer })
  return f
}

describe('InvoiceImportDialog', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
    useAppStore.setState({ shopping: [{ id: 'manual', title: '早餐', amt: 75, store: '', cat: 'food', date: toLocalISO(), time: '', done: true }] })
    useToastStore.getState().clear()
  })

  it('選檔後顯示摘要與碰撞，確認匯入寫進記帳並提供復原', async () => {
    render(<InvoiceImportDialog open onOpenChange={() => {}} />)
    expect(screen.getByText(/只在這台裝置上解析/)).toBeInTheDocument()
    fireEvent.change(screen.getByTestId('invoice-file'), { target: { files: [csvFile('a.csv', csv)] } })
    await waitFor(() => expect(document.querySelector('[data-invoice-summary]')).toBeTruthy())
    expect(screen.getByText(/疑似重複、待確認 1 張/)).toBeInTheDocument()
    // 碰撞列預設略過，只有 7-ELEVEN 那張會匯入
    expect(screen.getByText('鮮乳 ×2')).toBeInTheDocument()
    expect(document.querySelector('[data-invoice-footer]')!.textContent).toMatch(/已勾選 1 筆/)
    expect(screen.getByText(/同一天已有相同金額的紀錄：早餐/)).toBeInTheDocument()

    // 碰撞列改成只補發票號碼
    fireEvent.click(screen.getByLabelText('只把發票號碼補進既有紀錄'))
    fireEvent.click(screen.getByRole('button', { name: '確認匯入' }))
    const { shopping } = useAppStore.getState()
    expect(shopping).toHaveLength(2)
    expect(shopping.find((e) => e.id === 'manual')!.invoiceNo).toBe('AB12345679')
    const added = shopping.find((e) => e.id !== 'manual')!
    expect(added).toMatchObject({ store: '7-ELEVEN', title: '鮮乳 ×2', amt: 90, invoiceNo: 'AB12345678', done: true })
    expect(JSON.stringify(shopping)).not.toMatch(/TEST001|00000000/)

    const toast = useToastStore.getState().toast!
    expect(toast.message).toMatch(/已匯入 1 張發票/)
    toast.action!.onClick()
    const back = useAppStore.getState().shopping
    expect(back).toHaveLength(1)
    expect(back[0].invoiceNo).toBeUndefined()
  })
})

import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { emptyAppData } from '../core/schema'
import i18n from '../i18n'
import { useAppStore } from '../store/useAppStore'
import { ShoppingPage } from './ShoppingPage'

const more = (dialog: HTMLElement) => dialog.querySelector('[data-expense-more]') as HTMLDetailsElement

describe('記帳表單精簡', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it('新增時品名、金額在最前面，數量單價、商店、備註、顏色收在「更多選項」', async () => {
    render(<MemoryRouter><ShoppingPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增記帳' }))
    const dialog = await screen.findByRole('dialog', { name: '新增購物記帳' })
    const fields = within(dialog).getAllByRole('textbox').concat(within(dialog).getAllByRole('spinbutton'))
    const title = within(dialog).getByPlaceholderText('買了什麼？')
    const amount = within(dialog).getByLabelText('總金額（NT$）')
    expect(fields).toContain(amount)
    // 金額緊接在品名後面（中間不再隔著數量、單價）
    expect(title.compareDocumentPosition(amount) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const details = more(dialog)
    expect(details.open).toBe(false)
    expect(details).toContainElement(within(dialog).getByLabelText('數量'))
    expect(details).toContainElement(within(dialog).getByRole('radio', { name: '奶油可可' }))
    expect(details).not.toContainElement(amount)
    expect(details).not.toContainElement(within(dialog).getByRole('radio', { name: '已付款' }))
  })

  it('編輯填過商店的帳目時自動展開；沒填過的維持收起', async () => {
    const d = '2026-12-04'
    useAppStore.setState({
      shopping: [
        { id: 'a', title: '晚餐', amt: 250, store: '巷口麵店', cat: 'food', date: d, time: '19:00', done: true },
        { id: 'b', title: '午餐', amt: 120, store: '', cat: 'food', date: d, time: '12:00', done: true },
      ],
    })
    render(<MemoryRouter><ShoppingPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /晚餐/ }))
    let dialog = await screen.findByRole('dialog', { name: '編輯記帳' })
    expect(more(dialog).open).toBe(true)
    fireEvent.click(within(dialog).getByText('取消'))

    fireEvent.click(screen.getByRole('button', { name: /午餐/ }))
    dialog = await screen.findByRole('dialog', { name: '編輯記帳' })
    expect(more(dialog).open).toBe(false)
  })
})

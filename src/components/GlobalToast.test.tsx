import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { showToast, useToastStore } from '../store/useToastStore'
import { GlobalToast } from './GlobalToast'

describe('GlobalToast', () => {
  beforeEach(() => useToastStore.getState().clear())

  it('按下按鈕後，動作裡新跳出的提示會留著（例如「復原」後的「已復原」）', () => {
    render(<GlobalToast />)
    act(() => showToast({ message: '已匯入', action: { label: '復原', onClick: () => showToast({ message: '已復原' }) } }))
    fireEvent.click(screen.getByRole('button', { name: '復原' }))
    expect(screen.getByRole('status')).toHaveTextContent('已復原')
    expect(screen.queryByText('已匯入')).not.toBeInTheDocument()
  })

  it('動作沒有跳出新提示時，按下按鈕後提示關閉', () => {
    render(<GlobalToast />)
    act(() => showToast({ message: '已刪除', action: { label: '復原', onClick: () => {} } }))
    fireEvent.click(screen.getByRole('button', { name: '復原' }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})

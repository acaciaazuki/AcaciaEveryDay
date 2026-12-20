import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SearchOpenContext } from '../app/searchContext'
import '../i18n'
import { PAGE_TITLE_SIZE, PageHead } from './PageHead'

describe('PageHead', () => {
  it('頁面標題不顯示在畫面上，只留給螢幕閱讀器；只有標題時不輸出空的標頭列', () => {
    const { container } = render(<PageHead title="標題" />)
    const h1 = screen.getByRole('heading', { level: 1, name: '標題' })
    expect(PAGE_TITLE_SIZE).toBe('text-[length:calc(18px*var(--fs))]')
    expect(h1).toHaveClass('sr-only', PAGE_TITLE_SIZE)
    expect(container.querySelector('[data-page-head]')).toBeNull()
    expect(container.querySelector('.text-muted')).toBeNull()
  })

  it('start 放在最左邊，actions 一律靠最右邊', () => {
    render(<PageHead title="行事曆" start={<button type="button">假日</button>} actions={<button type="button">新增</button>} />)
    const head = screen.getByRole('heading', { level: 1 }).closest('[data-page-head]')!
    expect(screen.getByRole('button', { name: '假日' }).closest('[data-page-head-start]')).toBeTruthy()
    expect(screen.getByRole('button', { name: '新增' }).closest('[data-page-head-actions]')).toHaveClass('ml-auto')
    expect(head.querySelector('[data-page-head-start]')!.compareDocumentPosition(head.querySelector('[data-page-head-actions]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('有功能的列（例如今天頁的日期切換）照常顯示在標題上方', () => {
    render(<PageHead eyebrow={<button type="button">‹</button>} title="晚安" eyebrowClassName="text-[length:calc(14px*var(--fs))]" />)
    expect(screen.getByRole('button', { name: '‹' }).parentElement).toHaveClass('text-[length:calc(14px*var(--fs))]')
    expect(screen.getByRole('heading', { level: 1, name: '晚安' })).toHaveClass(PAGE_TITLE_SIZE)
  })

  it('aside 放在標題與操作按鈕之間：寬螢幕同一行、最寬 360px；窄螢幕移到第二行佔滿整行', () => {
    render(<PageHead title="最愛地點" aside={<input aria-label="搜尋" />} actions={<button type="button">＋ 新增</button>} />)
    const head = screen.getByRole('heading', { level: 1 }).closest('[data-page-head]')!
    expect(head).toHaveClass('flex', 'flex-wrap', 'items-center', 'justify-between')
    // 手機搜尋鈕已收進右側按鈕列，不再需要排在浮動鈕下方
    expect(head).not.toHaveClass('clear-right')
    const [title, aside, actions] = [...head.children] as HTMLElement[]
    expect(title).toBe(screen.getByRole('heading', { level: 1 }))
    expect(aside).toHaveAttribute('data-page-head-aside')
    expect(aside).toContainElement(screen.getByRole('textbox', { name: '搜尋' }))
    expect(aside).toHaveClass('order-last', 'w-full', 'min-[1001px]:order-none', 'min-[1001px]:max-w-[360px]', 'min-[1001px]:flex-1')
    // 按鈕一律靠最右邊
    expect(actions).toHaveClass('ml-auto')
    expect(actions).toContainElement(screen.getByRole('button', { name: '＋ 新增' }))
  })

  it('沒傳 aside 就不輸出空的容器', () => {
    const { container } = render(<PageHead title="標題" actions={<button type="button">按鈕</button>} />)
    expect(container.querySelector('[data-page-head-aside]')).toBeNull()
    expect(container.querySelector('[data-page-head]')).not.toHaveClass('clear-right')
  })
})

describe('PageHead：手機搜尋鈕', () => {
  it('有 AppShell 提供的搜尋回呼時，搜尋鈕排在右側按鈕列裡、主新增按鈕左側，只在手機顯示', () => {
    const open = vi.fn()
    render(
      <SearchOpenContext.Provider value={open}>
        <PageHead title="記帳" actions={<button type="button">＋ 新增記帳</button>} />
      </SearchOpenContext.Provider>,
    )
    const actions = document.querySelector('[data-page-head-actions]')!
    const [search, add] = [...actions.children] as HTMLElement[]
    expect(search).toHaveAttribute('data-mobile-search')
    expect(search).toHaveClass('min-[681px]:hidden')
    expect(search).not.toHaveClass('float-right')
    expect(add).toBe(screen.getByRole('button', { name: '＋ 新增記帳' }))
    fireEvent.click(search)
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('沒有 actions 的頁面（例如設定頁）在手機上照樣靠右顯示搜尋鈕；桌面版整列隱藏、不留空白', () => {
    render(
      <SearchOpenContext.Provider value={() => {}}>
        <PageHead title="設定" />
      </SearchOpenContext.Provider>,
    )
    expect(screen.getByRole('heading', { level: 1, name: '設定' }).closest('[data-page-head]')).toBeNull()
    const head = document.querySelector('[data-page-head]')!
    expect(head).toHaveClass('min-[681px]:hidden', 'justify-end')
    expect(head.querySelector('[data-mobile-search]')).not.toBeNull()
  })

  it('單獨渲染（沒有搜尋回呼）時不插入搜尋鈕', () => {
    render(<PageHead title="記帳" actions={<button type="button">新增</button>} />)
    expect(document.querySelector('[data-mobile-search]')).toBeNull()
  })
})

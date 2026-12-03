import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import css from '../index.css?raw'
import i18n from '../i18n'
import { TASK_PALETTES } from '../core/categories'
import { emptyAppData, type Task } from '../core/schema'
import { TasksPage } from '../pages/TasksPage'
import { useAppStore } from '../store/useAppStore'
import { Button } from './Button'
import { CycleDayButton } from './CycleDayPicker'
import { Dialog } from './Dialog'
import { EventDialog } from './LazyDialogs'
import { PrivacyLink } from './PrivacyLink'

const task = (p: Partial<Task> & { id: string }): Task => ({ title: p.id, loc: '', date: '', time: '', done: false, ...p })

/** 一般按鈕用 open 狀態打開共用 Dialog（全站對話框的寫法） */
function DialogHarness() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        打開
      </button>
      <Dialog open={open} onOpenChange={setOpen} title="測試對話框">
        <input aria-label="第一個欄位" />
        <Button onClick={() => setOpen(false)}>完成</Button>
      </Dialog>
    </>
  )
}

/** 用鍵盤打開：先把焦點放在觸發按鈕再按 */
const openWith = (name: string, role: 'button' | 'link' = 'button') => {
  const trigger = screen.getByRole(role, { name })
  trigger.focus()
  fireEvent.click(trigger)
  return trigger
}

describe('對話框的鍵盤操作', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it('共用 Dialog：Tab 在對話框內循環、Esc 關閉、關閉後焦點回到打開它的按鈕', async () => {
    render(<DialogHarness />)
    const trigger = openWith('打開')
    const dialog = screen.getByRole('dialog', { name: '測試對話框' })
    const first = within(dialog).getByRole('textbox', { name: '第一個欄位' })
    const last = within(dialog).getByRole('button', { name: '完成' })
    // 打開時焦點移進對話框
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))
    // 最後一個按 Tab 回到第一個；第一個按 Shift+Tab 回到最後一個（不會跑到背後的頁面）
    last.focus()
    fireEvent.keyDown(last, { key: 'Tab' })
    expect(first).toHaveFocus()
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true })
    expect(last).toHaveFocus()

    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('結算日調整（CycleDayPicker）：圖示按鈕有名稱，Esc 關閉後焦點回到按鈕', async () => {
    render(<CycleDayButton />)
    const trigger = openWith('調整每月記帳結算日')
    const dialog = screen.getByRole('dialog', { name: '每月記帳結算日' })
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('隱私權政策：Esc 關閉後焦點回到連結', async () => {
    render(<PrivacyLink />)
    const trigger = openWith('隱私權政策', 'link')
    const dialog = await screen.findByRole('dialog', { name: '隱私權政策' })
    await within(dialog).findByText('重點摘要')
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('行程對話框（按需載入、關閉時整個卸載）：Esc 關閉後焦點回到「新增安排」按鈕', async () => {
    function Harness() {
      const [adding, setAdding] = useState(false)
      return (
        <>
          <button type="button" onClick={() => setAdding(true)}>
            新增安排
          </button>
          {adding && <EventDialog event={null} date="2026-12-02" onClose={() => setAdding(false)} />}
        </>
      )
    }
    render(<Harness />)
    const trigger = openWith('新增安排')
    const dialog = await screen.findByRole('dialog')
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('待辦編輯：Esc 關閉後焦點回到那張卡片的標題按鈕', async () => {
    useAppStore.setState({ ...emptyAppData(), tasks: [task({ id: 't1', title: '回覆信件' })] })
    render(<MemoryRouter><TasksPage /></MemoryRouter>)
    const trigger = openWith('回覆信件')
    const dialog = screen.getByRole('dialog', { name: '編輯待辦' })
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(trigger).toHaveFocus())
  })
})

describe('報讀器可讀的名稱與狀態', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
  })

  it('8 組柔和色票：每顆都有名稱，目前套用的那組是「按下」狀態；6 種語言都有翻譯', async () => {
    useAppStore.setState({ ...emptyAppData(), tasks: [task({ id: 't1', title: '回覆信件', bgColor: TASK_PALETTES[2].bg, titleColor: TASK_PALETTES[2].txt })] })
    render(<MemoryRouter><TasksPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '回覆信件' }))
    const group = within(screen.getByRole('dialog')).getByRole('group', { name: '柔和色票組' })
    const swatches = within(group).getAllByRole('button')
    expect(swatches).toHaveLength(8)
    expect(swatches.map((b) => b.getAttribute('aria-pressed'))).toEqual(TASK_PALETTES.map((_, i) => String(i === 2)))
    for (const b of swatches) expect(b).toHaveAccessibleName()

    for (const lng of ['ja', 'en', 'ko', 'fr', 'de']) {
      await i18n.changeLanguage(lng)
      for (const p of TASK_PALETTES) {
        const name = i18n.t(`colors.palette.${p.key}`)
        expect(name, `${lng} ${p.key}`).not.toBe(`colors.palette.${p.key}`)
        expect(name).not.toBe('')
      }
    }
    await i18n.changeLanguage('zh-TW')
  })

  it('已完成與回收桶的收合按鈕標示展開狀態；圖示按鈕與細項勾選框都有名稱', async () => {
    useAppStore.setState({
      ...emptyAppData(),
      tasks: [
        task({ id: 'a', title: '寫週報', subtasks: [{ id: 's1', title: '整理數據', done: false }] }),
        task({ id: 'b', title: '繳電費', done: true }),
        task({ id: 'c', title: '舊的待辦', deletedAt: Date.now() }),
      ],
    })
    render(<MemoryRouter><TasksPage /></MemoryRouter>)
    const collapsers = screen.getAllByRole('button').filter((b) => b.hasAttribute('aria-expanded') && /已完成/.test(b.textContent ?? ''))
    expect(collapsers).toHaveLength(1)
    const doneToggle = collapsers[0]
    const before = doneToggle.getAttribute('aria-expanded')
    expect(before === 'true' || before === 'false').toBe(true)
    fireEvent.click(doneToggle)
    expect(doneToggle).toHaveAttribute('aria-expanded', before === 'true' ? 'false' : 'true')

    const trash = screen.getAllByRole('button').find((b) => b.hasAttribute('aria-expanded') && /回收桶/.test(b.textContent ?? ''))!
    expect(trash).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(trash)
    expect(trash).toHaveAttribute('aria-expanded', 'true')

    // 完成圈圈是純圖示按鈕
    expect(screen.getAllByRole('button', { name: '標記為完成' }).length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: /^寫週報/ }))
    const dialog = screen.getByRole('dialog', { name: '編輯待辦' })
    const check = within(dialog).getByRole('checkbox', { name: '完成細項：整理數據' })
    // 勾選框外面包了一層觸控範圍較大的 label：點 label 也能勾選
    fireEvent.click(check.closest('label')!)
    expect(check).toBeChecked()
    expect(within(dialog).getByRole('button', { name: '刪除細項：整理數據' })).toHaveClass('tap-target')
  })
})

describe('行動端與動態效果的全域樣式', () => {
  it('系統要求減少動態效果時，全站動畫與轉場幾乎瞬間完成、捲動不做平滑效果', () => {
    const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce) {\n  *,'))
    expect(block).toMatch(/animation-duration: 0\.01ms !important/)
    expect(block).toMatch(/transition-duration: 0\.01ms !important/)
    expect(block).toMatch(/scroll-behavior: auto !important/)
  })

  it('小圖示按鈕在觸控裝置擴大到至少 44×44；點擊沒有延遲、捲到底不帶動整頁', () => {
    expect(css).toMatch(/@utility tap-target[\s\S]*?pointer: coarse[\s\S]*?width: max\(100%, 44px\);\s*height: max\(100%, 44px\)/)
    expect(css).toMatch(/html \{\s*touch-action: manipulation;/)
    expect(css).toMatch(/body \{\s*overscroll-behavior-y: contain;/)
  })

  it('對話框扣掉安全區域；dvh 有 vh 後備', () => {
    expect(css).toMatch(/max-height: calc\(90vh - env\(safe-area-inset-top\) - env\(safe-area-inset-bottom\)\);\s*max-height: calc\(90dvh/)
    expect(css).toMatch(/@supports not \(height: 100dvh\)[\s\S]*?\.min-h-dvh \{\s*min-height: 100vh;/)
  })
})

import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { defaultEventTimes } from '../core/time'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '../i18n'
import { toLocalISO } from '../core/date'
import { emptyAppData } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { CalendarPage } from './CalendarPage'

describe('CalendarPage', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })

  it('批次新增多天的行程', () => {
    render(<MemoryRouter><CalendarPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '批次' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '批次新增' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('行程名稱'), { target: { value: '上班' } })
    const days = within(dialog).getAllByRole('button', { pressed: false })
    fireEvent.click(days[2])
    fireEvent.click(days[3])
    expect(within(dialog).getByText('已選 2 天')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByText('加入 2 天'))
    const ev = useAppStore.getState().events
    expect(ev).toHaveLength(2)
    expect(ev[0]).toMatchObject({ title: '上班', start: '09:00', end: '17:00', note: '批次建立' })
    expect(ev[0].dateISO < ev[1].dateISO).toBe(true)
  })

  it('批次新增先選背景色才能選十種文字顏色，也可設整天', () => {
    render(<MemoryRouter><CalendarPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '批次' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '批次新增' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('行程名稱'), { target: { value: '旅行' } })
    expect(within(dialog).queryByRole('radiogroup', { name: '文字顏色' })).toBeNull()
    fireEvent.click(within(within(dialog).getByRole('radiogroup', { name: '卡片背景色' })).getByRole('radio', { name: '森林晨光' }))
    const textColors = within(dialog).getByRole('radiogroup', { name: '文字顏色' })
    expect(within(textColors).getAllByRole('radio')).toHaveLength(10)
    fireEvent.click(within(textColors).getByRole('radio', { name: '尤加利葉' }))
    fireEvent.click(within(dialog).getByRole('switch', { name: '整天' }))
    expect(within(dialog).queryByText('開始')).not.toBeInTheDocument()
    fireEvent.click(within(dialog).getAllByRole('button', { pressed: false })[4])
    fireEvent.click(within(dialog).getByText('加入 1 天'))
    expect(useAppStore.getState().events[0]).toMatchObject({ title: '旅行', start: '', end: '', titleColor: '#eaf5f1', bgColor: '#285c48' })
  })

  it('新增行程可設整天，取消整天會還原時間', () => {
    render(<MemoryRouter><CalendarPage /></MemoryRouter>)
    fireEvent.click(screen.getByText('＋ 新增行程'))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/要做什麼/), { target: { value: '連假' } })
    const sw = within(dialog).getByRole('switch', { name: '整天' })
    fireEvent.click(sw)
    expect(sw).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(sw)
    // 還原成原本的預設時段（今天的行程從下一個整點或半點開始）
    expect(within(dialog).getByLabelText('開始 小時')).toHaveValue(defaultEventTimes().start.slice(0, 2))
    fireEvent.click(sw)
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().events[0]).toMatchObject({ title: '連假', start: '', end: '' })
  })

  it('行事曆版面用 24 小時制，整天的行程標示「整天」', () => {
    const d = toLocalISO()
    useAppStore.setState({
      events: [
        { id: 'a', title: '晚餐', dateISO: d, start: '19:30', end: '21:05', note: '' },
        { id: 'b', title: '露營', dateISO: d, start: '', end: '', note: '' },
      ],
    })
    render(<MemoryRouter><CalendarPage /></MemoryRouter>)
    const cell = screen.getAllByRole('gridcell').find((c) => c.getAttribute('aria-selected') === 'true')!
    expect(within(cell).getByRole('button', { name: '19:30 晚餐' })).toBeInTheDocument()
    expect(within(cell).getByRole('button', { name: '露營' })).toBeInTheDocument()
    expect(screen.queryByText(/PM/)).not.toBeInTheDocument()
    // 點日期打開「這一天」，清單也是 24 小時制
    fireEvent.click(cell)
    const day = screen.getByRole('dialog')
    expect(within(day).getByText(/19:30–21:05/)).toBeInTheDocument()
    expect(within(day).getByRole('button', { name: /露營.*整天/ })).toBeInTheDocument()
  })

  it('沒選日期時提示', () => {
    render(<MemoryRouter><CalendarPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '批次' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '批次新增' }))
    fireEvent.change(screen.getByLabelText('行程名稱'), { target: { value: '上班' } })
    fireEvent.click(screen.getByText('加入 0 天'))
    expect(screen.getByText('請至少選擇一天')).toBeInTheDocument()
  })

  it('單日最多顯示 6 筆，超過才折成「還有 X 個」', () => {
    const d = toLocalISO()
    useAppStore.setState({
      events: Array.from({ length: 8 }, (_, i) => ({ id: `e${i}`, title: `事項${i + 1}`, dateISO: d, start: `0${i + 1}:00`, end: `0${i + 1}:30`, note: '' })),
    })
    render(<MemoryRouter><CalendarPage /></MemoryRouter>)
    const cell = screen.getAllByRole('gridcell').find((c) => c.getAttribute('aria-selected') === 'true')!
    expect(within(cell).getByRole('button', { name: /事項6/ })).toBeInTheDocument()
    expect(within(cell).queryByRole('button', { name: /事項7/ })).not.toBeInTheDocument()
    expect(within(cell).getByText('還有 2 個')).toBeInTheDocument()
  })

  it('行程的背景色與文字色分開選，預覽跟著變色並存檔', () => {
    render(<MemoryRouter><CalendarPage /></MemoryRouter>)
    fireEvent.click(screen.getByText('＋ 新增行程'))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/要做什麼/), { target: { value: '看展' } })
    const bg = within(dialog).getByRole('radiogroup', { name: '卡片背景色' })
    expect(within(bg).getAllByRole('radio', { name: /^(森林晨光|苔蘚晨霧|海岸晨曦|薰衣草霧|奶油可可|岩石薄霧|尤加利葉|梅子奶霜|香草金棕|翡翠晨露)$/ })).toHaveLength(10)
    fireEvent.click(within(bg).getByRole('radio', { name: '薰衣草霧' }))
    fireEvent.click(within(within(dialog).getByRole('radiogroup', { name: '文字顏色' })).getByRole('radio', { name: '奶油可可' }))
    // 淺色模式：淺色底配深色字；預覽跟月曆卡片一樣顯示時間
    const preview = dialog.querySelector('[data-event-preview]') as HTMLElement
    expect(preview).toHaveTextContent('看展')
    expect(preview).toHaveStyle({ background: '#eee9f3', color: '#684832' })
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().events[0]).toMatchObject({ bgColor: '#625477', titleColor: '#fff4e8' })
  })
  it('沒有右側當日面板，月曆佔滿版面；點日期打開「這一天」，可以查看、編輯與新增', () => {
    const d = toLocalISO()
    useAppStore.setState({ events: [{ id: 'a', title: '晚餐', dateISO: d, start: '19:00', end: '20:00', note: '' }] })
    render(<MemoryRouter><CalendarPage /></MemoryRouter>)
    // 原本的右側面板（日期標題與「在這天新增行程」）不在頁面上
    expect(screen.queryByText('＋ 在這天新增行程')).not.toBeInTheDocument()
    expect(screen.getByRole('grid').closest('section')!.parentElement!.className).not.toMatch(/grid-cols-\[1fr_320px\]/)

    // 點日期格子（手機只有圓點，也是靠這個打開）
    const cell = screen.getAllByRole('gridcell').find((c) => c.getAttribute('aria-selected') === 'true')!
    fireEvent.click(cell)
    let day = screen.getByRole('dialog')
    fireEvent.click(within(day).getByText('晚餐').closest('button')!)
    // 先收起「這一天」，只開編輯
    const edit = screen.getByRole('dialog')
    expect(edit).toHaveTextContent('編輯行程')
    fireEvent.click(within(edit).getByText('取消'))

    // 從「這一天」新增，日期帶入那一天
    fireEvent.keyDown(cell, { key: 'Enter' })
    day = screen.getByRole('dialog')
    fireEvent.click(within(day).getByText('＋ 在這天新增行程'))
    const form = screen.getByRole('dialog')
    expect(within(form).getByLabelText('日期')).toHaveValue(d)
    fireEvent.change(within(form).getByLabelText(/要做什麼/), { target: { value: '散步' } })
    fireEvent.click(within(form).getByText('儲存'))
    expect(useAppStore.getState().events.map((e) => e.title)).toEqual(['晚餐', '散步'])
  })

  it('「還有 X 個」可以點，打開這一天看全部', () => {
    const d = toLocalISO()
    useAppStore.setState({
      events: Array.from({ length: 8 }, (_, i) => ({ id: `e${i}`, title: `事項${i + 1}`, dateISO: d, start: `0${i + 1}:00`, end: `0${i + 1}:30`, note: '' })),
    })
    render(<MemoryRouter><CalendarPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '還有 2 個' }))
    expect(within(screen.getByRole('dialog')).getByText('事項8')).toBeInTheDocument()
  })

  it('月曆格子膠囊標籤自動顯示關鍵字小圖示、支援自訂 Emoji 與無圖示，且長標題保持 truncate 不破版', () => {
    const d = toLocalISO()
    useAppStore.setState({
      events: [
        { id: 'auto1', title: '上學啊！！！！！！！！！！', dateISO: d, start: '08:00', end: '12:00', note: '' },
        { id: 'emoji1', title: '交換禮物', dateISO: d, start: '19:00', end: '21:00', note: '', icon: '🎄' },
        { id: 'none1', title: '純文字備忘', dateISO: d, start: '', end: '', note: '', icon: 'none' },
      ],
    })
    render(<MemoryRouter><CalendarPage /></MemoryRouter>)
    const cell = screen.getAllByRole('gridcell').find((c) => c.getAttribute('aria-selected') === 'true')!

    const autoChip = within(cell).getByRole('button', { name: '08:00 上學啊！！！！！！！！！！' })
    expect(autoChip.querySelector('svg')).not.toBeNull()
    expect(within(autoChip).getByText('上學啊！！！！！！！！！！')).toHaveClass('truncate')

    const emojiChip = within(cell).getByRole('button', { name: '19:00 交換禮物' })
    expect(emojiChip.querySelector('[data-emoji-icon]')).toHaveTextContent('🎄')

    const noneChip = within(cell).getByRole('button', { name: '純文字備忘' })
    expect(noneChip.querySelector('svg')).toBeNull()
    expect(noneChip.querySelector('[data-emoji-icon]')).toBeNull()
  })
})

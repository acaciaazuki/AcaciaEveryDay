import 'fake-indexeddb/auto'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import { addDays, toLocalISO } from '../core/date'
import { emptyAppData } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { TodayPage } from './TodayPage'

const renderPage = () => render(<MemoryRouter><TodayPage /></MemoryRouter>)

describe('TodayPage', () => {
  beforeEach(async () => {
    // 固定在起床前（06:00）：今天的自由時間只算「從現在到就寢」，起床前才會等於整天的空檔
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-08T06:00:00'))
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })
  afterEach(() => vi.useRealTimers())

  describe('剩餘自由時間與「現在」標記', () => {
    it('晚上打開：自由時間只算到就寢，時間軸在進行中的行程之後標出現在', () => {
      vi.setSystemTime(new Date('2026-12-08T19:30:00'))
      useAppStore.setState({ events: [{ id: 'a', title: '和朋友吃晚餐', dateISO: '2026-12-08', start: '18:30', end: '20:30', note: '' }] })
      renderPage()
      expect(screen.getByText('剩餘自由時間')).toBeInTheDocument()
      expect(screen.getByText('還有 2.5 小時空檔')).toBeInTheDocument()
      const marker = screen.getByRole('listitem', { name: '現在 19:30' })
      const items = within(marker.parentElement!).getAllByRole('listitem')
      expect(items.indexOf(marker)).toBe(1)
    })

    it('看別天時不顯示現在標記，自由時間仍是整天', () => {
      vi.setSystemTime(new Date('2026-12-08T19:30:00'))
      useAppStore.setState({ events: [{ id: 'a', title: '午餐', dateISO: '2026-12-09', start: '12:00', end: '13:00', note: '' }] })
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: '往後' }))
      expect(screen.queryByRole('listitem', { name: /^現在/ })).toBeNull()
      expect(screen.getByText('還有 15 小時空檔')).toBeInTheDocument()
    })
  })

  it('依行程時間計算空檔', () => {
    const d = toLocalISO()
    useAppStore.setState({
      events: [
        { id: 'a', title: '午餐', dateISO: d, start: '12:00', end: '13:00', note: '' },
        { id: 'b', title: '開會', dateISO: d, start: '15:00', end: '16:30', note: '' },
      ],
    })
    renderPage()
    expect(screen.getByText('已安排 2.5 小時')).toBeInTheDocument()
    expect(screen.getByText('還有 13.5 小時空檔')).toBeInTheDocument()
    expect(screen.getByText(/留給自己的空檔 · 2h/)).toBeInTheDocument()
  })

  it('可以調整起床與就寢時間，存進設定並重新計算', async () => {
    renderPage()
    expect(screen.getByText('還有 16 小時空檔')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '調整起床與就寢時間' }))
    const dialog = await screen.findByRole('dialog', { name: '調整今天的節奏' })
    fireEvent.change(within(dialog).getByLabelText('起床 小時'), { target: { value: '06' } })
    fireEvent.change(within(dialog).getByLabelText('就寢 小時'), { target: { value: '21' } })
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().settings.rhythm).toEqual({ wake: '06:00', sleep: '21:00' })
    expect(screen.getByText('還有 15 小時空檔')).toBeInTheDocument()
  })

  it('起床與就寢相同時不能儲存；恢復預設會清掉設定', async () => {
    useAppStore.setState((s) => ({ settings: { ...s.settings, rhythm: { wake: '06:00', sleep: '21:00' } } }))
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '調整起床與就寢時間' }))
    const dialog = await screen.findByRole('dialog', { name: '調整今天的節奏' })
    fireEvent.change(within(dialog).getByLabelText('起床 小時'), { target: { value: '21' } })
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('起床與就寢時間不能相同')
    fireEvent.click(within(dialog).getByText(/恢復預設/))
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().settings.rhythm).toBeUndefined()
  })

  it('從今天頁新增行程', async () => {
    renderPage()
    fireEvent.click(screen.getByText('今天還沒有安排，點擊新增 ＋'))
    fireEvent.change(await screen.findByLabelText('要做什麼？'), { target: { value: '散步' } })
    fireEvent.click(screen.getByText('儲存'))
    expect(screen.getAllByText('散步').length).toBeGreaterThan(0)
    expect(useAppStore.getState().events).toHaveLength(1)
  })

  it('快速新增待辦', () => {
    renderPage()
    fireEvent.click(screen.getByText('＋ 新增緩緩'))
    fireEvent.change(screen.getByLabelText('輸入緩緩事項按 Enter…'), { target: { value: '倒垃圾' } })
    fireEvent.submit(screen.getByLabelText('輸入緩緩事項按 Enter…'))
    expect(screen.getByText('倒垃圾')).toBeInTheDocument()
  })

  it('用箭頭切換到明天、後天，並可回到今天', () => {
    const d = toLocalISO()
    useAppStore.setState({
      events: [
        { id: 'a', title: '今天的事', dateISO: d, start: '10:00', end: '11:00', note: '' },
        { id: 'b', title: '明天的事', dateISO: addDays(d, 1), start: '09:00', end: '12:00', note: '' },
      ],
    })
    renderPage()
    expect(screen.getByText('今天的事')).toBeInTheDocument()
    expect(screen.queryByText('回到今天')).not.toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('往後'))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('明天')
    expect(screen.getByText('明天的事')).toBeInTheDocument()
    expect(screen.queryByText('今天的事')).not.toBeInTheDocument()
    expect(screen.getByText('已安排 3 小時')).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('往後'))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('後天')
    fireEvent.click(screen.getByLabelText('往後'))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('大後天')

    fireEvent.click(screen.getByText('回到今天'))
    expect(screen.getByText('今天的事')).toBeInTheDocument()
  })

  it('一週檢視依日期列出未來 7 天的行程', () => {
    const d = toLocalISO()
    useAppStore.setState({
      events: [
        { id: 'a', title: '第三天', dateISO: addDays(d, 2), start: '10:00', end: '11:00', note: '' },
        { id: 'b', title: '第八天', dateISO: addDays(d, 7), start: '10:00', end: '11:00', note: '' },
      ],
    })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '一週' }))
    expect(screen.getByText('第三天')).toBeInTheDocument()
    expect(screen.queryByText('第八天')).not.toBeInTheDocument()
    expect(screen.getAllByText('沒有行程')).toHaveLength(6)

    fireEvent.click(screen.getByRole('button', { name: '兩週' }))
    expect(screen.getByText('第八天')).toBeInTheDocument()
    expect(screen.getAllByText('沒有行程')).toHaveLength(12)

    // 一週檢視用箭頭整段往後翻
    fireEvent.click(screen.getByRole('button', { name: '一週' }))
    fireEvent.click(screen.getByLabelText('往後'))
    expect(screen.getByText('第八天')).toBeInTheDocument()
    expect(screen.queryByText('第三天')).not.toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: '檢視範圍' })).getByRole('button', { name: '一週' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('時間軸依標題自動帶出小圖示，手動選的圖示優先', () => {
    const d = toLocalISO()
    useAppStore.setState({
      events: [
        { id: 'a', title: '早餐', dateISO: d, start: '08:00', end: '08:30', note: '' },
        { id: 'b', title: '開會', dateISO: d, start: '10:00', end: '11:00', note: '' },
        { id: 'c', title: '隨便', dateISO: d, start: '13:00', end: '14:00', note: '', icon: 'exercise' },
        { id: 'd', title: '整理思緒', dateISO: d, start: '15:00', end: '15:30', note: '' },
      ],
    })
    const { container } = renderPage()
    expect([...container.querySelectorAll('[data-icon]')].map((n) => n.getAttribute('data-icon'))).toEqual(['meal', 'work', 'exercise', 'default'])
  })

  it('圖示選擇器是單行智慧膠囊列：舊資料存的內建圖示照常顯示並標示已選，選回自動就清掉', async () => {
    const d = toLocalISO()
    useAppStore.setState({ events: [{ id: 'a', title: '早餐', dateISO: d, start: '08:00', end: '08:30', note: '', icon: 'exercise' }] })
    const { container } = renderPage()
    expect(container.querySelector('[data-icon]')).toHaveAttribute('data-icon', 'exercise')
    fireEvent.click(screen.getByText('早餐'))
    const dialog = await screen.findByRole('dialog')
    const icons = within(dialog).getByRole('radiogroup', { name: '圖示' })
    // 自動（依標題配到用餐）＋ 3 顆智慧候選（用餐、飲料、運動）＋ 無圖示；收合時不顯示自訂輸入框
    expect(within(icons).getAllByRole('radio').map((r) => r.getAttribute('aria-label') ?? r.textContent)).toEqual(['自動（用餐）', '用餐', '飲料', '運動', '無圖示'])
    expect(within(icons).getByRole('radio', { name: '運動' })).toHaveAttribute('aria-checked', 'true')
    expect(within(dialog).queryByLabelText('自訂 Emoji 或圖示名稱')).toBeNull()
    fireEvent.click(within(icons).getByRole('radio', { name: '自動（用餐）' }))
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().events[0].icon).toBeUndefined()
    // 自動依關鍵字配內建圖示：早餐 → 用餐
    expect(container.querySelector('[data-icon]')).toHaveAttribute('data-icon', 'meal')
  })
  it('時間軸不套用行程的卡片背景色與文字顏色，維持固定的柔和樣式', () => {
    const d = toLocalISO()
    useAppStore.setState({ events: [{ id: 'c', title: '看展', dateISO: d, start: '10:00', end: '11:00', note: '', bgColor: '#244e70', titleColor: '#fff4e8' }] })
    renderPage()
    const title = screen.getByRole('heading', { level: 3, name: '看展' })
    const card = title.closest('button')!
    expect(card).toHaveStyle({ background: '#f1f5f1' })
    expect(card.style.color).toBe('')
    expect(card).not.toHaveAttribute('data-picked')
    expect(title.style.color).toBe('')
  })
  it('時間軸與節奏都用 24 小時制，不顯示 AM／PM', () => {
    const d = toLocalISO()
    useAppStore.setState({ events: [{ id: 'n', title: '晚上散步', dateISO: d, start: '21:00', end: '21:45', note: '' }] })
    renderPage()
    expect(screen.getByText('21:00', { selector: 'time' })).toBeInTheDocument()
    expect(screen.getByText(/21:00–21:45/)).toBeInTheDocument()
    expect(screen.getAllByText(/07:00/).length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toMatch(/AM|PM|上午|下午/)
  })
  it('時間軸不顯示批次新增自動加上的「批次建立」，自己寫的備註照常顯示', () => {
    const d = toLocalISO()
    useAppStore.setState({
      events: [
        { id: 'b1', title: '上班', dateISO: d, start: '09:00', end: '17:00', note: '批次建立' },
        { id: 'b2', title: '値班', dateISO: d, start: '18:00', end: '19:00', note: 'Added in bulk' },
        { id: 'n', title: '看牙醫', dateISO: d, start: '20:00', end: '20:30', note: '帶健保卡' },
      ],
    })
    renderPage()
    expect(document.body.textContent).not.toMatch(/批次建立|Added in bulk/)
    expect(screen.getByText(/帶健保卡/)).toBeInTheDocument()
    // 今天頁沒有批次新增的入口，資料也不變
    expect(screen.queryByText('批次新增')).not.toBeInTheDocument()
    expect(useAppStore.getState().events[0]!.note).toBe('批次建立')
    fireEvent.click(screen.getByRole('button', { name: '一週' }))
    expect(document.body.textContent).not.toMatch(/批次建立/)
  })

  it('展開「更多圖示」後直接輸入 Emoji 會存進資料；選「無圖示」就不顯示圖示', async () => {
    renderPage()
    fireEvent.click(screen.getByText('＋ 新增行程'))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/要做什麼/), { target: { value: '小聚' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '更多圖示' }))
    fireEvent.change(within(dialog).getByLabelText('自訂 Emoji 或圖示名稱'), { target: { value: '🎉' } })
    fireEvent.click(within(dialog).getByText('儲存'))
    expect(useAppStore.getState().events[0]).toMatchObject({ title: '小聚', icon: '🎉' })

    fireEvent.click(screen.getByText('小聚'))
    const edit = await screen.findByRole('dialog')
    // 收合狀態也看得到已選的自訂 Emoji 膠囊
    expect(within(edit).getByRole('radio', { name: '自訂圖示：🎉' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(within(edit).getByRole('radio', { name: '無圖示' }))
    expect(within(edit).queryByRole('radio', { name: '自訂圖示：🎉' })).toBeNull()
    fireEvent.click(within(edit).getByText('儲存'))
    expect(useAppStore.getState().events[0].icon).toBe('none')
  })
  it('字級：大字問候、15px 鼓勵文字（手機 14px）、20px 摘要數字、17px 卡片標題；日期、按鈕、檢視切換與小連結 14px', () => {
    useAppStore.setState({ events: [{ id: 'x', title: '散步', dateISO: toLocalISO(), start: '18:00', end: '18:30', note: '' }] })
    renderPage()
    const t14 = 'text-[length:calc(14px*var(--fs))]'
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass('text-[length:calc(30px*var(--fs))]', 'min-[1280px]:text-[length:calc(36px*var(--fs))]')
    expect(screen.getByRole('heading', { name: '慢慢來，一切都會剛剛好。' }).parentElement).toHaveClass('min-[681px]:text-[length:calc(15px*var(--fs))]')
    for (const name of ['今天的時間軸', '順手完成']) expect(screen.getByRole('heading', { level: 2, name })).toHaveClass('text-[length:calc(17px*var(--fs))]')
    expect(screen.getByRole('group', { name: '切換日期' })).toHaveClass(t14)
    // 橫幅不放「查看月曆」：手機從底部導覽列、平板以上從側邊欄進入行事曆
    expect(screen.queryByRole('link', { name: /查看月曆/ })).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: '＋ 新增行程' })[0]).toHaveClass(t14, 'whitespace-nowrap')
    // 摘要數字清楚但不過度強調（20px、中等字重），說明文字在下方
    const stat = screen.getByText('個行程').closest('li')!
    expect(stat.querySelector('b')).toHaveClass('text-[length:calc(20px*var(--fs))]', 'font-medium')
    for (const b of within(screen.getByRole('group', { name: '檢視範圍' })).getAllByRole('button')) expect(b).toHaveClass(t14)
    for (const name of ['查看完整日程 →', '全部 →']) expect(screen.getByRole('link', { name })).toHaveClass(t14)
    expect(screen.getByRole('button', { name: '＋ 新增緩緩' })).toHaveClass(t14)
    // 時間軸底部的新增入口跟上方「＋ 新增行程」功能相同，文字也一致
    expect(screen.queryByRole('button', { name: '＋ 加一個行程' })).toBeNull()
    expect(screen.getAllByRole('button', { name: '＋ 新增行程' }).some((b) => b.classList.contains(t14))).toBe(true)
  })

  it('卡片順序：節奏整合進橫幅，右欄第一張是順手完成；1280px 以上時間軸在左欄', () => {
    renderPage()
    expect(screen.queryByRole('heading', { name: '今天的節奏' })).toBeNull()
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent).filter((x) => ['今天的時間軸', '順手完成'].includes(x ?? ''))
    expect(titles).toEqual(['今天的時間軸', '順手完成'])
    const timeline = screen.getByRole('heading', { name: '今天的時間軸' }).closest('section')!
    expect(timeline).toHaveClass('min-[1280px]:col-[1]', 'min-[1280px]:row-[1]')
    // 橫幅裡有起床到就寢的範圍、細進度條與「調整」
    const hero = document.querySelector('[data-page-head]') as HTMLElement
    expect(within(hero).getByText('起床到就寢')).toBeInTheDocument()
    expect(within(hero).getByRole('meter')).toBeInTheDocument()
    expect(within(hero).getByRole('button', { name: '調整起床與就寢時間' })).toBeInTheDocument()
  })

  it('點橫幅的「自由時間」開啟作息設定', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /自由時間 16 小時/ }))
    expect(await screen.findByRole('dialog', { name: '調整今天的節奏' })).toBeInTheDocument()
  })

  it('沒有結束時間或 15 分鐘以內的短行程，小節點也顯示行程本身的圓形圖示', () => {
    const d = toLocalISO()
    useAppStore.setState({
      events: [
        { id: 'w', title: '上班日起床', dateISO: d, start: '07:00', end: '', note: '' },
        { id: 'n', title: '上班日午休', dateISO: d, start: '12:00', end: '12:10', note: '' },
        { id: 'x', title: '午休結束', dateISO: d, start: '13:00', end: '', note: '', icon: '🔔' },
        { id: 'z', title: '吃藥', dateISO: d, start: '20:00', end: '', note: '', icon: 'none' },
        { id: 'g', title: '整理思緒', dateISO: d, start: '21:00', end: '', note: '' },
      ],
    })
    renderPage()
    const badge = (title: string) => screen.getByText(title).closest('[data-today-milestone]')!.querySelector('[data-icon]')
    expect(badge('上班日起床')).toHaveAttribute('data-icon', 'wake')
    expect(badge('上班日午休')).toHaveAttribute('data-icon', 'sleep')
    expect(badge('午休結束')).toHaveAttribute('data-icon', 'emoji')
    expect(badge('午休結束')).toHaveTextContent('🔔')
    // 明確選「無圖示」維持空白節點；沒有關鍵字的回到通用預設圖示
    expect(badge('吃藥')).toHaveAttribute('data-icon', 'none')
    expect(badge('整理思緒')).toHaveAttribute('data-icon', 'default')
  })

  it('整天行程膠囊帶出行程的小圖示', () => {
    const d = toLocalISO()
    useAppStore.setState({ events: [{ id: 'all', title: '媽媽生日', dateISO: d, start: '', end: '', note: '' }] })
    renderPage()
    const pills = screen.getByRole('list', { name: '整天行程' })
    expect(pills.querySelector('[data-icon-name="celebrate"]')).not.toBeNull()
  })

  it('整天行程變成標題下方的膠囊，點了可以編輯；15 分鐘以內的行程畫成單行小節點', async () => {
    const d = toLocalISO()
    useAppStore.setState({
      events: [
        { id: 'all', title: '媽媽生日', dateISO: d, start: '', end: '', note: '' },
        { id: 'pill', title: '吃藥', dateISO: d, start: '08:00', end: '08:10', note: '' },
        { id: 'meet', title: '開會', dateISO: d, start: '10:00', end: '11:00', note: '' },
      ],
    })
    renderPage()
    const pills = screen.getByRole('list', { name: '整天行程' })
    expect(within(pills).getByText('媽媽生日')).toBeInTheDocument()
    expect(screen.getByText('吃藥').closest('[data-today-milestone]')).not.toBeNull()
    expect(screen.getByText('開會').closest('[data-today-milestone]')).toBeNull()
    fireEvent.click(within(pills).getByRole('button', { name: /媽媽生日/ }))
    expect(await screen.findByRole('dialog', { name: '編輯行程' })).toBeInTheDocument()
  })

  describe('平日固定上班時段', () => {
    // 2026-12-07 是星期一
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-12-07T06:30:00'))
    })
    afterEach(() => vi.useRealTimers())

    it('時間軸顯示淡色上班區段，上班時間不算自由時間、也不標成空檔', () => {
      useAppStore.setState((s) => ({
        settings: { ...s.settings, workHours: { start: '09:00', end: '18:00' } },
        events: [
          { id: 'a', title: '早餐', dateISO: '2026-12-07', start: '07:30', end: '08:00', note: '' },
          { id: 'b', title: '午會', dateISO: '2026-12-07', start: '12:00', end: '13:00', note: '' },
          { id: 'c', title: '晚餐', dateISO: '2026-12-07', start: '19:00', end: '20:00', note: '' },
        ],
      }))
      renderPage()
      expect(document.querySelector('[data-today-work]')).toHaveTextContent('上班時段')
      // 07:00–23:00 共 16 小時：早餐 0.5 + 上班 9（午會在上班時間內只算一次）+ 晚餐 1 = 10.5
      expect(screen.getByText('已安排 10.5 小時')).toBeInTheDocument()
      expect(screen.getByText('還有 5.5 小時空檔')).toBeInTheDocument()
      expect(document.querySelector('[data-today-work-end]')).toHaveTextContent('下班')
      // 早餐到上班之間 1 小時、下班到晚餐 1 小時算空檔（標在下班節點下方）；午會前後都在上班時間內，不算
      expect(screen.getAllByText(/留給自己的空檔/).map((x) => x.textContent)).toEqual(['留給自己的空檔 · 1h', '留給自己的空檔 · 1h'])
      expect(document.querySelector('[data-today-work-end]')).toHaveTextContent('留給自己的空檔 · 1h')
      expect(screen.getByText('午會').closest('li')).not.toHaveTextContent('留給自己的空檔')
    })

    it('在作息設定開啟或關閉自訂固定時段，舊的上班時段會轉成第 1 組', async () => {
      useAppStore.setState({ events: [{ id: 'x', title: '晚餐', dateISO: '2026-12-07', start: '19:00', end: '20:00', note: '' }] })
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: '調整起床與就寢時間' }))
      const dialog = await screen.findByRole('dialog', { name: '調整今天的節奏' })
      const groups = within(dialog).getAllByRole('group', { name: /第 \d 組/ })
      expect(groups).toHaveLength(3)
      fireEvent.click(within(groups[0]).getByLabelText('啟用'))
      fireEvent.change(within(groups[0]).getByLabelText('第 1 組名稱'), { target: { value: '上班' } })
      fireEvent.change(within(groups[0]).getByLabelText('開始 小時'), { target: { value: '08' } })
      fireEvent.click(within(dialog).getByText('儲存'))
      const saved = useAppStore.getState().settings
      expect(saved.workHours).toBeUndefined()
      expect(saved.busyPeriods).toEqual([expect.objectContaining({ name: '上班', enabled: true, days: [1, 2, 3, 4, 5], start: '08:00', end: '18:00' })])
      expect(screen.getByText('還有 5 小時空檔')).toBeInTheDocument()
      expect(document.querySelector('[data-today-work]')).toHaveTextContent('上班')
      expect(document.querySelector('[data-today-work-end]')).toHaveTextContent('上班結束')

      fireEvent.click(screen.getByRole('button', { name: '調整起床與就寢時間' }))
      const again = await screen.findByRole('dialog', { name: '調整今天的節奏' })
      fireEvent.click(within(within(again).getAllByRole('group', { name: /第 \d 組/ })[0]).getByLabelText('啟用'))
      fireEvent.click(within(again).getByText('儲存'))
      // 關閉後保留名稱與設定，下次可以直接打開；今天不再扣掉這段時間
      expect(useAppStore.getState().settings.busyPeriods).toEqual([expect.objectContaining({ name: '上班', enabled: false })])
      expect(document.querySelector('[data-today-work]')).toBeNull()
    })

    it('自訂名稱與星期：只在選到的星期生效', async () => {
      useAppStore.setState({ events: [{ id: 'x', title: '晚餐', dateISO: '2026-12-07', start: '19:00', end: '20:00', note: '' }] })
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: '調整起床與就寢時間' }))
      const dialog = await screen.findByRole('dialog', { name: '調整今天的節奏' })
      const second = within(dialog).getAllByRole('group', { name: /第 \d 組/ })[1]
      fireEvent.click(within(second).getByLabelText('啟用'))
      fireEvent.change(within(second).getByLabelText('第 2 組名稱'), { target: { value: '暑假' } })
      // 第 2 組預設沒選星期，沒選就不能儲存
      fireEvent.click(within(dialog).getByText('儲存'))
      expect(within(dialog).getByRole('alert')).toHaveTextContent('「暑假」請至少選擇一天')
      const days = within(second).getByRole('group', { name: '「暑假」生效的星期' })
      fireEvent.click(within(days).getByRole('button', { name: '週一' }))
      fireEvent.click(within(days).getByRole('button', { name: '週六' }))
      fireEvent.click(within(dialog).getByText('儲存'))
      expect(useAppStore.getState().settings.busyPeriods).toEqual([expect.objectContaining({ name: '暑假', days: [1, 6] })])
      // 今天（星期一）生效
      expect(document.querySelector('[data-today-work]')).toHaveTextContent('暑假')
    })

    it('組別可以設定自己的起床與就寢時間，今天頁改用組別的作息計算', async () => {
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: '調整起床與就寢時間' }))
      const dialog = await screen.findByRole('dialog', { name: '調整今天的節奏' })
      const third = within(dialog).getAllByRole('group', { name: /第 \d 組/ })[2]
      fireEvent.click(within(third).getByLabelText('啟用'))
      fireEvent.change(within(third).getByLabelText('第 3 組名稱'), { target: { value: '寒假' } })
      fireEvent.click(within(within(third).getByRole('group', { name: '「寒假」生效的星期' })).getByRole('button', { name: '週一' }))
      // 不要忙碌時段、只改作息
      fireEvent.click(within(third).getByLabelText('這幾天有固定忙碌時段'))
      fireEvent.click(within(dialog).getByText('儲存'))
      expect(within(dialog).getByRole('alert')).toHaveTextContent('「寒假」請至少設定忙碌時段或起床與就寢時間其中一項')
      fireEvent.click(within(third).getByLabelText('這幾天用自己的起床與就寢時間'))
      fireEvent.change(within(third).getByLabelText('起床 小時'), { target: { value: '09' } })
      fireEvent.click(within(dialog).getByText('儲存'))
      expect(useAppStore.getState().settings.busyPeriods).toEqual([
        { id: expect.any(String), name: '寒假', enabled: true, days: [1], wake: '09:00', sleep: '23:00' },
      ])
      // 今天（星期一）06:30 還沒起床：09:00–23:00 共 14 小時，並標出套用的組別
      expect(screen.getByText('09:00 – 23:00（寒假）')).toBeInTheDocument()
      expect(screen.getByText('還有 14 小時空檔')).toBeInTheDocument()
    })

    it('開始和結束時間相同時不能儲存', async () => {
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: '調整起床與就寢時間' }))
      const dialog = await screen.findByRole('dialog', { name: '調整今天的節奏' })
      const first = within(dialog).getAllByRole('group', { name: /第 \d 組/ })[0]
      fireEvent.click(within(first).getByLabelText('啟用'))
      fireEvent.change(within(first).getByLabelText('開始 小時'), { target: { value: '18' } })
      fireEvent.click(within(dialog).getByText('儲存'))
      expect(within(dialog).getByRole('alert')).toHaveTextContent('「第 1 組」的開始和結束時間不能相同')
      expect(useAppStore.getState().settings.busyPeriods).toBeUndefined()
    })

    it('結束早於開始（大夜班 22:00–06:00）：提示會跨過午夜，可以儲存', async () => {
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: '調整起床與就寢時間' }))
      const dialog = await screen.findByRole('dialog', { name: '調整今天的節奏' })
      const first = within(dialog).getAllByRole('group', { name: /第 \d 組/ })[0]
      fireEvent.click(within(first).getByLabelText('啟用'))
      fireEvent.change(within(first).getByLabelText('開始 小時'), { target: { value: '22' } })
      fireEvent.change(within(first).getByLabelText('結束 小時'), { target: { value: '06' } })
      expect(within(first).getByText('結束時間早於開始時間：會跨過午夜，延續到隔天')).toBeInTheDocument()
      fireEvent.click(within(dialog).getByText('儲存'))
      expect(useAppStore.getState().settings.busyPeriods?.[0]).toMatchObject({ start: '22:00', end: '06:00' })
    })
  })
})

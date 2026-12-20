import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import { emptyAppData } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { PlacesPage } from './PlacesPage'

describe('PlacesPage', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })
  afterEach(() => vi.unstubAllGlobals())

  it('頂部：搜尋框在「最愛地點」標題右側，「＋ 新增地點」在最右邊', () => {
    render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    const head = screen.getByRole('heading', { level: 1, name: '最愛地點' }).closest('[data-page-head]')!
    const search = within(head as HTMLElement).getByRole('textbox', { name: /搜尋地點名稱/ })
    expect(search.closest('[data-page-head-aside]')).not.toBeNull()
    expect(within(head as HTMLElement).getByRole('button', { name: '＋ 新增地點' })).toBeInTheDocument()
  })

  it('搜尋地點後自動帶入資訊並儲存', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          places: [
            {
              displayName: { text: '小日子手沖咖啡' },
              formattedAddress: '台中市西屯區逢甲路',
              types: ['cafe'],
              regularOpeningHours: { weekdayDescriptions: ['星期一: 休息', '星期二: 10:00–18:00'] },
              rating: 4.6,
              userRatingCount: 120,
            },
          ],
        }),
      ),
    )
    render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增地點' }))
    fireEvent.change(screen.getByLabelText(/^搜尋地點（/), { target: { value: '小日子' } })
    fireEvent.click(screen.getByText('搜尋'))
    await waitFor(() => expect(screen.getByLabelText('地點名稱')).toHaveValue('小日子手沖咖啡'))
    expect(within(screen.getByRole('dialog')).getByLabelText('分類')).toHaveTextContent('咖啡')
    expect(screen.getByLabelText('營業時間與公休')).toHaveValue('公休時間：星期一\n星期一: 休息\n星期二: 10:00–18:00')
    fireEvent.click(screen.getByText('儲存'))
    expect(useAppStore.getState().places[0]).toMatchObject({ name: '小日子手沖咖啡', cat: 'cafe', note: 'Google 評價：4.6 顆星（120 則評論）' })
  })

  it('新增已經收藏過的地點：按儲存先跳確認視窗，可返回、改編輯舊卡片或仍要新增', () => {
    useAppStore.setState({ places: [{ id: 'old', name: '春水堂 創始店（四維店）', cat: 'restaurant', address: '台中市西區四維街30號', hours: '', note: '', url: '' }] })
    render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    const addDuplicate = () => {
      fireEvent.click(screen.getByRole('button', { name: '＋ 新增地點' }))
      fireEvent.change(screen.getByLabelText('地點名稱'), { target: { value: '春水堂 創始店（四維店）' } })
      fireEvent.click(screen.getByText('儲存'))
    }

    // 返回修改：不存，回到表單
    addDuplicate()
    const confirm = () => screen.getByRole('dialog', { name: '這個地點已經收藏過了' })
    expect(within(confirm()).getByText('最愛地點裡已經有「春水堂 創始店（四維店）」（餐廳），要再新增一筆嗎？')).toBeInTheDocument()
    fireEvent.click(within(confirm()).getByRole('button', { name: '返回修改' }))
    expect(screen.queryByRole('dialog', { name: '這個地點已經收藏過了' })).toBeNull()
    expect(useAppStore.getState().places).toHaveLength(1)

    // 直接編輯舊卡片：切換成編輯原本那筆，不新增
    fireEvent.click(screen.getByText('儲存'))
    fireEvent.click(within(confirm()).getByRole('button', { name: '直接編輯舊卡片' }))
    expect(screen.getByRole('dialog', { name: '編輯地點' })).toBeInTheDocument()
    expect(useAppStore.getState().places).toHaveLength(1)
    fireEvent.click(screen.getByText('取消'))

    // 仍要新增：存成第二筆
    addDuplicate()
    fireEvent.click(within(confirm()).getByRole('button', { name: '仍要新增' }))
    expect(useAppStore.getState().places).toHaveLength(2)
  })

  it('新增不重複的地點：直接儲存，不跳確認視窗', () => {
    useAppStore.setState({ places: [{ id: 'old', name: '春水堂', cat: 'restaurant', address: '', hours: '', note: '', url: '' }] })
    render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增地點' }))
    fireEvent.change(screen.getByLabelText('地點名稱'), { target: { value: '東市羊肉' } })
    fireEvent.click(screen.getByText('儲存'))
    expect(screen.queryByRole('dialog', { name: '這個地點已經收藏過了' })).toBeNull()
    expect(useAppStore.getState().places).toHaveLength(2)
  })

  it('搜尋額度用完（429）：顯示明天再試或手動填寫的說明', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Quota exceeded for quota metric' }, { status: 429 })))
    render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增地點' }))
    fireEvent.change(screen.getByLabelText(/^搜尋地點（/), { target: { value: '小日子' } })
    fireEvent.click(screen.getByText('搜尋'))
    expect(await screen.findByText('今天的地點搜尋次數已經用完了，明天再試，或先手動填寫')).toBeInTheDocument()
  })

  it('每分鐘次數被擋（429）：請使用者等一分鐘再試，不叫他明天再試', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'rate_limited' }, { status: 429 })))
    render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增地點' }))
    fireEvent.change(screen.getByLabelText(/^搜尋地點（/), { target: { value: '小日子' } })
    fireEvent.click(screen.getByText('搜尋'))
    expect(await screen.findByText('搜尋得有點快，等一分鐘再試，或先手動填寫')).toBeInTheDocument()
  })

  it('看不出是哪種上限（429）：用不指定時間的說法', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 429 })))
    render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增地點' }))
    fireEvent.change(screen.getByLabelText(/^搜尋地點（/), { target: { value: '小日子' } })
    fireEvent.click(screen.getByText('搜尋'))
    expect(await screen.findByText('地點搜尋暫時達到使用上限，請稍後再試，或先手動填寫')).toBeInTheDocument()
  })

  it('伺服器回傳的錯誤文字剛好是物件原型屬性名稱時，仍顯示通用訊息', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'constructor' }, { status: 500 })))
    render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增地點' }))
    fireEvent.change(screen.getByLabelText(/^搜尋地點（/), { target: { value: '小日子' } })
    fireEvent.click(screen.getByText('搜尋'))
    expect(await screen.findByText('搜尋服務連線失敗，可以手動填寫')).toBeInTheDocument()
  })

  it('搜尋服務出錯：顯示翻譯好的通用訊息，不直接顯示伺服器回傳的英文原文', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'API key not valid' }, { status: 500 })))
    render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增地點' }))
    fireEvent.change(screen.getByLabelText(/^搜尋地點（/), { target: { value: '小日子' } })
    fireEvent.click(screen.getByText('搜尋'))
    expect(await screen.findByText('搜尋服務連線失敗，可以手動填寫')).toBeInTheDocument()
    expect(screen.queryByText('API key not valid')).toBeNull()
  })

  it('分類篩選', () => {
    useAppStore.setState({
      places: [
        { id: '1', name: 'A 咖啡', cat: 'cafe', address: '', hours: '', note: '', url: '' },
        { id: '2', name: 'B 公園', cat: 'park', address: '', hours: '', note: '', url: '' },
      ],
    })
    render(<MemoryRouter><PlacesPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('radio', { name: '公園' }))
    expect(screen.queryByText('A 咖啡')).not.toBeInTheDocument()
    expect(screen.getByText('B 公園')).toBeInTheDocument()
  })

  it('深色模式：地點卡片的分類圖示框維持原始粉彩色碼，線色套用 --icon-sticker-ink 不被壓暗染色', () => {
    document.documentElement.dataset.theme = 'dark'
    try {
      useAppStore.setState({ places: [{ id: 'p1', name: '小日子手沖咖啡', cat: 'cafe', address: '', hours: '', note: '', url: '' }] })
      render(<MemoryRouter><PlacesPage /></MemoryRouter>)
      const card = screen.getByText('小日子手沖咖啡').closest('li')!
      const frame = card.querySelector('[data-icon-name="cafe"]')!.parentElement as HTMLElement
      // jsdom 會把行內樣式的 hex（#f6e7d8）轉成 rgb()
      expect(frame.style.background).toBe('rgb(246, 231, 216)')
      expect(frame.className).toContain('text-[color:var(--icon-sticker-ink)]')
      expect(frame.className).not.toContain('--hc-text-')
    } finally {
      delete document.documentElement.dataset.theme
    }
  })
})

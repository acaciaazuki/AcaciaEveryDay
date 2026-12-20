import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseGoogleMapsInput } from '../core/places'
import { emptyAppData } from '../core/schema'
import i18n from '../i18n'
import { useAppStore } from '../store/useAppStore'
import { PlacesPage } from './PlacesPage'
import { SettingsPage } from './SettingsPage'

describe('最愛地點：本機解析 Google Maps 網址與線上搜尋隱私開關', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useAppStore.setState(emptyAppData())
  })
  afterEach(() => vi.unstubAllGlobals())

  it('parseGoogleMapsInput：純本機解析完整 Google Maps 網址、查詢網址、手機分享文字、短網址與純座標', () => {
    // 完整 Google Maps 地標網址：優先取精確地標座標 !3d!4d 並拆出店名
    const full = parseGoogleMapsInput(
      'https://www.google.com/maps/place/%E6%98%A5%E6%B0%B4%E5%A0%82+%E5%89%B5%E5%A7%8B%E5%BA%97/@24.1400,120.6600,15z/data=!3m1!4b1!4m6!3m5!1s0x1:0x2!8m2!3d24.1489!4d120.6645',
    )
    expect(full).toEqual({
      kind: 'parsed',
      name: '春水堂 創始店',
      coords: { lat: 24.1489, lng: 120.6645 },
      url: 'https://www.google.com/maps/place/%E6%98%A5%E6%B0%B4%E5%A0%82+%E5%89%B5%E5%A7%8B%E5%BA%97/@24.1400,120.6600,15z/data=!3m1!4b1!4m6!3m5!1s0x1:0x2!8m2!3d24.1489!4d120.6645',
    })

    // 查詢參數網址
    expect(parseGoogleMapsInput('https://www.google.com/maps/search/?api=1&query=%E7%A7%8B%E7%B4%85%E8%B0%B7%E5%85%AC%E5%9C%92')).toMatchObject({
      kind: 'parsed',
      name: '秋紅谷公園',
    })

    // 手機 Google Maps App「分享 → 複製」（前綴店名＋短網址）
    expect(parseGoogleMapsInput('路易莎咖啡 台中店\nhttps://maps.app.goo.gl/AbCdEf123')).toEqual({
      kind: 'parsed',
      name: '路易莎咖啡 台中店',
      url: 'https://maps.app.goo.gl/AbCdEf123',
    })

    // 純短網址：回傳 shortUrl，不當成搜尋關鍵字外送
    expect(parseGoogleMapsInput('https://maps.app.goo.gl/AbCdEf123')).toEqual({
      kind: 'shortUrl',
      url: 'https://maps.app.goo.gl/AbCdEf123',
    })

    // 純經緯度座標
    expect(parseGoogleMapsInput('25.0330, 121.5654')).toEqual({
      kind: 'parsed',
      coords: { lat: 25.033, lng: 121.5654 },
    })

    // 一般關鍵字回傳 null（交由線上搜尋或純本機提示）
    expect(parseGoogleMapsInput('小日子手沖咖啡')).toBeNull()
  })

  it('貼上 Google Maps 網址按搜尋：零 fetch 呼叫，直接在本機帶入店名、分類、座標與地圖連結', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    render(
      <MemoryRouter>
        <PlacesPage />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增地點' }))
    expect(screen.getByTestId('place-search-privacy-hint')).toHaveTextContent('貼上 Google 地圖網址或直接填寫下方欄位則純本機處理、不連線')

    fireEvent.change(screen.getByLabelText(/^搜尋地點（/), {
      target: { value: 'https://www.google.com/maps/place/星巴克+典藏門市/@25.0335,121.5645,17z' },
    })
    fireEvent.click(screen.getByText('搜尋'))

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(screen.getByLabelText('地點名稱')).toHaveValue('星巴克 典藏門市')
    expect(screen.getByLabelText(/^座標/)).toHaveValue('25.0335, 121.5645')
    expect(screen.getByText('已在本機從地圖連結／座標帶入資訊（未連線外部服務）')).toBeInTheDocument()

    fireEvent.click(screen.getByText('儲存'))
    expect(useAppStore.getState().places[0]).toMatchObject({
      name: '星巴克 典藏門市',
      cat: 'cafe',
      lat: 25.0335,
      lng: 121.5645,
      url: 'https://www.google.com/maps/place/%E6%98%9F%E5%B7%B4%E5%85%8B+%E5%85%B8%E8%97%8F%E9%96%80%E5%B8%82/@25.0335,121.5645,17z',
    })
  })

  it('關閉線上搜尋開關：關鍵字不再發送任何網路請求，但貼上地圖網址仍可純本機解析；設定頁開關同步連動', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    const { unmount } = render(
      <MemoryRouter>
        <PlacesPage />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: '＋ 新增地點' }))
    const sw = screen.getByTestId('toggle-place-online-search')
    expect(sw).toHaveAttribute('aria-checked', 'true')

    // 關閉線上搜尋
    fireEvent.click(sw)
    expect(sw).toHaveAttribute('aria-checked', 'false')
    expect(useAppStore.getState().settings.placeSearchOnline).toBe(false)
    expect(screen.getByTestId('place-search-privacy-hint')).toHaveTextContent('已關閉線上搜尋')

    // 輸入一般關鍵字：不發送 fetch，顯示純本機提示
    const input = screen.getByLabelText('貼上 Google 地圖網址或座標（純本機解析）')
    fireEvent.change(input, { target: { value: '春水堂' } })
    fireEvent.click(screen.getByText('解析帶入'))
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(screen.getByText(/目前為純本機模式/)).toBeInTheDocument()

    // 貼上座標：依然可純本機帶入
    fireEvent.change(input, { target: { value: '24.1489, 120.6645' } })
    fireEvent.click(screen.getByText('解析帶入'))
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(screen.getByLabelText(/^座標/)).toHaveValue('24.1489, 120.6645')
    unmount()

    // 設定頁開關反映相同狀態並可重新開啟
    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>,
    )
    const settingsSwitch = screen.getByTestId('settings-place-online-search')
    expect(settingsSwitch).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(settingsSwitch)
    await waitFor(() => expect(useAppStore.getState().settings.placeSearchOnline).toBeUndefined())
    expect(settingsSwitch).toHaveAttribute('aria-checked', 'true')
  })
})

import 'fake-indexeddb/auto'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../i18n'
import { emptyAppData } from '../core/schema'
import { useAppStore } from '../store/useAppStore'
import { useConsentStore } from '../store/useConsentStore'
import { SettingsPage } from './SettingsPage'

/** 攔截下載：記下檔名與內容 */
function captureDownloads() {
  const files: { name: string; type: string; text: Promise<string> }[] = []
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    const b = blob as Blob
    files.push({ name: '', type: b.type, text: b.text() })
    return 'blob:x'
  })
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    files[files.length - 1]!.name = this.download
  })
  return files
}

describe('設定頁：匯出行事曆', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useConsentStore.setState({ status: 'accepted', record: null, pending: [] })
    useAppStore.setState({
      ...emptyAppData(),
      events: [
        { id: 'p1', title: '牙醫', dateISO: '2026-11-25', start: '14:00', end: '15:00', note: '' },
        { id: 'p2', title: '已刪除的', dateISO: '2026-11-26', start: '', end: '', note: '', deletedAt: Date.now() },
      ],
    })
  })
  afterEach(() => vi.restoreAllMocks())

  it('.ics：只包含我的行事曆，不含最近刪除；設定頁沒有共享空間匯出', async () => {
    const files = captureDownloads()
    render(<MemoryRouter><SettingsPage /></MemoryRouter>)
    expect(screen.queryByRole('button', { name: /匯出共享空間/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '匯出行事曆（.ics）' }))
    expect(files[0]!.name).toMatch(/^acacia-calendar-\d{4}-\d{2}-\d{2}\.ics$/)
    expect(files[0]!.type).toBe('text/calendar;charset=utf-8')
    const ics = (await files[0]!.text).replace(/\r\n /g, '')
    expect(ics).toContain('SUMMARY:牙醫')
    expect(ics).toContain('DTSTART:20261125T140000')
    expect(ics).not.toContain('已刪除的')
  })
})

describe('設定頁：匯入失敗的提示', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-TW')
    useConsentStore.setState({ status: 'accepted', record: null, pending: [] })
    useAppStore.setState({ ...emptyAppData(), diary: [{ date: '2026-12-24', text: '散步' }] })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  const pick = (accept: string, file: File) => {
    const { container } = render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>,
    )
    fireEvent.change(container.querySelector<HTMLInputElement>(`input[type=file][accept*="${accept}"]`)!, { target: { files: [file] } })
  }

  it('JSON 內容格式不對：用白話說明，不出現程式的英文訊息，原本的資料還在', async () => {
    pick('json', new File([JSON.stringify({ ...emptyAppData(), shopping: [{ id: 'a', title: '禮物', amt: 1, cat: 'gift' }] })], 'a.json', { type: 'application/json' }))
    const msg = await screen.findByText(/匯入失敗/)
    expect(msg).toHaveTextContent('匯入失敗，資料沒有變動。這個檔案的內容讀不懂，請選之前從 ACACIA 匯出的 JSON 檔。')
    expect(msg.textContent).not.toMatch(/invalid|expected|code/i)
    expect(useAppStore.getState().diary).toHaveLength(1)
  })

  it('選到不是行事曆的檔案：說明要選 .ics', async () => {
    pick('ics', new File(['hello'], 'a.ics', { type: 'text/calendar' }))
    expect(await screen.findByText(/匯入失敗/)).toHaveTextContent('請選副檔名是 .ics 的檔案')
  })
})

import { ImportGuardError, MAX_IMPORT_BYTES, MAX_LIST_ITEMS, readImportFile } from '../core/importGuard'
import { useEffect, useRef, useState } from 'react'
import { backupFileName, downloadJson, downloadText } from '../adapters/downloadJson'
import { csvFileName, expensesToCsv } from '../core/csv'
import { toLocalISO } from '../core/date'
import { buildIcs, icsFileName, parseIcs, personalIcsEvents } from '../core/ics'
import { Icon } from '../components/AcaciaIcons'
import { useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import { BackupPanel } from '../components/BackupPanel'
import { InstallAppCard } from '../components/InstallAppCard'
import { InvoiceImportDialog } from '../components/LazyDialogs'
import { ThemePicker } from '../components/ThemePicker'
import { BudgetSettingsPanel } from '../components/BudgetPicker'
import { CycleDayPicker } from '../components/CycleDayPicker'
import { useCycleStartDay } from '../hooks/useCycleStartDay'
import { Button } from '../components/Button'
import { DeleteDataPanel } from '../components/DeleteDataPanel'
import { NavOrderPanel } from '../components/NavOrderPanel'
import { PageHead } from '../components/PageHead'
import { BabySettingsPanel, PaySettingsPanel } from '../components/PayBabySettings'
import { SyncPanel } from '../components/SyncPanel'
import { LANGUAGES } from '../i18n'
import { currencyName, currencySymbol } from '../core/format'
import { CURRENCIES, FONT_SCALE, FONT_SIZES } from '../core/schema'
import { useCurrency } from '../hooks/useCurrency'
import { useAppStore } from '../store/useAppStore'

/** 畫面顯示用的大小上限（MB） */
const MAX_IMPORT_MB = MAX_IMPORT_BYTES / 1024 / 1024
/** 設定頁的分組，頁首的目錄依這個順序列出，點了捲到該組 */
const SETTINGS_GROUPS = ['appearance', 'money', 'features', 'data'] as const

export function SettingsPage() {
  const { t, i18n } = useTranslation()
  const importData = useAppStore((s) => s.importData)
  const exportData = useAppStore((s) => s.exportData)
  const addEvents = useAppStore((s) => s.addEvents)
  const fontSize = useAppStore((s) => s.settings.fontSize)
  const setFontSize = useAppStore((s) => s.setFontSize)
  const placeSearchOnline = useAppStore((s) => s.settings.placeSearchOnline !== false)
  const setPlaceSearchOnline = useAppStore((s) => s.setPlaceSearchOnline)
  const holidayBars = useAppStore((s) => s.settings.holidayBars !== false)
  const setHolidayBars = useAppStore((s) => s.setHolidayBars)
  const currency = useCurrency()
  const setCurrency = useAppStore((s) => s.setCurrency)
  const lng = i18n.resolvedLanguage ?? 'zh-TW'
  const cycleDay = useCycleStartDay()
  const setCycleStartDay = useAppStore((s) => s.setCycleStartDay)
  const fileRef = useRef<HTMLInputElement>(null)
  const icsFileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  const [invoiceOpen, setInvoiceOpen] = useState(false)
  const { hash } = useLocation()
  const navOrderRef = useRef<HTMLElement>(null)

  // 側邊欄「編輯排序」連到 /settings#nav-order，捲到排序區塊
  useEffect(() => {
    if (hash === '#nav-order') navOrderRef.current?.scrollIntoView?.({ block: 'start' })
    // 今天頁薪水、寶寶卡片的「設定」連到 /settings#pay、#baby
    else if (hash === '#pay' || hash === '#baby') document.getElementById(hash.slice(1))?.scrollIntoView?.({ block: 'start' })
  }, [hash])

  const download = () => downloadJson(exportData(), backupFileName())
  // 資料可攜：標準 .ics，其他行事曆 App 可以匯入（不含「最近刪除」）
  const downloadIcs = () => downloadText(buildIcs(personalIcsEvents(useAppStore.getState().events), { calendarName: t('app.name') }), icsFileName(), 'text/calendar;charset=utf-8')
  // 記帳報表匯出 CSV（含目前清單、未來各期預定款項與所有已歸檔週期，UTF-8 BOM 可直接用 Excel／Numbers 開啟）
  const downloadCsv = () => {
    const { shopping, archives, settings } = useAppStore.getState()
    const csv = expensesToCsv(
      shopping,
      archives,
      settings.currency,
      {
        period: t('settings.csv.period'),
        date: t('settings.csv.date'),
        time: t('settings.csv.time'),
        title: t('settings.csv.title'),
        category: t('settings.csv.category'),
        store: t('settings.csv.store'),
        quantity: t('settings.csv.quantity'),
        unitPrice: t('settings.csv.unitPrice'),
        amount: t('settings.csv.amount'),
        currency: t('settings.csv.currency'),
        done: t('settings.csv.done'),
        note: t('settings.csv.note'),
        categoryLabel: (e) => (e.cat === 'other' && e.customCat ? e.customCat : t(`expenseCat.${e.cat}`)),
        currentPeriodLabel: t('settings.csv.current'),
      },
      { todayISO: toLocalISO(new Date()), cycleStartDay: settings.cycleStartDay },
    )
    downloadText(csv, csvFileName(), 'text/csv;charset=utf-8')
  }

  const uploadIcs = async (file: File) => {
    if (file.size > MAX_IMPORT_BYTES) return setMsg(t('settings.importGuard.tooLarge', { max: MAX_IMPORT_MB }))
    try {
      const parsed = parseIcs(await file.text())
      if (parsed.length === 0) return setMsg(t('settings.importIcsEmpty'))
      addEvents(parsed)
      setMsg(t('settings.importIcsOk', { count: parsed.length }))
    } catch (e) {
      if (e instanceof ImportGuardError) return setMsg(t(`settings.importGuard.${e.code}`, { max: MAX_IMPORT_MB, items: MAX_LIST_ITEMS.toLocaleString() }))
      // 詳細原因是程式用的英文訊息，只留在 Console；畫面上講下一步怎麼做
      console.error(e)
      setMsg(t('settings.importIcsFail'))
    }
  }

  const upload = async (file: File) => {
    // 太大的檔案不讀內容、也不詢問，直接溫和提示（避免整個視窗卡住）
    if (file.size > MAX_IMPORT_BYTES) return setMsg(t('settings.importGuard.tooLarge', { max: MAX_IMPORT_MB }))
    if (!window.confirm(t('settings.importConfirm'))) return
    try {
      importData(await readImportFile(file))
      setMsg(t('settings.importOk'))
    } catch (e) {
      if (e instanceof ImportGuardError) return setMsg(t(`settings.importGuard.${e.code}`, { max: MAX_IMPORT_MB, items: MAX_LIST_ITEMS.toLocaleString() }))
      console.error(e)
      setMsg(t('settings.importFail'))
    }
  }

  return (
    <>
      <PageHead title={t('settings.title')} />
      <div className="grid max-w-[960px] grid-cols-[minmax(0,1fr)] gap-4">
        <nav aria-label={t('settings.groups.label')} data-settings-toc className="sticky top-0 z-[5] -mx-1 flex gap-2 overflow-x-auto bg-oat/95 px-1 py-2 backdrop-blur-sm">
          {SETTINGS_GROUPS.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => document.getElementById(`settings-${g}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })}
              className="shrink-0 rounded-full border border-line bg-paper px-3.5 py-1.5 text-xs font-medium text-muted hover:border-sage/45 hover:text-selected"
            >
              {t(`settings.groups.${g}`)}
            </button>
          ))}
        </nav>
        <section id="settings-appearance" aria-labelledby="settings-appearance-title" className="grid scroll-mt-14 gap-4 min-[1180px]:grid-cols-2">
          <h2 id="settings-appearance-title" className="col-span-full px-1 pt-3 text-[length:calc(11px*var(--fs))] font-bold tracking-[1.5px] text-muted uppercase">
            {t('settings.groups.appearance')}
          </h2>
          <section className="rounded-(--radius-card) border border-line bg-paper p-6 shadow-card">
            <h3 className="mb-3 font-bold">{t('settings.language')}</h3>
            <div role="radiogroup" aria-label={t('settings.language')} className="flex flex-wrap gap-1.5">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  role="radio"
                  aria-checked={i18n.resolvedLanguage === l.code}
                  className={`rounded-(--radius-control) border px-3 py-2 text-[length:calc(13px*var(--fs))] font-medium transition-colors ${i18n.resolvedLanguage === l.code ? 'border-sage bg-sage-light text-selected' : 'border-line bg-surface hover:border-sage/45 hover:bg-sage-light/40'}`}
                  onClick={() => void i18n.changeLanguage(l.code)}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </section>
          <ThemePicker />
          <section className="rounded-(--radius-card) border border-line bg-paper p-6 shadow-card">
            <h3 className="mb-1 font-bold">{t('settings.fontSize.title')}</h3>
            <p className="mb-3 text-xs text-muted">{t('settings.fontSize.help')}</p>
            <div role="radiogroup" aria-label={t('settings.fontSize.title')} className="grid grid-cols-2 gap-2 min-[520px]:grid-cols-4">
              {FONT_SIZES.map((size) => {
                const on = fontSize === size
                return (
                  <button
                    key={size}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setFontSize(size)}
                    className={`relative grid justify-items-center gap-1 rounded-(--radius-control) border px-2 py-3 transition ${on ? 'border-sage bg-sage-light text-selected' : 'border-line bg-surface hover:border-sage/45 hover:bg-sage-light/40'}`}
                  >
                    {on && (
                      <span aria-hidden className="absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full bg-sage text-[10px] leading-none text-on-sage">
                        <Icon name="check" className="size-[85%]" />
                      </span>
                    )}
                    <span aria-hidden className="font-bold" style={{ fontSize: `${16 * FONT_SCALE[size]}px` }}>
                      Aa
                    </span>
                    <span className="text-xs font-bold">{t(`settings.fontSize.${size}`)}</span>
                  </button>
                )
              })}
            </div>
          </section>
          {/* 安裝到電腦桌面放在外觀主題下方、字體大小右邊 */}
          <InstallAppCard />
          <section id="nav-order" ref={navOrderRef} className="scroll-mt-4 rounded-(--radius-card) border border-line bg-paper p-6 shadow-card min-[1180px]:col-span-2">
            <h3 className="mb-1 font-bold">{t('settings.navOrder.title')}</h3>
            <p className="mb-3 text-xs leading-relaxed text-muted">{t('settings.navOrder.help')}</p>
            <NavOrderPanel section="collect" title={t('nav.sectionCollect')} />
          </section>
        </section>
        <section id="settings-money" aria-labelledby="settings-money-title" className="grid scroll-mt-14 gap-4 min-[1180px]:grid-cols-2">
          <h2 id="settings-money-title" className="col-span-full px-1 pt-3 text-[length:calc(11px*var(--fs))] font-bold tracking-[1.5px] text-muted uppercase">
            {t('settings.groups.money')}
          </h2>
          <section className="rounded-(--radius-card) border border-line bg-paper p-6 shadow-card">
            <h3 className="mb-1 font-bold">{t('shopping.cycle.title')}</h3>
            <p className="mb-3 text-xs leading-relaxed text-muted">{t('shopping.cycle.settingsHelp')}</p>
            <CycleDayPicker value={cycleDay} onChange={setCycleStartDay} />
          </section>
          <section className="rounded-(--radius-card) border border-line bg-paper p-6 shadow-card min-[1180px]:col-span-2">
            <h3 className="mb-3 font-bold">{t('shopping.budgetConfig.title')}</h3>
            <BudgetSettingsPanel />
          </section>
          <section className="rounded-(--radius-card) border border-line bg-paper p-6 shadow-card">
            <h3 className="mb-1 font-bold">{t('settings.currency.title')}</h3>
            <p className="mb-3 text-xs leading-relaxed text-muted">{t('settings.currency.help')}</p>
            <div role="radiogroup" aria-label={t('settings.currency.title')} className="grid grid-cols-2 gap-2 min-[520px]:grid-cols-4">
              {CURRENCIES.map((code) => {
                const on = currency === code
                const name = currencyName(code, lng)
                return (
                  <button
                    key={code}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={`${code} ${name}`}
                    onClick={() => setCurrency(code)}
                    className={`relative grid justify-items-center gap-0.5 rounded-(--radius-control) border px-2 py-3 transition ${on ? 'border-sage bg-sage-light text-selected' : 'border-line bg-surface hover:border-sage/45 hover:bg-sage-light/40'}`}
                  >
                    {on && (
                      <span aria-hidden className="absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full bg-sage text-[10px] leading-none text-on-sage">
                        <Icon name="check" className="size-[85%]" />
                      </span>
                    )}
                    <span aria-hidden className="text-lg leading-tight font-extrabold">
                      {currencySymbol(code, lng)}
                    </span>
                    <span className="text-xs font-bold">{code}</span>
                    <span className="text-center text-[length:calc(11px*var(--fs))] leading-tight text-muted">{name}</span>
                  </button>
                )
              })}
            </div>
          </section>
        </section>
        <section id="settings-features" aria-labelledby="settings-features-title" className="grid scroll-mt-14 gap-4 min-[1180px]:grid-cols-2">
          <h2 id="settings-features-title" className="col-span-full px-1 pt-3 text-[length:calc(11px*var(--fs))] font-bold tracking-[1.5px] text-muted uppercase">
            {t('settings.groups.features')}
          </h2>
          <section className="rounded-(--radius-card) border border-line bg-paper p-6 shadow-card min-[1180px]:col-span-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="mb-1 flex items-center gap-1.5 font-bold">
                  <Icon name="vacation" /> {t('calendar.holidayBars.title')}
                </h3>
                <p className="text-xs leading-relaxed text-muted">{t('calendar.holidayBars.help')}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={holidayBars}
                aria-label={t('calendar.holidayBars.toggleLabel')}
                data-testid="settings-holiday-bars"
                onClick={() => setHolidayBars(!holidayBars)}
                className={`tap-target relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors ${holidayBars ? 'bg-sage' : 'bg-[color:var(--hc-bg-d5ddd9)]'}`}
              >
                <span aria-hidden className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform ${holidayBars ? 'translate-x-5' : ''}`} />
              </button>
            </div>
          </section>
          <section className="rounded-(--radius-card) border border-line bg-paper p-6 shadow-card min-[1180px]:col-span-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="mb-1 flex items-center gap-1.5 font-bold">
                  <Icon name="pin" /> {t('places.settings.title')}
                </h3>
                <p className="text-xs leading-relaxed text-muted">{t('places.settings.help')}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={placeSearchOnline}
                aria-label={t('places.settings.toggleLabel')}
                data-testid="settings-place-online-search"
                onClick={() => setPlaceSearchOnline(!placeSearchOnline)}
                className={`tap-target relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors ${placeSearchOnline ? 'bg-sage' : 'bg-[color:var(--hc-bg-d5ddd9)]'}`}
              >
                <span aria-hidden className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform ${placeSearchOnline ? 'translate-x-5' : ''}`} />
              </button>
            </div>
          </section>
          <PaySettingsPanel />
          <BabySettingsPanel />
        </section>
        <section id="settings-data" aria-labelledby="settings-data-title" className="grid scroll-mt-14 gap-4 min-[1180px]:grid-cols-2">
          <h2 id="settings-data-title" className="col-span-full px-1 pt-3 text-[length:calc(11px*var(--fs))] font-bold tracking-[1.5px] text-muted uppercase">
            {t('settings.groups.data')}
          </h2>
          <section className="rounded-(--radius-card) border border-line bg-paper p-6 shadow-card">
            <h3 className="mb-3 font-bold">{t('sync.title')}</h3>
            <SyncPanel showHelp />
          </section>
          <section className="rounded-(--radius-card) border border-line bg-paper p-6 shadow-card">
            <h3 className="mb-2 font-bold">{t('settings.data')}</h3>
            <p className="mb-2 text-xs leading-relaxed text-muted">{t('settings.dataHelp')}</p>
            <p className="mb-4 text-xs leading-relaxed text-muted">{t('settings.exportHelp')}</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={download}>{t('settings.export')}</Button>
              <Button variant="ghost" onClick={downloadIcs}>
                {t('settings.exportIcs')}
              </Button>
              <Button variant="ghost" onClick={downloadCsv}>
                {t('settings.exportCsv')}
              </Button>
              <Button variant="ghost" onClick={() => fileRef.current?.click()}>
                {t('settings.import')}
              </Button>
              <Button variant="ghost" onClick={() => icsFileRef.current?.click()}>
                {t('settings.importIcs')}
              </Button>
              <Button variant="ghost" onClick={() => setInvoiceOpen(true)} data-invoice-import>
                {t('invoice.settingsButton')}
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void upload(f)
                  e.target.value = ''
                }}
              />
              <input
                ref={icsFileRef}
                type="file"
                accept="text/calendar,.ics"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void uploadIcs(f)
                  e.target.value = ''
                }}
              />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted">{t('invoice.privacy')}</p>
            {msg && <p role="status" className="mt-3 text-xs text-sage-dark">{msg}</p>}
            <InvoiceImportDialog open={invoiceOpen} onOpenChange={setInvoiceOpen} />
            <BackupPanel />
          </section>
          <DeleteDataPanel className="min-[1180px]:col-span-2" />
        </section>
      </div>
    </>
  )
}

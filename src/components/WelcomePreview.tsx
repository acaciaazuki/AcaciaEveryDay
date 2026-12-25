import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { addDays, toLocalISO } from '../core/date'
import { formatMoney } from '../core/format'
import type { IconName } from '../core/icons'
import { Icon } from './AcaciaIcons'
import { BrandMark } from './BrandMark'
import { Button } from './Button'
import { LanguageChips } from './LanguageChips'
import { WeatherArt } from './WeatherArt'

const TABS = ['today', 'calendar', 'tasks', 'shopping'] as const
type Tab = (typeof TABS)[number]

/** 沿用底部導覽列的名稱與圖示，之後進到 App 裡看到的是同一組 */
const TAB_LOOK: Record<Tab, { icon: IconName; label: string }> = {
  today: { icon: 'today', label: 'nav.today' },
  calendar: { icon: 'calendar', label: 'nav.calendar' },
  tasks: { icon: 'tasks', label: 'nav.mobile.tasks' },
  shopping: { icon: 'ledger', label: 'nav.mobile.shopping' },
}

function Row({ icon, bg, title, sub, end }: { icon: IconName; bg: string; title: string; sub?: string; end?: ReactNode }) {
  return (
    <li className="flex items-center gap-2.5 rounded-(--radius-control) border border-line bg-paper px-2.5 py-2">
      <span className="grid size-8 shrink-0 place-items-center rounded-full text-[15px] text-ink" style={{ background: bg }}>
        <Icon name={icon} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold">{title}</span>
        {sub && <span className="block text-[length:calc(11px*var(--fs))] text-muted tabular-nums">{sub}</span>}
      </span>
      {end}
    </li>
  )
}

// 圖示底色：淺色、深色模式都看得清楚的粉彩（圖示線條用 currentColor，深色模式另外混進底色）
const tint = (c: string) => `color-mix(in srgb, ${c} 55%, var(--color-paper))`
const PEACH = tint('#f7cdb8')
const BLUE = tint('#bfd8ee')
const YELLOW = tint('#f8e3a0')
const GREEN = tint('#bfe0cb')
const LILAC = tint('#d8cdf0')

function TodayDemo({ now }: { now: Date }) {
  const { t, i18n } = useTranslation()
  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, { month: 'long', day: 'numeric', weekday: 'long' }).format(now)
  return (
    <div className="grid gap-2.5">
      <div className="rounded-(--radius-card) bg-moss p-3.5 text-hero-ink">
        <p className="text-[length:calc(11px*var(--fs))] text-hero-muted">{date}</p>
        <p className="mt-1 flex items-center gap-2 font-wenkai text-xl">
          <WeatherArt className="w-10" />
          {t('today.greeting.morning')}
        </p>
        <div aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-paper">
          <div className="h-full w-2/5 rounded-full bg-sage" />
        </div>
        <p className="mt-1.5 text-[length:calc(11px*var(--fs))] font-bold">{t('welcome.demo.free')}</p>
      </div>
      <ul className="grid gap-2">
        <Row icon="study" bg={GREEN} title={t('welcome.demo.meeting')} sub="10:30 – 12:00" />
        <Row icon="phone" bg={BLUE} title={t('welcome.demo.bill')} sub="14:00" />
        <Row icon="meal" bg={PEACH} title={t('welcome.demo.dinner')} sub="18:30 – 20:00" />
      </ul>
    </div>
  )
}

function CalendarDemo({ now }: { now: Date }) {
  const { t, i18n } = useTranslation()
  const today = toLocalISO(now)
  const lng = i18n.resolvedLanguage
  const first = `${today.slice(0, 8)}01`
  const lead = new Date(`${first}T00:00`).getDay()
  const start = addDays(first, -lead)
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i))
  const weeks = cells.slice(35)[0].slice(0, 7) === today.slice(0, 7) ? 6 : 5
  // 範例行程落在今天前後幾天，用顏色點表示
  const dots: Record<string, string[]> = { [today]: ['#6f9f88', '#e29a7c'], [addDays(today, 3)]: ['#7ba4cc'], [addDays(today, -4)]: ['#d9b44a'], [addDays(today, 6)]: ['#a893d3', '#6f9f88'], [addDays(today, -9)]: ['#e29a7c'], [addDays(today, 11)]: ['#7ba4cc'] }
  return (
    <div className="grid gap-2.5">
      <div className="rounded-(--radius-card) border border-line bg-paper p-3">
        <p className="mb-2 text-sm font-bold">{new Intl.DateTimeFormat(lng, { year: 'numeric', month: 'long' }).format(now)}</p>
        <div className="grid grid-cols-7 gap-0.5 text-center text-[length:calc(10px*var(--fs))] text-muted">
          {cells.slice(0, 7).map((d) => (
            <span key={d}>{new Intl.DateTimeFormat(lng, { weekday: 'narrow' }).format(new Date(`${d}T00:00`))}</span>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-0.5">
          {cells.slice(0, weeks * 7).map((d) => {
            const inMonth = d.slice(0, 7) === today.slice(0, 7)
            return (
              <span key={d} className={`grid h-8 content-start justify-items-center gap-0.5 rounded-md pt-0.5 text-[length:calc(11px*var(--fs))] tabular-nums ${d === today ? 'bg-sage-light font-bold text-selected ring-1 ring-sage' : inMonth ? 'text-ink' : 'text-muted opacity-45'}`}>
                {Number(d.slice(8))}
                <span className="flex gap-0.5">
                  {(inMonth ? (dots[d] ?? []) : []).map((c) => (
                    <i key={c} className="size-1.5 rounded-full" style={{ background: c }} />
                  ))}
                </span>
              </span>
            )
          })}
        </div>
      </div>
      <ul className="grid gap-2">
        <Row icon="study" bg={GREEN} title={t('welcome.demo.meeting')} sub="10:30 – 12:00" />
        <Row icon="meal" bg={PEACH} title={t('welcome.demo.dinner')} sub="18:30 – 20:00" />
      </ul>
    </div>
  )
}

function TasksDemo() {
  const { t } = useTranslation()
  const box = (done: boolean) => (
    <span className={`grid size-6 shrink-0 place-items-center rounded-full border-2 text-[11px] ${done ? 'border-sage bg-sage text-on-sage' : 'border-line bg-surface'}`}>{done && <Icon name="check" />}</span>
  )
  return (
    <ul className="grid gap-2">
      <Row icon="phone" bg={BLUE} title={t('welcome.demo.bill')} sub="14:00" end={box(true)} />
      <Row icon="camera" bg={YELLOW} title={t('welcome.demo.photos')} sub="2/3" end={box(false)} />
      <Row icon="clothing" bg={LILAC} title={t('welcome.demo.sweater')} end={box(false)} />
      <Row icon="meal" bg={PEACH} title={t('welcome.demo.soup')} end={box(false)} />
      <Row icon="health" bg={GREEN} title={t('welcome.demo.dentist')} end={box(false)} />
    </ul>
  )
}

function ShoppingDemo() {
  const { t, i18n } = useTranslation()
  const m = (n: number) => formatMoney(n, i18n.resolvedLanguage ?? 'zh-TW')
  const amt = (n: number) => <span className="shrink-0 text-xs font-bold tabular-nums">{m(n)}</span>
  return (
    <div className="grid gap-2.5">
      <div className="rounded-(--radius-card) border border-line bg-paper p-3.5">
        <p className="text-[length:calc(11px*var(--fs))] text-muted">{t('welcome.demo.spent')}</p>
        <p className="text-xl font-bold tabular-nums">{m(6480)}</p>
        <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-surface">
          <div className="h-full w-[36%] rounded-full bg-sage" />
        </div>
      </div>
      <ul className="grid gap-2">
        <Row icon="food" bg={PEACH} title={t('welcome.demo.lunch')} end={amt(95)} />
        <Row icon="transport" bg={BLUE} title={t('welcome.demo.metro')} end={amt(40)} />
        <Row icon="housing" bg={GREEN} title={t('welcome.demo.tissue')} end={amt(189)} />
        <Row icon="cafe" bg={YELLOW} title={t('welcome.demo.coffee')} end={amt(65)} />
      </ul>
    </div>
  )
}

const DEMO: Record<Tab, (props: { now: Date }) => ReactNode> = { today: TodayDemo, calendar: CalendarDemo, tasks: TasksDemo, shopping: ShoppingDemo }

/**
 * 第一次打開 App 時的歡迎畫面：先看裡面長什麼樣子，按「下一步」才進到同意面板。
 * 內容全部是寫死的範例，不讀取也不儲存任何資料，所以可以放在同意之前。
 */
export function WelcomePreview({ onNext }: { onNext: () => void }) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<Tab>('today')
  const [now] = useState(() => new Date())
  const Demo = DEMO[tab]
  return (
    <main className="flex min-h-dvh flex-col bg-oat text-ink">
      <header className="mx-auto flex w-full max-w-[1040px] flex-wrap items-center gap-x-3 gap-y-2 px-5 pt-[calc(14px+env(safe-area-inset-top))] pb-2">
        <span className="flex items-center gap-2 font-extrabold tracking-tight">
          <BrandMark className="size-8" />
          {t('app.name')}
        </span>
        <LanguageChips />
      </header>

      <div className="mx-auto grid w-full max-w-[1040px] flex-1 content-center items-center gap-x-16 gap-y-5 px-5 py-4 min-[900px]:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid gap-4 min-[900px]:gap-6">
          <h1 className="font-wenkai text-[length:calc(28px*var(--fs))] leading-snug text-balance min-[900px]:text-[length:calc(42px*var(--fs))]">{t('welcome.title')}</h1>
          <p className="text-base leading-relaxed text-muted min-[900px]:text-lg">{t('welcome.lead')}</p>
          <ul className="flex flex-wrap gap-2">
            {(['noSignup', 'local', 'noAds'] as const).map((k) => (
              <li key={k} className="flex items-center gap-1.5 rounded-full bg-sage-light px-3 py-1.5 text-xs font-bold text-selected">
                <Icon name="check" size={14} />
                {t(`welcome.points.${k}`)}
              </li>
            ))}
          </ul>
          <div className="hidden gap-2 min-[900px]:grid">
            <Button className="min-h-14 w-64 text-[length:calc(17px*var(--fs))]!" onClick={onNext}>
              {t('welcome.next')}
            </Button>
            <p className="text-sm leading-relaxed text-muted">{t('welcome.nextNote')}</p>
          </div>
        </div>

        <section aria-label={t('welcome.tabs')} className="mx-auto w-full max-w-[380px]">
          <div className="overflow-hidden rounded-[30px] border-[6px] border-paper bg-surface shadow-[0_18px_50px_#293a3426] ring-1 ring-line">
            <div role="tabpanel" id="welcome-panel" aria-labelledby={`welcome-tab-${tab}`} className="h-[23.5rem] overflow-hidden px-3.5 pt-3">
              <p className="mb-2 text-right text-[length:calc(10px*var(--fs))] text-muted">{t('welcome.sample')}</p>
              <div key={tab} className="animate-[welcome-in_.35s_ease-out] motion-reduce:animate-none">
                <Demo now={now} />
              </div>
            </div>
            <div role="tablist" aria-label={t('welcome.tabs')} className="grid grid-cols-4 border-t border-line bg-paper">
              {TABS.map((k) => (
                <button
                  key={k}
                  id={`welcome-tab-${k}`}
                  type="button"
                  role="tab"
                  aria-selected={tab === k}
                  aria-controls="welcome-panel"
                  onClick={() => setTab(k)}
                  className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-[length:calc(11px*var(--fs))] font-bold transition-colors ${tab === k ? 'bg-sage-light text-selected' : 'text-muted hover:bg-surface'}`}
                >
                  <Icon name={TAB_LOOK[k].icon} size={22} />
                  <span className="max-w-full truncate">{t(TAB_LOOK[k].label)}</span>
                </button>
              ))}
            </div>
          </div>
          <p aria-live="polite" className="mt-3 min-h-[2.8em] text-center text-sm leading-snug text-muted">
            {t(`welcome.captions.${tab}`)}
          </p>
        </section>
      </div>

      <footer className="sticky bottom-0 grid gap-1.5 border-t border-line bg-paper px-5 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] min-[900px]:hidden">
        <Button className="min-h-13 text-[length:calc(16px*var(--fs))]!" onClick={onNext}>
          {t('welcome.next')}
        </Button>
        <p className="text-center text-xs leading-relaxed text-muted">{t('welcome.nextNote')}</p>
      </footer>
    </main>
  )
}

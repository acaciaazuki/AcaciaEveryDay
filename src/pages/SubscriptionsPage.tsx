import { useCallback, useId, useState, type FormEvent, type ReactNode, type SelectHTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon, IconBadge } from '../components/AcaciaIcons'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { Field } from '../components/Field'
import { IconSelect } from '../components/IconSelect'
import { CardColorPicker } from '../components/CardColorPicker'
import { PageHead } from '../components/PageHead'
import { subtle, useCardStyle } from '../hooks/useCardStyle'
import { SampleChip, SampleNotice } from '../components/SampleNotice'
import { isSampleId } from '../core/appMerge'
import { Toast } from '../components/Toast'
import { TotalsText } from '../components/TotalsText'
import { toLocalISO } from '../core/date'
import { currencySymbol, formatCurrency } from '../core/format'
import { useCurrency } from '../hooks/useCurrency'
import type { IconName } from '../core/icons'
import { SUB_CATEGORIES, SUB_CURRENCIES, SUB_CYCLES, SUB_STATUSES, type SubStatus, type Subscription } from '../core/schema'
import {
  CYCLE_MONTHS,
  isSubscriptionLogged,
  missedCharges,
  monthTotals,
  nextCharge,
  sampleSubscriptions,
  SUB_STYLE,
  upcoming,
  UPCOMING_WINDOWS,
  yearlyTotals,
  type UpcomingWindow,
} from '../core/subscriptions'
import { useNow } from '../hooks/useNow'
import { useOpenFromUrl } from '../hooks/useOpenFromUrl'
import { useAppStore, type SubscriptionInput } from '../store/useAppStore'
import { useThemedColors } from '../theme/useThemedColors'

type Filter = 'all' | SubStatus
const FILTERS: Filter[] = ['all', ...SUB_STATUSES]
const STATUS_ORDER: Record<SubStatus, number> = { active: 0, paused: 1, cancelled: 2 }
const STATUS_STYLE: Record<SubStatus, string> = {
  active: 'bg-sage-light text-sage-dark',
  paused: 'bg-weekend text-[color:var(--hc-text-7a6232)]',
  cancelled: 'bg-[color:var(--hc-bg-f1f4f2)] text-[color:var(--hc-text-8c9993)]',
}

const card = 'rounded-(--radius-card) bg-paper p-5 shadow-card'
const segBtn = (on: boolean) => `rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap transition ${on ? 'bg-paper text-sage-dark shadow-soft' : 'text-muted hover:text-ink'}`

export function SubscriptionsPage() {
  const { t, i18n } = useTranslation()
  const tc = useThemedColors()
  const cardStyle = useCardStyle()
  const subs = useAppStore((s) => s.subscriptions)
  const loadSampleSubscriptions = useAppStore((s) => s.loadSampleSubscriptions)
  const removeSubscription = useAppStore((s) => s.removeSubscription)
  const updateSubscription = useAppStore((s) => s.updateSubscription)
  const shopping = useAppStore((s) => s.shopping)
  const archives = useAppStore((s) => s.archives)
  const recordSubscriptionExpense = useAppStore((s) => s.recordSubscriptionExpense)
  const [editing, setEditing] = useState<Subscription | 'new' | null>(null)
  const [windowDays, setWindowDays] = useState<UpcomingWindow>(30)
  const [filter, setFilter] = useState<Filter>('all')
  const [toast, setToast] = useState<string | null>(null)
  const clearToast = useCallback(() => setToast(null), [])
  const currency = useCurrency()

  const logSubExpense = (sub: Subscription, chargeDate: string) => {
    const created = recordSubscriptionExpense(sub.id, chargeDate)
    if (created) setToast(t('subs.recordedToast', { name: sub.name, date: chargeDate }))
  }
  useOpenFromUrl(subs, setEditing)

  const lng = i18n.resolvedLanguage ?? 'zh-TW'
  const todayISO = toLocalISO(useNow())

  const money = (n: number, cur: string) => formatCurrency(n, cur, lng)
  const soon = upcoming(subs, todayISO, windowDays)
  const missed = missedCharges(subs, todayISO, shopping, archives)
  const active = subs.filter((s) => s.status === 'active')
  const sorted = [...subs].sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      (nextCharge(a, todayISO) || '9999').localeCompare(nextCharge(b, todayISO) || '9999') ||
      a.name.localeCompare(b.name),
  )
  const shown = filter === 'all' ? sorted : sorted.filter((s) => s.status === filter)
  const countOf = (f: Filter) => (f === 'all' ? subs.length : subs.filter((s) => s.status === f).length)
  const dueLabel = (days: number) => (days === 0 ? t('subs.soon.today') : days === 1 ? t('subs.soon.tomorrow') : t('subs.soon.inDays', { count: days }))
  const dateLabel = (iso: string) => new Intl.DateTimeFormat(lng, { month: 'short', day: 'numeric', weekday: 'short' }).format(new Date(`${iso}T00:00`))

  // 範例不再自動帶入：清單空白時按「載入範例資料」才加入，卡片標示「範例」，可以一鍵清除
  const loadSamples = () => loadSampleSubscriptions(sampleSubscriptions(todayISO, t('subs.samplePayment')))
  const sampleSubs = subs.filter((s) => isSampleId(s.id))
  const clearSamples = () => {
    for (const s of sampleSubs) removeSubscription(s.id)
    setToast(t('common.samplesCleared', { count: sampleSubs.length }))
  }

  return (
    <>
      <PageHead title={t('subs.title')} actions={<Button size="page" data-quick-add aria-keyshortcuts="n" title={t('common.quickAddShortcut')} onClick={() => setEditing('new')}>{t('subs.add')}</Button>} />

      {/* A. 本月帳單控制台 */}
      <section className="mb-5 rounded-(--radius-card) bg-linear-to-br from-mint to-sage-light p-6">
        <h2 className="mb-1.5 text-lg font-extrabold">{t('subs.board.title')}</h2>
        <p className="mb-4 text-[length:calc(13px*var(--fs))] text-[color:var(--hc-text-55645d)]">{t('subs.board.text')}</p>
        <div className="grid grid-cols-2 gap-3 min-[1001px]:grid-cols-4">
          <Stat icon="card" bg="#cfe4f6" label={t('subs.board.month')} value={<TotalsText totals={monthTotals(subs, todayISO, currency)} money={money} fallback={currency} />} />
          <Stat icon="calendar" bg="#dff2e9" label={t('subs.board.year')} value={<TotalsText totals={yearlyTotals(subs, currency)} money={money} fallback={currency} />} />
          <Stat icon="clock" bg="#fff1c1" label={t('subs.board.upcoming', { days: windowDays })} value={t('subs.board.upcomingUnit', { count: soon.length })} />
          <Stat icon="subscription" bg="#fbe0f5" label={t('subs.board.active')} value={t('subs.board.activeUnit', { count: active.length })} />
        </div>
      </section>

      <div className="grid gap-5 min-[1001px]:grid-cols-[360px_1fr]">
        <div className="grid content-start gap-5">
        {/* B. 即將扣款提醒 */}
        <section className={`${card} content-start`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 font-bold">
              <Icon name="reminders" className="text-[color:var(--hc-text-5f7a70)]" />
              {t('subs.soon.title')}
            </h2>
            <div role="group" aria-label={t('subs.soon.window')} className="flex rounded-full bg-oat p-0.5">
              {UPCOMING_WINDOWS.map((d) => (
                <button key={d} type="button" aria-pressed={windowDays === d} onClick={() => setWindowDays(d)} className={segBtn(windowDays === d)}>
                  {t('subs.soon.days', { days: d })}
                </button>
              ))}
            </div>
          </div>
          {soon.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line py-8 text-center text-[length:calc(13px*var(--fs))] text-muted">{t('subs.soon.empty', { days: windowDays })}</p>
          ) : (
            <ul className="grid gap-2.5" aria-label={t('subs.soon.title')}>
              {soon.map(({ sub, date, daysLeft }) => {
                const urgent = daysLeft <= 3
                const logged = isSubscriptionLogged(sub.id, date, shopping, archives)
                const cs = cardStyle(sub)
                return (
                  <li key={sub.id} style={cs} className={`flex items-center gap-3 rounded-xl border p-3 transition hover:-translate-y-px ${urgent ? 'border-[color:var(--hc-line-f3e3b0)] bg-weekend' : 'border-line bg-oat'}`}>
                    <button
                      type="button"
                      onClick={() => setEditing(sub)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <IconBadge name={SUB_STYLE[sub.cat].icon} bg={SUB_STYLE[sub.cat].bg} />
                      <span className="min-w-0 flex-1">
                        <strong className="block truncate text-sm">{sub.name}</strong>
                        <small className="block text-[length:calc(11px*var(--fs))] text-muted" style={subtle(cs)}>{dateLabel(date)}</small>
                      </span>
                    </button>
                    <span className="grid shrink-0 justify-items-end gap-1">
                      <b className="text-sm">{money(sub.amount, sub.currency)}</b>
                      <span className="flex items-center gap-1">
                        <span className={`rounded-full px-2 py-0.5 text-[length:calc(10px*var(--fs))] font-bold ${urgent ? 'bg-paper text-[color:var(--hc-text-b4532a)]' : 'bg-sage-light text-sage-dark'}`}>{dueLabel(daysLeft)}</span>
                        {sub.amount > 0 && (
                          logged ? (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-sage-light px-2 py-0.5 text-[length:calc(10px*var(--fs))] font-bold text-sage-dark">
                              <Icon name="check" className="size-[1.1em]" />
                              {t('subs.recordedBadge')}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => logSubExpense(sub, date)}
                              className="rounded-full border border-sage/40 bg-paper px-2 py-0.5 text-[length:calc(10px*var(--fs))] font-bold text-sage-dark transition hover:border-sage hover:bg-sage-light"
                            >
                              {t('subs.recordExpense')}
                            </button>
                          )
                        )}
                      </span>
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {missed.length > 0 && (
          <section data-missed-subs className={`${card} content-start`}>
            <h2 className="mb-1 flex items-center gap-1.5 text-sm font-bold">
              <Icon name="clock" className="text-[color:var(--hc-text-9a6a17)]" />
              {t('subs.missed.title', { count: missed.length })}
            </h2>
            <p className="mb-3 text-xs leading-relaxed text-muted">{t('subs.missed.hint')}</p>
            <ul className="grid gap-2">
              {missed.slice(0, 6).map(({ sub, date }) => (
                <li key={`${sub.id}:${date}`} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-oat px-3 py-2">
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-xs">{sub.name}</strong>
                    <small className="block text-[length:calc(11px*var(--fs))] text-muted tabular-nums">{date}</small>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <b className="text-xs tabular-nums">{money(sub.amount, sub.currency)}</b>
                    <button
                      type="button"
                      onClick={() => logSubExpense(sub, date)}
                      className="rounded-full border border-sage/40 bg-paper px-2.5 py-0.5 text-[length:calc(10.5px*var(--fs))] font-bold text-sage-dark transition hover:border-sage hover:bg-sage-light"
                    >
                      {t('subs.missed.logBtn')}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        </div>

        {/* C. 訂閱清單 */}
        <section className={card}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold">{t('subs.list.title')}</h2>
            <span className="text-xs text-muted">{t('subs.list.count', { count: subs.length })}</span>
          </div>
          <div role="group" aria-label={t('subs.list.filter')} className="mb-4 flex w-fit flex-wrap rounded-full bg-oat p-0.5">
            {FILTERS.map((f) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={segBtn(filter === f)}>
                {f === 'all' ? t('subs.list.all') : t(`subs.status.${f}`)}
                <span className="ml-1 opacity-60">{countOf(f)}</span>
              </button>
            ))}
          </div>

          {subs.length === 0 ? (
            <div className="grid justify-items-center gap-3 py-6 text-center text-muted">
              <p>{t('subs.list.empty')}</p>
              <Button variant="ghost" onClick={loadSamples}>
                {t('subs.list.loadSamples')}
              </Button>
            </div>
          ) : (
            <>
            <SampleNotice count={sampleSubs.length} onClear={clearSamples} />
            <ul className="grid gap-2.5">
              {shown.map((s) => {
                const st = SUB_STYLE[s.cat]
                const next = nextCharge(s, todayISO)
                const cs = cardStyle(s)
                return (
                  <li
                    key={s.id}
                    className={`flex items-center gap-3 rounded-xl border border-l-4 border-line bg-paper p-3 transition hover:-translate-y-px ${s.status === 'active' ? '' : 'opacity-60'}`}
                    style={{ ...cs, borderLeftColor: tc.fg(st.fg) }}
                  >
                    <IconBadge name={st.icon} bg={st.bg} />
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setEditing(s)}>
                      <strong className={`flex flex-wrap items-center gap-1.5 text-sm ${s.status === 'cancelled' ? 'line-through' : ''}`}>
                        {s.name}
                        {isSampleId(s.id) && <SampleChip />}
                        {s.plan && <span className="rounded-md bg-mint px-1.5 py-0.5 text-[length:calc(10px*var(--fs))] font-bold text-sage-dark no-underline">{s.plan}</span>}
                      </strong>
                      <small className="mt-1 block text-[length:calc(11px*var(--fs))] text-muted" style={subtle(cs)}>
                        {[t(`subs.cat.${s.cat}`), t(`subs.cycle.${s.cycle}`), s.payment, next ? t('subs.list.next', { date: next }) : t('subs.list.noDate')].filter(Boolean).join(' · ')}
                      </small>
                    </button>
                    <div className="grid shrink-0 justify-items-end gap-1">
                      <span className="text-sm font-bold">
                        {money(s.amount, s.currency)}
                        <small className="ml-0.5 font-semibold text-muted">{t(`subs.cycleShort.${s.cycle}`)}</small>
                      </span>
                      {s.cycle !== 'yearly' && <small className="text-[length:calc(10px*var(--fs))] text-muted">{t('subs.list.perYear', { amount: money((s.amount * 12) / CYCLE_MONTHS[s.cycle], s.currency) })}</small>}
                      <select
                        aria-label={`${t('subs.form.status')}：${s.name}`}
                        value={s.status}
                        onChange={(e) => updateSubscription(s.id, { status: e.target.value as SubStatus })}
                        className={`cursor-pointer rounded-full border-0 px-2 py-0.5 text-[length:calc(10px*var(--fs))] font-bold outline-none ${STATUS_STYLE[s.status]}`}
                      >
                        {SUB_STATUSES.map((x) => (
                          <option key={x} value={x}>
                            {t(`subs.status.${x}`)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </li>
                )
              })}
            </ul>
            </>
          )}
        </section>
      </div>

      {editing && (
        <SubscriptionDialog key={editing === 'new' ? 'new' : editing.id} sub={editing === 'new' ? null : editing} todayISO={todayISO} onClose={() => setEditing(null)} />
      )}
      {toast && <Toast message={toast} onDone={clearToast} />}
    </>
  )
}

function Stat({ icon, bg, label, value }: { icon: IconName; bg: string; label: string; value: ReactNode }) {
  return (
    <div className="grid content-start gap-2 rounded-(--radius-card) bg-paper/85 p-4 shadow-soft">
      <span className="flex items-center gap-2 text-[length:calc(12px*var(--fs))] font-semibold text-[color:var(--hc-text-55645d)]">
        <IconBadge name={icon} bg={bg} />
        {label}
      </span>
      <span className="flex flex-wrap items-baseline gap-x-1 text-[length:calc(17px*var(--fs))] leading-tight font-extrabold tracking-tight min-[681px]:text-[length:calc(20px*var(--fs))]">{value}</span>
    </div>
  )
}

function Select({ label, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-muted">
      {label}
      <select className="w-full min-w-0 rounded-(--radius-control) border border-line bg-oat px-3 py-2.5 text-sm font-normal text-ink outline-none focus:border-sage" {...props}>
        {children}
      </select>
    </label>
  )
}

function Segmented<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: readonly { value: V; label: string }[]; onChange: (v: V) => void }) {
  return (
    <div className="grid gap-1.5 text-xs font-semibold text-muted">
      <span>{label}</span>
      <div role="radiogroup" aria-label={label} className="flex w-fit flex-wrap rounded-full bg-oat p-0.5">
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={segBtn(value === o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function SubscriptionDialog({ sub, todayISO, onClose }: { sub: Subscription | null; todayISO: string; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const lng = i18n.resolvedLanguage ?? 'zh-TW'
  const defaultCurrency = useCurrency()
  const addSubscription = useAppStore((s) => s.addSubscription)
  const updateSubscription = useAppStore((s) => s.updateSubscription)
  const removeSubscription = useAppStore((s) => s.removeSubscription)
  const uid = useId()
  // 編輯時，扣款日直接顯示「下一次」：已經過去的日期自動推到下一期
  const [draft, setDraft] = useState<SubscriptionInput>(() =>
    sub
      ? { ...sub, nextDate: nextCharge(sub, todayISO) || sub.nextDate }
      : // 新增時預先帶入設定頁的預設貨幣；編輯既有訂閱則保留它原本的幣別
        { name: '', plan: '', cat: 'tools', cycle: 'monthly', amount: 0, currency: defaultCurrency, nextDate: todayISO, payment: '', status: 'active', note: '' },
  )
  const [amount, setAmount] = useState(sub ? String(sub.amount) : '')
  const [error, setError] = useState('')
  const set = (patch: Partial<SubscriptionInput>) => setDraft((d) => ({ ...d, ...patch }))
  const currencies = SUB_CURRENCIES.includes(draft.currency as (typeof SUB_CURRENCIES)[number]) ? SUB_CURRENCIES : [draft.currency, ...SUB_CURRENCIES]

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const name = draft.name.trim()
    if (!name) return setError(t('subs.form.nameRequired'))
    const data = { ...draft, name, plan: draft.plan.trim(), payment: draft.payment.trim(), note: draft.note.trim(), amount: Math.max(0, Number(amount) || 0) }
    if (sub) updateSubscription(sub.id, data)
    else addSubscription(data)
    onClose()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={sub ? t('subs.form.editTitle') : t('subs.form.newTitle')}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label={t('subs.form.name')} placeholder={t('subs.form.namePlaceholder')} value={draft.name} onChange={(e) => set({ name: e.target.value })} autoFocus />
        {error && <p className="-mt-2 text-xs text-[color:var(--hc-text-c2583d)]">{error}</p>}
        <Field label={t('subs.form.plan')} placeholder={t('subs.form.planPlaceholder')} list={`${uid}-plan`} value={draft.plan} onChange={(e) => set({ plan: e.target.value })} />
        <datalist id={`${uid}-plan`}>
          {t('subs.planSuggest').split('|').map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        <IconSelect
          label={t('subs.form.cat')}
          value={draft.cat}
          options={SUB_CATEGORIES.map((c) => ({ value: c, label: t(`subs.cat.${c}`), icon: SUB_STYLE[c].icon, bg: SUB_STYLE[c].bg }))}
          onChange={(cat) => set({ cat })}
        />
        <Segmented label={t('subs.form.cycle')} value={draft.cycle} options={SUB_CYCLES.map((c) => ({ value: c, label: t(`subs.cycle.${c}`) }))} onChange={(cycle) => set({ cycle })} />
        <div className="grid grid-cols-[1fr_120px] gap-3">
          <Field label={t('common.withCurrency', { label: t('subs.form.amount'), sym: currencySymbol(draft.currency, lng) })} type="number" inputMode="decimal" min={0} step="any" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <Select label={t('subs.form.currency')} value={draft.currency} onChange={(e) => set({ currency: e.target.value })}>
            {currencies.map((c) => (
              <option key={c} value={c}>
                {c} {currencySymbol(c, lng) !== c ? currencySymbol(c, lng) : ''}
              </option>
            ))}
          </Select>
        </div>
        <Field label={t('subs.form.nextDate')} type="date" value={draft.nextDate} onChange={(e) => set({ nextDate: e.target.value })} />
        <Field label={t('subs.form.payment')} placeholder={t('subs.form.paymentPlaceholder')} list={`${uid}-pay`} value={draft.payment} onChange={(e) => set({ payment: e.target.value })} />
        <datalist id={`${uid}-pay`}>
          {t('subs.paymentSuggest').split('|').map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        <Segmented label={t('subs.form.status')} value={draft.status} options={SUB_STATUSES.map((s) => ({ value: s, label: t(`subs.status.${s}`) }))} onChange={(status) => set({ status })} />
        <Field label={t('subs.form.note')} value={draft.note} onChange={(e) => set({ note: e.target.value })} />
        <CardColorPicker bgColor={draft.bgColor} titleColor={draft.titleColor} previewText={draft.name} onChange={set} />
        <div className="mt-2 flex gap-2">
          {sub && (
            <Button
              variant="danger"
              onClick={() => {
                if (!window.confirm(t('subs.form.deleteConfirm', { name: sub.name }))) return
                removeSubscription(sub.id)
                onClose()
              }}
            >
              {t('common.delete')}
            </Button>
          )}
          <Button variant="ghost" className="ml-auto" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit">{t('common.save')}</Button>
        </div>
      </form>
    </Dialog>
  )
}

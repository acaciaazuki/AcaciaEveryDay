import { useRef, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { EXPENSE_CATEGORIES } from '../core/categories'
import { readInvoiceFiles, planInvoiceImport, rowWillApply, type CollisionAction, type InvoiceFileResult, type InvoicePlan, type InvoiceRow } from '../core/einvoice'
import type { InvoiceImportPayload } from '../core/einvoiceApply'
import { EXPENSE_STYLE } from '../core/expenses'
import { formatMoney } from '../core/format'
import { toLocalISO } from '../core/date'
import { MAX_IMPORT_BYTES } from '../core/importGuard'
import { cycleStartDayOf, useAppStore } from '../store/useAppStore'
import { showToast } from '../store/useToastStore'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { IconSelect } from './IconSelect'
import { PaymentField } from './MultiDayExpenseDialog'

type Filter = 'all' | 'collisions' | 'voids'

/** 台灣電子發票 CSV 批次匯入：選檔（可多檔、拖放）→ 預覽與逐筆微調 → 確認匯入（可一鍵復原） */
export function InvoiceImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t, i18n } = useTranslation()
  const lng = i18n.resolvedLanguage ?? 'zh-TW'
  const money = (n: number) => formatMoney(n, lng, 'TWD')
  const importInvoices = useAppStore((s) => s.importInvoices)
  const fileRef = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [files, setFiles] = useState<InvoiceFileResult[]>([])
  const [plan, setPlan] = useState<InvoicePlan | null>(null)
  const [payment, setPayment] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<string | null>(null)

  const reset = () => {
    setFiles([])
    setPlan(null)
    setFilter('all')
    setEditing(null)
  }
  const close = (o: boolean) => {
    if (!o) reset()
    onOpenChange(o)
  }

  const load = async (list: readonly File[]) => {
    const csv = list.filter((f) => /\.csv$/i.test(f.name) || f.type === 'text/csv' || f.type === '')
    if (csv.length === 0) return
    setReading(true)
    try {
      const results = await readInvoiceFiles(csv)
      const s = useAppStore.getState()
      setFiles(results)
      setPlan(
        planInvoiceImport(
          results.map((r) => r.invoices),
          { shopping: s.shopping, archives: s.archives, subscriptions: s.subscriptions, recurring: s.recurring, todayISO: toLocalISO(), cycleStartDay: cycleStartDayOf(s.settings) },
        ),
      )
      setFilter('all')
    } finally {
      setReading(false)
    }
  }

  const updateRow = (no: string, patch: Partial<InvoiceRow>) => setPlan((p) => (p ? { ...p, rows: p.rows.map((r) => (r.invoiceNo === no ? { ...r, ...patch } : r)) } : p))
  const setAction = (no: string, action: CollisionAction) => updateRow(no, { action, selected: action !== 'skip' })
  const toggleVoid = (id: string) => setPlan((p) => (p ? { ...p, voidedExisting: p.voidedExisting.map((v) => (v.existingId === id ? { ...v, selected: !v.selected } : v)) } : p))

  const rows = plan?.rows ?? []
  const collisions = rows.filter((r) => r.collision)
  const voids = plan?.voidedExisting ?? []
  const applying = rows.filter(rowWillApply)
  const adding = applying.filter((r) => !r.collision || r.action === 'add')
  const selectedVoids = voids.filter((v) => v.selected)
  const selectedTotal = adding.reduce((n, r) => n + r.amt, 0)
  const importableTotal = rows.filter((r) => !r.collision).reduce((n, r) => n + r.amt, 0)
  const periods = new Set(rows.map((r) => (r.target.kind === 'current' ? 'current' : r.target.start)))
  const currentCount = rows.filter((r) => r.target.kind === 'current').length
  const visibleRows = filter === 'collisions' ? collisions : filter === 'voids' ? [] : rows
  const plain = rows.filter((r) => !r.collision)
  const allPlainSelected = plain.length > 0 && plain.every((r) => r.selected)

  const toggleAll = () => {
    const next = !allPlainSelected
    setPlan((p) => (p ? { ...p, rows: p.rows.map((r) => (r.collision ? r : { ...r, selected: next })) } : p))
  }

  const confirm = () => {
    if (!plan) return
    const payload: InvoiceImportPayload = {
      add: adding.map((r) => ({
        invoiceNo: r.invoiceNo,
        date: r.date,
        title: r.title.trim() || r.store || r.invoiceNo,
        store: r.store.trim(),
        amt: r.amt,
        cat: r.cat,
        ...(r.note && { note: r.note }),
        ...(r.subscriptionId && { subscriptionId: r.subscriptionId }),
      })),
      attach: applying.filter((r) => r.collision && r.action === 'attach').map((r) => ({ invoiceNo: r.invoiceNo, existingId: r.collision!.existingId })),
      voids: selectedVoids.map((v) => ({ existingId: v.existingId })),
      ...(payment.trim() && { payment: payment.trim() }),
    }
    const res = importInvoices(payload)
    const parts = [
      res.added > 0 ? t('invoice.toast.done', { count: res.added, current: res.current, archived: res.archived }) : '',
      res.attached > 0 ? t('invoice.toast.attached', { count: res.attached }) : '',
      res.voided > 0 ? t('invoice.toast.voided', { count: res.voided }) : '',
    ].filter(Boolean)
    close(false)
    if (parts.length === 0) {
      showToast({ message: t('invoice.toast.nothing') })
      return
    }
    showToast({
      message: parts.join(' '),
      action: {
        label: t('invoice.undo'),
        onClick: () => {
          res.undo()
          showToast({ message: t('invoice.undone') })
        },
      },
    })
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(false)
    void load([...e.dataTransfer.files])
  }

  const catOptions = EXPENSE_CATEGORIES.map((c) => ({ value: c, label: t(`expenseCat.${c}`), icon: EXPENSE_STYLE[c].icon, bg: EXPENSE_STYLE[c].bg }))
  const chip = 'rounded-full px-2 py-0.5 text-[length:calc(10.5px*var(--fs))] font-bold whitespace-nowrap'

  return (
    <Dialog open={open} onOpenChange={close} title={t('invoice.title')} wide>
      {!plan ? (
        <div className="grid gap-4">
          <div
            data-invoice-drop
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`grid justify-items-center gap-2 rounded-2xl border-2 border-dashed px-4 py-8 text-center transition ${dragging ? 'border-sage bg-sage-light' : 'border-line bg-receipt'}`}
          >
            <Button onClick={() => fileRef.current?.click()} disabled={reading}>
              {reading ? t('invoice.reading') : t('invoice.pick')}
            </Button>
            <p className="text-xs text-muted">{t('invoice.drop')}</p>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              multiple
              hidden
              data-testid="invoice-file"
              onChange={(e) => {
                const list = [...(e.target.files ?? [])]
                e.target.value = ''
                void load(list)
              }}
            />
          </div>
          <p className="text-xs leading-relaxed text-muted">{t('invoice.hint', { max: Math.round(MAX_IMPORT_BYTES / 1024 / 1024) })}</p>
          <p className="rounded-xl bg-sage-light px-3 py-2 text-xs leading-relaxed text-sage-dark">{t('invoice.privacy')}</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {files.some((f) => f.error) && (
            <ul className="grid gap-1 text-xs text-[color:var(--hc-text-c2583d)]" role="alert">
              {files
                .filter((f) => f.error)
                .map((f) => (
                  <li key={f.name}>{t('invoice.fileError', { name: f.name, reason: t(`invoice.error.${f.error}`) })}</li>
                ))}
            </ul>
          )}

          {/* 解析摘要 */}
          <section data-invoice-summary aria-label={t('invoice.summaryLabel')} className="grid gap-1 rounded-2xl border border-line bg-receipt px-4 py-3 text-xs leading-relaxed">
            <p className="text-sm font-bold">{t('invoice.summary.importable', { count: plain.length, amount: money(importableTotal) })}</p>
            <p className="text-muted">{t('invoice.summary.periods', { periods: periods.size, current: currentCount, archived: rows.length - currentCount })}</p>
            {plan.overlapCount > 0 && <p className="text-muted">{t('invoice.summary.overlap', { count: plan.overlapCount })}</p>}
            {plan.alreadyImportedCount > 0 && <p className="text-muted">{t('invoice.summary.already', { count: plan.alreadyImportedCount })}</p>}
            {plan.skippedVoidCount > 0 && <p className="text-muted">{t('invoice.summary.voidSkipped', { count: plan.skippedVoidCount })}</p>}
            {voids.length > 0 && <p className="text-muted">{t('invoice.summary.voidPending', { count: voids.length })}</p>}
            {collisions.length > 0 && <p className="font-semibold text-[color:var(--hc-text-b4532a)]">{t('invoice.summary.collisions', { count: collisions.length })}</p>}
            {plan.invalidCount > 0 && <p className="text-muted">{t('invoice.summary.invalid', { count: plan.invalidCount })}</p>}
          </section>

          <PaymentField value={payment} onChange={setPayment} />
          <p className="-mt-3 text-[length:calc(11px*var(--fs))] text-muted">{t('invoice.paymentHint')}</p>

          {rows.length === 0 && voids.length === 0 ? (
            <p className="font-wenkai py-4 text-center text-muted">{t('invoice.empty')}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <div role="group" aria-label={t('invoice.filterLabel')} className="flex flex-wrap rounded-full bg-oat p-0.5">
                  {(
                    [
                      ['all', rows.length],
                      ['collisions', collisions.length],
                      ['voids', voids.length],
                    ] as const
                  ).map(([f, n]) => (
                    <button
                      key={f}
                      type="button"
                      aria-pressed={filter === f}
                      onClick={() => setFilter(f)}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap transition ${filter === f ? 'bg-paper text-sage-dark shadow-soft' : 'text-muted hover:text-ink'}`}
                    >
                      {t(`invoice.filter.${f}`, { count: n })}
                    </button>
                  ))}
                </div>
                {filter === 'all' && plain.length > 0 && (
                  <Button variant="ghost" className="py-1! text-xs!" onClick={toggleAll}>
                    {allPlainSelected ? t('invoice.selectNone') : t('invoice.selectAll')}
                  </Button>
                )}
              </div>

              {filter === 'voids' ? (
                voids.length === 0 ? (
                  <p className="py-3 text-center text-xs text-muted">{t('invoice.noVoids')}</p>
                ) : (
                  <ul className="grid gap-2" aria-label={t('invoice.filter.voids', { count: voids.length })}>
                    {voids.map((v) => (
                      <li key={v.existingId} className="flex items-center gap-3 rounded-xl border border-line bg-paper px-3 py-2">
                        <input type="checkbox" className="size-4 accent-[color:var(--color-sage)]" checked={v.selected} onChange={() => toggleVoid(v.existingId)} aria-label={t('invoice.voidRow', { title: v.title })} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{v.title}</span>
                          <span className="block text-[length:calc(11px*var(--fs))] text-muted tabular-nums">
                            {v.date} · {v.invoiceNo}
                          </span>
                        </span>
                        <span className={`${chip} bg-[color:var(--hc-bg-fff4f1)] text-[color:var(--hc-text-c2583d)]`}>{t('invoice.badge.void')}</span>
                        <span className="text-sm font-bold tabular-nums">{money(v.amt)}</span>
                      </li>
                    ))}
                  </ul>
                )
              ) : (
                <ul className="grid max-h-[50vh] grid-cols-[minmax(0,1fr)] gap-2 overflow-y-auto pr-1" aria-label={t('invoice.listLabel')}>
                  {visibleRows.map((r) => (
                    <li key={r.invoiceNo} data-invoice-row={r.invoiceNo} className={`grid grid-cols-[minmax(0,1fr)] gap-2 rounded-xl border px-3 py-2.5 ${r.collision ? 'border-[color:var(--hc-line-d9d5ca)] bg-[color:var(--hc-bg-eef1ef)]' : 'border-line bg-paper'}`}>
                      <div className="flex items-start gap-3">
                        {!r.collision && (
                          <input
                            type="checkbox"
                            className="mt-1 size-4 shrink-0 accent-[color:var(--color-sage)]"
                            checked={r.selected}
                            onChange={() => updateRow(r.invoiceNo, { selected: !r.selected })}
                            aria-label={t('invoice.select', { title: r.title })}
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-[length:calc(11px*var(--fs))] text-muted tabular-nums">
                            {r.date} · {r.invoiceNo}
                          </p>
                          {editing === r.invoiceNo ? (
                            <div className="mt-1 grid gap-2 min-[30rem]:grid-cols-2">
                              <label className="grid gap-1 text-xs text-muted">
                                {t('invoice.editStore')}
                                <input value={r.store} onChange={(e) => updateRow(r.invoiceNo, { store: e.target.value })} className="rounded-(--radius-control) border border-line bg-field px-2.5 py-1.5 text-sm text-ink outline-none focus:border-sage" />
                              </label>
                              <label className="grid gap-1 text-xs text-muted">
                                {t('invoice.editTitle')}
                                <input value={r.title} onChange={(e) => updateRow(r.invoiceNo, { title: e.target.value })} className="rounded-(--radius-control) border border-line bg-field px-2.5 py-1.5 text-sm text-ink outline-none focus:border-sage" />
                              </label>
                            </div>
                          ) : (
                            <button type="button" onClick={() => setEditing(r.invoiceNo)} aria-label={t('invoice.edit', { title: r.title })} className="mt-0.5 block w-full text-left hover:text-sage-dark">
                              <span className="block truncate text-sm font-bold">{r.store}</span>
                              <span className="block truncate text-sm">{r.title}</span>
                            </button>
                          )}
                          {r.note && <p className="mt-0.5 line-clamp-2 text-[length:calc(11px*var(--fs))] text-muted">{r.note}</p>}
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            <span className={`${chip} bg-sage-light text-sage-dark`}>
                              {r.target.kind === 'current' ? t('invoice.badge.current') : t('invoice.badge.archive', { month: r.target.start.slice(0, 7).replace('-', '/') })}
                            </span>
                            {r.subscriptionName && <span className={`${chip} bg-[color:var(--hc-bg-eef1ef)] text-sage-dark`}>{t('invoice.badge.subscription', { name: r.subscriptionName })}</span>}
                            {r.collision && <span className={`${chip} bg-[color:var(--hc-bg-fff4f1)] text-[color:var(--hc-text-b4532a)]`}>{t('invoice.badge.duplicate')}</span>}
                            {r.zeroAmount && <span className={`${chip} bg-oat text-muted`}>{t('invoice.badge.zero')}</span>}
                          </div>
                        </div>
                        <span className="shrink-0 text-sm font-bold tabular-nums">{money(r.amt)}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <IconSelect compact label={t('invoice.category')} hideLabel value={r.cat} options={catOptions} onChange={(cat) => updateRow(r.invoiceNo, { cat })} />
                      </div>
                      {r.collision && (
                        <div className="grid gap-1.5 border-t border-line pt-2 text-xs">
                          <p className="text-[color:var(--hc-text-55645d)]">{t(`invoice.collision.${r.collision.kind}`, { title: r.collision.existingTitle })}</p>
                          <fieldset className="flex flex-wrap gap-x-4 gap-y-1">
                            <legend className="sr-only">{t('invoice.action.label')}</legend>
                            {(['skip', 'attach', 'add'] as const).map((a) => (
                              <label key={a} className="inline-flex items-center gap-1.5">
                                <input type="radio" name={`act-${r.invoiceNo}`} className="accent-[color:var(--color-sage)]" checked={(r.action ?? 'skip') === a} onChange={() => setAction(r.invoiceNo, a)} />
                                {t(`invoice.action.${a}`)}
                              </label>
                            ))}
                          </fieldset>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {/* 底部確認列 */}
          <div className="sticky bottom-0 -mx-6 -mb-6 flex flex-wrap items-center gap-3 border-t border-line bg-elevated px-6 py-3">
            <p className="min-w-0 flex-1 text-xs text-muted tabular-nums" data-invoice-footer>
              {t('invoice.footer', { count: adding.length, amount: money(selectedTotal) })}
            </p>
            <Button variant="ghost" onClick={reset}>
              {t('invoice.reset')}
            </Button>
            <Button onClick={confirm} disabled={adding.length + applying.filter((r) => r.action === 'attach').length + selectedVoids.length === 0}>
              {t('invoice.confirm')}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  )
}

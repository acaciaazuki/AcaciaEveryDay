import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from './AcaciaIcons'
import { parseAmount } from '../core/shoppingBridge'

/** 收合動畫的時間，跟 index.css 的 .follow-up-reveal 一致 */
const CLOSE_MS = 200

const reducedMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * 購物清單打勾後，在那一筆下方展開的行內收尾小條（不跳出遮住畫面的視窗）：
 * - 順便記一筆：輸入金額（預先帶入上次的單價），按 Enter 送出
 * - 有連動庫存用品時：可以勾選「同步補回庫存」，或只補庫存不記帳
 * - 略過（或按 Escape）：維持已買，收起小條
 * 已經記過帳的那一筆只顯示「已記帳」，不能再記一次。
 */
export function ShoppingFollowUpBar({
  title,
  sym,
  suggestedAmount,
  canRestock,
  logged,
  askExpiry = false,
  onRecord,
  onRestockOnly,
  onSkip,
  onDone,
}: {
  title: string
  /** 金額前面的幣別符號 */
  sym: string
  suggestedAmount?: number
  /** 有連動、還在庫存裡、而且還沒補過的用品 */
  canRestock: boolean
  /** 這一筆已經記過帳 */
  logged: boolean
  /** 補庫存時順便問新買這一批的有效期限 */
  askExpiry?: boolean
  onRecord: (amount: number, restock: boolean, expiry: string) => void
  onRestockOnly: (expiry: string) => void
  onSkip: () => void
  /** 收合動畫結束，可以從畫面移除 */
  onDone: () => void
}) {
  const { t } = useTranslation()
  const uid = useId()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState(suggestedAmount != null ? String(suggestedAmount) : '')
  const [restock, setRestock] = useState(true)
  const [expiry, setExpiry] = useState('')
  const closing = useRef(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // 先以收合狀態放進畫面，下一個畫格再展開，轉場才看得到
  useEffect(() => {
    const id = requestAnimationFrame(() => setOpen(true))
    return () => cancelAnimationFrame(id)
  }, [])
  useEffect(() => {
    if (open && !logged) inputRef.current?.focus({ preventScroll: true })
  }, [open, logged])

  const finish = (action: () => void) => {
    if (closing.current) return
    closing.current = true
    action()
    setOpen(false)
    if (reducedMotion()) onDone()
    else setTimeout(onDone, CLOSE_MS)
  }

  const value = parseAmount(amount)
  const withRestock = canRestock && restock
  const submit = () => {
    if (logged || value == null) return
    finish(() => onRecord(value, withRestock, withRestock ? expiry : ''))
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      finish(onSkip)
    }
  }

  const btn =
    'follow-up-press inline-flex min-h-11 items-center justify-center gap-1 rounded-(--radius-control) px-3 text-[length:calc(13px*var(--fs))] font-bold min-[681px]:min-h-10 disabled:cursor-not-allowed disabled:opacity-50'

  return (
    <div className="follow-up-reveal" data-open={open || undefined} data-follow-up-bar>
      <div>
        {/* 同心圓角：外框圓角 = 內層按鈕與輸入框圓角（--radius-control）+ 內距 8px */}
        <div
          role="group"
          aria-label={`${title} · ${t('bridge.promptLedger')}`}
          onKeyDown={onKeyDown}
          className="mx-3 mb-2.5 grid gap-2 rounded-[calc(var(--radius-control)+8px)] border border-line bg-sage-light/45 p-2 tabular-nums"
        >
          <div className="flex flex-wrap items-center gap-2 px-1">
            <span className="text-[length:calc(13px*var(--fs))] font-semibold text-ink">{t('bridge.promptLedger')}</span>
            {logged && (
              <span data-follow-up-logged className="inline-flex items-center gap-1 rounded-full bg-sage-light px-2 py-0.5 text-[length:calc(11px*var(--fs))] font-bold text-sage-dark">
                <Icon name="check" className="size-[1.1em]" />
                {t('bridge.recordedBadge')}
              </span>
            )}
          </div>
          {!logged && (
            <label className="flex min-h-11 items-center gap-2 rounded-(--radius-control) border border-line bg-field px-3 focus-within:border-sage min-[681px]:min-h-10">
              <span aria-hidden className="text-[length:calc(13px*var(--fs))] text-muted">
                {sym}
              </span>
              <input
                ref={inputRef}
                id={`${uid}-amt`}
                className="follow-up-amount min-w-0 flex-1 bg-transparent text-[length:calc(15px*var(--fs))] font-semibold text-ink tabular-nums outline-none placeholder:text-muted"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                enterKeyHint="done"
                aria-label={t('bridge.amountPlaceholder')}
                placeholder={t('bridge.amountPlaceholder')}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    submit()
                  }
                }}
              />
            </label>
          )}
          {canRestock && !logged && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 px-1 text-[length:calc(13px*var(--fs))] text-ink min-[681px]:min-h-9">
              <input type="checkbox" className="size-4 accent-(--color-sage)" checked={restock} onChange={(e) => setRestock(e.target.checked)} />
              {t('bridge.alsoRestock')}
            </label>
          )}
          {canRestock && askExpiry && (restock || logged) && (
            <label className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1 px-1 text-[length:calc(13px*var(--fs))] text-ink">
              {t('inv.newExpiry.label')}
              <input type="date" data-new-expiry value={expiry} onChange={(e) => setExpiry(e.target.value)} className="min-h-11 rounded-(--radius-control) border border-line bg-field px-2 text-[length:calc(14px*var(--fs))] text-ink outline-none focus:border-sage" />
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            {!logged && (
              <button type="button" data-follow-up-save disabled={value == null} onClick={submit} className={`${btn} flex-1 bg-sage text-on-sage hover:bg-sage-dark`}>
                {t(withRestock ? 'bridge.saveAndRestock' : 'bridge.saveExpense')}
              </button>
            )}
            {canRestock && (
              <button type="button" data-follow-up-restock onClick={() => finish(() => onRestockOnly(expiry))} className={`${btn} border border-line bg-paper text-ink hover:bg-sage-light`}>
                {t('bridge.restockOnly')}
              </button>
            )}
            <button type="button" data-follow-up-skip onClick={() => finish(onSkip)} className={`${btn} text-muted hover:bg-sage-light hover:text-ink`}>
              {t('bridge.skip')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

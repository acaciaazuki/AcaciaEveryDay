import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BUDGET_MAX, DEFAULT_BUDGET } from '../core/expenses'
import { currencySymbol } from '../core/format'
import { useCurrency } from '../hooks/useCurrency'
import { monthlyBudgetOf, useAppStore } from '../store/useAppStore'
import { Icon } from './AcaciaIcons'
import { Button } from './Button'
import { Dialog } from './Dialog'

/**
 * 每月預算設定表單（記帳頁彈窗與設定頁共用）：
 * - 可自由輸入每期預算上限
 * - 可關閉「顯示預算進度條」（存為 0），不想被進度條催促時保持版面溫和清爽
 * - 可開啟「只將已購（已打勾）項目計入預算進度」，待買預估不會提早灌進百分比
 */
export function BudgetConfigFields({
  enabled,
  amountText,
  onlyPaid,
  error,
  onEnabledChange,
  onAmountChange,
  onOnlyPaidChange,
  onResetDefault,
  idPrefix = 'budget',
}: {
  enabled: boolean
  amountText: string
  onlyPaid: boolean
  error?: string
  onEnabledChange: (on: boolean) => void
  onAmountChange: (v: string) => void
  onOnlyPaidChange: (on: boolean) => void
  onResetDefault: () => void
  idPrefix?: string
}) {
  const { t, i18n } = useTranslation()
  const currency = useCurrency()
  const sym = currencySymbol(currency, i18n.resolvedLanguage ?? 'zh-TW')
  const inputId = `${idPrefix}-amount`

  return (
    <div className="grid gap-3">
      <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-ink">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => onEnabledChange(e.target.checked)}
          className="size-4 accent-sage"
        />
        {t('shopping.budgetConfig.show')}
      </label>

      {enabled ? (
        <div className="grid gap-3 rounded-(--radius-control) border border-line bg-field/50 p-3.5">
          <div className="grid gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={inputId} className="text-xs font-medium text-muted">
                {t('shopping.budgetConfig.amount', { sym })}
              </label>
              <button
                type="button"
                onClick={onResetDefault}
                className="text-[length:calc(11px*var(--fs))] font-semibold text-sage hover:text-sage-dark hover:underline"
              >
                {t('shopping.budgetConfig.reset')}
              </button>
            </div>
            <input
              id={inputId}
              type="number"
              inputMode="decimal"
              min={1}
              max={BUDGET_MAX}
              step="any"
              value={amountText}
              onChange={(e) => onAmountChange(e.target.value)}
              className="w-full min-w-0 rounded-(--radius-control) border border-line bg-paper px-3 py-2 text-sm text-ink tabular-nums outline-none focus:border-sage"
            />
            {error && <p className="text-xs text-[color:var(--hc-text-c2583d)]">{error}</p>}
          </div>

          <label className="grid cursor-pointer gap-1">
            <span className="flex items-center gap-2 text-xs font-semibold text-ink">
              <input
                type="checkbox"
                checked={onlyPaid}
                onChange={(e) => onOnlyPaidChange(e.target.checked)}
                className="size-4 accent-sage"
              />
              {t('shopping.budgetConfig.onlyPaid')}
            </span>
            <span className="pl-6 text-[length:calc(11px*var(--fs))] leading-relaxed text-muted">
              {t('shopping.budgetConfig.onlyPaidHint')}
            </span>
          </label>
        </div>
      ) : (
        <p className="rounded-(--radius-control) bg-sage-light/70 px-3 py-2.5 text-[length:calc(12px*var(--fs))] leading-relaxed text-sage-dark">
          {t('shopping.budgetConfig.hiddenHint')}
        </p>
      )}
    </div>
  )
}

/** 記帳頁預算區的小按鈕：顯示進度條時為小齒輪，隱藏進度條時為低調的「設定預算」膠囊按鈕 */
export function BudgetButton({ pill = false }: { pill?: boolean }) {
  const { t } = useTranslation()
  const settings = useAppStore((s) => s.settings)
  const setMonthlyBudget = useAppStore((s) => s.setMonthlyBudget)
  const setBudgetOnlyPaid = useAppStore((s) => s.setBudgetOnlyPaid)
  const current = monthlyBudgetOf(settings)
  const [open, setOpen] = useState(false)
  const [enabled, setEnabled] = useState(current > 0)
  const [amountText, setAmountText] = useState(String(current > 0 ? current : DEFAULT_BUDGET))
  const [onlyPaid, setOnlyPaid] = useState(Boolean(settings.budgetOnlyPaid))
  const [error, setError] = useState('')

  const openDialog = () => {
    const cur = monthlyBudgetOf(useAppStore.getState().settings)
    setEnabled(cur > 0)
    setAmountText(String(cur > 0 ? cur : DEFAULT_BUDGET))
    setOnlyPaid(Boolean(useAppStore.getState().settings.budgetOnlyPaid))
    setError('')
    setOpen(true)
  }

  const save = () => {
    if (!enabled) {
      setMonthlyBudget(0)
      setOpen(false)
      return
    }
    const num = Number(amountText)
    if (!Number.isFinite(num) || num <= 0 || num > BUDGET_MAX) {
      setError(t('shopping.budgetConfig.invalid'))
      return
    }
    setMonthlyBudget(num)
    setBudgetOnlyPaid(onlyPaid)
    setOpen(false)
  }

  return (
    <>
      {pill ? (
        <button
          type="button"
          onClick={openDialog}
          className="rounded-full border border-line bg-surface px-2.5 py-1 text-[length:calc(11px*var(--fs))] font-semibold whitespace-nowrap text-muted transition hover:border-sage hover:text-sage-dark"
        >
          {t('shopping.budgetConfig.setBtn')}
        </button>
      ) : (
        <button
          type="button"
          aria-label={t('shopping.budgetConfig.edit')}
          title={t('shopping.budgetConfig.edit')}
          onClick={openDialog}
          className="tap-target inline-grid size-[1.9em] place-items-center rounded-full text-[color:var(--hc-text-78867f)] hover:bg-sage-light hover:text-sage-dark"
        >
          <Icon name="settings" className="size-[1.4em]" />
        </button>
      )}
      {open && (
        <Dialog open onOpenChange={(o) => !o && setOpen(false)} title={t('shopping.budgetConfig.title')}>
          <BudgetConfigFields
            idPrefix="budget-dialog"
            enabled={enabled}
            amountText={amountText}
            onlyPaid={onlyPaid}
            error={error}
            onEnabledChange={(on) => {
              setEnabled(on)
              setError('')
            }}
            onAmountChange={(v) => {
              setAmountText(v)
              setError('')
            }}
            onOnlyPaidChange={setOnlyPaid}
            onResetDefault={() => {
              setEnabled(true)
              setAmountText(String(DEFAULT_BUDGET))
              setError('')
            }}
          />
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={save}>{t('common.save')}</Button>
          </div>
        </Dialog>
      )}
    </>
  )
}

/** 設定頁「每月記帳預算」面板：修改即套用儲存 */
export function BudgetSettingsPanel() {
  const settings = useAppStore((s) => s.settings)
  const setMonthlyBudget = useAppStore((s) => s.setMonthlyBudget)
  const setBudgetOnlyPaid = useAppStore((s) => s.setBudgetOnlyPaid)
  const current = monthlyBudgetOf(settings)
  const enabled = current > 0
  const [draftText, setDraftText] = useState<string | null>(null)
  const amountText = draftText ?? String(enabled ? current : DEFAULT_BUDGET)

  return (
    <BudgetConfigFields
      idPrefix="budget-settings"
      enabled={enabled}
      amountText={amountText}
      onlyPaid={Boolean(settings.budgetOnlyPaid)}
      onEnabledChange={(on) => {
        setDraftText(null)
        setMonthlyBudget(on ? DEFAULT_BUDGET : 0)
      }}
      onAmountChange={(v) => {
        setDraftText(v)
        const num = Number(v)
        if (Number.isFinite(num) && num > 0 && num <= BUDGET_MAX) setMonthlyBudget(num)
      }}
      onOnlyPaidChange={setBudgetOnlyPaid}
      onResetDefault={() => {
        setDraftText(null)
        setMonthlyBudget(null)
      }}
    />
  )
}

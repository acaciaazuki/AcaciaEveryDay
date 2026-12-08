import { useTranslation } from 'react-i18next'
import { DEFAULT_TEXT_COLOR } from '../core/categories'
import { getContrastRatio, hex6, isReadable, MIN_CONTRAST, suggestTextColor } from '../core/contrast'
import { useThemedColors } from '../theme/useThemedColors'
import { ColorSwatches, TextColorSwatches } from './ColorSwatches'

/**
 * 卡片顏色設定（行程、稍後辦、購物記帳、最愛地點、訂閱、庫存、防遺漏提醒共用）：
 * 卡片背景色與文字顏色的預設色票、自訂選色器、對比不足提示（可一鍵調整）與預覽。
 * 存的是日間色碼；深色模式下預覽與對比檢查用實際看到的夜間配色。
 */
export function CardColorPicker({
  bgColor,
  titleColor,
  previewText,
  showPreview = true,
  actual,
  onChange,
}: {
  bgColor?: string
  titleColor?: string
  /** 預覽卡片上的文字（通常是名稱），空白時顯示「預覽」 */
  previewText: string
  /** 表單其他地方已經有預覽時傳 false */
  showPreview?: boolean
  /**
   * 卡片實際會顯示的顏色（沒自訂時套用分類配色的頁面才需要，例如購物記帳）。
   * 對比提醒、一鍵調整與預覽都以這組顏色為準，確保提醒的和看到的一致。
   */
  actual?: { bg: string; text: string }
  onChange: (patch: { bgColor?: string; titleColor?: string }) => void
}) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  // 選色器顯示使用者存的值；對比檢查與預覽用卡片實際顯示的顏色
  const pickedBg = hex6(bgColor, '#ffffff')
  const pickedText = hex6(titleColor, DEFAULT_TEXT_COLOR)
  const bg = actual ? hex6(actual.bg, pickedBg) : pickedBg
  const text = actual ? hex6(actual.text, pickedText) : pickedText
  const shown = tc.card(bg, text)
  const readable = isReadable(shown.text ?? text, shown.bg ?? bg)
  const ratio = getContrastRatio(shown.text ?? text, shown.bg ?? bg)
  return (
    <div data-card-colors className="grid gap-3">
      <div className="grid gap-1.5 text-xs font-semibold text-muted">
        {t('tasks.form.color')}
        <ColorSwatches label={t('tasks.form.color')} value={bgColor} onChange={(c) => onChange({ bgColor: c.bg })} />
      </div>
      <div className="grid gap-1.5 text-xs font-semibold text-muted">
        {t('tasks.form.textColor')}
        <TextColorSwatches label={t('tasks.form.textColor')} value={titleColor ?? DEFAULT_TEXT_COLOR} onChange={(c) => onChange({ titleColor: c })} />
      </div>
      <div className="flex flex-wrap gap-4 text-xs font-semibold text-muted">
        <label className="inline-flex items-center gap-2">
          <input type="color" value={pickedBg} onChange={(e) => onChange({ bgColor: e.target.value })} className="size-8 cursor-pointer rounded-full border border-line bg-paper p-0.5" />
          {t('tasks.form.customBg')}
        </label>
        <label className="inline-flex items-center gap-2">
          <input type="color" value={pickedText} onChange={(e) => onChange({ titleColor: e.target.value })} className="size-8 cursor-pointer rounded-full border border-line bg-paper p-0.5" />
          {t('tasks.form.customText')}
        </label>
      </div>
      {!readable && (
        <div data-contrast-warning role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-(--radius-control) bg-[color:var(--hc-bg-f7f2e8)] px-3 py-2.5 text-[length:calc(12px*var(--fs))] text-[color:var(--hc-text-6f624a)]">
          <span className="min-w-0 flex-1">{t('tasks.form.lowContrast', { ratio: ratio ? ratio.toFixed(1) : '', min: MIN_CONTRAST })}</span>
          <button type="button" onClick={() => onChange({ titleColor: suggestTextColor(text, bg) })} className="font-bold text-sage-dark hover:underline">
            {t('tasks.form.autoContrast')}
          </button>
        </div>
      )}
      {showPreview && <div className="rounded-(--radius-control) border border-line px-4 py-3 text-sm font-bold" data-color-preview data-testid="card-color-preview" style={{ background: shown.bg, color: shown.text }}>
        {previewText || t('tasks.form.preview')}
      </div>}
    </div>
  )
}

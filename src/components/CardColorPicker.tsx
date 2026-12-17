import { useTranslation } from 'react-i18next'
import { isUnsetBg } from '../core/cardPalette'
import { useThemedColors } from '../theme/useThemedColors'
import { ColorSwatches, TextColorSwatches } from './ColorSwatches'

/**
 * 卡片顏色設定（行程、緩緩、購物記帳、固定支出、最愛地點、訂閱、庫存、防遺漏提醒共用）：
 * 背景色「預設」加 10 色、文字 10 色（見 core/cardPalette.ts）。
 * 深色模式是深色卡片配淺色字、淺色模式是淺色卡片配深色字，任何搭配對比都 ≥ 4.5，不需要對比提示或自訂選色器。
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
  /** 沒選背景色時卡片實際顯示的預設顏色（例如購物記帳的分類配色），預覽用 */
  actual?: { bg: string; text: string }
  onChange: (patch: { bgColor?: string; titleColor?: string }) => void
}) {
  const { t } = useTranslation()
  const tc = useThemedColors()
  const unset = isUnsetBg(bgColor)
  const shown = tc.picked(bgColor, titleColor) ?? (actual ? tc.card(actual.bg, actual.text) : tc.card('#ffffff', undefined))
  return (
    <div data-card-colors className="grid gap-3">
      <div className="grid gap-1.5 text-xs font-semibold text-muted">
        {t('tasks.form.color')}
        <ColorSwatches label={t('tasks.form.color')} value={bgColor} onChange={(c) => onChange({ bgColor: c.bg, titleColor: c.txt })} />
      </div>
      <div className="grid gap-1.5 text-xs font-semibold text-muted">
        {t('tasks.form.textColor')}
        {unset ? (
          <p data-text-color-hint className="font-normal">{t('tasks.form.textColorHint')}</p>
        ) : (
          <TextColorSwatches label={t('tasks.form.textColor')} value={titleColor} onChange={(c) => onChange({ titleColor: c })} />
        )}
      </div>
      {showPreview && (
        <div className="rounded-(--radius-control) border border-line px-4 py-3 text-sm font-bold" data-color-preview data-testid="card-color-preview" {...tc.pickedAttr(bgColor, titleColor)} style={{ background: shown.bg, color: shown.text }}>
          {previewText || t('tasks.form.preview')}
        </div>
      )}
    </div>
  )
}

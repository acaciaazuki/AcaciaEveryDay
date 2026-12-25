import { useTranslation } from 'react-i18next'
import { LANGUAGES } from '../i18n'

/** 開始使用之前的語言按鈕（歡迎畫面與同意面板共用） */
export function LanguageChips() {
  const { t, i18n } = useTranslation()
  return (
    <div role="radiogroup" aria-label={t('consent.language')} className="ml-auto flex flex-wrap justify-end gap-1">
      {LANGUAGES.map((l) => {
        const on = i18n.resolvedLanguage === l.code
        return (
          <button
            key={l.code}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => void i18n.changeLanguage(l.code)}
            className={`min-h-8 rounded-full border px-2.5 text-[length:calc(11px*var(--fs))] font-bold whitespace-nowrap transition-colors ${on ? 'border-sage bg-sage-light text-selected' : 'border-line bg-paper text-muted hover:bg-oat'}`}
          >
            {l.label}
          </button>
        )
      })}
    </div>
  )
}

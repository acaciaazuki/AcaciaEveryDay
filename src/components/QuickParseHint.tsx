import { useTranslation } from 'react-i18next'
import type { QuickParsed } from '../core/quickParse'

/** 快速新增欄下方的即時提示：認出日期或時間時，先讓使用者知道會排在哪一天幾點 */
export function QuickParseHint({ parsed, id }: { parsed: QuickParsed; id: string }) {
  const { t } = useTranslation()
  if (!parsed.date && !parsed.time) return null
  const when = [parsed.date ? `${Number(parsed.date.slice(5, 7))}/${Number(parsed.date.slice(8, 10))}` : '', parsed.time ?? ''].filter(Boolean).join(' ')
  return (
    <p id={id} data-quick-parse role="status" className="mt-1.5 text-[length:calc(11px*var(--fs))] font-semibold text-sage-dark">
      {t('tasks.quickParsed', { when, title: parsed.title })}
    </p>
  )
}

import { useTranslation } from 'react-i18next'
import { usePolicyDoc } from '../hooks/usePolicyDoc'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { PrivacyPolicy } from './PrivacyPolicy'

// 由 PrivacyLink 與 /privacy 路由延遲載入；政策全文再依目前語言按需載入（只下載一種語言）
export default function PrivacyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useTranslation()
  const doc = usePolicyDoc()
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={doc?.title ?? t('privacy.link')} wide>
      <PrivacyPolicy />
      <div className="mt-5 flex justify-end border-t border-line pt-3">
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          {t('privacy.close')}
        </Button>
      </div>
    </Dialog>
  )
}

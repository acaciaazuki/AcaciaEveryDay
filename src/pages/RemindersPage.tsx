import { Icon } from '../components/AcaciaIcons'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { notifyState, requestNotify, type NotifyState } from '../adapters/notify'
import { Button } from '../components/Button'
import { IconButton, PageAddButton } from '../components/IconButton'
import { BellIcon, InfoIcon } from '../components/ToolbarIcons'
import { PageHead } from '../components/PageHead'
import { ReminderDialog } from '../components/ReminderDialog'
import { whenText } from '../components/reminderText'
import { hasCoords } from '../core/reminders'
import type { Reminder } from '../core/schema'
import { fireReminder } from '../hooks/useReminderMonitor'
import { subtle, useCardStyle } from '../hooks/useCardStyle'
import { useOpenFromUrl } from '../hooks/useOpenFromUrl'
import { useAppStore } from '../store/useAppStore'
import { useReminderRuntime } from '../store/useReminderRuntime'

export function RemindersPage() {
  const { t, i18n } = useTranslation()
  const reminders = useAppStore((s) => s.reminders)
  const updateReminder = useAppStore((s) => s.updateReminder)
  const removeReminder = useAppStore((s) => s.removeReminder)
  const status = useReminderRuntime((s) => s.status)
  const cardStyle = useCardStyle()
  const [editing, setEditing] = useState<Reminder | 'new' | null>(null)
  const [notify, setNotify] = useState<NotifyState>(notifyState)
  useOpenFromUrl(reminders, setEditing)

  return (
    <>
      {/* 頂部一列：左邊是縮短的定位與通知狀態（完整說明收進 i 圖示），右邊是新增按鈕 */}
      <PageHead
        title={t('reminders.title')}
        start={
          <section
            data-reminder-status
            aria-label={t('reminders.title')}
            className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-full border border-line bg-paper py-1 pr-1.5 pl-4 text-[length:calc(12px*var(--fs))] shadow-soft"
          >
            <span role="status" className="flex items-center gap-1.5 font-semibold">
              <span aria-hidden="true" className={`size-2 rounded-full ${status === 'watching' ? 'bg-sage' : 'bg-[color:var(--hc-bg-c9c4b6)]'}`} />
              <span aria-hidden="true">{t(`reminders.status.short.${status}`)}</span>
              <span className="sr-only">{t(`reminders.status.${status}`)}</span>
            </span>
            <span aria-hidden="true" className="text-line">|</span>
            <span className={notify === 'granted' ? 'text-muted' : 'text-[color:var(--hc-text-6f624a)]'}>
              <span aria-hidden="true">{t(`reminders.status.notifyShort.${notify}`)}</span>
              <span className="sr-only">{t(`reminders.status.notify.${notify}`)}</span>
            </span>
            <span className="flex items-center gap-1">
              <IconButton
                small
                label={t('reminders.status.webNote')}
                tip={t(`reminders.status.${status}`)}
                hint={[t(`reminders.status.notify.${notify}`), t('reminders.status.webNote')]}
                tipWide
                className="border-transparent! bg-transparent! text-muted"
              >
                <InfoIcon />
              </IconButton>
              {notify === 'default' && (
                <IconButton small label={t('reminders.status.enableNotify')} onClick={() => void requestNotify().then(setNotify)}>
                  <BellIcon />
                </IconButton>
              )}
            </span>
          </section>
        }
        actions={<PageAddButton icon="reminders" label={t('reminders.add')} hint={t('common.quickAddShortcut')} onClick={() => setEditing('new')} />}
      />

      {reminders.length === 0 ? (
        <div className="font-wenkai rounded-(--radius-card) bg-paper p-10 text-center text-muted shadow-card">{t('reminders.empty')}</div>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4">
          {reminders.map((r) => {
            const cs = cardStyle(r)
            return (
            <li key={r.id} style={cs} className={`grid content-start gap-3 rounded-(--radius-card) bg-paper p-5 shadow-card ${r.enabled ? '' : 'opacity-60'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="flex min-w-0 items-center gap-1.5 text-base font-bold">
                    <Icon name="pin" className="text-[color:var(--hc-text-5f7a70)]" />
                    <span className="truncate">{r.place}</span>
                  </h2>
                  <p className="mt-1 text-xs text-muted" style={subtle(cs)}>
                    {t(`reminders.card.${r.trigger}`)} · {t('reminders.card.radius', { m: r.radius })}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={r.enabled}
                  aria-label={`${t('reminders.card.enable')}：${r.place}`}
                  onClick={() => updateReminder(r.id, { enabled: !r.enabled })}
                  className={`tap-target relative h-6 w-11 shrink-0 rounded-full transition-colors ${r.enabled ? 'bg-sage' : 'bg-[color:var(--hc-bg-d5ddd9)]'}`}
                >
                  <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform ${r.enabled ? 'translate-x-5' : ''}`} />
                </button>
              </div>
              <p className="text-xs font-semibold text-[color:var(--hc-text-55645d)]" style={subtle(cs)}>{whenText(t, i18n.resolvedLanguage, r) + (r.start || r.end ? '' : ` · ${t('reminders.card.allDay')}`)}</p>
              <ul className="flex flex-wrap gap-1.5">
                {r.items.map((item) => (
                  <li key={item} className="rounded-full bg-sage-light px-3 py-1 text-xs font-semibold text-sage-dark">
                    {item}
                  </li>
                ))}
              </ul>
              {!hasCoords(r) && <p className="rounded-lg bg-weekend px-3 py-2 text-[length:calc(11px*var(--fs))] text-[color:var(--hc-text-7a6232)]">{t('reminders.card.noCoords')}</p>}
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => fireReminder({ reminder: r, kind: r.trigger })}>
                  {t('reminders.card.test')}
                </Button>
                <Button variant="ghost" className="ml-auto" onClick={() => setEditing(r)}>
                  {t('reminders.card.edit')}
                </Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    if (window.confirm(t('reminders.card.deleteConfirm'))) removeReminder(r.id)
                  }}
                >
                  {t('reminders.card.delete')}
                </Button>
              </div>
            </li>
            )
          })}
        </ul>
      )}

      {editing && <ReminderDialog key={editing === 'new' ? 'new' : editing.id} reminder={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

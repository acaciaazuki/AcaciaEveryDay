import { lazy, Suspense, type ComponentProps } from 'react'
import { dialogs } from '../app/prefetch'
import type { EventDialog as EventDialogType } from './EventDialog'
import type { InvoiceImportDialog as InvoiceImportDialogType } from './InvoiceImportDialog'
import type { RhythmDialog as RhythmDialogType } from './RhythmDialog'
import type { TaskDialog as TaskDialogType } from './TaskDialog'

// 對話框程式不放進首屏：第一次打開才下載（閒置時 prefetchPages 也會先下載好，離線時由 Service Worker 快取提供）
const EventDialogImpl = lazy(() => dialogs.event().then((C) => ({ default: C })))
const RhythmDialogImpl = lazy(() => dialogs.rhythm().then((C) => ({ default: C })))
const TaskDialogImpl = lazy(() => dialogs.task().then((C) => ({ default: C })))
const InvoiceImportDialogImpl = lazy(() => dialogs.invoiceImport().then((C) => ({ default: C })))

/** 新增／編輯行程（按需載入；下載中不顯示任何東西，避免閃一下） */
export function EventDialog(props: ComponentProps<typeof EventDialogType>) {
  return (
    <Suspense fallback={null}>
      <EventDialogImpl {...props} />
    </Suspense>
  )
}

/** 作息節奏設定（按需載入） */
export function RhythmDialog(props: ComponentProps<typeof RhythmDialogType>) {
  return (
    <Suspense fallback={null}>
      <RhythmDialogImpl {...props} />
    </Suspense>
  )
}

/** 新增／編輯待辦（按需載入；今天頁的時間軸與「順手完成」原地編輯用） */
export function TaskDialog(props: ComponentProps<typeof TaskDialogType>) {
  return (
    <Suspense fallback={null}>
      <TaskDialogImpl {...props} />
    </Suspense>
  )
}

/** 電子發票 CSV 批次匯入（按需載入；記帳簿與設定頁共用） */
export function InvoiceImportDialog(props: ComponentProps<typeof InvoiceImportDialogType>) {
  if (!props.open) return null
  return (
    <Suspense fallback={null}>
      <InvoiceImportDialogImpl {...props} />
    </Suspense>
  )
}

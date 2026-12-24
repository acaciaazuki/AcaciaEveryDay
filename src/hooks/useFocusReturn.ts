import { useCallback, useState } from 'react'

const focused = () => {
  const el = typeof document === 'undefined' ? null : document.activeElement
  return el instanceof HTMLElement && el !== document.body ? el : null
}

/**
 * 對話框關閉後把焦點還給打開它的按鈕（鍵盤與螢幕報讀器使用者才不會被丟回頁首）。
 * Radix Dialog 只會把焦點還給 <Dialog.Trigger>；我們的對話框多半由一般按鈕用 open 狀態開啟，
 * 所以在 open 由關轉開的那次 render（焦點還沒移進對話框，包含輸入框 autoFocus 的情況）記下原本的焦點，關閉時還回去。
 * 關閉的同時換成另一個對話框（例如記帳的「下一筆」）時不搶焦點，留給新的那一個。
 * 原本的元素已經不在畫面上（例如按的是被刪掉那一列的按鈕）時，交給 Radix 預設處理。
 */
export function useFocusReturn(open: boolean) {
  const [state, setState] = useState<{ open: boolean; from: HTMLElement | null }>({ open: false, from: null })
  if (open !== state.open) setState({ open, from: open ? focused() : state.from })
  const from = state.from
  const onCloseAutoFocus = useCallback(
    (e: Event) => {
      const others = [...document.querySelectorAll('[role="dialog"][data-state="open"]')]
      if (others.length > 0 && !others.some((d) => from?.isConnected && d.contains(from))) {
        e.preventDefault()
        return
      }
      if (from && from.isConnected) {
        e.preventDefault()
        from.focus({ preventScroll: true })
      }
    },
    [from],
  )
  return { onCloseAutoFocus }
}

import { useSyncExternalStore } from 'react'

const subscribe = (cb: () => void) => {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}

/** 目前是否連得上網路（瀏覽器的 navigator.onLine；不確定時當作在線） */
export const useOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine !== false, () => true)

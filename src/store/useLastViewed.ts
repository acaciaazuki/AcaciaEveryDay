import { create } from 'zustand'

/** 本期記帳清單的代號；年度記帳簿各期用那一期的開始日 */
export const CURRENT_LEDGER = 'current'

interface LastViewedState {
  /** 每一期各自記住最後點開的那一筆：週期代號 → 記帳 id */
  entries: Record<string, string>
  /** 年度記帳簿最後看的那一期（開始日） */
  period: string | null
  markEntry: (group: string, id: string) => void
  markPeriod: (start: string) => void
}

/**
 * 記帳看到哪裡：清單很長時，關掉編輯框還找得到剛剛那一筆。
 * 只放在記憶體（換頁再回來還在，重新整理就清空），不寫進使用者資料，也不會同步。
 */
export const useLastViewed = create<LastViewedState>()((set) => ({
  entries: {},
  period: null,
  markEntry: (group, id) => set((s) => ({ entries: { ...s.entries, [group]: id }, ...(group !== CURRENT_LEDGER && { period: group }) })),
  markPeriod: (period) => set({ period }),
}))

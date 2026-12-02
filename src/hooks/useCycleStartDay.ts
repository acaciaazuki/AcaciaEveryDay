import { cycleStartDayOf, useAppStore } from '../store/useAppStore'

/** 目前的每月記帳結算起始日（沒設定或格式壞掉時是預設的 10 日） */
export const useCycleStartDay = () => useAppStore((s) => cycleStartDayOf(s.settings))

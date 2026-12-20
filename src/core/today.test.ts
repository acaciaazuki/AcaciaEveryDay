import { describe, expect, it } from 'vitest'
import type { CalendarEvent, Task } from './schema'
import { settingsSchema } from './schema'
import { busyBlocksWithin, busyCarryOn, dayRhythm, dayTime, freeGap, greetingKey, isOvernightBlock, logicalToday, rhythmLength, rhythmTimes, busyBlocksOn, busyPeriodsOf, rhythmOn, remainingFree } from './today'

const ev = (start: string, end: string): CalendarEvent => ({ id: start, title: '', dateISO: '2026-11-21', start, end, note: '' })

describe('dayRhythm', () => {
  it('沒有行程時整段作息都是空檔', () => {
    expect(dayRhythm([])).toEqual({ busyMinutes: 0, freeMinutes: 960, totalMinutes: 960, start: '07:00', end: '23:00', extended: false })
  })
  it('重疊的行程只算一次；早於起床、晚於就寢的行程讓區間跟著延伸', () => {
    const r = dayRhythm([ev('06:00', '08:00'), ev('12:00', '13:30'), ev('13:00', '14:00'), ev('22:30', '23:59')])
    expect(r.busyMinutes).toBe(120 + 120 + 89)
    expect(r).toMatchObject({ start: '06:00', end: '23:59', extended: true, totalMinutes: 17 * 60 + 59 })
  })
  it('05:00 的行程、作息 06:00 起床：從 05:00 起算，不再被切掉', () => {
    const r = dayRhythm([ev('05:00', '06:00'), ev('09:00', '10:00')], '06:00', '23:00')
    expect(r).toMatchObject({ start: '05:00', end: '23:00', extended: true, busyMinutes: 120, totalMinutes: 18 * 60 })
  })
  it('行程都在作息內時不延伸', () => {
    expect(dayRhythm([ev('09:00', '10:00')], '06:00', '23:00')).toMatchObject({ start: '06:00', end: '23:00', extended: false })
  })
  it('忽略沒有時間或結束早於開始的行程', () => {
    expect(dayRhythm([ev('', ''), ev('10:00', '09:00')]).busyMinutes).toBe(0)
  })
})

describe('自訂作息', () => {
  it('沒設定時用預設 07:00–23:00', () => {
    expect(rhythmTimes({})).toEqual({ wake: '07:00', sleep: '23:00' })
    expect(rhythmTimes({ rhythm: { wake: '06:30', sleep: '22:00' } })).toEqual({ wake: '06:30', sleep: '22:00' })
  })
  it('依自訂時間計算', () => {
    expect(dayRhythm([ev('07:00', '08:00')], '06:30', '22:00')).toMatchObject({ busyMinutes: 60, freeMinutes: 870, totalMinutes: 930, extended: false })
  })
  it('就寢在隔天凌晨時，區間延伸到隔天', () => {
    expect(rhythmLength('09:00', '01:00')).toBe(16 * 60)
    const r = dayRhythm([ev('10:00', '11:00'), ev('22:00', '23:59')], '09:00', '01:00')
    expect(r.totalMinutes).toBe(960)
    expect(r.busyMinutes).toBe(60 + 119)
    expect(r).toMatchObject({ start: '09:00', end: '01:00', extended: false })
  })
  it('就寢在隔天凌晨時，當天凌晨的行程最多讓區間延伸到 24 小時', () => {
    const r = dayRhythm([ev('00:30', '02:00')], '09:00', '01:00')
    expect(r.totalMinutes).toBe(24 * 60)
    expect(r.start).toBe('01:00')
    expect(r.busyMinutes).toBe(60)
  })
  it('設定格式不對或起床等於就寢時當作沒設定', () => {
    expect(settingsSchema.parse({ rhythm: { wake: '7:00', sleep: '23:00' } }).rhythm).toBeUndefined()
    expect(settingsSchema.parse({ rhythm: { wake: '08:00', sleep: '08:00' } }).rhythm).toBeUndefined()
    expect(settingsSchema.parse({ rhythm: { wake: '06:00', sleep: '00:30' } }).rhythm).toEqual({ wake: '06:00', sleep: '00:30' })
  })
})

describe('greetingKey', () => {
  it('依時段給問候', () => {
    expect(greetingKey(8)).toBe('morning')
    expect(greetingKey(14)).toBe('afternoon')
    expect(greetingKey(19)).toBe('evening')
    expect(greetingKey(2)).toBe('night')
  })
})

describe('自訂固定時段', () => {
  it('舊資料的 workHours 轉成週一到週五的第 1 組，只在平日生效', () => {
    const settings = { workHours: { start: '09:00', end: '18:00' } }
    expect(busyPeriodsOf(settings)).toEqual([{ id: 'work', name: '', enabled: true, days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' }])
    // 2026-12-07 是星期一、12-05 星期六、12-06 星期日
    expect(busyBlocksOn(settings, '2026-12-07')).toEqual([{ id: 'work', name: '', start: '09:00', end: '18:00' }])
    expect(busyBlocksOn(settings, '2026-12-05')).toEqual([])
    expect(busyBlocksOn(settings, '2026-12-06')).toEqual([])
    expect(busyBlocksOn({}, '2026-12-07')).toEqual([])
  })

  it('依每組選的星期與啟用狀態決定當天有哪些時段，新設定優先於舊的 workHours', () => {
    const settings = {
      workHours: { start: '08:00', end: '17:00' },
      busyPeriods: [
        { id: 'a', name: '暑假', enabled: true, days: [0, 6], start: '13:00', end: '15:00' },
        { id: 'b', name: '補習', enabled: true, days: [6], start: '09:00', end: '11:00' },
        { id: 'c', name: '出國旅遊', enabled: false, days: [6], start: '07:00', end: '22:00' },
      ],
    }
    expect(busyBlocksOn(settings, '2026-12-05').map((b) => b.name)).toEqual(['補習', '暑假'])
    expect(busyBlocksOn(settings, '2026-12-06').map((b) => b.name)).toEqual(['暑假'])
    expect(busyBlocksOn(settings, '2026-12-07')).toEqual([])
  })

  it('組別可以只設自己的起床與就寢時間，選到的星期改用組別的作息，多組時以前面的組別為準', () => {
    const settings = {
      rhythm: { wake: '06:00', sleep: '23:00' },
      busyPeriods: [
        { id: 'a', name: '暑假', enabled: true, days: [6], wake: '09:00', sleep: '01:00' },
        { id: 'b', name: '補習', enabled: true, days: [6], start: '13:00', end: '15:00', wake: '07:00', sleep: '22:00' },
        { id: 'c', name: '關閉', enabled: false, days: [0], wake: '10:00', sleep: '23:30' },
      ],
    }
    expect(rhythmOn(settings, '2026-12-05')).toEqual({ wake: '09:00', sleep: '01:00', from: '暑假' })
    expect(rhythmOn(settings, '2026-12-06')).toEqual({ wake: '06:00', sleep: '23:00' })
    // 只設作息的組別沒有忙碌區段
    expect(busyBlocksOn(settings, '2026-12-05').map((b) => b.name)).toEqual(['補習'])
  })

  it('空檔扣掉跟固定時段重疊的部分，多組彼此重疊只扣一次', () => {
    const work = [{ start: '09:00', end: '18:00' }]
    expect(freeGap('08:00', '10:00', work)).toBe(60)
    expect(freeGap('12:00', '14:00', work)).toBe(0)
    expect(freeGap('17:00', '19:00', work)).toBe(60)
    expect(freeGap('08:00', '19:00', [])).toBe(660)
    expect(freeGap('08:00', '20:00', [{ start: '10:00', end: '12:00' }, { start: '11:00', end: '13:00' }, { start: '18:00', end: '19:00' }])).toBe(12 * 60 - 4 * 60)
  })

  it('上班時段跟行程重疊只算一次', () => {
    const r = dayRhythm([{ start: '09:00', end: '18:00' }, { start: '12:00', end: '13:00' }, { start: '17:30', end: '19:00' }], '07:00', '23:00')
    expect(r.busyMinutes).toBe(600)
    expect(r.freeMinutes).toBe(360)
  })

  it('設定格式不對或開始不早於結束時當作沒設定，舊資料不會出錯', () => {
    const parse = (workHours: unknown) => settingsSchema.parse({ workHours }).workHours
    expect(parse({ start: '18:00', end: '09:00' })).toBeUndefined()
    expect(parse({ start: '9:00', end: '18:00' })).toBeUndefined()
    expect(parse('壞掉')).toBeUndefined()
    expect(parse({ start: '08:30', end: '17:30' })).toEqual({ start: '08:30', end: '17:30' })
  })

  it('自訂固定時段：格式不對的組別略過、最多保留 3 組，名稱與星期會整理', () => {
    const parse = (busyPeriods: unknown) => settingsSchema.parse({ busyPeriods }).busyPeriods
    expect(parse('壞掉')).toBeUndefined()
    const ok = (id: string) => ({ id, name: id, enabled: true, days: [5, 1, 1], start: '09:00', end: '10:00' })
    // 開始等於結束的組別略過（結束早於開始是跨午夜，見下方「跨午夜的自訂固定時段」）
    expect(parse([ok('a'), { ...ok('b'), start: '10:00' }, ok('c'), ok('d'), ok('e')])?.map((p) => p.id)).toEqual(['a', 'c', 'd'])
    expect(parse([ok('a')])?.[0].days).toEqual([1, 5])
    expect(parse([{ ...ok('a'), name: '很'.repeat(30) }])?.[0].name).toHaveLength(20)
    // 忙碌時段與作息都是選填，但只填一半或不合理時那一組會被略過
    const bare = { id: 'z', name: '', enabled: true, days: [1] }
    expect(parse([{ ...bare, wake: '07:00', sleep: '23:00' }])).toHaveLength(1)
    expect(parse([{ ...bare, wake: '07:00' }])).toEqual([])
    expect(parse([{ ...bare, wake: '07:00', sleep: '07:00' }])).toEqual([])
    expect(parse([{ ...bare, start: '09:00' }])).toEqual([])
  })
})

describe('remainingFree：今天從現在到就寢還剩的自由時間', () => {
  it('還沒起床：等於整天的空檔', () => {
    expect(remainingFree([], '07:00', '23:00', '06:00')).toBe(16 * 60)
  })
  it('晚上 19:30、沒有行程：只剩到 23:00 的 3.5 小時', () => {
    expect(remainingFree([], '07:00', '23:00', '19:30')).toBe(210)
  })
  it('正在進行中的行程只扣掉還沒過去的那一段', () => {
    // 18:30–20:30 的晚餐，現在 19:30：剩 20:30–23:00 的 2.5 小時
    expect(remainingFree([{ start: '18:30', end: '20:30' }], '07:00', '23:00', '19:30')).toBe(150)
  })
  it('過了就寢時間：0', () => {
    expect(remainingFree([], '07:00', '23:00', '23:30')).toBe(0)
  })
  it('就寢在隔天凌晨（01:00）：晚上 23:00 還剩 2 小時', () => {
    expect(remainingFree([], '07:00', '01:00', '23:00')).toBe(120)
  })
})

describe('dayTime：以清醒區間為一天、跨午夜依實際起訖計算（邊界案例表）', () => {
  const D = '2026-12-20'
  const at = (id: string, dateISO: string, start: string, end: string, x: Partial<CalendarEvent> = {}): CalendarEvent => ({ id, title: id, dateISO, start, end, note: '', ...x })
  const task = (p: Partial<Task> & { id: string }): Task => ({ title: p.id, loc: '', date: D, time: '', done: false, ...p })
  const h = (min: number) => min / 60
  const run = (events: CalendarEvent[], opts: { tasks?: Task[]; settings?: Parameters<typeof dayTime>[0]['settings']; iso?: string; now?: number } = {}) =>
    dayTime({ events, tasks: opts.tasks ?? [], settings: opts.settings ?? {} }, opts.iso ?? D, opts.now)
  const late = { rhythm: { wake: '07:00', sleep: '01:00' } }

  it('1. 單日行程 09:00–10:00：15 小時', () => {
    expect(h(run([at('a', D, '09:00', '10:00')]).freeMinutes)).toBe(15)
  })
  it('2. 今天 22:30 → 明天 02:00：15.5 小時，區間撐到 02:00', () => {
    const r = run([at('n', D, '22:30', '02:00', { endDateISO: '2026-12-21' })])
    expect(h(r.freeMinutes)).toBe(15.5)
    expect(r).toMatchObject({ start: '07:00', end: '02:00', extended: true })
  })
  it('3. 昨天 22:30 → 今天 02:00：不影響今天，16 小時，區間不往前撐到 00:00', () => {
    const r = run([at('n', '2026-12-19', '22:30', '02:00', { endDateISO: D })])
    expect(h(r.freeMinutes)).toBe(16)
    expect(r).toMatchObject({ start: '07:00', end: '23:00', extended: false })
  })
  it('4. 昨天 22:00 → 今天 08:00：只扣 07:00–08:00，15 小時', () => {
    const r = run([at('n', '2026-12-19', '22:00', '08:00', { endDateISO: D })])
    expect(h(r.freeMinutes)).toBe(15)
    expect(r.start).toBe('07:00')
  })
  it('5. 作息到 01:00、今天 23:30 → 明天 00:30：今天 17 小時，明天 18 小時（不會變成 24 小時）', () => {
    const e = [at('n', D, '23:30', '00:30', { endDateISO: '2026-12-21' })]
    expect(h(run(e, { settings: late }).freeMinutes)).toBe(17)
    expect(h(run(e, { settings: late, iso: '2026-12-21' }).freeMinutes)).toBe(18)
  })
  it('5b. 作息到 01:00 時，明天 00:30 開始的行程算在今天的區間裡，明天不重複扣', () => {
    const e = [at('m', '2026-12-21', '00:30', '01:30')]
    expect(h(run(e, { settings: late }).freeMinutes)).toBe(17.5)
    expect(h(run(e, { settings: late, iso: '2026-12-21' }).freeMinutes)).toBe(18)
  })
  it('6. 作息到 01:00、現在是隔天 00:30（還算今天）：剩 0.5 小時', () => {
    expect(h(run([], { settings: late, now: 24 * 60 + 30 }).remainingMinutes)).toBe(0.5)
  })
  it('7. 有時間的多日行程，今天是中間日：整天扣，0 小時', () => {
    expect(run([at('trip', '2026-12-19', '09:00', '17:00', { endDateISO: '2026-12-21' })]).freeMinutes).toBe(0)
  })
  it('8. 同上，今天是最後一天到 17:00：6 小時，作息不顯示延伸', () => {
    const r = run([at('trip', '2026-12-18', '09:00', '17:00', { endDateISO: D })])
    expect(h(r.freeMinutes)).toBe(6)
    expect(r.extended).toBe(false)
  })
  it('9–10. 整天行程（含多日）不扣時間', () => {
    expect(h(run([at('a', D, '', ''), at('b', '2026-12-19', '', '', { endDateISO: '2026-12-21' })]).freeMinutes)).toBe(16)
  })
  it('11. 每天重複 22:00 → 隔天 06:00：15 小時（延續段早於起床，今晚那段扣到 23:00 之後）', () => {
    const r = run([at('n', '2026-12-10', '22:00', '06:00', { endDateISO: '2026-12-11', recurrence: 'daily' })])
    expect(h(r.freeMinutes)).toBe(15)
    expect(r).toMatchObject({ start: '07:00', end: '06:00' })
  })
  it('12. 重疊的行程只扣一次：13 小時', () => {
    expect(h(run([at('a', D, '09:00', '11:00'), at('b', D, '10:00', '12:00')]).freeMinutes)).toBe(13)
  })
  it('13. 固定時段 09:00–18:00 加上其中的會議：7 小時', () => {
    const settings = { busyPeriods: [{ id: 'w', name: '', enabled: true, days: [0, 1, 2, 3, 4, 5, 6], start: '09:00', end: '18:00' }] }
    expect(h(run([at('m', D, '10:00', '11:00')], { settings }).freeMinutes)).toBe(7)
  })
  it('14. 現在 15:00：剩 7 小時（已過 7 小時）', () => {
    const r = run([at('a', D, '09:00', '10:00'), at('b', D, '16:00', '17:00')], { now: 15 * 60 })
    expect(h(r.remainingMinutes)).toBe(7)
    expect(h(r.freeMinutes - r.remainingMinutes)).toBe(7)
  })
  it('15. 05:00–06:00 的早起行程：區間從 05:00 起算，17 小時', () => {
    const r = run([at('a', D, '05:00', '06:00')])
    expect(h(r.freeMinutes)).toBe(17)
    expect(r).toMatchObject({ start: '05:00', extended: true })
  })
  it('16. 22:00–23:30 超過就寢：15 小時', () => {
    expect(h(run([at('a', D, '22:00', '23:30')]).freeMinutes)).toBe(15)
  })
  it('17. 待辦 23:30、沒填時長：16.5 小時', () => {
    expect(h(run([], { tasks: [task({ id: 't', time: '23:30' })] }).freeMinutes)).toBe(16.5)
  })
  it('18–19. 過了就寢剩 0；還沒起床時等於整天的空檔', () => {
    const e = [at('a', D, '09:00', '10:00')]
    expect(run(e, { now: 23 * 60 + 30 }).remainingMinutes).toBe(0)
    expect(run(e, { now: 6 * 60 }).remainingMinutes).toBe(run(e).freeMinutes)
  })
  it('20–22. 只有開始時間、結束不晚於開始的行程不扣', () => {
    expect(h(run([at('a', D, '09:00', ''), at('b', D, '10:00', '09:00')]).freeMinutes)).toBe(16)
  })
  it('沒有跨日行程、就寢在午夜前時，結果跟 dayRhythm 相同', () => {
    const evs = [at('a', D, '06:00', '08:00'), at('b', D, '12:00', '13:30'), at('c', D, '13:00', '14:00'), at('d', D, '22:30', '23:59')]
    const old = dayRhythm(evs)
    expect(run(evs)).toMatchObject({ busyMinutes: old.busyMinutes, freeMinutes: old.freeMinutes, totalMinutes: old.totalMinutes, start: old.start, end: old.end, extended: old.extended })
  })
})

describe('logicalToday：晚睡時到就寢才換日', () => {
  const late = { rhythm: { wake: '07:00', sleep: '01:00' } }
  it('作息到 01:00：00:30 還是前一天，現在換成前一天的分鐘數', () => {
    expect(logicalToday(new Date(2026, 11, 21, 0, 30), late)).toEqual({ iso: '2026-12-20', nowMin: 24 * 60 + 30 })
  })
  it('作息到 01:00：01:00 起換成新的一天', () => {
    expect(logicalToday(new Date(2026, 11, 21, 1, 0), late)).toEqual({ iso: '2026-12-21', nowMin: 60 })
  })
  it('就寢在午夜前時照常在 00:00 換日', () => {
    expect(logicalToday(new Date(2026, 11, 21, 0, 30), {})).toEqual({ iso: '2026-12-21', nowMin: 30 })
  })
})

describe('跨午夜的自訂固定時段（例如大夜班 22:00–06:00）', () => {
  // 2026-12-18 是週五、12-19 是週六
  const night = (end: string) => ({ busyPeriods: [{ id: 'n', name: '大夜班', enabled: true, days: [5], start: '22:00', end }] })
  const run = (settings: ReturnType<typeof night>, iso: string) => dayTime({ events: [], tasks: [], settings }, iso)

  it('設定可以存跨午夜的時段，開始等於結束仍然不行', () => {
    expect(settingsSchema.parse(night('06:00')).busyPeriods).toHaveLength(1)
    expect(settingsSchema.parse({ busyPeriods: [{ id: 'x', name: '', enabled: true, days: [1], start: '08:00', end: '08:00' }] }).busyPeriods).toEqual([])
  })

  it('週五 22:00 開始：週五扣到隔天 06:00（15 小時），區間撐到 06:00', () => {
    const r = run(night('06:00'), '2026-12-18')
    expect(r.freeMinutes / 60).toBe(15)
    expect(r.end).toBe('06:00')
  })

  it('週六凌晨延續的那段：06:00 結束早於起床，不影響週六；到 08:00 時扣 07:00–08:00', () => {
    expect(run(night('06:00'), '2026-12-19').freeMinutes / 60).toBe(16)
    expect(run(night('08:00'), '2026-12-19').freeMinutes / 60).toBe(15)
  })

  it('busyCarryOn 依前一天的星期判斷；busyBlocksWithin 把跨午夜的段落切在當天 00:00–24:00 之內', () => {
    expect(busyCarryOn(night('06:00'), '2026-12-19')).toEqual([{ id: 'n', name: '大夜班', start: '00:00', end: '06:00' }])
    expect(busyCarryOn(night('06:00'), '2026-12-20')).toEqual([])
    expect(busyBlocksWithin(night('06:00'), '2026-12-18')).toEqual([{ start: '22:00', end: '24:00' }])
    expect(busyBlocksWithin(night('06:00'), '2026-12-19')).toEqual([{ start: '00:00', end: '06:00' }])
    expect(isOvernightBlock({ start: '22:00', end: '06:00' })).toBe(true)
    expect(isOvernightBlock({ start: '09:00', end: '18:00' })).toBe(false)
  })
})

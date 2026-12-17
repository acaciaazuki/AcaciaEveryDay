import { describe, expect, it } from 'vitest'
import { canonical, mergeAppData, mergeAppDataWithDiff, sameAppData, sameContent, sampleId, TOMBSTONE_TTL, trackChanges } from './appMerge'
import { emptyAppData, type AppData, type Subscription, type Task } from './schema'

const task = (id: string, title = id, done = false): Task => ({ id, title, loc: '', date: '', time: '', done })
const place = (id: string): AppData['places'][number] => ({ id, name: id, cat: 'cafe', address: '', hours: '', note: '', url: '' })

/** 模擬一台裝置：從共同的起點開始，依序套用修改（每次修改都經過 trackChanges，就像 store 一樣） */
function device(start: AppData) {
  let data = start
  return {
    edit(at: number, patch: Partial<AppData>) {
      const next = { ...data, ...patch, updatedAt: at }
      data = { ...next, syncMeta: trackChanges(data, next, at) }
      return this
    },
    get data() {
      return data
    },
  }
}

const T0 = 1_700_000_000_000
/** 兩台裝置的共同起點：已經同步過一次，有三個待辦、兩個地點 */
const base = (): AppData => {
  const d = { ...emptyAppData(), tasks: [task('a'), task('b'), task('c')], places: [place('p1'), place('p2')], updatedAt: T0 }
  return { ...d, syncMeta: { base: T0, t: {}, del: {} } }
}
const titles = (d: AppData) => d.tasks.map((x) => x.title)

describe('主資料逐筆合併', () => {
  it('兩台裝置離線各自修改不同的紀錄：兩邊的修改都保留（不會整份被蓋掉）', () => {
    const phone = device(base()).edit(T0 + 10, { tasks: [task('a', 'a（手機改）'), task('b'), task('c')] })
    const laptop = device(base()).edit(T0 + 20, { tasks: [task('a'), task('b', 'b（筆電改）'), task('c')] })
    const merged = mergeAppData(phone.data, laptop.data, T0 + 30)
    expect(titles(merged)).toEqual(['a（手機改）', 'b（筆電改）', 'c'])
    expect(merged.updatedAt).toBe(T0 + 20)
  })

  it('行事曆每天的手動排序逐天合併：不同天各自保留，同一天較新的勝出，清除排序會同步過去', () => {
    const start = { ...base(), dayOrders: [{ date: '2026-12-30', ids: ['a', 'b'] }] }
    const phone = device(start).edit(T0 + 10, { dayOrders: [{ date: '2026-12-30', ids: ['b', 'a'] }, { date: '2026-12-31', ids: ['x', 'y'] }] })
    const laptop = device(start).edit(T0 + 20, { dayOrders: [] })
    const merged = mergeAppData(phone.data, laptop.data, T0 + 30)
    // 12/30 的排序筆電較晚清除，所以清除勝出；12/31 只有手機有，保留
    expect(merged.dayOrders).toEqual([{ date: '2026-12-31', ids: ['x', 'y'] }])
  })

  it('兩邊都改了同一筆：較新的修改勝出', () => {
    const phone = device(base()).edit(T0 + 10, { tasks: [task('a', '手機版'), task('b'), task('c')] })
    const laptop = device(base()).edit(T0 + 20, { tasks: [task('a', '筆電版'), task('b'), task('c')] })
    expect(titles(mergeAppData(phone.data, laptop.data, T0 + 30))[0]).toBe('筆電版')
    expect(titles(mergeAppData(laptop.data, phone.data, T0 + 30))[0]).toBe('筆電版')
  })

  it('離線新增的紀錄兩邊都保留；一邊刪除、另一邊沒動：刪除會同步過去', () => {
    const phone = device(base()).edit(T0 + 10, { tasks: [task('a'), task('b'), task('c'), task('手機新增')] })
    const laptop = device(base()).edit(T0 + 20, { tasks: [task('a'), task('c'), task('筆電新增')] })
    const merged = mergeAppData(phone.data, laptop.data, T0 + 30)
    expect(titles(merged).sort()).toEqual(['a', 'c', '手機新增', '筆電新增'].sort())
    expect(merged.syncMeta!.del['tasks:b']).toBe(T0 + 20)
  })

  it('一邊刪除、另一邊之後又修改：保留修改；刪除比修改晚：刪除', () => {
    const deletedEarly = device(base()).edit(T0 + 10, { tasks: [task('a'), task('c')] })
    const editedLater = device(base()).edit(T0 + 20, { tasks: [task('a'), task('b', '後來改的'), task('c')] })
    expect(titles(mergeAppData(deletedEarly.data, editedLater.data, T0 + 30))).toContain('後來改的')

    const editedEarly = device(base()).edit(T0 + 10, { tasks: [task('a'), task('b', '先改的'), task('c')] })
    const deletedLater = device(base()).edit(T0 + 20, { tasks: [task('a'), task('c')] })
    expect(titles(mergeAppData(editedEarly.data, deletedLater.data, T0 + 30))).toEqual(['a', 'c'])
  })

  it('順序：較新的排序為準，另一邊新增的接在後面', () => {
    const phone = device(base()).edit(T0 + 10, { places: [place('p2'), place('p1')] })
    const laptop = device(base()).edit(T0 + 20, { places: [place('p1'), place('p2'), place('p3')] })
    expect(mergeAppData(phone.data, laptop.data, T0 + 30).places.map((p) => p.id)).toEqual(['p2', 'p1', 'p3'])
  })

  it('設定逐欄位合併：手機改幣別、筆電改字體大小，兩個都保留；清掉的欄位也會同步', () => {
    const start = { ...base(), settings: { ...base().settings, holidayCountry: 'TW' } }
    const phone = device(start).edit(T0 + 10, { settings: { ...start.settings, currency: 'JPY' } })
    const { holidayCountry: _hc, ...withoutCountry } = start.settings
    void _hc
    const laptop = device(start).edit(T0 + 20, { settings: { ...withoutCountry, fontSize: 'lg' } })
    const merged = mergeAppData(phone.data, laptop.data, T0 + 30)
    expect(merged.settings).toMatchObject({ currency: 'JPY', fontSize: 'lg' })
    expect(merged.settings).not.toHaveProperty('holidayCountry')
  })

  it('合併結果跟順序無關：哪一台先合併都一樣', () => {
    const phone = device(base())
      .edit(T0 + 10, { tasks: [task('a', '手機'), task('b'), task('c'), task('x')] })
      .edit(T0 + 15, { places: [place('p2'), place('p1')] })
    const laptop = device(base()).edit(T0 + 20, { tasks: [task('a'), task('c', '筆電'), task('y')] })
    const ab = mergeAppData(phone.data, laptop.data, T0 + 30)
    const ba = mergeAppData(laptop.data, phone.data, T0 + 30)
    expect(canonical(ab.tasks.map((x) => x.id).sort())).toBe(canonical(ba.tasks.map((x) => x.id).sort()))
    expect(canonical(ab.syncMeta)).toBe(canonical(ba.syncMeta))
    expect(ab.places).toEqual(ba.places)
    // 再合併一次不會再改變（兩台同步後內容一致）
    expect(sameAppData(mergeAppData(ab, ba, T0 + 40), ab)).toBe(true)
    // 兩邊都已經刪掉的紀錄，刪除標記仍然保留（還沒同步的裝置不會把它帶回來）
    expect(mergeAppData(ab, ba, T0 + 40).syncMeta!.del).toHaveProperty('tasks:b')
    const stale = base()
    expect(titles(mergeAppData(mergeAppData(ab, ba, T0 + 40), stale, T0 + 50))).not.toContain('b')
  })

  it('舊版資料（沒有修改紀錄）：以整份 updatedAt 為每一筆的時間，只在一邊的紀錄保留不刪', () => {
    const legacyOld: AppData = { ...emptyAppData(), tasks: [task('a', '舊版'), task('only-old')], updatedAt: T0 }
    const legacyNew: AppData = { ...emptyAppData(), tasks: [task('a', '較新'), task('only-new')], updatedAt: T0 + 50 }
    const merged = mergeAppData(legacyOld, legacyNew, T0 + 60)
    expect(titles(merged).sort()).toEqual(['only-new', 'only-old', '較新'].sort())
    // 新版有修改紀錄、雲端是舊版：本機在舊版之後的修改勝出
    const upgraded = device({ ...legacyOld }).edit(T0 + 80, { tasks: [task('a', '新版改的'), task('only-old')] })
    expect(titles(mergeAppData(upgraded.data, legacyNew, T0 + 90))).toContain('新版改的')
  })

  it('太舊的刪除標記會清掉，修改紀錄不會無限長大', () => {
    const d = device(base()).edit(T0 + 10, { tasks: [task('a'), task('c')] })
    expect(mergeAppData(d.data, base(), T0 + 20).syncMeta!.del).toHaveProperty('tasks:b')
    expect(mergeAppData(d.data, d.data, T0 + 10 + TOMBSTONE_TTL + 1).syncMeta!.del).not.toHaveProperty('tasks:b')
  })
})

describe('修改紀錄 trackChanges', () => {
  it('只記錄真的有變的紀錄；內容相同但物件不同不算修改', () => {
    const start = base()
    const meta = trackChanges(start, { ...start, tasks: start.tasks.map((x) => ({ ...x })) }, T0 + 5)
    expect(meta.t).toEqual({})
    const meta2 = trackChanges(start, { ...start, tasks: [task('a', '改'), start.tasks[1]!, start.tasks[2]!] }, T0 + 5)
    expect(meta2.t).toEqual({ 'tasks:a': T0 + 5 })
  })

  it('刪除留下刪除標記；加回來時清掉；只有順序改變才記錄順序', () => {
    const start = base()
    const removed = trackChanges(start, { ...start, tasks: [task('a'), task('c')] }, T0 + 5)
    expect(removed.del).toEqual({ 'tasks:b': T0 + 5 })
    expect(removed.t).not.toHaveProperty('tasks:$order')
    const back = trackChanges({ ...start, tasks: [task('a'), task('c')], syncMeta: removed }, start, T0 + 6)
    expect(back.del).toEqual({})
    expect(back.t['tasks:b']).toBe(T0 + 6)
    expect(trackChanges(start, { ...start, places: [place('p2'), place('p1')] }, T0 + 7).t).toEqual({ 'places:$order': T0 + 7 })
  })

  it('舊資料第一次修改：開始記錄，之前的資料當作舊的 updatedAt', () => {
    const legacy: AppData = { ...emptyAppData(), tasks: [task('a')], updatedAt: T0 }
    expect(trackChanges(legacy, { ...legacy, tasks: [task('a'), task('b')] }, T0 + 5)).toEqual({ base: T0, t: { 'tasks:b': T0 + 5 }, del: {} })
  })

  it('還原快照當成現在的修改：之後跟雲端合併時以還原結果為準，不會被蓋掉', async () => {
    const { prepareRestore } = await import('./backup')
    const snapshot = base()
    // 快照之後：本機與雲端都改了 a、刪了 b
    const current = device(base()).edit(T0 + 100, { tasks: [task('a', '快照後改的'), task('c')] }).data
    const restored = prepareRestore(snapshot, T0 + 200, current)
    const merged = mergeAppData(restored, current, T0 + 300)
    expect(titles(merged)).toEqual(['a', 'b', 'c'])
  })
})

describe('效能：不必整份轉成字串比對', () => {
  it('sameContent 跟比較 canonical 字串的結果一致（不看 key 順序、undefined 的 key 視為不存在）', () => {
    const cases: [unknown, unknown][] = [
      [{ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 }],
      [{ a: 1, x: undefined }, { a: 1 }],
      [{ a: 1 }, { a: 2 }],
      [[1, 2], [2, 1]],
      [{ a: [] }, { a: {} }],
      [null, {}],
      [undefined, undefined],
      ['1', 1],
      [{ a: { b: null } }, { a: { b: null } }],
    ]
    for (const [x, y] of cases) expect(sameContent(x, y)).toBe(canonical(x) === canonical(y))
  })

  it('資料沒變時 trackChanges 回傳原本的修改紀錄（同一個物件），不重建', () => {
    const start = base()
    expect(trackChanges(start, { ...start, tasks: start.tasks.map((x) => ({ ...x })) }, T0 + 5)).toBe(start.syncMeta)
    expect(trackChanges(start, { ...start }, T0 + 5)).toBe(start.syncMeta)
    expect(trackChanges(start, { ...start, tasks: [...start.tasks, task('d')] }, T0 + 5)).not.toBe(start.syncMeta)
  })

  it('合併時順便判斷「跟本機／雲端一樣嗎」，結果跟整份比對（sameAppData）一致', () => {
    const scenarios: [AppData, AppData][] = []
    const b0 = base()
    scenarios.push([b0, base()])
    scenarios.push([device(base()).edit(T0 + 10, { tasks: [task('a', '改')] }).data, base()])
    scenarios.push([base(), device(base()).edit(T0 + 10, { tasks: [task('a', '改'), task('b'), task('c')] }).data])
    scenarios.push([device(base()).edit(T0 + 10, { places: [place('p2'), place('p1')] }).data, device(base()).edit(T0 + 20, { tasks: [task('x')] }).data])
    scenarios.push([device(base()).edit(T0 + 10, { settings: { ...b0.settings, currency: 'JPY' } }).data, base()])
    scenarios.push([device(base()).edit(T0 + 10, { invCats: { ...b0.invCats, order: ['z'] } }).data, device(base()).edit(T0 + 10, { invCats: { ...b0.invCats, order: ['y'] } }).data])
    // 同一時間各改一筆內容不同：用內容排序決定
    scenarios.push([device(base()).edit(T0 + 10, { tasks: [task('a', '甲'), task('b'), task('c')] }).data, device(base()).edit(T0 + 10, { tasks: [task('a', '乙'), task('b'), task('c')] }).data])
    // 舊資料沒有修改紀錄
    scenarios.push([{ ...emptyAppData(), tasks: [task('a')], updatedAt: T0 }, base()])
    // 已同步的結果再合併一次：兩邊都相同
    const once = mergeAppData(device(base()).edit(T0 + 10, { tasks: [task('a', '改')] }).data, base(), T0 + 20)
    scenarios.push([once, JSON.parse(JSON.stringify(once)) as AppData])
    for (const [local, remote] of scenarios) {
      for (const [x, y] of [[local, remote], [remote, local]] as const) {
        const r = mergeAppDataWithDiff(x, y, T0 + 50)
        expect(r.data).toEqual(mergeAppData(x, y, T0 + 50))
        expect(r.sameAsLocal).toBe(sameAppData(r.data, x))
        expect(r.sameAsRemote).toBe(sameAppData(r.data, y))
      }
    }
    expect(mergeAppDataWithDiff(once, JSON.parse(JSON.stringify(once)) as AppData, T0 + 50)).toMatchObject({ sameAsLocal: true, sameAsRemote: true })
  })
})

describe('自動帶入的範例', () => {
  const sub = (id: string, name = id): Subscription => ({ id, name, plan: '', cat: 'tools', cycle: 'monthly', amount: 100, currency: 'TWD', nextDate: '2026-12-10', payment: '', status: 'active', note: '' })
  const samples = () => [sub(sampleId('sub', 0), '範例 A'), sub(sampleId('sub', 1), '範例 B')]
  const fresh = (): AppData => ({ ...emptyAppData(), updatedAt: T0, syncMeta: { base: T0, t: {}, del: {} } })
  /** 跟 store 的 seedSubscriptions 一樣：帶入範例時修改時間記成「沒改過的範例」 */
  function seeded(start: AppData, at: number): AppData {
    const next = { ...start, subscriptions: [...start.subscriptions, ...samples()], subscriptionsSeeded: true, updatedAt: at }
    return { ...next, syncMeta: trackChanges(start, next, at, { sample: (k) => k.startsWith('subscriptions:sample-') }) }
  }
  const names = (d: AppData) => d.subscriptions.map((x) => x.name).sort()

  it('兩台裝置各自帶入範例：id 固定，合併後只有一份', () => {
    const merged = mergeAppData(seeded(fresh(), T0 + 10), seeded(fresh(), T0 + 20), T0 + 30)
    expect(names(merged)).toEqual(['範例 A', '範例 B'])
  })

  it('雲端是舊版範例（id 不同）：訪客模式自動帶入、沒改過的範例不保留，自己新增的訂閱保留', () => {
    const cloud = device(fresh()).edit(T0 + 10, { subscriptions: [sub('old-1', '舊範例')], subscriptionsSeeded: true }).data
    const guest = device(seeded(fresh(), T0 + 20)).edit(T0 + 30, { subscriptions: [...samples(), sub('mine', '我的訂閱')] }).data
    const r = mergeAppDataWithDiff(guest, cloud, T0 + 40)
    expect(names(r.data)).toEqual(['我的訂閱', '舊範例'])
    expect(r.sameAsLocal).toBe(false)
    // 合併結果再跟任一邊合併一次，結果不變（不會來回增減）
    expect(names(mergeAppData(r.data, cloud, T0 + 50))).toEqual(['我的訂閱', '舊範例'])
  })

  it('雲端早就刪掉範例：新裝置又自動帶入，刪除勝出，範例不會復活', () => {
    const cloud = device(seeded(fresh(), T0 + 10)).edit(T0 + 20, { subscriptions: [] }).data
    const phone = seeded(fresh(), T0 + 100)
    expect(mergeAppData(phone, cloud, T0 + 200).subscriptions).toEqual([])
  })

  it('改過的範例視為使用者自己的資料：保留', () => {
    const cloud = device(fresh()).edit(T0 + 10, { subscriptions: [sub('old-1', '舊範例')], subscriptionsSeeded: true }).data
    const edited = device(seeded(fresh(), T0 + 20)).edit(T0 + 30, { subscriptions: [sub(sampleId('sub', 0), '改成我的'), samples()[1]] }).data
    expect(names(mergeAppData(edited, cloud, T0 + 40))).toEqual(['改成我的', '舊範例'])
  })

  it('雲端從沒帶入過範例：本機的範例照常保留', () => {
    const cloud = device(fresh()).edit(T0 + 10, { tasks: [task('x')] }).data
    expect(names(mergeAppData(seeded(fresh(), T0 + 20), cloud, T0 + 30))).toEqual(['範例 A', '範例 B'])
  })
})

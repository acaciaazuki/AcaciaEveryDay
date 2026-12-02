import { describe, expect, it } from 'vitest'
import { acaciaPwa } from '../../scripts/vite-pwa'

/** 模擬一次建置：首屏檔案＋按需載入的 chunk（其他語系、隱私權政策、搜尋面板、對話框、授權全文分檔） */
const BUNDLE = [
  'assets/index-a1.js',
  'assets/index-a1.css',
  'assets/react-b2.js',
  'assets/ja-c3.js',
  'assets/ko-c4.js',
  'assets/policy.zh-TW-d1.js',
  'assets/policy.ja-d2.js',
  'assets/policy.en-d3.js',
  'assets/CommandPalette-e1.js',
  'assets/EventDialog-e2.js',
  'assets/RhythmDialog-e3.js',
  'assets/SettingsPage-e4.js',
  'assets/0-f1.js',
  'assets/f-f2.js',
  'assets/index-a1.js.map',
]

function generateSw(files = BUNDLE): string {
  const plugin = acaciaPwa() as unknown as {
    configResolved: (c: unknown) => void
    generateBundle: (this: { emitFile: (f: { fileName: string; source: string }) => void }, o: unknown, b: Record<string, unknown>) => void
  }
  plugin.configResolved({ root: process.cwd(), env: {} })
  let source = ''
  plugin.generateBundle.call({ emitFile: (f) => (source = f.source) }, {}, Object.fromEntries(files.map((f) => [f, {}])))
  return source
}

describe('Service Worker 預先快取清單（按需載入的 chunk 也要離線可用）', () => {
  it('所有 assets/ 底下的打包檔都會預先快取，包含延遲載入的語系、政策全文、搜尋面板與授權全文分檔', () => {
    const sw = generateSw()
    for (const f of BUNDLE.filter((x) => !x.endsWith('.map'))) expect(sw, f).toContain(`"/${f}"`)
    // sourcemap 不需要快取
    expect(sw).not.toContain('index-a1.js.map')
  })

  it('任何一個 chunk 改變時版本號就會變（新版 Service Worker 會重新下載全部）', () => {
    const v = (s: string) => /acacia-shell-([0-9a-f]+)/.exec(s)?.[1]
    const a = generateSw()
    const b = generateSw(BUNDLE.map((f) => f.replace('policy.ja-d2', 'policy.ja-d9')))
    expect(v(a)).toBeTruthy()
    expect(v(a)).not.toBe(v(b))
  })
})

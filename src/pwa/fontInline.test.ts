import { describe, expect, it } from 'vitest'
import { forbidInlineFontsPlugin, shouldInlineAsset } from '../../scripts/assets-inline'

type GenerateBundle = (this: { error: (msg: string) => never }, options: unknown, bundle: Record<string, unknown>) => void

/** 模擬建置輸出的 bundle 檢查：回傳檢查外掛丟出的錯誤訊息（沒有錯誤時回傳 null） */
function runCheck(bundle: Record<string, unknown>): string | null {
  const plugin = forbidInlineFontsPlugin()
  const generate = plugin.generateBundle as unknown as GenerateBundle
  try {
    generate.call({ error: (msg) => { throw new Error(msg) } }, {}, bundle)
    return null
  } catch (e) {
    return (e as Error).message
  }
}

describe('字型檔不內嵌成 data: 網址（CSP font-src 只允許 self）', () => {
  it('woff2／woff／ttf 等字型一律不內嵌，輸出成同源檔案', () => {
    expect(shouldInlineAsset('/x/node_modules/@fontsource/noto-sans-tc/files/noto-sans-tc-chinese-traditional-400-normal.woff2')).toBe(false)
    expect(shouldInlineAsset('/x/src/assets/fonts/acacia-sans-tw-latin.WOFF')).toBe(false)
    expect(shouldInlineAsset('/x/src/assets/fonts/font.ttf')).toBe(false)
  })

  it('其他資源沿用 Vite 預設，不強制改變', () => {
    expect(shouldInlineAsset('/x/src/assets/logo.png')).toBeUndefined()
    expect(shouldInlineAsset('/x/src/assets/fonts/readme.txt')).toBeUndefined()
  })

  it('建置檢查：CSS 內出現 data:font 網址時讓建置失敗', () => {
    const css = '@font-face{src:url(data:font/woff2;base64,AAAA) format("woff2")}'
    const message = runCheck({ 'assets/index-a1.css': { type: 'asset', source: css } })
    expect(message).toContain('assets/index-a1.css')
    expect(message).toContain('data:font')
  })

  it('建置檢查：字型是同源檔案（/assets/*.woff2）時通過', () => {
    const css = '@font-face{src:url(/assets/noto-sans-tc-abc.woff2) format("woff2")}'
    expect(runCheck({ 'assets/index-a1.css': { type: 'asset', source: css } })).toBeNull()
  })

  it('建置檢查：只看 CSS，非 CSS 檔案與 Uint8Array 內容也能正確處理', () => {
    const bytes = new TextEncoder().encode('@font-face{src:url(data:font/woff2;base64,AAAA)}')
    expect(runCheck({ 'assets/index-a1.js': { type: 'asset', source: 'data:font/woff2' } })).toBeNull()
    expect(runCheck({ 'assets/index-a1.css': { type: 'asset', source: bytes } })).toContain('data:font')
  })
})

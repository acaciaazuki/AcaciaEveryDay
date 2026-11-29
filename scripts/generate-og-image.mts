/**
 * 產生社群分享預覽圖 public/og-image.png（1200×630，Open Graph／Twitter Card 用）。
 * 枝條用 src/brand/acaciaArt.ts 的 branchArt（跟網站圖示同一份向量），字體用 DM Sans + Noto Sans TC。
 * LINE、Discord、Threads 等不支援 SVG 預覽圖，所以輸出 PNG。
 *
 * 執行：npm run og-image（需要 Playwright 的 Chromium，並能連到 Google Fonts）
 */
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { branchArt, toSvg } from '../src/brand/acaciaArt.ts'

async function loadChromium() {
  try {
    return (await import('playwright')).chromium
  } catch {
    const { execSync } = await import('node:child_process')
    const globalRoot = execSync('npm root -g').toString().trim()
    return createRequire(globalRoot + '/')('playwright').chromium
  }
}

const W = 1200
const H = 630
const html = `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@500;700&family=Noto+Sans+TC:wght@500;700;800&display=block" rel="stylesheet">
<style>
  * { margin: 0; box-sizing: border-box; }
  body { width: ${W}px; height: ${H}px; font-family: 'DM Sans', 'Noto Sans TC', sans-serif; color: #263633;
    background: radial-gradient(circle at 85% 15%, #dff2e9 0, #dff2e9 22%, transparent 55%), #f7faf8; position: relative; overflow: hidden; }
  .card { position: absolute; inset: 48px; border-radius: 28px; background: #ffffffcc; border: 1px solid #e3ece7; box-shadow: 0 20px 60px #3b3a300f; }
  .text { position: absolute; left: 112px; top: 118px; width: 600px; }
  .eyebrow { font-size: 26px; font-weight: 700; letter-spacing: 0.18em; color: #527b67; }
  h1 { margin-top: 16px; font-size: 70px; font-weight: 800; letter-spacing: -0.01em; line-height: 1.05; }
  p { margin-top: 26px; font-size: 26px; line-height: 1.6; color: #4c5c56; font-weight: 500; }
  .url { position: absolute; left: 112px; bottom: 96px; font-size: 24px; font-weight: 700; color: #527b67; }
  .art { position: absolute; right: 78px; top: 190px; width: 430px; }
  .dot { position: absolute; border-radius: 50%; background: #dff2e9; }
</style></head><body>
  <div class="card"></div>
  <div class="dot" style="width:90px;height:90px;right:150px;top:110px"></div>
  <div class="text">
    <div class="eyebrow">ACACIA EVERYDAY</div>
    <h1>你的日常，<br>慢慢來就好。</h1>
    <p>行事曆、今天的空檔、稍後辦、<br>購物記帳與最愛地點。<br>資料只存在你的裝置與自己的 Google Drive。</p>
  </div>
  <div class="url">acaciaeveryday.pages.dev</div>
  <div class="art">${toSvg(branchArt(2), { width: 430, height: 215 })}</div>
</body></html>`

const chromium = await loadChromium()
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
await page.setContent(html, { waitUntil: 'networkidle' })
await page.evaluate(() => document.fonts.ready)
writeFileSync(new URL('../public/og-image.png', import.meta.url), await page.screenshot({ type: 'png' }))
await browser.close()
console.log('已產生 public/og-image.png（1200×630）')

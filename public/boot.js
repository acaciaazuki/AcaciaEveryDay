/*
 * 開機腳本（index.html 在 <head> 以一般 script 載入，會在打包檔之前同步執行）。
 * 從 index.html 的內嵌腳本移出來：內容安全政策（CSP）的 script-src 就不需要開放 'unsafe-inline' 或內嵌雜湊。
 * 這個檔案不經過 Vite 打包，請維持簡單的寫法（var、function；能執行本站 ES modules 的瀏覽器都支援 catch {} 省略寫法）。
 */

/*
 * 1. 打包檔自我修復：部署期間瀏覽器可能拿到「不存在的打包檔」，Cloudflare Pages 會回 index.html（狀態 200），
 *    而 /assets/* 設了一年的 immutable 快取（public/_headers），之後每次開啟都讀到這份錯的快取，畫面停在載入圖。
 *    偵測到打包檔載入失敗時，略過快取重新下載這些檔案，再重新整理一次（同一個分頁只自動做一次，避免無限重整）。
 */
(function () {
  var KEY = 'acacia_asset_recover'
  var busy = false
  function recover(extra) {
    if (busy) return
    busy = true
    try {
      if (sessionStorage.getItem(KEY)) return
      sessionStorage.setItem(KEY, '1')
    } catch { return }
    var urls = (extra || []).slice()
    var els = document.querySelectorAll('script[type="module"][src], link[rel="modulepreload"][href], link[rel="stylesheet"][href^="/assets/"]')
    for (var i = 0; i < els.length; i++) urls.push(els[i].src || els[i].href)
    Promise.all(urls.map(function (u) { return fetch(u, { cache: 'reload' }).catch(function () {}) }))
      .then(function () { location.reload() })
  }
  // 主程式或預先載入的檔案失敗（例如 MIME 是 text/html）
  window.addEventListener('error', function (e) {
    var t = e.target
    var url = t && (t.src || t.href)
    if (url && /\/assets\//.test(url)) recover([url])
  }, true)
  // 點進頁面時才下載的檔案失敗（Vite 的動態載入錯誤）
  window.addEventListener('vite:preloadError', function (e) {
    var m = String((e.payload && e.payload.message) || '').match(/https?:\/\/[^\s'"]+\/assets\/[^\s'"]+/g)
    recover(m || [])
  })
  // 正常啟動後清掉記號，下次部署出問題時還能再自動修復一次
  window.addEventListener('load', function () {
    setTimeout(function () {
      if (!document.getElementById('boot-splash')) try { sessionStorage.removeItem(KEY) } catch {}
    }, 5000)
  })
})();

/* 2. 先套用上次選的字體大小，避免載入時畫面先閃一下標準大小 */
(function () {
  try {
    var scale = { sm: 0.9, md: 1, lg: 1.15, xl: 1.3 }[localStorage.getItem('acacia_font_size')]
    if (scale) document.documentElement.style.setProperty('--fs', String(scale))
  } catch {}
})();

/*
 * 3. 外觀主題（護眼深色模式）：在畫面出現前就設定好 data-theme、color-scheme 與 theme-color，
 *    深色模式開啟時不會先閃一下白色畫面，桌面 App 標題列與手機狀態列也直接是深色。
 *    規則與 src/core/theme.ts 相同：acacia_theme 是 'system' | 'light' | 'dark'，其他值當作跟隨系統。
 */
(function () {
  var pref = 'system'
  try {
    var saved = localStorage.getItem('acacia_theme')
    if (saved === 'light' || saved === 'dark' || saved === 'system') pref = saved
  } catch {}
  var systemDark = false
  try {
    systemDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
  } catch {}
  var theme = pref === 'system' ? (systemDark ? 'dark' : 'light') : pref
  var root = document.documentElement
  root.dataset.theme = theme
  root.style.colorScheme = theme
  var meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#131917' : '#f7faf8')
})();

/*
 * 4. 非阻塞啟用 Google 字型：index.html 的 #acacia-fonts 設為 media="print" 讓瀏覽器在背景下載、不擋首屏繪製；
 *    等樣式表下載完成（或快取已就緒）時立刻切成 media="all" 套用字型。
 */
(function () {
  function enableFonts() {
    var link = document.getElementById('acacia-fonts')
    if (!link) return
    if (link.sheet) {
      link.media = 'all'
      return
    }
    link.addEventListener('load', function () { link.media = 'all' }, { once: true })
  }
  if (document.readyState === 'loading' && document.addEventListener) document.addEventListener('DOMContentLoaded', enableFonts, { once: true })
  else enableFonts()
})();


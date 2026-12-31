# ✿ ACACIA Everyday

> **「你有幾件重要的事，還有足夠的空檔好好呼吸。」**

[![Live Demo](https://img.shields.io/badge/Live_Demo-acaciaeveryday.pages.dev-527b67?style=flat-square)](https://acaciaeveryday.pages.dev)
[![Tasks](https://img.shields.io/badge/Quick_Entry-%2Ftasks-dff2e9?style=flat-square&labelColor=263633)](https://acaciaeveryday.pages.dev/tasks)
[![Frontend](https://img.shields.io/badge/Stack-React_19_%2B_Vite-61dafb?style=flat-square&labelColor=263633)](https://react.dev/)
[![Privacy](https://img.shields.io/badge/Data-Local--First_%2B_Google_Drive_AppData-527b67?style=flat-square)](https://acaciaeveryday.pages.dev/privacy)

**ACACIA Everyday** 是一款溫柔、留白、無壓力的個人日常工具，把時間軸、行事曆、緩緩、記帳簿、庫存補給、最愛地點、防遺漏提醒與訂閱續費放在同一個地方。

🔗 **線上使用**：<https://acaciaeveryday.pages.dev>

- **溫柔的生產力**：不以塞滿行程為目標，而是告訴你今天還有多少自由時間。
- **隱私優先**：不用註冊就能完整使用，資料預設只存在你的裝置；登入 Google 後，也只同步到你自己 Google Drive 的應用程式專用資料夾。我們沒有伺服器或資料庫保存你的資料。
- **純個人工具**：沒有共享空間、成員或跨使用者同步。
- **6 種語言**：繁體中文、日文、英文、韓文、法文、德文。

## 目錄

- **認識 App**：[功能亮點](#-功能亮點)・[Roadmap](#-roadmap)
- **開發**：[技術架構](#-技術架構)・[本機開發](#-本機開發)・[環境變數](#-環境變數全部選填)・[資料夾](#-資料夾)・[資料欄位](#-資料欄位)・[視覺規範](#-視覺規範)
- **資料與同步**：[同步與衝突處理](#同步與衝突處理)・[備份、匯入與刪除資料](#備份匯入與刪除資料)・[隱私權政策與使用前同意](#隱私權政策與使用前同意)
- **發布**：[部署（Cloudflare Pages）](#部署cloudflare-pages)・[iOS App（Capacitor）](#ios-appcapacitor)
- **授權**：[授權](#授權)

---

## ✨ 功能亮點

| 頁面 | 網址 | 用途 |
| --- | --- | --- |
| 今天 | `/` | 今天的時間軸、自由時間與要留意的事，可選用薪水累積與寶寶月齡 |
| 行事曆 | `/calendar` | 月曆、行程與國定假日 |
| 緩緩 | `/tasks` | 沒有壓力的待辦清單 |
| 生活 | `/life` | 下列各功能的入口與一行現況（手機底部導覽用） |
| 記帳簿 | `/shopping` | 記帳、購物清單、預算與固定支出 |
| 庫存補給 | `/inventory` | 用品庫存、效期與更換提醒 |
| 最愛地點 | `/places` | 收藏店家、營業時間與筆記 |
| 防遺漏提醒 | `/reminders` | 到達或離開某地時，提醒要帶的東西 |
| 訂閱續費 | `/subscriptions` | 定期扣款與即將扣款提醒 |
| 設定 | `/settings` | 雲端同步、語言與字體、記帳與預算、功能開關、外觀與資料管理（每項收合成一行，點開才展開） |

### 今天

- **自由時間**：起床到就寢，扣掉行程、有時間的緩緩與固定時段（重疊只算一次）；看今天時只算從現在到就寢。
- **作息與固定時段**：可調整起床與就寢時間，另可設定最多 3 組固定時段（例如上班、大夜班），各自指定星期、忙碌時間或作息。
- **時間軸**：行程與有時間的緩緩排在一起，標出「現在」與「留給自己的空檔」；可切換單日、一週、兩週。
- **今天也要留意**：集中列出沒排時間的緩緩、當天扣款的訂閱，以及要補貨、快到期或該更換的用品。
- **順手完成**：快速記下小事，看得懂「明天下午三點去郵局」這類說法（繁中、日文、英文）。
- **近期訂閱續費提醒**：列出 3 天內的扣款，可直接記進記帳簿或取消。
- **薪水累積**（選用，到設定開啟）：顯示本月已經賺到多少，支援月薪與時薪；上班時間取自固定時段或行事曆上標記的「上班班次」，金額預設隱藏。依時間估算，不含加班費與假日加倍。
- **寶寶月齡**（選用，到設定填寫）：依稱呼與生日顯示幾個月又幾天大，最多 5 位。

### 行事曆

- **行程**：支援跨日、跨午夜、重複（每天、每週、平日、週末、自訂星期、每月、每年）與開始前提醒；重複行程可以略過某一天或設定結束日，修改時可選「只改這次」「這次和之後」或整個系列，過去的紀錄不會跟著變。薪水累積改用行事曆班次計算時，可把行程標成「上班班次」（批次新增也可以，夜班能跨午夜）。
- **調整日期與時間**：桌面版可拖曳改期；修改開始時間時，結束時間會跟著平移。
- **批次處理**：一次新增多天的行程，或批次修改時間、顏色、圖示，都可以復原。
- **當天清單**：可置頂、自訂順序，手機可左右滑動換日，也能一鍵到今天頁看那天的時間軸。
- **生活小圖示**：30 款圖示依標題自動配對，也可以自己選或輸入 Emoji。
- **國定假日**：可匯入各國假日（含補假與補班），連假畫成連續橫條。
- **每日回顧**：點開某一天可以看到行程、記帳合計、完成的緩緩，並寫當天的日記（自動儲存，也搜尋得到）。
- **其他資料一起看**：記帳、緩緩（含已完成）、訂閱扣款日與用品到期日會顯示在月曆上，格子裡依行程、緩緩、記帳的順序排；可匯入、匯出 `.ics`。

### 緩緩

- **日期分組**：待完成的項目分成「前幾天、今天、之後、不限期」，各組依日期與時間排序。
- **內容**：地點、備註、日期時間、預估時長、細項清單、卡片顏色與重複週期（完成後自動建立下一期）。
- **溫柔逾期**：前幾天沒做完的事不用紅字催促，可以「移到今天」或「退回不限期」。
- **行程與緩緩互轉**：「轉為正式行程」與「轉為緩緩」都會保留內容，並可復原。
- **庫存提醒**：低於安全庫存的用品收成一行放在清單上方，可一鍵加入購物清單。

### 記帳簿

- **新增方式**：單筆、多日（一次記好幾天，最多 92 筆）或固定週期；「常記品項」可帶入常用的分類、金額與付款方式。
- **購物清單**：與記帳是同一份清單，未打勾是「待買」，打勾是「已購」；買到時日期改成當天，可順便記金額、補回庫存並更新有效期限。
- **結算週期與預算**：每期起始日可選 1–31 日（預設 10 日），預算可調整、只計已購或隱藏，超支時顯示實際百分比與超出金額；過去各期自動收進年度記帳簿，還沒買到的待買項目與還沒收回的代墊會留在清單。
- **看到哪裡**：每一期的記帳都有編號，剛點開的那一筆與那一期會標出「剛剛看到這裡」；編輯視窗可以直接換上一筆、下一筆，有修改會先儲存。標記只留在目前開著的網頁，重新整理就清空。
- **固定支出**：房租、月費、分期等範本，頻率從每週到每年，每期勾選後一鍵帶入，也能批次管理。
- **篩選與搜尋**：依狀態、分類、付款方式、不含大額、不含固定支出篩選，並顯示篩選後合計。
- **代購／代墊**：標示「待轉帳」與「已結清」，並可只看還沒收回的款項。
- **修改與複製**：可「複製到今天」；從訂閱或固定支出來的帳，改金額時可以一併更新原本的設定（固定支出連同之後未付款的各期）；刪除後可復原。
- **預設貨幣**：可在設定從 8 種貨幣擇一（預設新台幣）；只換顯示的幣別，不換算匯率，已存的訂閱保留原本的幣別。
- **匯入與匯出**：匯入台灣電子發票 CSV（本機處理、不連網，自動去重與沖銷作廢發票），匯出 `.csv` 支出明細。

### 庫存補給

- **待處理清單**：預設只列出過期、快到期、該更換或低於安全庫存的用品，可切換看全部。
- **快速調整**：在清單上直接「使用」或「補充」，連續點按會合併成一則提示，可一次復原；補貨時會問新的有效期限，按「今天已更換」會從庫存扣 1。
- **分類**：可新增自訂分類並調整順序。

### 最愛地點

- **新增方式**：輸入店名線上搜尋營業時間與地址，或貼上 Google 地圖網址、座標（完整網址與座標在本機解析，不連網）；線上搜尋可在設定關閉。
- **查看**：顯示今日是否營業，可依距離或「今日營業」排序，並一鍵排入行程或開啟 Google 地圖。
- **防止重複**：遇到相似的店家或地址會先提醒，可改為編輯原本那一筆。

### 防遺漏提醒

- 依地點、星期與時段，在到達或離開時提醒要帶的隨身物品。

### 訂閱續費

- **費用總覽**：本月、年度預估與 7／15／30 天內即將扣款的項目。
- **記進記帳簿**：一鍵記帳，記過之後可以按「取消」移除；一段時間沒開 App 時，會列出已扣款但還沒記帳的項目。

### 全站功能

- **搜尋**：`⌘K`／`Ctrl+K` 搜尋所有資料；以 `+` 開頭可直接新增緩緩、行程或記帳。
- **快速新增**：按 `N` 開啟目前頁面的新增視窗；手機在底部導覽快速點兩下或長按。
- **外觀**：淺色、深色或跟隨系統，字體大小 4 段，卡片 10 色。
- **安裝與離線**：可安裝成電腦版 App（PWA），沒有網路也能使用本機資料。
- **雲端同步**：登入 Google 後逐筆合併；可隨時清除雲端副本，改回只存本機。
- **還原**：行程的「最近刪除」與緩緩的「回收桶」保留 30 天，另有自動備份快照。

---

## 🛠 技術架構

| 項目 | 採用 |
| --- | --- |
| 前端 | React 19（React Compiler）、TypeScript、Vite |
| 狀態與儲存 | Zustand；網頁版存 IndexedDB，iOS App 存檔案 |
| 登入與同步 | Google Identity Services、Google Drive API（`appDataFolder`） |
| 地點搜尋 | Cloudflare Worker 代理查詢 Google Places API |
| 部署 | Cloudflare Pages；Service Worker 只快取本站程式檔案 |
| iOS App | Capacitor，與網頁版共用同一份程式 |

## 🚀 本機開發

需要 Node.js 22。

```sh
npm install
npm run dev        # 本機開發（http://localhost:5173）
```

推送前必須全部通過：

```sh
npx tsc -b         # 型別檢查
npm run lint       # oxlint
npm test           # 單元測試（Vitest）
npm run build      # 正式建置，輸出到 dist/
```

其他指令：

| 指令 | 用途 |
| --- | --- |
| `npm run preview` | 預覽 `dist/` 的正式建置 |
| `npm run licenses` | 增減或升級套件後重新產生第三方授權清單 |
| `npm run icons` | 修改 `src/brand/` 的網站圖示後重新產生圖檔 |
| `npm run og-image` | 重新產生社群分享預覽圖 `public/og-image.png`（1200×630） |
| `npm run holidays` | 更新打包進 App 的國定假日資料 |
| `npm run ios:sync`／`ios:open` | 建置並同步到 iOS 專案／用 Xcode 開啟 |

## 🔑 環境變數（全部選填）

不設定也能執行，會使用內建的預設值。需要時把 [`.env.example`](.env.example) 複製成 `.env.local` 修改（不會進版控）。

| 變數 | 用途 | 沒設定時 |
| --- | --- | --- |
| `VITE_GOOGLE_CLIENT_ID` | Google 登入的 OAuth 用戶端 ID | 使用內建的 ID |
| `VITE_PLACES_PROXY_URL` | 地點搜尋代理（Cloudflare Worker）網址 | 使用內建的網址 |
| `VITE_SUPPORT_EMAIL` | 隱私權政策的支援信箱 | `acacia.qiqi@gmail.com` |

- `VITE_*` 會被打包進前端，**只能放公開設定**。Google Places 金鑰只放在 Worker 的 Secret。
- 地點搜尋的費用保護由 Worker 負責：只接受本站來源、每天最多 30 次、同一個 IP 每分鐘最多 5 次，超過時回 `429`。App 依回應內容提示「等一分鐘」（`rate_limited`）或「明天再試」（`daily_quota`）。

## 📁 資料夾

```
.agents/
  rules/      AI 代理開發與文件自動同步規則（Antigravity Workspace Rules）
scripts/      產生授權清單、網站圖示、國定假日資料的指令稿
src/
  app/        路由與 Layout（桌面側欄 / 手機底部導覽）
  pages/      各頁面
  components/ 共用元件
  hooks/      共用的 React hooks
  store/      Zustand store（主資料、同步、備份、提示）
  core/       資料結構與計算邏輯（純 TypeScript，不依賴 React）
  adapters/   儲存、Google 登入與 Drive、定位等平台相關程式
  pwa/        安裝入口與 Service Worker
  theme/      深淺色主題
  assets/     自託管字型
  brand/      網站圖示的向量圖（台灣相思樹）
  holidays/   打包進 App 的國定假日資料
  licenses/   第三方授權資料（npm run licenses 產生）
  i18n/       多語系設定與翻譯檔
  test/       測試用的假物件與設定
```

## 🗂 資料欄位

主資料的結構定義在 `src/core/schema.ts`（`SCHEMA_VERSION` 為 2）。以下列出需要特別說明的欄位；標 `?` 的是選填，舊資料沒有時套用預設行為，格式不對時當作沒有，不會讓整份資料載入失敗。

行程、緩緩、記帳、固定支出、最愛地點、防遺漏提醒、訂閱與用品都支援 `bgColor?`（卡片背景色）與 `titleColor?`（文字色）。

### 行程（`eventSchema`）

| 欄位 | 說明 |
| --- | --- |
| `endDateISO?` | 跨日行程的結束日；沒有或空字串代表單日 |
| `icon?` | 內建圖示代碼、Emoji 或 `'none'`（不顯示）；沒有時依標題自動配對 |
| `recurrence?` | `none`／`daily`／`weekly`／`monthly`／`yearly`；沒有該日期的月份取月底 |
| `weekDays?` | 每週重複的星期（`0` 是星期日），平日是 `[1,2,3,4,5]`；對應 `.ics` 的 `BYDAY` |
| `excludedDates?` | 重複行程略過的日期；對應 `.ics` 的 `EXDATE` |
| `untilISO?` | 重複的結束日，最後一期最晚在這一天開始；對應 `.ics` 的 `UNTIL` |
| `remindMinutes?` | 開始前幾分鐘提醒（0–1440）。只有 App 開著時才會提醒，錯過 10 分鐘以上不補 |
| `pinned?` | 在當天清單置頂 |
| `shift?` | 上班班次；薪水設定以行事曆班次計算時只算這些行程 |
| `deletedAt?` | 移到「最近刪除」的時間（毫秒），滿 30 天自動永久刪除 |

每天的手動排序另存在主資料的 `dayOrders`（`{ date, ids }[]`），不在 `ids` 裡的項目依時間排在後面。每天的日記存在 `diary`（`{ date, text }[]`，一天一篇、最多 5,000 字），清空就移除那一天。

### 緩緩（`taskSchema`）

| 欄位 | 說明 |
| --- | --- |
| `note?` | 備註，網址會變成可點的連結 |
| `durationMinutes?` | 預估時長（1–1440）；有時間但沒填時長時以 30 分鐘計算 |
| `subtasks?` | 細項 `{ id, title, done, t? }[]`，`t` 是修改時間，供逐項合併 |
| `recurrence?`／`weekDays?` | 同行程；完成時建立下一期，逾期很久才完成也只建立一期 |
| `nextId?` | 自動建立的下一期 id，避免重複建立 |
| `doneAt?` | 勾選完成的時間（毫秒），取消勾選時清掉；不限期的緩緩靠它放進行事曆的那一天 |
| `deletedAt?` | 移到「回收桶」的時間，滿 30 天自動永久刪除 |

### 記帳（`expenseSchema`）

購物清單與記帳是同一份資料（`shopping`），過去各期存在 `archives`。

| 欄位 | 說明 |
| --- | --- |
| `payment?` | 付款方式（自由輸入） |
| `recurringId?`／`recurringPeriod?` | 來自哪個固定支出、哪一期 |
| `subscriptionId?` | 來自哪個訂閱；同一個扣款日不會重複記帳 |
| `invoiceNo?` | 電子發票號碼（兩碼英文加八碼數字），用來去重；不存載具號碼與商店統編 |
| `sourceInventoryId?` | 從哪個用品加入購物清單 |
| `stockedItemId?`／`stockedQty?` | 補進哪個用品、補了多少，取消打勾時依此扣回 |
| `loggedAt?` | 在「順便記一筆」確認金額的時間，避免重複記帳 |
| `owedBy?`／`owedSettled?` | 幫誰代購／代墊，以及是否已結清 |

記帳與用品互不牽連刪除：刪除用品不影響帳目，刪除帳目也不會動到用品。

### 固定支出（`recurringSchema`）

| 欄位 | 說明 |
| --- | --- |
| `freq` | `weekly`／`biweekly`／`monthly`／`bimonthly`／`quarterly`／`semiannual`／`yearly`，預設每月 |
| `day` | 每月扣款日（1–31） |
| `start?` | 首次扣款日，每月以外的頻率依此推算 |
| `batchCount?` | 一次加入幾次扣款；上限依序為 52、26、12、12、8、4、2 |
| `batchMonths` | 舊欄位，固定存 `min(batchCount, 12)`，讓舊版 App 讀得進來 |
| `installments?` | 分期期數 |

### 用品（`inventoryItemSchema`）

| 欄位 | 說明 |
| --- | --- |
| `minStock` | 安全庫存，低於這個數量就提醒補貨 |
| `targetQuantity?` | 常備目標存量，用來計算建議購買數量；沒有時用 `minStock` |
| `defaultCategoryId?` | 記帳時預設的支出分類 |
| `lastUnitPrice?` | 上次記帳的單價，下次自動帶入 |
| `openedDate`／`paoMonths` | 開封日與開封後可用月數（0 代表不追蹤） |

### 設定（`settingsSchema`）

| 欄位 | 說明 |
| --- | --- |
| `fontSize` | 字體大小 `sm`／`md`／`lg`／`xl`，預設 `md` |
| `currency` | 預設貨幣代碼，預設 `TWD`，設定頁可選 8 種 |
| `holidayCountry?` | 匯入國定假日的國家代碼（兩碼大寫英文） |
| `placeSort?` | 最愛地點排序：`custom`／`category`／`distance`／`open` |
| `rhythm?` | 起床與就寢時間，預設 07:00–23:00 |
| `busyPeriods?` | 固定時段，最多 3 組 `{ id, name, enabled, days, start?, end?, wake?, sleep? }`；結束早於開始代表跨過午夜。取代舊欄位 `workHours?` |
| `cycleStartDay?` | 記帳結算起始日，預設 10 |
| `monthlyBudget?`／`budgetOnlyPaid?` | 每期預算（預設 20,000，`0` 為隱藏），以及是否只計已購 |
| `navOrder?` | 「收集與整理」的排序。項目定義在 `src/app/navSections.ts`，`key` 會存進使用者資料，**請勿改名** |
| `placeSearchOnline?` | `false` 時關閉地點線上搜尋 |
| `holidayBars?` | `false` 時連假不畫成橫條 |
| `pay?` | 薪水累積 `{ type, amount, accrual, source, periodIds, breakMinutes }`；沒有代表沒開啟，預設整個月累積、看固定時段、不扣休息。`type` 是月薪或時薪，`accrual` 是整個月或只在上班時間累積，`source` 是固定時段或行事曆班次（計算見 `src/core/pay.ts`） |
| `babies?` | 寶寶月齡 `{ id, name, birth }[]`，最多 5 位（計算見 `src/core/babyAge.ts`） |

## 🎨 視覺規範

介面顏色由 `src/index.css` 的 CSS 變數管理，新增元件時請沿用，不要另外寫死色碼。文字與底色的對比至少 4.5:1（WCAG AA）。

| 用途 | 變數 | 淺色 | 深色（森林夜色） |
| --- | --- | --- | --- |
| 主色／懸停 | `--color-sage`／`--color-sage-dark` | `#477461`／`#365f4f` | `#78ad96`／`#8abda7` |
| 頁面底色 | `--color-oat` | `#eaf0ea` | `#111a17` |
| 卡片 | `--color-paper` | `#f5f8f4` | `#1a2722` |
| 次要表面 | `--color-surface` | `#edf3ed` | `#22332c` |
| 輸入框 | `--color-field` | `#e9f0e9` | `#131d19` |
| 對話框 | `--color-elevated` | `#f8faf7` | `#1f2d27` |
| 邊框 | `--color-line` | `#d7e2d8` | `#30443a` |
| 主要／次要文字 | `--color-ink`／`--color-muted` | `#293a34`／`#56685f` | `#e7f0ea`／`#a4b6ab` |
| 選取底色／文字 | `--color-sage-light`／`--color-selected` | `#dcebe2`／`#315f4d` | `#254237`／`#b9ddca` |

- **卡片 10 色**：定義在 `src/core/cardPalette.ts`，每色各有深色與淺色模式的色碼。存檔一律存深色模式的色碼，切換外觀只轉換畫面。
- **字體**：主要介面用 LINE Seed TW（子集版 `Acacia Sans TW`），問候與空白頁提示用霞鶩文楷 TC，缺字用思源黑體 TC。全部自託管、按需下載，授權皆為 `OFL-1.1`。
- **圓角**：卡片 14px（`--radius-card`）、控制項 10px（`--radius-control`）。
- **版面**：681px 以上用左側導覽；手機用底部導覽，只有「今天、行事曆、緩緩、生活」四格。
- **品牌圖示（台灣相思樹）**：向量圖在 `src/brand/acaciaArt.ts`，修改後執行 `npm run icons`（需要 Playwright 的 Chromium），會重新產生圖檔並更新快取版本 `?v=`；忘記執行時測試會失敗。

---

## 同步與衝突處理

雲端只同步一個檔案：使用者自己 Google Drive `appDataFolder` 裡的 `acacia_data_v2.json`。合併邏輯在 `src/core/appMerge.ts`，流程在 `src/store/useSyncStore.ts`。

### 合併規則

- 每次修改都會在 `syncMeta` 記下那一筆的修改時間，刪除時留下刪除標記。
- 以**每一筆紀錄**為單位合併，取較新的版本；設定逐欄位比較，緩緩的細項逐項比較。
- 只在一邊存在、另一邊沒有刪除標記的紀錄一律保留，所以離線新增的資料不會遺失。
- 時間相同時刪除優先，再依內容排序，確保每台裝置的結果一致。
- 刪除標記保留 180 天（`TOMBSTONE_TTL`）；離線超過 180 天的裝置，刪掉的資料可能再出現。
- 還原快照視為「現在做的修改」。沒有 `syncMeta` 的舊資料，以整份的 `updatedAt` 當作修改時間。

### 同步流程

- 每次都是「下載 → 合併 → 上傳」。登入、修改資料、恢復連線時會同步；切回視窗且距上次超過 10 分鐘時也會。
- Drive API 沒有 `If-Match`，改用檔案的 `version` 檢查：上傳前發現版本變了就重新合併，最多重試 3 次。兩台裝置在同一瞬間上傳時，仍有極短的空窗。
- 換另一個 Google 帳號登入、而本機已有資料時，會先暫停並請使用者選擇「改用新帳號的資料」或「合併進新帳號」。

### 多個視窗

`src/store/crossWindow.ts` 處理同一台電腦同時開著 App 與瀏覽器分頁的情況：

- 存檔前先在 Web Locks 裡讀出最新資料並合併，舊視窗不會蓋掉新資料；完成後用 `BroadcastChannel` 通知其他視窗。
- 同一時間只有一個視窗上傳；登入狀態由各分頁共用。
- 清除本機資料時會凍結所有視窗的寫入；兩個視窗登入不同帳號時，先登入的那個停止同步。

### 保持登入（網頁版）

純前端登入拿不到 refresh token，權杖約一小時到期，而且只能由使用者點擊後更新。因此（`src/adapters/authSession.ts`）：

- 權杖只放在記憶體與該分頁的 `sessionStorage`；localStorage 只存「這台裝置有登入」的記號。
- 權杖到期時先向其他分頁借用。借不到又有修改要上傳時，才顯示「繼續同步」；按「稍後」後 10 分鐘內不再詢問。修改一律先存在本機。
- 瀏覽器封鎖第三方 Cookie 或追蹤防護較嚴時，可能需要重新選擇帳號。

## 備份、匯入與刪除資料

- **自動備份**：距上次超過 12 小時就在背景建立快照，存在 `acacia-backups`（最多 7 份）；已登入時另外上傳到 Drive 的 `acacia_backup_v2.json`。兩者都能在設定頁還原。
- **JSON**：完整資料的匯出與匯入。舊版（單一 HTML 檔）匯出的 JSON 也能匯入，分類會自動轉換。
- **匯入防護**（`src/core/importGuard.ts`）：拒絕超過 10 MB、單一清單超過 5 萬筆或巢狀過深的檔案，並丟掉 `__proto__` 這類危險的鍵。
- **外部連結**（`src/core/safeUrl.ts`）：使用者填的網址只接受 `http(s)`，另開視窗一律加上 `noopener noreferrer`。

| 操作 | 本機資料 | 雲端檔案 | Google 授權 |
| --- | --- | --- | --- |
| 僅中斷雲端連結（登出） | 保留 | 保留 | 撤銷 |
| 登出並清除這台電腦上的所有本機資料 | 刪除 | 保留 | 撤銷 |
| 清除雲端副本並停止同步 | 保留 | 刪除 | 撤銷 |
| 清理舊版遺留雲端檔 | 保留 | 只刪舊版檔案 | 保留 |
| 刪除所有資料 | 刪除 | 刪除（已登入時） | 撤銷 |

早期版本的共享行事曆已移除；舊的共享行程會在第一次開啟時轉成個人行程，轉換前先留一份快照（`src/store/legacySpacesMigration.ts`）。

## 隱私權政策與使用前同意

- 線上版：<https://acaciaeveryday.pages.dev/privacy>。全文在 `src/pages/privacy/`：`policy.zh-TW.ts`、`policy.ja.ts`、`policy.en.ts` 與 `policyExtra.ts`（韓、法、德），六種語言的結構由測試檢查是否一致。
- 儲存、同步、定位或對外連線有變更時，要一起檢查政策。內容有改就把 `src/core/consent.ts` 的 `PRIVACY_VERSION` 改成當天日期：政策的「最後更新」會跟著變，使用者也會被要求重新同意。
- 第一次使用或政策改版時，會先擋住整個 App（`src/components/ConsentGate.tsx`）。同意前不啟動 Google 登入、定位、備份、同步與離線快取。
- 第一次使用時，會先顯示歡迎畫面（`src/components/WelcomePreview.tsx`）：可以切換今天、行事曆、緩緩、記帳四個範例畫面，按「下一步」才進到同意面板。範例是寫死的，不讀也不存任何資料；政策改版重新同意、或直接打開 `/privacy` 時不顯示。
- 同意紀錄只存在這台裝置（`acacia-consent`），不同步，也不放進備份。

---

## 部署（Cloudflare Pages）

在 Cloudflare 後台 Workers & Pages → Create → Pages → Connect to Git，選這個 repo，設定：

| 項目 | 值 |
| --- | --- |
| Production branch | `main` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| 環境變數 | `NODE_VERSION` = `22` |

- 每個 PR 會自動產生預覽網址。
- `public/_redirects` 設定 SPA 路由，直接開 `/tasks` 等網址也能載入。
- 部署後還開著的舊分頁若載入不到新的打包檔，`public/boot.js` 會自動重新整理一次；仍然失敗時顯示「ACACIA 已經更新」畫面。

### 回應標頭

設定在 `public/_headers`，由 `src/app/headers.test.ts` 檢查。調整時注意：

- **Google 登入**：`Cross-Origin-Opener-Policy` 必須是 `same-origin-allow-popups`，改成 `same-origin` 會無法登入。
- **CSP 白名單**：預設只允許本站，另外開放 Google 登入、Drive API、撤銷授權與地點搜尋代理。更換 `VITE_PLACES_PROXY_URL` 時要把網域加進 `connect-src`，否則建置會失敗。
- **腳本**：`index.html` 不放內嵌腳本，開機程式都在 `public/boot.js`，所以不需要 `'unsafe-inline'`。
- **快取**：只有 `/assets/*` 長期快取；HTML、`/sw.js`、`/boot.js` 與 `manifest.webmanifest` 每次確認新版，`og-image.png` 快取一天。

### 上線檢查清單

新增或更換網域時逐項確認：

- [ ] **Google 登入**：在 Google Cloud Console 的 OAuth 用戶端，把新網址加進「已授權的 JavaScript 來源」（結尾不含斜線），否則會出現 `origin_mismatch`。預覽網址每次不同，**無法登入屬正常現象**。
- [ ] **地點搜尋**：把新網址加進 Cloudflare Worker 的 `ALLOWED_ORIGINS`，否則會回 `403`。
- [ ] **環境變數**：Production 與 Preview 都要設 `NODE_VERSION` = `22`，其餘見[環境變數](#-環境變數全部選填)。
- [ ] **實測**：登入 Google → 到設定頁點開「雲端同步」確認顯示「已同步」→ 搜尋一個地點 → 開啟 `/privacy` 確認內容。
- [ ] **GitHub 儲存庫 About**：描述、網站與 Topics 已填寫。

## iOS App（Capacitor）

同一份程式可以用 [Capacitor](https://capacitorjs.com/) 包成 iOS App（設定在 `capacitor.config.ts`）。

> **目前限制**：Google 不允許在 App 內嵌網頁登入，所以 iOS App 還不能使用 Drive 同步與雲端備份，其他功能正常。之後要支援得改用原生登入外掛。

### 資料存在哪裡

| 資料 | 網頁版 | iOS App |
| --- | --- | --- |
| 主資料 | IndexedDB | `Library/acacia/state/` 的 JSON 檔 |
| 快照 | IndexedDB（`acacia-backups`） | `Library/acacia/backups/` |
| 同意紀錄 | IndexedDB（`acacia-consent`） | Preferences（UserDefaults） |

- 不用 WebView 的 IndexedDB，因為系統空間不足時可能被清掉。`Library/` 會跟著 iCloud 備份。
- 寫入時先寫暫存檔再改名；檔案損毀時另存成 `.corrupt-<時間>`。
- 一律透過 `src/adapters/kv/` 與 `src/adapters/consentStorage.ts` 讀寫。

### 在 Mac 上建置

需要 Xcode。第一次執行（產生的 `ios/` 要 commit）：

```bash
npm install
npm run build
npx cap add ios
```

之後每次修改程式：

```bash
npm run ios:sync
npm run ios:open
```

### App Store 隱私標示

政策已寫明申報「不收集資料（Data Not Collected）」，送審前確認仍然成立：

- [ ] `package.json` 沒有追蹤、廣告、分析或當機回報套件。
- [ ] 地點搜尋的 Worker 由自己經營，而且不記錄搜尋字詞與 IP（關閉 Workers Logs／Logpush）。
- [ ] 同步只寫入使用者自己的 Google Drive。
- [ ] 資料保留期間與政策一致：最近刪除與回收桶 30 天（`TRASH_RETENTION_MS`）、刪除標記 180 天（`TOMBSTONE_TTL`）。

---

## 🗺 Roadmap

已完成：

- [x] 今天、行事曆、緩緩、生活
- [x] 薪水累積（月薪、時薪）與寶寶月齡
- [x] 記帳簿：購物清單、固定支出、多日新增、代購／代墊、電子發票匯入、CSV 匯出
- [x] 庫存補給、最愛地點、防遺漏提醒、訂閱續費
- [x] 全局搜尋、快速新增、6 種語言、深色模式
- [x] Google Drive 逐筆同步、保持登入、自動備份
- [x] 隱私權政策、使用前同意、刪除所有資料
- [x] 電腦版 App（PWA）與離線使用
- [x] iOS App 儲存層（Capacitor）

暫緩（目前只做網頁版）：

- [ ] iOS App 原生 Google 登入
- [ ] 行程提醒改用 iOS 本機排程通知

## 授權

Copyright © 2026 acaciaazuki

發布者：acacia

ACACIA Everyday 以 [GNU Affero General Public License v3.0 或更新版本](LICENSE)（`AGPL-3.0-or-later`）釋出，完整聲明見 [`NOTICE`](NOTICE)。

- 任何人都可以使用、研究、修改這份程式碼。
- 散布修改後的版本，或把它架成網站／服務給別人使用時，必須保留原作者的版權聲明、註明修改的地方，並以同樣的 AGPL 授權公開完整原始碼。
- 本程式不提供任何擔保。

第三方套件各自保有原本的授權，可在 App 的「第三方授權清單」查看。資料在 `src/licenses/`，增減或升級套件後要執行 `npm run licenses` 並一起提交；測試會檢查清單是否過期，並擋下隨網站發布的 GPL／AGPL 套件。出現新的授權類型時，再評估是否更新 `src/core/consent.ts` 的 `LICENSES_VERSION`，請使用者重新同意。

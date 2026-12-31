# ✿ ACACIA Everyday

> **「你有幾件重要的事，還有足夠的空檔好好呼吸。」**

[![Live Demo](https://img.shields.io/badge/Live_Demo-acaciaeveryday.pages.dev-527b67?style=flat-square)](https://acaciaeveryday.pages.dev)
[![Tasks](https://img.shields.io/badge/Quick_Entry-%2Ftasks-dff2e9?style=flat-square&labelColor=263633)](https://acaciaeveryday.pages.dev/tasks)
[![Frontend](https://img.shields.io/badge/Stack-React_19_%2B_Vite-61dafb?style=flat-square&labelColor=263633)](https://react.dev/)
[![Privacy](https://img.shields.io/badge/Data-Local--First_%2B_Google_Drive_AppData-527b67?style=flat-square)](https://acaciaeveryday.pages.dev/privacy)

**ACACIA Everyday** 是一款溫柔、留白、無壓力的個人日常工具。它把時間軸、行事曆、緩緩、記帳簿、庫存補給、最愛地點、防遺漏提醒與訂閱續費整合在同一個地方。

🔗 **線上使用**：<https://acaciaeveryday.pages.dev>

* **溫柔的生產力**：不以塞滿行程為目標，而是告訴你今天還有多少自由時間。
* **隱私優先**：免註冊即可完整使用，資料預設只存在你的裝置；登入 Google 後，也只同步到你自己 Google Drive 的應用程式專用資料夾。我們沒有任何伺服器或資料庫保存你的資料。
* **純個人工具**：沒有共享空間、成員管理或跨使用者同步功能。
* **多語系支援**：支援 6 種語言（繁體中文、日文、英文、韓文、法文、德文）。

---

## 目錄

* **認識 App**：[功能亮點](#-功能亮點) ・ [Roadmap](#-roadmap)
* **開發指南**：[技術架構](#-技術架構) ・ [本機開發](#-本機開發) ・ [環境變數](#-環境變數全部選填) ・ [資料夾結構](#-資料夾結構) ・ [資料欄位](#-資料欄位) ・ [視覺規範](#-視覺規範)
* **資料與同步**：[同步與衝突處理](#同步與衝突處理) ・ [備份、匯入與刪除資料](#備份匯入與刪除資料) ・ [隱私權政策與使用前同意](#隱私權政策與使用前同意)
* **部署與發布**：[部署（Cloudflare Pages）](#部署cloudflare-pages) ・ [iOS App（Capacitor）](#ios-appcapacitor)
* **授權**：[授權](#授權)

---

## ✨ 功能亮點

| 頁面 | 網址 | 用途 |
| :--- | :--- | :--- |
| **今天** | `/` | 今天的時間軸、自由時間與要留意的事，可選用薪水累積與寶寶月齡 |
| **行事曆** | `/calendar` | 月曆、行程與國定假日 |
| **緩緩** | `/tasks` | 沒有壓力的待辦清單 |
| **生活** | `/life` | 下列各功能的入口與一行現況（手機底部導覽用） |
| **記帳簿** | `/shopping` | 記帳、購物清單、預算與固定支出 |
| **庫存補給** | `/inventory` | 用品庫存、效期與更換提醒 |
| **最愛地點** | `/places` | 收藏店家、營業時間與筆記 |
| **防遺漏提醒** | `/reminders` | 到達或離開某地時，提醒要帶的東西 |
| **訂閱續費** | `/subscriptions` | 定期扣款與即將扣款提醒 |
| **設定** | `/settings` | 雲端同步、語言與字體、記帳與預算、功能開關、外觀與資料管理 |

### 核心模組說明

* **今天**
  * **自由時間**：從起床到就寢，扣掉行程、有時間的緩緩與固定時段（重疊只算一次）；看今天時只算從現在到就寢。
  * **作息與固定時段**：可調整起床與就寢時間，另設最多 3 組固定時段（例如上班、大夜班），各自指定星期、忙碌時間或作息。
  * **時間軸**：行程與有時間的緩緩排在一起，標出「現在」與「留給自己的空檔」；可切換單日、一週、兩週。
  * **今天也要留意**：集中列出沒排時間的緩緩、當天扣款的訂閱，以及要補貨、快到期或該更換的用品。
  * **順手完成**：快速記下小事，看得懂「明天下午三點去郵局」這類自然語言（繁中、日文、英文）。
  * **近期訂閱續費提醒**：列出 3 天內的扣款，可直接記進記帳簿或取消。
  * **薪水累積**（選用）：顯示本月估算已賺金額，支援月薪與時薪（不含加班費與假日加倍）；上班時間取自固定時段或行事曆的「上班班次」，金額預設隱藏。
  * **寶寶月齡**（選用）：依稱呼與生日顯示幾個月又幾天大，最多 5 位。

* **行事曆**
  * **行程管理**：支援跨日、跨午夜、重複週期（每天、每週、平日、週末、自訂星期、每月、每年）與開始前提醒。重複行程可略過特定日期、設定結束日，修改時可選「只改這次」「這次和之後」或整個系列。
  * **操作體驗**：桌面版支援拖曳改期；修改開始時間時結束時間會自動平移。支援批次新增多天或批次修改（可復原）。
  * **當天清單與圖示**：可置頂、自訂順序，手機可左右滑動換日。內建 30 款生活小圖示依標題自動配對，也支援自選或輸入 Emoji。
  * **國定假日與每日回顧**：可匯入各國假日（連假畫成連續橫條）。點開單日可看行程、記帳合計、完成的緩緩並撰寫日記（自動儲存且可搜尋）。
  * **跨模組整合**：記帳、緩緩（含已完成）、訂閱扣款日與用品到期日皆會顯示於月曆上；支援匯入與匯出 `.ics`。

* **緩緩（無壓力待辦）**
  * **日期分組與溫柔逾期**：分成「前幾天、今天、之後、不限期」。逾期項目不用紅字催促，可選擇「移到今天」或「退回不限期」。
  * **細項與循環**：支援地點、備註、預估時長、細項清單、卡片顏色與重複週期（完成後自動建立下一期）。
  * **互轉與提醒**：「轉為正式行程」與「轉為緩緩」皆會保留內容且可復原。低於安全庫存的用品會收成一行放在上方，一鍵加入購物清單。

* **記帳簿**
  * **單筆、多日與固定支出**：一次最多可記 92 筆；「常記品項」可帶入常用設定。固定支出支援每週到每年等頻率範本，可批次管理。
  * **購物清單合一**：未打勾為「待買」，打勾為「已購」；買到時自動改為當天日期，可順便記金額、補庫存並更新效期。
  * **結算週期與預算**：起始日可選 1–31 日（預設 10 日），預算可只計已購或隱藏。過去各期自動收進年度記帳簿。
  * **瀏覽標記與篩選**：剛點開的項目會暫時標示「剛剛看到這裡」（重新整理清空）。支援依狀態、分類、付款方式、大額、固定支出與代墊款項篩選。
  * **匯入與匯出**：可匯入台灣電子發票 CSV（本機處理，自動去重與沖銷作廢發票），並匯出 `.csv` 明細。設定頁提供 8 種預設貨幣（預設新台幣，不換算匯率）。

* **生活工具組**
  * **庫存補給**：預設只列出過期、快到期、該更換或低於安全庫存的用品。支援直接「使用／補充」（連續點按合併提示，可復原）與自訂分類。
  * **最愛地點**：支援線上搜尋營業時間與地址，或貼上 Google 地圖網址／座標（本機解析，不連網）。顯示今日是否營業，防重複提醒，可一鍵排入行程。
  * **防遺漏提醒**：依地點、星期與時段，在到達或離開時提醒要帶的隨身物品。
  * **訂閱續費**：總覽本月、年度預估與 7／15／30 天內扣款，一鍵記進記帳簿或取消。

* **全站功能**
  * **全局搜尋與快鍵**：`⌘K`／`Ctrl+K` 搜尋全站資料（以 `+` 開頭可直接新增）；按 `N` 開啟當頁新增視窗（手機長按或連點底部導覽）。
  * **外觀與離線**：淺色、深色或跟隨系統，4 段字體大小，10 色卡片。支援 PWA 安裝與離線使用。
  * **同步與還原**：登入 Google 後逐筆合併。行程的「最近刪除」與緩緩的「回收桶」保留 30 天，另有自動備份快照。

---

## 🛠 技術架構

| 項目 | 採用技術 |
| :--- | :--- |
| **前端** | React 19（React Compiler）、TypeScript、Vite |
| **狀態與儲存** | Zustand；網頁版存 IndexedDB，iOS App 存檔案 |
| **登入與同步** | Google Identity Services、Google Drive API（`appDataFolder`） |
| **地點搜尋** | Cloudflare Worker 代理查詢 Google Places API |
| **部署與離線** | Cloudflare Pages；Service Worker 僅快取本站程式檔案 |
| **iOS App** | Capacitor，與網頁版共用同一份程式 |

## 🚀 本機開發

需要 **Node.js 22**。

```sh
npm install
npm run dev        # 本機開發（http://localhost:5173）
```

推送前必須全部通過以下檢查：

```sh
npx tsc -b         # 型別檢查
npm run lint       # oxlint
npm test           # 單元測試（Vitest）
npm run build      # 正式建置，輸出到 dist/
```

| 其他指令 | 用途 |
| :--- | :--- |
| `npm run preview` | 預覽 `dist/` 的正式建置 |
| `npm run licenses` | 增減或升級套件後重新產生第三方授權清單 |
| `npm run icons` | 修改 `src/brand/` 的網站圖示後重新產生圖檔 |
| `npm run og-image` | 重新產生社群分享預覽圖 `public/og-image.png`（1200×630） |
| `npm run holidays` | 更新打包進 App 的國定假日資料 |
| `npm run ios:sync`／`ios:open` | 建置並同步到 iOS 專案／用 Xcode 開啟 |

## 🔑 環境變數（全部選填）

不設定也能執行，會使用內建預設值。需要時將 [`.env.example`](.env.example) 複製為 `.env.local` 修改（不會進版控）。

| 變數 | 用途 | 沒設定時 |
| :--- | :--- | :--- |
| `VITE_GOOGLE_CLIENT_ID` | Google 登入的 OAuth 用戶端 ID | 使用內建的 ID |
| `VITE_PLACES_PROXY_URL` | 地點搜尋代理（Cloudflare Worker）網址 | 使用內建的網址 |
| `VITE_SUPPORT_EMAIL` | 隱私權政策的支援信箱 | `acacia.qiqi@gmail.com` |

* `VITE_*` 會打包進前端，**只能放公開設定**。Google Places 金鑰只放在 Worker 的 Secret。
* 地點搜尋費用保護由 Worker 負責（只接受本站來源、每天上限 30 次、同 IP 每分鐘上限 5 次，超過回 `429`）。

## 📁 資料夾結構

```text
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

<details>
<summary><b>🗂 點此展開詳細「資料欄位」說明（src/core/schema.ts）</b></summary>

主資料結構定義在 `src/core/schema.ts`（`SCHEMA_VERSION` 為 2）。標 `?` 為選填；舊資料缺漏或格式錯誤時會自動降級，不影響載入。所有主要實體皆支援 `bgColor?`（卡片背景色）與 `titleColor?`（文字色）。

### 行程（`eventSchema`）
| 欄位 | 說明 |
| :--- | :--- |
| `endDateISO?` | 跨日行程結束日；空字串代表單日 |
| `icon?` | 內建圖示代碼、Emoji 或 `'none'`；沒有時依標題自動配對 |
| `recurrence?`／`weekDays?` | 重複頻率與星期（`0` 為週日），對應 `.ics` 的 `BYDAY` |
| `excludedDates?`／`untilISO?` | 略過日期與結束日，分別對應 `.ics` 的 `EXDATE` 與 `UNTIL` |
| `remindMinutes?` | 開始前提醒分鐘數（0–1440）；僅 App 開啟時觸發，錯過 10 分鐘不補 |
| `pinned?`／`shift?` | 置頂於當天清單／標記為上班班次（供薪水累積計算） |
| `deletedAt?` | 移至「最近刪除」的時間戳（毫秒），滿 30 天自動永久刪除 |

> 每天的手動排序另存於 `dayOrders`（`{ date, ids }[]`）；日記存於 `diary`（`{ date, text }[]`，最多 5,000 字）。

### 緩緩（`taskSchema`）
| 欄位 | 說明 |
| :--- | :--- |
| `note?`／`durationMinutes?` | 備註（自動轉連結）／預估時長（1–1440，有時間無時長時預設 30 分鐘） |
| `subtasks?` | 細項 `{ id, title, done, t? }[]`，`t` 供逐項合併 |
| `recurrence?`／`weekDays?`／`nextId?` | 完成時建立下一期，`nextId` 避免重複建立 |
| `doneAt?`／`deletedAt?` | 完成時間（供不限期緩緩顯示在行事曆）／回收桶時間（滿 30 天刪除） |

### 記帳（`expenseSchema`）
購物清單與記帳共用 `shopping`，過去各期存在 `archives`。
| 欄位 | 說明 |
| :--- | :--- |
| `payment?` | 付款方式（自由輸入） |
| `recurringId?`／`recurringPeriod?` | 關聯固定支出範本與期數 |
| `subscriptionId?` | 關聯訂閱；同扣款日不重複記帳 |
| `invoiceNo?` | 電子發票號碼（去重用，不存載具與統編） |
| `sourceInventoryId?`／`stockedItemId?`／`stockedQty?` | 來源用品、已補貨用品與數量（取消打勾時扣回） |
| `loggedAt?` | 確認金額時間，避免重複記帳 |
| `owedBy?`／`owedSettled?` | 代購／代墊對象與是否結清 |

### 固定支出（`recurringSchema`）
| 欄位 | 說明 |
| :--- | :--- |
| `freq`／`day`／`start?` | 頻率（預設每月）、扣款日（1–31）、首次扣款日 |
| `batchCount?`／`batchMonths` | 一次加入扣款次數／相容舊版欄位 |
| `installments?` | 分期期數 |

### 用品（`inventoryItemSchema`）
| 欄位 | 說明 |
| :--- | :--- |
| `minStock`／`targetQuantity?` | 安全庫存／常備目標存量（計算建議購買數量） |
| `defaultCategoryId?`／`lastUnitPrice?` | 記帳預設分類與上次單價 |
| `openedDate`／`paoMonths` | 開封日與開封後可用月數（0 為不追蹤） |

### 設定（`settingsSchema`）
| 欄位 | 說明 |
| :--- | :--- |
| `fontSize`／`currency` | 字體大小（預設 `md`）／預設幣別（預設 `TWD`） |
| `holidayCountry?`／`holidayBars?` | 國定假日國家代碼／連假是否畫成橫條 |
| `placeSort?`／`placeSearchOnline?` | 地點排序方式／是否允許線上搜尋 |
| `rhythm?`／`busyPeriods?` | 起床與就寢時間（預設 07:00–23:00）／固定時段（最多 3 組） |
| `cycleStartDay?`／`monthlyBudget?`／`budgetOnlyPaid?` | 結算起始日（預設 10）、預算（預設 20,000，`0` 為隱藏）、是否只計已購 |
| `navOrder?` | 「收集與整理」排序（`key` 定義於 `src/app/navSections.ts`，**勿改名**） |
| `pay?`／`babies?` | 薪水累積設定（`src/core/pay.ts`）／寶寶月齡（最多 5 位，`src/core/babyAge.ts`） |

</details>

## 🎨 視覺規範

介面顏色由 `src/index.css` 的 CSS 變數管理（文字與底色對比度至少 4.5:1，符合 WCAG AA）。

| 用途 | 變數 | 淺色模式 | 深色模式（森林夜色） |
| :--- | :--- | :--- | :--- |
| 主色／懸停 | `--color-sage`／`--color-sage-dark` | `#477461`／`#365f4f` | `#78ad96`／`#8abda7` |
| 頁面底色 | `--color-oat` | `#eaf0ea` | `#111a17` |
| 卡片／次要表面 | `--color-paper`／`--color-surface` | `#f5f8f4`／`#edf3ed` | `#1a2722`／`#22332c` |
| 輸入框／對話框 | `--color-field`／`--color-elevated` | `#e9f0e9`／`#f8faf7` | `#131d19`／`#1f2d27` |
| 邊框 | `--color-line` | `#d7e2d8` | `#30443a` |
| 主要／次要文字 | `--color-ink`／`--color-muted` | `#293a34`／`#56685f` | `#e7f0ea`／`#a4b6ab` |
| 選取底色／文字 | `--color-sage-light`／`--color-selected` | `#dcebe2`／`#315f4d` | `#254237`／`#b9ddca` |

* **卡片 10 色**：定義於 `src/core/cardPalette.ts`，存檔統一存深色模式色碼。
* **字體**：主要介面使用 LINE Seed TW（`Acacia Sans TW`）、問候語使用霞鶩文楷 TC、缺字使用思源黑體 TC（全部自託管，授權 `OFL-1.1`）。
* **圓角與版面**：卡片 14px、控制項 10px。681px 以上採左側導覽，手機採底部四格導覽。
* **品牌圖示**：台灣相思樹向量圖位於 `src/brand/acaciaArt.ts`，修改後需執行 `npm run icons`。

---

## 同步與衝突處理

雲端僅同步使用者自己 Google Drive `appDataFolder` 內的 `acacia_data_v2.json`（合併邏輯見 `src/core/appMerge.ts`，流程見 `src/store/useSyncStore.ts`）。

* **合併規則**：以「單筆紀錄」為單位合併（設定逐欄、細項逐項），取較新版本；單邊新增不遺失；刪除標記保留 180 天（`TOMBSTONE_TTL`）。時間相同時刪除優先。
* **同步流程**：「下載 → 合併 → 上傳」。利用檔案 `version` 進行樂觀鎖檢查（衝突最多重試 3 次）。切換帳號且本機有資料時會提示選擇「改用新帳號」或「合併」。
* **跨視窗協作**（`src/store/crossWindow.ts`）：利用 Web Locks 防止舊分頁覆蓋新資料，並透過 `BroadcastChannel` 同步狀態；清除本機資料時會凍結其他分頁寫入。
* **保持登入**（`src/adapters/authSession.ts`）：權杖僅存於記憶體與 `sessionStorage`，到期時先向其他分頁借用；借不到且有未上傳修改時才顯示「繼續同步」。

## 備份、匯入與刪除資料

* **自動備份**：距上次超過 12 小時即於背景建立快照，本機保留 7 份（`acacia-backups`），登入時另傳至 Drive 的 `acacia_backup_v2.json`。
* **JSON 匯入與安全防護**（`src/core/importGuard.ts`、`src/core/safeUrl.ts`）：支援舊版單檔 JSON 匯入；拒絕超過 10 MB、單一清單逾 5 萬筆或巢狀過深檔案，過濾危險鍵名。外部連結僅允許 `http(s)`。

| 操作 | 本機資料 | 雲端檔案 | Google 授權 |
| :--- | :---: | :---: | :---: |
| 僅中斷雲端連結（登出） | 保留 | 保留 | 撤銷 |
| 登出並清除這台電腦上的所有本機資料 | 刪除 | 保留 | 撤銷 |
| 清除雲端副本並停止同步 | 保留 | 刪除 | 撤銷 |
| 清理舊版遺留雲端檔 | 保留 | 只刪舊檔 | 保留 |
| 刪除所有資料 | 刪除 | 刪除（已登入時） | 撤銷 |

## 隱私權政策與使用前同意

* **政策內容**：線上版見 <https://acaciaeveryday.pages.dev/privacy>，六語系檔案位於 `src/pages/privacy/`。修改涉及儲存、同步或連線時需一併更新，並調整 `src/core/consent.ts` 的 `PRIVACY_VERSION`。
* **同意閘門**：首次使用或政策改版會由 `ConsentGate.tsx` 擋住，同意前不啟動任何外部連線與快取；首次開啟另顯示 `WelcomePreview.tsx` 靜態範例畫面。同意紀錄僅存本機（`acacia-consent`），不同步。

---

## 部署（Cloudflare Pages）

在 Cloudflare Workers & Pages → Create → Pages → Connect to Git 連結儲存庫：

* **Production branch**：`main`
* **Build command**：`npm run build`
* **Build output directory**：`dist`
* **環境變數**：`NODE_VERSION` = `22`（Production 與 Preview 皆需設定）

> **注意事項**：
> * `public/_headers` 的 `Cross-Origin-Opener-Policy` 須保持為 `same-origin-allow-popups` 才能正常登入 Google。
> * 新增或更換網域時，需同步將網域加入 Google Cloud Console「已授權的 JavaScript 來源」以及 Worker 的 `ALLOWED_ORIGINS`。

## iOS App（Capacitor）

共用同一份程式碼打包（設定見 `capacitor.config.ts`）。目前因 Google 政策限制，iOS 內嵌網頁尚未支援 Drive 同步與雲端備份，其餘功能皆正常。

* **本機儲存**：為避免系統清理 WebView IndexedDB，iOS 版主資料與快照存於 `Library/acacia/`（隨 iCloud 備份），同意紀錄存於 `UserDefaults`。
* **建置指令**：第一次執行 `npm install && npm run build && npx cap add ios`（`ios/` 需 commit）；後續修改執行 `npm run ios:sync` 與 `npm run ios:open`。
* **App Store 隱私標示**：維持「不收集資料（Data Not Collected）」，送審前需確認無追蹤套件、Worker 不記錄 Log，且資料保留期與政策一致（回收桶 30 天、刪除標記 180 天）。

---

## 🗺 Roadmap

**已完成**
* [x] 今天、行事曆、緩緩、生活
* [x] 薪水累積（月薪、時薪）與寶寶月齡
* [x] 記帳簿：購物清單、固定支出、多日新增、代購／代墊、電子發票匯入、CSV 匯出
* [x] 庫存補給、最愛地點、防遺漏提醒、訂閱續費
* [x] 全局搜尋、快速新增、6 種語言、深色模式
* [x] Google Drive 逐筆同步、保持登入、自動備份
* [x] 隱私權政策、使用前同意、刪除所有資料
* [x] 電腦版 App（PWA）與離線使用
* [x] iOS App 儲存層（Capacitor）

**暫緩（目前專注網頁版）**
* [ ] iOS App 原生 Google 登入
* [ ] 行程提醒改用 iOS 本機排程通知

## 授權

Copyright © 2026 acaciaazuki

ACACIA Everyday 以 [GNU Affero General Public License v3.0 或更新版本](LICENSE)（`AGPL-3.0-or-later`）釋出，完整聲明見 [`NOTICE`](NOTICE)。

* 任何人都可以使用、研究、修改這份程式碼。
* 散布修改後的版本，或架設成網站／服務提供給他人使用時，必須保留原作者版權聲明、註明修改處，並以同樣的 AGPL 授權公開完整原始碼。
* 本程式不提供任何擔保。

第三方套件授權可於 App 內「第三方授權清單」查看。增減或升級套件後請執行 `npm run licenses` 並提交更新（測試會阻擋隨網站發布的 GPL／AGPL 套件）。

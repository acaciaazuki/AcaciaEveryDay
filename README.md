# ✿ ACACIA Everyday

> **「你有幾件重要的事，還有足夠的空檔好好呼吸。」**

[![Live Demo](https://img.shields.io/badge/Live_Demo-acaciaeveryday.pages.dev-527b67?style=flat-square)](https://acaciaeveryday.pages.dev)
[![Tasks](https://img.shields.io/badge/Quick_Entry-%2Ftasks-dff2e9?style=flat-square&labelColor=263633)](https://acaciaeveryday.pages.dev/tasks)
[![Frontend](https://img.shields.io/badge/Stack-React_19_%2B_Vite-61dafb?style=flat-square&labelColor=263633)](https://react.dev/)
[![Privacy](https://img.shields.io/badge/Data-Local--First_%2B_Google_Drive_AppData-527b67?style=flat-square)](https://acaciaeveryday.pages.dev/privacy)

**ACACIA Everyday** 是一款主打「溫柔、留白、無壓力」的個人生活中樞 Web App。
不同於強調把時間填滿、容易引發焦慮的效率工具，ACACIA 把**每日時間軸、行事曆、緩緩、購物記帳、最愛地點、庫存與訂閱**整合在柔和的鼠尾草綠介面裡，幫你在忙碌與空白之間找回自己的生活節奏。

🔗 **線上體驗**：<https://acaciaeveryday.pages.dev>

---

## 🎯 核心理念

- **☁️ 溫柔的生產力**：不以塞滿行程為目標，而是動態計算今天「**還有多少自由時間**」，鼓勵適度留白。
- **🌿 All-in-One 生活中樞**：行程、待辦、購物記帳、地點收藏、庫存與訂閱一站整合，不必在好幾個 App 之間切換。
- **🔒 隱私優先、無自建後端（Local-First & Serverless Sync）**：預設只存在本機，離線也能完整使用；用 Google 帳號登入後，資料只透過 HTTPS 同步到你個人 Google Drive 的應用程式專用隱藏資料夾（`appDataFolder`）。我們沒有自己的伺服器或資料庫，看不到任何行程與帳務。
- **👤 純個人工具**：不做共享空間、成員或跨使用者同步，專心把一個人的日常整理好。

---

## ✨ 功能亮點

### 1. ◷ 今天（Today）
- **每日迎賓面板**：依時段給予溫柔問候，即時統計「行程數」、「待辦數」與「自由時間」（看今天時只算「從現在到就寢」還剩多少，晚上打開不會還顯示一整天的空檔）；面板底部整合作息（起床到就寢的範圍、已安排／空檔的細進度條與「調整」），點「自由時間」也能直接開啟作息設定。
- **留白時間軸**：依你設定的作息（預設 `07:00–23:00`）計算已安排時數；有行程早於起床或晚於就寢時，區間會延伸到行程起訖並註明原本作息。行程之間標示「☁️ 留給自己的空檔」。排了時間的今日待辦也會出現在時間軸（標示「待辦」，可直接一鍵打勾完成）並從自由時間扣除，跟行程重疊的時段只算一次。整天行程收成時間軸標題下方的小膠囊，15 分鐘以內（或只有開始時間）的行程畫成單行小節點，跟一般卡片區分。今天的時間軸會標出「現在」的位置。手機版問候卡片較緊湊，第一屏就看得到時間軸。
- **自訂固定時段（選填，最多 3 組）**：在作息設定裡為每組取名稱（例如上班、暑假、出國旅遊），勾選星期日到星期六的哪幾天，再設定這幾天的固定忙碌時段（例如 `08:30–17:30`）和／或自己的起床與就寢時間，可以各自啟用或關閉；忙碌時段在時間軸以淡色區段標示並顯示名稱，不會標成空檔；套用組別作息的日子，今天頁的作息區間會標出組別名稱（多組都設作息時以前面的組別為準）；自由時間＝起床到就寢 − 行程 − 固定時段（重疊只算一次）。舊版的平日上班時段會自動當作第 1 組（週一到週五）。
- **順手完成與近期訂閱提醒**：隨時記下腦中閃過的小事；3 天內即將續費的訂閱也會在今天頁溫柔提示，並可一鍵記進本期帳本。

### 2. ▦ 行事曆（Calendar）
- **柔和月曆**：跨日與跨午夜行程（月曆上畫成跨好幾格的連續橫條，標題只出現一次、跨週自動接續；不到 24 小時的跨午夜行程只在開始那天顯示完整時段，例如「21:30–00:30」）、週期重複行程（每天／每週／平日／週末／自訂星期幾／每月／每年，支援「只略過單日」請假而不刪掉整個系列，可設定開始前提醒（準時到一天前），也支援一鍵「複製行程」）、批次建立與批次管理日常行程（可批次修改時間、顏色、圖示並支援一鍵復原）、國定假日匯入（含補假與補班；連假連同相鄰週末畫成一條「春節連假」這樣的連續橫條，可在設定頁關閉改回每天一個假日標籤），購物記帳與有日期的「緩緩」待辦依日期連動顯示（已付款的帳目不劃線，只有沒金額的打勾才劃掉；記帳的標籤與圖示依分類顯示，例如交通是「行」與車子圖示）。手機月曆格子直接用小色塊標籤顯示行程標題（依格子高度決定顯示幾筆，放不下時顯示「+N」）；點日期從畫面底部彈出當天清單，可以按箭頭或左右滑動切換前後一天，也能直接在這天新增行程。當天清單可以把行程「置頂」（重複行程每天都置頂），也能用上移／下移按鈕自己排順序（每天各自記錄，月曆格子也照這個順序顯示，可一鍵「恢復依時間排序」）；「今天」頁的時間軸仍依時間排列。
- **可愛生活小圖示（30 款手帳貼紙）**：月曆行程膠囊標籤與國定假日一樣在標題前顯示可愛圖示；未手動指定時會依標題關鍵字自動對應（起床、就寢、用餐、飲料、點心、休閒、交通、醫療、美容、寵物、包裹、禮物、家務、帳務、證件、聯絡、社交等 30 款軟粉彩圖示；詞庫涵蓋「火鍋、星巴克、慢箋、看醫生、爬山、威秀、店到店取貨、55688」這類白話用語，同一個標題有多個關鍵字時會同時推薦）。圖示像手帳貼紙一樣鎖定原色：圓底用原始粉彩色、線條用固定的 `--icon-sticker-ink`，深淺色主題與自選卡片文字色下都不會被染色。新增、編輯、批次新增與批次管理共用**單行智慧圖示選擇器**：平時只有一列「自動（顯示已配對的圖示名稱）」＋ 3 顆依標題與備註即時推薦的候選圓鈕（不足時用最近常用與高頻圖示補滿）＋「無圖示」；按「更多圖示」展開後直接平鋪全部 30 款圖示，底部仍可直接輸入 Emoji（相容常見 Lucide 圖示名稱）。最近手動選過的內建圖示（最多 6 個）存在本機 localStorage 的 `acacia_recent_event_icons`，不會同步，「刪除所有資料」時一併清除。
- **純個人、保護隱私**：只有你自己的行事曆，行程與忙碌時段不會分享給任何人。（早期版本的共享空間與忙碌時段同步已整個移除，見下方「已移除的共享行事曆」。）
- **視覺客製化與資料進出口**：卡片背景色與文字色（各 10 色，依淺色／深色模式自動換成對比清楚的版本）、備註欄一鍵帶入已收藏的最愛地點、「最近刪除」30 天可還原，以及標準 `.ics` 行事曆匯入與匯出（含 `RRULE` 與 `EXDATE` 例外日）。

### 3. ☑ 緩緩（Tasks）
- **無壓力任務整理**：記錄名稱、地點（可一鍵從最愛地點帶入）、選填備註（網址自動轉安全可點擊連結，並納入 `⌘K` 全域搜尋）、預定日期時間、預估時長、細項清單（Checklist）與重複週期（每天／每週／平日／自訂星期幾／每月，完成後自動建立下一期）。
- **新增入口**：緩緩頁只用右上角「＋ 新增緩緩」按鈕（或快捷鍵 `N`）開啟新增視窗，不另外放快速新增輸入框，避免兩個入口重疊。
- **今天頁快速新增**：今天頁的「＋ 新增待辦」打完按 Enter 就加進「緩緩」；寫「明天下午三點去郵局」「週五交報告」「下週一 10:00 開會」「12/25 買禮物」這類說法會自動排好日期與時間（繁中、日文、英文），輸入時先提示會排在哪一天；沒寫日期時排在今天。
- **溫柔逾期重排**：前幾天沒做完的事不顯示刺眼紅字，可以一鍵「移到今天」或「退回不限期的緩緩」。
- **卡片顏色**：背景色與文字色各 10 色可選，任何搭配都清楚易讀，不需要對比提示。另有已完成摺疊區與 30 天回收桶。
- **庫存不足提醒**：低於安全庫存的用品收成一行放在清單上方（不擠掉待辦，展開狀態每台裝置各自記住），展開後一鍵加入購物清單。

### 4. 💰 購物記帳 & 🛒 購物清單（Ledger & Shopping）
- **自訂結算週期、彈性預算與歷史對帳**：每月結算起始日可以自己選（1–31 日，預設 10 日，也就是 10 日到次月 9 日），配合發薪日或信用卡結帳日；選 1 日就是自然月，選 29–31 日時沒有那一天的月份從月底開始，每一天都只屬於一期。每期預算上限可自由調整、選擇「只將已購項目計入預算進度」，或直接隱藏預算進度條；同時有已購與待買項目時會清楚列出「已購／待買預估」明細。已結束的週期自動歸檔成年度記帳本（內建跨期關鍵字搜尋、支援點擊任一筆歷史帳目直接回頭修改或刪除；補記上期日期時也會即時提示並自動展開對應歷史週期）。
- **插畫分類圖示與快速篩選**：飲食、服飾、居住、交通、教育、休閒、股票、貸款、保險等，「其他」可以自訂類別名稱；點選上方分類小計膠囊即可篩選該類別，清單標題列也支援「全部／待買／已購」切換。
- **購物清單**：新增一律用右上角「＋ 新增記帳」按鈕（或快捷鍵 `N`），記帳清單裡不另外放快速新增輸入框；待購／已購打勾、商店與金額、數量與單價、多幣別；買到的用品自動補進庫存，且金額為 `0` 的待買／補貨項目打勾買完時會貼心附上「填寫金額」快捷鈕，一鍵補上實際花費。
- **家計簿・每日收據小卡**：頂部第一列是標題與「固定支出」「＋ 新增記帳」，第二列是等高並排的「本期記帳總額」與「預算進度」雙卡（手機上下堆疊）；超出預算時進度條與總額改用溫潤的暖赤陶色，分類小計是帶粉彩小圓點的膠囊標籤（點選可篩選）。記帳清單依日期分組成白底的每日收據小卡（日期、星期、今天與當日小計在頂部標題列），桌面版雙欄、窄螢幕單欄，各張卡片貼合自己的高度；同一天依時間排序，時間相同時「上班」排在「下班」前面。每一列左側是粉彩分類圖示徽章（使用者自訂的卡片顏色只套在徽章上），次要資訊一律中性灰（例如「行 · 現金」），卡片內不再重複印年月日，也不顯示系統補上的 `12:00`／`00:00`；已購的一列是鼠尾草綠實心打勾並微微淡化。「全部」檢視時，今天之後才會發生的預排款項收進頂部可展開的「即將到來的預排支出」橫幅，切到「待買」則完整展開（排版在 `src/components/ExpenseDayCard.tsx`，分組與排序在 `src/core/expenses.ts`）。
- **三種新增方式**：「＋ 新增記帳」視窗上方可切換「單筆／多日／固定週期」。三個分頁隨時可以互相切換（包含從「固定週期」切回單筆或多日），切換時已填的名稱、分類與備註會一起帶過去。單筆就是原本的記一筆；固定週期是建立固定支出範本，存檔時預設一併把這一批扣款加入記帳清單（可取消勾選只存範本），不用再另外打開批次加入。新增時可以按「沿用上次」帶入上一次手動記的名稱、分類、付款方式與金額（金額可改），日期不沿用，一律由使用者確認。每一筆記帳也可以填付款方式（收在「更多選項」，有常用方式與用過的值可選，全局搜尋也找得到）。
- **多日新增**：短期內好幾天都有同樣的支出（例如連續幾天的午餐、停車費）時，一次選好日期（月曆點選可跨月，或設定開始、結束日期並指定星期幾），金額可選「每筆相同」或「每筆不同」（日期與金額對照表、每列一鍵「同上」複製上一筆、即時顯示預估總金額），付款方式與備註套用到每一筆。新增前一定先預覽筆數、每天的金額與總金額，同一天已有同名記帳時會提醒。確認後**每個日期各建立一筆獨立的記帳**（不合併成總額、不建立固定支出範本或排程），之後編輯或刪除其中一筆不會影響其他天；新增完成的提示附「復原」可一次刪掉剛建立的紀錄。一次最多 92 筆；確認按鈕按下即鎖住，每次打開視窗有自己的提交代號，連點或重送都只會新增一次；寫入前整批檢查，任何一筆有誤就一筆都不寫入並在視窗中顯示錯誤（邏輯在 `src/core/multiDayExpenses.ts`）。
- **週期固定支出**：手機月費、分期付款等範本，扣款頻率可選每週、隔週、每月、每兩個月、每季、每半年或每年，從「＋ 新增記帳」的「固定週期」分頁新增，存檔時就加入第一批；之後每期按記帳本頂部的「固定支出」，在同一個視窗勾選後一鍵帶入（可直接在列上改這次的金額，點「編輯」修改範本，已完成的範本收在最下方），可設定一次加入幾次扣款；一次加入好幾次時，記帳清單只顯示本期，之後各期收在清單下方（可展開查看各期小計與編輯），到了該期自動出現在清單並計入那一期總額。加入後可以在記帳清單的「批次管理支出」依項目分組勾選款項（含之後各期），一起修改金額、備註或一起刪除；刪到最新的分期款時期數會自動退回，之後可以重新批次加入。
- **CSV 報表匯出**：當期、未來各期預定款項與歷史歸檔週期的支出明細可匯出為 `.csv` 檔案（依結算起始日標出實際週期區間，含 UTF-8 BOM，Excel 直接開啟不亂碼，並內建試算表公式注入防護）。

### 5. ⌖ 最愛地點（Saved Places）
- **多類別生活書籤**：餐廳、咖啡廳、甜點店、飲料店、診所、超商、書店、服飾店、公園、景點、學校、市集等。
- **插畫風分類圖示**：不用冰冷的大頭針，依類別呈現插畫圖示；可記錄地址、營業時間與筆記。卡片只顯示一行「營業中 · 今日 08:30–22:00」，按「看七天」才展開整週營業時間。
- **搜尋、地圖網址本機解析、重複防呆與排入行程**：新增時可打店名查詢公開營業時間與地址（附透明連線提示，且可在表單或設定頁一鍵關閉線上搜尋），若偵測到已收藏過高度相似的店家或地址會溫和提示並可一鍵切換成編輯舊卡片，按「儲存」時也會跳出確認視窗（返回修改、直接編輯舊卡片或仍要新增），不會不小心存成兩筆；直接貼上 Google 地圖網址、分享文字或經緯度座標則在裝置本機直接拆解店名與座標、零外部連線；每張地點卡片皆可一鍵「＋ 排入行程」或開啟 Google 地圖，並支援依距離或「今日營業」（含跨夜與午休時段判讀）排序。

### 6. ⌘K 全局搜尋與快速新增快捷鍵（Command Palette & Quick Add）
- 按 `⌘K`／`Ctrl+K` 開啟全局搜尋，一次檢索行程、待辦、記帳（含歸檔）、地點筆記、訂閱、庫存與固定支出；最近搜尋紀錄僅存本機且可一鍵清除。
- 未聚焦輸入框時按單鍵 `N`，即可直接開啟目前所在頁面的新增視窗（行程、待辦、記帳、地點、訂閱、用品或提醒）。

### 7. 其他
- **防遺漏提醒**：到達或離開某個地點時，提醒要帶的隨身物品。
- **卡片顏色**：行程（含批次新增）、緩緩、購物記帳、固定支出、最愛地點、防遺漏提醒、訂閱與庫存的卡片共用同一套 10 色（`src/core/cardPalette.ts`）：深色模式是深色系背景配淺色系文字，淺色模式是淺色系背景配深色系文字，每色各有一套深色模式與淺色模式色碼，任何搭配（含時間、地點等小字）對比都 ≥ 4.5:1。存檔一律存深色模式的色碼，換模式時自動換成同色系的另一套；選「預設」就是不設定顏色，維持各頁原本的樣式（舊版行程預設的薄荷底也視為預設），沒選背景色時文字色不套用。「今天」頁的時間軸與待辦不套用卡片顏色，一律用固定的柔和樣式。之前幾版存過的顏色依對照表對應到同一組新色（例如更早的靛藍歸到海岸藍、磚紅歸到可可棕）；更早的色票或自訂選色器存過的顏色，對應到色相最接近的一色（灰色系歸到岩石藍灰），都不改存檔。新增行程視窗頂部的預覽跟月曆卡片一樣顯示底色、文字色與時間。固定支出設定的顏色，批次帶入的記帳也會沿用。
- **訂閱與續費**（即將扣款自動連動今天頁提醒、跨月未開 App 時自動提示近期已扣款未入帳項目，並可一鍵記進帳本）、**庫存補給**（預設只列已逾期、即將到期、需要汰換或低於安全庫存的「待處理」用品，可切換「全部用品」；依分類分組、可收合，精簡橫列直接「使用／補充」，依急迫程度穩定排序，狀態一律以文字標示；待處理清單即時計算，不另存資料）。App 不提供任何範例資料，清單一開始是空的。
- **貼心的預設時間**：新增今天的行程預設從下一個整點或半點開始；記帳預設記在現在的時間。時間欄位可以一次輸入或貼上 `1830`、`18:30`（含全形數字）。
- **電腦版 App（PWA）**：設定頁「安裝到電腦桌面」一鍵安裝（Chrome／Edge），Safari 依提示「加入 Dock」；以獨立視窗開啟、斷網也能打開使用本機資料，長按圖示有「緩緩」「行事曆」捷徑；介面支援 6 種語言。
- **保持登入**：登入過的瀏覽器重新打開網站時安靜地「保持登入中」，單純瀏覽不打擾；要新增或修改資料時，修改先存在本機，才跳出一鍵「繼續同步」（已授權過的帳號不會再問權限，按「稍後」10 分鐘內不再問）；同一個網站新開的分頁自動沿用已登入分頁的權杖，不用每個分頁各登入一次。
- **雲端自主收回與共用電腦安全登出**：側邊欄帳號卡片只顯示同步狀態，點一下即可「立即同步」（同步中顯示轉圈）；登出放在設定頁帳號區，避免誤按。登出時可選「僅中斷雲端連結」或「登出並清除這台電腦上的所有本機資料」（兩種都會向 Google 撤銷授權）；設定頁另提供「清理舊版遺留雲端檔」與「清除雲端副本並停止同步（保留本機資料）」，隨時能把雲端副本刪乾淨退回純本機模式。

---

## 🎨 視覺與設計規範

| 元素 | 設定 | 說明 |
| :--- | :--- | :--- |
| **主色調（Primary）** | `#477461`／Hover `#365f4f` | 鼠尾草綠（`--color-sage`、`--color-sage-dark`）：儲存按鈕、連結與進度條，按鈕上是白字；分享預覽圖與圖示的品牌色維持 `#527b67` |
| **輔助底色（Surface）** | 頁面 `#eaf0ea`／卡片 `#f5f8f4`／次要表面 `#edf3ed`／輸入框 `#e9f0e9`／浮層 `#f8faf7`／邊框 `#d7e2d8` | 淺色主題整體是柔和的鼠尾草綠，不用刺眼的純白與黃色。全站顏色統一由 `src/index.css` 的 CSS 變數管理：頁面底色（`--color-oat`，也是 `theme-color`）、卡片與側邊欄（`--color-paper`）、未選取的選項與懸停（`--color-surface`）、輸入框（`--color-field`）、對話框（`--color-elevated`）、邊框（`--color-line`）。選取狀態 `#dcebe2` 配 `#315f4d`（`--color-sage-light`、`--color-selected`）；行事曆週末格子 `#edf2ec`（`--color-cal-weekend`）；今天頁問候區塊 `#dce7dc`（`--color-moss`，文字 `--color-hero-ink`、`--color-hero-muted`） |
| **主要文字（Ink）** | `#293a34`／次要 `#56685f`／輔助 `#52665b` | 深墨綠取代純黑，溫和又清楚（`--color-ink`、`--color-muted`、`--color-faint`）。輔助色也用在欄位說明、Placeholder 與問候區塊次要文字（不用透明度調淡）；在所有淺色底上都 ≥ 4.66:1，符合 WCAG AA。舊元件寫死的灰色字也透過 `--hc-text-*` 變數指向這兩個顏色 |
| **深色模式（Forest Night 森林夜色）** | 畫布 `#111a17`／卡片 `#1a2722`／次要表面 `#22332c`／輸入框 `#131d19`／浮層 `#1f2d27`／邊框 `#30443a`／文字 `#e7f0ea`／品牌綠 `#78ad96` | 設定頁「外觀主題」可選跟隨系統、淺色、深色（只存在這台裝置的 `acacia_theme`）。同一組 CSS 變數換成深色值，卡片、輸入框、對話框各有層次，不用純黑與純白；選取狀態 `#254237` 配 `#b9ddca`，週末格子 `#202a22`，問候區塊 `#22352c`，按鈕上的字改成深綠黑 `#14231c`。`public/boot.js` 首屏就設好 `data-theme` 與 `theme-color`，不閃白 |
| **卡片顏色（10 色）** | 深色模式深底淺字／淺色模式淺底深字 | 森林系、低飽和的 10 色，深色模式（深色底配淺色字）：森林綠、苔蘚綠、海岸藍、霧灰紫、可可棕、岩石藍灰、尤加利綠、梅子紫、古金棕、深翡翠；淺色模式（淺色底配深色字）依相同順序對應：森林晨光、苔蘚晨霧、海岸晨曦、薰衣草霧、奶油可可、岩石薄霧、尤加利葉、梅子奶霜、香草金棕、翡翠晨露。色碼照指定設計、不自行調整，定義在 `src/core/cardPalette.ts`，選色器的色名跟著目前外觀切換。兩種模式任何底色配任何文字色對比都 ≥ 4.5（WCAG AA，含時間、地點等小字）。存檔一律存深色模式的色碼，切換外觀只轉換畫面（`resolvePickedColors`），不改存檔；之前幾版存過的顏色依對照表對應到同一組新色。沒選顏色的卡片與分類配色照舊壓暗（`src/core/contrast.ts` 的 `resolveCardColorsForTheme`） |
| **字體** | 自託管 `LINE Seed TW`（子集版 `Acacia Sans TW`）＋ `霞鶩文楷 TC` ＋ `思源黑體 TC` | 全部 `OFL-1.1`、WOFF2、`font-display: swap`、依 unicode-range 切片按需下載，開站零外部字型連線。主要介面用 LINE Seed TW（官方 seed.line.me 1.400 版，由 `scripts/build-line-seed-font.py` 子集化並補上等寬數字 tnum，依 OFL 改名 Acacia Sans TW）；霞鶩文楷只用在問候、鼓勵文字與空白頁提示；思源黑體 TC（Noto Sans TC）為缺字備援。字重 400 內文／500 行程資訊與選單／600 標題與按鈕／700 頁面主標題（字體只有 Regular 與 Bold，500 顯示為 Regular、600 顯示為 Bold）；數字一律等寬；字體分片不預先快取，用到才下載並存進離線快取；所有字級跟著設定頁的字體大小縮放 |
| **圓角** | 卡片 `14px`／控制項 `10px` | `--radius-card`、`--radius-control` |
| **響應式（RWD）** | 桌面側邊欄／手機底部導覽列 | 681px 以上用左側固定導覽，手機切換成底部單手導覽列（最右邊的「更多」收著防遺漏提醒、訂閱、庫存與設定，順序跟側邊欄一致） |

---

## 🛠 技術架構

- **前端框架**：React 19 + TypeScript + Vite，啟用 React Compiler（精準限定於 `.tsx` 元件與自訂 Hook，開發伺服器內建頁面模組預熱）；同一份程式以 Capacitor 包成 iOS App
- **狀態與離線儲存**：Zustand + persist，網頁版存 IndexedDB、iOS App 存檔案；單視窗操作走零反序列化快速通道，多視窗並行時以每筆紀錄的修改時間（`syncMeta`）逐筆合併；完整 JSON 匯出／匯入備份與自動快照
- **身分驗證與雲端同步**：Google Identity Services（OAuth 2.0）+ Google Drive API（`appDataFolder`），無後端跨裝置同步
- **地點搜尋**：經 Cloudflare Worker Proxy 查詢 Google Places API；導航直接開啟 Google 地圖連結（沒有內嵌地圖）
- **部署與邊緣設定**：Cloudflare Pages，`_headers` 設定 HSTS（`Strict-Transport-Security`）、`nosniff`、`Referrer-Policy`、`X-Frame-Options`、`Permissions-Policy`、CORP（`same-origin`）、COOP（`same-origin-allow-popups`，Google 登入彈窗需要）、內容安全政策（CSP，白名單見下方「部署」）與快取規則
- **離線 App Shell**：建置時產生 Service Worker（`dist/sw.js`），只快取本站程式檔案，不碰任何外部連線與使用者資料

---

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

不設定也能直接執行，會使用程式內建的預設值。需要時複製 [`.env.example`](.env.example) 為 `.env.local` 修改（`.env*` 不會進版控）。

| 變數 | 用途 |
| --- | --- |
| `VITE_GOOGLE_CLIENT_ID` | Google 登入（Drive 同步）的 OAuth 用戶端 ID |
| `VITE_PLACES_PROXY_URL` | 地點搜尋代理（Cloudflare Worker）網址 |
| `VITE_SUPPORT_EMAIL` | 隱私權政策的支援信箱（預設 acacia.qiqi@gmail.com） |

- `VITE_*` 會被打包進前端，只能放公開設定。Google Places 金鑰只放在 Worker 的 Secret。
- 費用保護由 Worker 負責：只接受本站來源、每天最多 30 次、同一個 IP 每分鐘最多 5 次；超過時回 `429`。App 依回應的 `error` 文字分別提示：含 `rate_limited`／minute 時請使用者等一分鐘再試，含 `daily_quota`／day／quota 時提示明天再試，看不出來時只說稍後再試（三種都可以先手動填寫）。
- 部署到 Cloudflare Pages 時要設 `NODE_VERSION = 22`（見下方「部署」）。

## 🗂 行事曆、緩緩與固定支出的資料欄位

所有擴充欄位皆為選填，舊資料不用遷移，且讀取時若個別欄位格式異常會安全回退為預設值（`.catch(undefined)`），不會導致整份資料載入失敗。

### 行事曆行程（`eventSchema`）

在基本的標題、日期（`dateISO`）、起訖時間（`start`／`end`）、備註與卡片顏色之外，支援以下選填欄位：

| 欄位 | 說明 |
| --- | --- |
| `endDateISO?` | 跨日行程的結束日（`YYYY-MM-DD`）；未填或空字串代表單日行程（跨午夜與跨日展開見 `src/core/span.ts`，月曆橫條排版見 `src/core/weekBars.ts`） |
| `icon?` | 行程小圖示：未設定時依標題關鍵字自動匹配；可直接輸入自訂 Emoji 字元或常見 Lucide 圖示名稱；30 組內建圖示代碼（`wake`、`meal`、`cafe`、`dessert`、`outing`、`car`、`health`、`grooming`、`parcel`、`gift`、`finance` 等，可在選擇器挑選；舊資料存的 `rest`、`book`、`train` 分別顯示成就寢、學習、交通），或 `'none'`（明確不顯示圖示）。驗證、關鍵字詞庫與多命中推薦（`suggestEventIcons`）在 `src/core/eventIcons.ts` |
| `recurrence?` | `none`／`daily`／`weekly`／`monthly`／`yearly`。查詢指定日期或月份時動態展開週期行程（每月遇到沒有的日期自動取月底，閏年 2/29 平年取 2/28，見 `src/core/calendar.ts`） |
| `weekDays?` | 每週重複時在星期幾出現（`0`＝星期日 … `6`＝星期六，例如平日是 `[1,2,3,4,5]`）；沒有時跟開始日同一天。只選開始日那一天時不存（舊版 App 讀到的結果一樣）；匯出與匯入 `.ics` 時對應 `RRULE` 的 `BYDAY`（見 `src/core/weekDays.ts`） |
| `remindMinutes?` | 開始前幾分鐘提醒（`0`＝開始時，最多 `1440`＝一天前）；只有有開始時間的行程才存。App 開著時（含背景分頁）每 30 秒由裝置自己檢查，到時間跳本機系統通知與頁面內提示；錯過 10 分鐘以上的不補，上次檢查時間存在 localStorage 的 `acacia.eventReminders.lastCheck`（見 `src/core/eventReminders.ts`、`src/hooks/useEventReminderMonitor.ts`） |
| `excludedDates?` | 週期重複行程單次請假／略過的日期清單（`YYYY-MM-DD[]`），只隱藏指定那一期、保留其餘各期；匯出與匯入 `.ics` 時對應標準 `EXDATE` |
| `pinned?` | 在行事曆當天清單置頂（`true`）；重複行程每一天都置頂。沒有這個欄位的舊資料視為未置頂，取消置頂時不存 |
| `deletedAt?` | 移到「最近刪除」的時間（毫秒）。滿 30 天由 `src/core/trash.ts` 自動永久清除 |

行事曆每天的手動排序存在主資料的 `dayOrders`（`{ date: 'YYYY-MM-DD', ids: string[] }[]`），`ids` 是當天清單項目的順序（行程 id，連動的購物記帳為 `shop-` 開頭）。顯示時置頂的行程排最前面，其餘依 `ids`，不在 `ids` 裡的項目（之後才新增的）依時間接在後面，已刪除的 id 直接略過（見 `src/core/dayOrder.ts`）。同步時以日期為單位逐天合併；舊資料沒有這個欄位時補空陣列。

### 緩緩待辦（`taskSchema`）

在原本的標題、地點、日期、時間、完成、顏色之外，支援以下選填欄位：

| 欄位 | 說明 |
| --- | --- |
| `note?` | 備註文字（選填）；畫面會將安全的 `http(s)://` 網址自動轉為另開視窗連結，完成週期待辦時也會一併複製到下一期 |
| `durationMinutes?` | 預估時長（1–1440 分鐘）。有時間但沒時長時，今天頁以 30 分鐘計算 |
| `subtasks?` | 細項清單 `{ id, title, done, t? }[]`（`t` 為單項修改時間，供多裝置離線逐項合併） |
| `recurrence?` | `none`／`daily`／`weekly`／`monthly`／`yearly`（選單上的「平日」「週末」存成 `weekly` 加 `weekDays`）。完成時依原本的預定日期推算下一期（每月、每年遇到沒有的日期用月底；逾期很久才完成時推到今天或之後，不會一次補出好幾期），複製標題、地點、顏色、時長與細項（細項重置為未完成） |
| `weekDays?` | 同行程的 `weekDays`：每週重複時下一期排在下一個指定的星期（例如平日週五完成，下一期是下週一） |
| `nextId?` | 自動建立的下一期 id，取消再勾選時不會重複建立；多裝置離線各自完成同一筆週期待辦時，合併後也會自動去重 |
| `deletedAt?` | 移到回收桶的時間（毫秒，跟行程的「最近刪除」同格式）。滿 30 天由 `purgeExpiredDeletedTasks` 自動清除 |

### 固定支出範本（`recurringSchema`）

在名稱、分類、預設金額、幣別、備註與分期（`installments`）之外，扣款頻率與批次次數用以下欄位：

| 欄位 | 說明 |
| --- | --- |
| `day` | 每月扣款日（1–31）；每月以外的頻率只用來排序 |
| `freq` | `weekly`（每週）／`biweekly`（隔週）／`monthly`（每月）／`bimonthly`（每兩個月）／`quarterly`（每季）／`semiannual`（每半年）／`yearly`（每年）。舊資料沒有這個欄位或值不合法時一律當作每月 |
| `batchCount?` | 一次批次加幾次扣款。上限依頻率：每週 52、隔週 26、每月 12、每兩個月 12、每季 8、每半年 4、每年 2；沒有這個欄位的舊資料沿用 `batchMonths` |
| `batchMonths` | 舊欄位（1–12），原本是「一次加幾個月」。現在固定存 `min(batchCount, 12)`，讓還沒更新的舊版 App 也讀得進來 |
| `start?` | 首次扣款日（`YYYY-MM-DD`），每月以外的頻率依此推算：每週、隔週同一個星期幾；以月計算的同一天，該月沒有這一天時用月底 |
| `bgColor?`／`titleColor?` | 卡片背景色與文字色（選填，沒有就用分類配色）；批次帶入時複製到產生的記帳 |

最愛地點（`placeSchema`，原本只有 `bgColor?`，新增 `titleColor?`）、防遺漏提醒（`reminderSchema`）、訂閱（`subscriptionSchema`）與庫存用品（`inventoryItemSchema`）支援選填的 `bgColor?`（卡片背景色）與 `titleColor?`（卡片文字色），格式同待辦的顏色欄位；舊資料沒有這兩個欄位時顯示預設樣式，不需要遷移。

批次加入時從本期起往後數 `batchCount` 次扣款，各產生一筆記帳（分期款每次扣款算一期）；本期還沒輪到的範本（例如每季、每年）從下一次扣款開始算，之後各期的款項到期才會出現在記帳清單。已加入的扣款以範本 id＋扣款日去重（每月另外比對週期開始日），推算邏輯在 `src/core/recurring.ts`。另外，記帳項目（`expenseSchema`）支援選填的 `subscriptionId?`（記錄由訂閱服務一鍵入帳的來源，防同日重複入帳）與 `payment?`（付款方式，自由輸入的文字；舊資料沒有這個欄位時當作未填，格式不對時忽略，不需要遷移。多日新增時每一筆各自存一份，可以單獨修改；目前的 `.csv` 匯出欄位維持不變，完整內容在 JSON 備份裡），設定（`settingsSchema`）支援選填的 `monthlyBudget?`（`0` 代表隱藏預算進度條，未設定預設 `20,000`）、`budgetOnlyPaid?`（只將已購項目計入預算進度）、`busyPeriods?`（自訂固定時段，最多 3 組 `{ id, name, enabled, days, start?, end?, wake?, sleep? }`：`name` 最多 20 字、`days` 為 0（星期日）到 6（星期六）；`start`／`end` 為選填的忙碌時段（兩個都要有，`HH:mm` 且開始早於結束），`wake`／`sleep` 為選填的這幾天起床與就寢時間（兩個都要有且不相同）；格式不對的組別會被略過。有這個欄位時取代舊的 `workHours?`）、`workHours?`（舊版的平日固定上班時段 `{ start, end }`，只在週一到週五生效；新版讀取時當作第 1 組，在作息設定儲存後改存成 `busyPeriods`）、`placeSearchOnline?`（設為 `false` 時停用最愛地點線上關鍵字搜尋，僅保留本機解析地圖網址／座標與手動填寫）與 `holidayBars?`（設為 `false` 時月曆不把國定假日連假畫成連續橫條，改回每天一個假日標籤；未設定為開啟，連假計算見 `src/core/holidayRuns.ts`）。

純函式集中在 `src/core/calendar.ts`、`src/core/eventIcons.ts`、`src/core/ics.ts` 與 `src/core/tasks.ts`（逾期重排、重複週期、回收桶、今天頁時段計算），對比度工具在 `src/core/contrast.ts`（`getContrastRatio`），卡片 10 色與舊色對應在 `src/core/cardPalette.ts`。

## 🔒 隱私權政策

- 線上版：<https://acaciaeveryday.pages.dev/privacy>（完整支援繁中／日文／英文／韓文／法文／德文 6 種語言）
- 全文：`src/pages/privacy/policy.zh-TW.ts`、`policy.ja.ts`、`policy.en.ts` 與 `policyExtra.ts`（韓法德），打開政策時只按需載入目前語言那一份；`policy.ts` 放型別、日期與載入函式。改到儲存、同步或對外連線時要一起檢查，內容有變更時依 `src/core/consent.ts` 的說明更新 `PRIVACY_VERSION`

## 授權

Copyright © 2026 acaciaazuki

ACACIA Everyday 以 [GNU Affero General Public License v3.0 或更新版本](LICENSE)（`AGPL-3.0-or-later`）釋出，完整聲明見 [`NOTICE`](NOTICE)。

- 任何人都可以使用、研究、修改這份程式碼。
- 修改後再散布，或把修改後的版本架成網站／服務讓別人使用，必須：保留原作者的版權聲明、註明修改的地方、以同樣的 AGPL 授權公開完整原始碼。
- 本程式不提供任何擔保。

App 內「第三方授權清單」面板最上方也會顯示本 App 的授權、原始碼連結與 AGPL 全文（`src/components/AppLicense.tsx`）。`npm test` 會檢查 `package.json` 的 `license`、`LICENSE` 與畫面上的授權是否一致。使用的第三方套件各自保有原本的授權，見下一節。

## 第三方授權清單

側邊欄「設定」下方（手機在設定頁最底部）有「第三方授權清單」小連結，列出所有套件的授權、版權聲明與授權全文。資料放在 `src/licenses/`，由腳本依 `package-lock.json` 與 `node_modules` 產生：

```sh
npm install
npm run licenses   # 重新產生 src/licenses/packages.json 與 texts.json
```

新增、移除或升級套件後要重跑並 commit 產生的檔案；`npm test`（CI 每個 PR 都會跑）會檢查資料是否過期，也會擋下隨網站發布的 GPL / AGPL 套件。腳本執行時會列出 GPL / AGPL、MPL 等需要注意的授權；隨網站發布的套件出現**新的授權類型**時，也會提醒評估是否要改 `LICENSES_VERSION`（請使用者重新同意）。

## 網站圖示（台灣相思樹）

Favicon、PWA 圖示、iOS 主畫面圖示、側邊欄 Logo、載入畫面與備份區塊的枝條，都由 `src/brand/acaciaArt.ts` 的向量形狀畫出來（React 元件直接 inline SVG，見 `src/components/BrandMark.tsx`）。改了形狀之後重新產生 `public/` 的圖檔與 `index.html` 的載入畫面：

```sh
npm run icons   # 需要 Playwright 的 Chromium（npx playwright install chromium）
```

`index.html` 與 `public/manifest.webmanifest` 裡的 `?v=`（瀏覽器快取版本）由圖示的向量內容算出（`iconVersion()`），`npm run icons` 會自動寫入，**不用手動加一**。`npm test` 會檢查 `public/` 的圖檔與 `?v=` 有沒有跟程式裡的形狀同步，改了形狀卻忘了重跑會失敗。

## 側邊欄排序

設定頁「側邊欄排序」可以調整「收集與整理」區塊的順序（拖曳把手、方向鍵、上下移動按鈕），側邊欄區塊標題旁也有低調的「排序」入口。順序存在 `settings.navOrder`（跟著備份與 Drive 同步）。可排序的項目定義在 `src/app/navSections.ts`：新增功能加進陣列即可，使用者已存的順序會自動把新項目補在最後，移除的項目會被忽略（`src/core/navOrder.ts`）。項目的 `key` 存在使用者資料裡，請勿改名。

## 隱私權政策、自動備份與刪除資料

- 隱私權政策（繁中／日文／英文／韓文／法文／德文 6 種語言）：側邊欄與設定頁底部的小連結點了跳出面板（`src/components/PrivacyDialog.tsx`）；公開網址 `/privacy` 打開時以今天頁為背景自動跳出同一個面板，全文依語言分檔在 `src/pages/privacy/`（`policy.zh-TW.ts`、`policy.ja.ts`、`policy.en.ts`、`policyExtra.ts`），打開時才按需載入。改到儲存、同步、定位或第三方服務時要一起更新，並改 `PRIVACY_VERSION`（見下方）；政策頁的「最後更新」（`UPDATED_DATE`）直接沿用它，使用者也會被要求重新同意。六種語言的章節與段落結構由測試檢查是否一致。支援信箱的正式地址是 **acacia.qiqi@gmail.com**（程式預設值，不設定環境變數也會使用它）；只有要換信箱時才需要設定 `VITE_SUPPORT_EMAIL`。
- 使用前同意：第一次使用、或隱私權政策／第三方授權清單改版時，以全螢幕面板（`src/components/ConsentGate.tsx`）擋住整個 App，只能按「同意並開始使用」進入；沒有關閉鈕，Esc、點背景都關不掉，按「不同意」會清除暫存的 `localStorage` 紀錄並顯示說明、維持擋住。同意前不啟動 Google 登入、定位、自動備份、同步、Service Worker 離線快取註冊與持久儲存標記。`/privacy` 網址在同意前一樣顯示政策全文。同意紀錄（版本、時間）存在本機 IndexedDB 的 `acacia-consent`，不跟 Drive 同步、不放進備份，清除瀏覽器資料或「刪除所有資料」後會再次詢問。
  - 隱私權政策改版：只要把 `src/core/consent.ts` 的 `PRIVACY_VERSION` 改成當天日期；政策頁的「最後更新」（`UPDATED_DATE`）直接沿用它，使用者也會被要求重新同意。
  - 第三方授權清單：套件升級不會自動要求重新同意；需要時把 `src/core/consent.ts` 的 `LICENSES_VERSION` 改成當天日期。
- 自動備份：開啟網站與資料變動後，距上次超過 12 小時就在背景建立快照，存在 IndexedDB 的 `acacia-backups`（最多 7 份）；已登入時另外上傳到 Drive 的 `acacia_backup_v2.json`，不動同步檔，且可在設定頁直接從雲端備份槽一鍵還原。邏輯在 `src/core/backup.ts` 與 `src/store/useBackupStore.ts`。
- 匯入與匯出：設定頁「資料備份與搬家」支援「匯出／匯入 JSON」（完整資料備份）與「匯入／匯出行事曆（.ics）」（`src/core/ics.ts`，可匯入外部日曆行程，或將個人行程匯出至 Apple 行事曆、Google 日曆、Outlook）；記帳頁另支援匯出 `.csv` 支出明細報表（`src/core/csv.ts`，含 UTF-8 BOM 與試算表公式防護）。
- 最近刪除與回收桶（30 天）：刪除的行程先放進行事曆頁的「最近刪除」、刪除的待辦先放進緩緩頁底部的「回收桶」，30 天內可以還原，之後自動永久刪除（App 啟動、同步合併後、打開「最近刪除」或緩緩頁面時清理；`src/core/trash.ts`、`src/core/tasks.ts` 的 `purgeExpiredDeletedTasks`）。
- 設定頁「刪除所有資料」：刪除 Drive 上的 ACACIA 檔案（已登入時）、登出，並清空本機資料、快照、離線快取與註銷 Service Worker（`src/store/deleteAllData.ts`）。
- 設定頁「管理雲端資料」：已登入時可按「清理舊版遺留雲端檔」（只刪舊版 `acacia_spaces_v1.json` 與 `acacia_data.json`），或按「清除雲端副本並停止同步（保留本機資料）」（刪除 Drive `appDataFolder` 所有 ACACIA 檔案並撤銷授權，但保留本機資料與快照，`deleteCloudDataAndDisconnect`）。
- 登出時的「登出並清除這台電腦上的所有本機資料」：撤銷 Google 授權並清空本機（含註銷 Service Worker），但**不刪雲端檔案**，適合共用電腦（`signOutAndClearDevice`）。
- 匯入防護（`src/core/importGuard.ts`）：備份檔超過 10 MB 不讀取直接拒絕；`__proto__`、`constructor`、`prototype` 鍵值一律丟掉；單一清單超過 5 萬筆或巢狀過深時拒絕。匯入、雲端同步檔與快照還原都經過 `migrate()`，同樣套用。
- 外部連結（`src/core/safeUrl.ts`）：另開視窗一律 `noopener noreferrer`；使用者填的網址只接受 `http(s)`，`javascript:` 等危險網址會改用 Google 地圖搜尋。

## 同步與衝突處理

雲端同步只有一個檔案：主資料 `acacia_data_v2.json`。

### 主資料（`acacia_data_v2.json`）

行事曆個人行程、緩緩、購物記帳、地點、設定等，以**每一筆紀錄**為單位合併（`src/core/appMerge.ts`）：

- **修改紀錄（`syncMeta`）：**每次修改時，store 自動比對前後差異，記下每筆紀錄、每個設定欄位最後修改的時間，刪除時留下刪除標記
- **合併規則（`mergeAppData`）：**
  - 同一筆紀錄取修改時間較新的版本；刪除時間比另一邊的修改晚才刪除
  - 只在一邊存在、另一邊也沒有刪除標記的紀錄一律保留（離線新增的資料不會遺失）
  - 清單順序（例如最愛地點的自訂順序）以較新的排序為準，另一邊新增的接在後面
  - 設定逐欄位比較；其他欄位（庫存分類，以及舊版留下的「範例是否已帶入」旗標）整個欄位比較
  - 時間相同時刪除優先，再依內容排序，確保每台裝置合併出一樣的結果
  - App 已不提供範例資料：舊版留下的範例訂閱與用品（id 以 `sample-` 開頭，包含改過的）在讀取本機資料、匯入備份與合併時一律丟掉，不留刪除標記；雲端殘留的範例會在下次同步時清掉（見 `src/core/appMerge.ts` 的 `withoutSamples`）
- **同步流程：**登入時與每次上傳前，先下載雲端、合併後套用到本機，再上傳合併結果；上傳期間又有修改時，結束後再同步一次
- **兩台裝置都離線修改：**各自的修改都會保留；改到同一筆時以較晚的修改為準
- **訪客模式之後才登入：**未登入時寫的行程、待辦等資料，第一次登入時跟雲端既有檔案逐筆合併，兩邊都保留，不會被雲端蓋掉（換成另一個 Google 帳號時另外跳出選擇視窗）
- **還原快照：**當成「現在做的修改」，同步時以還原結果為準
- **舊資料相容：**`syncMeta` 是可省略的欄位，舊版 App 讀到會忽略。沒有修改紀錄的資料（舊版 App 寫的、或升級前的本機資料），每一筆都當作整份 `updatedAt` 的時間
- **先拉後推與衝突重試：**每次同步（登入、自動上傳、恢復連線、切回視窗）一定「拉取雲端 → 逐筆合併 → 上傳」。Drive API v3 沒有 etag／`If-Match`，所以改用檔案的 `version` 欄位做樂觀鎖：下載時記下版本，上傳前再讀一次，不一樣（或伺服器回 412）就重新拉取合併再上傳，最多 3 次（`src/adapters/drive.ts`、`src/store/useSyncStore.ts`）。這是先讀再寫的檢查，兩台裝置在同一瞬間上傳仍有極短的空窗
- **恢復連線自動同步：**`online` 事件觸發同步；離線時的修改記為「待同步」，緩緩頁的狀態徽章顯示「離線編輯中（恢復連線後自動合併）」
- **同一個視窗換 Google 帳號：**這台裝置記下最近一次同步的帳號識別雜湊（`acacia_last_account`，只存 Google `sub` 的單向 SHA-256 雜湊值，不含原始帳號 ID、姓名或 Email；清除本機資料時一併刪除）。換另一個帳號登入、而本機又有資料時，同步先暫停，請使用者選「改用新帳號的雲端資料（先清除這台裝置上的舊帳號資料）」或「將這台裝置目前的資料合併進新帳號」；等待選擇時新帳號的權杖不交給同步，期間的修改不會被合併進去。第一次從純離線登入（沒有紀錄）、或同一個帳號，照原本流程直接合併
- **待辦細項逐項合併與週期待辦去重：**同一筆待辦在兩台裝置都被修改時，標題等欄位取較新的，細項逐項取較新的（每個細項有自己的修改時間），刪掉的細項記在 `removedSubtasks`，不會復活；若兩台裝置離線時各自完成了同一筆週期待辦，合併時會自動去重多出來的下一期副本
- **雲端重複同步檔自動清理：**若兩台裝置初次同步時剛好在 Drive `appDataFolder` 各自建立了同名 `acacia_data_v2.json`，後續同步會自動保留最新主檔並清理重複副本
- **時鐘偏差保護：**本機記下的修改時間至少比目前看到的版本大 1，另一台裝置時鐘比較快時，這台的新修改仍然勝出
- **自動清理用弱刪除標記：**回收桶、最近刪除滿 30 天的清理，刪除標記的時間用那筆紀錄最後修改的時間；另一台裝置離線期間還原了它，同步後還原勝出
- **刪除標記保留 180 天**（`TOMBSTONE_TTL`），之後清掉，修改紀錄不會無限長大；離線超過 180 天的裝置，刪掉的資料可能會再出現

### 同一台電腦開好幾個視窗（桌面 App＋瀏覽器分頁）

主資料存在 IndexedDB（不是 localStorage，沒有 `storage` 事件），每個視窗各有一份記憶體裡的資料。`src/store/crossWindow.ts` 負責：

- **寫入前先合併：**每次存檔都在 Web Locks（`acacia-state-write`）裡「讀出目前存的 → 逐筆合併 → 寫回」，停在舊資料的視窗不會把其他視窗剛新增的資料整包蓋掉
- **即時通知：**寫入後用 `BroadcastChannel` 通知其他視窗，它們把新資料逐筆合併進畫面；因合併而觸發的寫入不再廣播，不會來回
- **雲端同步互斥：**同步流程在 Web Locks（`acacia-drive-sync`）裡執行，桌面 App 與分頁不會同時上傳；取得鎖後先併入本機最新資料
- **保持登入與權杖分享：**沒有權杖的分頁（新開的、權杖快到期的）會用 `token-request` 詢問其他分頁，已登入的分頁以 `token-share` 回覆還有效的權杖（帳號只附單向雜湊，收到的分頁只接受同一個帳號）；一個分頁按「繼續同步」後，其他「保持登入中」的分頁也一起恢復
- **登出、清除與換帳號：**一個視窗登出時其他視窗立刻停止同步；清除本機資料期間凍結所有視窗的寫入，清完後其他視窗重新載入；兩個視窗登入不同的 Google 帳號時，先登入的那個停止同步，避免資料混寫
- 不支援 Web Locks 的環境退回只在視窗內排隊；單元測試預設關閉跨視窗機制，`src/store/multiWindow.test.ts` 用兩份獨立的 store 模擬兩個視窗

### 保持登入（網頁版）

純前端的 Google 登入（Google Identity Services token client）拿不到 refresh token，存取權杖約一小時到期；Google 的權杖視窗又必須由使用者點擊開啟，不能在背景自動跳出（會被瀏覽器當成彈出廣告擋下）。所以「保持登入」的做法是（`src/adapters/authSession.ts`、`src/store/useSyncStore.ts`）：

- **權杖不放 localStorage：**權杖只在記憶體與該分頁的 `sessionStorage`；localStorage 只存 `acacia_keep_signed_in`＝`1`（「這台裝置有登入」的記號，不含權杖、帳號 ID、姓名或 Email）
- **同步時機：**只在開啟 App（含桌面 App 從背景切回、距上次同步超過 10 分鐘）與有修改時同步；恢復連線時有待上傳的修改才同步。不設定時器、不在背景續期權杖
- **用到時才換權杖：**同步前發現權杖剩不到 30 秒、或 Drive 回 401，才向其他分頁借同帳號、還有效的權杖；同一時間只跑一次
- **借不到時分兩種：**沒有待上傳的修改就安靜待命（`standby`，不跳視窗；緩緩頁的儲存徽章與側欄淡淡顯示「雲端可能有新資料・點一下更新」，點一下才同步）；有修改時改成 `resume` 並跳出一鍵「繼續同步」小提示（`src/components/ResumeSyncPrompt.tsx`），修改照樣先存在本機。按「繼續同步」以 `prompt: ''` 加 `login_hint`（帳號 sub，只在記憶體）重新取得權杖，已授權過的帳號只會閃一下 Google 視窗，不會再問權限；按「稍後」或關掉 Google 視窗，10 分鐘內再修改也不再跳出
- **重新打開瀏覽器：**看到記號就安靜待命，先載入 Google 登入程式，不會自己跳出 Google 視窗或提示
- **登出：**清掉記號與權杖、向 Google 撤銷權杖，並廣播給其他分頁停止同步；取消換帳號、「刪除所有資料」也會清掉記號
- **限制：**Google 端的登入狀態被登出、瀏覽器封鎖第三方 Cookie 或 Safari 的追蹤防護較嚴時，按「繼續同步」可能會出現選帳號或登入畫面；iOS App 目前不支援 Google 登入，不受影響

### 已移除的共享行事曆

早期版本有「共享空間／忙碌時段同步」，已整個移除，回歸個人日常工具。舊資料的處理（`src/store/legacySpacesMigration.ts`）：

- **本機的 `acacia-spaces`：**第一次開啟新版時，把「自己建立、還沒刪除、所在空間還在」的共享行程轉成個人行程（地點與細節併進備註，跨日行程保留結束日），轉換前先留一份本機快照（原因「轉換共享行程前」），並把舊資料原樣另存在快照資料庫；完成後清掉 `acacia-spaces` 與 `acacia-spaces-backups`。讀取或轉換失敗時整個跳過、不清除，也不擋畫面，下次開啟再試
- **Drive 的 `acacia_spaces_v1.json`：**不再讀寫；可在設定頁按「清理舊版遺留雲端檔」，或於「清除雲端副本並停止同步」「刪除所有資料」時刪除
- **主資料同步檔：**本來就不含共享欄位；讀取時看不懂的欄位一律丟掉，不會出錯

快照：主資料的本機快照存在 `acacia-backups`，可以在設定頁還原。

## 資料夾

```
.agents/
  rules/      AI 代理開發與文件自動同步規則（Antigravity Workspace Rules）
scripts/      產生授權清單、網站圖示、國定假日資料的指令稿（npm run licenses / icons / holidays）
src/
  app/        路由與 Layout（桌面側欄 / 手機底部導覽）
  pages/      各頁面
  components/ 共用元件
  hooks/      共用的 React hooks
  store/      Zustand store
  core/       資料結構、分類、遷移（純 TypeScript，不依賴 React）
  adapters/   儲存等平台相關程式（kv/：IndexedDB 與 iOS 檔案儲存）
  brand/      網站圖示的向量圖（台灣相思樹）
  holidays/   打包進 App 的國定假日資料
  licenses/   第三方授權資料（npm run licenses 產生）
  i18n/       多語系設定與翻譯檔
  test/       測試用的假物件與設定
```

## 部署（Cloudflare Pages）

在 Cloudflare 後台 Workers & Pages → Create → Pages → Connect to Git，選這個 repo，設定：

| 項目 | 值 |
| --- | --- |
| Production branch | `main` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| 環境變數 | `NODE_VERSION` = `22` |

`public/_redirects` 已設定 SPA 路由，直接開 `/tasks` 等網址也能正常載入。每個 PR 會自動產生預覽網址。

部署後還開著舊畫面的分頁，點進其他頁面時可能載入不到已經換掉的打包檔（`Failed to fetch dynamically imported module`）。`public/boot.js` 會略過快取重新下載並自動重新整理一次（同一個分頁只做一次）；之後再遇到，錯誤畫面會改成說明「ACACIA 已經更新」，按「重新載入」會先重新下載失敗的檔案再重新整理（`src/core/chunkLoadError.ts` 的 `chunkLoadFailure`、`src/components/ErrorScreen.tsx`）。

`public/_headers` 設定回應標頭（`src/app/headers.test.ts` 會檢查必要的設定還在）：

- **安全：**`Strict-Transport-Security`（HSTS 強制 HTTPS）、`X-Content-Type-Options`、`Referrer-Policy`、`X-Frame-Options: DENY`（不能被其他網站嵌入）、`Cross-Origin-Resource-Policy: same-origin`、`Permissions-Policy`（定位只給本站，用不到的權限關閉）
- **Google 登入：**`Cross-Origin-Opener-Policy` 必須是 `same-origin-allow-popups`，改成 `same-origin` 會讓登入彈出視窗無法回傳結果
- **快取：**只有檔名含雜湊的 `/assets/*` 長期快取；HTML 沿用 Cloudflare 預設，每次確認最新版，部署後使用者重新整理就會拿到新版。`manifest.webmanifest` 每次向伺服器確認新版（`must-revalidate`），分享預覽圖 `og-image.png` 快取一天
- **CSP（內容安全政策）：**預設只允許本站，禁止 `eval`、外掛物件（`object-src 'none'`）、`<base>` 竄改與被其他網站嵌入。白名單只有實際用到的來源：
  - `script-src`：只有本站與 Google 登入的那一支腳本（`https://accounts.google.com/gsi/client`）。`index.html` 沒有內嵌腳本：開機時的打包檔自我修復、字體大小與首屏深淺色都在 `public/boot.js`，所以不需要 `'unsafe-inline'` 或雜湊（測試會檢查 `index.html` 的每個 `<script>` 都有 `src`）
  - `connect-src`：Drive／使用者資料 API（`www.googleapis.com`）、撤銷授權（`oauth2.googleapis.com`）、Google 登入、地點搜尋 Proxy
  - `style-src`：本站與 Google 登入樣式表；`font-src 'self'`（字型站內自託管，不連 Google Fonts CDN）；`img-src 'self' data: blob:`（登入帳號改用本機名稱首字徽章，不向 `*.googleusercontent.com` 載入外部頭像）
  - 改用其他地點搜尋 Proxy（`VITE_PLACES_PROXY_URL`）時，要把網域加進 `connect-src`；沒加的話 `npm run build` 會直接失敗提醒（`scripts/vite-pwa.ts`）
  - Zod 已關閉 JIT（`z.config({ jitless: true })`），不會為了試探 `eval` 而在 Console 留下違規紀錄
- **Service Worker（`/sw.js`）與開機腳本（`/boot.js`）：**`Cache-Control: no-cache`，每次確認新版。Service Worker 頁面網路優先、打包檔快取優先，版本號由打包檔清單與 `public/` 固定檔案的內容算出（只改 `boot.js` 也會換新版），新版安裝後立刻接手並刪掉舊快取

### 上線檢查清單

新增或更換網域（例如正式網址 `https://acaciaeveryday.pages.dev`、自訂網域）時，逐項確認：

- [ ] **Google OAuth 來源：**到 Google Cloud Console → API 和服務 → 憑證 → OAuth 用戶端，在「已授權的 JavaScript 來源」加入新網址（不含結尾斜線）。沒加會出現登入錯誤 `origin_mismatch`，Drive 同步與雲端備份都無法使用
  - PR 預覽網址每次不同，Google 不支援萬用字元，所以**預覽站無法登入，屬正常現象**；要測登入請用正式網址
- [ ] **地點搜尋 Proxy：**把新網址加進 Cloudflare Worker 程式裡的來源白名單（`ALLOWED_ORIGINS`），否則 Worker 會回 403，地點搜尋會失敗
- [ ] **環境變數**（Cloudflare Pages → Settings → Environment variables，Production 與 Preview 都要設）：

  | 變數 | 用途 | 沒設定時 |
  | --- | --- | --- |
  | `NODE_VERSION` | 建置用的 Node 版本，設 `22` | 可能用到不相容的版本 |
  | `VITE_GOOGLE_CLIENT_ID` | Google 登入的 OAuth 用戶端 ID | 使用程式內建的 ID |
  | `VITE_PLACES_PROXY_URL` | 地點搜尋 Proxy 網址 | 使用程式內建的網址 |
  | `VITE_SUPPORT_EMAIL` | 隱私權政策的支援信箱 | 使用 acacia.qiqi@gmail.com |

- [ ] **上線後實測：**正式網址開啟 → Google 登入 → 設定頁看到「已同步」→ 最愛地點搜尋一個地點 → 開 `/privacy` 確認政策與信箱正確
- [ ] **GitHub 儲存庫 About：**描述、網站（正式網址）與 Topics 已填寫

## iOS App（Capacitor）

網頁版之外，同一份程式可以用 [Capacitor](https://capacitorjs.com/) 包成 iOS App（設定在 `capacitor.config.ts`）。

### 資料存在哪裡

| 資料 | 網頁版 | iOS App |
|---|---|---|
| 主資料 | IndexedDB | `Library/acacia/state/` 的 JSON 檔 |
| 主資料快照 | IndexedDB（acacia-backups） | `Library/acacia/backups/` |
| 使用條款同意紀錄 | IndexedDB（acacia-consent） | Preferences（UserDefaults） |

- iOS 不用 WebView 的 IndexedDB：系統空間不足時可能清掉 WebView 的網站資料
- 寫入時先寫暫存檔再改名，寫到一半當機也不會留下半個檔案；檔案損毀時另存成 `.corrupt-<時間>` 備查
- `Library/` 不會出現在「檔案」App，但會跟著 iPhone 的 iCloud 備份，換機時資料能跟著回來
- 第一次開啟 App 時，若 WebView 的 IndexedDB 有舊資料（早期測試版），會自動搬到檔案並刪掉舊資料，只做一次
- 程式只透過 `src/adapters/kv/` 與 `src/adapters/consentStorage.ts` 讀寫，store 與畫面不需要知道是哪一種

### 在 Mac 上建置

需要 Xcode。第一次：

```bash
npm install
npm run build
npx cap add ios
```

產生的 `ios/` 原生專案要 commit 進 repo。之後每次修改網頁程式：

```bash
npm run ios:sync
```

```bash
npm run ios:open
```

目前 iOS App 還不能用 Google 登入（Google 不允許在 App 內嵌的網頁做 OAuth，之後要改用原生登入外掛），所以 Drive 同步與雲端備份在 App 裡暫時無法使用；本機資料、快照與其他功能都正常。

App 內的處理（`isNativeApp()` 判斷）：

- 側邊欄與設定頁不顯示「Google 登入同步」按鈕，改成說明「只有本機資料與 iCloud 備份有效；需要 Google Drive 同步請改用網頁版」
- 自動備份的「Google Drive 備份槽」也改成說明資料只存在這台 iPhone、隨 iCloud 備份
- 啟動時不會嘗試 Google 登入

之後若要支援：評估 Capacitor 的原生 Google Sign-In 外掛（需要 Google Cloud 的 iOS 用戶端 ID 與 Xcode 設定），登入後沿用現有的 Drive 同步程式。

### App Store 隱私標示

隱私權政策第 4 節已寫明 ACACIA 申報「不收集資料（Data Not Collected）」。在 App Store Connect 填寫「App 隱私」前，逐項確認仍然成立：

- [ ] **沒有追蹤、廣告、分析或當機回報 SDK：**`package.json` 的 dependencies 只有畫面、狀態、翻譯與 Capacitor 套件；新增任何會連外的套件前要先檢查
- [ ] **地點搜尋 Proxy 不記錄使用者資料：**`VITE_PLACES_PROXY_URL` 指向的 Cloudflare Worker 只即時轉送查詢，不記錄或保存搜尋字詞、IP 與任何可識別使用者的資料（關閉 Workers Logs／Logpush）。若這個 Worker 不是自己經營的，搜尋字詞就屬於傳給第三方，要重新評估標示，或改成自己的 Worker
- [ ] **沒有自己的伺服器接收使用者資料：**同步只寫使用者自己的 Google Drive 應用程式專用資料夾
- [ ] **資料保留期間與政策一致：**最近刪除與待辦回收桶 30 天（`src/core/trash.ts` 的 `TRASH_RETENTION_MS`，兩者共用）、同步用的刪除標記 180 天（`src/core/appMerge.ts` 的 `TOMBSTONE_TTL`，政策第 5 節）；改這兩個數字時要一起改政策並更新 `PRIVACY_VERSION`

## 從舊版搬資料

在新版「設定」頁匯入舊版匯出的 JSON。舊版分類（例如「食」「咖啡」）會自動轉成代碼，自訂的記帳類別會保留原文字。舊版（單一 HTML 檔）仍在 GitHub Pages 上運作。

## 🗺 Roadmap

- [x] 專案骨架、色票、Layout、多語系（6 種語言）
- [x] 資料結構與舊資料遷移
- [x] 今天（作息、已安排時數、自由時間）
- [x] 行事曆（批次建立與批次管理、跨日與跨午夜行程、週期重複行程與單日略過／複製行程、行程開始前提醒、國定假日、匯入／匯出 `.ics`）
- [x] 行事曆行程生活小圖示（標題關鍵字自動匹配 30 款鎖定原色的軟粉彩貼紙圖示、單行智慧圖示選擇器、直接輸入 Emoji／Lucide 名稱與批次換圖示）
- [x] 最近刪除（行程 30 天垃圾桶）
- [x] 緩緩
  - [x] 逾期待辦的溫柔重排提示（移到今天／退回不限期）
  - [x] 細項清單、選填備註連結與重複週期（每天／每週／平日／自訂星期幾／每月）
  - [x] 已完成摺疊區與 30 天回收桶
  - [x] 排了時間的待辦納入今天頁時間軸（可直接打勾完成）與自由時間
  - [x] 卡片 10 色：森林系低飽和配色，深色模式深底淺字、淺色模式淺底深字，切換外觀自動對應，任何搭配都符合 WCAG AA
- [x] 購物清單與記帳（結算週期歸檔、固定支出與分期、待買／已購與分類篩選、匯出 `.csv` 支出報表）
- [x] 記帳多日新增（一次選多個日期、每筆相同或不同金額、預覽後一次建立多筆獨立記帳）、沿用上次與付款方式
- [x] 記帳結算週期可自訂每月起始日（1–31 日，預設 10 日），每期預算可自訂、僅計已購或隱藏進度條
- [x] 護眼深色模式（Forest Night 森林夜色）：跟隨系統／淺色／深色，首屏不閃白
- [x] 最愛地點（地點搜尋、依距離與營業時間排序、待辦與行程表單一鍵帶入）
- [x] 防遺漏提醒、訂閱與續費（含今天頁續費提醒與一鍵記進帳本）、庫存與到期提醒
- [x] ⌘K 全局搜尋
- [x] Google Drive 同步（逐筆合併）與自動備份快照（含雲端備份槽一鍵還原）
- [x] 保持登入（到期不打擾，修改資料時才一鍵繼續同步；分頁之間共用權杖；只在開啟 App 與有修改時同步）
- [x] 隱私權政策（完整 6 語）、使用前同意、刪除所有資料
- [x] SEO 分享預覽卡片（Open Graph／Twitter Card）與 PWA 捷徑
- [x] 電腦版 App：安裝入口、離線 App Shell（Service Worker）、內容安全政策（CSP）、共用電腦安全登出
- [x] iOS App 儲存層（Capacitor）
- 暫緩（目前只做網頁版）：iOS App 原生 Google 登入、行程提醒改用 iOS 本機排程通知

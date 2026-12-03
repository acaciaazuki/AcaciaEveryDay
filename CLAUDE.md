# 使用者規定（必須遵守）

- 所有給使用者看的文字一律使用**繁體中文（台灣）**，包含：最終回覆、工作過程中每一句說明與進度回報、提問、PR 標題與內文、commit 訊息、程式碼註解與測試名稱。
- 呼叫工具前後的簡短進度說明（例如「接著查看設定頁」「測試通過」）也一律用繁體中文，不可出現英文短句。
- 不得使用英文句子或簡體中文；程式碼、指令、檔名、套件名稱、API 名稱等專有名詞可保留原文。
- 用語採台灣慣用詞（例如：程式、檔案、資料、設定、預設、介面、伺服器、網路）。
- 發現自己用錯語言（例如寫出英文或簡體中文的句子）時，立即主動用繁體中文（台灣）重新說明，不要等使用者提醒。
- 每次回覆送出前，先檢查整段文字是否都是繁體中文（台灣）。

# 專案開發規定

## 產品定位

- ACACIA Everyday 是純個人日常工具（行事曆、今天、稍後辦、購物記帳、最愛地點等）。
- 雲端只同步單一檔案 `acacia_data_v2.json`（使用者自己 Google Drive 的應用程式專用資料夾）；不引入共享空間、成員或跨使用者同步機制。

## 分支與合併

- 一律開分支、發 PR，不直接推送到 `main`。
- 沒有使用者明確指示「請合併」，不得自行合併 PR，也不得開啟自動合併。

## 推送前檢查

- 推送前必須全部通過：型別檢查（`npx tsc -b`）、`npm run lint`、`npm test`、`npm run build`。
- 有增減或升級套件時，執行 `npm run licenses` 並一起提交更新後的授權清單。
- 有修改網站圖示（`src/brand/`）時，執行 `npm run icons`。

## 同步修改的範圍

- 介面文字有新增或變更時，6 種語言檔（`src/i18n/locales/` 的 zh-TW、ja、en、ko、fr、de）都要同步更新，不可留空或漏譯。
- 儲存、同步或對外連線有變更時，必須檢查六語隱私權政策（`src/pages/privacy/` 的 `policy.zh-TW.ts`、`policy.ja.ts`、`policy.en.ts` 與 `policyExtra.ts`；`policy.ts` 放型別、日期與按需載入）是否需要一起更新；內容有變更時依 `src/core/consent.ts` 的說明處理 `PRIVACY_VERSION`。
- 只要有「新增功能模組」、「修改資料結構」（`src/core/schema.ts`、儲存或同步格式）或「新增／變更環境變數」（`.env.example`、`VITE_*`），完成程式碼修改後必須主動一併更新 `README.md` 的對應章節（功能亮點、資料欄位、環境變數、部署與 Roadmap），確保文件與程式碼隨時保持同步（詳見 `.agents/rules/readme-sync.md`）。
- 資料儲存（主資料、快照、同意紀錄）一律透過 `src/adapters/kv/` 與 `src/adapters/consentStorage.ts` 讀寫（網頁版 IndexedDB、iOS App 檔案），store 與畫面不直接碰 IndexedDB 或 Capacitor。
- 語言、字體大小、最近搜尋這類小偏好可以用 localStorage，但 key 必須以 `acacia` 開頭（「刪除所有資料」靠這個前綴清除）。

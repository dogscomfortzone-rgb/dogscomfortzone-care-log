# 狗宿喜 Dogs Comfort Zone — 每日住宿照護日誌系統

專為「狗宿喜正向低壓寵物旅館」設計的 RWD 網頁應用，支援員工手機快速拍照錄影回報、自動綁定照護員姓名、飼主專屬密碼鎖時間軸日記，以及退房歷史封存存證匯出。

## 快速部署上線步驟

### 1. 設定 Supabase 雲端資料庫
1. 前往 Supabase 專案的 **SQL Editor**，貼上並執行對話中提供的建表 SQL 語法（建立 `dogs`、`care_logs`、`custom_options` 資料表與 `pet-media` 儲存桶）。
2. 前往 **Authentication -> Users** 建立員工的 Email 與密碼帳號。
3. 點擊頂部 **Connect**（或 **Project Settings -> Data API / API Keys**），複製 `Project URL` 與 `Publishable key`（或 `anon public key`）。

### 2. 上傳至 GitHub
1. 在 GitHub 建立一個新的倉庫（Repository），名稱可設為 `dogscomfortzone-care-log`。
2. 將此資料夾內的所有檔案（包含 `package.json`、`index.html`、`src/` 等）上傳至該倉庫。

### 3. 部署至 Vercel 並產生正式網址
1. 登入 Vercel（選擇免費 Hobby 版），點選 **Add New -> Project** 並匯入剛剛建立的 GitHub 倉庫。
2. 在 **Environment Variables** 區塊新增兩組環境變數：
   - `VITE_SUPABASE_URL`：貼上你的 Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY`：貼上你的 Supabase Publishable / anon key
3. 點擊 **Deploy**，約 1 分鐘後即可獲得正式網址！

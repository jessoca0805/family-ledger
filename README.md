# 小家庭家計簿

給「爸爸、媽媽、新生兒寶寶」使用的家庭記帳 App。記錄房租、買菜、伙食等共同開銷，並把**托嬰費用與育兒補助**做成獨立模組追蹤。介面為森林小屋風（鼠尾草綠、木頭棕框線、圓潤的粉圓字體）。

```bash
npm start          # http://localhost:4200
npm test           # 單元測試（Vitest）
npm run build
```

第一次使用可到「設定 → 載入範例資料」看看完整畫面。

## 部署（GitHub Pages）

push 到 `main` 後，[.github/workflows/deploy.yml](.github/workflows/deploy.yml) 會自動跑測試、建置並部署。網址：

**https://jessoca0805.github.io/family-ledger/**

第一次需要在 GitHub 做一次設定：repo → **Settings → Pages → Build and deployment → Source** 選 **GitHub Actions**。

> 帳本資料不會上傳到 GitHub。沒設定雲端同步時，資料只存在各裝置的瀏覽器裡；設定後見下一節。
> 手機用瀏覽器開啟後選「加入主畫面」，就能像 App 一樣使用。

## 爸媽手機自動同步（Firebase）

設定後，爸媽各自用 Google 帳號登入，兩支手機共用同一本帳：一邊記帳，另一邊幾秒內就會出現；沒網路時照常記，連上網後自動補傳。每一筆帳是雲端上的一份獨立文件，兩人同時記帳也不會互相覆蓋。

只需設定一次（約 10 分鐘，免費方案就夠用）：

1. **建立專案**：到 [Firebase 主控台](https://console.firebase.google.com/) →「新增專案」，名稱隨意（例如 `family-ledger`），Google Analytics 可以關掉。
2. **開啟 Google 登入**：左側「Authentication」→「開始使用」→「Sign-in method」→ 啟用「Google」。
   再到「Settings → 授權網域」新增 `jessoca0805.github.io`（`localhost` 預設已在名單內）。
3. **建立資料庫**：左側「Firestore Database」→「建立資料庫」→ 位置選 `asia-east1`（台灣）→ 以「正式版模式」開始。
4. **設定只有爸媽能讀寫**：Firestore →「規則」，貼上 [firestore.rules](firestore.rules) 的內容，把 `dad@example.com`、`mom@example.com` 換成爸媽的 Gmail，按「發布」。
   （真正的 email 只要放在 Firebase 主控台，不需要 commit 進 repo。）
5. **把設定接到 App**：專案設定（齒輪）→「一般」→「你的應用程式」→ 新增「網頁」應用程式 → 複製 `firebaseConfig`，
   貼到 [src/app/core/sync/firebase.config.ts](src/app/core/sync/firebase.config.ts) 取代 `null`，commit 並 push，GitHub Actions 會自動重新部署。
   這些值本來就會出現在網頁裡，是公開的；保護資料的是第 4 步的規則。
6. **兩支手機各登入一次**：打開網站 →「設定 → 爸媽手機自動同步 → 用 Google 登入」。左上角出現 ☁️ 就是同步好了。

> 第一次登入時，雲端帳本會取代這支手機原本的資料（原本的資料會先在瀏覽器裡另存一份備份）。家庭設定（名稱、照片、稱呼等）以第一支登入的手機為準。
> 沒有填 Firebase 設定時，App 完全不會下載 Firebase，行為和以前一樣只存在本機。

## 功能

| 頁面 | 內容 |
|---|---|
| 🏡 首頁 | 本月收入／支出／結餘、寶寶花費佔比、托育待辦（待繳帳單、待入帳補助）、支出分類、最近紀錄 |
| 📒 記帳 | 依月份瀏覽，按日分組；篩選支出／收入／寶寶相關、付款人、關鍵字 |
| 🍼 托育 | **托嬰帳單**：費用項目、政府補助直接折抵、家長應繳、一鍵建立本月帳單、登記繳費<br>**補助津貼**：育兒津貼、托育補助、生育補助、育嬰留停津貼、地方加碼；進度 待申請 → 申請中 → 已核准 → 已入帳；按月發放的補助可一次建立多個月 |
| 📊 報表 | 全年收支、每月收支圖（可切換表格）、全年分類、**爸媽分攤結算**（依約定比例算出誰該補給誰） |
| ⚙️ 設定 | 爸媽手機自動同步、家計簿名稱與照片、成員稱呼、寶寶生日、分攤比例、托嬰中心與每月預設費用、匯出／匯入備份 |

右下角「＋」在任何頁面都能快速記一筆。

## 架構

```
src/app/
├── core/                     # 與畫面無關的商業邏輯
│   ├── models/               # 型別：family、ledger、childcare
│   ├── data/                 # 預設分類、範例資料
│   ├── services/
│   │   ├── storage.service   # 本機快取（localStorage）、匯出備份
│   │   ├── ledger-title.strategy # 分頁標題＝頁面・家計簿名稱
│   │   └── ui.service        # 跨頁 UI 狀態：記帳表單、toast
│   ├── sync/
│   │   ├── synced-state      # syncedList / syncedValue：store 用的狀態，寫本機也寫雲端
│   │   ├── sync.service      # Firebase 登入、即時監聽、上傳差異、同步狀態
│   │   ├── diff              # 只挑出改過的那幾筆
│   │   └── firebase.config   # Firebase 專案設定（null＝只用本機）
│   ├── stores/               # Signal-based 狀態管理
│   │   ├── ledger.store      # 帳本：所有收支的單一來源
│   │   ├── childcare.store   # 托嬰帳單、補助（會同步寫入帳本）
│   │   └── settings.store    # 家庭設定
│   └── utils/date.ts
├── shared/                   # 可重用 UI：插畫角色、月份切換、Modal、橫條圖、金額 pipe
├── features/                 # 各頁面（皆為 lazy-loaded standalone component）
│   ├── dashboard/
│   ├── transactions/         # 列表、記帳表單、單筆列
│   ├── childcare/            # 托育頁、帳單表單、補助表單
│   ├── reports/
│   └── settings/
├── app.ts                    # Shell：導覽列、FAB、全域表單與提示
└── app.routes.ts
```

### 設計重點

- **帳本是單一事實來源。** 托嬰帳單「繳費」時，自動在帳本新增一筆「托嬰費」支出；補助「入帳」時，自動新增一筆「育兒補助」收入。這些帳目帶有 `source`，在記帳頁點擊會導回托育頁修改。取消繳費、取消入帳或刪除時，帳本會同步更新，報表數字因此永遠一致。
- **補助分兩種記法。** 政府直接撥給托嬰中心的（例如準公共化補助）記在帳單的「補助折抵」，不算家庭收入；要家長申請、匯進戶頭的（例如育兒津貼、生育補助）記在「補助津貼」，入帳時才算收入。
- **付款人與受益人分開記。** `payer` 記錄誰付錢（爸爸／媽媽／共同帳戶），`beneficiary` 記錄花在誰身上（全家／寶寶／爸爸／媽媽）。分攤結算只計入「全家＋寶寶」的開銷中，爸媽各自先墊付的部分。
- **狀態管理用 Angular Signals**（`signal` / `computed` / `linkedSignal`），不需要 NgRx。
- **同步不改商業邏輯。** store 用 `syncedList()` / `syncedValue()` 取代一般 signal：每次 `set` / `update` 都會寫進本機，登入時再把「和改之前相比的差異」送上 Firestore；另一支手機的改動透過即時監聽套用回來。清單類資料（記帳、帳單、補助）一筆一份文件，設定則整份一份文件。

### 視覺（森林小屋風）

- 鼠尾草綠山丘背景、奶油色卡片、木頭棕框線，莓果紅當主要按鈕
- 手機版底部是木頭色導覽列
- 純 SVG 角色：熊爸爸、兔媽媽、戴葉子帽的寶寶、存錢小豬（不需外部圖檔）
- 字體：粉圓（Huninn）
- 圖表的收入（藍）與支出（橘）兩色已驗證過色盲辨識度與對比；圖表提供 hover 提示，也能切換成表格

## 之後可以擴充

- 自訂分類、每月預算與超支提醒
- 固定支出自動產生（房租、保險）
- 補助申請期限提醒
- PWA 離線安裝

> 補助金額與資格以政府最新公告為準。App 內的說明只是提示，不含任何寫死的補助金額。

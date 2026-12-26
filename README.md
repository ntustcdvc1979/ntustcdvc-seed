# 🌱 崇德心靈種子

台科大崇德志工社的心靈修持養成小遊戲。使用者用 Google 帳號登入後，每天領取一則「仙佛慈語」為種子澆水，
並在「學／修／講／辦」四大面向累積修持次數，達成條件即可解鎖成就勳章。

線上版本：<https://ntustcdvc1979.github.io/ntustcdvc-seed>

## 技術架構

| 項目 | 使用技術 |
| --- | --- |
| 前端 | React 19 + Vite |
| 樣式 | Tailwind CSS v4 |
| 動畫 | framer-motion |
| 登入 | Firebase Authentication（Google） |
| 資料庫 | Cloud Firestore |
| 部署 | GitHub Pages（`gh-pages` 套件） |
| 後端 | Cloud Functions（AI 小助手，`functions/`） |
| AI | Gemini API（RAG：`gemini-embedding-2` + `gemini-3.8-flash`） |

## 目錄結構

```
src/
├── App.jsx                  # 主畫面與所有狀態管理（登入、澆水、技能、成就）
├── firebase-config.js       # Firebase 初始化（未進版控，需自行建立）
├── main.jsx                 # React 進入點
├── index.css                # Tailwind 匯入與全域樣式
├── assets/
│   └── AssetManager.js      # 勳章圖與 Logo 的集中管理
├── components/              # 各個彈窗與 UI 元件
├── styles/theme.js          # 主題色
└── utils/
    ├── gameLogic.js         # 成就條件設定、日期判斷
    ├── browserEnv.js        # App 內建瀏覽器偵測與跳轉
    ├── upload*.cjs          # 用 firebase-admin 把 txt 內容批次上傳到 Firestore
    └── *.txt                # 慈語 / 活動 / 考驗題目來源（未進版控）
```

## Firestore 資料結構

| Collection | 說明 |
| --- | --- |
| `users` | 每位使用者一筆，欄位：`name`、`email`、`exp`、`stats`、`badges`、`collection`、`favorite`、`following`、`lastCheckIn`、`shortId`、`isTaoQin`；每日小任務 `dailyTask`（`{ date, id, done, doneAt }`）；寒假挑戰另有 `growthChallengeJoinedAt`、`challengeNotify` |
| `daily_quotes` | 仙佛慈語，欄位：`content`、`author`、`type` |
| `challenges` | 智慧考驗題目，欄位：`content` |
| `events` | 活動公告，欄位：`title`、`description`、`posterUrl`、`endDate` |
| `quote_catalog` | 慈語目錄：把全部慈語與向量打包成少數幾份文件，讀一次約 8 次讀取（只有 Cloud Function 能讀寫，由 `daily_quotes` 自動產生） |
| `ai_chats/{uid}` | 萌芽解憂所的問答紀錄，每人一份文件，只存慈語 id（只有 Cloud Function 能讀寫） |
| `users/{uid}/journal/{YYYY-MM-DD}` | 心田：每天的心情與省思，欄位：`date`、`emotion`、`drawing`、`reflection`、`promptText`、`isPublic`、`authorName`（只有本人能寫；`isPublic` 為 true 的登入者都能讀，其餘只有本人能讀） |
| `reflection_prompts` | 心田的引導題目，欄位：`text`、`order`（登入者可讀，只有管理員能改） |
| `wisdom_draws/{YYYY-MM-DD}` | 智慧語錄每天被抽到的語錄，只有慈語 id 與時間，不含訪客資訊（只有 Cloud Function 能讀寫） |
| `growth_challenge/{uid}` | 寒假成長挑戰的進度，欄位：`name`、`joinedAt`、`days`（每天的 `water` / `journal`）、`streak`、`best`、`lastCompleteDate`（登入者可讀，只有 Cloud Function 能寫） |
| `push_tokens/{uid}` | 推播通知的裝置代碼 `tokens`（只有 Cloud Function 能讀寫） |
| `job_status/challengeReminder` | 早上（`morning`）、晚上（`evening`）最近一次寒假挑戰提醒的發送結果（只有 Cloud Function 能讀寫） |
| `mail_queue` | 待寄出的 Email，寄出後 `status` 變成 `sent` 或 `failed`（只有 Cloud Function 能讀寫） |
| `quote_embeddings` | 舊版的慈語向量，已由 `quote_catalog` 取代；確認一切正常後可以刪除 |

## 本機開發

1. 安裝套件

   ```bash
   npm install
   ```

2. 在專案根目錄建立 `.env`（此檔案不進版控）

   ```
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```

3. 啟動開發伺服器

   ```bash
   npm run dev
   ```

## 常用指令

```bash
npm run dev      # 本機開發
npm run lint     # ESLint 檢查
npm run build    # 打包到 dist/
npm run deploy   # 打包後部署到 GitHub Pages
```

## 在 LINE 裡點開連結

LINE、Facebook、Instagram 的「App 內建瀏覽器」會被 Google 登入直接擋下
（Google 政策：不接受 embedded WebView 的 OAuth 請求），
所以網頁會偵測這些環境並自動導向系統瀏覽器；若自動跳轉失敗，畫面上會提供手動操作說明與複製連結按鈕。

分享連結時，直接在網址後面加上 `?openExternalBrowser=1`，LINE 就會用系統瀏覽器開啟：

```
https://ntustcdvc1979.github.io/ntustcdvc-seed/?openExternalBrowser=1
```

在一般電腦瀏覽器加上 `?inAppTest=line`（或 `facebook`、`instagram`）可以預覽該引導畫面。

## 管理後台

網址：<https://ntustcdvc1979.github.io/ntustcdvc-seed/#/admin>（管理員登入後，也可以從「⚙️ 設定」裡的「🛠 管理後台」進入）

- 依名字或 Email 搜尋使用者，切換「道親 / 非道親」（`isTaoQin`）
- 新增、編輯、刪除「近期活動」，可預覽前台的樣子；海報可直接貼 Google 雲端硬碟分享連結。
  活動透過 Cloud Function（`saveEvent` / `deleteEvent`）寫入並檢查管理員身分，不需要修改 Firestore 規則。
  原本的 `uploadEvents.cjs` 仍可使用
- 「語錄」分頁：智慧語錄頁的 QR Code，可下載 PNG（1024×1024）印在海報上；下方列出最近 7 天任何人抽到的語錄與時間
- 「挑戰」分頁：寒假成長挑戰的參加名單（見下方「寒假成長挑戰」）
- 前端只負責決定要不要顯示介面（`src/config/admin.js`，存的是管理員 Email 的 SHA-256）；
  真正阻擋非管理員修改的是 Firestore 規則
- Firestore 規則放在專案根目錄的 `firestore.rules`。因為含有管理員 Email，**此檔不進版控**，
  修改後在專案根目錄執行 `npx firebase-tools@latest deploy --only firestore:rules` 發布
  （或到 Firebase Console → Firestore Database → 規則，貼上整份內容並發布）

新增管理員：在 `src/config/admin.js` 加入對方 Email 的 hash，並在 `firestore.rules` 的 `isAdmin()` 加上對方 Email。

## 心田（每日修辦省思）

主畫面左側的 🌾 心田 按鈕，今天記錄過會打勾。

- **選日期**：上方的「田」預設顯示最近 7 天，點月份可展開整個月；寫過的日子會長出那天的心情。可以補寫或修改過去任何一天，不能寫未來
- **心情**：感恩、歡喜、憂愁、我也不懂自己的內心、心煩、平靜六種貼圖，或「自己畫」一張（256×256 PNG，存在紀錄裡）
- **省思**：寫下那天遇到的人事物；不知道寫什麼時，可以選一個引導題目來回答
- **回顧**：由新到舊看過去的紀錄，每一則都能編輯，也能單獨切換公開 / 不公開（改成公開前會先確認）
- **心園**：大家公開的心田，由新到舊，顯示作者暱稱
- 每天一份，可以反覆修改；寫到一半要換日期或關閉時會先確認；**預設不公開，只有本人看得到**，管理員也看不到
- 公開時顯示的暱稱由規則核對必須等於本人資料裡的 `name`，無法冒用別人的名字；
  心園的查詢需要 `firestore.indexes.json` 的索引（`npx firebase-tools@latest deploy --only firestore` 會一起發布規則與索引）
- 貼圖設定在 `src/config/emotions.js`，之後想換成自己設計的圖，加上 `image` 欄位即可（新增心情時也要同步修改 `firestore.rules`）

修改引導題目：在 `src/utils/` 建立 `prompts.txt`（一行一題），然後執行
`node .\uploadPrompts.cjs`。資料庫的題目會變得和檔案一模一樣；沒有 `prompts.txt` 時使用
`src/data/defaultReflectionPrompts.json` 的預設題目。

## 每日小任務

主畫面左側 🌾 心田 下方的 🎯 小任務 按鈕，今天完成過會打勾。

- 每天第一次打開時隨機抽一項（避開昨天的），同一天不會變；按「🔄 換一個」才會重抽，按「✅ 我完成了」之後就不能換
- 每項附上相關的仙佛慈語（2～4 則），非道親只看到一般慈語，和澆水抽慈語的規則一樣
- 標 `taoqinOnly: true` 的任務（例如「用三寶靜心一分鐘」）只會抽給道親
- 任務清單在 `src/config/dailyTasks.js`，慈語內容複製自 `daily_quotes`（附原本的文件 id）；新增任務加一筆即可，已有的 `id` 不要改
- 記錄存在 `users/{uid}.dailyTask`，完成後由 `onUserWrittenForChallenge` 記進寒假成長挑戰
- 管理後台的「🎯 小任務」分頁可以看目前所有任務和各自的慈語（標示道親 / 一般）

## 寒假成長挑戰

每天 **💧 澆水**（領取慈語）＋ **🌾 寫心田** ＋ **🎯 完成每日小任務**，三件都完成算一天，累積連續完成天數。
（2026-12-26 起加入小任務；之前的日子只要澆水＋寫心田，`TASK_RULE_SINCE` 在前端與 Cloud Function 各有一份，要一起改）

開放給所有登入的使用者。開放範圍由 `src/config/growthChallenge.js` 的 `GROWTH_CHALLENGE_ROLLOUT` 和
`functions/growthChallenge.js` 的 `ROLLOUT` 控制（兩邊要一起改）：`'admin'` 只有管理員，`'all'` 全部開放。

**只有自己在網頁上按下「加入挑戰」的人才會收到推播和 Gmail**：推播代碼只在加入（或已加入後在設定裡打開推播）時才會存下來，
提醒也只發給 `growth_challenge` 裡的參加者。

- 主畫面 🎯 小任務 下方的「🔥 N 天」顯示連續天數，點進去看今天三件事做到了沒，沒做的可以直接「去做」，也能打開挑戰排行榜；
  還沒加入的人按了會跳出邀請。連續天數讀自己的 `growth_challenge/{uid}`（每次使用讀一次），今天的進度用主畫面的資料，三件做完會馬上 +1
- 還沒加入的人，打開網頁會跳出邀請。按「加入挑戰」才算加入，之後不再詢問；按「下次再說」，下次打開網頁會再問
- 加入時可以分別選要不要「🔔 推播通知」和「✉️ Gmail」（預設都要），選了推播才會詢問通知權限；
  加入後會**傳一則推播到這台裝置、寄一封說明信到登入的 Gmail**（沒選的就不會發）
- 已加入的人在「⚙️ 設定 → 寒假挑戰通知」可以隨時分別開關推播與 Gmail，存在 `users/{uid}.challengeNotify`（`{ push, email }`，沒設定過視為都要）；
  Cloud Function 發送前會先看這個設定
- 排行榜多一個「🔥 寒假挑戰」分頁：每位參加者現在的連續天數、最高紀錄，以及今天完成了哪幾件；
  已加入但這台裝置沒開通知的人，可以在這裡按「🔔 開啟通知」
- 今天還沒完成不會馬上歸零，最後完成日是昨天也還算連續；只有當天寫的心田才算數（補寫過去的日子不算）
- 進度由 Cloud Function（`onUserWrittenForChallenge`）根據 `users` 的 `lastCheckIn`、`lastJournalDate` 自動更新，前端改不了天數
- **每天早上 9:00、晚上 21:00（台灣時間）提醒**（`sendDailyChallengeReminder`）：用推播和 Gmail 提醒今天還沒完成的參加者，
  各自照設定（推播、Gmail 分開）；內容依連續天數與今天還差哪一件（澆水／寫心田／小任務）而不同，晚上那次只提醒還沒做的；
  今天已經完成的人不會收到。提醒信寄到登入的 Google 帳戶 Email，寄出後會從 `mail_queue` 刪掉
- 管理後台的「🔥 挑戰」分頁：參加名單、Email、連續天數、通知裝置數、說明信寄送狀態，可以把人移出（測試加入流程用）；
  「👀 預覽」可以看邀請視窗、還沒加入的人看到的排行榜、各種狀況下的提醒推播與信件（都不會真的加入或發送，提醒內容由 `previewChallengeReminders` 產生）；
  上方顯示早上、晚上最近一次提醒的結果，「立即發送」可以不等到 9 點直接發一次（`sendChallengeReminderNow`）
- 開放範圍：`src/config/growthChallenge.js` 與 `functions/growthChallenge.js` 的 `ROLLOUT`，
  `'admin'` 只有管理員看得到，`'all'` 全部開放（**兩邊要一起改**，改完部署網站與 functions）

### 推播通知

- 使用 Firebase Cloud Messaging，service worker 是 `public/push-sw.js`
- Android（Chrome）允許通知就能收到；**iPhone 要 iOS 16.4 以上，先用 Safari「分享 → 加入主畫面」，再從主畫面開啟**
  （`public/manifest.webmanifest` 就是為了這個）；LINE 內建瀏覽器收不到

### 設定 Gmail 寄信（第一次）

說明信用 Gmail 寄出（`sendQueuedMail`）。還沒設定時信會留在 `mail_queue`，其他功能照常運作。

1. 選一個寄件用的 Gmail，開啟兩步驟驗證，到 <https://myaccount.google.com/apppasswords> 建立一組「應用程式密碼」
2. 在專案根目錄執行，依提示貼上寄件 Gmail 和應用程式密碼（不要加引號）：

   ```powershell
   npx firebase-tools@latest functions:secrets:set GMAIL_USER
   npx firebase-tools@latest functions:secrets:set GMAIL_APP_PASSWORD
   ```

3. 刪掉 `functions/.env` 裡的 `GMAIL_ENABLED=false`（沒有這個檔案就略過），然後部署：

   ```powershell
   npx firebase-tools@latest deploy --only functions:sendQueuedMail
   ```

設定之前排進佇列的信不會補寄；要測試時，在管理後台把自己移出挑戰，重新整理網頁再加入一次。
`GMAIL_ENABLED=false` 的用途：Firebase 部署 functions 時會檢查所有用到的金鑰，Gmail 還沒設定好時用它跳過寄信函式。

## 智慧語錄（不需登入）

網址：<https://ntustcdvc1979.github.io/ntustcdvc-seed/wisdom.html>（QR Code 在管理後台的「語錄」分頁）

- 只有抽仙佛慈語一個功能，**不需要 Google 登入**，所以在 LINE 掃 QR Code 打開也能直接用
- 身分等同非道親：後端（`getQuotes`）對未登入的請求只回傳一般慈語（`non_Taoqin`）
- 獨立的進入點（`wisdom.html` → `src/wisdom/`），不載入登入與 Firestore，頁面很輕，也不花任何 Firestore 讀取次數
- 每抽一次會匿名記一筆（`recordWisdomDraw`，一次寫入），給後台看最近 7 天抽到的語錄

## Firestore 讀取次數

| 動作 | 現在 | 以前 |
| --- | --- | --- |
| 登入後載入慈語 | 0（Function 快取） | 每人每次 515 |
| 萌芽解憂所載入索引 | 約 8 | 1,030 |
| 打開萌芽解憂所紀錄 | 1 | 最多 50 + 150 |
| 重複打開排行榜 / 近期活動 | 5～10 分鐘內 0 | 每次全部重讀 |
| 排行榜按追蹤 | 0 | 整份名單重讀 |
| 智慧語錄抽慈語 | 0 | — |

## 萌芽解憂所（AI）

主畫面右下角的 🌱AI 按鈕。使用者描述煩惱，系統用 RAG 從資料庫找出最相關的仙佛慈語回覆。

```
使用者提問 ──▶ Cloud Function askQuotes（asia-east1）
                 ├─ 把問題轉成向量（gemini-embedding-2）
                 ├─ 與慈語目錄的向量比對相似度，取前 8 則候選（非道親只會比對一般慈語）
                 └─ Gemini 從候選中挑 1~3 則並寫一句引言
            ◀── 慈語原文直接取自 Firestore，一字不改
```

- **慈語不會被改寫**：Gemini 只回傳候選的「編號」，慈語文字一律由資料庫原文呈現
- **金鑰不外流**：Gemini API 金鑰存在 Firebase Secret Manager，不在前端、也不在 git
- 沒有提問次數上限；Gemini 免費額度是全站共用的，被用完時會請使用者稍等再試
- 問答紀錄存在伺服器，換裝置也看得到；使用者可以自己按「清除紀錄」刪除
- 慈語卡片可以點愛心收藏，會出現在「智慧錦囊」
- 開放範圍由 `src/config/admin.js` 的 `AI_ROLLOUT` 控制：`'admin'` 只有管理員看得到，`'all'` 全部開放

### 電腦版（長篇內容）

在自己電腦上使用，跟網頁版是同一套慈語目錄、模型與挑選規則，但沒有 300 字限制，也不會出現在網頁或歷史紀錄裡。
長文會先切成約 500 字一段，每段各自比對，所以內容談到好幾件事時，每件事都有機會找到對應的慈語。

把長文存成 UTF-8 文字檔放在 `functions\local\`（此資料夾不進版控），然後在 PowerShell：

```powershell
cd functions
$env:GEMINI_API_KEY="你的金鑰"
npm run ask -- local\心事.txt
npm run ask -- local\心事.txt --pick 5 --out local\結果.txt
npm run ask -- "也可以直接輸入短短一句"
npm run ask -- --help
```

| 選項 | 說明 | 預設 |
| --- | --- | --- |
| `--pick` | 最多挑幾則慈語（1~10） | 3 |
| `--top` | 交給 AI 挑選的候選數量 | 12 |
| `--reply-length` | 引言字數上限 | 100 |
| `--non-taoqin` | 只從一般慈語中挑 | 全部 |
| `--out` | 結果另外存成文字檔 | — |
| `--verbose` | 顯示每則候選的相似度與對應的段落 | — |

每次執行大約花 8 次 Firestore 讀取，加上「段數 + 1」次 Gemini 呼叫，跟網頁版共用同一個免費額度。

### 第一次部署

需要 Firebase 的 **Blaze（用量計費）方案**才能使用 Cloud Functions；小社團的用量在免費額度內。

```bash
cd functions
npm install
npx firebase-tools@latest login
npx firebase-tools@latest functions:secrets:set GEMINI_API_KEY
npx firebase-tools@latest deploy --only functions
```

`secrets:set` 會要求你貼上金鑰，金鑰只會存進 Secret Manager。
（電腦全域安裝的舊版 `firebase` 指令在 Node 25 會壞掉，請用上面的 `npx firebase-tools@latest`。）

### 新增仙佛慈語

和以前一樣用 `uploadQuotes.cjs` 上傳就好，**不用再跑其他指令**：

```powershell
cd src\utils
node .\uploadQuotes.cjs
```

慈語有任何新增、修改、刪除（包含在 Firebase Console 直接改），`onQuoteWritten` 會標記「目錄需要更新」，
`refreshQuoteCatalog` 每 10 分鐘檢查一次並重建目錄，順便替新慈語算向量（每次最多 80 則，多的下一輪繼續）。
網站最晚約 15 分鐘就會抽得到新慈語。

想讓新慈語**馬上**生效，或一次上傳了好幾百則想一次算完，可以手動重建：

```powershell
cd functions
$env:GEMINI_API_KEY="你的金鑰"; npm run build-index
```

免費額度每分鐘只能算 100 則向量，500 則約 5~6 分鐘；中斷了重新執行會接著處理。

### 更換金鑰 / AI 回覆「金鑰設定有誤」

```powershell
cd functions
$env:GEMINI_API_KEY="新的金鑰"; npm run check-key        # 先確認金鑰可用
npx firebase-tools@latest functions:secrets:set GEMINI_API_KEY   # 貼上時不要加引號
npx firebase-tools@latest deploy --only functions                # 一定要重新部署才會生效
```

Cloud Function 部署時會固定使用當下的金鑰版本，**只改 secret 不重新部署，Function 還是會用舊的金鑰**。
查看錯誤紀錄：`npx firebase-tools@latest functions:log --only askQuotes`。

## 批次上傳內容

`src/utils/` 下的腳本會讀取同目錄的 txt 檔並寫入 Firestore，需要 Firebase 服務帳戶金鑰
`src/utils/serviceAccount.json`（此檔案不進版控）。

```bash
node src/utils/uploadQuotes.cjs
node src/utils/uploadEvents.cjs
node src/utils/uploadChallenges.cjs
node src/utils/uploadPrompts.cjs   # 心田引導題目（同步，不會重複）
```

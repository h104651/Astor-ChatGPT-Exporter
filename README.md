## 日常使用（v0.2.10 / AI Handoff v1.1）

開啟要交接的 ChatGPT 對話，點插件的「一鍵 AI 交接匯出」，保留視窗直到啟動下載；把 JSONL 檔交給新 AI Session。無須選格式或填工作主題。進階選項保留既有格式、工作主題、備援、增量及診斷。資料核心和 Coverage 不變。瀏覽器可能要求下載確認。若擷取失敗，不下載部分資料。

# Astor ChatGPT Exporter v0.2.9 — AI Handoff v1.1 targeted fixes

Independent private-use Edge/Chromium extension. Not affiliated with OpenAI. Current branch is experimental, not a production release.

## 安裝及驗收
1. 解壓固定 Commit ZIP，保留 `extension` 資料夾。
2. 開啟 `edge://extensions/`，啟用開發人員模式；載入包含 manifest.json 的 extension 資料夾。更新時覆蓋原資料夾並 Reload。
3. 重新整理已儲存的 ChatGPT 對話；先使用非敏感、已完成生成的對話。
4. 點「快速匯出目前會話」，保持 popup 開啟。確認訊息數、API mode、頁數及耗時。選 MD/TXT/JSON 下載或複製。
5. 如果 API 停止，手動選 DOM 備援或官方 JSON 離線匯入。只回報錯誤代碼、頁數、訊息數、耗時；不要分享 Session、Token、Headers 或會話正文。

## 三個引擎
- API First：依使用者批准的變更，短暫使用目前瀏覽器登入授權，只讀取目前已儲存 UUID 會話。新版複數會話端點、100 turns/page，從較新頁向較舊頁取得並還原順序。只有第一頁 404/405 時使用舊單數端點。遇 401/403/429、轉址、未知格式、重複 ID、游標循環、身分不一致或其他錯誤即停止。無固定總頁數、總容量或總時間上限；單次請求與峰值記憶體保護見 v0.2.6。結構驗證不等於實際 UI 完整性，端點未公開支援，可能變更。
- DOM：支援舊版及已觀察到的新版 App Shell 角色標記；只擷取本次觀察到的當前分支，嘗試自動捲動並恢復位置，結果始終標為 unverified。真實新版 DOM 回歸尚未完成。
- 官方資料：離線匯入 conversations.json（250 MB 上限），按 current_node/parent 解析選定分支。只驗證供給檔案的結構，不保證更新至現在。

## 安全設計
- Manifest V3，僅 activeTab + scripting；無背景程序、常駐 content scripts、額外 host permissions、外部 update URL、Cookie/Storage API、第三方依賴或遙測。
- API 模式單次手動觸發，isolated world 內的憑證只用於固定 chatgpt.com 同源 GET，拒絕 redirect；不輸出或保存 Session 原始資料、Token 或原始 metadata。無憑證擷取後轉發、無批量帳號掃描、無其他網域請求。Popup CSP connect-src none。DOM 模式無主動網路程式碼；ChatGPT 網頁自身可能在正常使用時發出請求。
- 僅輸出選定分支可見 user/assistant 文字；排除系統、內部工具、隱藏推理、非文字附件。特殊卡片、引用、DIL 顯示內容等可能不完整，不能宣稱 100% UI parity。原始 Markdown 可能含未解決的標記。
- 匯出資料僅在 popup 記憶體暫存，清除或關閉後不再持有；檔案、剪貼簿、同步資料夾及其他應用程式可能自行同步資料。Markdown 連結可能被其他閱讀器解析；插件不渲染外部內容。沒有零風險保證。

## 測試
Node 22: `node tests/test_api.mjs && node tests/test_api_limits.mjs`.
Chromium synthetic runtime: `python tests/test_api_browser.py`.
Other regression: `node tests/test_formats.mjs`, `node tests/test_diagnostics.mjs`, `python tests/test_security.py`, `python tests/test_browser.py`, `python tests/test_shell_browser.py`. Browser tests require Python Playwright + Chromium at /usr/bin/chromium (adapt path on other platforms).
See docs/API-V021-VALIDATION.md for actual results and outstanding gates. TEST-REPORT.md and docs/API-FIRST-VALIDATION.md are historical prior-version evidence, not current acceptance.

## GitHub
Private repository h104651/Astor-ChatGPT-Exporter. PR #2 DOM fallback; PR #4 stacked API First; Issue #3. All changes/evidence committed. Do not commit actual chat exports, account credentials or request headers. No upstream source copied. Review and live gate required before merge.

## v0.2.2 文字品質
預設乾淨 Markdown；另提供原始 Markdown（-raw.md），JSON 保存可見訊息的原始與清理文字。僅做本機保守轉換，使用者正文不改寫，程式碼保留；不執行排版表達式，無法解析時保留原文。未取得的引用網址、媒體、動態區塊與原文回退均有計數，不能宣稱 UI 100% 還原。API、授權、分頁及權限不變；真實會話的圖片及暫時進度訊息尚未完整保存。測試：node tests/test_clean.mjs。見 docs/CONTENT-QUALITY-V022.md。

## v0.2.3 保留原文與驗收門禁
修正原始 Markdown 保存、未解析來源線索、表格內引用、巢狀及不完整排版原文回退、縮排程式碼及官方離線資料的隱藏內容排除。品質指標為已觀察下限，不代表所有遺漏皆可計數。原始文字備份以 API 已取得的可見文字為準，不是伺服器原始資料。未取得的媒體或暫時訊息不能憑空補齊。先完成自動回歸，才進行最後一次 Edge 驗收。見 docs/CONTENT-PRESERVATION-V023.md。

## v0.2.4
已取得文字的排版精簡（保護程式碼、保留未解析區塊原文）、表格內文字、只在同一可見訊息明確提供來源 ID 與網址時還原連結；拒絕歧義及疑似授權連結。擷取時直接計數非文字部分、不支援紀錄和空白文字紀錄，與正文占位符出現次數分開。API 請求、授權、分頁、權限均不變。來源資料缺失、未擷取附件與暫時訊息仍不能還原；真實 UI 完整性仍未確認。見 docs/QUALITY-V024.md。

快速匯出另以一次本機唯讀快照核對目前已載入的網頁回覆，不捲動、不點擊、不額外發送網路請求。僅在會話及訊息 ID 精確一致時補充未解析回覆的可見文字與已觀察連結；不替換原始 API 文字、不猜測引用對應，不宣稱全歷史已核對。重複但不同內容的 ID、不可見內容及不安全目的地不採用。未載入的歷史仍可能缺少補充內容。

## v0.2.5 檔名規則
預設「會話名稱_YYYY-MM-DD_HH-mm-ss.ext」，採瀏覽器／作業系統本地時區及擷取完成時間，同次擷取不同格式共用時間戳，原始 Markdown 加 -raw。Markdown/TXT 標頭保留原始 UTC 並增加含時區偏移的本地時間。Windows 不合法字元與裝置保留名稱做安全處理，長標題截斷不拆分 Unicode 代理對。若同秒同名或重複下載同一擷取結果，瀏覽器仍可能加入 (1)，不覆蓋舊檔。API/DOM 擷取、授權、內容清理與權限均不變。

## v0.2.6 長會話容量修正（取代舊版總容量、總頁數與總時間限制）
官方未公開單一會話歷史的固定 bytes 上限。本版不設 64 MiB 累計容量、100 頁、100000 訊息或 60 秒整段總時間上限；逐頁解析、只保存篩選後的可見文字。每次請求 120 秒逾時，普通頁 32 MiB，超限只縮小同一游標的回合數（100→50→25→12→6→3→1），單回合或無分頁舊端點最多 256 MiB，仍受瀏覽器記憶體、字串、擴充功能訊息傳輸及磁碟限制。超限、循環游標、身分不符、401/403/429 均不輸出不完整檔案；不重試授權或限流。報告顯示實際收到的 bytes、頁數、調整次數。此版本不是無限記憶體或串流落盤實作；真實大會話仍須驗收。

## v0.2.7 AI Handoff (first candidate)
預設 AI Handoff JSON：一次保存原始已擷取文字、訊息 ID／時間、索引、SHA-256 正文與 payload 雜湊、引用及附件描述、可取得的補充、紀錄分類與遺漏清單。原始／乾淨 MD、TXT、原有 JSON 保留。已知憑證樣式在 AI 模式遮蔽並計數；任意秘密無法保證辨識，分享前請審閱。工具紀錄僅做安全分類，不輸出未證實公開的工具內容；附件只有描述，不包含原始位元組。未知候選類型不直接匯出 payload。沒有新權限或 API 路徑；v0.2.6 分頁策略不變。AI 交接驗收與真實類型盤點尚待實機。見 docs/AI-HANDOFF-V027.md。

離線驗證：在專案根目錄以 Node.js 22 執行 `node scripts/verify-handoff.mjs <匯出檔案>`，會輸出實際檔案 SHA-256、內嵌資料及正文雜湊驗證結果；可附上已保存的預期 SHA-256 進行比對。雜湊證明匯出後未意外變更，不證明平台資料完整性、作者真偽或 UI 一致性。AI 模式優先使用 API 擷取的 original_text，而非排版衍生版本；若兩者不同，報告差異數量。

## v0.2.8 / AI Handoff v1.1
原 v1 JSON、Raw、Readable 不變更欄位語意；另提供 JSONL、Evidence Index、Continuation 候選索引及增量檔。增量以同會話已驗證的完整 v1 為基準，完整擷取後本機比對，不跳過歷史頁；相同正文不重複，修改及離開 Active Branch 的 ID 明確記錄。分支切換原因不推定。證據索引皆為原文提及或擷取的引用對應，非外部查證。Continuation 不自行摘要或認定完成進度。JSONL 可重建原 v1；仍受整體擷取及 v1 序列化記憶體限制，不宣稱無限落盤。附件與公開工具缺少已驗證的擷取來源，維持明確未取得，不放寬安全過濾。下載顯示實際位元組及正文 Token 粗估（非模型 tokenizer）。

### 離線分段交接（Node.js 22）
`node scripts/handoff-v11.mjs pack <完整v1.json> <新資料夾>` 建立分段 JSONL、獨立 evidence_index.json、continuation.json、audit.json、附件清單與檔案 SHA-256。`verify-package <資料夾>` 驗證；`unpack <資料夾> <新v1.json>` 無損重建；`apply <基準v1.json> <delta.json> <新v1.json>` 驗證及重建增量。`restore-jsonl <handoff.jsonl> <新v1.json>` 將插件 JSONL 還原。可選第三個 pack 參數為本機附件對照 JSON，陣列每項含 attachment_index、path、confirmed_shareable:true（可選 expected_sha256），明確由使用者選取已下載且允許分享的附件；保存實際 bytes、SHA-256、原描述 MIME，標記非平台身分驗證。未取得附件明確記錄，二進位任意秘密未掃描，請勿加入機密檔。輸出目錄或檔案必須不存在，失敗不標記完成。仍不是全程串流擷取。

## v0.2.9 限定修正
網址使用括號感知的字元掃描；每項衍生證據明確保存原始範圍 source_text 與衍生／正規化值。保留 occurrence entries，groups 提供正規化去重索引；未明確關聯的 PR/CI/分支不得跨訊息推定 Repository。另提供 Evidence Index JSONL，原有 Handoff JSONL 仍可還原。Continuation 可選填工作主題及匯入外部語意分析，必須附 v1 source_digest、各 Workstream ID、每項 claim 的訊息 ID、正文 SHA-256、UTF-16 位置；不自動判定歷史分析正確性或即時驗證。見 docs/AI-HANDOFF-V11-FIX.md。原始 v1 正文、分頁、增量、工具／附件 Coverage 不變。

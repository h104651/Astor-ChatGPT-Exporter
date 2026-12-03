# Astor ChatGPT Exporter v0.2.1 candidate

Private-use, original implementation; not affiliated with OpenAI. This is a **local MVP**, not a fork or a production-certified release.

## 安裝 Microsoft Edge

1. 解壓縮 ZIP，將 `extension` 資料夾保留在固定位置。
2. 開啟 `edge://extensions/`，啟用開發人員模式。
3. 按「載入解壓縮擴充功能」，選取包含 manifest.json 的 `extension` 資料夾。
4. 打開已儲存的 ChatGPT 對話，等待回答完成，點工具列的 Astor ChatGPT Exporter，再按「擷取目前會話」。擷取中不要關閉 popup、切換頁面或操作捲動。
5. 確認訊息數量及警告，選 MD/TXT/JSON，下載或複製。若複製受瀏覽器限制，改用下載。

## 完整性與限制

- DOM 模式只擷取本次可觀察的當前對話分支，嘗試捲動至頂端再逐步往下，最後恢復捲動位置。任何 DOM 匯出均標示 `unverified`，不能保證取得完整伺服器歷史。掃描上限 100 秒或 1200 步；可能遺漏非典型頁面、延遲載入、特殊卡片或非標準渲染內容。圖片只保留 alt 文字，附件不下載，未顯示的引用或工具資料不保證取得。
- 可使用離線匯入官方資料匯出的 `conversations.json`（上限 250 MB），選取會話後依 current_node / parent 解析目前分支，偵測缺失或循環。`archive_active_chain_validated` 代表供給的檔案之分支結構已驗證，不保證檔案最新或全含所有畫面元素。只保留使用者與可見助理文字，其他分支、隱藏訊息、非文字內容不匯出。
- 快速 API 模式使用未公開支援的同源會話端點，僅讀取目前會話。無額外 Token 讀取、無批次掃描、無隱藏推理或系統訊息輸出。API 失敗後須手動選擇 DOM 或離線備援。

## 安全設計

- Manifest V3，僅 activeTab + scripting；無常駐腳本、背景程序、host permissions、外部更新 URL、Cookie/Storage API、第三方依賴或遙測。API 模式只允許一個同源 GET；DOM 模式無主動網路。
- Popup CSP `connect-src 'none'`，僅本地腳本；isolated-world DOM collector 無主動網路程式碼；API collector 僅同源單次 GET。正常 ChatGPT 頁面本身可能因捲動發出請求，不屬於擴充功能對第三方上傳。
- 只在手動觸發後擷取指定 ChatGPT 網域。匯出資料暫存在 popup 記憶體，關閉或清除後不再由插件持有。下載與複製會將資料交給本機檔案系統與剪貼簿；同步資料夾、剪貼簿同步、其他插件仍可能造成外傳，請自行選擇安全儲存位置。
- Markdown/JSON 只寫入本地文件，不渲染為 HTML。其他 Markdown 閱讀器可能解析原始連結或外部資源；注意後續工具的行為。
- 任何程式皆無法保證零風險；此版本未進行獨立滲透測試或真實 Edge 登入驗收。

## 測試

`node tests/test_formats.mjs` — Node 22（ES modules）。

`python tests/test_security.py` — Python 3 標準函式庫靜態檢查。

`python tests/test_browser.py` — Python Playwright + Chromium，Linux executable `/usr/bin/chromium`（其他 OS 請調整）。合成 DOM 置於 about:blank，測試時以詞法變數模擬 ChatGPT location；不是實際 ChatGPT 或完整擴充功能的端對端測試。測試掃描 1000 則虛擬化訊息、順序、去重、中文、程式碼、表格、連結、捲動還原和零觀察到的請求。

## 來源與交付

候選 MIT 專案：danbenba/GPTExporter、Via-wan/chatgpt-trail-exporter、yesooner/chatgpt-conversation-export-extension。因本執行環境無法直接 clone，未完成上游 SHA 或程式碼審查；此交付為獨立程式碼，未複製上游，非 GitHub fork。已入庫私人 GitHub Repository；初始本機與遠端 Commit 歷史不同。未使用任何真實會話測試。

建議下一步：建立私人 repo 後上傳此資料夾（不要加入真實匯出或憑證）；在 Edge 用非敏感對話驗收，將 DOM 匯出與官方 archive 逐則對照，確認長對話及各類格式，並以瀏覽器網路記錄驗證實際流量。

## v0.1.1 診斷候選版
若擷取失敗，請記錄 popup 的錯誤代碼與 selector 計數，不要分享會話內容或登入憑證。`node tests/test_diagnostics.mjs` 驗證序列化錯誤回傳。此版尚未完成真實 Edge 驗收，舊版測試報告不代表本版通過。

## v0.2.0 快速擷取（實驗候選）
只允許 chatgpt.com 已儲存 UUID 會話；API 請求單次、20 秒超時、32 MiB 上限、拒絕轉址、拒絕缺失/循環 parent chain 與未知 schema。沒有 session token endpoint、Authorization header、憑證擷取或重試。`api_active_chain_validated` 僅表示回應的 active chain 結構有效，尚未驗證實際 UI 完整性。API 401/403/404/429 等失敗直接停止。請使用不敏感對話驗收；勿分享匯出正文或憑證。`node tests/test_api.mjs` 測試合成 API 回應；不代表真實 Cookie 授權可行。

## v0.2.1 授權與分頁變更（取代 v0.2.0 的 Cookie-only 規格）
使用者已同意在單次匯出中短暫使用現有登入 Session 授權。只在 chatgpt.com 目前會話、isolated world、手動觸發；不將憑證傳至 popup、寫入儲存、日誌或文件。所有主動請求僅為同源 GET，拒絕轉址；新版複數端點分頁優先，僅第一頁 404/405 時相容舊版單數端點。401/403/429 停止，不繞過授權或限流。最多 100 頁、64 MiB 累計、60 秒。任一頁失敗、分頁迴圈、重複 ID 或不完整 flags 不輸出。此為非公開 API 候選版，真實 Edge 驗收及 UI 完整性仍待驗證。

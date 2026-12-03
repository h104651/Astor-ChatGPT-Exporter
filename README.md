# Astor ChatGPT Exporter v0.1.0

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
- 不使用未公開 API，不擷取 Token，不批次掃描帳號歷史，不擷取系統或隱藏推理。

## 安全設計

- Manifest V3，僅 activeTab + scripting；無常駐腳本、背景程序、host permissions、外部更新 URL、Cookie/Storage API、第三方依賴、遙測、網路請求。
- Popup CSP `connect-src 'none'`，僅本地腳本；isolated-world collector 無主動網路程式碼。正常 ChatGPT 頁面本身可能因捲動發出請求，不屬於擴充功能對第三方上傳。
- 只在手動觸發後擷取指定 ChatGPT 網域。匯出資料暫存在 popup 記憶體，關閉或清除後不再由插件持有。下載與複製會將資料交給本機檔案系統與剪貼簿；同步資料夾、剪貼簿同步、其他插件仍可能造成外傳，請自行選擇安全儲存位置。
- Markdown/JSON 只寫入本地文件，不渲染為 HTML。其他 Markdown 閱讀器可能解析原始連結或外部資源；注意後續工具的行為。
- 任何程式皆無法保證零風險；此版本未進行獨立滲透測試或真實 Edge 登入驗收。

## 測試

`node tests/test_formats.mjs` — Node 22（ES modules）。

`python tests/test_security.py` — Python 3 標準函式庫靜態檢查。

`python tests/test_browser.py` — Python Playwright + Chromium，Linux executable `/usr/bin/chromium`（其他 OS 請調整）。合成 DOM 置於 about:blank，測試時以詞法變數模擬 ChatGPT location；不是實際 ChatGPT 或完整擴充功能的端對端測試。測試掃描 1000 則虛擬化訊息、順序、去重、中文、程式碼、表格、連結、捲動還原和零觀察到的請求。

## 來源與交付

候選 MIT 專案：danbenba/GPTExporter、Via-wan/chatgpt-trail-exporter、yesooner/chatgpt-conversation-export-extension。因本執行環境無法直接 clone，未完成上游 SHA 或程式碼審查；此交付為獨立程式碼，未複製上游，非 GitHub fork。GitHub 工具無建立 repo 功能；無遠端推送。未使用任何真實會話測試。

建議下一步：建立私人 repo 後上傳此資料夾（不要加入真實匯出或憑證）；在 Edge 用非敏感對話驗收，將 DOM 匯出與官方 archive 逐則對照，確認長對話及各類格式，並以瀏覽器網路記錄驗證實際流量。

## v0.1.1 診斷候選版
若擷取失敗，請記錄 popup 的錯誤代碼與 selector 計數，不要分享會話內容或登入憑證。`node tests/test_diagnostics.mjs` 驗證序列化錯誤回傳。此版尚未完成真實 Edge 驗收，舊版測試報告不代表本版通過。

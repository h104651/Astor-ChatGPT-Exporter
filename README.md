# Astor ChatGPT Exporter

**v0.2.10 · AI Handoff V1.1** — 個人使用的 Edge / Chromium 瀏覽器擴充功能。

一鍵將目前 ChatGPT 對話匯出為 AI 交接檔，讓新的 AI Session 能接續長期研究、程式開發與決策歷程，減少上下文遺失及重工。非 OpenAI 官方產品。

## 下載與安裝

1. [下載 main 最新 ZIP](https://github.com/h104651/Astor-ChatGPT-Exporter/archive/refs/heads/main.zip)，解壓縮。
2. 開啟 Microsoft Edge 的 `edge://extensions/`（Chrome 使用 `chrome://extensions/`）。
3. 啟用開發人員模式，選擇「載入解壓縮」並指定解壓後的 `extension/` 資料夾（內含 `manifest.json`）。
4. 將插件固定在工具列。更新時解壓至原插件位置並重新載入，或改載入新版資料夾。

此為私有專案，下載須有 Repository 存取權限；不需安裝 Node.js 或 Python 即可使用插件。

## 日常使用：一鍵 AI 交接

1. 開啟要交接的已儲存 ChatGPT 對話，確認生成已完成。
2. 點開插件，按 **一鍵 AI 交接匯出**。
3. 保持插件視窗開啟直到啟動下載；將 `*-handoff.jsonl` 檔案上傳至新的 AI Session。

不需要選擇其他格式、填寫工作主題或分別下載證據索引。JSONL 已包含原始正文、Evidence Index、Continuation、完整性雜湊及 Coverage。下載可能由瀏覽器要求確認。

檔名使用會話名稱及本地擷取時間，精準至秒（例如 `研究紀錄_2026-12-04_16-00-00-handoff.jsonl`）。

## 進階選項（平時不必使用）

| 格式或功能 | 用途 |
| --- | --- |
| AI Handoff v1 (.json) | 完整 JSON 快照，亦可作為增量基準 |
| AI Handoff v1.1 (.jsonl) | 預設完整交接；可選填主題、匯入有來源的語意分析 |
| 增量 Handoff | 同一會話前後完整 v1 快照的差異 |
| Evidence Index (.json / .jsonl) | 單獨查找證據與原文位置 |
| Continuation | 接續候選索引，非自動語意摘要 |
| Raw / Readable Markdown、TXT、JSON | 相容與人工閱讀 |
| DOM 備援 / 官方 conversations.json 匯入 | API 無法使用時手動選擇 |

## 資料與完整性

- 保留已擷取的 Active Branch 使用者與助理正文、ID、順序、平台提供的時間戳記；不執行互動元件、不強制摘要。AI 格式會遮蔽已知敏感憑證樣式並記錄遮蔽狀態。
- 逐則正文 SHA-256、主資料與 Sidecar 雜湊、訊息位置、正規化證據分組、附件描述及遺漏報告。歷史提及不是即時外部驗證。
- 自適應 API 分頁無固定整段總容量、頁數或時間上限；仍受單次請求逾時、峰值記憶體與瀏覽器資源限制。擷取失敗不自動下載不完整結果。
- 同一會話增量比對 ID、正文 SHA-256、順序及中繼資料；可重建並驗證完整 v1。其他分支不宣稱已匯出。

## 安全性與已知限制

Manifest V3，僅 `activeTab` 與 `scripting`。使用者觸發才向 chatgpt.com 發送同源唯讀請求；登入授權僅暫時使用，不保存或輸出登入憑證。不新增外部網路請求、遙測、背景程序或額外主機權限。資料在本機處理。分享前仍需檢查正文及附件中的敏感資訊。

平台未提供或未確認公開的工具紀錄、附件實體及部分引用仍可能缺漏；隱藏推理與非公開指令不匯出。API 為未公開支援的介面，可能改變。雜湊證明資料一致性，不代表平台所有原始資料或 UI 已完全取得。DOM 備援不保證完整歷史；官方離線匯入有 250 MB 記憶體保護。尚未完成新版真實跨頁、同會話增量實機驗收、無記憶新 Session 盲測及實機網路審查。

## 驗收與維護

V1.1 功能開發已結案，v0.2.10 僅簡化操作介面；V1.2 暫不啟動。維持原始資料核心與相容格式，不再為功能數量擴充工程。

- 使用者提供的獨立 V1.1 驗收：76/76 正文雜湊、74/74 前版完整訊息一致、521/521 證據指向、517/517 文字範圍、306/306 章節位置，103 筆網址無明顯格式錯誤，主資料與 Sidecar 雜湊通過。
- v0.2.10 精確版本 [Push CI](https://github.com/h104651/Astor-ChatGPT-Exporter/actions/runs/47299678512) 與 [PR CI](https://github.com/h104651/Astor-ChatGPT-Exporter/actions/runs/47299687254)：25 個測試檔全部通過（19 Node.js、5 Chromium、1 靜態安全檢查）。
- 詳細歷史見 [CHANGELOG](CHANGELOG.md)、[V1.1 結案紀錄](docs/AI-HANDOFF-V11-CLOSURE.md)、[V1.1 限定修正](docs/AI-HANDOFF-V11-FIX.md)、[驗收規範](docs/AI-HANDOFF-ACCEPTANCE.md)。

### 開發者工具

Node.js 22、Python Playwright 與 Chromium；完整測試流程見 [GitHub Actions](.github/workflows/regression.yml)。

```bash
node scripts/handoff-v11.mjs restore-jsonl handoff.jsonl restored.json
node scripts/verify-handoff.mjs restored.json
node scripts/handoff-v11.mjs pack restored.json handoff-package
node scripts/handoff-v11.mjs verify-package handoff-package
```

離線封裝與增量 CLI 詳情見 [V1.1 工程文件](docs/AI-HANDOFF-V11.md)；不要將實際會話、憑證或私人附件提交至 Repository。

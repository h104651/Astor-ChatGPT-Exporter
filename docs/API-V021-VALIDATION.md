# v0.2.1 authorized API candidate validation — 2026-12-03

Code revision: 08c9fd08fb98f80f9d0e36c26a5fa9e1a6e75f6aea01ca46ce35f29a3d38320e

## Executed
- Node 22.16.0: tests/test_api.mjs PASS. Authenticated pagination, legacy mapping fallback, auth/rate limit refusal, duplicate and looping cursors, identity mismatch, missing pages, redirect rejection, simulated credential exclusion.
- Node 22.16.0: tests/test_api_limits.mjs PASS. 5,000 synthetic messages across 25 mocked pages plus one session request, correct sequence, 65.2 ms local processing in this run (not network latency). Split UTF-8, declared/streamed size caps, invalid encoding, simulated 60-second timeout wiring PASS.
- Exact local source/test Git SHA-256 blob matches: session-api.js 07317cc864d77beff67649a1eff0c73bc363a8702294768b4a03f9dae488da83; test_api.mjs df6cd6c5ba8118445a5ed8617223948a99a7e3adbde7157aa112e8e75eb225b7; test_api_limits.mjs 1d04fa58e8ea71fcfb28c1bdcd88769c20fd9989442b7172c88b213e4f13eaf3.
- Chromium/Playwright: actual browser execution of serialized API function with simulated location and mocked fetch PASS. Two mocked requests, no real observed browser requests, no synthetic credential in returned result. Repro harness tests/test_api_browser.py records equivalent test. This is not full extension injection or live network traffic.
- Static inspection on every exact remote extension JS file and manifest: PASS (permissions, single guarded fetch call site, no external origin, redirect error, same-origin mode, no storage APIs, no console logging of credentials, no credential access outside isolated API function, popup CSP).

## Limitations / gates
- Real authenticated Edge request, actual paginated response schema, UI parity, download/copy, live network audit, independent security review, full DOM/legacy regression and real long conversation coverage remain unverified. No production-ready claim.
- The private endpoint shape is based on public third-party observations and may differ by account or change. First-page 404/405 allows bounded legacy fallback; auth refusal/rate limit does not. Unknown schema, incomplete flags, duplicate messages and cursor loops fail closed.
- Token handling changed with explicit user approval. Authorization is scoped to chatgpt.com and current chat; no user credential was used in synthetic tests. Browser memory is not a secure enclave and cannot guarantee zero residual copies. Do not share or log real credentials.
- API result's active-chain validation denotes structural checks, not proof all visible content is preserved. Rich content and citations can remain unresolved. DOM backup remains unverified.
- Draft PR #4 stacked on PR #2; no merge until gates met.

## Public behavioral references
https://github.com/ThierryAbalea/chatgpt-conversation-export/blob/main/docs/format.md
https://github.com/rashidazarang/chatgpt-chat-exporter
https://github.com/lrq3000/chatgpt-thread-exporter

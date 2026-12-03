# v0.2.0 API-first candidate evidence — 2026-12-03

Source commit: d0f73ed6756cbe92c3edaad7832af1e8efa8d6b0d01d6ddcd8acdda694e7427c

## Executed

- Node 22: `node tests/test_api.mjs` PASS (local copy of API and test byte-identical to remote Git blob SHA-256 db4998b5a221b3bf95914bca25e73830cbf17069833ee82cbed47da829476ec9 and 8c87babcc4d9730266325338cfc774aa5de407d7752338b77cde51282b4ab697).
- Node 22: `node tests/test_api_limits.mjs` PASS. 5,000 synthetic messages, exactly one mocked request, correct order and text; 85.7 ms measured local mock decode/validation, not live network latency. Test blob SHA-256 e4f6fefb8e4fc6746043308c281521b3dc688e3e676aa9788e665061a8c231cc. UTF-8 streaming, oversize content length and stream, invalid UTF-8, interrupted stream, navigation change, simulated 20-second abort wiring PASS.
- Static inspection of every remote extension JS file and manifest: PASS for exact permissions, no background/host/update URL, popup connect-src none, no storage/cookie APIs or HTML assignment, one same-origin GET in session-api.js only, redirect error, no session token read or Authorization header. This is not a dynamic network audit.

## Not run / acceptance gates

- Actual Edge extension execution, browser session authentication (cookie-only may be rejected), API schema/visible-text coverage, live latency, download/copy, dynamic network audit, independent security review.
- Full browser and DOM regression suite on latest candidate (including PR #2), and actual long conversation comparison against official export.
- API uses an undocumented endpoint. Unsupported routes/schema fail explicitly; there is no automatic retry or token access. No third-party requests added. No genuine conversation or credential used in tests.
- Only supported active branch structurally validated; UI parity and completeness not established. Keep Draft; no merge or production release until acceptance gates pass.

## Reproduction

Use Node 22, no dependencies: node tests/test_api.mjs && node tests/test_api_limits.mjs
Existing browser tests need Playwright + Chromium. Record only sanitized counts, elapsed time and error codes for live validation, not actual messages or credentials.

# Changelog

## 0.1.1 — diagnostic hotfix candidate

- Issue #1: live Edge v0.1.0 reported No export result. Root cause not yet established.
- Return sanitized, serializable error codes and DOM selector counts for early collector failures; reject empty text results.
- Distinguish injection with no result from a collector failure in popup.
- No new permissions, APIs, network calls, or credential access. No DOM selector expansion before live evidence.
- Live Edge acceptance pending. Existing synthetic v0.1.0 reports are historical, not evidence for this revision.

## Unreleased — App Shell assistant adapter (partial)

- Live evidence confirmed ordinary DOM assistant wrapper `[data-chatgpt-assistant-response]`, `[data-response-body]`, and `[data-turn-key]`, outside the legacy main region.
- Support scoped assistant wrappers, opaque turn keys and first-observed order. Preserve old role selectors. No new user wrapper assumed; if the shell scan finds no user text, fail with USER_SELECTOR_UNCONFIRMED. Not a complete v0.1.2 release.
- Added synthetic mixed old/new role fixture and assistant-only failure fixture; not live validation. No permissions or network changes.

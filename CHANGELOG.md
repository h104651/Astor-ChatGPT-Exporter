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

## 0.1.2 — DOM fallback candidate

- Live user probe confirms `[data-user-message-bubble]`, transcript scope `[data-chatgpt-conversation-selection-target][data-rail-chat-transcript]`, and scroll host `[data-app-action-timeline-scroll]`. Add user adapter and explicit scroll host, scope new role selectors to observed transcript. Preserve visually rendered prompt text even when a span is aria-hidden; fail on missing role in shell conversation. Both shell and legacy selectors supported. No new permissions/network/credentials. Tests added; execution and live validation pending. DOM completeness remains unverified. API-first feasibility tracked separately.

## 0.2.0 — API-first feasibility candidate (Issue #3)

- Default Quick export is a single authorized same-origin GET; no token acquisition, no retries, no redirects, no additional browser permissions. DOM is a separate manual action.
- Validate identity, schema and active parent chain; allowlist user/assistant visible text and strip raw metadata/other roles. Response limit 32 MiB / 20s. Record elapsed time. No production acceptance claim.
- New tests and revised security guard. Cookie-only real authentication, live UI parity, full browser integration, and regression execution remain gates.

## 0.2.1 — authorized session + paginated API candidate

- User-approved ephemeral session authorization, never return credentials to popup, no persistence, no new permissions. New plural paginated endpoint first, legacy singular fallback only on first-page 404/405. Explicitly fail closed on auth/rate-limit failures, page gaps/loops/duplicates, identity mismatch, size/time caps. Citation-marker conversion limited to webpage references. No live acceptance claim.
- Public behavioral references: https://github.com/ThierryAbalea/chatgpt-conversation-export/blob/main/docs/format.md ; https://github.com/rashidazarang/chatgpt-chat-exporter . Independent implementation, not copied upstream code.

## 0.2.2 — readable exports and loss accounting

- Local conservative assistant presentation projection, preserve user messages and original assistant text; default readable MD, optional original MD, structured JSON with quality report.
- Preserve code fences and literal links; unknown references explicitly counted, dynamic display sections kept as literal fallback, no execution. Non-text placeholders counted; no new media download or network calls.
- API capture unchanged. Real v0.2.1 export verified from user-provided sample; content-quality candidate still requires live acceptance and independent security audit.

## 0.2.3 — preserve evidence before compaction

- Preserve original captured text separately from transformed Markdown; retain unresolved reference evidence inline without breaking tables; keep nested/unclosed dynamic content verbatim. Protect indented fenced code. Apply additional hidden-record exclusions in offline archive mode. Mark unresolved indicators as observed lower bounds.
- API capture and permissions unchanged. Real sample replay and three local Node suites passed; full CI and live acceptance are separate gates. No real export committed.

## 0.2.4 — targeted quality improvements

- Conservative blank-line compaction and code protection; isolate simple balanced display blocks without evaluating them; preserve entire message on ambiguous structure. Protect table cell inline content. Retain original captures.
- Use explicit message-bound public webpage references only, reject unsafe destinations and ambiguous IDs. No extra network requests. Count actual observed non-text parts, unsupported public candidate records and empty text records separately from prose placeholder mentions.
- Real 44-message v0.2.3 sample motivated changes; synthetic regression and real acceptance remain separate. No private sample committed.

- Add bounded, non-scrolling mounted-page evidence for exact current-conversation and assistant message ID matches only. Supplement unresolved display text/links without replacing the original; ambiguous or unmatched records excluded. Separate coverage metrics, no additional network or permission.

## 0.2.5 — local second-resolution filenames

- Use conversation title plus local capture timestamp to seconds for every export format, with -raw suffix for original Markdown. Keep UTC metadata and add explicit local offset to readable and raw text headers. Sanitize Windows filenames and preserve Unicode boundaries. No capture or permissions changes. Same-second collision remains browser-managed.

## 0.2.6 — large conversation capacity

Remove fixed aggregate response bytes, page count, record count and total capture time caps. Bound individual request duration and peak response size; shrink only a locally oversized paginated request at the same cursor, with a larger single-turn/legacy ceiling. Distinct failure diagnostics and large-payload synthetic regressions. No auth or rate-limit retry, no permission changes. Browser resource limits remain.

## 0.2.7 — AI handoff candidate

Add safe record inventory and unsupported candidate ledger, original-body handoff with index, visible message identifiers/timestamps, attachment descriptors, references, known-secret masking and SHA-256 verification. No raw unknown payloads or unverified tool content. Existing formats and long-chat transport preserved. Live semantic acceptance pending.

## 0.2.8 — additive AI Handoff v1.1

Preserve v1 and adaptive transport; add visible branch anchor coverage, evidence/continuation sidecars, verified snapshot delta and lossless JSONL framing, actual download bytes and heuristic body token estimate. No external verification or semantic inference; no hidden tool or attachment download adapter without verified public provenance.

- Offline verifiable chunk package and lossless reconstruction, optional user-selected local attachments with exact file checksums, explicit missing inventory, expanded branch/interruption and actual synthetic popup output tests. Real v1 inventory classified reasoning recap as internal candidate; never export its payload.

## 0.2.9 — limited v1.1 corrections

Balanced URL scanning and exact source spans, normalized occurrence groups, optional standalone evidence JSONL, user-selected topic and externally supplied citation-bound semantic workstreams, sidecar pointer verification. Preserve original v1 and transport. No automatic semantic analysis, source verification, or private tool/attachment retrieval.

## 0.2.10 — simplify V1.1 daily workflow

One-click API capture and default JSONL download; existing manual capture and all output formats remain under collapsed advanced options. Diagnostics remain accessible after download. No changes to primary data, evidence/continuation schema, delta, capture, network permissions or coverage. User-reported v0.2.9 functional acceptance (76 messages, 521 evidence pointers, 258 groups, 103 URL occurrences, zero obvious malformed URLs); record remaining live cross-page, same-conversation delta and isolated-session blind gates without claiming they passed. Freeze feature scope; V1.2 optional later.

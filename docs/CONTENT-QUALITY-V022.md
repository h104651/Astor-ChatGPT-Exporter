# v0.2.2 content quality gate

## Baseline
User supplied a real v0.2.1 export. Local-only inspection: 36 numbered messages (18 user / 18 assistant), 87,058 file bytes, 3 non-text placeholders. Capture works for this sample. Full UI parity and transient progress not proven. Do not commit the real export or its text.

## Local replay
Node 22 projection on sample: 36 messages retained, 18/18 user bodies unchanged, 15 assistant bodies converted, 1 assistant body fallback, 534 presentation tags converted, 26 unresolved reference/link indicators, 4 unresolved dynamic blocks, 8 media indicators, 3 non-text placeholders. Summed message bodies (excluding export headers/separators): 85,926 to 72,117 UTF-8 bytes (~16.1% reduction). No token count claim. Synthetic unit checks: code, labels, status symbols, literal URLs, unknown reference, raw preservation, malformed/dynamic fallback, unsafe URL rejection. No actual chat data used in repository tests.

## Outstanding
Verify exact source/test hashes and integrated formatting before acceptance. Live Edge v0.2.2, long actual conversation, UI parity and live network security audit pending. Missing source URLs cannot be reconstructed from opaque identifiers alone. Media attachments and temporary commentary remain out of scope for this change. No new network or permissions; API engine unchanged. Keep Draft.

## Executed integration evidence
Node v22.16.0: test_clean.mjs PASS and test_quality_formats.mjs PASS. Local blobs match remote clean.js, formats.js and test_clean.mjs exactly (Git SHA-256); integration test expected blob 80eaf52c67b7983c8073257e60ee92a72a208b981b6772ca034f57b2e64628c0. Original API blob 07317cc864d77beff67649a1eff0c73bc363a8702294768b4a03f9dae488da83 unchanged from live-successful v0.2.1. Static remote extension-wide permissions, CSP, network call sites, credential references and storage checks PASS. No live network audit or full UI test performed. Non-text placeholder count is only observed placeholders, not total omitted records. TXT is readable text with Markdown notation, not a fully stripped text renderer. Original variant preserves captured message bodies, not necessarily full UI. No actual export committed.

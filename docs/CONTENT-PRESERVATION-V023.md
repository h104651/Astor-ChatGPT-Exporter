# v0.2.3 preservation gate

## Local executed tests
Node 22.16.0: test_clean.mjs, test_quality_formats.mjs, test_quality_edges.mjs PASS. Tested local Git SHA-256 blob digests: clean.js db95bda8caf67e70772782322b377098a4db16e4fc4cdd98369ee21443453fbf; formats.js 393f267988abef13a24b709304fc9cf877d00f574c5a1411cacd4b7dde531a2a; test_quality_edges.mjs 88b096fe0b82041842f425d50123f7fa39e1797b28af9700d5f68fba12392bac. Sample replay: 36 messages retained, 18 user bodies unchanged, all 36 captured body strings preserved in original variant; 12 assistant projections, 4 full-message fallbacks; 25 observed unresolved references, 4 dynamic sections, 3 non-text placeholders. Body size 85,893 to 79,365 UTF-8 bytes under this replay harness (different boundary trimming from v0.2.2 report; not directly comparable). 5,000 short synthetic messages formatted in 7.1 ms on this host, no network. No real chat or credentials committed.

## Gate
Original API transport is unchanged. Unresolved counts are lower bounds; unavailable source destinations, attachment data, and unsaved transient progress cannot be reconstructed from captured text. Full regression workflow, live Edge UI parity, and dynamic network audit are pending. Do not claim release readiness or ask the user to test another intermediate build.

## CI correction
Run 47052036381 failed before any tests: checkout attempted a PR merge SHA that the remote could not find. Fix exact head checkout with revision assertion, also support push-triggered verification of the candidate branch, pin Ubuntu 24.04 and isolate test-only Python dependencies in a virtual environment. Runtime extension permissions and source are unchanged. Do not count this failed run as a test result.

Run 47053907847 also failed before tests: checkout@v4 interpreted the 64-hex revision as a ref name and fetched nonexistent refs/heads/<sha>. Use explicit branch ref and select Git default object format based on validated expected SHA length before checkout. Exact HEAD assertion remains mandatory; movement of the branch fails closed. No runtime source changes, no broadened permissions. This is a CI infrastructure correction, not a passing test result.

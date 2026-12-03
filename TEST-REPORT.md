# v0.1.0 verification

- PASS: Node format and archive active branch tests; cycle and missing-parent rejection.
- PASS: manifest minimal permissions, static network/storage/injection checks.
- PASS: Chromium synthetic fixture, 1,000 virtualized messages, order/dedup, Chinese/code/table/link, scroll restoration, zero observed network requests. Test uses synthetic DOM and simulated URL; no actual ChatGPT site accessed. Initial routed navigation blocked by browser administrator policy; changed test harness to about:blank with simulated location. No production URL guard changed.
- NOT RUN: live Edge extension installation, actual ChatGPT account/DOM, real long conversation versus official archive, dynamic extension popup traffic audit, clipboard and downloads end-to-end. No guarantee of complete live export.
- BLOCKED: upstream Git clone due to DNS/network; remote repository creation absent from connector. No upstream fork, no remote push.

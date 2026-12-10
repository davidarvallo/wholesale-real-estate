# Overnight work log

Scope: branch `overnight-work` only. Use placeholder data and hosted tools. No provider calls, production deployment, data deletion, credential use, or account changes.

1. Confirmed there was no existing `overnight-work` branch and created it from current `main`. Assumption: start with deployed code and use an isolated hosted checkout for testing. Updated both scheduled checks to observe the branch-only rule.

2. Reconstructed the branch files in an isolated hosted checkout and ran `npm run build`. All 12 baseline tests passed. The first bootstrap command exceeded the host's argument-length limit, so files were written separately and the retry passed. Identified a credential-free preview as the first priority because signed-in production testing is outside this run's scope.

3. Added a loopback-only demo with fictional listings, sample underwriting, and in-memory property and workspace edits. `npm run build` passed 13 tests. A live loopback HTTP check confirmed the demo banner, an Ohio filter match, and cross-origin write rejection. README documents how to preview. No live services were called. The first log update used an invalid connector argument; retrying with the documented branch ref saved this entry.

4. Isolated dashboard startup failures so saved deals still load when research settings fail. Added readable fallback messages for HTML gateway and sign-in errors. Regression tests passed; `npm run build` passed all 15 tests. Kept the app's paid search and provider settings unchanged.

5. Checked the branch diff. GitHub comparison showed the original main baseline unchanged and six files changed only on this branch. The hosted checkout used Node 24.22.3; Vercel is configured for Node 22, so a Node 22 or authorized preview check is still recommended. Headless browser check stopped after two environment checks: the system Chromium wrapper lacked its executable and Playwright had no installed browser binaries. No installations were attempted. HTTP and simulated dashboard tests remain green.

## Morning preview

- Check out `overnight-work`, run `npm run build`, then `node scripts/demo.mjs`.
- Open `http://127.0.0.1:4173` on the same machine as the checkout. Use Ohio → Toledo or ZIP `43604` for the fictional fixer. Edits exist only until the demo process stops.
- Run `npm test` for regression coverage. Latest hosted build: 15 passing tests.
- Before any merge, run a full browser click-through with an installed browser and a Node 22 check. Separately verify authenticated production search and provider responses when explicitly authorized. No production change, account setting change, secret use, paid request, or outreach was made in this branch-only pass.

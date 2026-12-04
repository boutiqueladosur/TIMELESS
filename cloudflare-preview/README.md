# QA Cloudflare parity (not production)

Base: d3736d4626a75db4f4c86b1f84671e73abefeffa (62 tests passed). Prior Cloudflare preview intentionally omitted image embedding and inline fonts; that is not equivalent to user-validated visual-11. This branch reuses the existing renderer and first-paint implementation; only Node filesystem access is injected. No changes to image limits, UI, catalog, credentials or production DNS. No new caching or image reduction.

History gates: visual-09 f947e5532e2c11d1ae7cd05b4f5e048b135c79e4 stabilized categories; visual-11 58a4e07b820ae168ba27e17daaec839a0f7d1271 text protection; scale d3736d4626a75db4f4c86b1f84671e73abefeffa 14 products / 70 URLs. Preserve all.

Node tests and build are not a Cloudflare runtime test. Next: verify bundled Worker in pinned Wrangler and actual free Worker CPU (10 ms/request), network, scroll and reload; compare with validated staging. No production release, no paid plan. Read-only QA assets only. Product SEO routes/admin remain outside this preview. If free CPU is exceeded, stop and review prior experiments before proposing alternatives; do not remove validated visual features by default.

## First isolated Cloudflare build
Dashboard configuration: production branch `qa/cloudflare-parity` (production of the QA Worker only), root `/`, build `node cloudflare-preview/build.mjs`, deploy `npx wrangler deploy --config cloudflare-preview/wrangler.jsonc`. The initial dashboard attempt used `main` and failed before deployment. Trigger a fresh build on the QA branch; do not retry the old main build. Keep the commercial domain and DNS unchanged. No paid services.

## Isolated editorial deployment
Baseline a38b77aebc844622754d807b1106f51d9e3540ca: 32 unit and 34 browser tests passed (run 47262391939). The separate Worker `timeless-tco-qa-editorial` is connected to `qa/cloudflare-editorial` with root `/`, build `node cloudflare-preview/build.mjs`, deploy `npx wrangler deploy --config cloudflare-preview/wrangler.jsonc`. This documentation-only commit triggers the first isolated deployment. Verify customized first paint, reloads, gallery stability and actual CPU usage; no commercial domain or credentials changes.

## Diagnostic-only deployment
Real user curl returned 503, X-Timeless-Render fallback and 0/0 images. This proves the worker runs, but the underlying failure remains unknown because createLiveHome previously suppressed its exception. Added bounded, non-sensitive diagnostic header and console warning, without changing layout, gallery, cache, query, credentials or fallback behavior. Check the new header before proposing any fix. No commercial changes.

## Runtime compatibility correction
User's live response showed `read-type-error` before rendering. Cloudflare's official compatibility flags documentation specifies that redirect:error throws TypeError before sending a request unless fetch_redirect_error is enabled; default starts 2026-12-22, whereas this Worker uses 2026-12-03. Reference: https://developers.cloudflare.com/workers/configuration/compatibility-flags/#reject-redirects-in-fetch . The existing adapter set redirect:error for every subrequest. Change only the Worker fetch adapter to redirect:manual and explicitly reject redirect status codes; never follow redirects or relax the origin allowlist. The cache option, timeouts, queries, HTML, images and editorial code remain unchanged. Added regression asserting manual mode and redirect rejection. Live confirmation still required; this is a documented incompatibility consistent with the observed error, not a verified live resolution.

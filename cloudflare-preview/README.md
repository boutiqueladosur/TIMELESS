# Cloudflare Workers — isolated preview only

Target: Workers Free, no paid services. Keep GitHub and the current domain unchanged.
This branch is a proof of concept, not production: public fictitious staging data, no admin, no writes, no product SEO pages, no live checkout. No domain or DNS changes. Do not enable a paid Workers plan.

## Local verification
1. Run `npm run test:unit` and `node cloudflare-preview/build.mjs`.
2. Install a verified/pinned Wrangler version in an isolated tooling environment before executing `wrangler dev --config cloudflare-preview/wrangler.jsonc`.
3. Measure first paint, hydration, reload, desktop/mobile, failure behavior, 14 products/70 photos, and Worker CPU time. Free Workers has a tight CPU budget. The preview intentionally avoids request-time embedding of product photos; image and brand behavior is not yet equivalent to visual-11/12a.
4. After local approval, deploy only the preview to a workers.dev subdomain in a Free account, using the same config. No custom domain yet. Confirm no production data or admin routes in preview. Do not deploy until account owner approves and authenticates Cloudflare.

## Production gates
Security/recovery tests, proper server-rendered editable content and SEO routes, real catalogue performance, no private files published, backup/rollback, Cloudflare DNS and HTTPS, domain verification. Keep the existing GitHub Pages site until the cutover is approved. Do not enable paid plan or change DNS by default.

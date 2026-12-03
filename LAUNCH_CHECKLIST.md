# ElectroHub — Launch Checklist
> **How to use this file:** every remaining feature has a **Definition of Done (DoD)**.
> A feature is only "done" when every box in its DoD is ticked. The 10 cross-cutting
> principles at the bottom are the gates those DoD items point at.
>
> Tick items in PRs (`- [x]`) — the diff review is the audit trail.
>
> Last updated: 2026-12-03
---
## Current state
| Area | Status | Notes |
|---|---|---|
| Files on Vercel | ✅ | `lib/`, `src/js/`, new API endpoints all deployed |
| `/api/products` returns data | ✅ | `seller_id` column fixed |
| Profile page (buyer + seller) | ✅ | World-class UI wired across site |
| `npm test` (8 tests) | ✅ | Smoke + role-escalation guard |
| Local dev (`vercel dev`) | ✅ | `.env.local` populated from dashboard |
| Seller→product relationship | ✅ | `products.seller_id` = `sellers.id::text`, join verified |
| **Remaining features** | ⬜ | See table below |
---
## Remaining features with DoD
### 1. Product image uploads
- [ ] **P0 / #1** Server validates MIME type and file size — reject anything not `image/jpeg|png|webp` or >5 MB
- [ ] **P0 / #1** No signed-URL or admin credential exposed in client code — uploads use Firebase Storage client SDK with auth rules
- [ ] **P0 / #5** Upload failure surfaces a retry action to the user (toast + retry button, not silent)
- [ ] **P1 / #2** Client-side compression before upload — max 500 KB output via canvas
- [x] **P1 / #2** Every rendered `<img>` has `loading="lazy"` (except above-the-fold hero)
- [x] **P1 / #6** `alt` attribute populated per product (seller can edit; defaults to product name)
- [ ] **P1 / #6** Upload input is keyboard-accessible with visible focus
- [ ] **P2 / #2** Served as WebP/AVIF with `<picture>` + `srcset`
### 2. Order lifecycle (cart → order → fulfilment)
- [ ] **P0 / #1** Server recomputes cart total from `products.priceKES` — never trust client price
- [ ] **P0 / #1** User can only see their own orders (`WHERE buyer_id = $1` with verified uid)
- [ ] **P0 / #5** Stock race handled atomically — `UPDATE products SET stock = stock - $1 WHERE id = $2 AND stock >= $1 RETURNING *`, reject when 0 rows
- [ ] **P0 / #5** Empty-cart state has CTA back to shop
- [ ] **P0 / #9** Integration test in `test/orders.test.js` — happy path + out-of-stock + unauthorized
- [ ] **P1 / #7** Order confirmation page has `<meta name="robots" content="noindex">`
- [ ] **P1 / #6** Order status is readable by screen reader (text, not icon-only)
### 3. M-Pesa production wiring
- [ ] **P0 / #1** Callback URL validated — reject requests from IPs outside Safaricom's documented ranges
- [ ] **P0 / #1** No consumer secret or passkey in frontend bundle (grep built HTML for `MPESA_*`)
- [ ] **P0 / #5** Callback handler idempotent — replaying the same `CheckoutRequestID` does not double-credit an order
- [ ] **P0 / #5** STK push has 30s timeout + one retry; user sees "Payment failed, try again" not a hung spinner
- [ ] **P0 / #9** End-to-end sandbox flow tested: buyer pays → callback arrives → order marked paid → email sent
- [ ] **P1 / #10** Callback contract documented in `docs/mpesa-callback.md` (payload shape, expected responses)
### 4. Email confirmations (Resend)
- [ ] **P0 / #5** Order succeeds even if email fails — email dispatched async, failure logged not thrown
- [ ] **P0 / #1** Sender domain verified in Resend; `RESEND_API_KEY` only in Vercel env
- [ ] **P1 / #6** Plaintext alternative included (`text:` field) for non-HTML clients
- [ ] **P1 / #2** Email HTML uses inline CSS, no external fonts (deliverability)
- [ ] **P1 / #1** Send is rate-limited — max 1 confirmation per order, 5 to any single recipient per hour
### 5. Admin moderation UI
- [ ] **P0 / #1** Every admin endpoint verifies `role='admin'` server-side from the token, not from a header
- [ ] **P0 / #1** Admin token is a Firebase ID token, not a shared secret in localStorage
- [ ] **P0 / #5** Approve/reject actions are atomic and logged
- [ ] **P1 / #10** `admin_audit_log` table records `(admin_id, action, target_id, timestamp, before_state, after_state)`
- [ ] **P1 / #6** Table navigable by keyboard; bulk-action checkboxes have labels
### 6. Legal + SEO
- [ ] **P0** `privacy.html` — mentions Kenya Data Protection Act 2019, contact email, data retention
- [ ] **P0** `terms.html` — sale terms, refund window, dispute process
- [ ] **P1 / #7** `sitemap.xml` listing `/`, `/profile.html`, `/seller.html`, `/privacy.html`, `/terms.html`
- [ ] **P1 / #7** `robots.txt` allowing all except `/admin.html` and `/api/*`
- [ ] **P1 / #7** Every public page has unique `<title>` + `<meta name="description">` (60–160 chars)
- [ ] **P1 / #7** `index.html` has OG + Twitter card meta tags with a real 1200×630 image
- [ ] **P1 / #6 / #7** `lang="en-KE"` on `<html>` for all pages
- [ ] **P2 / #5** `404.html` with search box + "browse categories" links
- [ ] **P2 / #1** Cookie/consent banner *only if* analytics added — do not add by default
### 7. Performance pass
- [ ] **P1 / #2** Lighthouse mobile score ≥90 for `/`, `/profile.html`, `/seller.html`, `/admin.html` (Performance + Accessibility)
- [ ] **P1 / #2** `/api/products` response has `Cache-Control: public, s-maxage=60, stale-while-revalidate=300`
- [ ] **P1 / #2** Bundle audit: `npx source-map-explorer` on any built JS — no single bundle >200 KB gzip
- [ ] **P1 / #4** `ALTER TABLE` removed from `api/products.js` handler — moved to `db/migrations/001_init.sql` (see "Immediate technical debt" below)
- [ ] **P2 / #2** Service worker for offline shell (optional, post-launch)
### 8. Accessibility pass
- [ ] **P1 / #6** Skip-to-content link on all 4 pages (first focusable element)
- [ ] **P1 / #6** Focus trap in `profile.html` dialog — Tab/Shift+Tab cycles within modal
- [ ] **P1 / #6** `prefers-reduced-motion` disables toast slide-in, skeleton shimmer, spinner rotation (use `@media (prefers-reduced-motion: reduce) { animation: none !important }`)
- [ ] **P1 / #6** All interactive elements have visible `:focus-visible` style
- [ ] **P1 / #6** Run axe DevTools on all 4 pages — 0 serious/critical issues
- [ ] **P2 / #6** Colour contrast ≥4.5:1 for body text (axe verifies)
### 9. Documentation
- [ ] **P0 / #10** `README.md` — quick start: `git clone`, `npm install`, `npx vercel link`, `npx vercel env pull .env.local --environment=production`, `npx vercel dev`, `npm test`
- [ ] **P0 / #10** `.env.example` listing every required var with a comment on where to get it (no real values)
- [ ] **P1 / #10** `db/migrations/001_init.sql` — full current schema (`products`, `sellers`, `profiles`, `seller_profiles`) with comments
- [ ] **P2 / #10** `docs/architecture.md` — one page: HTML pages → API endpoints → Postgres tables, with a diagram
- [ ] **P2 / #10** Inline comments on any non-obvious decision (e.g., "why is `seller_id` TEXT not UUID?" — answer: matches `sellers.id::text`)
---
## The 10 cross-cutting principles (gates)
Every DoD item above references one of these. When a PR is reviewed, "principle X not met" is grounds to reject.
| # | Principle | Concrete check |
|---|---|---|
| **1** | **Security & HTTPS** | `grep -rE 'sk_|api_key|secret|MPESA_|RESEND_' *.html src/` returns nothing; all mutations server-verify auth; user-supplied strings escaped |
| **2** | **Performance** | Lighthouse mobile ≥90; images have `loading="lazy"`; no bundle >200 KB gzip |
| **3** | **Mobile-first** | Tested at 375×667 (iPhone SE), 768×1024 (iPad), 1440×900 (desktop) |
| **4** | **Modular code** | No function >100 lines; no `ALTER TABLE` in request handlers; shared logic in `lib/` |
| **5** | **Error handling** | Every `fetch` has error branch; every form has inline validation; every list has empty state |
| **6** | **Accessibility** | axe DevTools 0 serious; skip link; focus-visible; prefers-reduced-motion; alt text |
| **7** | **SEO** | Unique `<title>` + `<meta name="description">` per page; OG tags on public pages; sitemap.xml |
| **8** | **Version control** | Commits are atomic and described in present imperative ("Fix X", not "fixed X stuff") |
| **9** | **Testing critical flows** | `npm test` covers any logic that touches money, auth, or stock |
| **10** | **Documentation** | README is accurate; `.env.example` complete; non-obvious code has a comment explaining *why* |
---
## Immediate technical debt (fix before more features)
- [ ] **`ALTER TABLE` in request handler** — `api/products.js` runs 3 DDL statements on every GET. Risk: deadlock under concurrent load. Fix: extract to `db/migrations/001_init.sql`, delete from handler. **Priority: P0** (blocks scaling, not launch).
- [ ] **`api/seller-profile.js` rewrite verification** — after the recent full-file rewrite, confirm the 4 security features survived: `verifyAuth`, `role === 'seller'` check, M-Pesa phone regex, upsert `ON CONFLICT`. **Priority: P0** (auth bypass risk if lost).
- [ ] **`api/profile.js` GET auto-creates a buyer profile** — the CREATE TABLE in the GET handler runs on every read. Same fix as `ALTER TABLE`: extract to migration. **Priority: P1**.
---
## Post-launch (not blockers)
- [ ] Structured logging — JSON logs with request ID, latency, endpoint
- [ ] Error tracking — Sentry free tier or similar
- [ ] Uptime monitoring — UptimeRobot on `/api/products`
- [ ] Database backup verification — confirm Neon daily snapshots actually restore
- [ ] Rate limiting — Vercel middleware on `/api/auth/*` and `/api/mpesa-*`
- [ ] Analytics — Plausible (cookieless) preferred over GA (needs consent banner)
- [ ] Product image CDN — Firebase Storage is fine; Cloudinary/Imgix only if transformation needed
---
## Session log
Append one line per session so future-you knows what changed and why.
- **2026-12-02** — Fixed `seller_id` migration, wired `vercel dev` locally, restored `api/profile.js` after concat accident.
- **2026-12-03** — Profile UI shipped (world-class standalone page + nav links). 8/8 tests passing. This checklist created.
- **2026-12-03 (session 2)** — Product image uploads shipped end-to-end (compress → Firebase Storage → server validation). Fixed firebase-init auth/storage definitions and SDK version unification. `vercel dev` on Windows requires Development-scope env vars — `.env.local` edits alone are ignored. 22/22 tests.

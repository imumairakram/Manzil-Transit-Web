# Manzil — Implementation Plan (Sprint & Development Roadmap)

**Assumptions:** 1 developer (or small team), 1-week sprints, ~7 weeks to MVP. Adjust sprint length to your availability.

---

## Roadmap at a Glance

| Sprint | Focus | Outcome |
| :--- | :--- | :--- |
| **0** | Data audit & DB fixes | Clean, indexed MongoDB matching BACKEND_SCHEMA.md |
| **1** | Backend API v1 | Working endpoints + tests |
| **2** | Frontend foundation | Next.js app, layout, i18n (EN/UR), design tokens |
| **3** | Route Explorer | Category/route pages, filters, SSG |
| **4** | Trip Planner + Search | Planner, autocomplete, global search |
| **5** | Polish, SEO, Save Bus | Saved buses, area pages, sitemap, a11y |
| **6** | QA, deploy, launch | Production on Vercel + Render + Atlas |

---

## Sprint 0 — Data Audit & Database Fix (Days 1–4)

> Your current DB issues get solved here first; everything else depends on clean data.

- [ ] Export current `bus_routes` collection (backup).
- [ ] Write an audit script: list missing fields, duplicate routes, inconsistent stop spellings, empty stop arrays, fare gaps.
- [ ] Finalize **category taxonomy** (7 vs 9) and fare brackets.
- [ ] Build `stops` collection: unique stops, `normalized`, aliases, Urdu names (start with top 50 popular stops).
- [ ] Migrate `bus_routes`: add `slug`, `stopIds[]`, `stopCount`, `order`, fare object, `isBidirectional`.
- [ ] Create indexes (`ensure-indexes` script); verify with `explain()` — no COLLSCAN.
- [ ] Run validation checklist (BACKEND_SCHEMA.md §7).
- **Done when:** validation script passes and 5 sample planner queries return correct results in mongosh.

## Sprint 1 — Backend API v1 (Week 1–2)

- [ ] Restructure server: `config / models / routes / controllers / services / middleware`.
- [ ] Mongoose models: `Route`, `Stop`, `Category`.
- [ ] Endpoints: `/health`, `/categories`, `/routes`, `/routes/:slug`, `/stops`, `/stops/autocomplete`, `/stops/:slug`, `/plan`, `/search`.
- [ ] Middleware: helmet, cors allow-list, compression, rate limit, validation, error handler.
- [ ] Planner service (direction-aware aggregation).
- [ ] Unit tests (planner, normalize) + Supertest integration tests.
- [ ] API docs (README section or OpenAPI/Swagger).
- **Done when:** all endpoints pass tests; autocomplete p95 < 200 ms locally.

## Sprint 2 — Frontend Foundation (Week 2–3)

- [ ] Create Next.js app (App Router, TypeScript, Tailwind).
- [ ] Design tokens from UI_UX_BRIEF.md; fonts via `next/font` (Inter + Noto Nastaliq/Naskh).
- [ ] i18n setup (`en`, `ur`), RTL support, language toggle.
- [ ] Layout: header, footer, mobile bottom nav.
- [ ] API client + env config; shared types.
- [ ] Core components: Button, Input, Badge, Card, Skeleton, Toast.
- [ ] Home page (static) with category cards.
- **Done when:** Home renders in EN/UR, passes Lighthouse ≥ 90 on mobile.

## Sprint 3 — Route Explorer (Week 3–4)

- [ ] `/routes` with category tabs, fare slider, women-only toggle, sort; filters in URL.
- [ ] Hours filter (only if hours data exists; otherwise hide).
- [ ] `/categories/[key]` pages (SSG + ISR).
- [ ] `/routes/[slug]` detail with stop timeline (SSG + `generateStaticParams`).
- [ ] Route card + Category card components.
- [ ] `generateMetadata` per page.
- **Done when:** every route has a working, indexable page in EN/UR.

## Sprint 4 — Trip Planner & Search (Week 4–5)

- [ ] Autocomplete combobox (accessible, debounced, keyboard support).
- [ ] `/plan` page: From/To, swap, women-only, sort; URL-synced state.
- [ ] Result cards with boarding/alighting highlight; empty state.
- [ ] Global search dropdown (stops, routes, categories).
- [ ] Alias handling tested (NIPA, Numaish, etc.) and Urdu input.
- **Done when:** user flow A and C from APP_FLOW.md pass E2E.

## Sprint 5 — Polish, SEO & Save Bus (Week 5–6)

- [ ] Save Bus (localStorage) + `/saved` page with re-validation.
- [ ] `/areas` and `/areas/[slug]` pages.
- [ ] Static pages: About, Contact, Fares, Privacy, Route Disclaimer.
- [ ] Sitemap, robots, canonical/hreflang, JSON-LD.
- [ ] Accessibility audit (keyboard, screen reader, contrast); RTL QA.
- [ ] Performance pass (bundle size, images, fonts).

## Sprint 6 — QA, Deploy & Launch (Week 7)

- [ ] E2E suite (Playwright) in CI.
- [ ] Deploy backend (Render/Railway), frontend (Vercel); set env vars; Atlas IP allow-list.
- [ ] Custom domain + HTTPS; uptime monitoring; Sentry.
- [ ] Soft launch to a small group; collect feedback on wrong routes/stops.
- [ ] Add a "Report incorrect info" link (mailto/form).

---

## Post-MVP Backlog

| Item | Notes |
| :--- | :--- |
| One-transfer journeys | Graph/join on shared stops; sum fares |
| Map view | Needs stop coordinates (`2dsphere`) |
| PWA / offline | Cache routes + saved buses |
| Community corrections | Form → admin review |
| Dark mode | Tokens already prepared |
| Analytics dashboard | Top searches, failed planner queries (drives data improvements) |

---

## Definition of Done (per task)
1. Code reviewed/linted, types pass.
2. Tests added or updated.
3. Works in EN and UR (RTL checked).
4. Works at 360 px width.
5. No Lighthouse regressions.

## Risks & Mitigations
| Risk | Mitigation |
| :--- | :--- |
| Data quality delays Sprint 0 | Timebox; start with top routes, expand gradually |
| Urdu content incomplete | English fallback; translate high-traffic stops first |
| Scope creep (transfers, maps) | Strictly post-MVP |
| Free-tier cold starts | ISR/SSG; health pings; upgrade if needed |

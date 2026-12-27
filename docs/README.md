# Manzil (منزل) — Documentation Index

This folder holds product, architecture, schema, and UX specifications for **Manzil**, the bilingual (**English & اردو / RTL**) Karachi public transport guide, offline PWA, and REST API. For setup, environment variables, scripts, API endpoints, and known data limitations, see the root [`README.md`](../README.md).

---

## Specifications

| Document | Contents |
| :--- | :--- |
| [`PRD.md`](PRD.md) | Product requirements, target users, and scope |
| [`TRD.md`](TRD.md) | Technical architecture, stack, and runtime constraints |
| [`BACKEND_SCHEMA.md`](BACKEND_SCHEMA.md) | MongoDB collections, route/stop schemas, and API contracts |
| [`APP_FLOW.md`](APP_FLOW.md) | Navigation, search, planner, and user journeys |
| [`UI_UX_BRIEF.md`](UI_UX_BRIEF.md) | Visual language, typography (English & Urdu RTL), and layout guidance |
| [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md) | Historical sprint plan and migration notes |

---

## Current Implementation Snapshot

- **Frontend & PWA (`client/`)**: Next.js 16.5 (App Router, Turbopack), React 19.3, TypeScript 5, Tailwind CSS v4, `next-intl` v4 (`/` for English, `/ur` for Urdu RTL), Leaflet + OpenStreetMap (optional Google Maps JS API), custom zero-dependency service worker (`public/sw.js`, `CACHE_VERSION = 'v2'`, `networkFirstStatic` on `/_next/static/`, EN/UR `/offline` fallback, `"Offline: data may be outdated"` banner), and **Vitest** (`npm test` — 11 test files, 105 cases).
- **Backend (`server/`)**: Node.js, Express.js v4, Mongoose v9, MongoDB Atlas (`manzil_db` — **77 routes**, **621 active stops**, **8 categories**), CDN cache headers (`s-maxage=3600` on public directory GETs, `s-maxage=300` on community summary), cached multi-bus BFS journey planner (`GET /api/v1/plan`), optional Google Gemini fallback (`POST /api/v1/parse-query`, `@google/genai`, strict DB validation), and **Jest** (`npm test` — 5 unit test files, 46 cases).
- **Key Features Implemented**:
  - Tagline **`"Just say where you're going."` / `"بولو کہاں جانا ہے"`** across metadata, manifest, and footer
  - Redesigned light homepage with split hero + `HeroTripCard`, `Popular routes in Karachi` 2×4 quick-launch grid, nearby stops callout, fleet carousel, dual-row marquee, and light `AppLaunchBanner` (`POST /api/waitlist`, insert-only MongoDB user + optional Turnstile & SMTP)
  - Split-screen `/plan` results view (`JourneySplitLayout`, `JourneyRouteMap`, `RouteStopsDropdown`) with a draggable 3-snap mobile bottom sheet, solid polylines for all 77 mapped routes, white-circle intermediate stops, single-finger pan & scroll-wheel/double-tap zoom, `"Choose a route"` selector, inline expandable stop lists, road-intersection transfer snapping, and lazy-loaded `karachi-bus-map-extended.json`
  - Voice-first Roman Urdu / Urdu / English search (`80px` circular `#0476af` mic button, hidden when unsupported), verified landmark search (**13 verified / 33 total**), browser-only Live Location (**325 local stops**), and WhatsApp journey sharing
  - **Community-Verified Routes** (Phase 1 & 2): `POST /api/route-reports` (insert-only MongoDB user, hashed PKT `clientDayKey`, no IP/location/UA), read-only `GET /api/v1/routes/:slug/community-summary` enforcing the 3 approved display rules (running-only confirmations, change override, 90-day / min-3 reported fares), and local moderation CLI `manage-route-reports.js`
  - Interactive citywide map (`/map`) focused on the **5 verified core fleets (24 routes incl. `R-14`)**, synced against active **SMTA** route lists (`KHI-MAP-08`, 17 active routes merged safely), plus route detail maps (`/routes/[slug]`) supporting both core and extended datasets
  - Interactive fares calculator & lookup (`/fares`), areas/stops explorer (`/areas`), local-only saved buses & trips (`/saved`), and SMTP contact form (`POST /api/contact`)

---

## Quick Start

```bash
# Backend API (http://localhost:5000)
cd server && npm install && npm run dev

# Frontend App (http://localhost:3000)
cd client && npm install && npm run dev
```

See the root [`README.md`](../README.md) for environment variable tables (`server/.env`, `client/.env.local`), one-time Atlas index scripts (`ensure-waitlist-index.js`, `ensure-route-reports-index.js`), the complete API reference, and known data limitations.

---

## Disclaimer
Route details and fares are community-compiled estimates for public information and may change. Always confirm with the conductor or operator.

## License
ISC

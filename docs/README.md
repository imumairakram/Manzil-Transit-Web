# Manzil (منزل) — Documentation Index

This folder holds product, architecture, schema, and UX specifications for **Manzil**, the bilingual (**English & اردو / RTL**) Karachi public transport guide, offline PWA, and REST API. For setup, environment variables, scripts, and the full current feature list, see the root [`README.md`](../README.md).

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

- **Frontend & PWA (`client/`)**: Next.js 16.5 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, `next-intl` (`/` for English, `/ur` for Urdu RTL), Leaflet + OpenStreetMap (optional Google Maps JS API), custom zero-dependency service worker (`public/sw.js` `CACHE_VERSION = 'v2'`, `networkFirstStatic` for `/_next/static/`, dev auto-unregister, `manifest.ts`, EN/UR `/offline` fallback, `"Offline: data may be outdated"` banner), and `Vitest` (`npm test` — 11 test files, 105 tests).
- **Backend (`server/`)**: Node.js, Express.js, Mongoose, MongoDB Atlas (`manzil_db`: 8 categories, 621 stops, 77 routes synced with SMTA `KHI-MAP-08`), HTTP CDN cache headers (`s-maxage=3600` on public directory GETs, `s-maxage=300` on community summaries), cached multi-bus BFS journey planner (`GET /api/v1/plan`), optional Google Gemini fallback (`POST /api/v1/parse-query`, `@google/genai`, strict DB validation), and `Jest` (`npm test` — 5 unit test files).
- **Key Features Implemented**:
  - Redesigned split Home hero (`HeroTripCard`, blue underline under `Karachi Bus`), Popular routes `2×4` grid + Nearby Stops callout, light Android App banner, `#f7f9fc` global surface, and tagline **`"Just say where you're going."` / `"بولو کہاں جانا ہے"`** across metadata, Open Graph, web manifest, and footer
  - Split-screen direct & multi-bus transfer trip planner (`/plan`) with draggable mobile bottom sheet (`JourneySplitLayout`), live solid-line route map with white intermediate stop dots & transfer intersection snapping (`JourneyRouteMap`), `Choose a route` selector, inline expandable `RouteStopsDropdown`, smart Pink Bus filtering (`Women Pink Bus`), and **voice-first** Roman Urdu / Urdu / English search (`68px` circular `#0476af` mic button, hidden when unsupported, rule-based parser + optional Gemini fallback)
  - Curated Karachi landmark search (`client/src/data/landmarks.ts` — 33 entries total: **13 verified**, **20 not yet verified**; verified landmarks stay visible in From/To even if the autocomplete API fails)
  - Live browser-only geolocation and nearest-stop finder (325 verified local stops + mapped corridors) via the inline **Current location** icon inside the **From** field on `/plan` and inline below `/map`
  - WhatsApp journey sharing next to the Save button on journey cards and detail views (clean `/plan` links, no coordinates)
  - **77/77 routes mapped** across planner & route detail pages (**24 core routes** incl. `R-14` in `karachi-bus-map.json` + **53 lazy-loaded approximate main-road routes** in `karachi-bus-map-extended.json`), while `/map` focuses on the 5 verified core fleets defaulting to `Red Bus` with cooperative two-finger zoom
  - **Community-verified routes** (`POST /api/route-reports` insert-only handler, `GET /api/v1/routes/:slug/community-summary`, `RouteCommunityReports`, local `manage-route-reports.js` moderation CLI; approved reports only, 90-day / ≥3 threshold for rider-reported fares, notes never public)
  - Interactive fares calculator & lookup, areas/stops explorer, local-only saved buses & trips, Android launch waitlist (`POST /api/waitlist`, insert-only MongoDB user + optional SMTP & Turnstile), and contact form (`POST /api/contact`, SMTP)

---

## Quick Start

```bash
# Backend API (http://localhost:5000)
cd server && npm install && npm run dev

# Frontend App (http://localhost:3000)
cd client && npm install && npm run dev
```

See the root [`README.md`](../README.md) for required environment variables (`server/.env`, `client/.env.local`), one-time Atlas indexing (`ensure-waitlist-index.js`, `ensure-route-reports-index.js`), SMTA/map build scripts, and the complete API reference.

---

## Disclaimer
Route details and fares are estimates compiled for public information and may change. Always confirm with the conductor or operator.

## License
ISC

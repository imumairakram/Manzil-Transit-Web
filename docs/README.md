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

- **Frontend & PWA (`client/`)**: Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, `next-intl` (`/` for English, `/ur` for Urdu RTL), Leaflet + OpenStreetMap (optional Google Maps JS API), custom zero-dependency service worker (`public/sw.js`, `manifest.ts`, EN/UR `/offline` fallback, `"Offline: data may be outdated"` banner), and `Vitest` (`npm test` — 8 test files, 85 tests).
- **Backend (`server/`)**: Node.js, Express.js, Mongoose, MongoDB Atlas (`manzil_db`), cached multi-bus BFS journey planner (`GET /api/v1/plan`), optional Google Gemini fallback (`POST /api/v1/parse-query`, `@google/genai`, strict DB validation), and `Jest` (`npm test` — 4 unit test files).
- **Key Features Implemented**:
  - Tagline **`"Just say where you're going."` / `"بولو کہاں جانا ہے"`** across metadata, Open Graph, web manifest, footer, and UI specs (hero keeps the two-line `"Karachi Public Transit," / "Mapped for Everyday Commuters."` headline; `site.tagline` unchanged)
  - Direct & multi-bus transfer trip planner with smart Pink Bus filtering, mobile-friendly spacing & wrapping recent searches, and a redesigned **voice-first** Roman Urdu / Urdu / English search (`80px` circular `#0476af` mic button, hidden when unsupported, rule-based parser + optional Gemini fallback)
  - Curated Karachi landmark search (`client/src/data/landmarks.ts` — 33 entries total: **13 verified**, **20 not yet verified**; verified landmarks stay visible in From/To even if the autocomplete API fails)
  - Live browser-only geolocation and nearest-stop finder (325 verified local stops + mapped corridors) via the inline **Current location** icon inside the **From** field on `/plan` and inline below `/map`
  - WhatsApp journey sharing next to the Save button on direct cards, transfer cards, and the journey detail hero (clean `/plan` links, no coordinates)
  - Interactive citywide map defaulting to `Red Bus` with only the 5 verified core fleets (**23 routes**: Red Bus, EV Bus, Pink Bus, BRT Line, Double Decker), compact route-jump dropdown, cooperative two-finger zoom, and route-detail maps
  - Interactive fares calculator & lookup, areas/stops explorer, local-only saved buses & trips, Android launch waitlist (`POST /api/waitlist`, insert-only MongoDB user + optional SMTP & Turnstile), and contact form (`POST /api/contact`, SMTP)

---

## Quick Start

```bash
# Backend API (http://localhost:5000)
cd server && npm install && npm run dev

# Frontend App (http://localhost:3000)
cd client && npm install && npm run dev
```

See the root [`README.md`](../README.md) for required environment variables (`server/.env`, `client/.env.local`), one-time waitlist indexing (`ensure-waitlist-index.js`), and the complete API reference.

---

## Disclaimer
Route details and fares are estimates compiled for public information and may change. Always confirm with the conductor or operator.

## License
ISC

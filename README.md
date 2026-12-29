# RaaH — Karachi Bus & Public Transit Guide

A bilingual (**English & اردو / RTL**) web application, installable **Offline PWA**, and REST API for navigating Karachi's public transport network — covering Peoples Bus Service (Red Bus), Electric Buses (EV), Pink Bus (Women-only), Green & Orange Line BRT, Double Decker (`DD01`), Mini Buses, Coaches, and Other local fleets.

> **Tagline:** *"Just say where you're going."* · *"بولو کہاں جانا ہے"*

---

## Network Snapshot

| Metric | Value | Notes |
| :--- | :--- | :--- |
| **Active Bus Routes** | **77** | Across **8 fleets** (`red_bus`: 11, `pink_bus`: 5, `ev_bus`: 5, `brt`: 2, `double_decker`: 1, `mini_bus`: 28, `coach`: 17, `other`: 8) |
| **Active Stops (MongoDB v2)** | **621** | Stored in `stops` (`bus_routes_v2` routes); `site.ts` offline fallback uses `616` |
| **Mapped Route Geometries** | **77 / 77** | **24 core** (`karachi-bus-map.json`, ~73 KB) + **53 extended** (`karachi-bus-map-extended.json`, ~390 KB, lazy-loaded) |
| **Local Nearest-Stop Dataset** | **325 stops** | `client/src/data/nearest-stops.json` (used by browser-only Live Location & map coordinate fallback) |
| **Coordinate Reference File** | **624 entries** | `server/scripts/data/stop-coordinates.json` (used by offline map-build & audit scripts) |
| **Curated Karachi Landmarks** | **13 verified / 33 total** | `client/src/data/landmarks.ts` (`20` kept `verified: false` and hidden until confirmed) |
| **SMTA Active Route Sync** | **17 active routes** | Merged safely from [SMTA (`KHI-MAP-08`)](https://smta.gos.pk/route-map) across 22 docs (`R-5`, `R-6`, `R-7` skipped as inactive) |

---

## Features

### Bilingual Editorial UI (English & اردو / RTL)
- Full internationalization via `next-intl` with `localePrefix: 'as-needed'` (English at `/`, Urdu RTL at `/ur`).
- Typography pairing: `Cabinet Grotesk`, `Plus Jakarta Sans`, `Manrope`, and `JetBrains Mono` for English alongside **`Noto Sans Arabic`** for Urdu.
- Frosted-glass pill navigation bar, responsive mobile-first layouts, uniform flat styling across planner/home cards, and automatic scroll-to-top on navigation.

### Homepage (`/`)
- Light split-column hero with **`"Every Karachi Bus, One Clear Route Guide."`** headline, trust badges, and an interactive **From / To Trip Planner Card** (`HeroTripCard`) supporting stop and verified landmark autocomplete plus swap.
- **Popular routes in Karachi** 2×4 quick-launch corridor grid linking directly to pre-filled `/plan` results.
- **Nearby Stops & Live Map** callout strip linking to `/map`.
- Continuous **Karachi Bus Fleets & Services** carousel (`ServicesCarousel`) and dual-row citywide stops marquee.
- **Android App Launch Alert ("Notify me")** banner (`AppLaunchBanner`) backed by the insert-only `POST /api/waitlist` route handler with optional Cloudflare Turnstile and bilingual EN/UR SMTP confirmation emails.

### Trip Planner & Split Live Map (`/plan`, `/plan/journey`)
- **Direct & Multi-Bus Transfer Planning**: Alias-aware bilingual stop autocomplete, origin/destination swap, **Women Pink Bus** filter (prioritizes Pink Bus corridors when enabled), sorting by stops or fare, and a **"Choose a route"** pill selector when multiple options exist (showing only the active selected route card).
- **Split-Screen Interactive Map Results** (`JourneySplitLayout` + `JourneyRouteMap`):
  - **Desktop (`>= 1024px`)**: CSS Grid side-by-side results rail and live Leaflet map sharing a single map instance.
  - **Mobile (`< 1024px`)**: Edge-to-edge fixed viewport layout pinned between header and bottom edge with a **draggable 3-snap bottom sheet** (`collapsed`, `half`, `expanded`) using GPU `translate3d`, Pointer Events + flick velocity detection, tap-to-cycle, keyboard `ArrowUp`/`ArrowDown` controls, and dynamic attribution offset (`--journey-sheet-inset`).
  - **Clean Map Rendering**: Solid road-snapped polylines for **all 8 fleets** (no dashed lines), white-circle intermediate stop dots with EN/UR hover/tap tooltips, inward-anchored edge stop pill labels, `zoomSnap: 0.25` framing with `ResizeObserver`, and **road-intersection transfer snapping** (`snapConsecutiveTransferJoin` in `journeyMapData.ts` aligns consecutive transfer legs within 500 m onto their shared crossing).
  - **Touch & Mouse Controls**: Single-finger pan (`touchAction: 'none'`), native mouse scroll-wheel zoom, double-tap zoom (`+2` / reset `-2`), double-tap-hold vertical drag zoom, two-finger single-tap zoom-out (`-1`), right-side vertical control rail (`{N} routes` pill, `+`/`−`, `↻` Fit route), and floating mobile Back button.
  - **Lazy Extended Map Loading**: `karachi-bus-map-extended.json` (53 Mini/Coach/Other routes) is fetched on demand only when a journey includes `mini_bus`, `coach`, or `other` legs.
- **Inline Step-by-Step Stops Dropdown** (`RouteStopsDropdown`): Expandable stop-by-stop timeline directly inside direct and transfer cards (with board, intermediate, and transfer/alight dots, transfer notes, and `View route →` link). Shares a module-level cache (`fetchRouteWithCache`) to avoid duplicate API requests.
- **Voice-First Roman Urdu, Urdu & English Search** (`NaturalSearchBar`):
  - Centered `80px` circular `#0476af` mic button (`"Tap and say: Nipa se Saddar jana hai"` / `"دبائیں اور بولیں: نیپا سے صدر جانا ہے"`), reduced-motion-safe pulsing ring, `"Listening..."` and `"You said: ..."` feedback, and ambiguous stop choices.
  - Automatically hides the mic section and divider when the Web Speech API is unsupported.
  - Rule-based parser (`naturalQueryParser.ts`) + browser Web Speech API (`ur-PK` on `/ur`, `en-IN` otherwise), with optional `POST /api/v1/parse-query` fallback (Google Gemini, strictly validated against the stop DB; works with no API key).
- **Verified Landmark Search**: Supports 33 curated Karachi landmarks (`landmarks.ts`) across hospitals, universities, malls, and hubs — **13 verified** landmarks are searchable and remain visible in From/To autocomplete even if the autocomplete API fails; **20 unverified** entries remain hidden.
- **Live Location & Nearest Stops**: Browser-only geolocation (`navigator.geolocation.watchPosition`) opened via the inline **Current location** icon inside the **From** field (`StopCombobox` `endAction`) on `/plan` and inline below `/map`. Displays accuracy circle and 3 nearest unique stops across mapped corridors and **325 local stops**. Coordinates never leave the browser.
- **WhatsApp Journey Share**: One-tap share button next to **Save** on direct/transfer cards and journey detail pages. Generates a concise EN/UR summary with legs, stops, estimated fare, and a clean `/plan?from=...&to=...` link (no coordinates).

### Interactive Citywide Map (`/map`) & Route Detail Maps (`/routes/[slug]`)
- **Leaflet + OpenStreetMap** by default, or official **Google Maps JS API** when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is configured.
- `/map` (`KarachiBusMap`) deliberately focuses on the **5 verified core fleets (24 routes)**: `Red Bus` (11, default on load), `EV Bus` (5), `Pink Bus` (5), `BRT Line` (2), and `Double Decker` (1), with cooperative two-finger / `Ctrl + scroll` zoom (`leafletCooperativeGestures.ts`), route sheet, stop inspection markers, and Reset Map control.
- Individual route detail pages (`/routes/[slug]`) embed `RouteDetailMap.tsx`, dynamically importing `karachi-bus-map-extended.json` server-side when displaying Mini Bus, Coach, or Other routes.

### Community-Verified Routes (Phase 1 & Phase 2)
Riders can verify live route status without creating an account via `RouteCommunityReports.tsx` on every `/routes/[slug]` page:
- **Report actions** (`POST /api/route-reports`, insert-only MongoDB user):
  - **`Bus is running`**
  - **`Route changed`** (optional note, max `200` chars — **never displayed publicly**)
  - **`I paid this fare`** (bounded `10–500` PKR)
- **Privacy & abuse controls**: Stores only `routeSlug`, `type`, optional `farePaid`/`note`, `status`, `createdAt`, and a SHA-256 hashed `clientDayKey` (enforces 1 report per route/type/browser/day in PKT UTC+5). **No IP address, location, or User-Agent is stored.** Includes honeypot `hp`, `elapsedMs >= 1200`, 2 KB body limit, same-origin check, optional Turnstile verification, and a `60 req/min` burst limit sized for shared mobile carrier NAT.
- **Read-only summary endpoint** (`GET /api/v1/routes/:slug/community-summary`) — strictly never projects `note` or `clientDayKey`, CDN cached (`s-maxage=300`), and enforces three display rules (tested in both backend and frontend):
  1. `"Last confirmed"` uses the `createdAt` date of approved `"running"` reports only (otherwise `"Not yet confirmed"`).
  2. If an approved `"route_changed"` report is newer than the last confirmation (or exists with no confirmation), the badge displays **`"Riders reported a change"`**.
  3. Rider-reported fares appear only when at least **3 approved** `"fare_paid"` reports exist within the last **90 days** (`min`, `median`, `max`, `count`).
- Reports **never** modify routes, stops, or official fares automatically. Moderation happens exclusively via the local CLI script `server/scripts/manage-route-reports.js` (no public admin page).

### Fares, Directory, Areas, Saved & Info Pages
- **Fares Guide (`/fares`)**: Commute budget & savings calculator (daily/weekly/monthly/yearly PKR estimates), live point-to-point fare lookup, fleet fare matrix (Cards & Spectrum views), ticketing guide, and FAQ.
- **Routes Directory (`/routes`, `/routes/[slug]`)**: Fleet, max-fare, and women-only filters, natural numeric sorting (`R-1 → R-2 → … → R-14`, `EV-1 → EV-5`), numbered stop timelines, journey-segment slicing, and community verification controls.
- **Areas & Stops Hub Explorer (`/areas`, `/areas/[slug]`)**: Top connected transit hubs, instant search, `A–Z` quick jumps, `Most Connected` sort, and connecting-route lists per stop.
- **Saved Buses & Trips (`/saved`)**: Browser-local bookmarks (no login required), filter tabs with live counts, saved dates, 2-tap Clear All, and offline availability.
- **About, Contact, Privacy & Disclaimer (`/about`, `/contact`, `/privacy`, `/disclaimer`)**: Mission & live service stats overview, Founder Spotlight (**Muhammad Umair Akram**), SMTP-backed contact & route correction form (`POST /api/contact`), and updated Privacy Policy covering local storage, waitlist, community route reports, geolocation, voice search, and optional Gemini parsing.
- **SEO & Metadata**: JSON-LD structured data, dynamic `sitemap.xml`, `robots.txt`, and `manifest.ts`.

### Offline PWA Support (`public/sw.js`, `OfflineBanner.tsx`)
- Custom zero-dependency service worker (`CACHE_VERSION = 'v2'`), deleting stale `raah-*` and legacy `manzil-*` caches on activation.
- Precaches `/`, `/ur`, `/offline`, `/ur/offline`, `/saved`, `/ur/saved`, `/manifest.webmanifest`, and 192px/512px icons.
- **Caching strategies**:
  - `GET /api/v1/{routes,stops,categories}[/:slug]` → **network-first** with cache fallback.
  - Same-origin HTML navigations → **network-first** with cache and locale-aware `/offline` or `/ur/offline` fallback.
  - `/_next/static/` → **network-first** (`cache: 'no-store'` on `localhost` / `127.0.0.1` to prevent stale dev bundles).
  - Icons, manifest, and non-video `/assets/` → **cache-first**.
  - **Never cached**: `POST` requests, `/api/waitlist`, `/api/contact`, `/api/route-reports`, `/api/v1/parse-query`, video files (`.mp4`/`.webm`), and external map tile hosts.
- In development (`NODE_ENV !== 'production'`), `OfflineBanner.tsx` automatically unregisters any leftover service worker from earlier `npm start` sessions and clears `raah-*` and legacy `manzil-*` caches.

---

## Architecture & Data Flow

```text
Browser (EN / UR RTL · Offline PWA sw.js v2)
  │
  ├── Static / SSR / App Router Pages ──► Next.js 16 Client (client/)
  │     ├── /api/waitlist        ──► Insert-only MongoDB user (launch_subscribers) + optional SMTP & Turnstile
  │     ├── /api/route-reports   ──► Insert-only MongoDB user (route_reports) + optional Turnstile
  │     └── /api/contact         ──► SMTP mailer (nodemailer)
  │
  └── Transit API Requests ──► Express REST API (server/, /api/v1)
        ├── Public GET routes/stops/categories  (60s mem cache + CDN s-maxage=3600)
        ├── GET /routes/:slug/community-summary (read-only projection + CDN s-maxage=300)
        ├── GET /plan                           (direct + lazy-cached 6h BFS multi-bus planner)
        └── POST /parse-query                   (optional Google Gemini + strict DB stop validation)
              │
              ▼
        MongoDB Atlas (manzil_db: categories, stops [621], bus_routes_v2 [77],
                       launch_subscribers, route_reports)

Offline Geometry Assets (client/src/data/):
  ├── karachi-bus-map.json           (24 core routes · loaded where needed)
  ├── karachi-bus-map-extended.json  (53 mini/coach/other routes · lazy-loaded)
  ├── nearest-stops.json             (325 verified stops for geolocation & fallback)
  └── landmarks.ts                   (33 curated landmarks · 13 verified)
```

---

## Tech Stack

- **Frontend (`client/`)**: Next.js 16.5 (App Router, Turbopack), React 19.3, TypeScript 5, Tailwind CSS v4, `next-intl` v4, `lucide-react`, `leaflet` 1.9 (optional Google Maps JS API), `mongodb` v7 (insert-only waitlist & route-report routes), `zod` v4, `nodemailer` v10, `vitest` v3
- **Backend (`server/`)**: Node.js, Express.js v4, Mongoose v9 & MongoDB native driver v6, `@google/genai` (optional `parse-query` fallback), Zod v4, Helmet, CORS allow-list, Compression, `express-mongo-sanitize`, `express-rate-limit` (`trust proxy` enabled), Pino HTTP, in-memory response caching, Jest v30 + `mongodb-memory-server` + `supertest`
- **Database**: MongoDB Atlas (`manzil_db`)
- **Map & Transit Sources**: Think Transportation Karachi KML, SMTA Route Map (`KHI-MAP-08`), OpenStreetMap contributors, OSRM road routing

---

## Project Structure

```text
Manzil - Website/
├── client/                                   # Next.js 16 bilingual frontend, PWA & Next.js API routes
│   ├── public/
│   │   ├── sw.js                             # Zero-dependency service worker (CACHE_VERSION = 'v2')
│   │   ├── assets/                           # Bus fleet photos, founder portrait & legacy video asset
│   │   ├── icons/                            # PWA icons (192, 512, maskable-512)
│   │   └── videos/                           # Legacy mobile hero poster asset
│   └── src/
│       ├── app/
│       │   ├── manifest.ts                   # Web App Manifest
│       │   ├── robots.ts / sitemap.ts        # Dynamic SEO files
│       │   ├── globals.css                   # Tailwind v4 tokens, RTL helpers & split-sheet CSS
│       │   ├── api/
│       │   │   ├── contact/route.ts          # POST /api/contact (SMTP)
│       │   │   ├── route-reports/route.ts    # Insert-only POST /api/route-reports
│       │   │   └── waitlist/route.ts         # Insert-only POST /api/waitlist
│       │   └── [locale]/                     # App Router pages (en at /, ur at /ur):
│       │                                     # page (home), about, areas (+ /[slug]), categories/[key],
│       │                                     # contact, disclaimer, fares, map, offline,
│       │                                     # plan (+ /journey), privacy, routes (+ /[slug]), saved
│       ├── components/
│       │   ├── home/                         # HeroTripCard, AppLaunchBanner, ServicesCarousel (+ unused legacy HeroVideo, HeroRouteTicker, HomePlannerTeaser)
│       │   ├── plan/                         # PlannerClient, JourneySplitLayout, JourneyRouteMap, RouteStopsDropdown, KarachiBusMap, LiveLocation, NaturalSearchBar, ShareJourneyActions
│       │   ├── routes/                       # RoutesExplorer, RouteCard, RouteDetailMap, RouteCommunityReports
│       │   ├── areas/ · contact/ · fares/ · saved/ · search/ · ui/
│       │   ├── layout/                       # Header, Footer (+ unused legacy FooterNewsletter), ScrollToTop
│       │   └── pwa/                          # OfflineBanner, RetryButton
│       ├── data/
│       │   ├── karachi-bus-map.json          # 24 core routes (Red, Pink, EV, BRT, Double Decker)
│       │   ├── karachi-bus-map-extended.json # 53 extended routes (Mini, Coach, Other — lazy-loaded)
│       │   ├── nearest-stops.json            # 325 verified local stop coordinates
│       │   └── landmarks.ts                  # 33 curated landmarks (13 verified, 20 unverified)
│       ├── i18n/                             # next-intl routing & request config
│       ├── lib/
│       │   ├── contact/                      # Contact handler, mailer & Vitest test
│       │   ├── routeReports/                 # Insert-only store, handler & Vitest test
│       │   ├── waitlist/                     # Insert-only store, handler, mailer & Vitest test
│       │   ├── api.ts                        # Typed API client
│       │   ├── journeyMapData.ts             # Multi-leg map slicing & transfer intersection snapping (+ test)
│       │   ├── leafletCooperativeGestures.ts # Two-finger / Ctrl+scroll zoom for /map & /routes/[slug]
│       │   ├── planFilter.ts                 # Pink Bus & result preference filtering (+ test)
│       │   ├── routeMapSlice.ts              # Route geometry slicing for all 8 fleets (+ test)
│       │   ├── saved.ts                      # Local bookmark storage helper
│       │   └── site.ts                       # Site metadata & fallback network stats
│       ├── messages/                         # en.json & ur.json translation catalogs
│       ├── types/                            # TypeScript transit interfaces
│       └── utils/                            # communityReportDisplay, fuzzy, landmarks, naturalQueryParser, nearestStops, routeSlice, shareJourney (+ tests)
├── server/                                   # Express REST API & local maintenance/admin CLI scripts
│   ├── src/
│   │   ├── app.js                            # Helmet, CORS, compression, mongo-sanitize, rate limit, routers
│   │   ├── server.js                         # MongoDB connect, graph warm-up, listen & keep-alive
│   │   ├── controllers/                      # category, communitySummary, health, parseQuery, plan, route, search, stop
│   │   ├── middleware/                       # cache, errorHandler, parseQueryRateLimit, rateLimit
│   │   ├── models/                           # Mongoose schemas (BusRoute, Category, Route, Stop)
│   │   ├── routes/v1.js                      # /api/v1 router
│   │   ├── services/                         # graphCache (6h TTL), journeyPlanner (BFS), planner, stopGeocodeQuality
│   │   └── utils/                            # fuzzy, keepAlive, normalize, slugify
│   ├── scripts/                              # DB, SMTA sync, OSRM map builders, waitlist & report admin CLIs
│   │   └── data/                             # stop-coordinates.json (624), review CSVs, merge map, OSRM caches
│   └── tests/unit/                           # Jest tests (communitySummary, geocodeQuality, graphCache, journeyPlanner, parseQuery)
└── docs/                                     # PRD, TRD, schema, app flow, UI/UX brief, implementation plan & index
```

---

## Getting Started

### 1. Prerequisites
- **Node.js** 20+ and **npm**
- **MongoDB Atlas** cluster (or local MongoDB instance)

### 2. Clone & install dependencies
```bash
git clone https://github.com/imumairakram/Manzil-Transit-Web.git
cd Manzil-Transit-Web

# Backend
cd server && npm install

# Frontend
cd ../client && npm install
```

### 3. Configure environment variables

Never commit `.env` or `.env.local` files. Copy the provided templates and fill in placeholders locally:

#### Backend (`server/.env`) — template: [`server/.env.example`](server/.env.example)

| Variable | Default / Example | Purpose |
| :--- | :--- | :--- |
| `PORT` | `5000` | Express server port |
| `MONGO_URI` | `mongodb+srv://<user>:<pass>@<cluster>/...` | Primary MongoDB URI (also used by local admin scripts) |
| `DB_NAME` | `manzil_db` | Database name |
| `COLLECTION_NAME` | `bus_routes` | Legacy collection for `/api/routes` |
| `ROUTES_COLLECTION` | `bus_routes_v2` | Optional override logged at startup for v1 routes |
| `CORS_ORIGIN` | `http://localhost:3000,http://127.0.0.1:3000` | Comma-separated CORS allow-list (defaults allow localhost in dev) |
| `RATE_LIMIT_PER_MIN` | `300` | Global `/api` per-IP rate limit per minute |
| `LOG_LEVEL` | `info` | Pino HTTP log level |
| `GEOCODE_USER_AGENT` | `RaaHTransit/1.0 (transitmanzil@gmail.com)` | Nominatim User-Agent for geocoding scripts |
| `KEEP_ALIVE_URL` / `RENDER_EXTERNAL_URL` | *(optional)* | Production-only 10-min self-ping to `/api/v1/health` |
| `LLM_PROVIDER` | `gemini` | Optional NLP fallback provider |
| `LLM_API_KEY` | *(blank)* | Optional Google Gemini key (rule-based search works without it) |
| `LLM_MODEL` | `gemini-3.5-flash-lite` | Gemini model name |
| `PARSE_QUERY_RATE_LIMIT_PER_MIN` | `15` | Strict rate limit for `POST /api/v1/parse-query` |
| `WAITLIST_MONGO_URI` / `WAITLIST_DB_NAME` / `WAITLIST_COLLECTION` / `WAITLIST_STORE` | `manzil_db` / `launch_subscribers` | Waitlist env placeholders |
| `ROUTE_REPORTS_MONGO_URI` / `ROUTE_REPORTS_DB_NAME` / `ROUTE_REPORTS_COLLECTION` / `ROUTE_REPORTS_STORE` | `manzil_db` / `route_reports` | Community route reports collection & insert-only URI placeholders |
| `TURNSTILE_SECRET_KEY` | *(optional)* | Cloudflare Turnstile secret (verification skipped when unset) |

#### Frontend (`client/.env.local`) — template: [`client/.env.example`](client/.env.example)

| Variable | Default / Example | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:5000/api/v1` | Express API base URL |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | Canonical URL for metadata, OG tags & sitemap |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | *(optional)* | Enables official Google Maps JS API mode on `/map` |
| `WAITLIST_MONGO_URI` | `mongodb+srv://<waitlist_insert_only_user>:<pass>@...` | Server-only insert-only MongoDB URI for `/api/waitlist` |
| `WAITLIST_DB_NAME` / `WAITLIST_COLLECTION` | `manzil_db` / `launch_subscribers` | Waitlist database & collection |
| `WAITLIST_STORE` | *(blank; dev only)* | Set `memory` for local testing (throws if `memory` in production) |
| `ROUTE_REPORTS_MONGO_URI` | `mongodb+srv://<route_reports_insert_only_user>:<pass>@...` | Server-only insert-only MongoDB URI for `/api/route-reports` |
| `ROUTE_REPORTS_DB_NAME` / `ROUTE_REPORTS_COLLECTION` | `manzil_db` / `route_reports` | Community reports database & collection |
| `ROUTE_REPORTS_STORE` | *(blank; dev only)* | Set `memory` for local testing (throws if `memory` in production) |
| `TURNSTILE_SECRET_KEY` | *(optional)* | Optional Cloudflare Turnstile verification secret |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_REPLY_TO` | `587` / `false` | Optional SMTP settings for waitlist confirmation & `/api/contact` |
| `CONTACT_TO_EMAIL` | `transitmanzil@gmail.com` | Recipient for `/api/contact` (defaults to `siteConfig.contactEmail`) |

### 4. One-Time Atlas Collection & Index Setup (Admin)
Both `/api/waitlist` and `/api/route-reports` should connect using dedicated **insert-only** MongoDB Atlas users (`insert` privilege on their single target collection only). Run the dry-run scripts first using your admin `MONGO_URI` in `server/.env`:

```bash
# Waitlist (manzil_db.launch_subscribers)
node server/scripts/ensure-waitlist-index.js          # dry-run preview
node server/scripts/ensure-waitlist-index.js --apply  # create collection + unique emailNormalized & createdAt indexes

# Community-Verified Route Reports (manzil_db.route_reports)
# IMPORTANT: The unique index on clientDayKey MUST exist before enabling production writes.
node server/scripts/ensure-route-reports-index.js          # dry-run preview
node server/scripts/ensure-route-reports-index.js --apply  # create collection + uniq_client_day_key, idx_route_status_type_created, idx_status_created
```

### 5. Run Locally

```bash
# Terminal 1 — Express API (http://localhost:5000)
cd server
npm run dev

# Terminal 2 — Next.js App (http://localhost:3000)
cd client
npm run dev
```

Open `http://localhost:3000` (English) or `http://localhost:3000/ur` (Urdu RTL).

To test the **Offline PWA / Service Worker**, run a production build (service worker registration is disabled in `next dev`):
```bash
cd client
npm run build
npm start
```

---

## Scripts Reference

### Frontend (`client/`)
| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js 16 Turbopack dev server |
| `npm run build` | Build production bundle |
| `npm start` | Start production server (registers `/sw.js` `v2`) |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest unit test suite (**11 files, 105 tests**) |

### Backend (`server/`)
| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Express API with `nodemon` |
| `npm start` | Start Express API in production mode |
| `npm run db:backup` | Backup transit database collections |
| `npm run db:validate` | Validate MongoDB data integrity (`--target v2` for `bus_routes_v2` / `stops`) |
| `npm run db:migrate` | Run schema migration script |
| `npm run db:indexes` | Ensure transit collection indexes |
| `npm test` | Run Jest unit test suite (`--runInBand`, **5 files, 46 tests**) |

### Local Maintenance, Map-Build & Admin Scripts (`server/scripts/`)
All scripts run locally using `MONGO_URI` from `server/.env` and are never imported by the production API or Next.js build.

| Group | Script | Description |
| :--- | :--- | :--- |
| **Community Reports** | `ensure-route-reports-index.js` | Dry-run preview of `route_reports` collection & unique/query indexes (`--apply` executes) |
| | `manage-route-reports.js` | Local moderation CLI: `list [--status ...] [--route <slug>] [--limit 50]`, `approve <id> [--apply]`, `reject <id> [--apply]` |
| **Waitlist** | `ensure-waitlist-index.js` | Dry-run preview of `launch_subscribers` collection & indexes (`--apply` executes) |
| | `export-subscribers.js` | Export deduplicated CSV (`email,locale,createdAt`) to gitignored `server/backups/` |
| | `delete-subscriber.js <email>` | Preview matching count and require typed confirmation before deleting |
| **SMTA & DB Sync** | `sync-smta-routes.js` | Safe, idempotent merge of active SMTA routes (`KHI-MAP-08`, Red/Pink/EV/Double Decker only); dry-run default, `--apply` backs up then patches |
| | `validate-data.js` | Runs referential, index, and planner query plan checks (`--target v2`) |
| | `backup-db.js`, `migrate.js`, `ensure-indexes.js` | Backup, migration, and transit index setup |
| **Map & Geometry** | `enrich-core-map-routes.js` | Enriches `karachi-bus-map.json` to all 24 core routes (incl. `R-14`) & backfills verified stops |
| | `deloop-core-map.js` | Strips self-intersecting turnaround/cloverleaf loops from core routes (`R-14`, `DD01`, `R-1`, `pink-r1`) |
| | `build-all-extended-routes.js` | Rebuilds `karachi-bus-map-extended.json` (53 Mini/Coach/Other routes) via OSRM (`continue_straight=true`, detour pruning, loop/hairpin stripping) |
| | `build-extended-map-batch.js` | Earlier one-off batch builder for extended route prototypes |
| | `apply-verified-stop-fixes.js` | Applies verified 1-to-1 BRT/OSM stop coordinate fixes across core map, extended map, `nearest-stops.json`, and `stop-coordinates.json` |
| **Geocoding & Graph** | `geocode-stops.js`, `build-coordinate-review.js`, `import-manual-csv.js` | Stop coordinate geocoding and CSV review workflow |
| | `link-related-stops.js`, `analyze-connectivity.js` | Builds walking-transfer `relatedStopIds` links and audits graph connectivity |
| | `patch-jumped-corridor-stops.js`, `merge-named-to-coach.js`, `merge-shan-chamra-stop.js`, `update-d11-route.js`, `update-marwat-route.js` | Historical dataset cleanup scripts |

---

## API Reference

### Express Transit API (`server/`, Base: `http://localhost:5000/api/v1`)

| Method | Endpoint | Cache Header | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | — | Service & database health check |
| `GET` | `/api/v1/categories` | `s-maxage=3600, stale-while-revalidate=86400` | List all 8 transit categories (`?lang=en\|ur`, 60s mem cache) |
| `GET` | `/api/v1/routes` | `s-maxage=3600, stale-while-revalidate=86400` | List routes (`category`, `minFare`, `maxFare`, `womenOnly`, `sort=code\|fare\|stops`, `page`, `limit`, natural numeric sort) |
| `GET` | `/api/v1/routes/:slug` | `s-maxage=3600, stale-while-revalidate=86400` | Full route document & ordered stop list by slug |
| `GET` | `/api/v1/routes/:slug/community-summary` | `max-age=60, s-maxage=300, stale-while-revalidate=1800` | Read-only rider confirmation status & 90-day fare summary (never returns notes or `clientDayKey`) |
| `GET` | `/api/v1/stops` | `s-maxage=3600, stale-while-revalidate=86400` | List all active stops (`?lang=en\|ur`, 60s mem cache) |
| `GET` | `/api/v1/stops/autocomplete` | `s-maxage=3600, stale-while-revalidate=86400` | Alias/fuzzy stop autocomplete (`q` >= 2 chars, `limit`, `lang=en\|ur`) |
| `GET` | `/api/v1/stops/:slug` | `s-maxage=3600, stale-while-revalidate=86400` | Stop details & connecting routes (`?lang=en\|ur`) |
| `GET` | `/api/v1/plan` | — | Journey planner (`from`, `to`, `womenOnly`, `sort=fare\|stops`, `maxTransfers=0..2`, `includeTransfers=1`) |
| `POST` | `/api/v1/parse-query` | — | Natural-language `{from, to}` extractor (`query` 2–200 chars, optional `lang=en\|ur`, per-min limit via `PARSE_QUERY_RATE_LIMIT_PER_MIN`, 5s Gemini timeout, strict DB stop validation; never suggests routes) |
| `GET` | `/api/v1/search` | — | Global search across stops, routes & categories (`q`, `lang=en\|ur`) |

Legacy endpoints kept on `/api`: `GET /api/health`, `GET /api/routes`, `GET /api/routes/:slug`.

#### Multi-Bus Journey Planner (`GET /api/v1/plan`)
When no direct route matches — or when `includeTransfers=1` is passed — the API runs a lazy-cached in-memory **route-based BFS** (`server/src/services/journeyPlanner.js` + `graphCache.js`, 6-hour TTL with stale-while-revalidate background rebuild):
- Respects `isBidirectional`, avoids reusing routes or revisiting stops, and filters to Pink Bus corridors when `womenOnly=true`.
- Allows at most 1 walking transfer between stops linked via `relatedStopIds`.
- Ranks up to 5 multi-bus options by fewest buses, fewest walks, fewest total stops, then lowest `fare.min`, deduplicating by route sequence.
- Returns `journeys` (`buses`, `transfers`, `totalStops`, estimated `fare`, `legs`, `transferPoints`) or `reason: "no_connection_found"`.

### Next.js Route Handlers (`client/`, Node.js runtime, `force-dynamic`, `Cache-Control: no-store`)

| Endpoint | Body Limit | Rate Limit | Details |
| :--- | :--- | :--- | :--- |
| `POST /api/waitlist` | 2 KB (`413`) | 5 req/min per IP | Same-origin check, Zod (`email`, `locale`, empty `hp`, `elapsedMs >= 1200`), optional Turnstile, insert-only into `launch_subscribers` (no IP/UA stored; duplicate `11000` returns neutral `200 {"ok":true}` without re-sending SMTP email). |
| `POST /api/route-reports` | 2 KB (`413`) | 60 req/min burst per IP | Same-origin check, Zod (`routeSlug`, `type`, `farePaid` 10–500 PKR for `fare_paid`, `note` <= 200 chars, `browserId`, empty `hp`, `elapsedMs >= 1200`), optional Turnstile, SHA-256 `clientDayKey` (1/route/type/browser/day PKT), insert-only into `route_reports` (no IP/location/UA stored). |
| `POST /api/contact` | 8 KB (`413`) | 3 req/min per IP | Same-origin check, Zod (`topic`, `name`, `email`, optional `routeRef`, `message`, `locale`, empty `hp`, `elapsedMs >= 1200`), sends via SMTP to `CONTACT_TO_EMAIL`. |

---

## Testing

### Frontend (`cd client && npm test` — Vitest, 11 files, 105 cases)
- `src/lib/contact/handler.test.ts` (6) — contact validation, origin, rate limit & mailer
- `src/lib/routeReports/handler.test.ts` (10) — fare bounds, note limit, honeypot, Turnstile, PKT `clientDayKey` dedupe
- `src/lib/waitlist/handler.test.ts` (15) — validation, dedupe, rate limit, Turnstile & SMTP
- `src/lib/journeyMapData.test.ts` (4) — multi-leg slicing & `Singer Chorangi` transfer intersection snapping
- `src/lib/planFilter.test.ts` (5) — Pink Bus & preferred route ranking
- `src/lib/routeMapSlice.test.ts` (14) — core/extended categories, stop projection & endpoint estimation
- `src/utils/communityReportDisplay.test.ts` (5) — three Community-Verified display rules
- `src/utils/landmarks.test.ts` (8) — verified landmark filtering & alias matching
- `src/utils/naturalQueryParser.test.ts` (21) — Roman Urdu, Urdu & English query parsing
- `src/utils/nearestStops.test.ts` (9) — haversine ranking & deduplication
- `src/utils/shareJourney.test.ts` (8) — EN/UR WhatsApp messages & clean share URLs

### Backend (`cd server && npm test` — Jest, 5 files, 46 cases)
- `tests/unit/communitySummary.test.js` (12) — approved-only aggregation, change override & 90-day / min-3 fare rule
- `tests/unit/geocodeQuality.test.js` (8) — Karachi bounding box & generic-stop heuristics
- `tests/unit/graphCache.test.js` (3) — cold start, TTL stale-while-revalidate & error fallback
- `tests/unit/journeyPlanner.test.js` (14) — BFS routing, directionality, walking transfers & ranking
- `tests/unit/parseQuery.test.js` (9) — LLM schema guardrails & strict DB stop matching

---

## Data Sources, Attribution & Known Limitations

- **Sources**: Route geometry for core fleets (`karachi-bus-map.json`) is sourced from **Think Transportation Karachi** and **OpenStreetMap contributors**. Active Red/Pink/EV/Double Decker stop lists and references are reconciled against the **Sindh Mass Transit Authority (SMTA)** official map ([`smta.gos.pk/route-map`](https://smta.gos.pk/route-map), Ref #: `KHI-MAP-08`). Road-snapping for approximate corridors uses **OSRM**.
- **Extended Fleet Corridors (`karachi-bus-map-extended.json`)**: Official KMLs are unavailable for Mini Bus, Coach, and Other fleets. Their 53 polylines are reconstructed main-road corridors generated from trusted stop coordinates using OSRM (`continue_straight=true`, detour pruning, loop/hairpin stripping) with `approximate: true`. Known remaining approximations:
  - `mini_bus:A-3`: routes along Lyari Expressway across a stretch where 6 intermediate stops lack verified coordinates.
  - `mini_bus:W-55`: flagged corridor ratio due to unresolved/rejected intermediate stops.
  - `other:51 (Thatta)`: map line currently stops near Quaidabad without verified Thatta City coordinates.
- **Landmarks**: **13 / 33** curated landmarks are verified against OpenStreetMap distances; **20** remain `verified: false` and hidden until manually reviewed.
- **SMTA New Stops**: The 5 stops added during the SMTA merge (`Model Colony Pathak`, `Cantt Bazar`, `Kathore`, `89 Chowrangi`, `Moach Goth`) currently lack verified GPS coordinates and Urdu names.
- **Fallback Stats**: `client/src/lib/site.ts` keeps `mappedStops: 616` as the static fallback when the Express API is unreachable (live MongoDB v2 contains `621` active stops).
- **Legacy Files**: `HeroVideo.tsx`, `HeroRouteTicker.tsx`, `HomePlannerTeaser.tsx`, `FooterNewsletter.tsx`, `hero-banner-video.mp4`, and `hero-mobile-poster.jpg` remain on disk for reference but are not rendered on the current homepage or footer.

---

## Documentation

Additional product and technical specs live in [`docs/`](docs/README.md):
- [PRD](docs/PRD.md)
- [TRD](docs/TRD.md)
- [Backend Schema](docs/BACKEND_SCHEMA.md)
- [App Flow](docs/APP_FLOW.md)
- [UI/UX Brief](docs/UI_UX_BRIEF.md)
- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md)

---

## Disclaimer
Route details, stop mappings, geometries, and fares are community-compiled estimates for public information and may change without notice. Always confirm with the conductor or operator.

## License
ISC

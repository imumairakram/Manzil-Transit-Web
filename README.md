# Manzil (منزل) — Karachi Bus & Public Transit Guide

A bilingual (**English & اردو / RTL**) web application, installable **Offline PWA**, and REST API for exploring Karachi's public transport network — covering Peoples Bus Service (Red Bus), Electric Buses (EV), Pink Bus (Women-only), Green & Orange Line BRT, Double Decker Bus (`DD01`), Mini Buses, Coaches, and Named Fleets.

> **Tagline:** *"Just say where you're going."* / **"بولو کہاں جانا ہے"**

---

## Architecture Overview

```mermaid
flowchart LR
    U["Commuter Browser / PWA"] -->|"Pages, /api/waitlist, /api/contact, /api/route-reports"| NEXT["Next.js 16 Client (client/)"]
    U -->|"GET/POST /api/v1/*"| API["Express REST API (server/)"]
    U -.->|"Offline fallback & cached GETs"| SW["Service Worker (public/sw.js v2)"]
    NEXT -->|"Static JSON (24 core + 53 lazy extended)"| MAP["client/src/data/*"]
    NEXT -->|"Insert-only user"| DB_W[("launch_subscribers")]
    NEXT -->|"Insert-only user"| DB_R[("route_reports")]
    API -->|"Mongoose & native driver"| DB[("MongoDB Atlas: manzil_db")]
    API -.->|"Optional 5s fallback"| LLM["Google Gemini (@google/genai)"]
```

- **`client/`** serves localized SSR/SSG pages (`/` for English, `/ur` for Urdu RTL), Leaflet / optional Google Maps views, voice-first trip planning with a split-screen interactive map, static route geometry JSONs, the PWA service worker, and three security-hardened Next.js Route Handlers (`waitlist`, `contact`, `route-reports`).
- **`server/`** exposes `/api/v1` (plus legacy `/api` read endpoints) backed by MongoDB Atlas (`manzil_db`), an in-memory cached BFS multi-bus journey planner, CDN `Cache-Control` headers on public GET endpoints, optional Gemini query parsing, and local-only CLI maintenance/admin scripts under `server/scripts/`.

---

## Highlights & Features

### Editorial Bilingual UI (English & اردو / RTL)
- Typography powered by `Cabinet Grotesk`, `Plus Jakarta Sans`, `Manrope`, and `JetBrains Mono` for English alongside **`Noto Sans Arabic`** for Urdu with full RTL support (`localePrefix: 'as-needed'` — English at `/`, Urdu at `/ur`).
- Consistent `#f7f9fc` page background, frosted-glass floating pill navbar, clean flat card borders (no dashed ticket tear-line notches), and global scroll-to-top on navigation/refresh.

### Homepage (`/`)
- Split editorial **Hero** paired with the inline **`HeroTripCard`** (From/To quick planner with swap and submit), double-stroke blue underline under `Karachi Bus` / `کراچی کی ہر بس`, plain `Urdu & English` pill, and responsive mobile spacing (desktop-only `616+` stop count watermark hidden on small screens).
- **Popular Routes in Karachi** — `2×4` grid of quick origin-to-destination cards linking straight into `/plan`, followed by an ocean-blue **Nearby Stops** callout card.
- Continuous infinite-loop **Karachi Bus Fleets & Services** carousel (`Red Bus`, `EV Bus`, `Pink Bus`, `BRT`, `Double Decker`, `Mini Bus`, `Bedford`).
- Light **Android App Launch Alert ("Notify me")** banner (`AppLaunchBanner`) with blue underline under `Android` / `اینڈرائیڈ`, backed by `POST /api/waitlist` (insert-only MongoDB Atlas user + optional Turnstile & bilingual SMTP confirmation email).
- Clean footer with brand mission, links, and social icons (newsletter signup bar removed from the footer).

### Trip Planner & Live Split-Screen Results (`/plan`, `/plan/journey`)
- **Split `/plan` Hero Card**: Unified search panel with 4 uniform pill badges on the left and the trip planner card on the right — **`NaturalSearchBar`** (centered **`68px`** circular `#0476af` mic button) → divider → **From** (with inline **Current location** icon inside the input end) → swap button → **To** → balanced `1×2` **Women Pink Bus** toggle & **Find Buses** button.
- **Voice-First Roman Urdu, Urdu & English Search**: Uses the pure rule-based parser (`naturalQueryParser.ts`) and browser Web Speech API (`ur-PK` on `/ur`, `en-IN` otherwise), with reduced-motion-safe pulsing ring, `"Listening..."` and `"You said: ..."` feedback, ambiguous stop disambiguation chips, and automatic hiding of the mic section/divider when speech recognition is unsupported. Falls back to `POST /api/v1/parse-query` (optional Google Gemini, strictly validated against DB stops; works with no API key).
- **Direct & Multi-Bus Transfer Planning**: Alias-aware bilingual stop autocomplete, origin/destination swap, smart Pink Bus women-only filtering (`planFilter.ts`), sorting by stops or fare, and **`Choose a route`** selector pills (`· Best` indicator) that render **only the selected route card** below the summary header.
- **Open Vertical Stepper & Inline Expandable Stops (`RouteStopsDropdown.tsx`)**: Clean open timeline without nested boxes, uniform `#0476af` blue bus badges/dots/connectors, an expandable **Step-by-step Journey** dropdown that lazy-fetches and caches the full ordered DB stop list for the active leg slice (`routeSlice.ts`), and an equal `1×2` **Save** / **WhatsApp** action row underneath.
- **Split-Screen Live Map (`JourneySplitLayout.tsx`, `JourneyRouteMap.tsx`)**:
  - Desktop (`lg+`): 2-column grid with sticky interactive route map (`minmax(380px,450px)` left panel).
  - Mobile (`< 1024px`): Pinned full-height map with a **draggable bottom sheet** (`collapsed`, `half` at `36%`, `expanded` at `12px` top gap), GPU `translate3d` Pointer Events drag + flick velocity + tap toggle + `ArrowUp`/`ArrowDown` keyboard control, body scroll lock, and dynamic `--journey-sheet-inset` CSS var so Leaflet attribution tracks the sheet edge.
  - **Map rendering & controls**: **Solid route lines only** (no dashed segments), crisp **white-circle intermediate stop dots** with EN/UR tooltips, inward-aligned start/end pin labels, **`snapConsecutiveTransferJoin`** (snaps disconnected transfer legs onto their shared road crossing within `500 m`), single-finger pan, mouse `scrollWheelZoom`, double-tap smart zoom (`+2` / `-2`), double-tap-hold vertical drag zoom, two-finger tap zoom out, desktop `Shift + double-click` zoom out, unified right-side vertical control rail (`{N} routes` pill → `+`/`−` capsule → `↻` Fit route), `zoomSnap: 0.25` tight framing, and lazy-loading of `karachi-bus-map-extended.json` only when the active journey uses `mini_bus`, `coach`, `named_route`, or `other`.
- **Landmark Search**: 33 curated Karachi landmarks (`client/src/data/landmarks.ts`) across hospitals, universities, malls/markets, stations, and major hubs — **13 verified** (`verified: true`) and **20 not yet verified** (`verified: false`, hidden). Verified local landmarks remain visible in From/To autocomplete even if the autocomplete API fails.
- **Live Location & Nearest Stops**: Browser-only geolocation (`navigator.geolocation.watchPosition`) via the inline **Current location** icon inside the **From** field on `/plan` (`StopCombobox` `endAction` prop) and inline below `/map`. Finds the 3 nearest unique stops across mapped corridors and **325 verified local stops** (`nearest-stops.json`). Coordinates never leave the browser.
- **WhatsApp Journey Share**: One-tap **WhatsApp** share next to **Save** on journey cards and detail views, generating a concise EN/UR summary with a clean `/plan?from=...&to=...[&womenOnly=true][&sort=fare]` URL (no coordinates).

### Interactive Karachi Transit Map (`/map`) & Route Detail Maps
- Powered by **Leaflet + OpenStreetMap** (optional **Google Maps JS API** mode via `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`).
- `/map` focuses on the **5 verified core fleets** (`Red Bus`, `EV Bus`, `Pink Bus`, `BRT Line`, `Double Decker` — **24 routes** in `karachi-bus-map.json`, defaulting to **`Red Bus`** on load), with cooperative two-finger / `Ctrl + scroll` zoom (`leafletCooperativeGestures.ts`), route sheet, click-to-inspect stop markers, and Reset Map control.
- Route detail pages (`/routes/[slug]`) render **`RouteDetailMap.tsx`** across all **77 routes** (24 core + 53 lazy-loaded approximate extended routes), slicing searched `from`/`to` segments when supplied.

### Community-Verified Routes (Phase 1 & Phase 2)
- Each route detail page embeds **`RouteCommunityReports.tsx`** with three zero-login rider actions: **"Bus is running"**, **"Route changed"** (optional private note, max **200 characters**), and **"I paid this fare"** (**10–500 PKR**).
- **Privacy & Spam Controls (`POST /api/route-reports`)**: Stores only route slug, report type, optional fare/note, date, moderation status, and hashed `clientDayKey` — **never stores IP address, location, or User-Agent**. Enforces honeypot (`hp`), `elapsedMs >= 1200`, Zod validation, 2 KB body limit, optional Cloudflare Turnstile, a shared-IP-friendly rate limit (`60 req/min/IP`), and **one report per route & type per browser per day** via a unique MongoDB index on `clientDayKey`. Writes use a dedicated **insert-only** MongoDB user (`ROUTE_REPORTS_MONGO_URI`).
- **Display Rules (`communitySummaryController.js`, `communityReportDisplay.ts`)**:
  1. **"Last confirmed: X days ago"** is computed from approved `running` reports only (otherwise **"Not yet confirmed"** — never fake or seeded dates).
  2. If an approved `route_changed` report is newer than the last confirmation (or exists without one), the badge displays **"Riders reported a change"** instead of presenting the route as confirmed.
  3. Reported fares display only when **at least 3 approved `fare_paid` reports exist within the last 90 days**, labelled **"riders reported"** (min/median/max).
  4. Reports **never** modify routes, stops, or official fares automatically, and **user notes are never shown publicly**.
- **Moderation**: Handled strictly through the local CLI script `server/scripts/manage-route-reports.js` (no public admin page). Offline users receive a clear message; `POST` requests are never cached.

### Fares Guide, Routes Directory, Areas, Saved & Info Pages
- **Fares Guide (`/fares`)**: Interactive Commute Budget & Savings Calculator (daily/weekly/monthly/yearly PKR estimates, fleet selector, distance tiers, weekly days slider, transfer toggle, alternative comparison), live point-to-point route fare lookup, and Fleet Fare Matrix (Cards & Spectrum Table views).
- **Routes Directory (`/routes`, `/routes/[slug]`)**: Fleet, max-fare, and women-only filters, **natural numeric sorting** (`R-1 → R-2 → … → R-10 → R-14`, `EV-1 → EV-5`), numbered stop timelines, segment slicing, route-detail map, and community verification controls.
- **Categories (`/categories/[key]`)**: Dedicated fleet pages for each transit service group.
- **Areas & Stops Explorer (`/areas`, `/areas/[slug]`)**: Top Connected Transit Hubs, instant search, `A–Z` jump pills, `Most Connected` sort, and stop detail pages listing all connecting buses.
- **Saved Buses & Trips (`/saved`)**: Browser-local bookmarks with zero login, All/Routes/Trips filter tabs, saved dates, 2-tap Clear All, and full offline access.
- **About, Contact, Privacy & Disclaimer (`/about`, `/contact`, `/privacy`, `/disclaimer`)**: Dark Bilingual Guide + live stats overview shifted onto `/about`, mission bento grid, Founder Spotlight (**Muhammad Umair Akram**), interactive Contact & Route Correction form (`POST /api/contact`, SMTP), FAQ, Route Disclaimer, and transparent Privacy Policy covering local storage, waitlist, community reports, geolocation, Web Speech, and optional Gemini parsing.
- SEO support via JSON-LD structured data, dynamic `sitemap.xml`, and `robots.txt`.

### Offline PWA Support (`manifest.ts`, `public/sw.js` `v2`)
- Installable web app with 192px, 512px, and maskable PNG icons and a custom zero-dependency service worker (`CACHE_VERSION = 'v2'`, cleans stale `manzil-*` caches on activate).
- Precaches `/`, `/ur`, `/offline`, `/ur/offline`, `/saved`, `/ur/saved`, manifest, and icons.
- Caching strategies:
  - **Transit GET APIs** (`routes`, `stops`, `categories` matching `/^\/api\/v1\/(routes|stops|categories)(\/[^/?#]+)?$/`): network-first with cache fallback.
  - **HTML navigations**: network-first with locale-aware `/offline` / `/ur/offline` fallback.
  - **`/_next/static/`**: `networkFirstStatic` (uses `cache: 'no-store'` on `localhost` / `127.0.0.1`).
  - **Other static assets (icons, images excluding `.mp4`/`.webm`)**: cache-first.
  - **Never cached**: `POST` requests, `/api/waitlist`, `/api/contact`, `/api/v1/parse-query`, and map tile hosts.
- `OfflineBanner.tsx` registers `/sw.js` with `updateViaCache: 'none'` in production, auto-unregisters stale service workers and clears `manzil-*` caches in development (`next dev`), and displays `"Offline: data may be outdated"` with the last-updated timestamp when offline.

---

## Transit Data & Map Architecture

| Dataset / Store | Count | Size / Notes |
| :--- | :---: | :--- |
| MongoDB `categories` | **8** | Active transit fleet categories |
| MongoDB `stops` | **621** | Includes 5 new SMTA stops added during official merge |
| MongoDB `bus_routes_v2` | **77** | Official SMTA-synced core routes + Mini Bus, Coach & Other routes |
| `client/src/data/karachi-bus-map.json` | **24** | `73.2 KB` — Core routes: `red_bus` (11 incl. `R-14`), `ev_bus` (5), `pink_bus` (5), `brt` (2), `double_decker` (1) |
| `client/src/data/karachi-bus-map-extended.json` | **53** | `390.1 KB` — Lazy-loaded approximate OSRM main-road corridors: `mini_bus` (28), `coach` (17), `other` (8) |
| `client/src/data/nearest-stops.json` | **325** | `40.4 KB` — Verified local stop coordinates for browser-only nearest-stop lookup |
| `client/src/data/landmarks.ts` | **33** | **13 verified** (`verified: true`), **20 unverified** (`verified: false`, hidden) |

**Recent Data & Geometry Updates:**
- **SMTA Official Safe Merge (`https://smta.gos.pk/route-map`, Ref #: `KHI-MAP-08`)**: `sync-smta-routes.js` synced all **17 active** Karachi routes (skipping 3 inactive: `R-5`, `R-6`, `R-7`), updated 22 docs in `bus_routes_v2` (including dual Red/Pink copies of `R-1/2/3/9/10`), synced `bus_routes` (v1), rebuilt 122 `stops` reverse-refs, fixed typo `PICD → PIDC`, added 5 new stop docs (`Model Colony Pathak`, `Cantt Bazar`, `Kathore`, `89 Chowrangi`, `Moach Goth`), and added 3 aliases (`PIDC`, `Itihad Town`, `Khayaban-e-Itihad`). Verified idempotently with `validate-data.js --target v2` (all checks PASS, `IXSCAN=true, COLLSCAN=false`).
- **Core Map Enrichment & De-Looping**: `enrich-core-map-routes.js` added **`R-14`** (`32.77 km` OSRM-snapped, 14 trusted stops) and backfilled 40 verified stops across the other 23 core routes. `deloop-core-map.js` stripped turnaround loops from `dd01`, `pink-r1`, `r-1`, and `r-14`, and removed duplicate trailing `NIPA` entries from `r-2`/`pink-r2`.
- **Extended 53-Route Main-Road Generation**: `build-all-extended-routes.js` rebuilt all 53 Mini Bus / Coach / Other routes on main roads (`continue_straight=true`, off-road centroid blacklist, loop & hairpin spike removal, stop markers snapped within `650 m`, `loops=0` on all 53, `maxJump <= 0.57 km`).
- **Verified Stop Coordinate Fixes**: `apply-verified-stop-fixes.js` corrected 10 misplaced stops across all 4 JSON files (`5-star-chorangi`, `board-office`, `power-house` / `power-house-chorangi`, `sakhi-hasan`, `2-minute-chorangi`, `nishan-e-haider`, `hyderi-station`, `kda-chorangi`, `veta-chorangi`) and added `brooks-chorangi` on `R-3`.

---

## Tech Stack

- **Frontend (`client/`)**: Next.js 16.5 (App Router, Turbopack), React 19.3, TypeScript 5, Tailwind CSS v4, `next-intl` v4, `lucide-react`, `leaflet` (plus optional Google Maps JS API), `mongodb` (insert-only handlers), `zod` v4, `nodemailer` v10, `vitest` v3
- **Backend (`server/`)**: Node.js, Express 4, Mongoose 9 & MongoDB native driver 6, `@google/genai` (optional LLM fallback), Zod v4, Helmet, CORS, Compression, `express-mongo-sanitize`, `express-rate-limit` (`trust proxy: 1`), Pino HTTP, HTTP CDN + in-memory response caching, Jest 30
- **Database**: MongoDB Atlas (`manzil_db`)
- **Transit & Map Sources**: Sindh Mass Transit Authority (`smta.gos.pk`), Think Transportation Karachi KML, OpenStreetMap contributors, OSRM road geometry

---

## Project Structure

```text
Manzil - Website/
├── client/                              # Next.js 16 bilingual frontend, PWA & Next.js API routes
│   ├── public/
│   │   ├── sw.js                        # Zero-dependency versioned service worker (CACHE_VERSION = 'v2')
│   │   ├── assets/                      # Karachi bus illustrations, hero video & founder portrait
│   │   ├── icons/                       # PWA icons (192, 512, maskable-512)
│   │   └── videos/                      # Hero LCP poster image
│   └── src/
│       ├── app/
│       │   ├── manifest.ts              # Web App Manifest
│       │   ├── api/
│       │   │   ├── contact/route.ts     # POST /api/contact (SMTP)
│       │   │   ├── route-reports/route.ts # Insert-only POST /api/route-reports
│       │   │   └── waitlist/route.ts    # Insert-only POST /api/waitlist
│       │   └── [locale]/                # Localized App Router pages:
│       │                                # /, /about, /areas (+ /[slug]), /categories/[key],
│       │                                # /contact, /disclaimer, /fares, /map, /offline,
│       │                                # /plan (+ /journey), /privacy, /routes (+ /[slug]), /saved
│       ├── components/
│       │   ├── home/                    # AppLaunchBanner, HeroRouteTicker, HeroTripCard, HeroVideo, HomePlannerTeaser, ServicesCarousel
│       │   ├── layout/                  # Footer, Header, ScrollToTop (+ unused FooterNewsletter)
│       │   ├── plan/                    # JourneyRouteMap, JourneySplitLayout, KarachiBusMap, LiveLocation, NaturalSearchBar, PlannerClient, RouteStopsDropdown, ShareJourneyActions
│       │   ├── pwa/                     # OfflineBanner, RetryButton
│       │   ├── routes/                  # RouteCard, RouteCommunityReports, RouteDetailMap, RoutesExplorer
│       │   ├── areas/, contact/, fares/, saved/, search/, ui/
│       ├── data/
│       │   ├── karachi-bus-map.json     # 24 core routes (73.2 KB)
│       │   ├── karachi-bus-map-extended.json # 53 lazy-loaded approximate routes (390.1 KB)
│       │   ├── nearest-stops.json       # 325 verified local stops (40.4 KB)
│       │   └── landmarks.ts             # 33 curated landmarks (13 verified, 20 unverified)
│       ├── i18n/                        # next-intl routing & request config
│       ├── lib/
│       │   ├── contact/                 # handler.ts, mailer.ts
│       │   ├── routeReports/            # handler.ts, store.ts
│       │   ├── waitlist/                # handler.ts, mailer.ts, store.ts
│       │   └── api.ts, journeyMapData.ts, leafletCooperativeGestures.ts, planFilter.ts, routeMapSlice.ts, saved.ts, site.ts
│       ├── messages/                    # en.json & ur.json translations
│       ├── tests/                       # 11 Vitest suites (lib/ & utils/)
│       ├── types/                       # TypeScript transit interfaces
│       └── utils/                       # communityReportDisplay, fuzzy, landmarks, naturalQueryParser, nearestStops, routeSlice, shareJourney
├── server/                              # Express REST API & local maintenance/admin scripts
│   ├── src/
│   │   ├── app.js, server.js            # Express setup, security middleware, CORS, /api/v1 & legacy /api
│   │   ├── controllers/                 # category, communitySummary, health, parseQuery, plan, route, search, stop
│   │   ├── middleware/                  # cache, errorHandler, parseQueryRateLimit, rateLimit
│   │   ├── models/                      # Mongoose schemas (BusRoute, Category, Route, Stop)
│   │   ├── routes/v1.js                 # /api/v1 router
│   │   ├── services/                    # graphCache, journeyPlanner, planner, stopGeocodeQuality
│   │   └── utils/                       # fuzzy, keepAlive, normalize, slugify
│   ├── scripts/                         # SMTA sync, OSRM map builders, coordinate fixes, DB & admin CLIs
│   └── tests/unit/                      # 5 Jest unit test files
└── docs/                                # PRD, TRD, backend schema, app flow, UI/UX brief & docs index
```

---

## Getting Started

### 1. Clone the repository
```bash
git clone https://github.com/imumairakram/Manzil-Transit-Web.git
cd Manzil-Transit-Web
```

### 2. Install dependencies
```bash
# Backend
cd server
npm install

# Frontend
cd ../client
npm install
```

### 3. Configure environment variables

Copy the example templates (never commit real `.env` files or API keys):

**Backend (`server/.env`)** — see [`server/.env.example`](server/.env.example):
```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
DB_NAME=manzil_db
COLLECTION_NAME=bus_routes
GEOCODE_USER_AGENT=ManzilTransit/1.0 (transitmanzil@gmail.com)

# Android launch alert waitlist (admin scripts use MONGO_URI above)
WAITLIST_MONGO_URI=mongodb+srv://<waitlist_insert_only_user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
WAITLIST_DB_NAME=manzil_db
WAITLIST_COLLECTION=launch_subscribers
WAITLIST_STORE=
TURNSTILE_SECRET_KEY=

# Optional Google Gemini fallback for POST /api/v1/parse-query (server-only)
# Leave LLM_API_KEY blank to keep rule-based Roman Urdu / Urdu / English search working without an LLM.
LLM_PROVIDER=gemini
LLM_API_KEY=
LLM_MODEL=gemini-3.5-flash-lite
PARSE_QUERY_RATE_LIMIT_PER_MIN=15

# Community-verified route reports (index/admin scripts use MONGO_URI above)
ROUTE_REPORTS_MONGO_URI=mongodb+srv://<route_reports_insert_only_user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
ROUTE_REPORTS_DB_NAME=manzil_db
ROUTE_REPORTS_COLLECTION=route_reports
ROUTE_REPORTS_STORE=
```

Optional server runtime variables read in code:
- `CORS_ORIGIN`: comma-separated allowed origins (defaults to `http://localhost:3000,http://127.0.0.1:3000`; allows any `localhost`/`127.0.0.1` port in non-production when unset)
- `RATE_LIMIT_PER_MIN`: global `/api` rate limit (defaults to `300`)
- `LOG_LEVEL`: Pino HTTP log level (defaults to `info`)

**Frontend (`client/.env.local`)** — see [`client/.env.example`](client/.env.example):
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api/v1
NEXT_PUBLIC_SITE_URL=http://localhost:3000
# Optional: Add Google Maps JS API key to render official Google Maps instead of the free white Esri canvas
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=

# Android launch alert waitlist (server-only, never NEXT_PUBLIC_)
WAITLIST_MONGO_URI=mongodb+srv://<waitlist_insert_only_user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
WAITLIST_DB_NAME=manzil_db
WAITLIST_COLLECTION=launch_subscribers
# Local dev only (throws if set to "memory" when NODE_ENV=production)
WAITLIST_STORE=
# Optional Cloudflare Turnstile secret key (verification skipped when unset)
TURNSTILE_SECRET_KEY=

# Optional generic SMTP settings for waitlist confirmation & /api/contact emails
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
SMTP_FROM="Manzil Transit <no-reply@example.com>"
SMTP_REPLY_TO=transitmanzil@gmail.com
CONTACT_TO_EMAIL=transitmanzil@gmail.com

# Community-verified route reports (server-only, never NEXT_PUBLIC_)
ROUTE_REPORTS_MONGO_URI=mongodb+srv://<route_reports_insert_only_user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
ROUTE_REPORTS_DB_NAME=manzil_db
ROUTE_REPORTS_COLLECTION=route_reports
# Local dev only (throws if set to "memory" when NODE_ENV=production)
ROUTE_REPORTS_STORE=
```

### 4. One-Time MongoDB Atlas Setup (Waitlist & Community Reports)

Both public write endpoints use dedicated **insert-only** Atlas users (least privilege: `insert` on their single target collection only). Run the local admin scripts using your admin `MONGO_URI` in `server/.env`:

1. **Waitlist (`launch_subscribers`)**:
   ```bash
   node server/scripts/ensure-waitlist-index.js          # dry-run preview
   node server/scripts/ensure-waitlist-index.js --apply  # creates collection + unique emailNormalized & createdAt indexes
   ```
   Create Atlas DB user `waitlist_insert_only` with `insert` privilege on `manzil_db.launch_subscribers` and set `WAITLIST_MONGO_URI` in `client/.env.local`.

2. **Community-Verified Route Reports (`route_reports`)**:
   ```bash
   node server/scripts/ensure-route-reports-index.js          # dry-run preview
   node server/scripts/ensure-route-reports-index.js --apply  # creates collection + unique clientDayKey & summary indexes
   ```
   Create Atlas DB user `route_reports_insert_only` with `insert` privilege on `manzil_db.route_reports` and set `ROUTE_REPORTS_MONGO_URI` in `client/.env.local`. The **unique index on `clientDayKey`** (`uniq_client_day_key`) must exist before production writes are enabled.

### 5. Run the application
```bash
# Terminal 1 — Backend API (http://localhost:5000)
cd server
npm run dev

# Terminal 2 — Frontend App (http://localhost:3000)
cd client
npm run dev
```

Visit `http://localhost:3000` (English) or `http://localhost:3000/ur` (Urdu RTL).

---

## Scripts

### Backend (`server/`)
| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Express API server with `nodemon` auto-reload |
| `npm start` | Start Express API server in production mode |
| `npm run db:backup` | Backup transit database collections |
| `npm run db:validate` | Validate route/stop dataset integrity & query indexes (`--target v2`) |
| `npm run db:migrate` | Run schema migration |
| `npm run db:indexes` | Ensure transit MongoDB indexes |
| `npm test` | Run Jest unit test suite (`--runInBand`) |

### Local Data, Map & Admin Scripts (`server/scripts/`)
Admin and data scripts use `MONGO_URI` from `server/.env` and are never imported by the API, Render, or Vercel. Waitlist/report scripts print only the MongoDB host (never credentials). Backups live under gitignored `server/backups/`.

| Script | Description |
| :--- | :--- |
| `ensure-waitlist-index.js` | Dry-run preview of waitlist collection & index creation (`--apply` executes) |
| `export-subscribers.js` | Export deduplicated CSV (`email,locale,createdAt`) to `server/backups/` |
| `delete-subscriber.js <email>` | Preview matching count and require typed confirmation before deleting |
| `ensure-route-reports-index.js` | Dry-run preview of `route_reports` collection & indexes (`--apply` executes) |
| `manage-route-reports.js` | Local moderation CLI: `list`, `approve <id> [--apply]`, `reject <id> [--apply]` (never shows `clientDayKey`) |
| `sync-smta-routes.js` | Safe merge of official active SMTA Karachi routes (`--apply`, saves pre-patch backup) |
| `enrich-core-map-routes.js` | Adds `R-14` and backfills verified stops into `karachi-bus-map.json` |
| `deloop-core-map.js` | Strips turnaround loops from core routes in `karachi-bus-map.json` |
| `build-all-extended-routes.js` | Builds all 53 main-road OSRM routes in `karachi-bus-map-extended.json` |
| `build-extended-map-batch.js` | Earlier batch-oriented extended route builder (retained with cache) |
| `apply-verified-stop-fixes.js` | Applies verified stop coordinate fixes across core, extended, and nearest-stops JSONs |
| `geocode-stops.js`, `build-coordinate-review.js`, `import-manual-csv.js` | Stop geocoding and manual coordinate review tooling |
| `link-related-stops.js`, `analyze-connectivity.js` | Walking-transfer graph linking and connectivity audit |
| `patch-jumped-corridor-stops.js`, `merge-named-to-coach.js`, `merge-shan-chamra-stop.js`, `update-d11-route.js`, `update-marwat-route.js` | Route and stop dataset maintenance utilities |

### Frontend (`client/`)
| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server (Turbopack) |
| `npm run build` | Build production bundle (static/SSG + dynamic routes + manifest) |
| `npm start` | Start Next.js production server (serves `/sw.js` for PWA testing) |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest suite (`vitest run`) |

---

## API Reference

### Express Transit API (`server/`, Base URL: `http://localhost:5000/api/v1`)

| Method | Endpoint | Cache Header | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | None | Service & database health check |
| `GET` | `/api/v1/categories` | `s-maxage=3600, stale-while-revalidate=86400` | List transit categories (`?lang=en\|ur`, 60s memory cache) |
| `GET` | `/api/v1/routes` | `s-maxage=3600, stale-while-revalidate=86400` | List routes (`category`, `minFare`, `maxFare`, `womenOnly`, `sort=code\|fare\|stops`, `page`, `limit`, natural numeric sort, 60s memory cache) |
| `GET` | `/api/v1/routes/:slug` | `s-maxage=3600, stale-while-revalidate=86400` | Full route details and ordered stops by slug |
| `GET` | `/api/v1/routes/:slug/community-summary` | `max-age=60, s-maxage=300, stale-while-revalidate=1800` | Read-only approved community report aggregate (no notes, no `clientDayKey`) |
| `GET` | `/api/v1/stops` | `s-maxage=3600, stale-while-revalidate=86400` | List active stops (`?lang=en\|ur`, 60s memory cache) |
| `GET` | `/api/v1/stops/autocomplete` | `s-maxage=3600, stale-while-revalidate=86400` | Stop autocomplete (`q` >= 2 chars, `limit`, `lang=en\|ur`) |
| `GET` | `/api/v1/stops/:slug` | `s-maxage=3600, stale-while-revalidate=86400` | Stop details and naturally sorted routes passing through (`?lang=en\|ur`) |
| `GET` | `/api/v1/plan` | None | Direct & multi-bus journey planner (`from`, `to`, `womenOnly`, `sort=fare\|stops`, `maxTransfers=0..2`, `includeTransfers=1`) |
| `POST` | `/api/v1/parse-query` | None | Natural-language query parser (`query` 2–200 chars, optional `lang=en\|ur`, rate limited by `PARSE_QUERY_RATE_LIMIT_PER_MIN`, optional Gemini `{from, to}` fallback with 5s timeout & DB validation) |
| `GET` | `/api/v1/search` | None | Global search across stops, routes, and categories (`q`, `lang=en\|ur`) |

Legacy endpoints preserved on `/api`: `GET /api/health`, `GET /api/routes`, `GET /api/routes/:slug`.

#### Multi-Bus Journey Planner (`GET /api/v1/plan`)
When `results` (direct buses) is empty — or when `includeTransfers=1` is passed — the planner runs a lazy-cached in-memory **route-based BFS** (`server/src/services/journeyPlanner.js`, rebuilt every 6 hours via `graphCache.js`) to return up to 5 multi-bus options with up to `maxTransfers` (0–2, default 2).
- Respects `isBidirectional`, avoids reusing routes or revisiting stops, and restricts to pink routes when `womenOnly=true` (flagging pink legs when `false`).
- Allows at most 1 walking leg between stops connected in `relatedStopIds`.
- Ranks by fewest buses, fewest walks, fewest total stops, then lowest `fare.min`, deduplicating by route sequence.
- Returns `journeys` (`buses`, `transfers`, `totalStops`, estimated `fare`, `legs` (`bus` | `walk`), `transferPoints` with `verifyLocation`) and `reason: "no_connection_found"` when unreachable.

### Next.js Route Handlers (`client/`)

All three handlers run on the Node.js runtime with `force-dynamic`, strict Zod validation, honeypot (`hp`), minimum submit time (`elapsedMs >= 1200`), and never cache `POST` responses:

- **`POST /api/waitlist`**: 2 KB body limit, same-origin check, email (max 254) + `locale`, in-memory limit (5 req/min/IP; IP never stored), optional Turnstile, calls only `insertOne` on `launch_subscribers` (duplicate `11000` returns identical `200 {"ok":true}` without re-sending email), sends bilingual EN/UR confirmation email via SMTP when configured.
- **`POST /api/route-reports`**: 2 KB body limit, `type: 'running' | 'route_changed' | 'fare_paid'`, optional `farePaid` (`10–500 PKR`), optional `note` (max `200 chars`, private), shared-IP-friendly limit (`60 req/min/IP`), optional Turnstile, inserts with hashed `clientDayKey` (one report per route/type/browser/day). Stores no IP, location, or User-Agent.
- **`POST /api/contact`**: 8 KB body limit, same-origin check, `topic`, `name`, `email`, optional `routeRef`, `message`, `locale`, in-memory limit (3 req/min/IP), delivers via SMTP to `CONTACT_TO_EMAIL`.

---

## Testing

### Client — Vitest (`cd client && npm test`)
**11 test files, 105 tests** (all verified passing):
- `src/tests/lib/journeyMapData.test.ts`
- `src/tests/lib/planFilter.test.ts`
- `src/tests/lib/routeMapSlice.test.ts`
- `src/tests/lib/contact/handler.test.ts`
- `src/tests/lib/routeReports/handler.test.ts`
- `src/tests/lib/waitlist/handler.test.ts`
- `src/tests/utils/communityReportDisplay.test.ts`
- `src/tests/utils/landmarks.test.ts`
- `src/tests/utils/naturalQueryParser.test.ts`
- `src/tests/utils/nearestStops.test.ts`
- `src/tests/utils/shareJourney.test.ts`

### Server — Jest (`cd server && npm test`)
**5 unit test files** under `server/tests/unit/`:
- `communitySummary.test.js`
- `geocodeQuality.test.js`
- `graphCache.test.js`
- `journeyPlanner.test.js`
- `parseQuery.test.js`

---

## Documentation

Product, architecture, and schema specifications live in [`docs/`](docs/README.md):
- [PRD](docs/PRD.md)
- [TRD](docs/TRD.md)
- [Backend Schema](docs/BACKEND_SCHEMA.md)
- [App Flow](docs/APP_FLOW.md)
- [UI/UX Brief](docs/UI_UX_BRIEF.md)
- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md)

---

## Known Data Limitations & Operational Notes

- **Approximate extended corridors**: The 53 routes in `karachi-bus-map-extended.json` (`mini_bus`, `coach`, `other`) carry `approximate: true` — they are generated via OSRM main-road routing between trusted stops because no official KML/GPX tracks exist for those fleets. Notable edge cases: `A-3` uses a short Lyari Expressway span, `W-55` has a `1.78×` road/straight ratio, and `51 (Thatta)` starts near Quaidabad (no verified Thatta City coordinate).
- **New SMTA stops pending GPS & Urdu names**: The 5 newly added SMTA stops (`Model Colony Pathak`, `Cantt Bazar`, `Kathore`, `89 Chowrangi`, `Moach Goth`) are active in the database without verified GPS coordinates or Urdu labels yet.
- **Landmarks pending verification**: 13 of 33 entries in `client/src/data/landmarks.ts` are verified and visible; the remaining 20 stay `verified: false` until reviewed.
- **Community reports Atlas readiness**: Run `ensure-route-reports-index.js --apply` and create the `route_reports_insert_only` Atlas user before enabling `ROUTE_REPORTS_MONGO_URI` in production.
- **Static fallback stat**: `networkStatsFallback.mappedStops` in `client/src/lib/site.ts` is `616` (used only if live API stats fail); the live database currently holds `621` stops.
- **Pre-existing lint notice**: `Header.tsx` and `PlannerClient.tsx` carry pre-existing `react-hooks/set-state-in-effect` warnings/errors in ESLint; newly added split-map components (`JourneySplitLayout.tsx`, `JourneyRouteMap.tsx`, `RouteStopsDropdown.tsx`) pass ESLint cleanly.

---

## Disclaimer
Route details, stop mappings, geometries, and fares are compiled for public information and may change. Always confirm with the conductor or operator.

## License
ISC

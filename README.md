# Manzil (منزل) — Karachi Bus & Public Transit Guide

A modern, bilingual (**English & اردو / RTL**) web application and REST API for exploring Karachi's public transport network — covering Peoples Bus Service (Red Bus), Electric Buses (EV), Pink Bus (Women-only), Green & Orange Line BRT, Double Decker Bus (`DD01`), Mini Buses, Coaches, and Named Fleets.

---

## Highlights & Features

- **Editorial Bilingual UI (English & اردو / RTL)**: Built with `Cabinet Grotesk`, `Plus Jakarta Sans`, `Manrope`, and `JetBrains Mono` for English alongside clean modern **`Noto Sans Arabic`** for Urdu with full RTL layout support, floating frosted-glass pill navbar, dark glowing desktop banners, and lean mobile-first layouts across every page.
- **Homepage (`/`)**:
  - Full-screen responsive **Video Hero** (`HeroVideo` with LCP poster, deferred looping background video, portrait mobile focal framing, readability scrim, 1×2 mobile CTA grid, and desktop corridor spotlight ticker for `R-1`, `EV-1`, `Pink-1`, `Green Line BRT`).
  - Quick From/To Trip Planner teaser and live network metrics strip (`Active Routes`, `Mapped Stops`, `Bus Services`).
  - Continuous infinite-loop **Karachi Bus Fleets & Services** carousel (`Red Bus`, `EV Bus`, `Pink Bus`, `BRT`, `Double Decker`, `Mini Bus`, `Bedford`) and dual-row infinite citywide stops marquee.
  - **Functional Android App Launch Alert ("Notify me") Form**: Backed by a dedicated insert-only Next.js route handler (`POST /api/waitlist`) with MongoDB Atlas storage, bot/abuse protection, optional Cloudflare Turnstile verification, and bilingual EN/UR confirmation emails via generic SMTP (`nodemailer`).
- **Trip Planner (`/plan`, `/plan/journey`)**:
  - Direct and multi-bus transfer journey planner with alias-aware bilingual stop autocomplete, origin/destination swap, Pink Bus women-only filter, recent searches, and sorting by stops or fare.
- **Dedicated Interactive Karachi Transit Map (`/map`)**:
  - Powered by **Leaflet + OpenStreetMap** (with optional **Google Maps JS API** mode via `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`) featuring **23 road-snapped bus routes** across 5 fleets (`Red Bus`, `EV Bus`, `Pink Bus`, `Green & Orange Line BRT`, `Double Decker DD01`), sourced from Think Transportation Karachi KML & OpenStreetMap/OSRM geometry.
  - Fleet filter pills (with a mobile right-side scroll arrow button), balanced zero-overlap route badges, click-to-inspect stop markers & route sheet, isolated stacking context, and Reset Map control.
- **Interactive Fares Guide (`/fares`)**:
  - **Commute Budget & Savings Calculator** with live animated PKR estimates (daily, weekly, monthly, yearly), fleet selector, trip distance tiers, weekly days slider, transfer toggle, and ride-hailing/rickshaw savings comparison.
  - **Live Point-to-Point Route Fare Lookup** rendering digital boarding-pass fare tickets.
  - **Fleet Fare Matrix Explorer** (Cards & Spectrum Table views), Karachi ticketing guide, and expandable FAQ accordion, tailored with a compact mobile layout.
- **Bus Routes Directory & Timelines (`/routes`, `/routes/[slug]`)**:
  - Color-coded fleet filters, max-fare and women-only filters, **natural numeric route sorting** (`R-1 → R-2 → … → R-10 → R-14`, `EV-1 → EV-5`), numbered stop timelines with journey-segment slicing, and compact mobile headers.
- **Areas & Stops Hub Explorer (`/areas`, `/areas/[slug]`)**:
  - Top Connected Karachi Transit Hubs showcase, instant stop search, `A–Z` quick-jump pills, `Most Connected` sort, and stop detail pages listing all connecting buses.
- **Redesigned Saved Buses & Trips (`/saved`)**:
  - Browser-local bookmarks with zero login required, All/Routes/Trips filter tabs with live counts, saved dates, 2-tap Clear All, offline-safe route checks, and responsive mobile/desktop layouts.
- **Editorial About, Contact, Privacy & Disclaimer Pages (`/about`, `/contact`, `/privacy`, `/disclaimer`)**:
  - Mission bento grid, Founder Spotlight (**Muhammad Umair Akram**), interactive Contact & Route Correction form, bilingual FAQ, Route Disclaimer, and transparent Privacy Policy documenting local storage and the Android launch alert form.
  - JSON-LD structured data, dynamic `sitemap.xml`, and `robots.txt`.

---

## Tech Stack

- **Frontend (`client/`)**: Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, `next-intl`, `lucide-react`, `leaflet` (plus optional Google Maps JS API), `mongodb` (insert-only waitlist route), `zod`, `nodemailer`, `vitest`
- **Backend (`server/`)**: Node.js, Express.js, Mongoose & MongoDB native driver, Zod, Helmet, CORS, Compression, Express Rate Limit (`trust proxy` enabled), Pino HTTP, in-memory response caching, Jest
- **Database**: MongoDB Atlas (`manzil_db`)
- **Map & Transit Data**: OpenStreetMap contributors, Think Transportation Karachi KML, OSRM road geometry

---

## Project Structure

```text
Manzil - Website/
├── client/                          # Next.js 16 bilingual frontend & waitlist API route
│   ├── public/
│   │   ├── assets/                  # Karachi bus illustrations, hero video & founder portrait
│   │   └── videos/                  # Hero LCP poster image
│   └── src/
│       ├── app/
│       │   ├── api/waitlist/        # Insert-only POST /api/waitlist route handler
│       │   └── [locale]/            # Localized App Router pages (home, plan, routes, map, areas, fares, saved, about, contact, privacy, disclaimer)
│       ├── components/              # Feature UI modules (home, plan + KarachiBusMap, routes, areas, fares, saved, contact, layout, search, ui)
│       ├── data/                    # Verified road-snapped Karachi bus map dataset (karachi-bus-map.json)
│       ├── i18n/                    # next-intl routing & request config
│       ├── lib/
│       │   ├── waitlist/            # Insert-only Mongo/memory store, handler, SMTP mailer & Vitest tests
│       │   └── ...                  # Resilient API client, saved bookmarks, site config
│       ├── messages/                # en.json & ur.json translations
│       ├── types/                   # TypeScript transit interfaces
│       └── utils/                   # Fuzzy search & route slicing utilities
├── server/                          # Express REST API (read-only transit API) & admin scripts
│   ├── src/
│   │   ├── controllers/             # Cached v1 handlers with natural numeric route collation
│   │   ├── middleware/              # In-memory cache, error handler, rate limiter
│   │   ├── models/                  # Mongoose schemas (Route, Stop, Category, BusRoute)
│   │   ├── routes/                  # /api/v1 router
│   │   ├── services/                # BFS multi-bus journey planner & graph cache
│   │   └── utils/                   # Normalization, slugify & keepAlive helpers
│   └── scripts/                     # DB backup, validation, geocoding, migration, indexing & waitlist admin scripts
└── docs/                            # PRD, TRD, backend schema, app flow & UI/UX specs
```

---

## Getting Started

### 1. Clone the repository
```bash
git clone https://github.com/imumairakram/Manzil-Transit-Web.git
cd Manzil-Transit-Web
```

### 2. Install dependencies
Install dependencies separately for the backend and frontend:
```bash
# Backend
cd server
npm install

# Frontend
cd ../client
npm install
```

### 3. Configure environment variables

**Backend (`server/.env`)** — see `server/.env.example`:
```env
PORT=5000
MONGO_URI=mongodb+srv://<admin_user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
DB_NAME=manzil_db
COLLECTION_NAME=bus_routes
# Optional:
# CORS_ORIGIN=http://localhost:3000
# RATE_LIMIT_PER_MIN=300
```

**Frontend (`client/.env.local`)** — see `client/.env.example`:
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api/v1
NEXT_PUBLIC_SITE_URL=http://localhost:3000
# Optional: Google Maps JS API key to switch KarachiBusMap from OpenStreetMap to Google Maps
# NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=

# Android launch alert waitlist (server-only, never NEXT_PUBLIC_)
WAITLIST_MONGO_URI=mongodb+srv://<waitlist_insert_only_user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
WAITLIST_DB_NAME=manzil_db
WAITLIST_COLLECTION=launch_subscribers
# Local dev only without Atlas (throws if set to "memory" when NODE_ENV=production)
# WAITLIST_STORE=memory
# Optional Cloudflare Turnstile secret key (verification skipped when unset)
# TURNSTILE_SECRET_KEY=

# Optional generic SMTP settings for waitlist confirmation emails (skipped when unset)
# SMTP_HOST=smtp-relay.brevo.com
# SMTP_PORT=587
# SMTP_SECURE=false
# SMTP_USER=
# SMTP_PASS=
# SMTP_FROM="Manzil Transit <your-verified-sender@yourdomain.com>"
# SMTP_REPLY_TO=transitmanzil@gmail.com
```

### 4. Prepare the Waitlist Collection & Indexes (One-time Admin Step)
The waitlist route handler connects as a dedicated **insert-only** MongoDB Atlas user (`waitlist_insert_only`: `insert` privilege on `manzil_db.launch_subscribers` only). Before enabling Atlas writes, run the local admin script using your admin `MONGO_URI` in `server/.env`:
```bash
node server/scripts/ensure-waitlist-index.js          # dry-run preview (default)
node server/scripts/ensure-waitlist-index.js --apply  # creates collection + unique emailNormalized & createdAt indexes
```

### 5. Run the application
Start both the API server and the Next.js frontend in separate terminals:

```bash
# Terminal 1 — Backend API (http://localhost:5000)
cd server
npm run dev
```

```bash
# Terminal 2 — Frontend App (http://localhost:3000)
cd client
npm run dev
```

Visit `http://localhost:3000` (English) or `http://localhost:3000/ur` (Urdu).

---

## Scripts

### Backend (`server/`)
| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Express API server with `nodemon` auto-reload |
| `npm start` | Start Express API server in production mode |
| `npm run db:backup` | Backup transit database data |
| `npm run db:validate` | Validate route/stop dataset |
| `npm run db:migrate` | Run schema migration |
| `npm run db:indexes` | Ensure transit MongoDB indexes |
| `npm test` | Run Jest test suite |

### Waitlist Admin Scripts (Run Locally from Repo Root or `server/`)
These scripts use `MONGO_URI` from `server/.env` and are never imported by the API, Render, or Vercel. Connection logs show only the MongoDB host (never credentials).

| Command | Description |
| :--- | :--- |
| `node server/scripts/ensure-waitlist-index.js` | Dry-run preview of collection & index creation (`--apply` executes) |
| `node server/scripts/export-subscribers.js` | Export deduplicated CSV (`email,locale,createdAt`) to gitignored `server/backups/launch_subscribers_<date>.csv` |
| `node server/scripts/delete-subscriber.js <email>` | Show matching document count and require typed `DELETE` confirmation before removing one email |

### Frontend (`client/`)
| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle |
| `npm start` | Start Next.js production server |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest unit test suite (waitlist handler, insert-only fake store & mailer tests) |

---

## API Reference

### Express Transit API (`server/`, Base URL: `http://localhost:5000/api/v1`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Service & database health check |
| `GET` | `/api/v1/categories` | List all transit categories (`?lang=en\|ur`, 60s cache) |
| `GET` | `/api/v1/routes` | List routes (`category`, `minFare`, `maxFare`, `womenOnly`, `sort=code\|fare\|stops`, `page`, `limit`, natural numeric ordering, 60s cache) |
| `GET` | `/api/v1/routes/:slug` | Full route details by slug |
| `GET` | `/api/v1/stops` | List all active stops (`?lang=en\|ur`, 60s cache) |
| `GET` | `/api/v1/stops/autocomplete` | Stop autocomplete (`q` >= 2 chars, `limit`, `lang=en\|ur`) |
| `GET` | `/api/v1/stops/:slug` | Stop details and naturally sorted routes passing through (`?lang=en\|ur`) |
| `GET` | `/api/v1/plan` | Journey planner (`from`, `to`, `womenOnly`, `sort=fare\|stops`, `maxTransfers=0..2`, `includeTransfers=1`) |
| `GET` | `/api/v1/search` | Global search across stops, routes, and categories (`q`, `lang=en\|ur`) |

Legacy endpoints preserved on `/api`: `GET /api/health`, `GET /api/routes`, `GET /api/routes/:slug`.

#### Multi-Bus Journey Planner (`GET /api/v1/plan`)
When `results` (direct buses) is empty—or when `includeTransfers=1` is passed—the planner runs a lazy-cached in-memory **route-based BFS** (`server/src/services/journeyPlanner.js`, rebuilt every 6 hours) to find up to 5 multi-bus options with up to `maxTransfers` (0–2, default 2).
- **Direction & loops**: Respects `isBidirectional`, never reuses a route or revisits a stop, and filters to pink routes when `womenOnly=true` (flagging pink legs when `false`).
- **Walking transfers**: Allows at most 1 walking leg between stops listed in `relatedStopIds`.
- **Ranking & deduplication**: Ranks by fewest buses, fewest walks, fewest total stops, then lowest `fare.min`; keeps the best option per route sequence.
- **Response fields**: `journeys` (`buses`, `transfers`, `totalStops`, estimated `fare`, `legs` (`bus` | `walk`), `transferPoints` with `verifyLocation` for generic high-traffic stops) and `reason: "no_connection_found"` when unreachable.

### Next.js Waitlist Route Handler (`client/`, `POST /api/waitlist`)
- **Runtime**: Node.js (`force-dynamic`, `POST` only, `Cache-Control: no-store`).
- **Security & Validation**: 2 KB payload limit (`413`), same-origin check (`403`), Zod validation (`email` max 254, `locale: 'en' | 'ur'`, empty honeypot `hp`, `elapsedMs >= 1200`), best-effort in-memory per-IP rate limit (5 req/min; IP never persisted or logged), and optional Cloudflare Turnstile verification when `TURNSTILE_SECRET_KEY` is set.
- **Insert-Only Storage & Confirmation Email**: Calls only `insertOne` on `launch_subscribers` (no IP or User-Agent stored). Duplicate `11000` inserts return the same `200 {"ok":true}` response without re-sending email; newly registered users receive a bilingual EN/UR confirmation email when `SMTP_*` variables are configured.

---

## Documentation

Additional design and technical specifications live in `docs/`:
- [PRD](docs/PRD.md)
- [TRD](docs/TRD.md)
- [Backend Schema](docs/BACKEND_SCHEMA.md)
- [App Flow](docs/APP_FLOW.md)
- [UI/UX Brief](docs/UI_UX_BRIEF.md)

---

## License
ISC

# Manzil (منزل) — Karachi Bus & Public Transit Guide

A bilingual (English & Urdu) web application and REST API for exploring Karachi's public transit network, including Peoples Bus Service (Red Bus), EV Buses, Pink Bus (Women-only), BRT (Green Line), Double Decker, Mini Buses, Coaches, and Named Fleets.

---

## Features

- **Bilingual UI (English & Urdu / RTL)**: Full localization via `next-intl` with Inter, Noto Nastaliq Urdu, and Noto Naskh Arabic typography.
- **Trip Planner (`/plan`)**: Find direct bus routes between any two stops in Karachi, with stop autocomplete, origin/destination swap, women-only filter, and sorting by stop count or fare.
- **Route Explorer (`/routes`, `/routes/[slug]`, `/categories/[key]`)**: Browse and filter transit routes by category, fare range, and women-only service, with complete sequenced stop lists.
- **Areas & Stops Directory (`/areas`, `/areas/[slug]`)**: Explore Karachi stops and view all bus routes passing through each stop.
- **Global Search & Autocomplete**: Real-time search across stops, route codes, and transit categories.
- **Saved Buses (`/saved`)**: Bookmark favorite routes in browser storage for quick access.
- **Fares, Info & SEO**: Dedicated `/fares`, `/about`, `/contact`, `/privacy`, and `/disclaimer` pages, along with dynamic `sitemap.xml` and `robots.txt`.

---

## Tech Stack

- **Frontend (`client/`)**: Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, `next-intl`, `lucide-react`
- **Backend (`server/`)**: Node.js, Express.js, Mongoose & MongoDB native driver, Zod, Helmet, CORS, Compression, Express Rate Limit, Pino HTTP
- **Database**: MongoDB Atlas (`manzil_db`)

---

## Project Structure

```text
Manzil - Website/
├── client/          # Next.js 16 bilingual frontend application
│   └── src/
│       ├── app/         # Localized App Router pages ([locale]/...)
│       ├── components/  # UI, layout, search, planner, routes, areas, saved
│       ├── i18n/        # next-intl routing & request config
│       ├── lib/         # API client, saved routes, site helpers
│       ├── messages/    # en.json & ur.json translations
│       └── types/       # TypeScript transit types
├── server/          # Express REST API & database scripts
│   ├── src/
│   │   ├── controllers/ # Route handlers for v1 endpoints
│   │   ├── middleware/  # Cache, error handler, rate limiter
│   │   ├── models/      # Mongoose schemas (Route, Stop, Category, BusRoute)
│   │   ├── routes/      # /api/v1 router
│   │   ├── services/    # Journey planner logic
│   │   └── utils/       # Normalization & slugify helpers
│   └── scripts/         # DB backup, validation, migration & indexing scripts
└── docs/            # PRD, TRD, backend schema, app flow & UI/UX specs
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

**Backend (`server/.env`)** — refer to `server/.env.example`:
```env
PORT=5000
MONGO_URI=your_mongodb_atlas_connection_string
DB_NAME=manzil_db
COLLECTION_NAME=bus_routes
# Optional:
# CORS_ORIGIN=http://localhost:3000
```

**Frontend (`client/.env.local`)** — refer to `client/.env.example`:
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api/v1
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

### 4. Run the application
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
| `npm run dev` | Start API server with `nodemon` auto-reload |
| `npm start` | Start API server in production mode |
| `npm run db:backup` | Backup database data |
| `npm run db:validate` | Validate route/stop dataset |
| `npm run db:migrate` | Run schema migration |
| `npm run db:indexes` | Ensure MongoDB indexes |
| `npm test` | Run Jest test suite |

### Frontend (`client/`)
| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle |
| `npm start` | Start Next.js production server |
| `npm run lint` | Run ESLint |

---

## API v1 Reference

Base URL: `http://localhost:5000/api/v1`

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Service & database health check |
| `GET` | `/api/v1/categories` | List all transit categories (`?lang=en\|ur`) |
| `GET` | `/api/v1/routes` | List routes (`category`, `minFare`, `maxFare`, `womenOnly`, `sort=code\|fare\|stops`, `page`, `limit`) |
| `GET` | `/api/v1/routes/:slug` | Full route details by slug |
| `GET` | `/api/v1/stops` | List all active stops (`?lang=en\|ur`) |
| `GET` | `/api/v1/stops/autocomplete` | Stop autocomplete (`q` >= 2 chars, `limit`, `lang=en\|ur`) |
| `GET` | `/api/v1/stops/:slug` | Stop details and all routes passing through (`?lang=en\|ur`) |
| `GET` | `/api/v1/plan` | Journey planner (`from`, `to`, `womenOnly`, `sort=fare\|stops`, `maxTransfers=0..2`, `includeTransfers=1`) |
| `GET` | `/api/v1/search` | Global search across stops, routes, and categories (`q`, `lang=en\|ur`) |

Legacy endpoints preserved on `/api`: `GET /api/health`, `GET /api/routes`, `GET /api/routes/:slug`.

### Multi-Bus Journey Planner (`GET /api/v1/plan`)
When `results` (direct buses) is empty—or when `includeTransfers=1` is passed—the planner runs a lazy-cached in-memory **route-based BFS** (`server/src/services/journeyPlanner.js`, rebuilt every 6 hours) to find up to 5 multi-bus options with up to `maxTransfers` (0–2, default 2).
- **Direction & loops**: Respects `isBidirectional`, never reuses a route or revisits a stop, and filters to pink routes when `womenOnly=true` (flagging pink legs when `false`).
- **Walking transfers**: Allows at most 1 walking leg between stops listed in `relatedStopIds`.
- **Ranking & deduplication**: Ranks by fewest buses, fewest walks, fewest total stops, then lowest `fare.min`; keeps the best option per route sequence.
- **New response fields**: `journeys` (`buses`, `transfers`, `totalStops`, estimated `fare`, `legs` (`bus` | `walk`), `transferPoints` with `verifyLocation` for generic high-traffic stops) and `reason: "no_connection_found"` when unreachable.

### Curl Examples
```bash
# 1. Plan a journey
curl "http://localhost:5000/api/v1/plan?from=NIPA%20Chorangi&to=Tower"

# 2. Autocomplete stops
curl "http://localhost:5000/api/v1/stops/autocomplete?q=nip&limit=8&lang=en"

# 3. Filter women-only routes
curl "http://localhost:5000/api/v1/routes?womenOnly=true&sort=fare"
```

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

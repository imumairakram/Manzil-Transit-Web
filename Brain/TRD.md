# Manzil (منزل) — Technical Requirements Document (TRD)

| | |
| :--- | :--- |
| **Version** | 1.0 (Draft) |
| **Related docs** | PRD.md, BACKEND_SCHEMA.md, IMPLEMENTATION_PLAN.md |

---

## 1. Architecture Overview

Manzil follows a modern **decoupled Client–Server architecture** on cloud infrastructure.

```
┌─────────────────────┐   HTTPS/JSON   ┌──────────────────────┐   MongoDB driver   ┌────────────────────┐
│  Next.js Frontend   │ ─────────────► │  Express.js REST API │ ─────────────────► │   MongoDB Atlas    │
│  (SSR/SSG/ISR)      │ ◄───────────── │  (Node.js service)   │ ◄───────────────── │  (bus_routes, …)   │
│  Vercel             │                │  Render / Railway    │                    │  M0/M10 cluster    │
└─────────────────────┘                └──────────────────────┘                    └────────────────────┘
        ▲                                        ▲
        │ CDN cache                              │ In-memory / HTTP cache headers
     Browser (localStorage: saved buses, language)
```

---

## 2. Layers

### 2.1 Frontend Layer — Next.js (React)
- **Framework:** Next.js (App Router), React, TypeScript (recommended).
- **Rendering strategy**

| Page | Strategy | Reason |
| :--- | :--- | :--- |
| `/` Home | SSG + ISR | Static, fast, SEO |
| `/routes` | ISR (revalidate 1 h) | Large list, rarely changes |
| `/routes/[slug]` | SSG (`generateStaticParams`) + ISR | One SEO page per route |
| `/categories/[key]` | SSG + ISR | Category landing pages |
| `/areas/[slug]` | SSG + ISR | Stop/area pages (SEO long-tail) |
| `/plan` | CSR (client fetch) with SSR shell | Dynamic From/To queries |
| `/saved` | CSR | Reads localStorage |

- **Styling:** Tailwind CSS (or CSS Modules) with design tokens (see UI_UX_BRIEF.md).
- **i18n:** `next-intl` (or equivalent) — locales `en`, `ur`; `dir="rtl"` for `ur`; locale prefix routing (`/ur/routes/r-1`).
- **Data fetching:** server components call the API; client components use SWR/React Query for autocomplete & planner.
- **SEO:** `generateMetadata`, canonical + `hreflang`, sitemap.xml, robots.txt, JSON-LD (`BusTrip`/`BreadcrumbList`).
- **Performance:** `next/font` (subset Urdu font), `next/image`, route-level code splitting, avoid heavy client libs.

### 2.2 Backend Layer — Node.js + Express.js
- Standalone REST API service, versioned under `/api/v1`.
- **Structure**
```
server/
  src/
    config/        # env, db connection
    models/        # Mongoose models (Route, Stop, Category)
    routes/        # express routers
    controllers/   # request handlers
    services/      # business logic (planner, search)
    middleware/    # error handler, rate limit, validation, cache
    utils/         # normalize(), slugify()
    app.js
    server.js
  scripts/         # seed, migrate, build-stops, ensure-indexes
```
- **Middleware:** `helmet`, `cors` (allow-list frontend origin), `compression`, `express-rate-limit`, `morgan`/`pino-http`, request validation (`zod` or `express-validator`), central error handler.
- **Caching:** `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400` for static-ish endpoints; small in-memory LRU for categories and stop list.

### 2.3 Database Layer — MongoDB Atlas
- Collections: `bus_routes`, `stops`, `categories` (details in BACKEND_SCHEMA.md).
- **Compound & multikey indexes** for high-speed stop searches and trip planning (e.g., `{ stopIds: 1, category: 1 }`, text/normalized-name indexes).
- Connection pooling via a single shared Mongoose connection; `maxPoolSize` tuned for hosting tier.
- IP allow-list restricted to the backend host; separate DB users for read-only API vs seed/admin scripts.

---

## 3. Non-Functional Requirements

| Area | Requirement |
| :--- | :--- |
| **Performance** | Autocomplete p95 < 200 ms; planner p95 < 400 ms; LCP < 2.5 s on 4G |
| **Scalability** | Read-heavy; horizontally scalable stateless API; CDN-cached pages |
| **Availability** | ≥ 99.5%; frontend still serves cached static pages if API is down |
| **Security** | HTTPS only, CORS allow-list, rate limiting, input validation, no secrets in repo, Mongo user least-privilege, NoSQL-injection protection (`express-mongo-sanitize`, strict types) |
| **Accessibility** | WCAG 2.1 AA; keyboard & screen-reader friendly; RTL support |
| **SEO** | SSR/SSG HTML for all content pages; sitemap; structured data |
| **Observability** | Structured logs, uptime monitor, error tracking (Sentry), Web Vitals |
| **Compatibility** | Last 2 versions of Chrome/Safari/Firefox/Samsung Internet; Android 8+ low-end devices |

---

## 4. Environment & Configuration

### Backend `.env`
```env
PORT=5000
NODE_ENV=production
MONGO_URI=...
DB_NAME=manzil_db
CORS_ORIGIN=https://manzil.example.com
RATE_LIMIT_PER_MIN=120
```
### Frontend `.env.local`
```env
NEXT_PUBLIC_API_BASE_URL=https://api.manzil.example.com/api/v1
NEXT_PUBLIC_SITE_URL=https://manzil.example.com
```
> Note: `COLLECTION_NAME` from the current README should be replaced by explicit model/collection names in code.

---

## 5. Deployment & CI/CD

| Component | Host | Notes |
| :--- | :--- | :--- |
| Frontend | Vercel | Preview deploys per PR; ISR on-demand revalidation |
| Backend | Render / Railway / Fly.io | Dockerfile or Node buildpack; health check `/health` |
| Database | MongoDB Atlas | Daily backups (M10+) or manual export on M0 |
| CI | GitHub Actions | lint → type-check → test → build on PR |

---

## 6. Testing Strategy

- **Unit:** planner logic (direction/order), normalization, slugify (Jest/Vitest).
- **API integration:** Supertest against a test DB/in-memory Mongo.
- **E2E:** Playwright — search → plan → open route; EN/UR toggle.
- **Data validation:** script that checks every route has ≥ 2 stops, no duplicate stop in a route unexpectedly, every stop maps to a `stops` doc.
- **Performance:** Lighthouse CI budget; `explain()` on key queries must show index usage (no COLLSCAN).

---

## 7. Technical Risks

| Risk | Mitigation |
| :--- | :--- |
| Inconsistent stop names in current DB | One-time normalization script → `stops` collection with aliases |
| Slow planner as data grows | Pre-computed `stopIds` array + multikey index; aggregation with `$indexOfArray` |
| Urdu rendering/RTL bugs | Dedicated RTL QA pass; logical CSS properties (`margin-inline-start`) |
| Free-tier cold starts on backend | Health pings, ISR/SSG to reduce runtime API dependence |

# Manzil (منزل) — Product Requirements Document (PRD)

| | |
| :--- | :--- |
| **Version** | 1.0 (Draft) |
| **Status** | Planning |
| **Product** | Manzil — Karachi Bus & Public Transit Guide |
| **Reference product** | RastaYaar (rastayaar.com) — used for benchmarking only |

---

## 1. Objective

Karachi has one of the largest informal and semi-formal public transport networks in South Asia, but there is no single reliable place to answer: *"Which bus goes from A to B, and how much will it cost?"*

**Manzil** is a mobile-first web app that lets anyone search Karachi's public transit (Red Bus, EV Bus, Pink Bus, BRT, Double Decker, Mini Buses, Coaches, Named Fleets) by area, route number, or journey, in **English and Urdu**.

### Goals
1. Let a user find a direct bus between two stops in **under 10 seconds**.
2. Cover **81+ routes** and **700+ stops** with consistent, searchable data.
3. Be fast on low-end phones and slow 3G/4G networks (Karachi's real-world conditions).
4. Be discoverable on Google for queries like "Karachi bus routes", "R-1 Red Bus stops", "W-11 route".

### Non-Goals (v1)
- Live bus tracking / real-time arrival times (no data source).
- Ticketing or payments.
- User accounts (saved routes live in the browser, as the reference site does).
- Multi-city support.

---

## 2. User Personas

### 2.1 Daily Commuter — *Imran, 34, office worker*
- Takes the same 1–2 buses every day; occasionally needs an alternative.
- **Needs:** fast lookup, saved routes, fare certainty, which bus is AC/Red Bus vs mini bus.
- **Pain:** asking conductors; outdated Facebook posts.

### 2.2 Student — *Ayesha, 20, university student*
- Budget-conscious; travels between home and campus (e.g., NED, IoBM, KU). Prefers Pink Bus (women-only).
- **Needs:** lowest fare option, women-only filter, Urdu UI, campus names that match local usage.
- **Pain:** unsure about stop names and safe boarding options.

### 2.3 Tourist / Newcomer — *Daniel, 28, visiting or relocated*
- Doesn't know area names or bus numbering; may not read Urdu.
- **Needs:** landmark-based search (Tower, Saddar, Numaish), clear English UI, simple stop sequence to know where to get off.
- **Pain:** no map of the system; unclear bus categories.

---

## 3. User Stories

### Route Explorer
- As a commuter, I want to browse routes by category so I can see all Red Bus routes at once.
- As a student, I want to filter by fare range so I can choose the cheapest option.
- As a commuter, I want to filter by operating hours so I know if a bus runs early/late. *(Depends on data availability — see §7.)*
- As a user, I want to open a route and see its ordered stop list, fare bracket, and category.
- As a woman commuter, I want to filter women-only (Pink Bus) routes.

### Trip Planner
- As a user, I want to enter **From** and **To** and see all direct buses.
- As a user, I want results to show boarding stop, destination stop, number of stops between, and fare estimate.
- As a user, I want to swap From/To with one tap.
- As a user with no direct result, I want a clear "no direct bus" message with nearby suggestions. *(Transfers = v1.1.)*

### Search & Autocomplete
- As a user, I want autocomplete as I type a stop name, with matches for alternate spellings (e.g., "NIPA", "Nipa Chowrangi").
- As a user, I want to search by route code ("R-1", "W-11", "EV-3") and get the route directly.
- As a user, I want Urdu and English input to both work.

### Saved & Language
- As a commuter, I want to save a route/journey in my browser and reopen it later without an account.
- As a user, I want to toggle English/Urdu (RTL) at any time.

---

## 4. Core Feature Set (MoSCoW)

| Priority | Feature |
| :--- | :--- |
| **Must** | Route Explorer with category, fare filters |
| **Must** | Direct Trip Planner (From → To) |
| **Must** | Global search + autocomplete (stops, route codes, categories) |
| **Must** | Route detail page with ordered stops and fare |
| **Must** | Mobile-first responsive UI; English + Urdu (RTL) |
| **Must** | SEO: SSR/SSG pages for each route, category, and area |
| **Should** | Save Bus (localStorage) |
| **Should** | Operating-hours filter and display (if data available) |
| **Should** | Area pages (`/areas/saddar`) listing every route through that stop |
| **Could** | Trip planner sort: lowest fare / fewest stops |
| **Could** | Share route link (WhatsApp) |
| **Won't (v1)** | Live tracking, accounts, payments, 1+ transfer planning |

---

## 5. Key Modules

### 5.1 Interactive Route Explorer
- Category tabs/cards: Red Bus, EV Bus, Pink Bus, BRT (Green/Orange), Double Decker, Local (Mini/Coach), Other/Named Fleets.
- Filters: category, fare range (slider), operating hours (from/to), women-only toggle.
- Sort: route code, fare, number of stops.
- Route card: code, name, origin → destination, fare range, stop count, category badge.
- Route detail: ordered stop timeline, fare, hours, "Save Bus", "Plan from a stop here".

### 5.2 Direct Trip Planner
- Inputs: From, To (autocomplete), swap button, optional "Women-only" toggle.
- Logic: routes that contain both stops **with From before To** in the route's stop order (also checks the reverse direction if route is bidirectional).
- Output per result: route code/category, boarding stop, alighting stop, stops in between, fare estimate (min–max), "View full route".
- Empty state: no-direct-bus message + CTA to search by area.

### 5.3 Global Search & Autocomplete
- One search box (header + home hero).
- Searches: stop names (+ aliases/Urdu), route codes, category names.
- Debounced (200 ms), ≥2 characters, top 8 grouped results (Stops · Routes · Categories).
- Target: p95 API response < 200 ms for autocomplete.

### 5.4 Mobile-First UI (EN / اردو)
- Designed at 360 px width first; scales to tablet/desktop.
- Language toggle persisted; `dir="rtl"` for Urdu; Nastaliq-style Urdu font for headings/body.
- Touch targets ≥ 44 px; works well under 3G.

---

## 6. Success Metrics

| Metric | Target (3 months post-launch) |
| :--- | :--- |
| Trip planner completion rate (search → result viewed) | ≥ 70% |
| Median time-to-first-result | < 10 s |
| Largest Contentful Paint (mobile 4G) | < 2.5 s |
| Lighthouse (Perf / SEO / A11y) | ≥ 90 / 95 / 90 |
| Organic search sessions | Growing month-over-month |
| Urdu-mode usage share | Tracked (informs content investment) |

---

## 7. Assumptions, Risks & Open Questions

| # | Item | Notes |
| :--- | :--- | :--- |
| 1 | **Data accuracy** — fares/routes change | Show "Estimated" fares and a route-data disclaimer page. |
| 2 | **Operating hours data** may not exist in the current DB | If missing, hide the filter in v1 or add fields to DB first (Sprint 0). |
| 3 | **Stop-name inconsistency** (spellings, Urdu names, aliases) | Normalize into a `stops` collection with `aliases[]`. |
| 4 | Category count | Current README says 9 categories; reference site groups into 7. Finalize the taxonomy in Sprint 0. |
| 5 | Transfers | Out of scope for v1; schema should not block adding it later. |
| 6 | Legal | Public-information disclaimer; credit data sources/community contributions. |

---

## 8. Release Scope

- **v1.0 (MVP):** Explorer, Direct Planner, Search, Route/Category pages, EN/UR, SEO, Save Bus.
- **v1.1:** One-transfer journeys, area pages, share links, hours filter (if data ready).
- **v2.0:** Community corrections/feedback, map view, PWA/offline.

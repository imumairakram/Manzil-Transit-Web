# Manzil — Application Flow & Wireframes

---

## 1. Sitemap

```
/                         Home (hero search, categories, planner teaser)
├── /plan                 Trip Planner (From → To)
├── /routes               All routes (Explorer + filters)
│   └── /routes/[slug]    Route detail (e.g. /routes/r-1)
├── /categories/[key]     Category page (e.g. /categories/red_bus)
├── /areas                Areas / stops directory
│   └── /areas/[slug]     Area page (routes through a stop)
├── /fares                Fare guide
├── /saved                Saved buses (localStorage)
├── /about, /contact
└── /privacy, /disclaimer
```
All paths are available under `/ur/...` for Urdu (RTL).

---

## 2. Primary User Flows

### Flow A — Plan a Trip (core)
```
Home / Header ──► Plan Trip
   │
   ├─ Type "From" ──► autocomplete (stops + aliases)
   ├─ Type "To"   ──► autocomplete
   ├─ (optional) Women-only toggle / Swap
   └─ [Find buses]
         │
         ├─ Results found ──► list of direct routes
         │        └─ tap result ──► Route Detail (boarding/alighting highlighted)
         │                              └─ [Save Bus]
         └─ No results ──► "No direct bus" empty state
                  └─ Suggestions: browse area pages / try nearby stop
```

### Flow B — Explore Routes
```
Home ──► Browse routes / category card
   └─► /routes (or /categories/red_bus)
         ├─ Filter: category · fare range · hours · women-only
         ├─ Sort: code · fare · stops
         └─ tap Route Card ──► Route Detail ──► stop list ──► tap a stop ──► Area page
```

### Flow C — Global Search
```
Any page ──► Search box
   └─ type ≥ 2 chars ──► dropdown (Stops · Routes · Categories)
         ├─ Stop  ──► Area page (/areas/saddar)
         ├─ Route ──► Route detail (/routes/w-11)
         └─ Category ──► Category page
```

### Flow D — Save & Return
```
Route Detail / Planner result ──► [Save Bus] ──► saved in localStorage
Next visit ──► Header "Saved" ──► /saved ──► tap ──► re-validated against current data ──► Route/Planner result
```

### Flow E — Language
```
Header toggle [اردو / EN] ──► switch locale ──► same page in other locale
(dir = rtl for Urdu; preference stored in cookie/localStorage)
```

---

## 3. Screen Inventory & Wireframes (Mobile, 360 px)

### 3.1 Home
```
┌────────────────────────────┐
│ ☰  Manzil منزل       [اردو]│
├────────────────────────────┤
│  Find your bus.            │
│  Find your way.            │
│ ┌────────────────────────┐ │
│ │ 🔍 Search area or bus #│ │
│ └────────────────────────┘ │
│ Popular: [Saddar][Tower]…  │
│ ┌────────────────────────┐ │
│ │ From ▸                 │ │
│ │ To   ▸      [Find Bus] │ │
│ └────────────────────────┘ │
│ Stats: 81 routes·700 stops │
│ ── Service types ──        │
│ [Red Bus]  [EV Bus]        │
│ [Pink Bus] [BRT]           │
│ [Local]    [Double Decker] │
└────────────────────────────┘
```

### 3.2 Trip Planner
```
┌────────────────────────────┐
│ ← Plan a trip              │
│ From [ Malir Halt       ]  │
│            ⇅ swap          │
│ To   [ Tower            ]  │
│ [ ] Women-only  Sort: ▾    │
│ [        Find buses      ] │
├────────────────────────────┤
│ 2 direct buses found       │
│ ┌────────────────────────┐ │
│ │ [R-1] Red Bus          │ │
│ │ Malir Halt → Tower     │ │
│ │ 12 stops · Rs 80–120   │ │
│ │ [View route] [♡ Save]  │ │
│ └────────────────────────┘ │
└────────────────────────────┘
```

### 3.3 Routes Explorer
```
┌────────────────────────────┐
│ Routes (81)      [Filters] │
│ [All][Red][EV][Pink][BRT]… │
│ Fare: Rs 30 ──●────● 150   │
│ Hours: Open now ☐          │
├────────────────────────────┤
│ [R-1]  Model Colony→Tower  │
│ Red Bus · 24 stops · 80–120│
│ [W-11] …                   │
└────────────────────────────┘
```

### 3.4 Route Detail
```
┌────────────────────────────┐
│ ← R-1  [Red Bus]    [♡]    │
│ Model Colony → Tower       │
│ Fare Rs 80–120 · 06–22     │
│ ── Stops (24) ──           │
│ ● Model Colony             │
│ │                          │
│ ● Malir Halt   ← you board │
│ │                          │
│ ● Tower        ← you exit  │
│ [Plan trip using this route]│
└────────────────────────────┘
```

### 3.5 Area Page
```
┌────────────────────────────┐
│ ← Saddar (صدر)             │
│ 18 routes pass through     │
│ [R-1][W-11][EV-3] …        │
│ [Plan trip from Saddar]    │
└────────────────────────────┘
```

### 3.6 Saved Buses
```
┌────────────────────────────┐
│ Saved buses                │
│ • Malir Halt → Tower  [✕]  │
│ • R-1                 [✕]  │
│ Saved on this browser only │
└────────────────────────────┘
```

---

## 4. States to Design for Every Screen

| State | Behavior |
| :--- | :--- |
| Loading | Skeleton cards (no spinners blocking content) |
| Empty | Friendly message + next action |
| Error | Inline retry; keep user input |
| Offline / API down | Show cached static pages; planner shows "try again" |
| No autocomplete match | "No stop found — try another spelling" |
| RTL | Mirror layout, icons with direction (arrows), numbers stay LTR |

---

## 5. Navigation

- **Mobile:** top bar (logo, search icon, language) + bottom tab bar: Home · Plan · Routes · Saved.
- **Desktop:** top nav: Home · Plan Trip · Routes · Areas · Fares · About · Contact · [اردو].
- **Breadcrumbs** on route/area pages for SEO and orientation.

---

## 6. Key Interaction Rules

- Autocomplete opens after 2 characters, debounced 200 ms; arrow keys + Enter on desktop, large tap rows on mobile.
- Planner state is reflected in the URL (`/plan?from=malir-halt&to=tower`) for sharing and back-button support.
- Filters are URL query params (`/routes?category=red_bus&maxFare=120`).
- Fares always labeled **"Estimated"**.

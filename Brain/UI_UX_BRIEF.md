# Manzil — UI/UX Brief (Design System & Guidelines)

---

## 1. Design Principles

1. **Fast to answer** — the planner/search is always one tap away.
2. **Local & familiar** — Karachi's truck-art spirit, without clutter.
3. **Bilingual by default** — Urdu is a first-class layout, not a translation afterthought.
4. **Honest data** — fares and routes are *estimates*; make that visible but not scary.
5. **Light on bandwidth** — minimal images, system-friendly performance.

---

## 2. Brand & Color System

Colors map to transit categories so users recognize buses instantly.

| Token | Hex (proposed) | Use |
| :--- | :--- | :--- |
| `--color-primary` | `#0F766E` | Brand, primary buttons, links |
| `--color-primary-dark` | `#115E59` | Hover/pressed |
| `--color-accent` | `#F59E0B` | Highlights, truck-art accent |
| `--color-bg` | `#FAFAF7` | Page background |
| `--color-surface` | `#FFFFFF` | Cards |
| `--color-text` | `#1F2937` | Body text |
| `--color-muted` | `#6B7280` | Secondary text |
| `--color-border` | `#E5E7EB` | Dividers |
| `--color-success` / `--color-danger` | `#16A34A` / `#DC2626` | States |

### Category colors
| Category | Color | Badge |
| :--- | :--- | :--- |
| Red Bus | `#DC2626` | Red |
| EV Bus | `#16A34A` | Green |
| Pink Bus | `#EC4899` | Pink (women-only icon) |
| BRT Green Line | `#15803D` | Dark green |
| BRT Orange Line | `#EA580C` | Orange |
| Double Decker | `#2563EB` | Blue |
| Local / Mini / Coach | `#CA8A04` | Amber |
| Other / Named Fleets | `#64748B` | Slate |

> Never rely on color alone — every badge includes the category name/icon (accessibility).
> Provide a dark theme later (v1.1); design tokens should make this trivial.

---

## 3. Typography

| Language | Font | Notes |
| :--- | :--- | :--- |
| English | **Inter** (or Poppins for headings) | via `next/font`, `display: swap` |
| Urdu | **Noto Nastaliq Urdu** (headings/body) or **Noto Naskh Arabic** (compact UI text) | Nastaliq needs more line-height (≈1.9–2.1); use Naskh for dense lists/buttons |

Scale (mobile → desktop): `12 / 14 / 16 (body) / 18 / 22 / 28 / 36`.
Line-height: EN 1.5, UR 1.9+. Minimum body size 16 px (Urdu 17–18 px).

---

## 4. Layout, Spacing & Shape

- Grid: 4 px base unit; common spacing 8 / 12 / 16 / 24 / 32.
- Mobile first: single column at 360 px, 2 columns ≥ 640 px, 3 ≥ 1024 px; content max-width 1120 px.
- Radius: cards 16 px, inputs/buttons 12 px, badges full pill.
- Elevation: subtle shadow on cards only; avoid heavy shadows.
- Use **CSS logical properties** (`margin-inline-start`, `padding-inline`, `text-align: start`) so RTL works automatically.

---

## 5. Core Components

| Component | Spec |
| :--- | :--- |
| **Search bar** | 48–56 px tall, leading search icon, clear button, results dropdown with grouped headings |
| **Autocomplete item** | ≥ 48 px tap height, highlight matched text, shows route count |
| **Route card** | Code badge (category color) + name + origin→destination + fare chip + stop count |
| **Category card** | Icon, name (EN/UR), fare range, route count |
| **Fare chip** | "Est. Rs 80–120"; tooltip/note explains estimate |
| **Stop timeline** | Vertical line with dots; start/end emphasised; boarding/alighting highlighted in planner |
| **Filter panel** | Mobile: bottom sheet; desktop: sidebar. Chips + range slider |
| **Language toggle** | Header button, shows target language label (اردو / EN) |
| **Save button** | Heart/bookmark toggle with toast "Saved on this browser" |
| **Empty/Error states** | Illustration-light, one sentence + one action |
| **Skeletons** | For cards, lists, planner results |

Buttons: Primary (filled), Secondary (outlined), Ghost (text). Min height 44 px.

---

## 6. Urdu / RTL Guidelines

- Set `<html lang="ur" dir="rtl">` on `/ur/*`.
- Mirror layout; flip directional icons (arrows, chevrons, back). Don't flip logos, phone numbers, route codes.
- Route codes (R-1, W-11, EV-3) and numbers remain LTR; wrap with `<bdi>` or `dir="ltr"` to avoid bidi glitches.
- Provide Urdu names for categories, stops (`nameUr`), buttons and messages; fall back to English if missing and mark gently.
- Test search with Urdu keyboards and mixed-script input.
- Keep copy short; Urdu text expands vertically with Nastaliq.

---

## 7. Accessibility (WCAG 2.1 AA)

- Contrast ≥ 4.5:1 for text (check pink/amber badges carefully).
- Visible focus rings; full keyboard operation of search/autocomplete (ARIA combobox pattern).
- Labels for all inputs; `aria-live` region for planner results count.
- Touch targets ≥ 44×44 px.
- Respect `prefers-reduced-motion`.
- Alt text for meaningful images; decorative images `alt=""`.

---

## 8. Motion & Feedback

- 150–200 ms ease-out transitions; skeleton shimmer for loading.
- Subtle bus-icon animation only on Home hero (disable on reduced motion).
- Toasts for save/remove, errors inline near the field.

---

## 9. Content & Tone

- Plain, friendly, local: "Find your bus. Find your way."
- Always label fares **Estimated**; include footer disclaimer: *"Route details and fares may change. For public information only."*
- Use area names Karachi people actually say (NIPA, Numaish, Tower); show aliases.

---

## 10. Performance Budget (UI)

| Item | Budget |
| :--- | :--- |
| JS on first load (mobile) | < 170 KB gzipped |
| Hero image | < 100 KB (AVIF/WebP), or none |
| Fonts | Subset Latin + Urdu, ≤ 2 weights each |
| CLS | < 0.1 |
| LCP | < 2.5 s on 4G |

---

## 11. Deliverables for Design Phase

1. Figma file: tokens, components, 6 core screens × EN/UR × mobile/desktop.
2. Clickable prototype of the Planner flow.
3. Icon set for 8 categories.
4. Accessibility checklist sign-off before dev handoff.

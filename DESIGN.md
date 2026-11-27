# LifeLoop AI — Electric Sky Design System (`DESIGN.md`)

**Primary Reference:** Google Stitch Project `projects/2150089666890044509` ("LifeLoop AI - Design System") combined with the Electric Sky specification.

## 1. Visual Identity & Brand Motif
- **Theme:** *Electric Sky* — an icy-blue canvas paired with frosted glass white surfaces, deep-navy typography, and focused electric-cyan accents.
- **Signature Motif:** A subtle circular/infinity-loop line pattern behind hero and empty states, paired with the **lightning-bolt-in-a-loop** SVG emblem (`public/assets/lifeloop-mark.svg`).
- **Electric Accent Discipline:** Electric gradients (`135deg #378BEE → #55C8FF → #8BDFFF`) are reserved strictly for primary CTAs, active navigation states, key data visualizations, the AI assistant orb, and subtle 1px light-streak dividers.

## 2. Color Tokens

| Token | Light Mode | Dark Mode | Role |
|---|---|---|---|
| `--ll-bg` | `#F3F9FF` | `#001429` | Primary icy canvas |
| `--ll-bg-2` | `#EAF4FF` | `#001C37` | Secondary surface tint |
| `--ll-surface` | `rgba(255,255,255,0.88)` | `rgba(7,37,68,0.84)` | Frosted glass cards |
| `--ll-surface-elevated` | `#FFFFFF` | `#0A2C50` | Modals, inputs, popovers |
| `--ll-primary` | `#378BEE` | `#55C8FF` | Brand electric blue |
| `--ll-primary-accessible` | `#005CAD` | `#55C8FF` | WCAG AA text & primary fill |
| `--ll-electric` | `#55C8FF` | `#378BEE` | Highlights, glow halos |
| `--ll-accent` | `#8BDFFF` | `#8BDFFF` | Gradient endpoint & aura |
| `--ll-navy` | `#17324F` | `#EBF1FF` | Primary ink |
| `--ll-muted` | `#5A718B` | `#9CB6D6` | Secondary copy (AA contrast) |
| `--ll-border` | `#DCEAF8` | `#1D3E63` | 1px card & hairline borders |
| `--ll-success` | `#169C6F` | `#25B887` | Paid / completed states |
| `--ll-warning` | `#C9760B` | `#F5AF4B` | Medium priority / due soon |
| `--ll-danger` | `#D14353` | `#F07985` | High priority / overdue / delete |

## 3. Typography
- **Display & Headings:** `Plus Jakarta Sans` (`600`–`800`), tight tracking (`-0.025em` on hero/display).
- **Body & Controls:** `Inter` (`400`–`600`), crisp legibility on frosted surfaces.
- **Financial & Timestamps:** `Red Hat Mono` + `font-variant-numeric: tabular-nums`.

## 4. Layout, Glassmorphism & Radius
- **Card Radii:** `20px`–`26px` (`rounded-ll-lg` / `rounded-ll-xl`) for containers, `12px`–`14px` for inputs and buttons, `9999px` for status pills.
- **App Shell:** Collapsible desktop sidebar (`256px` expanded / `80px` collapsed), sticky frosted top bar (`search`, `Cmd/Ctrl+K`, notifications, profile menu), mobile bottom tab bar + slide-out drawer.
- **Dashboard:** Asymmetric Bento grid (`12-column` layout) with real computed metrics and animated SVG progress ring.

## 5. Motion & Accessibility
- All animations use GPU-friendly `transform` and `opacity` via Framer Motion + CSS keyframes.
- `MotionConfig reducedMotion="user"` and CSS `@media (prefers-reduced-motion: reduce)` disable drift/pulse/shimmer for motion-sensitive users.
- Interactive controls include explicit focus rings, `aria-label`s, keyboard shortcuts (`Cmd/Ctrl+K` command palette), and icon + text indicators alongside priority colors.

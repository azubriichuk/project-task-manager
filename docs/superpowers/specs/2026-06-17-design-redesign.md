# Design Redesign — Phase 1

**Date:** 2026-06-17
**Scope:** Visual overhaul of the existing Task Manager frontend. No new backend changes.

---

## Goal

Refresh the UI to feel polished and modern: black-and-white base with an indigo accent, Inter typography, dark/light theme toggle, and micro-animations throughout.

---

## Design Tokens

### Light Theme (`[data-theme="light"]`)
| Token | Value |
|---|---|
| `--bg` | `#ffffff` |
| `--bg-surface` | `#f5f5f7` |
| `--text` | `#0f0f0f` |
| `--text-muted` | `#6b6b6b` |
| `--accent` | `#6366f1` |
| `--accent-hover` | `#4f46e5` |
| `--border` | `#e5e5e5` |
| `--shadow` | `0 1px 3px rgba(0,0,0,0.1)` |

### Dark Theme (`[data-theme="dark"]`)
| Token | Value |
|---|---|
| `--bg` | `#0f0f0f` |
| `--bg-surface` | `#1a1a1a` |
| `--text` | `#f0f0f0` |
| `--text-muted` | `#888888` |
| `--accent` | `#818cf8` |
| `--accent-hover` | `#6366f1` |
| `--border` | `#2a2a2a` |
| `--shadow` | `0 1px 3px rgba(0,0,0,0.4)` |

All color properties transition with `transition: color 0.2s ease, background-color 0.2s ease, border-color 0.2s ease`.

---

## Typography

- **Font:** Inter (Google Fonts), weights 400 / 500 / 600
- **Headings:** 600 weight
- **Body:** 400 weight
- **Labels / badges:** 500 weight, uppercase tracking for status/priority

---

## Components

### Header
- App name/logo left-aligned
- Nav links + theme toggle button right-aligned
- Toggle renders ☀️ in dark mode, 🌙 in light mode, styled as a pill button
- Thin bottom border using `--border`

### Kanban Columns
- `border-radius: 12px`, background `--bg-surface`
- Column header: title + task count badge (e.g. `Todo · 3`) + `+` icon button
- Columns stretch full height of the board

### Task Cards
- Background `--bg`, border `1px solid --border`, `border-radius: 10px`
- Left border strip (3px) indicates priority: gray=low, indigo=medium, red=high
- Category shown as a pill badge with the category's own color
- Due date shown in footer; overdue dates shown in red
- **Hover:** `transform: translateY(-2px)` + stronger shadow — `200ms ease`

### Drag & Drop
- Dragging card: `opacity: 0.5`, `transform: rotate(2deg)`
- Drop target column: indigo left/bottom border highlight instead of generic background

### Modal
- Overlay: `backdrop-filter: blur(4px)`, semi-transparent dark/light backdrop
- Modal box: `border-radius: 16px`, `--bg-surface` background
- Open animation: `opacity 0→1` + `scale 0.95→1` in `200ms ease`
- Close animation: reverse

### Filters Bar
- Each `<select>` styled as a pill: `border-radius: 20px`, `--border` border
- Focus state: indigo border + subtle indigo glow (`box-shadow: 0 0 0 3px rgba(99,102,241,0.2)`)

### Buttons
- Primary: indigo background, white text, `border-radius: 8px`
- Hover: `translateY(-1px)` + `--accent-hover`
- Active: `translateY(0)`
- Danger (delete): red background

### Auth Pages (login / register)
- Centered card layout, max-width 400px
- Card: `--bg-surface`, `border-radius: 16px`, shadow
- Logo/title above the form
- Inputs: full-width, indigo focus border + glow

---

## Theme Toggle Logic

- On page load: read `localStorage.getItem('theme')`. Default to `'light'` if absent.
- Apply `document.documentElement.setAttribute('data-theme', theme)`.
- On toggle click: flip theme, persist to `localStorage`.
- All HTML pages share the same toggle script (`js/theme.js`) loaded before other scripts.

---

## Files Changed

| File | Change |
|---|---|
| `frontend/css/style.css` | Full rewrite using CSS variables |
| `frontend/js/theme.js` | New file — theme toggle + localStorage logic |
| `frontend/index.html` | Add Inter font link, theme toggle button, load `theme.js` |
| `frontend/login.html` | Add Inter font link, load `theme.js`, redesigned layout |
| `frontend/register.html` | Same as login.html |
| `frontend/categories.html` | Add Inter font link, theme toggle button, load `theme.js` |

---

## Out of Scope (Phase 1)

- No new backend endpoints
- No new features (search, subtasks, comments, stats, notifications)
- No JavaScript framework migration
- No Tailwind or other CSS library

# Design Redesign — Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the Task Manager frontend with a black-and-white base + indigo accent, Inter typography, dark/light theme toggle, and micro-animations.

**Architecture:** CSS custom properties drive all colours; a single `theme.js` reads/writes `localStorage` and toggles `data-theme` on `<html>`. No build step, no new runtime dependencies.

**Tech Stack:** Vanilla HTML/CSS/JS, Inter from Google Fonts (`@import` in CSS), existing Express/Node backend untouched.

## Global Constraints

- No new npm packages
- No framework migrations (stays vanilla JS)
- Backend files (`server.js`, `routes/`, `controllers/`, `middleware/`, `db.js`) must not be touched
- All 4 existing backend test suites must stay green (`npm test`)
- Inter loaded via CSS `@import` (no `<link>` tags needed in HTML)

---

## File Map

| Action | Path | Responsibility |
|---|---|---|
| Rewrite | `frontend/css/style.css` | CSS variables, Inter import, all component styles |
| Create | `frontend/js/theme.js` | Theme read/write from localStorage, toggle button wiring |
| Modify | `frontend/index.html` | Load theme.js, toggle button, count badges, remove modal inline style |
| Modify | `frontend/categories.html` | Load theme.js, toggle button, logout btn class |
| Modify | `frontend/login.html` | Load theme.js, updated card content |
| Modify | `frontend/register.html` | Load theme.js, updated card content |
| Modify | `frontend/js/kanban.js` | Modal open/close via classList, count badge updates, priority class on cards |

---

## Task 1: Rewrite style.css

**Files:**
- Rewrite: `frontend/css/style.css`

**Interfaces:**
- Produces: CSS custom properties consumed by all pages:
  `--bg`, `--bg-surface`, `--text`, `--text-muted`, `--accent`, `--accent-hover`, `--border`, `--shadow`, `--shadow-hover`, `--danger`, `--danger-hover`, `--priority-low`, `--priority-medium`, `--priority-high`
- Produces: classes consumed by Task 2/3: `.theme-toggle`, `.logout-btn`, `.col-count`, `.card-priority-low/medium/high`, `.modal-overlay.open`

- [ ] **Step 1: Replace the entire content of `frontend/css/style.css`**

```css
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap');

*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

/* ── Design Tokens ── */
:root, [data-theme="light"] {
  --bg: #ffffff;
  --bg-surface: #f5f5f7;
  --text: #0f0f0f;
  --text-muted: #6b6b6b;
  --accent: #6366f1;
  --accent-hover: #4f46e5;
  --border: #e5e5e5;
  --shadow: 0 1px 3px rgba(0,0,0,0.10);
  --shadow-hover: 0 4px 12px rgba(0,0,0,0.15);
  --danger: #ef4444;
  --danger-hover: #dc2626;
  --priority-low: #9ca3af;
  --priority-medium: #6366f1;
  --priority-high: #ef4444;
}

[data-theme="dark"] {
  --bg: #0f0f0f;
  --bg-surface: #1a1a1a;
  --text: #f0f0f0;
  --text-muted: #888888;
  --accent: #818cf8;
  --accent-hover: #6366f1;
  --border: #2a2a2a;
  --shadow: 0 1px 3px rgba(0,0,0,0.40);
  --shadow-hover: 0 4px 12px rgba(0,0,0,0.60);
  --danger: #ef4444;
  --danger-hover: #dc2626;
  --priority-low: #6b6b6b;
  --priority-medium: #818cf8;
  --priority-high: #ef4444;
}

body {
  font-family: 'Inter', system-ui, sans-serif;
  background: var(--bg-surface);
  color: var(--text);
  transition: background-color 0.2s ease, color 0.2s ease;
  min-height: 100vh;
}

/* ── Header ── */
header {
  background: var(--bg);
  border-bottom: 1px solid var(--border);
  padding: 0.875rem 2rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  position: sticky;
  top: 0;
  z-index: 100;
  transition: background-color 0.2s ease, border-color 0.2s ease;
}
header h1 {
  font-size: 1.05rem;
  font-weight: 600;
  color: var(--text);
  letter-spacing: -0.01em;
}
header nav { display: flex; gap: 0.75rem; align-items: center; }
header a {
  color: var(--text-muted);
  text-decoration: none;
  font-size: 0.875rem;
  font-weight: 500;
  transition: color 0.15s ease;
}
header a:hover { color: var(--text); }

.logout-btn {
  background: transparent;
  color: var(--text-muted);
  border: 1px solid var(--border);
  padding: 0.3rem 0.7rem;
  border-radius: 8px;
  cursor: pointer;
  font-size: 0.8rem;
  font-weight: 500;
  font-family: inherit;
  transition: color 0.15s ease, border-color 0.15s ease;
}
.logout-btn:hover { color: var(--text); border-color: var(--text-muted); }

/* ── Theme Toggle ── */
.theme-toggle {
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: 20px;
  padding: 0.28rem 0.6rem;
  cursor: pointer;
  font-size: 1rem;
  line-height: 1;
  font-family: inherit;
  transition: background-color 0.2s ease, border-color 0.15s ease;
}
.theme-toggle:hover { border-color: var(--accent); }

/* ── Filters ── */
.filters { padding: 1rem 2rem; display: flex; gap: 0.5rem; flex-wrap: wrap; }
.filters select {
  padding: 0.35rem 0.75rem;
  border-radius: 20px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font-size: 0.85rem;
  font-family: inherit;
  cursor: pointer;
  outline: none;
  transition: border-color 0.15s ease, background-color 0.2s ease, color 0.2s ease;
}
.filters select:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px rgba(99,102,241,0.15);
}

/* ── Board ── */
.board { display: flex; gap: 1rem; padding: 1rem 2rem 2rem; align-items: flex-start; }

/* ── Columns ── */
.column {
  flex: 1;
  min-width: 240px;
  background: var(--bg-surface);
  border-radius: 12px;
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  transition: background-color 0.2s ease, border-color 0.2s ease;
}
.column-header {
  padding: 0.85rem 1rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid var(--border);
}
.column-header h2 {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text);
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.col-count {
  background: var(--border);
  color: var(--text-muted);
  font-size: 0.72rem;
  font-weight: 500;
  padding: 1px 7px;
  border-radius: 999px;
  transition: background-color 0.2s ease;
}

.add-task-btn {
  background: transparent;
  color: var(--text-muted);
  border: 1px solid var(--border);
  width: 26px;
  height: 26px;
  border-radius: 8px;
  font-size: 1.1rem;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: inherit;
  transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
}
.add-task-btn:hover {
  color: var(--accent);
  border-color: var(--accent);
  background: rgba(99,102,241,0.05);
}

.column-body { padding: 0.5rem; min-height: 120px; }
.column-body.drag-over {
  background: rgba(99,102,241,0.06);
  border-radius: 0 0 12px 12px;
  outline: 2px dashed var(--accent);
  outline-offset: -4px;
}

/* ── Cards ── */
.card {
  background: var(--bg);
  border-radius: 10px;
  padding: 0.75rem 0.75rem 0.75rem 1rem;
  margin-bottom: 0.5rem;
  cursor: grab;
  box-shadow: var(--shadow);
  user-select: none;
  border-left: 3px solid var(--priority-low);
  transition: transform 0.15s ease, box-shadow 0.15s ease, background-color 0.2s ease;
}
.card:hover { transform: translateY(-2px); box-shadow: var(--shadow-hover); }
.card.dragging { opacity: 0.5; transform: rotate(2deg); cursor: grabbing; }

.card-priority-low    { border-left-color: var(--priority-low); }
.card-priority-medium { border-left-color: var(--priority-medium); }
.card-priority-high   { border-left-color: var(--priority-high); }

.card-header { display: flex; gap: 0.4rem; flex-wrap: wrap; margin-bottom: 0.4rem; align-items: center; }
.card-title  { font-weight: 600; font-size: 0.875rem; line-height: 1.3; color: var(--text); }
.card-desc   { font-size: 0.8rem; color: var(--text-muted); margin-top: 0.2rem; line-height: 1.4; }
.card-footer { margin-top: 0.5rem; }

.priority {
  font-size: 0.68rem;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}
.priority-low    { background: rgba(156,163,175,0.15); color: var(--text-muted); }
.priority-medium { background: rgba(99,102,241,0.12);  color: var(--accent); }
.priority-high   { background: rgba(239,68,68,0.12);   color: #ef4444; }

.category-badge { font-size: 0.68rem; font-weight: 600; padding: 2px 7px; border-radius: 999px; color: white; }

.due-date { font-size: 0.78rem; color: var(--text-muted); }
.due-date.overdue { color: #ef4444; font-weight: 600; }

/* ── Modal ── */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.5);
  backdrop-filter: blur(4px);
  display: none;
  align-items: center;
  justify-content: center;
  z-index: 200;
}
.modal-overlay.open {
  display: flex;
  animation: fadeIn 0.2s ease;
}
.modal-overlay.open .modal {
  animation: scaleIn 0.2s ease;
}
@keyframes fadeIn {
  from { opacity: 0; }
  to   { opacity: 1; }
}
@keyframes scaleIn {
  from { transform: scale(0.95); opacity: 0; }
  to   { transform: scale(1);    opacity: 1; }
}

.modal {
  background: var(--bg);
  border-radius: 16px;
  padding: 2rem;
  width: 100%;
  max-width: 460px;
  position: relative;
  box-shadow: 0 20px 60px rgba(0,0,0,0.3);
  transition: background-color 0.2s ease;
}
.modal-close {
  position: absolute;
  top: 0.875rem;
  right: 1rem;
  background: none;
  border: none;
  font-size: 1.4rem;
  cursor: pointer;
  color: var(--text-muted);
  line-height: 1;
  font-family: inherit;
  transition: color 0.15s ease;
}
.modal-close:hover { color: var(--text); }
.modal h2 { margin-bottom: 1rem; font-size: 1.1rem; font-weight: 600; }

#task-form { display: flex; flex-direction: column; gap: 0.6rem; }
#task-form label { display: flex; flex-direction: column; gap: 0.2rem; font-size: 0.82rem; font-weight: 500; color: var(--text-muted); }
#task-form input,
#task-form select,
#task-form textarea {
  padding: 0.45rem 0.65rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 0.875rem;
  font-family: inherit;
  background: var(--bg-surface);
  color: var(--text);
  outline: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, background-color 0.2s ease;
}
#task-form input:focus,
#task-form select:focus,
#task-form textarea:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px rgba(99,102,241,0.15);
}
#task-form textarea { height: 72px; resize: vertical; }

.form-actions { display: flex; gap: 0.5rem; margin-top: 0.5rem; }
.form-actions button {
  padding: 0.5rem 1rem;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-weight: 600;
  font-size: 0.875rem;
  font-family: inherit;
  transition: transform 0.15s ease, background-color 0.15s ease;
}
.form-actions button:hover  { transform: translateY(-1px); }
.form-actions button:active { transform: translateY(0); }
.form-actions button[type=submit] { background: var(--accent); color: white; flex: 1; }
.form-actions button[type=submit]:hover { background: var(--accent-hover); }
.btn-danger { background: var(--danger); color: white; }
.btn-danger:hover { background: var(--danger-hover) !important; }

/* ── Auth Pages ── */
.auth-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-surface);
  transition: background-color 0.2s ease;
}
.auth-card {
  background: var(--bg);
  padding: 2.5rem 2rem;
  border-radius: 16px;
  width: 100%;
  max-width: 380px;
  box-shadow: 0 4px 24px rgba(0,0,0,0.08);
  border: 1px solid var(--border);
  transition: background-color 0.2s ease, border-color 0.2s ease;
}
.auth-card-title {
  text-align: center;
  margin-bottom: 0.4rem;
  font-size: 1.5rem;
  font-weight: 600;
  color: var(--text);
}
.auth-card-subtitle {
  text-align: center;
  color: var(--text-muted);
  font-size: 0.875rem;
  margin-bottom: 1.75rem;
}
.auth-card form { display: flex; flex-direction: column; gap: 0.75rem; }
.auth-card label { display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.82rem; font-weight: 500; color: var(--text-muted); }
.auth-card input {
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 0.9rem;
  font-family: inherit;
  background: var(--bg-surface);
  color: var(--text);
  outline: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, background-color 0.2s ease;
}
.auth-card input:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px rgba(99,102,241,0.15);
}
.auth-card button[type=submit] {
  padding: 0.625rem;
  background: var(--accent);
  color: white;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-weight: 600;
  font-size: 0.9rem;
  font-family: inherit;
  margin-top: 0.25rem;
  transition: background-color 0.15s ease, transform 0.15s ease;
}
.auth-card button[type=submit]:hover { background: var(--accent-hover); transform: translateY(-1px); }
.auth-card button[type=submit]:active { transform: translateY(0); }
.auth-card p { margin-top: 1.25rem; text-align: center; font-size: 0.875rem; color: var(--text-muted); }
.auth-card a { color: var(--accent); text-decoration: none; font-weight: 500; }
.auth-card a:hover { text-decoration: underline; }

.error-msg { color: #ef4444; font-size: 0.82rem; min-height: 1.1rem; }

/* ── Categories Page ── */
.categories-page { padding: 2rem; max-width: 560px; margin: 0 auto; }

#category-form { display: flex; gap: 0.6rem; margin-bottom: 1.5rem; align-items: center; }
#cat-name {
  flex: 1;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 0.875rem;
  font-family: inherit;
  background: var(--bg);
  color: var(--text);
  outline: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
#cat-name:focus { border-color: var(--accent); box-shadow: 0 0 0 3px rgba(99,102,241,0.15); }
#category-form button {
  padding: 0.5rem 1rem;
  background: var(--accent);
  color: white;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-weight: 600;
  font-family: inherit;
  font-size: 0.875rem;
  transition: background-color 0.15s ease, transform 0.15s ease;
}
#category-form button:hover { background: var(--accent-hover); transform: translateY(-1px); }

#categories-list { list-style: none; display: flex; flex-direction: column; gap: 0.5rem; }
.category-item {
  background: var(--bg);
  padding: 0.75rem 1rem;
  border-radius: 10px;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  box-shadow: var(--shadow);
  border: 1px solid var(--border);
  transition: background-color 0.2s ease, border-color 0.2s ease;
}
.cat-color-dot { width: 14px; height: 14px; border-radius: 50%; flex-shrink: 0; }
.cat-name { flex: 1; font-weight: 500; font-size: 0.875rem; color: var(--text); }
.category-item button {
  background: transparent;
  color: var(--danger);
  border: 1px solid var(--border);
  padding: 0.25rem 0.6rem;
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.78rem;
  font-family: inherit;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}
.category-item button:hover { background: var(--danger); color: white; border-color: var(--danger); }
```

- [ ] **Step 2: Start the server and verify**

```
npm start
```

Open `http://localhost:3000` in browser.

Expected:
- Page uses Inter font (check DevTools → Network → Fonts)
- Light theme tokens applied (white background, dark text)
- Layout matches previous layout (no broken structure)
- No JS errors in console

- [ ] **Step 3: Run backend tests to confirm no regressions**

```
npm test
```

Expected: all suites pass (auth, middleware, categories, tasks).

- [ ] **Step 4: Commit**

```bash
git add frontend/css/style.css
git commit -m "feat: redesign CSS with variables, Inter font, indigo accent"
```

---

## Task 2: Create theme.js + Update All HTML Files

**Files:**
- Create: `frontend/js/theme.js`
- Modify: `frontend/index.html`
- Modify: `frontend/categories.html`
- Modify: `frontend/login.html`
- Modify: `frontend/register.html`

**Interfaces:**
- Consumes: `.theme-toggle` (CSS class from Task 1), `data-theme` attribute on `<html>`
- Consumes: `.col-count` (CSS class from Task 1) — count badges must exist in DOM before kanban.js runs
- Produces: `window.theme` (implicit — `data-theme` attribute on `document.documentElement`)
- Produces: DOM elements `id="count-todo"`, `id="count-in_progress"`, `id="count-done"` consumed by Task 3

- [ ] **Step 1: Create `frontend/js/theme.js`**

```js
(function () {
  const KEY = 'theme';

  function apply(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const btn = document.getElementById('theme-toggle');
    if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
  }

  const saved = localStorage.getItem(KEY) || 'light';
  apply(saved);

  document.addEventListener('DOMContentLoaded', function () {
    apply(localStorage.getItem(KEY) || 'light');
    const btn = document.getElementById('theme-toggle');
    if (!btn) return;
    btn.addEventListener('click', function () {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      localStorage.setItem(KEY, next);
      apply(next);
    });
  });
})();
```

- [ ] **Step 2: Replace `frontend/index.html` with the following**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Task Manager</title>
  <link rel="stylesheet" href="css/style.css">
</head>
<body>
  <header>
    <h1>Task Manager</h1>
    <nav>
      <a href="categories.html">Categories</a>
      <button id="theme-toggle" class="theme-toggle">🌙</button>
      <button class="logout-btn" onclick="logout()">Logout</button>
    </nav>
  </header>

  <div class="filters">
    <select id="filter-status">
      <option value="">All statuses</option>
      <option value="todo">Todo</option>
      <option value="in_progress">In Progress</option>
      <option value="done">Done</option>
    </select>
    <select id="filter-category">
      <option value="">All categories</option>
    </select>
    <select id="filter-priority">
      <option value="">All priorities</option>
      <option value="low">Low</option>
      <option value="medium">Medium</option>
      <option value="high">High</option>
    </select>
  </div>

  <div class="board">
    <div class="column">
      <div class="column-header">
        <h2>Todo <span class="col-count" id="count-todo">0</span></h2>
        <button class="add-task-btn" data-status="todo">+</button>
      </div>
      <div class="column-body" id="col-todo" data-status="todo"></div>
    </div>
    <div class="column">
      <div class="column-header">
        <h2>In Progress <span class="col-count" id="count-in_progress">0</span></h2>
        <button class="add-task-btn" data-status="in_progress">+</button>
      </div>
      <div class="column-body" id="col-in_progress" data-status="in_progress"></div>
    </div>
    <div class="column">
      <div class="column-header">
        <h2>Done <span class="col-count" id="count-done">0</span></h2>
        <button class="add-task-btn" data-status="done">+</button>
      </div>
      <div class="column-body" id="col-done" data-status="done"></div>
    </div>
  </div>

  <div id="task-modal" class="modal-overlay">
    <div class="modal">
      <button id="modal-close" class="modal-close">&times;</button>
      <h2 id="modal-title">New Task</h2>
      <form id="task-form">
        <label>Title *<input id="form-title" required></label>
        <label>Description<textarea id="form-description"></textarea></label>
        <label>Status
          <select id="form-status">
            <option value="todo">Todo</option>
            <option value="in_progress">In Progress</option>
            <option value="done">Done</option>
          </select>
        </label>
        <label>Priority
          <select id="form-priority">
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </label>
        <label>Due date<input type="date" id="form-due-date"></label>
        <label>Category
          <select id="form-category">
            <option value="">No category</option>
          </select>
        </label>
        <div class="form-actions">
          <button type="submit">Save</button>
          <button type="button" id="modal-delete" class="btn-danger" style="display:none">Delete</button>
        </div>
      </form>
    </div>
  </div>

  <script src="js/theme.js"></script>
  <script src="js/api.js"></script>
  <script src="js/auth.js"></script>
  <script src="js/kanban.js"></script>
</body>
</html>
```

Key changes vs original:
- Toggle button `id="theme-toggle"` + `class="theme-toggle"` added to nav
- Logout `<button>` now has `class="logout-btn"`
- Each column `<h2>` has `<span class="col-count" id="count-{status}">0</span>`
- Modal `<div>` has no `style="display:none"` (CSS handles it)
- `<script src="js/theme.js">` added before other scripts

- [ ] **Step 3: Replace `frontend/categories.html` with the following**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Categories — Task Manager</title>
  <link rel="stylesheet" href="css/style.css">
</head>
<body>
  <header>
    <h1>Categories</h1>
    <nav>
      <a href="index.html">Board</a>
      <button id="theme-toggle" class="theme-toggle">🌙</button>
      <button class="logout-btn" onclick="logout()">Logout</button>
    </nav>
  </header>

  <div class="categories-page">
    <form id="category-form">
      <input id="cat-name" placeholder="Category name" required>
      <input type="color" id="cat-color" value="#6366F1">
      <button type="submit">Add</button>
    </form>
    <ul id="categories-list"></ul>
  </div>

  <script src="js/theme.js"></script>
  <script src="js/api.js"></script>
  <script src="js/auth.js"></script>
  <script src="js/categories.js"></script>
</body>
</html>
```

- [ ] **Step 4: Replace `frontend/login.html` with the following**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Login — Task Manager</title>
  <link rel="stylesheet" href="css/style.css">
</head>
<body class="auth-page">
  <div class="auth-card">
    <h1 class="auth-card-title">Task Manager</h1>
    <p class="auth-card-subtitle">Sign in to your account</p>
    <form id="login-form">
      <label>Email <input type="email" id="email" required></label>
      <label>Password <input type="password" id="password" required></label>
      <p id="error" class="error-msg"></p>
      <button type="submit">Sign in</button>
    </form>
    <p>No account? <a href="register.html">Register</a></p>
  </div>
  <script src="js/theme.js"></script>
  <script src="js/api.js"></script>
  <script>
    if (localStorage.getItem('token')) window.location.href = '/index.html';

    document.getElementById('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await api.post('/auth/login', {
        email: document.getElementById('email').value,
        password: document.getElementById('password').value,
      });
      if (res && res.token) {
        localStorage.setItem('token', res.token);
        window.location.href = '/index.html';
      } else {
        document.getElementById('error').textContent = res?.error || 'Login failed';
      }
    });
  </script>
</body>
</html>
```

- [ ] **Step 5: Replace `frontend/register.html` with the following**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Register — Task Manager</title>
  <link rel="stylesheet" href="css/style.css">
</head>
<body class="auth-page">
  <div class="auth-card">
    <h1 class="auth-card-title">Task Manager</h1>
    <p class="auth-card-subtitle">Create your account</p>
    <form id="register-form">
      <label>Username <input type="text" id="username" required></label>
      <label>Email <input type="email" id="email" required></label>
      <label>Password <input type="password" id="password" required></label>
      <p id="error" class="error-msg"></p>
      <button type="submit">Create account</button>
    </form>
    <p>Have an account? <a href="login.html">Sign in</a></p>
  </div>
  <script src="js/theme.js"></script>
  <script src="js/api.js"></script>
  <script>
    if (localStorage.getItem('token')) window.location.href = '/index.html';

    document.getElementById('register-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await api.post('/auth/register', {
        username: document.getElementById('username').value,
        email: document.getElementById('email').value,
        password: document.getElementById('password').value,
      });
      if (res && res.token) {
        localStorage.setItem('token', res.token);
        window.location.href = '/index.html';
      } else {
        document.getElementById('error').textContent = res?.error || 'Registration failed';
      }
    });
  </script>
</body>
</html>
```

- [ ] **Step 6: Verify theme toggle in browser**

Open `http://localhost:3000/login.html`.

Expected:
- "Task Manager" title + subtitle visible, Inter font, light theme
- Navigate to `http://localhost:3000` — toggle button (🌙) visible in header
- Click toggle → page switches to dark theme instantly
- Refresh page → dark theme persists (loaded from localStorage)
- Navigate to categories page → still dark theme, toggle visible

- [ ] **Step 7: Commit**

```bash
git add frontend/js/theme.js frontend/index.html frontend/categories.html frontend/login.html frontend/register.html
git commit -m "feat: add theme toggle, count badges, update HTML for redesign"
```

---

## Task 3: Update kanban.js — Modal Animation, Count Badges, Priority Class

**Files:**
- Modify: `frontend/js/kanban.js`

**Interfaces:**
- Consumes: `id="task-modal"` with `.modal-overlay.open` pattern (CSS from Task 1)
- Consumes: `id="count-{status}"` span elements (HTML from Task 2)
- Consumes: `.card-priority-low/medium/high` classes (CSS from Task 1)

- [ ] **Step 1: Update `renderCard` — add priority class to the card element**

Change line 9 in `frontend/js/kanban.js`:

```js
// Before:
card.className = 'card';

// After:
card.className = `card card-priority-${task.priority}`;
```

- [ ] **Step 2: Update `renderBoard` — populate count badges**

Replace the `renderBoard` function (lines 42–48):

```js
const renderBoard = (tasks) => {
  ['todo', 'in_progress', 'done'].forEach(status => {
    const col = document.getElementById(`col-${status}`);
    col.innerHTML = '';
    const statusTasks = tasks.filter(t => t.status === status);
    statusTasks.forEach(t => col.appendChild(renderCard(t)));
    const countEl = document.getElementById(`count-${status}`);
    if (countEl) countEl.textContent = statusTasks.length;
  });
};
```

- [ ] **Step 3: Update `openModal` — use classList instead of inline style**

Change line 90 in `frontend/js/kanban.js`:

```js
// Before:
document.getElementById('task-modal').style.display = 'flex';

// After:
document.getElementById('task-modal').classList.add('open');
```

- [ ] **Step 4: Update `closeModal` — use classList instead of inline style**

Change line 94 in `frontend/js/kanban.js`:

```js
// Before:
document.getElementById('task-modal').style.display = 'none';

// After:
document.getElementById('task-modal').classList.remove('open');
```

- [ ] **Step 5: Verify in browser**

Open `http://localhost:3000` (logged in).

Expected:
- Column headers show task counts (e.g. `Todo · 3`)
- Cards have coloured left border: gray for low, indigo for medium, red for high
- Click a card → modal fades and scales in smoothly (200ms)
- Click backdrop or × → modal fades out
- Drag a card to another column → count badges update on both columns
- Test in both light and dark theme

- [ ] **Step 6: Run backend tests to confirm no regressions**

```
npm test
```

Expected: all suites pass.

- [ ] **Step 7: Commit**

```bash
git add frontend/js/kanban.js
git commit -m "feat: modal animation, count badges, priority border on cards"
```

# Search + Tags Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add full-text search across all task fields and free-form multi-tag assignment with click-to-filter on the Kanban board.

**Architecture:** Two new DB tables (`tags`, `task_tags`); existing tasks endpoints extended with `search`/`tag_id` params and a `tags` field; new `GET /api/tags` endpoint; frontend gains a search bar, tag filter dropdown, tag chips on cards, and a tag chip-input in the task modal.

**Tech Stack:** Node/Express, MySQL2, vanilla JS/HTML/CSS — no new npm packages.

## Global Constraints

- No new npm packages
- No framework migrations (stays vanilla JS)
- Backend test pattern: `jest.mock('../db', ...)` + `pool.execute.mockResolvedValueOnce` (mock DB, never real DB in tests)
- All existing 26 tests must continue to pass
- Tags separator in GROUP_CONCAT: `','` for ids, `'|||'` for names (avoid name collision)
- `saveTags` is only called when `Array.isArray(tags)` — omitting `tags` from a PUT body does not clear existing tags
- Tag names are trimmed and lowercased before storage

---

## File Map

| Action | Path | Responsibility |
|---|---|---|
| Modify | `database.sql` | Append `tags` and `task_tags` CREATE TABLE statements |
| Create | `controllers/tagsController.js` | `getAll` — fetch tags for authenticated user |
| Create | `routes/tags.js` | Mount auth + GET / → tagsController.getAll |
| Create | `tests/tags.test.js` | Tests for GET /api/tags |
| Modify | `server.js` | Mount `/api/tags` route |
| Modify | `controllers/tasksController.js` | `parseTags` helper, `saveTags` helper, extended `TASK_SELECT`, extended `getAll`, extended `create`, extended `update` |
| Modify | `tests/tasks.test.js` | New tests for search, tag_id filter, tags in response, create/update with tags |
| Modify | `frontend/css/style.css` | `.search-bar`, `#search-input`, `.tag-chip`, `.card-tags`, `.tag-input-wrap`, `#form-tag-input` |
| Modify | `frontend/index.html` | Search bar, tag filter `<select>`, tags field in modal form |
| Modify | `frontend/js/kanban.js` | `loadTasks` params, tag filter populate, search debounce, `renderCard` tag chips, `openModal` tag pre-fill, form submit tags, `editingTags` state |

---

## Task 1: Database Schema

**Files:**
- Modify: `database.sql`

**Interfaces:**
- Produces: `tags(id, user_id, name)` and `task_tags(task_id, tag_id)` tables consumed by all backend tasks

- [ ] **Step 1: Append to `database.sql`**

Add at the end of the file:

```sql
CREATE TABLE tags (
  id      INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name    VARCHAR(50) NOT NULL,
  UNIQUE KEY uq_user_tag (user_id, name),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE task_tags (
  task_id INT NOT NULL,
  tag_id  INT NOT NULL,
  PRIMARY KEY (task_id, tag_id),
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (tag_id)  REFERENCES tags(id)  ON DELETE CASCADE
);
```

- [ ] **Step 2: Apply migration to your local database**

Run only the two new statements (the file already ran before — don't re-run the whole file):

```sql
-- Run in MySQL:
USE task_manager;

CREATE TABLE tags (
  id      INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name    VARCHAR(50) NOT NULL,
  UNIQUE KEY uq_user_tag (user_id, name),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE task_tags (
  task_id INT NOT NULL,
  tag_id  INT NOT NULL,
  PRIMARY KEY (task_id, tag_id),
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (tag_id)  REFERENCES tags(id)  ON DELETE CASCADE
);
```

Expected: `Query OK, 0 rows affected` for each statement.

- [ ] **Step 3: Verify tables exist**

```sql
SHOW TABLES LIKE 'tag%';
```

Expected output:
```
+------------------------------+
| Tables_in_task_manager (tag%) |
+------------------------------+
| task_tags                    |
| tags                         |
+------------------------------+
```

- [ ] **Step 4: Commit**

```bash
git add database.sql
git commit -m "feat: add tags and task_tags tables"
```

---

## Task 2: GET /api/tags Endpoint

**Files:**
- Create: `controllers/tagsController.js`
- Create: `routes/tags.js`
- Create: `tests/tags.test.js`
- Modify: `server.js` (add one line)

**Interfaces:**
- Consumes: `req.userId` (set by auth middleware)
- Produces: `GET /api/tags` → `[{id: number, name: string}]` consumed by frontend Task 5

- [ ] **Step 1: Write the failing test — create `tests/tags.test.js`**

```js
jest.mock('../db', () => ({ execute: jest.fn() }));
process.env.JWT_SECRET = 'testsecret';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../server');
const pool = require('../db');

const token = jwt.sign({ userId: 1 }, 'testsecret');
const auth = { Authorization: `Bearer ${token}` };

describe('GET /api/tags', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 401 without token', async () => {
    const res = await request(app).get('/api/tags');
    expect(res.status).toBe(401);
  });

  it('returns tags for authenticated user', async () => {
    pool.execute.mockResolvedValueOnce([[
      { id: 1, name: 'bug' },
      { id: 2, name: 'urgent' },
    ]]);
    const res = await request(app).get('/api/tags').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].name).toBe('bug');
  });

  it('returns empty array when user has no tags', async () => {
    pool.execute.mockResolvedValueOnce([[]]);
    const res = await request(app).get('/api/tags').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```
npm test -- --testPathPattern=tags
```

Expected: FAIL — `Cannot GET /api/tags` (route doesn't exist yet).

- [ ] **Step 3: Create `controllers/tagsController.js`**

```js
const pool = require('../db');

const getAll = async (req, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, name FROM tags WHERE user_id = ? ORDER BY name',
      [req.userId]
    );
    res.json(rows);
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
};

module.exports = { getAll };
```

- [ ] **Step 4: Create `routes/tags.js`**

```js
const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { getAll } = require('../controllers/tagsController');

router.use(auth);
router.get('/', getAll);

module.exports = router;
```

- [ ] **Step 5: Mount route in `server.js`**

Add after the existing route mounts (after line `app.use('/api/categories', ...)`):

```js
app.use('/api/tags', require('./routes/tags'));
```

- [ ] **Step 6: Run tests to verify they pass**

```
npm test -- --testPathPattern=tags
```

Expected: 3 tests pass.

- [ ] **Step 7: Run full suite to confirm no regressions**

```
npm test
```

Expected: 29 tests pass (26 original + 3 new).

- [ ] **Step 8: Commit**

```bash
git add controllers/tagsController.js routes/tags.js tests/tags.test.js server.js
git commit -m "feat: add GET /api/tags endpoint"
```

---

## Task 3: Extend Tasks API (search, tag_id, tags in response, tags on create/update)

**Files:**
- Modify: `controllers/tasksController.js`
- Modify: `tests/tasks.test.js`

**Interfaces:**
- Consumes: `tags` table and `task_tags` table (from Task 1)
- Produces:
  - `GET /api/tasks?search=foo` — filters by title/description/category/tag name
  - `GET /api/tasks?tag_id=5` — filters by tag assignment
  - Each task in response gains `tags: [{id: number, name: string}]`
  - `POST/PUT /api/tasks` accepts optional `tags: string[]` body field

- [ ] **Step 1: Write new failing tests — add to `tests/tasks.test.js`**

Append these describe blocks at the end of the file:

```js
describe('GET /api/tasks — tags in response', () => {
  beforeEach(() => pool.execute.mockReset());

  it('parses tag_ids and tag_names into tags array', async () => {
    pool.execute.mockResolvedValueOnce([[{
      id: 1, title: 'Task', status: 'todo', priority: 'medium',
      category_name: null, category_color: null,
      tag_ids: '3,7', tag_names: 'bug|||urgent',
    }]]);
    const res = await request(app).get('/api/tasks').set(auth);
    expect(res.status).toBe(200);
    expect(res.body[0].tags).toEqual([
      { id: 3, name: 'bug' },
      { id: 7, name: 'urgent' },
    ]);
  });

  it('returns empty tags array when task has no tags', async () => {
    pool.execute.mockResolvedValueOnce([[{
      id: 1, title: 'Task', status: 'todo', priority: 'medium',
      category_name: null, category_color: null,
      tag_ids: null, tag_names: null,
    }]]);
    const res = await request(app).get('/api/tasks').set(auth);
    expect(res.status).toBe(200);
    expect(res.body[0].tags).toEqual([]);
  });
});

describe('POST /api/tasks — with tags', () => {
  beforeEach(() => pool.execute.mockReset());

  it('saves tags when tags array is provided', async () => {
    pool.execute
      .mockResolvedValueOnce([{ insertId: 5 }])           // INSERT task
      .mockResolvedValueOnce([{}])                          // DELETE task_tags
      .mockResolvedValueOnce([{}])                          // INSERT IGNORE tags (bug)
      .mockResolvedValueOnce([[{ id: 1 }]])                 // SELECT tag id (bug)
      .mockResolvedValueOnce([{}])                          // INSERT IGNORE task_tags (bug)
      .mockResolvedValueOnce([[{
        id: 5, title: 'Task', status: 'todo', priority: 'medium',
        category_name: null, category_color: null,
        tag_ids: '1', tag_names: 'bug',
      }]]);                                                  // TASK_SELECT
    const res = await request(app)
      .post('/api/tasks')
      .set(auth)
      .send({ title: 'Task', tags: ['bug'] });
    expect(res.status).toBe(201);
    expect(res.body.tags).toEqual([{ id: 1, name: 'bug' }]);
  });

  it('does not call saveTags when tags is not provided', async () => {
    pool.execute
      .mockResolvedValueOnce([{ insertId: 5 }])
      .mockResolvedValueOnce([[{
        id: 5, title: 'Task', status: 'todo', priority: 'medium',
        category_name: null, category_color: null,
        tag_ids: null, tag_names: null,
      }]]);
    const res = await request(app)
      .post('/api/tasks')
      .set(auth)
      .send({ title: 'Task' });
    expect(res.status).toBe(201);
    expect(res.body.tags).toEqual([]);
    // pool.execute called exactly twice (INSERT + TASK_SELECT), not more
    expect(pool.execute).toHaveBeenCalledTimes(2);
  });
});
```

- [ ] **Step 2: Run new tests to verify they fail**

```
npm test -- --testPathPattern=tasks
```

Expected: new tests FAIL (parseTags not defined yet).

- [ ] **Step 3: Replace `controllers/tasksController.js` with the extended version**

```js
const pool = require('../db');

const TASK_SELECT = `
  SELECT t.*, c.name AS category_name, c.color AS category_color,
    (SELECT GROUP_CONCAT(tg.id ORDER BY tg.id SEPARATOR ',')
     FROM task_tags tt JOIN tags tg ON tt.tag_id = tg.id WHERE tt.task_id = t.id) AS tag_ids,
    (SELECT GROUP_CONCAT(tg.name ORDER BY tg.id SEPARATOR '|||')
     FROM task_tags tt JOIN tags tg ON tt.tag_id = tg.id WHERE tt.task_id = t.id) AS tag_names
  FROM tasks t
  LEFT JOIN categories c ON t.category_id = c.id
  WHERE t.id = ?
`;

const parseTags = (row) => {
  const { tag_ids, tag_names, ...rest } = row;
  if (!tag_ids) return { ...rest, tags: [] };
  const ids = tag_ids.split(',');
  const names = tag_names.split('|||');
  return { ...rest, tags: ids.map((id, i) => ({ id: Number(id), name: names[i] })) };
};

const saveTags = async (taskId, userId, tagNames) => {
  await pool.execute('DELETE FROM task_tags WHERE task_id = ?', [taskId]);
  for (const name of tagNames) {
    const trimmed = name.trim().toLowerCase();
    if (!trimmed) continue;
    await pool.execute(
      'INSERT IGNORE INTO tags (user_id, name) VALUES (?, ?)',
      [userId, trimmed]
    );
    const [[tag]] = await pool.execute(
      'SELECT id FROM tags WHERE user_id = ? AND name = ?',
      [userId, trimmed]
    );
    await pool.execute(
      'INSERT IGNORE INTO task_tags (task_id, tag_id) VALUES (?, ?)',
      [taskId, tag.id]
    );
  }
};

const getAll = async (req, res) => {
  try {
    const { status, category_id, priority, search, tag_id } = req.query;
    let query = `
      SELECT t.*, c.name AS category_name, c.color AS category_color,
        (SELECT GROUP_CONCAT(tg.id ORDER BY tg.id SEPARATOR ',')
         FROM task_tags tt JOIN tags tg ON tt.tag_id = tg.id WHERE tt.task_id = t.id) AS tag_ids,
        (SELECT GROUP_CONCAT(tg.name ORDER BY tg.id SEPARATOR '|||')
         FROM task_tags tt JOIN tags tg ON tt.tag_id = tg.id WHERE tt.task_id = t.id) AS tag_names
      FROM tasks t
      LEFT JOIN categories c ON t.category_id = c.id
      WHERE t.user_id = ?
    `;
    const params = [req.userId];

    if (status)      { query += ' AND t.status = ?';       params.push(status); }
    if (category_id) { query += ' AND t.category_id = ?';  params.push(category_id); }
    if (priority)    { query += ' AND t.priority = ?';     params.push(priority); }
    if (tag_id) {
      query += ' AND EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id = t.id AND tt.tag_id = ?)';
      params.push(tag_id);
    }
    if (search) {
      const like = `%${search}%`;
      query += ` AND (t.title LIKE ? OR t.description LIKE ? OR c.name LIKE ?
        OR EXISTS (SELECT 1 FROM task_tags tt JOIN tags tg ON tt.tag_id = tg.id
                   WHERE tt.task_id = t.id AND tg.name LIKE ?))`;
      params.push(like, like, like, like);
    }
    query += ' ORDER BY t.created_at DESC';

    const [rows] = await pool.execute(query, params);
    res.json(rows.map(parseTags));
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
};

const create = async (req, res) => {
  const { title, description, status = 'todo', priority = 'medium', due_date, category_id, tags } = req.body;
  if (!title) return res.status(400).json({ error: 'title required' });
  try {
    const [result] = await pool.execute(
      'INSERT INTO tasks (user_id, category_id, title, description, status, priority, due_date) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.userId, category_id || null, title, description || null, status, priority, due_date || null]
    );
    if (Array.isArray(tags)) await saveTags(result.insertId, req.userId, tags);
    const [rows] = await pool.execute(TASK_SELECT, [result.insertId]);
    res.status(201).json(parseTags(rows[0]));
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
};

const update = async (req, res) => {
  const { title, description, status, priority, due_date, category_id, tags } = req.body;
  if (!title) return res.status(400).json({ error: 'title required' });
  try {
    const [result] = await pool.execute(
      'UPDATE tasks SET title=?, description=?, status=?, priority=?, due_date=?, category_id=? WHERE id=? AND user_id=?',
      [title, description || null, status, priority, due_date || null, category_id || null, req.params.id, req.userId]
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Not found' });
    if (Array.isArray(tags)) await saveTags(req.params.id, req.userId, tags);
    const [rows] = await pool.execute(TASK_SELECT, [req.params.id]);
    res.json(parseTags(rows[0]));
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
};

const updateStatus = async (req, res) => {
  const { status } = req.body;
  if (!['todo', 'in_progress', 'done'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  try {
    const [result] = await pool.execute(
      'UPDATE tasks SET status=? WHERE id=? AND user_id=?',
      [status, req.params.id, req.userId]
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Not found' });
    res.json({ id: Number(req.params.id), status });
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
};

const remove = async (req, res) => {
  try {
    const [result] = await pool.execute(
      'DELETE FROM tasks WHERE id=? AND user_id=?',
      [req.params.id, req.userId]
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Not found' });
    res.status(204).send();
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
};

module.exports = { getAll, create, update, updateStatus, remove };
```

- [ ] **Step 4: Run all tests to verify everything passes**

```
npm test
```

Expected: all 33 tests pass (26 original + 3 tags + 4 new tasks tests).

- [ ] **Step 5: Commit**

```bash
git add controllers/tasksController.js tests/tasks.test.js
git commit -m "feat: extend tasks API with search, tag_id filter, tags in response"
```

---

## Task 4: Frontend HTML + CSS

**Files:**
- Modify: `frontend/index.html`
- Modify: `frontend/css/style.css`

**Interfaces:**
- Produces DOM elements consumed by Task 5:
  - `id="search-input"` — search text input
  - `id="filter-tag"` — tag filter select
  - `id="form-tags-chips"` — tag chips container in modal
  - `id="form-tag-input"` — tag text input in modal

- [ ] **Step 1: Add search bar to `frontend/index.html`**

Add this div **before** the `.filters` div (between `</header>` and `<div class="filters">`):

```html
  <div class="search-bar">
    <input type="search" id="search-input" placeholder="Search tasks...">
  </div>
```

- [ ] **Step 2: Add tag filter select inside `.filters` div in `frontend/index.html`**

Add after the `filter-priority` select (before `</div>` closing the `.filters` div):

```html
    <select id="filter-tag">
      <option value="">All tags</option>
    </select>
```

- [ ] **Step 3: Add tags field to the modal form in `frontend/index.html`**

Add after the category `<label>` block and before `<div class="form-actions">`:

```html
        <label>Tags
          <div class="tag-input-wrap">
            <div id="form-tags-chips"></div>
            <input type="text" id="form-tag-input" placeholder="Type tag, press Enter or ,">
          </div>
        </label>
```

- [ ] **Step 4: Add new CSS to `frontend/css/style.css`**

Append at the end of the file:

```css
/* ── Search bar ── */
.search-bar {
  padding: 0.75rem 2rem 0;
}
#search-input {
  width: 100%;
  max-width: 340px;
  padding: 0.4rem 0.75rem;
  border-radius: 20px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font-size: 0.875rem;
  font-family: inherit;
  outline: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, background-color 0.2s ease;
}
#search-input:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px rgba(99,102,241,0.15);
}

/* ── Tag chips (cards + modal) ── */
.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  background: rgba(107,114,128,0.12);
  color: var(--text-muted);
  font-size: 0.68rem;
  font-weight: 500;
  padding: 2px 7px;
  border-radius: 999px;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
  user-select: none;
}
.tag-chip:hover { background: rgba(99,102,241,0.15); color: var(--accent); }
.tag-chip button {
  background: none;
  border: none;
  cursor: pointer;
  font-size: 0.8rem;
  padding: 0;
  line-height: 1;
  color: inherit;
  font-family: inherit;
  display: flex;
  align-items: center;
}
.card-tags { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 0.35rem; }

/* ── Tag input in modal ── */
.tag-input-wrap {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-surface);
  padding: 0.35rem 0.5rem;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  min-height: 38px;
  align-items: center;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.tag-input-wrap:focus-within {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px rgba(99,102,241,0.15);
}
#form-tags-chips { display: contents; }
#form-tag-input {
  border: none;
  outline: none;
  background: transparent;
  font-size: 0.875rem;
  font-family: inherit;
  color: var(--text);
  min-width: 120px;
  flex: 1;
  padding: 2px 4px;
}
```

- [ ] **Step 5: Verify structure in browser**

Run `npm start`, open `http://localhost:3000`.

Expected:
- Search bar visible above filters (rounded pill input)
- "All tags" dropdown visible in filters row
- Open modal — "Tags" field visible with a styled input area at the bottom of the form
- Both light and dark themes show the new elements correctly

- [ ] **Step 6: Commit**

```bash
git add frontend/index.html frontend/css/style.css
git commit -m "feat: add search bar, tag filter, and tag input field to HTML/CSS"
```

---

## Task 5: Frontend JS

**Files:**
- Modify: `frontend/js/kanban.js`

**Interfaces:**
- Consumes: `GET /api/tags` → `[{id, name}]` (Task 2)
- Consumes: `GET /api/tasks` → tasks with `tags: [{id, name}]` (Task 3)
- Consumes: DOM elements from Task 4: `#search-input`, `#filter-tag`, `#form-tags-chips`, `#form-tag-input`

- [ ] **Step 1: Add `editingTags` state variable**

At the top of `frontend/js/kanban.js`, alongside `let editingTask = null;`, add:

```js
let editingTags = [];
```

- [ ] **Step 2: Add `renderTagChips` and `addTag` helpers**

Add these two functions before `renderCard`:

```js
const renderTagChips = () => {
  const wrap = document.getElementById('form-tags-chips');
  if (!wrap) return;
  wrap.innerHTML = editingTags.map((name, i) =>
    `<span class="tag-chip">${name}<button type="button" data-i="${i}">&times;</button></span>`
  ).join('');
  wrap.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
      editingTags.splice(Number(btn.dataset.i), 1);
      renderTagChips();
    });
  });
};

const addTag = (name) => {
  const trimmed = name.trim().toLowerCase();
  if (trimmed && !editingTags.includes(trimmed)) {
    editingTags.push(trimmed);
    renderTagChips();
  }
};
```

- [ ] **Step 3: Update `renderCard` to show tag chips**

In the `renderCard` function, after `const dueDateHtml = ...`, add:

```js
  const tagsHtml = task.tags && task.tags.length
    ? `<div class="card-tags">${task.tags.map(t =>
        `<span class="tag-chip" data-id="${t.id}">${t.name}</span>`
      ).join('')}</div>`
    : '';
```

Update `card.innerHTML` to include `${tagsHtml}` after `${dueDateHtml ? `<div class="card-footer">${dueDateHtml}</div>` : ''}`:

```js
  card.innerHTML = `
    <div class="card-header">
      <span class="priority priority-${task.priority}">${task.priority}</span>
      ${categoryHtml}
    </div>
    <div class="card-title">${task.title}</div>
    ${task.description ? `<div class="card-desc">${task.description}</div>` : ''}
    ${tagsHtml}
    <div class="card-footer">${dueDateHtml}</div>
  `;
```

After `card.addEventListener('dragend', ...)`, add click handlers for tag chips:

```js
  card.querySelectorAll('.tag-chip').forEach(chip => {
    chip.addEventListener('click', (e) => {
      e.stopPropagation();
      const tagFilter = document.getElementById('filter-tag');
      tagFilter.value = chip.dataset.id;
      loadTasks();
    });
  });
```

- [ ] **Step 4: Update `loadTasks` to include search and tag params**

Replace the existing `loadTasks` function:

```js
const loadTasks = async () => {
  const status   = document.getElementById('filter-status').value;
  const category = document.getElementById('filter-category').value;
  const priority = document.getElementById('filter-priority').value;
  const tag      = document.getElementById('filter-tag').value;
  const search   = document.getElementById('search-input').value.trim();

  const params = new URLSearchParams();
  if (status)   params.set('status', status);
  if (category) params.set('category_id', category);
  if (priority) params.set('priority', priority);
  if (tag)      params.set('tag_id', tag);
  if (search)   params.set('search', search);

  const tasks = await api.get('/tasks?' + params.toString());
  if (tasks) renderBoard(tasks);
};
```

- [ ] **Step 5: Update `openModal` to pre-populate tags**

In `openModal`, after `document.getElementById('task-form').reset();`, add:

```js
  editingTags = task ? (task.tags || []).map(t => t.name) : [];
  renderTagChips();
```

- [ ] **Step 6: Update form submit handler to include tags**

In the `task-form` submit handler, update the `data` object to include `tags`:

```js
    const data = {
      title:       document.getElementById('form-title').value,
      description: document.getElementById('form-description').value || null,
      status:      document.getElementById('form-status').value,
      priority:    document.getElementById('form-priority').value,
      due_date:    document.getElementById('form-due-date').value || null,
      category_id: document.getElementById('form-category').value || null,
      tags:        editingTags,
    };
```

- [ ] **Step 7: Update `DOMContentLoaded` handler — populate tag filter, search debounce, tag input**

In the `DOMContentLoaded` async handler, after loading categories, add tag loading:

```js
  const tags = await api.get('/tags');
  if (tags) {
    const tagFilter = document.getElementById('filter-tag');
    tags.forEach(t => {
      const opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = t.name;
      tagFilter.appendChild(opt);
    });
  }
```

Add search debounce (after `setupDropZones()`):

```js
  let searchDebounce = null;
  document.getElementById('search-input').addEventListener('input', () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(loadTasks, 300);
  });
```

Add tag filter change listener alongside the existing filter listeners:

```js
  ['filter-status', 'filter-category', 'filter-priority', 'filter-tag'].forEach(id => {
    document.getElementById(id).addEventListener('change', loadTasks);
  });
```

Remove the old `['filter-status', 'filter-category', 'filter-priority']` forEach block (it is replaced by the one above).

Add tag input keydown handler:

```js
  document.getElementById('form-tag-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(e.target.value);
      e.target.value = '';
    }
  });
```

- [ ] **Step 8: Verify full feature in browser**

Run `npm start`, open `http://localhost:3000` (log in first).

Test the following:
1. Create a task with tags `bug, urgent` — chips appear in modal while typing, task card shows grey tag chips
2. Click a tag chip on a card — board filters to tasks with that tag, filter dropdown updates
3. Type in search box — board filters after 300ms pause, searches title/description
4. Edit an existing task — existing tags pre-populated as chips, can add/remove
5. Set a tag to empty `[]` on update — tags cleared from card
6. Works in both light and dark themes

- [ ] **Step 9: Run backend tests to confirm no regressions**

```
npm test
```

Expected: all 33 tests pass.

- [ ] **Step 10: Commit**

```bash
git add frontend/js/kanban.js
git commit -m "feat: tag chips on cards, search debounce, tag input in modal"
```

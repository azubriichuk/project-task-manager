# Subtasks + Comments (Phase 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add subtasks (checkable, drag-to-reorder) and Markdown comments to tasks, displayed in a slide-in right sidebar without leaving the Kanban board.

**Architecture:** Two new DB tables (`subtasks`, `comments`) with cascade-on-delete FKs to tasks. Two new API route groups (`/api/tasks/:taskId/subtasks`, `/api/tasks/:taskId/comments`) mounted with `mergeParams: true` routers so the parent `:taskId` param is available in controllers. New `frontend/js/sidebar.js` handles all sidebar logic; `kanban.js` is modified to route card clicks to the sidebar instead of the edit modal.

**Tech Stack:** Node.js + Express (existing), MySQL2 (existing), vanilla JS (existing), marked.js from CDN (new, no npm install)

## Global Constraints

- No new npm packages — marked.js via CDN only
- All routes require auth middleware (`middleware/auth.js`) — sets `req.userId`
- Authorization for subtasks/comments: always check `tasks.user_id = req.userId` first — return 404 if task not owned
- `PUT /reorder` must be registered BEFORE `PUT /:id` in Express subtasks router (prevents `"reorder"` matching `:id`)
- Child routers must use `express.Router({ mergeParams: true })` so `:taskId` from parent is available
- Test pattern: `jest.mock('../db', () => ({ execute: jest.fn() }))` + `beforeEach(() => pool.execute.mockReset())`
- `parseTags` in tasksController passes through unknown fields via `...rest` — subtask counts flow through automatically

---

## File Map

**Created:**
- `controllers/subtasksController.js` — getAll, create, update, remove, reorder
- `routes/subtasks.js` — Router({ mergeParams: true }), mounts subtask handlers
- `tests/subtasks.test.js` — 9 tests
- `controllers/commentsController.js` — getAll, create, update, remove
- `routes/comments.js` — Router({ mergeParams: true }), mounts comment handlers
- `tests/comments.test.js` — 9 tests
- `frontend/js/sidebar.js` — openSidebar, closeSidebar, load/render subtasks + comments

**Modified:**
- `database.sql` — append subtasks + comments table DDL
- `server.js` — mount `/api/tasks/:taskId/subtasks` and `/api/tasks/:taskId/comments`
- `controllers/tasksController.js` — add `subtask_count` + `subtask_done` correlated subqueries to `getAll`
- `tests/tasks.test.js` — 1 new test for subtask counts
- `frontend/index.html` — add sidebar div, marked.js CDN, sidebar.js script
- `frontend/css/style.css` — append ~150 lines of sidebar + subtask + comment CSS
- `frontend/js/kanban.js` — card click → openSidebar, progress bar on cards, close sidebar on task edit

---

### Task 1: Database Schema

**Files:**
- Modify: `database.sql` (append 2 tables)
- Create then delete: `migrate-phase3.js` (one-off migration script)

**Interfaces:**
- Produces: `subtasks(id, task_id, title, status, position, created_at)`, `comments(id, task_id, user_id, body, created_at, updated_at)` — all later tasks depend on these tables existing

- [ ] **Step 1: Append DDL to database.sql**

Add to the end of `database.sql`:

```sql
CREATE TABLE subtasks (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  task_id    INT NOT NULL,
  title      VARCHAR(255) NOT NULL,
  status     ENUM('todo','done') NOT NULL DEFAULT 'todo',
  position   INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE TABLE comments (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  task_id    INT NOT NULL,
  user_id    INT NOT NULL,
  body       TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

- [ ] **Step 2: Create migration script**

Create `migrate-phase3.js` at project root:

```js
require('dotenv').config();
const mysql = require('mysql2/promise');

async function run() {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  await db.execute(`
    CREATE TABLE IF NOT EXISTS subtasks (
      id         INT AUTO_INCREMENT PRIMARY KEY,
      task_id    INT NOT NULL,
      title      VARCHAR(255) NOT NULL,
      status     ENUM('todo','done') NOT NULL DEFAULT 'todo',
      position   INT NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
    )
  `);
  await db.execute(`
    CREATE TABLE IF NOT EXISTS comments (
      id         INT AUTO_INCREMENT PRIMARY KEY,
      task_id    INT NOT NULL,
      user_id    INT NOT NULL,
      body       TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
  await db.end();
  console.log('Migration complete');
}

run().catch(err => { console.error(err); process.exit(1); });
```

- [ ] **Step 3: Run migration**

```
node migrate-phase3.js
```

Expected output:
```
Migration complete
```

- [ ] **Step 4: Delete migration script and commit**

```bash
git rm migrate-phase3.js 2>/dev/null; rm -f migrate-phase3.js
git add database.sql
git commit -m "feat: add subtasks and comments tables"
```

---

### Task 2: Subtasks API

**Files:**
- Create: `controllers/subtasksController.js`
- Create: `routes/subtasks.js`
- Create: `tests/subtasks.test.js`
- Modify: `server.js` (add 1 line — mount subtasks router)

**Interfaces:**
- Consumes: `middleware/auth.js` (sets `req.userId`), `db.js` (pool.execute)
- Produces:
  - `GET  /api/tasks/:taskId/subtasks` → `[{id, title, status, position}]`
  - `POST /api/tasks/:taskId/subtasks` body `{title}` → `{id, title, status:'todo', position}` 201
  - `PUT  /api/tasks/:taskId/subtasks/reorder` body `[{id, position}]` → `{ok:true}` 200
  - `PUT  /api/tasks/:taskId/subtasks/:id` body `{title?, status?}` → updated subtask
  - `DELETE /api/tasks/:taskId/subtasks/:id` → 204

- [ ] **Step 1: Write failing tests**

Create `tests/subtasks.test.js`:

```js
jest.mock('../db', () => ({ execute: jest.fn() }));
process.env.JWT_SECRET = 'testsecret';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../server');
const pool = require('../db');

const token = jwt.sign({ userId: 1 }, 'testsecret');
const auth = { Authorization: `Bearer ${token}` };

describe('GET /api/tasks/:taskId/subtasks', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 401 without token', async () => {
    const res = await request(app).get('/api/tasks/1/subtasks');
    expect(res.status).toBe(401);
  });

  it('returns 404 when task not owned by user', async () => {
    pool.execute.mockResolvedValueOnce([[]]); // getTask: not found
    const res = await request(app).get('/api/tasks/1/subtasks').set(auth);
    expect(res.status).toBe(404);
  });

  it('returns subtasks ordered by position', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])   // getTask
      .mockResolvedValueOnce([[
        { id: 1, title: 'First',  status: 'done', position: 0 },
        { id: 2, title: 'Second', status: 'todo', position: 1 },
      ]]);
    const res = await request(app).get('/api/tasks/1/subtasks').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].title).toBe('First');
    expect(res.body[1].position).toBe(1);
  });
});

describe('POST /api/tasks/:taskId/subtasks', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 400 without title', async () => {
    const res = await request(app).post('/api/tasks/1/subtasks').set(auth).send({});
    expect(res.status).toBe(400);
  });

  it('creates a subtask at next position', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])       // getTask
      .mockResolvedValueOnce([[{ maxPos: 1 }]])   // MAX(position)
      .mockResolvedValueOnce([{ insertId: 5 }]);  // INSERT
    const res = await request(app)
      .post('/api/tasks/1/subtasks').set(auth).send({ title: 'New subtask' });
    expect(res.status).toBe(201);
    expect(res.body.title).toBe('New subtask');
    expect(res.body.status).toBe('todo');
    expect(res.body.position).toBe(2);
  });
});

describe('PUT /api/tasks/:taskId/subtasks/:id', () => {
  beforeEach(() => pool.execute.mockReset());

  it('toggles status from todo to done', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([[{ id: 3, title: 'Test', status: 'todo', position: 0 }]])
      .mockResolvedValueOnce([{}]);
    const res = await request(app)
      .put('/api/tasks/1/subtasks/3').set(auth).send({ status: 'done' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('done');
    expect(res.body.title).toBe('Test');
  });
});

describe('DELETE /api/tasks/:taskId/subtasks/:id', () => {
  beforeEach(() => pool.execute.mockReset());

  it('deletes a subtask', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);
    const res = await request(app).delete('/api/tasks/1/subtasks/3').set(auth);
    expect(res.status).toBe(204);
  });

  it('returns 404 when subtask not found', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([{ affectedRows: 0 }]);
    const res = await request(app).delete('/api/tasks/1/subtasks/99').set(auth);
    expect(res.status).toBe(404);
  });
});

describe('PUT /api/tasks/:taskId/subtasks/reorder', () => {
  beforeEach(() => pool.execute.mockReset());

  it('reorders subtasks and returns ok', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])  // getTask
      .mockResolvedValueOnce([{}])            // UPDATE item 1
      .mockResolvedValueOnce([{}]);           // UPDATE item 2
    const res = await request(app)
      .put('/api/tasks/1/subtasks/reorder')
      .set(auth)
      .send([{ id: 1, position: 1 }, { id: 2, position: 0 }]);
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
});
```

- [ ] **Step 2: Run tests — confirm 9 failures**

```
npx jest tests/subtasks.test.js --no-coverage
```

Expected: 9 failed (module not found errors are fine here)

- [ ] **Step 3: Create controller**

Create `controllers/subtasksController.js`:

```js
const pool = require('../db');

const getTask = async (taskId, userId) => {
  const [[task]] = await pool.execute(
    'SELECT id FROM tasks WHERE id = ? AND user_id = ?',
    [taskId, userId]
  );
  return task || null;
};

const getAll = async (req, res) => {
  try {
    if (!await getTask(req.params.taskId, req.userId))
      return res.status(404).json({ error: 'Task not found' });
    const [rows] = await pool.execute(
      'SELECT id, title, status, position FROM subtasks WHERE task_id = ? ORDER BY position ASC',
      [req.params.taskId]
    );
    res.json(rows);
  } catch { res.status(500).json({ error: 'Server error' }); }
};

const create = async (req, res) => {
  const { title } = req.body;
  if (!title) return res.status(400).json({ error: 'title required' });
  try {
    if (!await getTask(req.params.taskId, req.userId))
      return res.status(404).json({ error: 'Task not found' });
    const [[{ maxPos }]] = await pool.execute(
      'SELECT COALESCE(MAX(position), -1) AS maxPos FROM subtasks WHERE task_id = ?',
      [req.params.taskId]
    );
    const position = maxPos + 1;
    const [result] = await pool.execute(
      'INSERT INTO subtasks (task_id, title, position) VALUES (?, ?, ?)',
      [req.params.taskId, title, position]
    );
    res.status(201).json({ id: result.insertId, title, status: 'todo', position });
  } catch { res.status(500).json({ error: 'Server error' }); }
};

const update = async (req, res) => {
  const { title, status } = req.body;
  try {
    if (!await getTask(req.params.taskId, req.userId))
      return res.status(404).json({ error: 'Task not found' });
    const [[subtask]] = await pool.execute(
      'SELECT id, title, status, position FROM subtasks WHERE id = ? AND task_id = ?',
      [req.params.id, req.params.taskId]
    );
    if (!subtask) return res.status(404).json({ error: 'Subtask not found' });
    const newTitle  = title  !== undefined ? title  : subtask.title;
    const newStatus = status !== undefined ? status : subtask.status;
    await pool.execute(
      'UPDATE subtasks SET title = ?, status = ? WHERE id = ?',
      [newTitle, newStatus, req.params.id]
    );
    res.json({ id: subtask.id, title: newTitle, status: newStatus, position: subtask.position });
  } catch { res.status(500).json({ error: 'Server error' }); }
};

const remove = async (req, res) => {
  try {
    if (!await getTask(req.params.taskId, req.userId))
      return res.status(404).json({ error: 'Task not found' });
    const [result] = await pool.execute(
      'DELETE FROM subtasks WHERE id = ? AND task_id = ?',
      [req.params.id, req.params.taskId]
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Subtask not found' });
    res.status(204).send();
  } catch { res.status(500).json({ error: 'Server error' }); }
};

const reorder = async (req, res) => {
  const items = req.body;
  if (!Array.isArray(items)) return res.status(400).json({ error: 'Expected array' });
  try {
    if (!await getTask(req.params.taskId, req.userId))
      return res.status(404).json({ error: 'Task not found' });
    for (const { id, position } of items) {
      await pool.execute(
        'UPDATE subtasks SET position = ? WHERE id = ? AND task_id = ?',
        [position, id, req.params.taskId]
      );
    }
    res.json({ ok: true });
  } catch { res.status(500).json({ error: 'Server error' }); }
};

module.exports = { getAll, create, update, remove, reorder };
```

- [ ] **Step 4: Create route file**

Create `routes/subtasks.js`:

```js
const express = require('express');
const router = express.Router({ mergeParams: true });
const auth = require('../middleware/auth');
const { getAll, create, update, remove, reorder } = require('../controllers/subtasksController');

router.use(auth);
router.get('/', getAll);
router.post('/', create);
router.put('/reorder', reorder);
router.put('/:id', update);
router.delete('/:id', remove);

module.exports = router;
```

- [ ] **Step 5: Mount in server.js**

In `server.js`, after line 19 (`app.use('/api/tags', ...)`), add:

```js
app.use('/api/tasks/:taskId/subtasks', require('./routes/subtasks'));
```

- [ ] **Step 6: Run tests — confirm 9 pass**

```
npx jest tests/subtasks.test.js --no-coverage
```

Expected: 9 passed

- [ ] **Step 7: Run full suite — confirm no regressions**

```
npx jest --no-coverage
```

Expected: all previously passing tests still pass + 9 new = 42 total

- [ ] **Step 8: Commit**

```bash
git add controllers/subtasksController.js routes/subtasks.js tests/subtasks.test.js server.js
git commit -m "feat: subtasks CRUD + reorder endpoint"
```

---

### Task 3: Comments API

**Files:**
- Create: `controllers/commentsController.js`
- Create: `routes/comments.js`
- Create: `tests/comments.test.js`
- Modify: `server.js` (add 1 line — mount comments router)

**Interfaces:**
- Consumes: `middleware/auth.js`, `db.js`
- Produces:
  - `GET    /api/tasks/:taskId/comments` → `[{id, body, user_id, created_at, updated_at}]` ordered ASC
  - `POST   /api/tasks/:taskId/comments` body `{body}` → created comment object 201
  - `PUT    /api/tasks/:taskId/comments/:id` body `{body}` → updated comment, 403 if not owner
  - `DELETE /api/tasks/:taskId/comments/:id` → 204, 403 if not owner

- [ ] **Step 1: Write failing tests**

Create `tests/comments.test.js`:

```js
jest.mock('../db', () => ({ execute: jest.fn() }));
process.env.JWT_SECRET = 'testsecret';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../server');
const pool = require('../db');

const token = jwt.sign({ userId: 1 }, 'testsecret');
const auth = { Authorization: `Bearer ${token}` };

describe('GET /api/tasks/:taskId/comments', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 401 without token', async () => {
    const res = await request(app).get('/api/tasks/1/comments');
    expect(res.status).toBe(401);
  });

  it('returns 404 when task not owned', async () => {
    pool.execute.mockResolvedValueOnce([[]]); // getTask: not found
    const res = await request(app).get('/api/tasks/1/comments').set(auth);
    expect(res.status).toBe(404);
  });

  it('returns comments ordered by created_at', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([[
        { id: 1, body: 'Hello', user_id: 1, created_at: '2026-01-01', updated_at: '2026-01-01' },
      ]]);
    const res = await request(app).get('/api/tasks/1/comments').set(auth);
    expect(res.status).toBe(200);
    expect(res.body[0].body).toBe('Hello');
  });
});

describe('POST /api/tasks/:taskId/comments', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 400 without body', async () => {
    const res = await request(app).post('/api/tasks/1/comments').set(auth).send({});
    expect(res.status).toBe(400);
  });

  it('creates a comment and returns it', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])      // getTask
      .mockResolvedValueOnce([{ insertId: 7 }])  // INSERT
      .mockResolvedValueOnce([[{ id: 7, body: 'Hello', user_id: 1, created_at: '2026-06-17', updated_at: '2026-06-17' }]]);
    const res = await request(app)
      .post('/api/tasks/1/comments').set(auth).send({ body: 'Hello' });
    expect(res.status).toBe(201);
    expect(res.body.body).toBe('Hello');
    expect(res.body.user_id).toBe(1);
  });
});

describe('PUT /api/tasks/:taskId/comments/:id', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 403 when editing another users comment', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])              // getTask
      .mockResolvedValueOnce([[{ id: 5, user_id: 2 }]]); // comment owned by user 2
    const res = await request(app)
      .put('/api/tasks/1/comments/5').set(auth).send({ body: 'Hacked' });
    expect(res.status).toBe(403);
  });

  it('edits own comment', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])              // getTask
      .mockResolvedValueOnce([[{ id: 5, user_id: 1 }]]) // comment owned by user 1
      .mockResolvedValueOnce([{}])                        // UPDATE
      .mockResolvedValueOnce([[{ id: 5, body: 'Updated', user_id: 1, created_at: '2026-06-17', updated_at: '2026-06-17' }]]);
    const res = await request(app)
      .put('/api/tasks/1/comments/5').set(auth).send({ body: 'Updated' });
    expect(res.status).toBe(200);
    expect(res.body.body).toBe('Updated');
  });
});

describe('DELETE /api/tasks/:taskId/comments/:id', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 403 when deleting another users comment', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([[{ id: 5, user_id: 2 }]]);
    const res = await request(app).delete('/api/tasks/1/comments/5').set(auth);
    expect(res.status).toBe(403);
  });

  it('deletes own comment and returns 204', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([[{ id: 5, user_id: 1 }]])
      .mockResolvedValueOnce([{}]);
    const res = await request(app).delete('/api/tasks/1/comments/5').set(auth);
    expect(res.status).toBe(204);
  });
});
```

- [ ] **Step 2: Run tests — confirm 9 failures**

```
npx jest tests/comments.test.js --no-coverage
```

Expected: 9 failed

- [ ] **Step 3: Create controller**

Create `controllers/commentsController.js`:

```js
const pool = require('../db');

const getTask = async (taskId, userId) => {
  const [[task]] = await pool.execute(
    'SELECT id FROM tasks WHERE id = ? AND user_id = ?',
    [taskId, userId]
  );
  return task || null;
};

const getAll = async (req, res) => {
  try {
    if (!await getTask(req.params.taskId, req.userId))
      return res.status(404).json({ error: 'Task not found' });
    const [rows] = await pool.execute(
      'SELECT id, body, user_id, created_at, updated_at FROM comments WHERE task_id = ? ORDER BY created_at ASC',
      [req.params.taskId]
    );
    res.json(rows);
  } catch { res.status(500).json({ error: 'Server error' }); }
};

const create = async (req, res) => {
  const { body } = req.body;
  if (!body || !body.trim()) return res.status(400).json({ error: 'body required' });
  try {
    if (!await getTask(req.params.taskId, req.userId))
      return res.status(404).json({ error: 'Task not found' });
    const [result] = await pool.execute(
      'INSERT INTO comments (task_id, user_id, body) VALUES (?, ?, ?)',
      [req.params.taskId, req.userId, body.trim()]
    );
    const [[comment]] = await pool.execute(
      'SELECT id, body, user_id, created_at, updated_at FROM comments WHERE id = ?',
      [result.insertId]
    );
    res.status(201).json(comment);
  } catch { res.status(500).json({ error: 'Server error' }); }
};

const update = async (req, res) => {
  const { body } = req.body;
  if (!body || !body.trim()) return res.status(400).json({ error: 'body required' });
  try {
    if (!await getTask(req.params.taskId, req.userId))
      return res.status(404).json({ error: 'Task not found' });
    const [[comment]] = await pool.execute(
      'SELECT id, user_id FROM comments WHERE id = ? AND task_id = ?',
      [req.params.id, req.params.taskId]
    );
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    if (comment.user_id !== req.userId) return res.status(403).json({ error: 'Forbidden' });
    await pool.execute('UPDATE comments SET body = ? WHERE id = ?', [body.trim(), req.params.id]);
    const [[updated]] = await pool.execute(
      'SELECT id, body, user_id, created_at, updated_at FROM comments WHERE id = ?',
      [req.params.id]
    );
    res.json(updated);
  } catch { res.status(500).json({ error: 'Server error' }); }
};

const remove = async (req, res) => {
  try {
    if (!await getTask(req.params.taskId, req.userId))
      return res.status(404).json({ error: 'Task not found' });
    const [[comment]] = await pool.execute(
      'SELECT id, user_id FROM comments WHERE id = ? AND task_id = ?',
      [req.params.id, req.params.taskId]
    );
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    if (comment.user_id !== req.userId) return res.status(403).json({ error: 'Forbidden' });
    await pool.execute('DELETE FROM comments WHERE id = ?', [req.params.id]);
    res.status(204).send();
  } catch { res.status(500).json({ error: 'Server error' }); }
};

module.exports = { getAll, create, update, remove };
```

- [ ] **Step 4: Create route file**

Create `routes/comments.js`:

```js
const express = require('express');
const router = express.Router({ mergeParams: true });
const auth = require('../middleware/auth');
const { getAll, create, update, remove } = require('../controllers/commentsController');

router.use(auth);
router.get('/', getAll);
router.post('/', create);
router.put('/:id', update);
router.delete('/:id', remove);

module.exports = router;
```

- [ ] **Step 5: Mount in server.js**

After the subtasks mount line added in Task 2, add:

```js
app.use('/api/tasks/:taskId/comments', require('./routes/comments'));
```

`server.js` lines 16–20 should now look like:

```js
app.use('/api/auth', require('./routes/auth'));
app.use('/api/tasks', require('./routes/tasks'));
app.use('/api/categories', require('./routes/categories'));
app.use('/api/tags', require('./routes/tags'));
app.use('/api/tasks/:taskId/subtasks', require('./routes/subtasks'));
app.use('/api/tasks/:taskId/comments', require('./routes/comments'));
```

- [ ] **Step 6: Run tests — confirm 9 pass**

```
npx jest tests/comments.test.js --no-coverage
```

Expected: 9 passed

- [ ] **Step 7: Run full suite — confirm no regressions**

```
npx jest --no-coverage
```

Expected: 51 total tests passing (33 original + 9 subtasks + 9 comments)

- [ ] **Step 8: Commit**

```bash
git add controllers/commentsController.js routes/comments.js tests/comments.test.js server.js
git commit -m "feat: comments CRUD endpoint with ownership checks"
```

---

### Task 4: Extend GET /api/tasks with subtask counts

**Files:**
- Modify: `controllers/tasksController.js` (add 2 correlated subqueries)
- Modify: `tests/tasks.test.js` (append 1 new test)

**Interfaces:**
- Consumes: `subtasks` table (created in Task 1)
- Produces: every task object from `GET /api/tasks` gains `subtask_count: number` and `subtask_done: number`. Used by Task 7 to render progress bars on cards. The `parseTags` function passes these through via `...rest` — no changes to parseTags needed.

- [ ] **Step 1: Write failing test**

Open `tests/tasks.test.js`. At the end of the file, find or append a `describe('GET /api/tasks')` block. Add this test inside it:

```js
it('includes subtask_count and subtask_done in task response', async () => {
  pool.execute.mockResolvedValueOnce([[{
    id: 1, title: 'Task', status: 'todo', priority: 'medium',
    category_name: null, category_color: null,
    tag_ids: null, tag_names: null,
    subtask_count: 3, subtask_done: 1,
  }]]);
  const res = await request(app).get('/api/tasks').set(auth);
  expect(res.status).toBe(200);
  expect(res.body[0].subtask_count).toBe(3);
  expect(res.body[0].subtask_done).toBe(1);
});
```

- [ ] **Step 2: Run the new test — confirm it fails**

```
npx jest tests/tasks.test.js --no-coverage -t "subtask_count"
```

Expected: FAIL — `subtask_count` is undefined in the response

- [ ] **Step 3: Add subqueries to getAll in tasksController.js**

In `controllers/tasksController.js`, find the `getAll` function. Replace the `let query = \`...\`` block (lines ~45–53) with:

```js
let query = `
  SELECT t.*, c.name AS category_name, c.color AS category_color,
    (SELECT GROUP_CONCAT(tg.id ORDER BY tg.id SEPARATOR ',')
     FROM task_tags tt JOIN tags tg ON tt.tag_id = tg.id WHERE tt.task_id = t.id) AS tag_ids,
    (SELECT GROUP_CONCAT(tg.name ORDER BY tg.id SEPARATOR '|||')
     FROM task_tags tt JOIN tags tg ON tt.tag_id = tg.id WHERE tt.task_id = t.id) AS tag_names,
    (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id) AS subtask_count,
    (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id AND s.status = 'done') AS subtask_done
  FROM tasks t
  LEFT JOIN categories c ON t.category_id = c.id
  WHERE t.user_id = ?
`;
```

- [ ] **Step 4: Run all tests — confirm 52 pass**

```
npx jest --no-coverage
```

Expected: 52 tests passing (51 previous + 1 new)

- [ ] **Step 5: Commit**

```bash
git add controllers/tasksController.js tests/tasks.test.js
git commit -m "feat: include subtask_count and subtask_done in GET /api/tasks"
```

---

### Task 5: Frontend HTML + CSS

**Files:**
- Modify: `frontend/index.html` (add sidebar div, marked.js CDN, sidebar.js script)
- Modify: `frontend/css/style.css` (append sidebar, subtask, comment CSS)

**Interfaces:**
- Produces: sidebar DOM structure that Tasks 6 and 7 reference by element IDs
- Produces: CSS classes used by sidebar.js and kanban.js

The sidebar uses these existing CSS variables (already defined in style.css):
`--bg`, `--bg-surface`, `--text`, `--text-muted`, `--border`, `--accent`, `--accent-hover`, `--shadow`, `--danger`

- [ ] **Step 1: Add sidebar HTML + scripts to index.html**

Replace the closing script section of `frontend/index.html`. The current ending is:

```html
  <script src="js/theme.js"></script>
  <script src="js/api.js"></script>
  <script src="js/auth.js"></script>
  <script src="js/kanban.js"></script>
</body>
</html>
```

Replace with:

```html
  <div id="sidebar" class="sidebar">
    <div class="sidebar-header">
      <div class="sidebar-task-info">
        <h2 id="sidebar-title"></h2>
        <p id="sidebar-description" class="sidebar-description"></p>
        <div class="sidebar-meta">
          <span id="sidebar-status"></span>
          <span id="sidebar-priority"></span>
          <span id="sidebar-due"></span>
        </div>
        <button id="sidebar-edit-btn" class="btn-secondary">Edit task</button>
      </div>
      <button id="sidebar-close" class="sidebar-close">&times;</button>
    </div>

    <div class="sidebar-section">
      <div class="sidebar-section-header">
        <h3>Subtasks <span id="subtask-progress-label"></span></h3>
        <button id="subtask-add-btn" class="btn-icon">+</button>
      </div>
      <div class="subtask-progress-bar-wrap">
        <div id="subtask-progress-bar" class="subtask-progress-bar"></div>
      </div>
      <ul id="subtask-list" class="subtask-list"></ul>
      <div id="subtask-new-wrap" class="subtask-new-wrap" style="display:none">
        <input id="subtask-new-input" type="text" placeholder="Subtask title">
        <button id="subtask-new-save">Add</button>
        <button id="subtask-new-cancel" type="button">Cancel</button>
      </div>
    </div>

    <div class="sidebar-section">
      <div class="sidebar-section-header">
        <h3>Comments</h3>
        <button id="comment-add-btn" class="btn-icon">+</button>
      </div>
      <div id="comment-list" class="comment-list"></div>
      <div id="comment-new-wrap" class="comment-new-wrap" style="display:none">
        <textarea id="comment-new-input" placeholder="Write a comment... (Markdown supported)"></textarea>
        <div class="comment-new-actions">
          <button id="comment-new-save">Add comment</button>
          <button id="comment-new-cancel" type="button">Cancel</button>
        </div>
      </div>
    </div>
  </div>

  <script src="js/theme.js"></script>
  <script src="js/api.js"></script>
  <script src="js/auth.js"></script>
  <script src="js/kanban.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
  <script src="js/sidebar.js"></script>
</body>
</html>
```

- [ ] **Step 2: Append sidebar CSS to style.css**

Add to the end of `frontend/css/style.css`:

```css
/* ── Sidebar ── */
.sidebar {
  position: fixed;
  top: 0;
  right: 0;
  width: 380px;
  height: 100vh;
  background: var(--bg-surface);
  border-left: 1px solid var(--border);
  box-shadow: -4px 0 20px var(--shadow);
  transform: translateX(100%);
  transition: transform 0.25s ease;
  overflow-y: auto;
  z-index: 200;
  display: flex;
  flex-direction: column;
}
.sidebar.open { transform: translateX(0); }

.sidebar-header {
  display: flex;
  align-items: flex-start;
  gap: 1rem;
  padding: 1.5rem;
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  background: var(--bg-surface);
  z-index: 1;
}
.sidebar-task-info { flex: 1; min-width: 0; }

#sidebar-title {
  font-size: 1.05rem;
  font-weight: 600;
  margin: 0 0 0.35rem;
  color: var(--text);
  word-break: break-word;
}
.sidebar-description {
  font-size: 0.875rem;
  color: var(--text-muted);
  margin: 0 0 0.5rem;
  word-break: break-word;
}
.sidebar-meta {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  font-size: 0.78rem;
  color: var(--text-muted);
  margin-bottom: 0.75rem;
  text-transform: capitalize;
}
.sidebar-close {
  background: none;
  border: none;
  font-size: 1.5rem;
  cursor: pointer;
  color: var(--text-muted);
  line-height: 1;
  padding: 0;
  flex-shrink: 0;
  font-family: inherit;
}
.sidebar-close:hover { color: var(--text); }

.btn-secondary {
  background: none;
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 0.3rem 0.75rem;
  font-size: 0.8rem;
  cursor: pointer;
  color: var(--text);
  font-family: inherit;
  transition: background-color 0.15s ease;
}
.btn-secondary:hover { background: var(--bg); }

.sidebar-section {
  padding: 1.25rem 1.5rem;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.sidebar-section:last-child { border-bottom: none; }

.sidebar-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.75rem;
}
.sidebar-section-header h3 {
  font-size: 0.875rem;
  font-weight: 600;
  margin: 0;
  color: var(--text);
}
.btn-icon {
  background: none;
  border: 1px solid var(--border);
  border-radius: 6px;
  width: 26px;
  height: 26px;
  font-size: 1.1rem;
  cursor: pointer;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: inherit;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.btn-icon:hover { background: var(--accent); color: white; border-color: var(--accent); }

/* Subtask progress bar */
.subtask-progress-bar-wrap {
  height: 4px;
  background: var(--border);
  border-radius: 2px;
  margin-bottom: 0.75rem;
  overflow: hidden;
}
.subtask-progress-bar {
  height: 100%;
  background: var(--accent);
  border-radius: 2px;
  width: 0%;
  transition: width 0.3s ease;
}

/* Subtask list */
.subtask-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.subtask-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.3rem 0.4rem;
  border-radius: 6px;
  cursor: default;
  transition: background-color 0.12s ease;
}
.subtask-item:hover { background: var(--bg); }
.subtask-item.dragging { opacity: 0.4; }
.subtask-item.drag-over { background: rgba(99,102,241,0.12); }
.subtask-drag-handle { color: var(--text-muted); font-size: 0.9rem; cursor: grab; user-select: none; flex-shrink: 0; }
.subtask-checkbox { width: 15px; height: 15px; cursor: pointer; accent-color: var(--accent); flex-shrink: 0; }
.subtask-title { flex: 1; font-size: 0.875rem; color: var(--text); }
.subtask-title.done { text-decoration: line-through; color: var(--text-muted); }
.subtask-delete {
  background: none;
  border: none;
  cursor: pointer;
  color: var(--text-muted);
  font-size: 1rem;
  padding: 0 2px;
  opacity: 0;
  transition: opacity 0.12s ease;
  font-family: inherit;
  flex-shrink: 0;
  line-height: 1;
}
.subtask-item:hover .subtask-delete { opacity: 1; }
.subtask-delete:hover { color: var(--danger); }

.subtask-new-wrap { display: flex; gap: 0.5rem; margin-top: 0.5rem; align-items: center; }
.subtask-new-wrap input {
  flex: 1;
  padding: 0.3rem 0.5rem;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg);
  color: var(--text);
  font-size: 0.875rem;
  font-family: inherit;
  outline: none;
  min-width: 0;
}
.subtask-new-wrap input:focus { border-color: var(--accent); }
.subtask-new-wrap button {
  padding: 0.3rem 0.6rem;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: none;
  cursor: pointer;
  font-size: 0.8rem;
  font-family: inherit;
  color: var(--text);
  white-space: nowrap;
  transition: background-color 0.12s ease;
}
.subtask-new-wrap button:first-of-type { background: var(--accent); color: white; border-color: var(--accent); }
.subtask-new-wrap button:first-of-type:hover { background: var(--accent-hover, #5858e0); }
.subtask-new-wrap button:last-child:hover { background: var(--bg); }

/* Comments */
.comment-list { display: flex; flex-direction: column; gap: 1rem; }
.comment-item { font-size: 0.875rem; }
.comment-meta {
  display: flex;
  gap: 0.4rem;
  align-items: center;
  margin-bottom: 0.35rem;
  color: var(--text-muted);
  font-size: 0.78rem;
  flex-wrap: wrap;
}
.comment-edited { font-style: italic; }
.comment-actions { margin-left: auto; display: flex; gap: 0.1rem; }
.comment-action-btn {
  background: none;
  border: none;
  cursor: pointer;
  color: var(--text-muted);
  font-size: 0.8rem;
  padding: 2px 5px;
  font-family: inherit;
  border-radius: 4px;
  transition: color 0.12s ease, background-color 0.12s ease;
}
.comment-action-btn:hover { color: var(--text); background: var(--bg); }
.comment-body { color: var(--text); line-height: 1.55; }
.comment-body p { margin: 0 0 0.35rem; }
.comment-body p:last-child { margin-bottom: 0; }
.comment-body code { background: rgba(107,114,128,0.15); padding: 1px 5px; border-radius: 3px; font-size: 0.82em; }
.comment-body pre { background: rgba(107,114,128,0.1); padding: 0.6rem; border-radius: 6px; overflow-x: auto; font-size: 0.82em; }
.comment-body ul, .comment-body ol { margin: 0 0 0.35rem 1.2rem; }

.comment-edit-wrap { display: flex; flex-direction: column; gap: 0.5rem; }
.comment-edit-wrap textarea,
.comment-new-wrap textarea {
  width: 100%;
  min-height: 80px;
  padding: 0.5rem;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg);
  color: var(--text);
  font-size: 0.875rem;
  font-family: inherit;
  resize: vertical;
  outline: none;
  box-sizing: border-box;
}
.comment-edit-wrap textarea:focus,
.comment-new-wrap textarea:focus { border-color: var(--accent); }

.comment-edit-actions,
.comment-new-actions { display: flex; gap: 0.5rem; }
.comment-edit-actions button,
.comment-new-actions button {
  padding: 0.3rem 0.75rem;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: none;
  cursor: pointer;
  font-size: 0.8rem;
  font-family: inherit;
  color: var(--text);
  transition: background-color 0.12s ease;
}
.comment-edit-actions button:first-child,
.comment-new-actions button:first-child {
  background: var(--accent);
  color: white;
  border-color: var(--accent);
}
.comment-edit-actions button:first-child:hover,
.comment-new-actions button:first-child:hover { background: var(--accent-hover, #5858e0); }

.comment-new-wrap { margin-top: 0.75rem; }
.comment-new-wrap textarea { margin-bottom: 0.5rem; }

/* Kanban card subtask mini-progress */
.subtask-progress {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 0.3rem;
  font-size: 0.72rem;
  color: var(--text-muted);
}
.subtask-progress-mini {
  flex: 1;
  height: 3px;
  background: var(--border);
  border-radius: 2px;
  overflow: hidden;
}
.subtask-progress-mini-bar {
  height: 100%;
  background: var(--accent);
  border-radius: 2px;
}
```

- [ ] **Step 3: Verify HTML structure loads (no console errors)**

Open `http://localhost:3000` in browser. Open DevTools console.
Expected: no errors about missing elements, sidebar div exists in DOM (`document.getElementById('sidebar')` returns an element).

- [ ] **Step 4: Commit**

```bash
git add frontend/index.html frontend/css/style.css
git commit -m "feat: sidebar HTML structure + CSS"
```

---

### Task 6: Frontend JS — sidebar.js

**Files:**
- Create: `frontend/js/sidebar.js`

**Interfaces:**
- Consumes: `window.api` (from api.js — loaded before sidebar.js), `window.loadTasks` (from kanban.js — must be exported), `window.openModal` (from kanban.js), `marked.parse` (from CDN), DOM elements created in Task 5
- Produces: `window.openSidebar(task)` called by kanban.js Task 7

**Important:** `loadTasks` must be callable from sidebar.js. In kanban.js, `loadTasks` is currently a local `const`. Task 7 will export it as `window.loadTasks`. In this task, calls to `loadTasks()` inside sidebar.js will be fine at runtime because Task 7 runs before sidebar.js is committed to production.

- [ ] **Step 1: Create sidebar.js**

Create `frontend/js/sidebar.js`:

```js
let sidebarTask = null;

const openSidebar = (task) => {
  sidebarTask = task;
  document.getElementById('sidebar-title').textContent = task.title;
  document.getElementById('sidebar-description').textContent = task.description || '';
  document.getElementById('sidebar-status').textContent = task.status.replace('_', ' ');
  document.getElementById('sidebar-priority').textContent = task.priority;
  document.getElementById('sidebar-due').textContent = task.due_date ? task.due_date.slice(0, 10) : '';
  loadSubtasks();
  loadComments();
  document.getElementById('sidebar').classList.add('open');
};

const closeSidebar = () => {
  document.getElementById('sidebar').classList.remove('open');
  sidebarTask = null;
};

const loadSubtasks = async () => {
  if (!sidebarTask) return;
  const subtasks = await api.get(`/tasks/${sidebarTask.id}/subtasks`);
  if (Array.isArray(subtasks)) renderSubtasks(subtasks);
};

const renderSubtasks = (subtasks) => {
  const total = subtasks.length;
  const done  = subtasks.filter(s => s.status === 'done').length;

  document.getElementById('subtask-progress-label').textContent = total > 0 ? `${done}/${total}` : '';
  document.getElementById('subtask-progress-bar').style.width =
    total > 0 ? `${Math.round(done / total * 100)}%` : '0%';

  const list = document.getElementById('subtask-list');
  list.innerHTML = '';

  subtasks.forEach(s => {
    const li = document.createElement('li');
    li.className = 'subtask-item';
    li.dataset.id = s.id;
    li.draggable = true;
    li.innerHTML = `
      <span class="subtask-drag-handle">⠿</span>
      <input type="checkbox" class="subtask-checkbox" ${s.status === 'done' ? 'checked' : ''}>
      <span class="subtask-title ${s.status === 'done' ? 'done' : ''}">${s.title}</span>
      <button class="subtask-delete" title="Delete">&times;</button>
    `;

    li.querySelector('.subtask-checkbox').addEventListener('change', async (e) => {
      await api.put(`/tasks/${sidebarTask.id}/subtasks/${s.id}`, {
        status: e.target.checked ? 'done' : 'todo',
      });
      await loadSubtasks();
      loadTasks();
    });

    li.querySelector('.subtask-delete').addEventListener('click', async () => {
      await api.delete(`/tasks/${sidebarTask.id}/subtasks/${s.id}`);
      await loadSubtasks();
      loadTasks();
    });

    li.addEventListener('dragstart', () => li.classList.add('dragging'));
    li.addEventListener('dragend', async () => {
      li.classList.remove('dragging');
      const items = [...list.querySelectorAll('.subtask-item')];
      await api.put(
        `/tasks/${sidebarTask.id}/subtasks/reorder`,
        items.map((el, i) => ({ id: Number(el.dataset.id), position: i }))
      );
    });
    li.addEventListener('dragover', (e) => {
      e.preventDefault();
      const dragging = list.querySelector('.dragging');
      if (!dragging || dragging === li) return;
      const { top, height } = li.getBoundingClientRect();
      list.insertBefore(dragging, e.clientY < top + height / 2 ? li : li.nextSibling);
    });

    list.appendChild(li);
  });
};

const loadComments = async () => {
  if (!sidebarTask) return;
  const comments = await api.get(`/tasks/${sidebarTask.id}/comments`);
  if (Array.isArray(comments)) renderComments(comments);
};

const getUserId = () => {
  const token = localStorage.getItem('token');
  if (!token) return null;
  try { return JSON.parse(atob(token.split('.')[1])).userId; }
  catch { return null; }
};

const formatTimeAgo = (date) => {
  const diff  = Date.now() - date.getTime();
  const mins  = Math.floor(diff / 60000);
  if (mins < 1)  return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
};

const renderComments = (comments) => {
  const list = document.getElementById('comment-list');
  list.innerHTML = '';
  const myId = getUserId();

  comments.forEach(c => {
    const isOwn    = c.user_id === myId;
    const isEdited = c.created_at !== c.updated_at;
    const div = document.createElement('div');
    div.className = 'comment-item';
    div.innerHTML = `
      <div class="comment-meta">
        <span>${isOwn ? 'You' : 'User #' + c.user_id}</span>
        <span>·</span>
        <span>${formatTimeAgo(new Date(c.created_at))}</span>
        ${isEdited ? '<span class="comment-edited">(edited)</span>' : ''}
        ${isOwn ? `<div class="comment-actions">
          <button class="comment-action-btn comment-edit-btn" title="Edit">✎</button>
          <button class="comment-action-btn comment-delete-btn" title="Delete">✕</button>
        </div>` : ''}
      </div>
      <div class="comment-body">${marked.parse(c.body)}</div>
    `;

    if (isOwn) {
      div.querySelector('.comment-edit-btn').addEventListener('click', () => startEditComment(div, c));
      div.querySelector('.comment-delete-btn').addEventListener('click', async () => {
        if (!confirm('Delete this comment?')) return;
        await api.delete(`/tasks/${sidebarTask.id}/comments/${c.id}`);
        loadComments();
      });
    }
    list.appendChild(div);
  });
};

const startEditComment = (div, comment) => {
  div.innerHTML = `
    <div class="comment-edit-wrap">
      <textarea>${comment.body}</textarea>
      <div class="comment-edit-actions">
        <button class="comment-save-btn">Save</button>
        <button class="comment-cancel-btn" type="button">Cancel</button>
      </div>
    </div>
  `;
  div.querySelector('.comment-save-btn').addEventListener('click', async () => {
    const body = div.querySelector('textarea').value.trim();
    if (!body) return;
    await api.put(`/tasks/${sidebarTask.id}/comments/${comment.id}`, { body });
    loadComments();
  });
  div.querySelector('.comment-cancel-btn').addEventListener('click', () => loadComments());
};

window.openSidebar  = openSidebar;
window.closeSidebar = closeSidebar;

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('sidebar-close').addEventListener('click', closeSidebar);

  document.getElementById('sidebar-edit-btn').addEventListener('click', () => {
    if (sidebarTask) openModal(sidebarTask);
  });

  document.getElementById('subtask-add-btn').addEventListener('click', () => {
    document.getElementById('subtask-new-wrap').style.display = 'flex';
    document.getElementById('subtask-new-input').focus();
  });

  document.getElementById('subtask-new-save').addEventListener('click', async () => {
    const title = document.getElementById('subtask-new-input').value.trim();
    if (!title || !sidebarTask) return;
    await api.post(`/tasks/${sidebarTask.id}/subtasks`, { title });
    document.getElementById('subtask-new-input').value = '';
    document.getElementById('subtask-new-wrap').style.display = 'none';
    await loadSubtasks();
    loadTasks();
  });

  document.getElementById('subtask-new-cancel').addEventListener('click', () => {
    document.getElementById('subtask-new-input').value = '';
    document.getElementById('subtask-new-wrap').style.display = 'none';
  });

  document.getElementById('subtask-new-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter')  document.getElementById('subtask-new-save').click();
    if (e.key === 'Escape') document.getElementById('subtask-new-cancel').click();
  });

  document.getElementById('comment-add-btn').addEventListener('click', () => {
    document.getElementById('comment-new-wrap').style.display = 'block';
    document.getElementById('comment-new-input').focus();
  });

  document.getElementById('comment-new-save').addEventListener('click', async () => {
    const body = document.getElementById('comment-new-input').value.trim();
    if (!body || !sidebarTask) return;
    await api.post(`/tasks/${sidebarTask.id}/comments`, { body });
    document.getElementById('comment-new-input').value = '';
    document.getElementById('comment-new-wrap').style.display = 'none';
    loadComments();
  });

  document.getElementById('comment-new-cancel').addEventListener('click', () => {
    document.getElementById('comment-new-input').value = '';
    document.getElementById('comment-new-wrap').style.display = 'none';
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.getElementById('sidebar').classList.contains('open')) {
      closeSidebar();
    }
  });
});
```

- [ ] **Step 2: Commit (will be fully tested after Task 7)**

```bash
git add frontend/js/sidebar.js
git commit -m "feat: sidebar.js — subtasks and comments UI"
```

---

### Task 7: Frontend JS — kanban.js integration

**Files:**
- Modify: `frontend/js/kanban.js`

**Changes:**
1. Export `loadTasks` as `window.loadTasks` so sidebar.js can call it
2. Change card click from `openModal(task)` to `openSidebar(task)`
3. Add subtask progress bar to card HTML
4. Close sidebar when a task edit is saved (task metadata changed)

- [ ] **Step 1: Export loadTasks**

In `kanban.js`, find:

```js
const loadTasks = async () => {
```

Change to:

```js
const loadTasks = window.loadTasks = async () => {
```

- [ ] **Step 2: Change card click to openSidebar**

Find in `renderCard`:

```js
  card.addEventListener('click', () => openModal(task));
```

Replace with:

```js
  card.addEventListener('click', () => openSidebar(task));
```

- [ ] **Step 3: Add subtask progress bar to card HTML**

In `renderCard`, after the `tagsHtml` variable declaration, add:

```js
  const progressHtml = task.subtask_count > 0
    ? `<div class="subtask-progress">
        <div class="subtask-progress-mini">
          <div class="subtask-progress-mini-bar" style="width:${Math.round(task.subtask_done / task.subtask_count * 100)}%"></div>
        </div>
        <span>${task.subtask_done}/${task.subtask_count}</span>
      </div>`
    : '';
```

Then in `card.innerHTML`, add `${progressHtml}` after `${tagsHtml}`:

```js
  card.innerHTML = `
    <div class="card-header">
      <span class="priority priority-${task.priority}">${task.priority}</span>
      ${categoryHtml}
    </div>
    <div class="card-title">${task.title}</div>
    ${task.description ? `<div class="card-desc">${task.description}</div>` : ''}
    ${tagsHtml}
    ${progressHtml}
    <div class="card-footer">${dueDateHtml}</div>
  `;
```

- [ ] **Step 4: Close sidebar after task edit save**

In the `task-form` submit handler, after `closeModal()` and before `await loadTasks()`, add:

```js
    if (typeof closeSidebar !== 'undefined') closeSidebar();
```

The full submit handler should look like:

```js
  document.getElementById('task-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
      title:       document.getElementById('form-title').value,
      description: document.getElementById('form-description').value || null,
      status:      document.getElementById('form-status').value,
      priority:    document.getElementById('form-priority').value,
      due_date:    document.getElementById('form-due-date').value || null,
      category_id: document.getElementById('form-category').value || null,
      tags:        editingTags,
    };
    if (editingTask) {
      await api.put(`/tasks/${editingTask.id}`, data);
    } else {
      await api.post('/tasks', data);
    }
    closeModal();
    if (typeof closeSidebar !== 'undefined') closeSidebar();
    await loadTasks();
  });
```

- [ ] **Step 5: Manual smoke test**

With the dev server running (`node server.js`):

1. Open `http://localhost:3000` and log in
2. Click any task card — sidebar slides in from the right with title, status, priority
3. Click `+` next to Subtasks — inline input appears
4. Type a subtask title, press Enter — subtask appears in the list
5. Check the checkbox — subtask strikethrough, progress bar fills
6. Drag a subtask by the `⠿` handle to a new position — order changes
7. Click `+` next to Comments — textarea appears below
8. Type `**bold** and _italic_`, click "Add comment" — renders as HTML
9. Click `✎` edit button on own comment — textarea pre-filled, save updates it
10. Click `×` on a subtask — subtask disappears
11. Click "Edit task" button — task modal opens for editing
12. Save edited task — sidebar closes, card reflects changes
13. Press Escape — sidebar closes
14. Confirm progress bars appear on cards with subtasks

- [ ] **Step 6: Commit**

```bash
git add frontend/js/kanban.js
git commit -m "feat: wire card clicks to sidebar, add subtask progress on cards"
```

---

## Summary

After all 7 tasks, the test suite has **52 tests** (33 original + 9 subtasks + 9 comments + 1 tasks extension) and the full sidebar feature is functional. Push to `feature/subtasks-comments` and open a PR to main.

```bash
git push origin feature/subtasks-comments
```

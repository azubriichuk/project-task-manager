# Subtasks + Comments — Phase 3 Design

**Date:** 2026-06-17
**Scope:** Subtasks with drag-to-reorder and Comments with Markdown, displayed in a right sidebar.

---

## Goal

Let users break tasks into ordered subtasks (checkable, draggable) and add Markdown-formatted comments — all visible in a slide-in sidebar without leaving the Kanban board.

---

## Database Schema

Two new tables appended to `database.sql`:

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

- `subtasks.position` — integer used for drag-to-reorder; ordered ascending.
- `comments.updated_at` — auto-updated by MySQL; used to show "(edited)" label.
- Both tables CASCADE on task deletion — no orphaned rows.
- Authorization: all subtask and comment access is gated by verifying `tasks.user_id = req.userId` before reading/writing child rows.

---

## Backend

### New files

| File | Responsibility |
|---|---|
| `routes/subtasks.js` | Mount subtask routes under `/api/tasks/:taskId/subtasks` |
| `controllers/subtasksController.js` | CRUD + reorder for subtasks |
| `routes/comments.js` | Mount comment routes under `/api/tasks/:taskId/comments` |
| `controllers/commentsController.js` | CRUD for comments |

### Modified files

| File | Change |
|---|---|
| `server.js` | Mount `/api/tasks/:taskId/subtasks` and `/api/tasks/:taskId/comments` |
| `tests/subtasks.test.js` | New test file (created) |
| `tests/comments.test.js` | New test file (created) |

### Subtasks API — `/api/tasks/:taskId/subtasks`

All routes require auth. Before any operation, verify `SELECT id FROM tasks WHERE id = :taskId AND user_id = :userId` — return 404 if not found.

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/` | — | `[{id, title, status, position}]` ordered by position ASC |
| POST | `/` | `{title}` | `{id, title, status: 'todo', position}` — position = MAX(position)+1 |
| PUT | `/:id` | `{title?, status?}` | Updated subtask object |
| DELETE | `/:id` | — | 204 |
| PUT | `/reorder` | `[{id, position}]` | 200 `{ok: true}` — batch UPDATE positions. **Must be registered before `PUT /:id` in Express** to avoid `reorder` being matched as an id param. |

### Comments API — `/api/tasks/:taskId/comments`

All routes require auth. Same task ownership check as above.

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/` | — | `[{id, body, created_at, updated_at, user_id}]` ordered by created_at ASC |
| POST | `/` | `{body}` | `{id, body, created_at, updated_at, user_id}` |
| PUT | `/:id` | `{body}` | Updated comment — only allowed if `comment.user_id = req.userId`, else 403 |
| DELETE | `/:id` | — | 204 — only allowed if `comment.user_id = req.userId`, else 403 |

### Authorization pattern

```js
// Helper used in both controllers:
const getTaskForUser = async (taskId, userId) => {
  const [[task]] = await pool.execute(
    'SELECT id FROM tasks WHERE id = ? AND user_id = ?',
    [taskId, userId]
  );
  return task || null;
};
```

### Test pattern (same as existing tests)

```js
jest.mock('../db', () => ({ execute: jest.fn() }));
process.env.JWT_SECRET = 'testsecret';
const token = jwt.sign({ userId: 1 }, 'testsecret');
const auth = { Authorization: `Bearer ${token}` };
// beforeEach(() => pool.execute.mockReset())
// pool.execute.mockResolvedValueOnce(...)
```

---

## Frontend

### New files

| File | Responsibility |
|---|---|
| `frontend/js/sidebar.js` | All sidebar logic: open/close, load subtasks+comments, render, drag-to-reorder, Markdown |

### Modified files

| File | Change |
|---|---|
| `frontend/index.html` | Add `<div id="sidebar">` structure; load `marked.js` from CDN; load `sidebar.js` |
| `frontend/css/style.css` | Sidebar panel, subtask items, progress bar, comment items, Markdown styles |
| `frontend/js/kanban.js` | Card click → `openSidebar(task)` instead of `openModal(task)`; `openModal` becomes edit-only, called from sidebar "Edit task" button |

### Sidebar layout

```
┌────────────────────────────────┐
│ Task Title               [×]   │
│ Description text               │
│ todo · high · 2026-06-20       │
│ [Edit task]                    │
├────────────────────────────────┤
│ Subtasks  2/5          [+]     │
│ ████░░░░░░ 40%                 │
│ ⠿ ✓ Write tests                │
│ ⠿ ☐ Fix middleware  ← draggable│
│ ⠿ ☐ Deploy to staging         │
├────────────────────────────────┤
│ Comments               [+]     │
│ You · 2 hours ago              │
│ Need to check **JWT** expiry.  │
│                       [✎] [✕]  │
└────────────────────────────────┘
```

### Sidebar behaviour

- Opens from the right as a fixed panel (380px wide). Board shifts left or overlaps (overlay on mobile).
- Clicking `×` or pressing Escape closes it.
- Clicking a card opens the sidebar for that task. Clicking another card switches to that task.
- The existing task creation modal (`openModal()` with no argument) is still triggered by `+` buttons.
- "Edit task" button in sidebar header calls `openModal(currentTask)` to edit metadata.

### Subtask UI

- Checkbox toggles status via `PUT /subtasks/:id`.
- `+` button shows an inline input at the bottom of the list.
- Drag handle (`⠿`) on the left — HTML5 dragstart/dragover/drop — on drop, sends `PUT /subtasks/reorder` with updated positions.
- Completed subtasks show strikethrough text.

### Progress bar on Kanban cards

When `task.subtaskCount > 0`, render below tags:

```html
<div class="subtask-progress">
  <div class="subtask-progress-bar" style="width: 40%"></div>
  <span>2/5</span>
</div>
```

`subtaskCount` and `subtaskDone` are returned by `GET /api/tasks` — added as correlated subqueries to `tasksController.getAll` (same pattern as `tag_ids`).

### Comments UI

- List of comments ordered oldest-first.
- Each comment: username (or "You"), relative time, rendered Markdown body, Edit/Delete buttons (own comments only).
- Edit: replaces body with a `<textarea>`, Save/Cancel buttons.
- New comment: textarea at the bottom + "Add comment" button.
- Markdown rendered with `marked.js` (CDN, no npm package).

### marked.js

Loaded via CDN in `index.html`:
```html
<script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
```

Used in sidebar.js:
```js
commentEl.innerHTML = marked.parse(comment.body);
```

---

## Out of Scope

- No subtask nesting (subtasks of subtasks)
- No comment attachments or images
- No @mentions or notifications
- No comment reactions
- No subtask due dates or priority
- No subtask assignees

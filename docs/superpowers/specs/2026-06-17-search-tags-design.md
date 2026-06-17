# Search + Tags — Phase 2 Design

**Date:** 2026-06-17
**Scope:** Full-text search across all task fields + free-form tags with many-to-many assignment and click-to-filter.

---

## Goal

Let users find tasks quickly by typing any text (search across title, description, category, tags), and label tasks with multiple free-form tags that can be clicked to filter the board.

---

## Database Schema

Two new tables added to `database.sql`:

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

- Tags are unique per user (no duplicates within one account).
- `task_tags` is a junction table for the many-to-many relationship.
- CASCADE on both foreign keys: deleting a task or tag automatically removes its `task_tags` rows.

---

## Backend

### Existing endpoint changes

**`GET /api/tasks`** — two new optional query params:

| Param | Behaviour |
|---|---|
| `search` | LIKE `%value%` across `t.title`, `t.description`, `c.name` (category), and tag `name` via subquery |
| `tag_id` | Filter tasks that have this tag assigned (JOIN on `task_tags`) |

Both compose with existing `status`, `category_id`, `priority` filters.

Response shape per task gains a `tags` field:
```json
{ "id": 1, "title": "...", "tags": [{"id": 3, "name": "bug"}, {"id": 7, "name": "urgent"}] }
```

Tags are fetched with a GROUP_CONCAT subquery (tag ids and names concatenated separately) to avoid N+1 queries. The controller parses the concatenated strings into `[{id, name}]` arrays per row before sending the response.

**`POST /api/tasks` and `PUT /api/tasks/:id`** — accept optional `tags` field (array of tag name strings):
```json
{ "title": "Fix login", "tags": ["bug", "urgent"] }
```
Backend upserts each tag name (`INSERT IGNORE INTO tags`), then replaces `task_tags` for the task.

### New endpoint

**`GET /api/tags`** — returns all tags belonging to the authenticated user:
```json
[{"id": 3, "name": "bug"}, {"id": 7, "name": "urgent"}]
```
Used by the frontend for the tag filter dropdown. Auth-protected (same middleware).

### New files

| File | Responsibility |
|---|---|
| `routes/tags.js` | `GET /api/tags` route, auth middleware applied |
| `controllers/tagsController.js` | `getAll` — fetch tags for `req.userId` |

### Modified files

| File | Change |
|---|---|
| `controllers/tasksController.js` | `getAll`: add search + tag_id filtering, fetch tags per task; `create`/`update`: accept and persist `tags` array |
| `server.js` | Mount `require('./routes/tags')` at `/api/tags` |
| `database.sql` | Append two new CREATE TABLE statements |

---

## Frontend

### Search bar

- New `<input id="search-input" type="search" placeholder="Search tasks...">` above the filters bar in `index.html`.
- Debounced 300ms: each keystroke schedules `loadTasks`; previous timer cancelled on next keystroke.
- A clear (×) button appears when input is non-empty; clicking it clears and reloads.
- `loadTasks` passes `search` param to `GET /api/tasks` when non-empty.

### Tag filter

- New `<select id="filter-tag">` added to the `.filters` bar alongside existing status/category/priority selects.
- Options populated from `GET /api/tags` on page load (same pattern as category filter).
- Selecting a tag calls `loadTasks` with `tag_id` param.

### Tags on cards

- Each task card renders its `tags` array as small grey pill chips below the card title.
- Clicking a tag chip sets the tag filter select to that tag and calls `loadTasks` — consistent with clicking the dropdown.
- Chips styled with `.tag-chip` CSS class (neutral colour, slightly smaller than category badge).

### Tag input in modal

- New field "Tags" in the task form: a text input where the user types a tag name then presses **Enter** or **,** (comma) to add it.
- Each added tag appears as a removable chip (× button) above the input.
- On form submit, the `tags` array (names) is included in the request body.
- On modal open with an existing task, existing tags are pre-populated as chips.

### Modified files

| File | Change |
|---|---|
| `frontend/index.html` | Add search input, tag filter select, tags field in modal form |
| `frontend/js/kanban.js` | `renderCard`: render tag chips; `loadTasks`: include search + tag params; `openModal`/form submit: tag chip input logic; page load: populate tag filter |
| `frontend/css/style.css` | `.tag-chip`, `.search-bar`, `.tag-input-wrap` styles |

---

## Out of Scope

- No tag colour picker (tags are always neutral grey)
- No tag rename or delete UI (tags are deleted automatically when no tasks use them — cleanup can be a future improvement)
- No autocomplete/suggestion for tag names
- No bulk-tag operations

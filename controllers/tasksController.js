const pool = require('../db');

// fetch one task with its category and tags in a single query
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

// convert GROUP_CONCAT strings from SQL into a tags array
const parseTags = (row) => {
  const { tag_ids, tag_names, ...rest } = row;
  if (!tag_ids) return { ...rest, tags: [] };
  const ids = tag_ids.split(',');
  const names = tag_names.split('|||'); // ||| avoids conflict with commas in tag names
  return { ...rest, tags: ids.map((id, i) => ({ id: Number(id), name: names[i] })) };
};

// replace all tags for a task: delete existing, then re-insert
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

// return all tasks for the current user, with optional filters
const getAll = async (req, res) => {
  try {
    const { status, category_id, priority, search, tag_id } = req.query;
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

// create a new task, optionally with tags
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

// fully update a task including its tags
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

// update only the status field of a task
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

// delete a task and all its subtasks, comments, and tags (cascade in DB)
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

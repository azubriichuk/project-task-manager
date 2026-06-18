const pool = require('../db');

// check that the task exists and belongs to the current user
const getTask = async (taskId, userId) => {
  const [[task]] = await pool.execute(
    'SELECT id FROM tasks WHERE id = ? AND user_id = ?',
    [taskId, userId]
  );
  return task || null;
};

// return all comments for a task in chronological order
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

// add a new comment to a task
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

// edit a comment — only the author is allowed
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
    if (comment.user_id !== req.userId) return res.status(403).json({ error: 'Forbidden' }); // only the author can edit
    await pool.execute('UPDATE comments SET body = ? WHERE id = ?', [body.trim(), req.params.id]);
    const [[updated]] = await pool.execute(
      'SELECT id, body, user_id, created_at, updated_at FROM comments WHERE id = ?',
      [req.params.id]
    );
    res.json(updated);
  } catch { res.status(500).json({ error: 'Server error' }); }
};

// delete a comment — only the author is allowed
const remove = async (req, res) => {
  try {
    if (!await getTask(req.params.taskId, req.userId))
      return res.status(404).json({ error: 'Task not found' });
    const [[comment]] = await pool.execute(
      'SELECT id, user_id FROM comments WHERE id = ? AND task_id = ?',
      [req.params.id, req.params.taskId]
    );
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    if (comment.user_id !== req.userId) return res.status(403).json({ error: 'Forbidden' }); // only the author can delete
    await pool.execute('DELETE FROM comments WHERE id = ?', [req.params.id]);
    res.status(204).send();
  } catch { res.status(500).json({ error: 'Server error' }); }
};

module.exports = { getAll, create, update, remove };

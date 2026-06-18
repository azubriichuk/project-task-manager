const pool = require('../db');

// check that the task exists and belongs to the current user
const getTask = async (taskId, userId) => {
  const [[task]] = await pool.execute(
    'SELECT id FROM tasks WHERE id = ? AND user_id = ?',
    [taskId, userId]
  );
  return task || null;
};

// return all subtasks for a task ordered by position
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

// add a new subtask at the end of the list
const create = async (req, res) => {
  const { title } = req.body;
  if (!title) return res.status(400).json({ error: 'title required' });
  try {
    if (!await getTask(req.params.taskId, req.userId))
      return res.status(404).json({ error: 'Task not found' });
    // COALESCE returns -1 when there are no subtasks yet, so first position becomes 0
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

// update title and/or status of a subtask
const update = async (req, res) => {
  const { title, status } = req.body;
  if (status !== undefined && !['todo', 'done'].includes(status))
    return res.status(400).json({ error: 'Invalid status' });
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

// delete a subtask by id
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

// update the position of multiple subtasks at once (drag-and-drop reorder)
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

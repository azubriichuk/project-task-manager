const pool = require('../db');

const TASK_SELECT = `
  SELECT t.*, c.name AS category_name, c.color AS category_color
  FROM tasks t
  LEFT JOIN categories c ON t.category_id = c.id
  WHERE t.id = ?
`;

const getAll = async (req, res) => {
  try {
    const { status, category_id, priority } = req.query;
    let query = `
      SELECT t.*, c.name AS category_name, c.color AS category_color
      FROM tasks t
      LEFT JOIN categories c ON t.category_id = c.id
      WHERE t.user_id = ?
    `;
    const params = [req.userId];

    if (status)      { query += ' AND t.status = ?';      params.push(status); }
    if (category_id) { query += ' AND t.category_id = ?'; params.push(category_id); }
    if (priority)    { query += ' AND t.priority = ?';    params.push(priority); }
    query += ' ORDER BY t.created_at DESC';

    const [rows] = await pool.execute(query, params);
    res.json(rows);
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
};

const create = async (req, res) => {
  const { title, description, status = 'todo', priority = 'medium', due_date, category_id } = req.body;
  if (!title) return res.status(400).json({ error: 'title required' });
  try {
    const [result] = await pool.execute(
      'INSERT INTO tasks (user_id, category_id, title, description, status, priority, due_date) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.userId, category_id || null, title, description || null, status, priority, due_date || null]
    );
    const [rows] = await pool.execute(TASK_SELECT, [result.insertId]);
    res.status(201).json(rows[0]);
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
};

const update = async (req, res) => {
  const { title, description, status, priority, due_date, category_id } = req.body;
  if (!title) return res.status(400).json({ error: 'title required' });
  try {
    const [result] = await pool.execute(
      'UPDATE tasks SET title=?, description=?, status=?, priority=?, due_date=?, category_id=? WHERE id=? AND user_id=?',
      [title, description || null, status, priority, due_date || null, category_id || null, req.params.id, req.userId]
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Not found' });
    const [rows] = await pool.execute(TASK_SELECT, [req.params.id]);
    res.json(rows[0]);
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

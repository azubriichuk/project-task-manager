const pool = require('../db');

const getAll = async (req, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT * FROM categories WHERE user_id = ? ORDER BY name',
      [req.userId]
    );
    res.json(rows);
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
};

const create = async (req, res) => {
  const { name, color } = req.body;
  if (!name || !color) {
    return res.status(400).json({ error: 'name and color required' });
  }
  try {
    const [result] = await pool.execute(
      'INSERT INTO categories (user_id, name, color) VALUES (?, ?, ?)',
      [req.userId, name, color]
    );
    res.status(201).json({ id: result.insertId, user_id: req.userId, name, color });
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
};

const update = async (req, res) => {
  const { name, color } = req.body;
  if (!name || !color) {
    return res.status(400).json({ error: 'name and color required' });
  }
  try {
    const [result] = await pool.execute(
      'UPDATE categories SET name = ?, color = ? WHERE id = ? AND user_id = ?',
      [name, color, req.params.id, req.userId]
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Not found' });
    res.json({ id: Number(req.params.id), name, color });
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
};

const remove = async (req, res) => {
  try {
    const [result] = await pool.execute(
      'DELETE FROM categories WHERE id = ? AND user_id = ?',
      [req.params.id, req.userId]
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Not found' });
    res.status(204).send();
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
};

module.exports = { getAll, create, update, remove };

const pool = require('../db');

// return all tags created by the current user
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

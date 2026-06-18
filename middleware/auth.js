const jwt = require('jsonwebtoken');

// middleware — blocks requests without a valid JWT token
module.exports = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }
  const token = header.slice(7); // strip "Bearer " prefix
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.userId; // attach user id to the request for downstream handlers
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

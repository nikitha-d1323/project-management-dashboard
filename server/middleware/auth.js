const jwt = require('jsonwebtoken');
const db = require('../db');

function getSecret() {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set. Add it to server/.env');
  return process.env.JWT_SECRET;
}

function signToken(user) {
  return jwt.sign({ id: user.id }, getSecret(), { expiresIn: '7d' });
}

// Reads "Authorization: Bearer <token>" and loads the user from the database,
// so deleted users and role changes take effect immediately.
function authenticate(req, res, next) {
  const secret = getSecret();
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  try {
    const payload = jwt.verify(token, secret);
    const user = db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(payload.id);
    if (!user) return res.status(401).json({ error: 'User no longer exists' });
    req.user = user;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  next();
}

module.exports = { signToken, authenticate, requireAdmin };

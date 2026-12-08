const express = require('express');
const db = require('../db');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

router.get('/', (req, res) => {
  res.json(db.prepare('SELECT id, name, email, role FROM users ORDER BY name').all());
});

// Admin only: promote a member or demote an admin
router.put('/:id/role', requireAdmin, (req, res) => {
  const { role } = req.body || {};
  if (!['admin', 'member'].includes(role)) {
    return res.status(400).json({ error: "role must be 'admin' or 'member'" });
  }
  const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found' });

  if (target.role === 'admin' && role === 'member') {
    const admins = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get().n;
    if (admins <= 1) return res.status(400).json({ error: 'There must be at least one admin' });
  }

  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, target.id);
  res.json(db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(target.id));
});

module.exports = router;

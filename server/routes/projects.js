const express = require('express');
const db = require('../db');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { getProjectFor } = require('../utils/access');
const { normalize, validateTask, nextPosition, listTasks, getTask } = require('../utils/tasks');

const router = express.Router();
router.use(authenticate);

const membersOf = (projectId) =>
  db
    .prepare(`
      SELECT u.id, u.name, u.email, u.role
      FROM project_members m JOIN users u ON u.id = m.user_id
      WHERE m.project_id = ? ORDER BY u.name
    `)
    .all(projectId);

const SUMMARY = `
  SELECT p.*,
    (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS task_count,
    (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.status = 'done') AS done_count,
    (SELECT COUNT(*) FROM project_members m WHERE m.project_id = p.id) AS member_count
  FROM projects p
`;

// Projects the current user can see
router.get('/', (req, res) => {
  const rows =
    req.user.role === 'admin'
      ? db.prepare(`${SUMMARY} ORDER BY p.id DESC`).all()
      : db
          .prepare(`${SUMMARY} WHERE p.id IN (SELECT project_id FROM project_members WHERE user_id = ?) ORDER BY p.id DESC`)
          .all(req.user.id);
  res.json(rows);
});

// Admin only: create a project (the creator is added as a member automatically)
router.post('/', requireAdmin, (req, res) => {
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!name) return res.status(400).json({ errors: ['name is required'] });
  if (name.length > 100) return res.status(400).json({ errors: ['name must be 100 characters or less'] });

  const memberIds = Array.isArray(body.member_ids) ? body.member_ids.map(Number) : [];

  const create = db.transaction(() => {
    const result = db
      .prepare('INSERT INTO projects (name, description, owner_id) VALUES (?, ?, ?)')
      .run(name, description, req.user.id);
    const id = Number(result.lastInsertRowid);
    const add = db.prepare('INSERT OR IGNORE INTO project_members (project_id, user_id) VALUES (?, ?)');
    add.run(id, req.user.id);
    for (const uid of memberIds) {
      if (db.prepare('SELECT 1 FROM users WHERE id = ?').get(uid)) add.run(id, uid);
    }
    return id;
  });

  const id = create();
  res.status(201).json({ ...db.prepare('SELECT * FROM projects WHERE id = ?').get(id), members: membersOf(id) });
});

router.get('/:id', (req, res) => {
  const project = getProjectFor(req.user, req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  res.json({ ...project, members: membersOf(project.id) });
});

router.put('/:id', requireAdmin, (req, res) => {
  const project = getProjectFor(req.user, req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });

  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : project.name;
  const description = typeof body.description === 'string' ? body.description.trim() : project.description;
  if (!name) return res.status(400).json({ errors: ['name is required'] });

  db.prepare('UPDATE projects SET name = ?, description = ? WHERE id = ?').run(name, description, project.id);
  res.json({ ...db.prepare('SELECT * FROM projects WHERE id = ?').get(project.id), members: membersOf(project.id) });
});

router.delete('/:id', requireAdmin, (req, res) => {
  const project = getProjectFor(req.user, req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  db.prepare('DELETE FROM projects WHERE id = ?').run(project.id); // tasks and members cascade
  res.status(204).send();
});

// ----- Members (admin only) -----
router.post('/:id/members', requireAdmin, (req, res) => {
  const project = getProjectFor(req.user, req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });

  const userId = Number((req.body || {}).user_id);
  if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(userId)) {
    return res.status(400).json({ errors: ['user_id must be an existing user'] });
  }
  db.prepare('INSERT OR IGNORE INTO project_members (project_id, user_id) VALUES (?, ?)').run(project.id, userId);
  res.status(201).json(membersOf(project.id));
});

router.delete('/:id/members/:userId', requireAdmin, (req, res) => {
  const project = getProjectFor(req.user, req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });

  const userId = Number(req.params.userId);
  if (userId === project.owner_id) {
    return res.status(400).json({ error: 'The project owner cannot be removed' });
  }
  db.transaction(() => {
    db.prepare('DELETE FROM project_members WHERE project_id = ? AND user_id = ?').run(project.id, userId);
    db.prepare('UPDATE tasks SET assignee_id = NULL WHERE project_id = ? AND assignee_id = ?').run(project.id, userId);
  })();
  res.json(membersOf(project.id));
});

// ----- Tasks inside a project -----
// Optional filters: ?priority=high&assignee=2&search=login
router.get('/:id/tasks', (req, res) => {
  const project = getProjectFor(req.user, req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  const { priority, assignee, search } = req.query;
  res.json(listTasks(project.id, { priority, assignee, search }));
});

router.post('/:id/tasks', (req, res) => {
  const project = getProjectFor(req.user, req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });

  const task = normalize({ status: 'todo', priority: 'medium', ...(req.body || {}) });
  const errors = validateTask(task, project.id);
  if (errors.length) return res.status(400).json({ errors });

  const result = db
    .prepare(`
      INSERT INTO tasks (project_id, title, description, status, priority, due_date, assignee_id, position)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      project.id, task.title, task.description, task.status, task.priority,
      task.due_date, task.assignee_id === null ? null : Number(task.assignee_id),
      nextPosition(project.id, task.status)
    );

  res.status(201).json(getTask(result.lastInsertRowid));
});

module.exports = router;

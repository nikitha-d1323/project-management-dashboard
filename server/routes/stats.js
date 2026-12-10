const express = require('express');
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const { getProjectFor } = require('../utils/access');
const { STATUSES, PRIORITIES } = require('../utils/tasks');

const router = express.Router();
router.use(authenticate);

const localDate = (d) => d.toLocaleDateString('en-CA');
const today = () => localDate(new Date());
const plusDays = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return localDate(d);
};

// Dashboard numbers for every project the user can see.
// Optional: ?project=ID to focus on one project.
router.get('/', (req, res) => {
  let projects;
  if (req.query.project) {
    const project = getProjectFor(req.user, req.query.project);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    projects = [project];
  } else if (req.user.role === 'admin') {
    projects = db.prepare('SELECT * FROM projects ORDER BY id').all();
  } else {
    projects = db
      .prepare(`
        SELECT p.* FROM projects p
        JOIN project_members m ON m.project_id = p.id
        WHERE m.user_id = ? ORDER BY p.id
      `)
      .all(req.user.id);
  }

  const ids = projects.map((p) => p.id);
  const tasks = ids.length
    ? db
        .prepare(`
          SELECT t.*, u.name AS assignee_name, p.name AS project_name
          FROM tasks t
          JOIN projects p ON p.id = t.project_id
          LEFT JOIN users u ON u.id = t.assignee_id
          WHERE t.project_id IN (${ids.map(() => '?').join(',')})
        `)
        .all(...ids)
    : [];

  const todayStr = today();
  const soonStr = plusDays(7);
  const isOpen = (t) => t.status !== 'done';
  const overdue = tasks.filter((t) => isOpen(t) && t.due_date && t.due_date < todayStr);
  const dueSoon = tasks.filter((t) => isOpen(t) && t.due_date && t.due_date >= todayStr && t.due_date <= soonStr);
  const done = tasks.filter((t) => !isOpen(t)).length;

  // Workload per person (unassigned tasks are grouped together)
  const load = new Map();
  for (const t of tasks) {
    const key = t.assignee_id ?? 0;
    if (!load.has(key)) load.set(key, { user_id: t.assignee_id, name: t.assignee_name || 'Unassigned', open: 0, done: 0 });
    load.get(key)[isOpen(t) ? 'open' : 'done'] += 1;
  }

  const brief = (t) => ({
    id: t.id, title: t.title, due_date: t.due_date, priority: t.priority,
    project_id: t.project_id, project_name: t.project_name, assignee_name: t.assignee_name,
  });
  const byDue = (a, b) => a.due_date.localeCompare(b.due_date) || a.id - b.id;

  res.json({
    totals: {
      projects: projects.length,
      tasks: tasks.length,
      done,
      open: tasks.length - done,
      overdue: overdue.length,
      due_soon: dueSoon.length,
      completion_rate: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
    },
    by_status: STATUSES.map((status) => ({ status, count: tasks.filter((t) => t.status === status).length })),
    by_priority: PRIORITIES.map((priority) => ({ priority, count: tasks.filter((t) => t.priority === priority).length })),
    workload: [...load.values()].sort((a, b) => b.open - a.open || a.name.localeCompare(b.name)),
    by_project: projects.map((p) => {
      const own = tasks.filter((t) => t.project_id === p.id);
      return { id: p.id, name: p.name, total: own.length, done: own.filter((t) => !isOpen(t)).length };
    }),
    overdue_tasks: overdue.sort(byDue).slice(0, 5).map(brief),
    upcoming_tasks: dueSoon.sort(byDue).slice(0, 5).map(brief),
  });
});

module.exports = router;

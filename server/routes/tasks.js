const express = require('express');
const db = require('../db');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { getProjectFor } = require('../utils/access');
const { STATUSES, normalize, validateTask, nextPosition, listTasks, getTask } = require('../utils/tasks');

const router = express.Router();
router.use(authenticate);

// Finds the task and checks that the current user can access its project
function loadTask(req, res) {
  const task = getTask(req.params.id);
  if (!task || !getProjectFor(req.user, task.project_id)) {
    res.status(404).json({ error: 'Task not found' });
    return null;
  }
  return task;
}

router.get('/:id', (req, res) => {
  const task = loadTask(req, res);
  if (task) res.json(task);
});

router.put('/:id', (req, res) => {
  const existing = loadTask(req, res);
  if (!existing) return;

  const merged = normalize({ ...existing, ...(req.body || {}) });
  const errors = validateTask(merged, existing.project_id);
  if (errors.length) return res.status(400).json({ errors });

  // If the status changed, put the task at the bottom of its new column
  const position =
    merged.status !== existing.status ? nextPosition(existing.project_id, merged.status) : existing.position;

  db.prepare(`
    UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, due_date = ?,
      assignee_id = ?, position = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    merged.title, merged.description, merged.status, merged.priority, merged.due_date,
    merged.assignee_id === null ? null : Number(merged.assignee_id), position, existing.id
  );

  res.json(getTask(existing.id));
});

// Drag and drop: move a task to a column at a given index.
// Body: { "status": "in_progress", "index": 0 }. Returns the project's full task list.
router.patch('/:id/move', (req, res) => {
  const task = loadTask(req, res);
  if (!task) return;

  const { status, index } = req.body || {};
  if (!STATUSES.includes(status)) {
    return res.status(400).json({ errors: [`status must be one of: ${STATUSES.join(', ')}`] });
  }
  const wanted = Number.isInteger(index) && index >= 0 ? index : Infinity;

  db.transaction(() => {
    const column = db
      .prepare('SELECT id FROM tasks WHERE project_id = ? AND status = ? AND id != ? ORDER BY position, id')
      .all(task.project_id, status, task.id)
      .map((r) => r.id);
    column.splice(Math.min(wanted, column.length), 0, task.id);

    const setPos = db.prepare('UPDATE tasks SET position = ? WHERE id = ?');
    column.forEach((id, i) => setPos.run(i, id));
    db.prepare('UPDATE tasks SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(status, task.id);

    // Close the gap left in the column the task came from
    if (task.status !== status) {
      db.prepare('SELECT id FROM tasks WHERE project_id = ? AND status = ? ORDER BY position, id')
        .all(task.project_id, task.status)
        .forEach((r, i) => setPos.run(i, r.id));
    }
  })();

  res.json(listTasks(task.project_id));
});

router.delete('/:id', requireAdmin, (req, res) => {
  const task = loadTask(req, res);
  if (!task) return;
  db.prepare('DELETE FROM tasks WHERE id = ?').run(task.id);
  res.status(204).send();
});

module.exports = router;

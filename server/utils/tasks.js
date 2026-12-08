const db = require('../db');

const STATUSES = ['todo', 'in_progress', 'review', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];

// Cleans up a task object: trims text and turns empty strings into null
function normalize(t) {
  return {
    ...t,
    title: typeof t.title === 'string' ? t.title.trim() : t.title,
    description: typeof t.description === 'string' ? t.description.trim() : (t.description ?? ''),
    due_date: t.due_date === '' || t.due_date === undefined ? null : t.due_date,
    assignee_id: t.assignee_id === '' || t.assignee_id === undefined ? null : t.assignee_id,
  };
}

function validateTask(t, projectId) {
  const errors = [];
  if (typeof t.title !== 'string' || !t.title) errors.push('title is required');
  else if (t.title.length > 200) errors.push('title must be 200 characters or less');
  if (!STATUSES.includes(t.status)) errors.push(`status must be one of: ${STATUSES.join(', ')}`);
  if (!PRIORITIES.includes(t.priority)) errors.push(`priority must be one of: ${PRIORITIES.join(', ')}`);
  if (t.due_date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(t.due_date)) {
    errors.push('due_date must be in YYYY-MM-DD format');
  }
  if (t.assignee_id !== null) {
    const ok = db
      .prepare('SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?')
      .get(projectId, Number(t.assignee_id));
    if (!ok) errors.push('assignee must be a member of this project');
  }
  return errors;
}

function nextPosition(projectId, status) {
  return db
    .prepare('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM tasks WHERE project_id = ? AND status = ?')
    .get(projectId, status).p;
}

function listTasks(projectId, filters = {}) {
  const conditions = ['t.project_id = ?'];
  const params = [projectId];
  if (filters.priority) { conditions.push('t.priority = ?'); params.push(filters.priority); }
  if (filters.assignee) { conditions.push('t.assignee_id = ?'); params.push(filters.assignee); }
  if (filters.search) { conditions.push('t.title LIKE ?'); params.push(`%${filters.search}%`); }
  return db
    .prepare(`
      SELECT t.*, u.name AS assignee_name
      FROM tasks t LEFT JOIN users u ON u.id = t.assignee_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY t.position, t.id
    `)
    .all(...params);
}

function getTask(id) {
  return db
    .prepare(`
      SELECT t.*, u.name AS assignee_name
      FROM tasks t LEFT JOIN users u ON u.id = t.assignee_id
      WHERE t.id = ?
    `)
    .get(id);
}

module.exports = { STATUSES, PRIORITIES, normalize, validateTask, nextPosition, listTasks, getTask };

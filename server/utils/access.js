const db = require('../db');

// Returns the project if this user may see it, otherwise null.
// Admins can see every project; members only see projects they belong to.
function getProjectFor(user, projectId) {
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId);
  if (!project) return null;
  if (user.role === 'admin') return project;
  const member = db
    .prepare('SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?')
    .get(projectId, user.id);
  return member ? project : null;
}

module.exports = { getProjectFor };

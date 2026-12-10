export const initials = (name = '') =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');

export const formatShort = (d) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';

export const byPosition = (a, b) => a.position - b.position || a.id - b.id;

// Moves one task to a column/index and renumbers the affected columns,
// exactly like the server does, so the board updates instantly while the
// request is still on its way.
export function applyMove(tasks, id, status, index) {
  const moving = tasks.find((t) => t.id === id);
  if (!moving) return tasks;

  const rest = tasks.filter((t) => t.id !== id);
  const target = rest.filter((t) => t.status === status).sort(byPosition);
  target.splice(Math.min(index, target.length), 0, { ...moving, status });

  const updates = new Map();
  target.forEach((t, i) => updates.set(t.id, { status, position: i }));
  if (moving.status !== status) {
    rest
      .filter((t) => t.status === moving.status)
      .sort(byPosition)
      .forEach((t, i) => updates.set(t.id, { status: t.status, position: i }));
  }
  return tasks.map((t) => (updates.has(t.id) ? { ...t, ...updates.get(t.id) } : t));
}

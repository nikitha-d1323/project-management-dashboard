export const STATUSES = [
  { value: 'todo', label: 'To Do' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'review', label: 'Review' },
  { value: 'done', label: 'Done' },
];
export const STATUS_ORDER = Object.fromEntries(STATUSES.map((s, i) => [s.value, i]));
export const statusLabel = (value) => STATUSES.find((s) => s.value === value)?.label ?? value;

// Colored dot in each board column header
export const STATUS_DOT = {
  todo: 'bg-slate-400',
  in_progress: 'bg-indigo-500',
  review: 'bg-amber-500',
  done: 'bg-emerald-500',
};

// Chart colors
export const STATUS_COLORS = {
  todo: '#94a3b8',
  in_progress: '#6366f1',
  review: '#f59e0b',
  done: '#10b981',
};
export const PRIORITY_COLORS = {
  high: '#ef4444',
  medium: '#f59e0b',
  low: '#10b981',
};

export const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];
export const PRIORITY_STYLES = {
  high: 'border-red-200 bg-red-50 text-red-800',
  medium: 'border-amber-200 bg-amber-50 text-amber-800',
  low: 'border-emerald-200 bg-emerald-50 text-emerald-800',
};

// Today's date as YYYY-MM-DD in the user's own time zone
export const today = () => new Date().toLocaleDateString('en-CA');

export const formatDate = (d) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

// Shared Tailwind class strings
export const inputClass =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';
export const primaryButton =
  'rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50';
export const secondaryButton =
  'rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-100 disabled:opacity-50';
export const cardClass = 'rounded-xl bg-white p-5 shadow-sm';

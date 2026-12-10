import { useState } from 'react';
import { api } from '../api';
import { PRIORITIES, STATUSES, inputClass, primaryButton, secondaryButton } from '../constants';
import Modal from './Modal';

function Field({ label, children }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
    </label>
  );
}

export default function TaskModal({ task, defaultStatus = 'todo', projectId, members, isAdmin, onClose, onSaved }) {
  const editing = Boolean(task);
  const [form, setForm] = useState({
    title: task?.title ?? '',
    description: task?.description ?? '',
    status: task?.status ?? defaultStatus,
    priority: task?.priority ?? 'medium',
    assignee_id: task?.assignee_id ?? '',
    due_date: task?.due_date ?? '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.title.trim()) return setError('Title is required');
    setBusy(true);
    setError('');
    try {
      if (editing) await api.updateTask(task.id, form);
      else await api.createTask(projectId, form);
      onSaved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Delete "${task.title}"?`)) return;
    setBusy(true);
    try {
      await api.deleteTask(task.id);
      onSaved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title={editing ? 'Edit task' : 'New task'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <Field label="Title">
          <input className={inputClass} autoFocus value={form.title} onChange={set('title')} placeholder="What needs to be done?" />
        </Field>
        <Field label="Description">
          <textarea className={inputClass} rows={3} value={form.description} onChange={set('description')}
            placeholder="Optional details" />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Status">
            <select className={inputClass} value={form.status} onChange={set('status')}>
              {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </Field>
          <Field label="Priority">
            <select className={inputClass} value={form.priority} onChange={set('priority')}>
              {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </Field>
          <Field label="Assignee">
            <select className={inputClass} value={form.assignee_id} onChange={set('assignee_id')}>
              <option value="">Unassigned</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </Field>
          <Field label="Due date">
            <input className={inputClass} type="date" value={form.due_date ?? ''} onChange={set('due_date')} />
          </Field>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex items-center justify-between pt-1">
          <div>
            {editing && isAdmin && (
              <button type="button" onClick={handleDelete} disabled={busy}
                className="rounded-lg border border-red-300 px-4 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50">
                Delete
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={secondaryButton}>Cancel</button>
            <button disabled={busy} className={primaryButton}>
              {busy ? 'Saving...' : editing ? 'Save changes' : 'Create task'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

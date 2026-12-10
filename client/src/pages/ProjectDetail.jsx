import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth/AuthContext';
import Modal from '../components/Modal';
import ProgressBar from '../components/ProgressBar';
import RoleBadge from '../components/RoleBadge';
import {
  PRIORITIES, PRIORITY_STYLES, STATUSES, STATUS_ORDER,
  cardClass, formatDate, inputClass, primaryButton, secondaryButton, today,
} from '../constants';

const EMPTY_TASK = { title: '', priority: 'medium', assignee_id: '', due_date: '' };

function EditProjectModal({ project, onClose, onSaved }) {
  const [form, setForm] = useState({ name: project.name, description: project.description });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) return setError('Project name is required');
    setBusy(true);
    try {
      onSaved(await api.updateProject(project.id, form));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Edit project" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <input className={inputClass} value={form.name} autoFocus
          onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <textarea className={inputClass} rows={4} value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })} />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButton}>Cancel</button>
          <button disabled={busy} className={primaryButton}>{busy ? 'Saving...' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function ProjectDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user.role === 'admin';

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(false);
  const [newMember, setNewMember] = useState('');
  const [form, setForm] = useState(EMPTY_TASK);

  const load = useCallback(async () => {
    try {
      const [p, t] = await Promise.all([api.getProject(id), api.getTasks(id)]);
      setProject(p);
      setTasks(t);
      setLoadError('');
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  useEffect(() => {
    if (isAdmin) api.getUsers().then(setAllUsers).catch(() => {});
  }, [isAdmin]);

  // Runs an action and shows any error in the notice bar
  async function run(action) {
    setNotice('');
    try {
      await action();
    } catch (err) {
      setNotice(err.message);
    }
  }

  const addMember = () =>
    run(async () => {
      const members = await api.addMember(id, Number(newMember));
      setProject((p) => ({ ...p, members }));
      setNewMember('');
    });

  const removeMember = (member) => {
    if (!window.confirm(`Remove ${member.name} from this project? Their tasks will become unassigned.`)) return;
    run(async () => {
      const members = await api.removeMember(id, member.id);
      setProject((p) => ({ ...p, members }));
      setTasks(await api.getTasks(id));
    });
  };

  const addTask = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return setNotice('Task title is required');
    run(async () => {
      await api.createTask(id, form);
      setTasks(await api.getTasks(id));
      setForm(EMPTY_TASK);
    });
  };

  const changeStatus = (task, status) =>
    run(async () => {
      const updated = await api.updateTask(task.id, { status });
      setTasks((list) => list.map((t) => (t.id === updated.id ? updated : t)));
    });

  const deleteTask = (task) => {
    if (!window.confirm(`Delete "${task.title}"?`)) return;
    run(async () => {
      await api.deleteTask(task.id);
      setTasks((list) => list.filter((t) => t.id !== task.id));
    });
  };

  const deleteProject = () => {
    if (!window.confirm(`Delete "${project.name}" and all of its tasks? This cannot be undone.`)) return;
    run(async () => {
      await api.deleteProject(id);
      navigate('/');
    });
  };

  if (loading) return <p className="text-slate-500">Loading...</p>;
  if (loadError) {
    return (
      <div className={`${cardClass} py-12 text-center`}>
        <p className="text-lg font-medium">{loadError}</p>
        <Link to="/" className="mt-3 inline-block text-indigo-600 hover:underline">Back to projects</Link>
      </div>
    );
  }

  const sorted = [...tasks].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.position - b.position || a.id - b.id
  );
  const counts = Object.fromEntries(STATUSES.map((s) => [s.value, tasks.filter((t) => t.status === s.value).length]));
  const available = allUsers.filter((u) => !project.members.some((m) => m.id === u.id));
  const todayStr = today();

  return (
    <div className="space-y-6">
      <div>
        <Link to="/" className="text-sm text-indigo-600 hover:underline">← All projects</Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold">{project.name}</h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-500">{project.description || 'No description'}</p>
          </div>
          {isAdmin && (
            <div className="flex gap-2">
              <button className={secondaryButton} onClick={() => setEditing(true)}>Edit</button>
              <button className="rounded-lg border border-red-300 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                onClick={deleteProject}>
                Delete
              </button>
            </div>
          )}
        </div>
      </div>

      {notice && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{notice}</p>}

      <section className={cardClass}>
        <ProgressBar done={counts.done} total={tasks.length} />
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {STATUSES.map((s) => (
            <div key={s.value} className="rounded-lg bg-slate-50 p-3 text-center">
              <p className="text-2xl font-semibold">{counts[s.value]}</p>
              <p className="text-xs text-slate-500">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={cardClass}>
        <h3 className="mb-3 text-lg font-semibold">Team</h3>
        <div className="flex flex-wrap gap-2">
          {project.members.map((m) => (
            <span key={m.id} className="flex items-center gap-2 rounded-full border border-slate-300 py-1 pl-3 pr-2 text-sm">
              {m.name}
              {m.id === project.owner_id && <span className="text-xs text-slate-400">owner</span>}
              <RoleBadge role={m.role} />
              {isAdmin && m.id !== project.owner_id && (
                <button onClick={() => removeMember(m)} aria-label={`Remove ${m.name}`}
                  className="rounded-full px-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600">
                  ✕
                </button>
              )}
            </span>
          ))}
        </div>
        {isAdmin && (
          <div className="mt-4 flex flex-wrap gap-2">
            <select className={`${inputClass} max-w-xs`} value={newMember} onChange={(e) => setNewMember(e.target.value)}>
              <option value="">{available.length ? 'Add a team member...' : 'Everyone is already on this project'}</option>
              {available.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}
            </select>
            <button className={secondaryButton} disabled={!newMember} onClick={addMember}>Add</button>
          </div>
        )}
      </section>

      <section className={cardClass}>
        <h3 className="mb-3 text-lg font-semibold">Tasks</h3>

        <form onSubmit={addTask} className="mb-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
          <input className={`${inputClass} lg:col-span-2`} placeholder="New task title"
            value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <select className={inputClass} value={form.priority}
            onChange={(e) => setForm({ ...form, priority: e.target.value })}>
            {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label} priority</option>)}
          </select>
          <select className={inputClass} value={form.assignee_id}
            onChange={(e) => setForm({ ...form, assignee_id: e.target.value })}>
            <option value="">Unassigned</option>
            {project.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <input className={inputClass} type="date" value={form.due_date} title="Due date"
            onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
          <button className={primaryButton}>Add task</button>
        </form>

        {sorted.length === 0 ? (
          <p className="py-6 text-center text-slate-500">No tasks yet. Add the first one above.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Task</th>
                  <th className="py-2 pr-4">Priority</th>
                  <th className="py-2 pr-4">Assignee</th>
                  <th className="py-2 pr-4">Due</th>
                  <th className="py-2 pr-4">Status</th>
                  {isAdmin && <th className="py-2 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {sorted.map((t) => {
                  const overdue = t.due_date && t.due_date < todayStr && t.status !== 'done';
                  return (
                    <tr key={t.id} className="border-b last:border-0">
                      <td className={`py-2 pr-4 font-medium ${t.status === 'done' ? 'text-slate-400 line-through' : ''}`}>
                        {t.title}
                      </td>
                      <td className="py-2 pr-4">
                        <span className={`rounded-full border px-2 py-0.5 text-xs ${PRIORITY_STYLES[t.priority]}`}>
                          {t.priority}
                        </span>
                      </td>
                      <td className="py-2 pr-4">{t.assignee_name || <span className="text-slate-400">Unassigned</span>}</td>
                      <td className={`py-2 pr-4 whitespace-nowrap ${overdue ? 'font-medium text-red-600' : ''}`}>
                        {formatDate(t.due_date) || <span className="text-slate-400">No date</span>}
                        {overdue && ' (overdue)'}
                      </td>
                      <td className="py-2 pr-4">
                        <select className="rounded-lg border border-slate-300 px-2 py-1 text-sm"
                          value={t.status} onChange={(e) => changeStatus(t, e.target.value)}>
                          {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                        </select>
                      </td>
                      {isAdmin && (
                        <td className="py-2 text-right">
                          <button className="text-red-600 hover:underline" onClick={() => deleteTask(t)}>Delete</button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editing && (
        <EditProjectModal
          project={project}
          onClose={() => setEditing(false)}
          onSaved={(updated) => { setProject(updated); setEditing(false); }}
        />
      )}
    </div>
  );
}
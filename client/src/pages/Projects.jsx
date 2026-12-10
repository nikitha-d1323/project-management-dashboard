import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth/AuthContext';
import Modal from '../components/Modal';
import ProgressBar from '../components/ProgressBar';
import { cardClass, inputClass, primaryButton, secondaryButton } from '../constants';

function NewProjectModal({ me, onClose, onCreated }) {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({ name: '', description: '' });
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.getUsers().then(setUsers).catch((err) => setError(err.message));
  }, []);

  const toggle = (id) =>
    setSelected((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) return setError('Project name is required');
    setBusy(true);
    setError('');
    try {
      onCreated(await api.createProject({ ...form, member_ids: selected }));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const others = users.filter((u) => u.id !== me.id);

  return (
    <Modal title="New project" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <input className={inputClass} placeholder="Project name" autoFocus
          value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <textarea className={inputClass} rows={3} placeholder="Description (optional)"
          value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />

        <div>
          <p className="mb-1 text-sm font-medium">Team members</p>
          {others.length === 0 ? (
            <p className="text-sm text-slate-500">No other users yet. You can add people later once they register.</p>
          ) : (
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-300 p-2">
              {others.map((u) => (
                <label key={u.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={selected.includes(u.id)} onChange={() => toggle(u.id)} />
                  {u.name} <span className="text-slate-400">{u.email}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButton}>Cancel</button>
          <button disabled={busy} className={primaryButton}>{busy ? 'Creating...' : 'Create project'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function Projects() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user.role === 'admin';
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    api.getProjects()
      .then(setProjects)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Projects</h2>
          <p className="text-sm text-slate-500">
            {isAdmin ? 'All projects in your workspace' : 'Projects you are a member of'}
          </p>
        </div>
        {isAdmin && (
          <button className={primaryButton} onClick={() => setCreating(true)}>+ New project</button>
        )}
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {loading && <p className="text-slate-500">Loading...</p>}

      {!loading && !error && projects.length === 0 && (
        <div className={`${cardClass} py-12 text-center`}>
          <p className="text-lg font-medium">No projects yet</p>
          <p className="mt-1 text-sm text-slate-500">
            {isAdmin
              ? 'Create your first project to start adding tasks.'
              : 'Ask an admin to add you to a project.'}
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <Link key={p.id} to={`/projects/${p.id}`}
            className={`${cardClass} block transition hover:shadow-md`}>
            <h3 className="text-lg font-semibold">{p.name}</h3>
            <p className="mt-1 line-clamp-2 min-h-10 text-sm text-slate-500">
              {p.description || 'No description'}
            </p>
            <div className="mt-4">
              <ProgressBar done={p.done_count} total={p.task_count} />
            </div>
            <p className="mt-3 text-xs text-slate-500">
              {p.task_count} {p.task_count === 1 ? 'task' : 'tasks'} · {p.member_count}{' '}
              {p.member_count === 1 ? 'member' : 'members'}
            </p>
          </Link>
        ))}
      </div>

      {creating && (
        <NewProjectModal
          me={user}
          onClose={() => setCreating(false)}
          onCreated={(project) => navigate(`/projects/${project.id}`)}
        />
      )}
    </div>
  );
}
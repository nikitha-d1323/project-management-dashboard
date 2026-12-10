import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth/AuthContext';
import Board from '../components/Board';
import Modal from '../components/Modal';
import ProgressBar from '../components/ProgressBar';
import RoleBadge from '../components/RoleBadge';
import TaskModal from '../components/TaskModal';
import { PRIORITIES, cardClass, inputClass, primaryButton, secondaryButton, today } from '../constants';
import { applyMove } from '../utils';

const NO_FILTERS = { search: '', priority: '', assignee: '' };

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
  const [filters, setFilters] = useState(NO_FILTERS);
  const [taskModal, setTaskModal] = useState(null); // { task } to edit, or { status } to create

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
    setFilters(NO_FILTERS);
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

  const refreshTasks = () => run(async () => setTasks(await api.getTasks(id)));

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

  // Drag and drop: update the board immediately, then save. If saving fails, undo.
  async function moveTask(taskId, status, index) {
    const before = tasks;
    setTasks(applyMove(tasks, taskId, status, index));
    setNotice('');
    try {
      setTasks(await api.moveTask(taskId, status, index));
    } catch (err) {
      setTasks(before);
      setNotice(`Could not move the task: ${err.message}`);
    }
  }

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

  const todayStr = today();
  const done = tasks.filter((t) => t.status === 'done').length;
  const overdue = tasks.filter((t) => t.due_date && t.due_date < todayStr && t.status !== 'done').length;
  const available = allUsers.filter((u) => !project.members.some((m) => m.id === u.id));

  const filtersActive = Boolean(filters.search || filters.priority || filters.assignee);
  const query = filters.search.trim().toLowerCase();
  const visible = tasks.filter(
    (t) =>
      (!query || t.title.toLowerCase().includes(query)) &&
      (!filters.priority || t.priority === filters.priority) &&
      (!filters.assignee ||
        (filters.assignee === 'none' ? !t.assignee_id : String(t.assignee_id) === filters.assignee))
  );
  const setFilter = (key) => (e) => setFilters({ ...filters, [key]: e.target.value });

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
        <ProgressBar done={done} total={tasks.length} />
        {overdue > 0 && (
          <p className="mt-3 text-sm font-medium text-red-600">
            {overdue} overdue {overdue === 1 ? 'task' : 'tasks'}
          </p>
        )}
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

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">Board</h3>
          <button className={primaryButton} onClick={() => setTaskModal({ status: 'todo' })}>+ Add task</button>
        </div>

        <div className="flex flex-wrap gap-2">
          <input className={`${inputClass} max-w-xs`} placeholder="Search tasks..." value={filters.search}
            onChange={setFilter('search')} />
          <select className={`${inputClass} max-w-40`} value={filters.priority} onChange={setFilter('priority')}
            aria-label="Filter by priority">
            <option value="">All priorities</option>
            {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
          <select className={`${inputClass} max-w-48`} value={filters.assignee} onChange={setFilter('assignee')}
            aria-label="Filter by assignee">
            <option value="">All assignees</option>
            <option value="none">Unassigned</option>
            {project.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          {filtersActive && (
            <button className={secondaryButton} onClick={() => setFilters(NO_FILTERS)}>Clear filters</button>
          )}
        </div>
        {filtersActive && (
          <p className="text-xs text-slate-500">
            Showing {visible.length} of {tasks.length} tasks. Dragging is paused while filters are on.
          </p>
        )}

        <Board
          tasks={visible}
          dragDisabled={filtersActive}
          onMove={moveTask}
          onOpen={(task) => setTaskModal({ task })}
          onAdd={(status) => setTaskModal({ status })}
        />
      </section>

      {taskModal && (
        <TaskModal
          key={taskModal.task?.id ?? `new-${taskModal.status}`}
          task={taskModal.task}
          defaultStatus={taskModal.status}
          projectId={id}
          members={project.members}
          isAdmin={isAdmin}
          onClose={() => setTaskModal(null)}
          onSaved={() => { setTaskModal(null); refreshTasks(); }}
        />
      )}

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

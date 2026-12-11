import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { api } from '../api';
import { useAuth } from '../auth/AuthContext';
import ProgressBar from '../components/ProgressBar';
import { PRIORITY_COLORS, PRIORITY_STYLES, STATUS_COLORS, cardClass, inputClass, statusLabel } from '../constants';
import { formatShort } from '../utils';

function StatCard({ label, value, hint, tone = '' }) {
  return (
    <div className={cardClass}>
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`mt-1 text-3xl font-semibold ${tone}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function ChartCard({ title, children }) {
  return (
    <section className={`${cardClass} min-w-0`}>
      <h3 className="mb-3 text-lg font-semibold">{title}</h3>
      {children}
    </section>
  );
}

const Empty = ({ text = 'Nothing to show yet.' }) => (
  <p className="flex h-[240px] items-center justify-center text-sm text-slate-400">{text}</p>
);

function TaskList({ tasks, empty, dateClass }) {
  if (tasks.length === 0) return <p className="py-4 text-sm text-slate-400">{empty}</p>;
  return (
    <ul className="divide-y">
      {tasks.map((t) => (
        <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
          <div className="min-w-0">
            <Link to={`/projects/${t.project_id}`} className="block truncate font-medium hover:text-indigo-600">
              {t.title}
            </Link>
            <p className="truncate text-xs text-slate-500">
              {t.project_name} · {t.assignee_name || 'Unassigned'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className={`rounded-full border px-2 py-0.5 text-xs ${PRIORITY_STYLES[t.priority]}`}>{t.priority}</span>
            <span className={`w-14 text-right text-xs ${dateClass}`}>{formatShort(t.due_date)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState('');
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getProjects().then(setProjects).catch(() => {});
  }, []);

  useEffect(() => {
    setError('');
    api.getStats(projectId).then(setStats).catch((err) => setError(err.message));
  }, [projectId]);

  if (error) return <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>;
  if (!stats) return <p className="text-slate-500">Loading...</p>;

  const { totals } = stats;
  const statusData = stats.by_status
    .filter((s) => s.count > 0)
    .map((s) => ({ ...s, label: statusLabel(s.status) }));
  const priorityData = stats.by_priority.map((p) => ({ ...p, label: p.priority[0].toUpperCase() + p.priority.slice(1) }));
  const workloadHeight = Math.max(240, stats.workload.length * 48 + 60);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Dashboard</h2>
          <p className="text-sm text-slate-500">
            Hi {user.name.split(' ')[0]}, here is where {projectId ? 'this project' : 'your work'} stands today.
          </p>
        </div>
        <select className={`${inputClass} max-w-xs`} value={projectId} onChange={(e) => setProjectId(e.target.value)}
          aria-label="Choose project">
          <option value="">All projects</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total tasks" value={totals.tasks} hint={`${totals.open} still open`} />
        <StatCard label="Completed" value={`${totals.completion_rate}%`} tone="text-emerald-600"
          hint={`${totals.done} of ${totals.tasks} done`} />
        <StatCard label="Overdue" value={totals.overdue} tone={totals.overdue ? 'text-red-600' : ''}
          hint="Past due and not done" />
        <StatCard label="Due this week" value={totals.due_soon} tone={totals.due_soon ? 'text-amber-600' : ''}
          hint="Next 7 days" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard title="Tasks by status">
          {statusData.length === 0 ? <Empty /> : (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={statusData} dataKey="count" nameKey="label" innerRadius={55} outerRadius={90} paddingAngle={2}>
                  {statusData.map((d) => <Cell key={d.status} fill={STATUS_COLORS[d.status]} />)}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Tasks by priority">
          {totals.tasks === 0 ? <Empty /> : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={priorityData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" name="Tasks" radius={[4, 4, 0, 0]}>
                  {priorityData.map((d) => <Cell key={d.priority} fill={PRIORITY_COLORS[d.priority]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Workload per person">
          {stats.workload.length === 0 ? <Empty /> : (
            <ResponsiveContainer width="100%" height={workloadHeight}>
              <BarChart data={stats.workload} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} />
                <YAxis type="category" dataKey="name" width={90} />
                <Tooltip />
                <Legend />
                <Bar dataKey="open" name="Open" stackId="load" fill="#6366f1" />
                <Bar dataKey="done" name="Done" stackId="load" fill="#10b981" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Progress by project">
          {stats.by_project.length === 0 ? <Empty text="No projects yet." /> : (
            <div className="space-y-5 pt-2">
              {stats.by_project.map((p) => (
                <div key={p.id}>
                  <Link to={`/projects/${p.id}`} className="mb-1 block text-sm font-medium hover:text-indigo-600">
                    {p.name}
                  </Link>
                  <ProgressBar done={p.done} total={p.total} />
                </div>
              ))}
            </div>
          )}
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard title="Overdue tasks">
          <TaskList tasks={stats.overdue_tasks} empty="Nothing overdue. Nice work!" dateClass="font-medium text-red-600" />
        </ChartCard>
        <ChartCard title="Due in the next 7 days">
          <TaskList tasks={stats.upcoming_tasks} empty="No deadlines this week." dateClass="text-slate-500" />
        </ChartCard>
      </div>
    </div>
  );
}

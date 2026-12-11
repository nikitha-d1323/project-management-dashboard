import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import RoleBadge from './RoleBadge';
import ThemeToggle from './ThemeToggle';

const link = ({ isActive }) =>
  `rounded-lg px-3 py-2 text-sm font-medium ${
    isActive ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-200'
  }`;

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex flex-wrap items-center gap-4">
            <h1 className="text-lg font-bold">📋 Project Dashboard</h1>
            <nav className="flex gap-1">
              <NavLink to="/dashboard" className={link}>Dashboard</NavLink>
              <NavLink to="/" end className={link}>Projects</NavLink>
              {user.role === 'admin' && <NavLink to="/team" className={link}>Team</NavLink>}
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="font-medium">{user.name}</span>
            <RoleBadge role={user.role} />
            <ThemeToggle />
            <button onClick={handleLogout} className="rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-100">
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}

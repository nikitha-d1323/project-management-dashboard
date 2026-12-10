export default function RoleBadge({ role }) {
  const admin = role === 'admin';
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
        admin ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600'
      }`}
    >
      {admin ? 'Admin' : 'Member'}
    </span>
  );
}
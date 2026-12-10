import { PRIORITY_STYLES, today } from '../constants';
import { formatShort } from '../utils';
import Avatar from './Avatar';

export default function TaskCard({ task }) {
  const overdue = task.due_date && task.due_date < today() && task.status !== 'done';
  return (
    <>
      <p className={`text-sm font-medium ${task.status === 'done' ? 'text-slate-400 line-through' : ''}`}>
        {task.title}
      </p>
      {task.description && (
        <p className="mt-1 line-clamp-2 text-xs text-slate-500">{task.description}</p>
      )}
      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full border px-2 py-0.5 text-xs ${PRIORITY_STYLES[task.priority]}`}>
            {task.priority}
          </span>
          {task.due_date && (
            <span className={`text-xs ${overdue ? 'font-medium text-red-600' : 'text-slate-500'}`}>
              {overdue ? 'Overdue · ' : ''}{formatShort(task.due_date)}
            </span>
          )}
        </div>
        {task.assignee_id ? (
          <Avatar name={task.assignee_name} id={task.assignee_id} />
        ) : (
          <span className="text-xs text-slate-400" title="Unassigned">—</span>
        )}
      </div>
    </>
  );
}

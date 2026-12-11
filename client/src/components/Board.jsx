import { DragDropContext, Draggable, Droppable } from '@hello-pangea/dnd';
import { STATUSES, STATUS_DOT } from '../constants';
import { byPosition } from '../utils';
import TaskCard from './TaskCard';

export default function Board({ tasks, dragDisabled, onMove, onOpen, onAdd }) {
  function handleDragEnd({ source, destination, draggableId }) {
    if (!destination) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;
    onMove(Number(draggableId), destination.droppableId, destination.index);
  }

  return (
    <DragDropContext onDragEnd={handleDragEnd}>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {STATUSES.map((column) => {
          const items = tasks.filter((t) => t.status === column.value).sort(byPosition);
          return (
            <div key={column.value} className="flex flex-col rounded-xl bg-slate-100 p-3" data-testid={`column-${column.value}`}>
              <div className="mb-3 flex items-center justify-between">
                <h4 className="flex items-center gap-2 text-sm font-semibold">
                  <span className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[column.value]}`} />
                  {column.label}
                  <span className="rounded-full bg-white px-2 text-xs font-medium text-slate-500">{items.length}</span>
                </h4>
                <button
                  onClick={() => onAdd(column.value)}
                  aria-label={`Add task to ${column.label}`}
                  className="rounded px-2 text-lg leading-none text-slate-500 hover:bg-white"
                >
                  +
                </button>
              </div>

              <Droppable droppableId={column.value}>
                {(provided, snapshot) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    className={`min-h-[140px] flex-1 space-y-2 rounded-lg p-1 transition-colors ${
                      snapshot.isDraggingOver ? 'bg-indigo-50' : ''
                    }`}
                  >
                    {items.map((task, index) => (
                      <Draggable key={task.id} draggableId={String(task.id)} index={index} isDragDisabled={dragDisabled}>
                        {(drag, dragSnapshot) => (
                          <div
                            ref={drag.innerRef}
                            {...drag.draggableProps}
                            {...drag.dragHandleProps}
                            onClick={() => onOpen(task)}
                            onKeyDown={(e) => e.key === 'Enter' && onOpen(task)}
                            data-testid={`task-${task.id}`}
                            className={`cursor-pointer rounded-lg border bg-white p-3 shadow-sm ${
                              dragSnapshot.isDragging ? 'shadow-lg ring-2 ring-indigo-400' : 'hover:shadow-md'
                            }`}
                          >
                            <TaskCard task={task} />
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                    {items.length === 0 && !snapshot.isDraggingOver && (
                      <p className="py-6 text-center text-xs text-slate-400">No tasks</p>
                    )}
                  </div>
                )}
              </Droppable>
            </div>
          );
        })}
      </div>
    </DragDropContext>
  );
}

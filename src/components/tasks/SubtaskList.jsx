import { useState } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useTaskStore } from '../../store/useTaskStore';

function SubtaskItemRow({
  taskId,
  subtask,
  index,
  total,
  onToggle,
  onUpdate,
  onDelete,
  onMove,
}) {
  const dragControls = useDragControls();
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(subtask.title);

  const handleSaveEdit = () => {
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== subtask.title) {
      onUpdate(taskId, subtask.id, trimmed);
    } else {
      setDraftTitle(subtask.title);
    }
    setIsEditing(false);
  };

  return (
    <Reorder.Item
      value={subtask}
      dragListener={false}
      dragControls={dragControls}
      layout
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.16 }}
      className="group flex items-center gap-2 rounded-lg px-2 py-1.5 transition hover:bg-slate-50"
    >
      {/* Drag Handle */}
      <button
        type="button"
        onPointerDown={(e) => dragControls.start(e)}
        aria-label="Drag to reorder sub-task"
        title="Drag to reorder"
        className="flex h-5 w-4 shrink-0 cursor-grab items-center justify-center text-slate-300 transition hover:text-slate-500 active:cursor-grabbing"
      >
        <GripVertical className="h-3.5 w-3.5" />
      </button>

      {/* Checkbox */}
      <button
        type="button"
        onClick={() => onToggle(taskId, subtask.id)}
        aria-label={subtask.isCompleted ? 'Mark sub-task incomplete' : 'Mark sub-task complete'}
        className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition ${
          subtask.isCompleted
            ? 'border-indigo-600 bg-indigo-600 text-white'
            : 'border-slate-300 bg-white text-transparent hover:border-indigo-400'
        }`}
      >
        <Check className="h-3 w-3 stroke-[3]" />
      </button>

      {/* Subtask Title / Inline Editor */}
      {isEditing ? (
        <div className="flex flex-1 items-center gap-1.5">
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSaveEdit();
              if (e.key === 'Escape') {
                setDraftTitle(subtask.title);
                setIsEditing(false);
              }
            }}
            onBlur={handleSaveEdit}
            autoFocus
            className="w-full rounded-md border border-indigo-300 bg-white px-2 py-0.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setDraftTitle(subtask.title);
              setIsEditing(false);
            }}
            className="rounded p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-600"
            aria-label="Cancel edit"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <span
          onDoubleClick={() => {
            setDraftTitle(subtask.title);
            setIsEditing(true);
          }}
          className={`flex-1 text-sm leading-snug transition ${
            subtask.isCompleted ? 'text-slate-400 line-through' : 'text-slate-700'
          }`}
        >
          {subtask.title}
        </span>
      )}

      {/* Reorder / Edit / Delete Controls */}
      {!isEditing && (
        <div className="flex items-center gap-0.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <button
            type="button"
            onClick={() => onMove(taskId, subtask.id, 'up')}
            disabled={index === 0}
            aria-label="Move sub-task up"
            className="rounded p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-30"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onMove(taskId, subtask.id, 'down')}
            disabled={index === total - 1}
            aria-label="Move sub-task down"
            className="rounded p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-30"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setDraftTitle(subtask.title);
              setIsEditing(true);
            }}
            aria-label="Edit sub-task"
            className="rounded p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(taskId, subtask.id)}
            aria-label="Delete sub-task"
            className="rounded p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </Reorder.Item>
  );
}

export function SubtaskList({ task }) {
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const addSubtask = useTaskStore((s) => s.addSubtask);
  const updateSubtask = useTaskStore((s) => s.updateSubtask);
  const toggleSubtask = useTaskStore((s) => s.toggleSubtask);
  const deleteSubtask = useTaskStore((s) => s.deleteSubtask);
  const reorderSubtasks = useTaskStore((s) => s.reorderSubtasks);
  const moveSubtask = useTaskStore((s) => s.moveSubtask);

  const handleAdd = (e) => {
    e.preventDefault();
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed) return;
    addSubtask(task.id, trimmed);
    setNewSubtaskTitle('');
  };

  return (
    <div className="mt-3 border-t border-slate-100 pt-2.5 pl-6 sm:pl-9">
      {task.subtasks.length > 0 && (
        <Reorder.Group
          axis="y"
          values={task.subtasks}
          onReorder={(newOrder) => reorderSubtasks(task.id, newOrder)}
          className="space-y-0.5"
        >
          {task.subtasks.map((sub, index) => (
            <SubtaskItemRow
              key={sub.id}
              taskId={task.id}
              subtask={sub}
              index={index}
              total={task.subtasks.length}
              onToggle={toggleSubtask}
              onUpdate={updateSubtask}
              onDelete={deleteSubtask}
              onMove={moveSubtask}
            />
          ))}
        </Reorder.Group>
      )}

      {/* Inline Quick Add Sub-task */}
      <form onSubmit={handleAdd} className="mt-1.5 flex items-center gap-2 px-2">
        <Plus className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        <input
          type="text"
          value={newSubtaskTitle}
          onChange={(e) => setNewSubtaskTitle(e.target.value)}
          placeholder="Add a sub-task and press Enter..."
          className="flex-1 bg-transparent py-1 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none"
        />
        {newSubtaskTitle.trim() && (
          <button
            type="submit"
            className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-100"
          >
            Add
          </button>
        )}
      </form>
    </div>
  );
}

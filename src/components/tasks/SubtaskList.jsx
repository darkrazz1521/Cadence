import { useState } from 'react';
import { AnimatePresence, motion, Reorder, useDragControls } from 'framer-motion';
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
      whileDrag={{
        scale: 1.015,
        backgroundColor: '#ffffff',
        boxShadow: '0 10px 24px -6px rgba(190, 24, 93, 0.16), 0 2px 6px rgba(42, 24, 34, 0.06)',
        zIndex: 20,
      }}
      transition={{ duration: 0.16 }}
      className="group relative flex items-center gap-2 rounded-xl border border-transparent px-2 py-1.5 transition-colors hover:border-rose-900/[0.06] hover:bg-rose-900/[0.025]"
    >
      {/* Drag Handle */}
      <button
        type="button"
        onPointerDown={(e) => dragControls.start(e)}
        aria-label="Drag to reorder sub-task"
        title="Drag to reorder"
        className="flex h-5 w-4 shrink-0 cursor-grab items-center justify-center text-rose-300 transition hover:text-[#6E5361] active:cursor-grabbing"
      >
        <GripVertical className="h-3.5 w-3.5" />
      </button>

      {/* Spring Checkbox */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.85 }}
        onClick={() => onToggle(taskId, subtask.id)}
        aria-label={subtask.isCompleted ? 'Mark sub-task incomplete' : 'Mark sub-task complete'}
        className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition-colors ${
          subtask.isCompleted
            ? 'border-[#E11D48] bg-[#E11D48] text-white shadow-[0_1px_4px_rgba(225,29,72,0.3)]'
            : 'border-rose-300/80 bg-white text-transparent hover:border-[#E11D48]'
        }`}
      >
        <AnimatePresence initial={false}>
          {subtask.isCompleted && (
            <motion.span
              key="sub-checked"
              initial={{ scale: 0, rotate: -15 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0 }}
              transition={{ type: 'spring', stiffness: 520, damping: 24 }}
            >
              <Check className="h-3 w-3 stroke-[3]" />
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>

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
            className="w-full rounded-md border border-rose-300 bg-white px-2 py-0.5 text-sm text-[#2A1822] outline-none focus:ring-2 focus:ring-rose-500/20"
          />
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setDraftTitle(subtask.title);
              setIsEditing(false);
            }}
            className="rounded p-1 text-[#9D7688] hover:bg-rose-100/60 hover:text-[#2A1822]"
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
            subtask.isCompleted ? 'text-[#9D7688] line-through' : 'text-[#2A1822]'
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
    <div className="mt-3.5 border-t border-rose-900/[0.07] pt-3 pl-5 sm:pl-8">
      <div className="border-l-2 border-rose-200/75 pl-3 sm:pl-4">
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
        <form
          onSubmit={handleAdd}
          className="mt-2 flex items-center gap-2 rounded-xl border border-rose-900/[0.07] bg-[#FFF2F6]/65 px-2.5 py-1 transition focus-within:border-rose-300 focus-within:bg-white focus-within:ring-2 focus-within:ring-rose-500/10"
        >
          <Plus className="h-3.5 w-3.5 shrink-0 text-[#9D7688]" />
          <input
            type="text"
            value={newSubtaskTitle}
            onChange={(e) => setNewSubtaskTitle(e.target.value)}
            placeholder="Add a sub-task and press Enter..."
            className="flex-1 bg-transparent py-1 text-sm text-[#2A1822] placeholder:text-[#9D7688] focus:outline-none"
          />
          <AnimatePresence initial={false}>
            {newSubtaskTitle.trim() && (
              <motion.button
                type="submit"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                whileTap={{ scale: 0.96 }}
                className="rounded-lg bg-[#E11D48] px-2.5 py-1 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#BE185D]"
              >
                Add
              </motion.button>
            )}
          </AnimatePresence>
        </form>
      </div>
    </div>
  );
}

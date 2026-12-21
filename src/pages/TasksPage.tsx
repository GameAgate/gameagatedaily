import { useEffect, useMemo, useState } from 'react';
import { Check, CheckSquare, Plus, Trash2 } from 'lucide-react';
import { useStudyFlow } from '../context/StudyFlowContext';
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TASK_TYPE_LABELS,
  type Task,
  type TaskPriority,
  type TaskStatus,
  type TaskType,
} from '../types/studyflow';
import { formatDate } from '../utils/date';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  INPUT_CLASS,
  LABEL_CLASS,
  Modal,
  TagBadge,
} from '../components/SharedUI';

const PRIORITY_RANK: Record<TaskPriority, number> = { high: 3, medium: 2, low: 1 };

export function TasksPage() {
  const {
    tasks,
    getTagById,
    getAvailableTagsForCurrentSemester,
    currentSemester,
    profile,
    addTask,
    editTask,
    removeTask,
    confirmAction,
  } = useStudyFlow();

  const [tagFilter, setTagFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('active');
  const [sortBy, setSortBy] = useState<'date' | 'priority'>('date');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);

  const availableTags = getAvailableTagsForCurrentSemester();
  const dateFmt = profile?.dateFormat || 'YYYY/MM/DD';

  const filteredTasks = useMemo(() => {
    return tasks
      .filter((t) => {
        if (tagFilter === 'none') return !t.tagId;
        if (tagFilter !== 'all' && t.tagId !== tagFilter) return false;
        if (statusFilter === 'active') return t.status !== 'done' && t.status !== 'cancelled';
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;
        return true;
      })
      .slice()
      .sort((a, b) => {
        if (sortBy === 'priority') return PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
        return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
      });
  }, [tasks, tagFilter, statusFilter, sortBy]);

  const toggleDone = async (task: Task) => {
    const next: TaskStatus = task.status === 'done' ? 'todo' : 'done';
    await editTask(task.id, { status: next });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">任務管理</h1>
          <p className="text-xs text-gray-500 mt-1 tabular-nums">
            共 {filteredTasks.length} 項符合篩選的任務
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
          className={BTN_PRIMARY}
        >
          <Plus className="w-4 h-4" />
          新增任務
        </button>
      </div>

      {/* Filters Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Tag Filter Pills (Interactive Filter Controls) */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setTagFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tagFilter === 'all' ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            全部標籤
          </button>
          {availableTags.map((tag) => (
            <button
              key={tag.id}
              type="button"
              onClick={() => setTagFilter(tag.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 border ${
                tagFilter === tag.id
                  ? 'border-gray-900 bg-white text-gray-900 shadow-xs'
                  : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: tag.color }} />
              {tag.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setTagFilter('none')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tagFilter === 'none' ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 text-gray-500 hover:bg-gray-50'
            }`}
          >
            未分類
          </button>
        </div>

        {/* Status & Sort */}
        <div className="flex items-center gap-2 shrink-0">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="篩選狀態"
            className="px-3 py-1.5 rounded-lg bg-white border border-gray-200 text-xs font-medium text-gray-700 cursor-pointer"
          >
            <option value="active">未完成</option>
            <option value="all">全部狀態</option>
            {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((k) => (
              <option key={k} value={k}>
                {TASK_STATUS_LABELS[k]}
              </option>
            ))}
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'date' | 'priority')}
            aria-label="排序方式"
            className="px-3 py-1.5 rounded-lg bg-white border border-gray-200 text-xs font-medium text-gray-700 cursor-pointer"
          >
            <option value="date">依日期排序</option>
            <option value="priority">依優先程度</option>
          </select>
        </div>
      </div>

      {/* Task List */}
      {filteredTasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="w-6 h-6" />}
          title="目前沒有符合條件的任務"
          action={
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
              className={BTN_PRIMARY}
            >
              <Plus className="w-4 h-4" />
              新增任務
            </button>
          }
        />
      ) : (
        <div className="sf-card divide-y divide-gray-100 overflow-hidden">
          {filteredTasks.map((task) => {
            const tag = getTagById(task.tagId);
            const done = task.status === 'done';
            return (
              <div
                key={task.id}
                className="flex items-center gap-3 px-5 py-3.5 hover:bg-gray-50/70 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => void toggleDone(task)}
                  aria-label={done ? `取消完成「${task.title}」` : `標記完成「${task.title}」`}
                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    done
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'border-gray-300 bg-white hover:border-blue-500'
                  }`}
                >
                  {done && <Check className="w-3.5 h-3.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditing(task);
                    setModalOpen(true);
                  }}
                  className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 text-left cursor-pointer"
                >
                  <span
                    className={`text-sm font-medium truncate ${
                      done ? 'line-through text-gray-400' : 'text-gray-900'
                    }`}
                  >
                    {task.title}
                  </span>
                  {tag && <TagBadge tag={tag} size="xs" />}
                </button>

                <div className="flex items-center gap-3 shrink-0 text-xs">
                  <span className="hidden sm:inline text-gray-500 tabular-nums">
                    {formatDate(task.dueDate, dateFmt)}
                  </span>
                  <span
                    className={`hidden md:inline font-medium ${
                      task.status === 'done'
                        ? 'text-emerald-600'
                        : task.status === 'in_progress'
                        ? 'text-blue-600'
                        : task.status === 'cancelled'
                        ? 'text-gray-400'
                        : 'text-gray-500'
                    }`}
                  >
                    {TASK_STATUS_LABELS[task.status]}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      confirmAction({
                        title: `刪除任務「${task.title}」`,
                        description: '確定要刪除此任務嗎？',
                        confirmLabel: '刪除',
                        destructive: true,
                        onConfirm: () => removeTask(task.id),
                      })
                    }
                    aria-label={`刪除 ${task.title}`}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <TaskModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        initial={editing}
        tags={availableTags}
        semesterId={currentSemester?.id || ''}
        onSave={async (data) => {
          if (editing) {
            await editTask(editing.id, data);
          } else {
            await addTask(data);
          }
        }}
      />
    </div>
  );
}

function TaskModal({
  open,
  onClose,
  initial,
  tags,
  semesterId,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  initial: Task | null;
  tags: ReturnType<ReturnType<typeof useStudyFlow>['getAvailableTagsForCurrentSemester']>;
  semesterId: string;
  onSave: (data: Omit<Task, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [tagId, setTagId] = useState('');
  const [type, setType] = useState<TaskType>('homework');
  const [dueDate, setDueDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState('60');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setTitle(initial.title);
      setTagId(initial.tagId || '');
      setType(initial.type);
      setDueDate(initial.dueDate || '');
      setStartTime(initial.startTime || '');
      setEndTime(initial.endTime || '');
      setEstimatedMinutes(String(initial.estimatedMinutes ?? 60));
      setPriority(initial.priority);
      setStatus(initial.status);
      setNotes(initial.notes || '');
    } else {
      setTitle('');
      setTagId('');
      setType('homework');
      setDueDate('');
      setStartTime('');
      setEndTime('');
      setEstimatedMinutes('60');
      setPriority('medium');
      setStatus('todo');
      setNotes('');
    }
  }, [open, initial]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const selectedTag = tags.find((t) => t.id === tagId);
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        tagId,
        courseId: selectedTag?.courseId || '',
        semesterId: selectedTag?.semesterId || semesterId,
        type,
        dueDate,
        startTime,
        endTime,
        estimatedMinutes: Math.max(0, Number(estimatedMinutes) || 0),
        priority,
        status,
        notes: notes.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={initial ? '編輯任務' : '新增任務'} size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={LABEL_CLASS} htmlFor="tsk-title">
            任務名稱 *
          </label>
          <input
            id="tsk-title"
            className={INPUT_CLASS}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例如：繳交獎學金申請表"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={LABEL_CLASS} htmlFor="tsk-tag">
              分類標籤
            </label>
            <select
              id="tsk-tag"
              className={INPUT_CLASS}
              value={tagId}
              onChange={(e) => setTagId(e.target.value)}
            >
              <option value="">未分類</option>
              <optgroup label="科目">
                {tags
                  .filter((t) => t.category === 'course')
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="行政與個人">
                {tags
                  .filter((t) => t.category === 'admin')
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>

          <div>
            <label className={LABEL_CLASS} htmlFor="tsk-type">
              任務類型
            </label>
            <select
              id="tsk-type"
              className={INPUT_CLASS}
              value={type}
              onChange={(e) => setType(e.target.value as TaskType)}
            >
              {(Object.keys(TASK_TYPE_LABELS) as TaskType[]).map((k) => (
                <option key={k} value={k}>
                  {TASK_TYPE_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label className={LABEL_CLASS} htmlFor="tsk-date">
              截止日期
            </label>
            <input
              id="tsk-date"
              type="date"
              className={`${INPUT_CLASS} tabular-nums`}
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="tsk-start">
              開始時間
            </label>
            <input
              id="tsk-start"
              type="time"
              className={`${INPUT_CLASS} tabular-nums`}
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="tsk-end">
              結束時間
            </label>
            <input
              id="tsk-end"
              type="time"
              className={`${INPUT_CLASS} tabular-nums`}
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className={LABEL_CLASS} htmlFor="tsk-mins">
              預計分鐘
            </label>
            <input
              id="tsk-mins"
              type="number"
              min="0"
              max="1440"
              className={`${INPUT_CLASS} tabular-nums`}
              value={estimatedMinutes}
              onChange={(e) => setEstimatedMinutes(e.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="tsk-priority">
              優先程度
            </label>
            <select
              id="tsk-priority"
              className={INPUT_CLASS}
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
            >
              {(Object.keys(TASK_PRIORITY_LABELS) as TaskPriority[]).map((k) => (
                <option key={k} value={k}>
                  {TASK_PRIORITY_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="tsk-status">
              狀態
            </label>
            <select
              id="tsk-status"
              className={INPUT_CLASS}
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
            >
              {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((k) => (
                <option key={k} value={k}>
                  {TASK_STATUS_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className={LABEL_CLASS} htmlFor="tsk-notes">
            備註
          </label>
          <textarea
            id="tsk-notes"
            className={`${INPUT_CLASS} min-h-[72px]`}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>
            取消
          </button>
          <button type="submit" disabled={saving} className={BTN_PRIMARY}>
            {saving ? '儲存中...' : '儲存'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

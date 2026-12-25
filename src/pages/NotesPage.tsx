import { useEffect, useMemo, useState } from 'react';
import { Edit2, FileText, Paperclip, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useStudyFlow } from '../context/StudyFlowContext';
import { REVIEW_STATUS_LABELS, type Note, type ReviewStatus } from '../types/studyflow';
import { sanitizeHttpsUrl } from '../utils/security';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  INPUT_CLASS,
  LABEL_CLASS,
  Modal,
  TagBadge,
} from '../components/SharedUI';

export function NotesPage() {
  const {
    notes,
    attachments,
    getTagById,
    getAvailableTagsForCurrentSemester,
    currentSemester,
    addNote,
    editNote,
    removeNote,
    uploadHandout,
    downloadAttachment,
    removeAttachment,
    confirmAction,
  } = useStudyFlow();

  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Note | null>(null);
  const [uploading, setUploading] = useState(false);

  const availableTags = getAvailableTagsForCurrentSemester();

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (tagFilter === 'none' && n.tagId) return false;
      if (tagFilter !== 'all' && tagFilter !== 'none' && n.tagId !== tagFilter) return false;
      if (statusFilter !== 'all' && n.reviewStatus !== statusFilter) return false;
      if (
        q &&
        !n.title.toLowerCase().includes(q) &&
        !n.content.toLowerCase().includes(q) &&
        !(n.chapter || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [notes, search, tagFilter, statusFilter]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await uploadHandout(file, {});
    } catch {
      // toast handled
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">筆記與講義</h1>
          <p className="text-xs text-gray-500 mt-1 tabular-nums">
            共 {notes.length} 篇筆記 · {attachments.length} 份附件
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className={`${BTN_SECONDARY} ${uploading ? 'opacity-60 pointer-events-none' : ''}`}>
            <Upload className="w-4 h-4" />
            {uploading ? '上傳中...' : '上傳講義'}
            <input
              type="file"
              className="hidden"
              accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.ppt,.pptx,.txt"
              onChange={handleUpload}
            />
          </label>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className={BTN_PRIMARY}
          >
            <Plus className="w-4 h-4" />
            新增筆記
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            className={`${INPUT_CLASS} pl-10`}
            placeholder="搜尋標題、章節或內容..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value)}
          aria-label="篩選標籤"
          className="px-3 py-2.5 rounded-xl bg-white border border-gray-200 text-xs font-medium text-gray-700 cursor-pointer"
        >
          <option value="all">全部標籤</option>
          {availableTags.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
          <option value="none">未分類</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="篩選複習狀態"
          className="px-3 py-2.5 rounded-xl bg-white border border-gray-200 text-xs font-medium text-gray-700 cursor-pointer"
        >
          <option value="all">全部狀態</option>
          {(Object.keys(REVIEW_STATUS_LABELS) as ReviewStatus[]).map((k) => (
            <option key={k} value={k}>
              {REVIEW_STATUS_LABELS[k]}
            </option>
          ))}
        </select>
      </div>

      {/* Notes Grid */}
      {filteredNotes.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-6 h-6" />}
          title="沒有符合條件的筆記"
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
              新增筆記
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredNotes.map((note) => {
            const tag = getTagById(note.tagId);
            return (
              <div key={note.id} className="sf-card p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <h2 className="text-sm font-semibold text-gray-900 truncate">{note.title}</h2>
                    <div className="flex items-center gap-2 flex-wrap">
                      {tag && <TagBadge tag={tag} size="xs" />}
                      {note.chapter && (
                        <span className="text-[11px] text-gray-500">{note.chapter}</span>
                      )}
                      <span className="text-[11px] text-gray-400">
                        {REVIEW_STATUS_LABELS[note.reviewStatus]}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(note);
                        setModalOpen(true);
                      }}
                      aria-label={`編輯 ${note.title}`}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        confirmAction({
                          title: `刪除筆記「${note.title}」`,
                          description: '確定要刪除此篇筆記嗎？',
                          confirmLabel: '刪除',
                          destructive: true,
                          onConfirm: () => removeNote(note.id),
                        })
                      }
                      aria-label={`刪除 ${note.title}`}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-gray-600 whitespace-pre-line line-clamp-4 leading-relaxed">
                  {note.content || '尚無內容'}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Attachments List */}
      {attachments.length > 0 && (
        <div className="sf-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
            <Paperclip className="w-4 h-4 text-gray-400" />
            講義與檔案附件
          </h2>
          <div className="divide-y divide-gray-100">
            {attachments.map((att) => {
              const isLocalBlob = att.storagePath?.startsWith('idb:');
              const safeUrl = sanitizeHttpsUrl(att.downloadURL);
              return (
                <div key={att.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  {isLocalBlob ? (
                    <button
                      type="button"
                      onClick={() => void downloadAttachment(att)}
                      className="text-blue-600 hover:underline truncate font-medium cursor-pointer text-left"
                    >
                      {att.fileName}
                    </button>
                  ) : safeUrl ? (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline truncate font-medium"
                    >
                      {att.fileName}
                    </a>
                  ) : (
                    <span className="text-gray-400 truncate font-medium" title="無效或非 HTTPS 連結">
                      {att.fileName}
                    </span>
                  )}
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs text-gray-400 tabular-nums">
                      {(att.fileSize / 1024).toFixed(0)} KB
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        confirmAction({
                          title: `刪除附件「${att.fileName}」`,
                          description: '檔案將永久移除。',
                          confirmLabel: '刪除',
                          destructive: true,
                          onConfirm: () => removeAttachment(att),
                        })
                      }
                      aria-label={`刪除 ${att.fileName}`}
                      className="text-gray-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <NoteFormModal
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
            await editNote(editing.id, data);
          } else {
            await addNote(data);
          }
        }}
      />
    </div>
  );
}

function NoteFormModal({
  open,
  onClose,
  initial,
  tags,
  semesterId,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  initial: Note | null;
  tags: ReturnType<ReturnType<typeof useStudyFlow>['getAvailableTagsForCurrentSemester']>;
  semesterId: string;
  onSave: (data: Omit<Note, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [chapter, setChapter] = useState('');
  const [tagId, setTagId] = useState('');
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>('not_started');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setTitle(initial.title);
      setChapter(initial.chapter || '');
      setTagId(initial.tagId || '');
      setReviewStatus(initial.reviewStatus);
      setContent(initial.content);
    } else {
      setTitle('');
      setChapter('');
      setTagId('');
      setReviewStatus('not_started');
      setContent('');
    }
  }, [open, initial]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const tag = tags.find((t) => t.id === tagId);
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        chapter: chapter.trim(),
        tagId,
        courseId: tag?.courseId || '',
        semesterId: tag?.semesterId || semesterId,
        reviewStatus,
        content,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={initial ? '編輯筆記' : '新增筆記'} size="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={LABEL_CLASS}>標題 *</label>
          <input className={INPUT_CLASS} value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={LABEL_CLASS}>分類標籤</label>
            <select className={INPUT_CLASS} value={tagId} onChange={(e) => setTagId(e.target.value)}>
              <option value="">未分類</option>
              {tags.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={LABEL_CLASS}>章節分類</label>
            <input className={INPUT_CLASS} placeholder="例如：Ch.3" value={chapter} onChange={(e) => setChapter(e.target.value)} />
          </div>
          <div>
            <label className={LABEL_CLASS}>複習狀態</label>
            <select
              className={INPUT_CLASS}
              value={reviewStatus}
              onChange={(e) => setReviewStatus(e.target.value as ReviewStatus)}
            >
              {(Object.keys(REVIEW_STATUS_LABELS) as ReviewStatus[]).map((k) => (
                <option key={k} value={k}>
                  {REVIEW_STATUS_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className={LABEL_CLASS}>內容</label>
          <textarea
            className={`${INPUT_CLASS} min-h-[200px] leading-relaxed`}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="輸入課程重點、筆記或待查問題..."
          />
        </div>
        <div className="flex justify-end gap-2.5 pt-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>取消</button>
          <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? '儲存中...' : '儲存'}</button>
        </div>
      </form>
    </Modal>
  );
}

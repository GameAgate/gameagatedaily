import { useEffect, useState } from 'react';
import { TAG_COLOR_PALETTE, type Course } from '../types/studyflow';
import { BTN_PRIMARY, BTN_SECONDARY, INPUT_CLASS, LABEL_CLASS, Modal } from './SharedUI';

interface Props {
  open: boolean;
  onClose: () => void;
  defaultPassScore?: number;
  initialCourse?: Course | null;
  onSave: (data: {
    name: string;
    instructor: string;
    credits: number;
    passScore: number;
    color: string;
    notes: string;
  }) => Promise<void>;
}

export function CourseFormModal({
  open,
  onClose,
  defaultPassScore = 60,
  initialCourse,
  onSave,
}: Props) {
  const [name, setName] = useState('');
  const [instructor, setInstructor] = useState('');
  const [credits, setCredits] = useState('3');
  const [passScore, setPassScore] = useState(String(defaultPassScore));
  const [color, setColor] = useState(TAG_COLOR_PALETTE[0].value);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialCourse) {
      setName(initialCourse.name);
      setInstructor(initialCourse.instructor || '');
      setCredits(String(initialCourse.credits ?? 3));
      setPassScore(String(initialCourse.passScore ?? defaultPassScore));
      setColor(initialCourse.color || TAG_COLOR_PALETTE[0].value);
      setNotes(initialCourse.notes || '');
    } else {
      setName('');
      setInstructor('');
      setCredits('3');
      setPassScore(String(defaultPassScore));
      setColor(TAG_COLOR_PALETTE[0].value);
      setNotes('');
    }
    setError('');
  }, [open, initialCourse, defaultPassScore]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('請輸入科目名稱');
      return;
    }
    const ps = Number(passScore);
    if (Number.isNaN(ps) || ps < 0 || ps > 100) {
      setError('及格標準須介於 0 到 100 之間');
      return;
    }
    const cr = Number(credits);
    if (Number.isNaN(cr) || cr < 0 || cr > 20) {
      setError('學分數須介於 0 到 20 之間');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({
        name: name.trim(),
        instructor: instructor.trim(),
        credits: cr,
        passScore: ps,
        color,
        notes: notes.trim(),
      });
      onClose();
    } catch {
      // handled in context toast
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialCourse ? '編輯科目' : '新增科目'}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={LABEL_CLASS} htmlFor="course-name">
            科目名稱 *
          </label>
          <input
            id="course-name"
            className={INPUT_CLASS}
            placeholder="例如：語言學"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={LABEL_CLASS} htmlFor="course-instructor">
              授課教師
            </label>
            <input
              id="course-instructor"
              className={INPUT_CLASS}
              placeholder="選填"
              value={instructor}
              onChange={(e) => setInstructor(e.target.value)}
              maxLength={100}
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="course-credits">
              學分數
            </label>
            <input
              id="course-credits"
              type="number"
              min="0"
              max="20"
              step="0.5"
              className={`${INPUT_CLASS} tabular-nums`}
              value={credits}
              onChange={(e) => setCredits(e.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="course-pass">
              及格標準
            </label>
            <input
              id="course-pass"
              type="number"
              min="0"
              max="100"
              className={`${INPUT_CLASS} tabular-nums`}
              value={passScore}
              onChange={(e) => setPassScore(e.target.value)}
            />
          </div>
        </div>

        <div>
          <span className={LABEL_CLASS}>標籤顏色</span>
          <div className="flex flex-wrap gap-2">
            {TAG_COLOR_PALETTE.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setColor(c.value)}
                aria-label={`選擇${c.name}色`}
                className={`w-8 h-8 rounded-lg flex items-center justify-center border-2 transition-all cursor-pointer ${
                  color === c.value ? 'border-gray-900 scale-105' : 'border-transparent'
                }`}
                style={{ backgroundColor: c.softBg }}
              >
                <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: c.value }} />
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className={LABEL_CLASS} htmlFor="course-notes">
            課程備註
          </label>
          <textarea
            id="course-notes"
            className={`${INPUT_CLASS} min-h-[80px] resize-y`}
            placeholder="教室、上課時間或評分備註（選填）"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={2000}
          />
        </div>

        {error && <p className="text-xs text-rose-600">{error}</p>}

        <div className="flex justify-end gap-2.5 pt-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>
            取消
          </button>
          <button type="submit" disabled={saving} className={BTN_PRIMARY}>
            {saving ? '儲存中...' : initialCourse ? '儲存變更' : '新增科目'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

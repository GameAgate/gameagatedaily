import { useState } from 'react';
import { CalendarRange, Check, Copy, Edit2, Plus, Trash2 } from 'lucide-react';
import { useStudyFlow } from '../context/StudyFlowContext';
import { TERM_TYPE_LABELS, type Semester, type TermType } from '../types/studyflow';
import { formatDate, getTodayISO } from '../utils/date';
import { calculateCourseGrades } from '../utils/grades';
import { BTN_PRIMARY, BTN_SECONDARY, EmptyState, GradeBadge, INPUT_CLASS, LABEL_CLASS, Modal } from '../components/SharedUI';

export function SemestersPage() {
  const {
    semesters,
    courses,
    getAssessmentsForCourse,
    badgeThresholds,
    profile,
    setWizardOpen,
    updateSemester,
    removeSemester,
    copySemester,
    setCurrentSemesterId,
    setActivePage,
    confirmAction,
  } = useStudyFlow();

  const [editing, setEditing] = useState<Semester | null>(null);
  const [copySource, setCopySource] = useState<Semester | null>(null);

  const dateFmt = profile?.dateFormat || 'YYYY/MM/DD';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">學期管理</h1>
          <p className="text-xs text-gray-500 mt-1">所有歷史學期成績皆獨立保存，不會互相覆蓋</p>
        </div>
        <button type="button" onClick={() => setWizardOpen(true)} className={BTN_PRIMARY}>
          <Plus className="w-4 h-4" />
          新增學期
        </button>
      </div>

      {semesters.length === 0 ? (
        <EmptyState
          icon={<CalendarRange className="w-6 h-6" />}
          title="尚未建立任何學期"
          action={
            <button type="button" onClick={() => setWizardOpen(true)} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              建立第一個學期
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {semesters.map((sem) => {
            const semCourses = courses.filter((c) => c.semesterId === sem.id);
            const scored = semCourses
              .map((c) => calculateCourseGrades(getAssessmentsForCourse(c.id), badgeThresholds))
              .map((s) => (s.finalScore !== null ? s.finalScore : s.currentScore))
              .filter((v): v is number => v !== null);
            const avg = scored.length > 0 ? scored.reduce((a, b) => a + b, 0) / scored.length : null;

            return (
              <div key={sem.id} className="sf-card p-6 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-semibold text-gray-900 truncate">{sem.name}</h2>
                      {sem.isCurrent && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700">
                          <Check className="w-3 h-3" />
                          目前學期
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-1 tabular-nums">
                      {sem.academicYearName} · {TERM_TYPE_LABELS[sem.termType]} ·{' '}
                      {formatDate(sem.startDate, dateFmt)} ～ {formatDate(sem.endDate, dateFmt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setCopySource(sem)}
                      title="複製課程設定至新學期"
                      aria-label={`複製 ${sem.name}`}
                      className="p-2 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(sem)}
                      aria-label={`編輯 ${sem.name}`}
                      className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        confirmAction({
                          title: `刪除學期「${sem.name}」`,
                          description: '確定要刪除此學期及其所有課程與評分紀錄嗎？此操作無法復原。',
                          confirmLabel: '確認刪除',
                          destructive: true,
                          onConfirm: () => removeSemester(sem.id),
                        })
                      }
                      aria-label={`刪除 ${sem.name}`}
                      className="p-2 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Summary stats */}
                <div className="flex items-center justify-between py-3 px-4 rounded-xl bg-[#F8F9FB] text-xs">
                  <span className="text-gray-500 tabular-nums">{semCourses.length} 門課程</span>
                  <div className="flex items-center gap-2">
                    <span className="text-gray-500">平均</span>
                    <span className="font-semibold text-gray-900 tabular-nums">
                      {avg !== null ? `${avg.toFixed(1)} 分` : '尚無成績'}
                    </span>
                    {avg !== null && (
                      <GradeBadge
                        badge={calculateCourseGrades(
                          [{ id: 'x', ownerId: '', semesterId: '', courseId: '', name: '', type: 'other', weight: 100, mode: 'individual', maxScore: 100, actualScore: avg }],
                          badgeThresholds
                        ).badge}
                      />
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentSemesterId(sem.id);
                      setActivePage('dashboard');
                    }}
                    className={`${BTN_SECONDARY} text-xs py-2 px-3`}
                  >
                    查看課程與成績
                  </button>
                  {!sem.isCurrent && (
                    <button
                      type="button"
                      onClick={() => void updateSemester(sem.id, { isCurrent: true })}
                      className="text-xs font-medium text-blue-600 hover:text-blue-700 px-3 py-2 cursor-pointer"
                    >
                      設為目前學期
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Semester Modal */}
      {editing && (
        <EditSemesterModal
          semester={editing}
          onClose={() => setEditing(null)}
          onSave={async (patch) => {
            await updateSemester(editing.id, patch);
            setEditing(null);
          }}
        />
      )}

      {/* Copy Semester Modal */}
      {copySource && (
        <CopySemesterModal
          source={copySource}
          onClose={() => setCopySource(null)}
          onCopy={async (newName, yearName, start, end, setCurrent) => {
            await copySemester(copySource, newName, yearName, start, end, setCurrent);
            setCopySource(null);
          }}
        />
      )}
    </div>
  );
}

function EditSemesterModal({
  semester,
  onClose,
  onSave,
}: {
  semester: Semester;
  onClose: () => void;
  onSave: (patch: Partial<Semester>) => Promise<void>;
}) {
  const [name, setName] = useState(semester.name);
  const [academicYearName, setAcademicYearName] = useState(semester.academicYearName);
  const [termType, setTermType] = useState<TermType>(semester.termType);
  const [startDate, setStartDate] = useState(semester.startDate);
  const [endDate, setEndDate] = useState(semester.endDate);
  const [isCurrent, setIsCurrent] = useState(semester.isCurrent);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSave({ name: name.trim(), academicYearName: academicYearName.trim(), termType, startDate, endDate, isCurrent });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="編輯學期" size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={LABEL_CLASS}>學年</label>
            <input className={INPUT_CLASS} value={academicYearName} onChange={(e) => setAcademicYearName(e.target.value)} required />
          </div>
          <div>
            <label className={LABEL_CLASS}>類型</label>
            <select className={INPUT_CLASS} value={termType} onChange={(e) => setTermType(e.target.value as TermType)}>
              {(Object.keys(TERM_TYPE_LABELS) as TermType[]).map((k) => (
                <option key={k} value={k}>
                  {TERM_TYPE_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className={LABEL_CLASS}>學期名稱</label>
          <input className={INPUT_CLASS} value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={LABEL_CLASS}>開始日期</label>
            <input type="date" className={`${INPUT_CLASS} tabular-nums`} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div>
            <label className={LABEL_CLASS}>結束日期</label>
            <input type="date" className={`${INPUT_CLASS} tabular-nums`} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        </div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={isCurrent} onChange={(e) => setIsCurrent(e.target.checked)} className="w-4 h-4 accent-blue-600" />
          <span className="text-sm text-gray-700">設為目前學期</span>
        </label>
        <div className="flex justify-end gap-2.5 pt-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>取消</button>
          <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? '儲存中...' : '儲存'}</button>
        </div>
      </form>
    </Modal>
  );
}

function CopySemesterModal({
  source,
  onClose,
  onCopy,
}: {
  source: Semester;
  onClose: () => void;
  onCopy: (name: string, year: string, start: string, end: string, isCurrent: boolean) => Promise<void>;
}) {
  const [name, setName] = useState(`${source.name}（複製）`);
  const [year, setYear] = useState(source.academicYearName);
  const [start, setStart] = useState(getTodayISO());
  const [end, setEnd] = useState('');
  const [isCurrent, setIsCurrent] = useState(true);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onCopy(name.trim(), year.trim(), start, end, isCurrent);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="複製學期課程設定" subtitle="僅複製科目與評分制度，不複製舊成績" size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={LABEL_CLASS}>新學期名稱</label>
          <input className={INPUT_CLASS} value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div>
          <label className={LABEL_CLASS}>學年名稱</label>
          <input className={INPUT_CLASS} value={year} onChange={(e) => setYear(e.target.value)} required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={LABEL_CLASS}>開始日期</label>
            <input type="date" className={`${INPUT_CLASS} tabular-nums`} value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div>
            <label className={LABEL_CLASS}>結束日期</label>
            <input type="date" className={`${INPUT_CLASS} tabular-nums`} value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        </div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={isCurrent} onChange={(e) => setIsCurrent(e.target.checked)} className="w-4 h-4 accent-blue-600" />
          <span className="text-sm text-gray-700">設為目前學期</span>
        </label>
        <div className="flex justify-end gap-2.5 pt-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>取消</button>
          <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? '複製中...' : '確認複製'}</button>
        </div>
      </form>
    </Modal>
  );
}

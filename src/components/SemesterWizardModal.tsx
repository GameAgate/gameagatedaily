import { useEffect, useState } from 'react';
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useStudyFlow } from '../context/StudyFlowContext';
import type { WizardCourseDraft } from '../services/studyflowDb';
import {
  ASSESSMENT_TYPE_LABELS,
  TAG_COLOR_PALETTE,
  TERM_TYPE_LABELS,
  type AssessmentMode,
  type AssessmentType,
  type TermType,
} from '../types/studyflow';
import { generateId, getTodayISO } from '../utils/date';
import { validateWeights } from '../utils/grades';
import { BTN_PRIMARY, BTN_SECONDARY, INPUT_CLASS, LABEL_CLASS, Modal } from './SharedUI';

const STEPS = [
  { id: 1, label: '基本資料' },
  { id: 2, label: '新增科目' },
  { id: 3, label: '評分項目' },
  { id: 4, label: '確認建立' },
];

export function SemesterWizardModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { createSemester, profile } = useStudyFlow();

  const [step, setStep] = useState(1);
  const [academicYearName, setAcademicYearName] = useState('115 學年度');
  const [termType, setTermType] = useState<TermType>('first');
  const [name, setName] = useState('115 學年度第一學期');
  const [startDate, setStartDate] = useState(getTodayISO());
  const [endDate, setEndDate] = useState('');
  const [isCurrent, setIsCurrent] = useState(true);

  const [courses, setCourses] = useState<WizardCourseDraft[]>([]);
  const [activeCourseIdx, setActiveCourseIdx] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setAcademicYearName('115 學年度');
    setTermType('first');
    setName('115 學年度第一學期');
    setStartDate(getTodayISO());
    setEndDate('');
    setIsCurrent(true);
    setCourses([]);
    setActiveCourseIdx(0);
    setError('');
  }, [open]);

  const handleTermChange = (nextTerm: TermType) => {
    setTermType(nextTerm);
    if (nextTerm !== 'custom') {
      setName(`${academicYearName}${TERM_TYPE_LABELS[nextTerm]}`);
    }
  };

  const addDraftCourse = () => {
    const color = TAG_COLOR_PALETTE[courses.length % TAG_COLOR_PALETTE.length].value;
    setCourses((prev) => [
      ...prev,
      {
        tempId: generateId('tmp'),
        name: '',
        instructor: '',
        credits: 3,
        notes: '',
        passScore: profile?.defaultPassScore ?? 60,
        color,
        assessments: [
          { name: '作業', type: 'homework', weight: 20, date: '', mode: 'individual', maxScore: 100 },
          { name: '期中考', type: 'midterm', weight: 40, date: '', mode: 'individual', maxScore: 100 },
          { name: '期末考', type: 'final', weight: 40, date: '', mode: 'individual', maxScore: 100 },
        ],
      },
    ]);
  };

  const updateDraftCourse = (idx: number, patch: Partial<WizardCourseDraft>) => {
    setCourses((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  };

  const removeDraftCourse = (idx: number) => {
    setCourses((prev) => prev.filter((_, i) => i !== idx));
    setActiveCourseIdx((prev) => Math.max(0, Math.min(prev, courses.length - 2)));
  };

  const addDraftAssessment = (courseIdx: number) => {
    setCourses((prev) =>
      prev.map((c, i) =>
        i === courseIdx
          ? {
              ...c,
              assessments: [
                ...c.assessments,
                {
                  name: '',
                  type: 'homework' as AssessmentType,
                  weight: 10,
                  date: '',
                  mode: 'individual' as AssessmentMode,
                  maxScore: 100,
                },
              ],
            }
          : c
      )
    );
  };

  const updateDraftAssessment = (
    courseIdx: number,
    aIdx: number,
    patch: Partial<WizardCourseDraft['assessments'][number]>
  ) => {
    setCourses((prev) =>
      prev.map((c, i) =>
        i === courseIdx
          ? {
              ...c,
              assessments: c.assessments.map((a, j) => (j === aIdx ? { ...a, ...patch } : a)),
            }
          : c
      )
    );
  };

  const removeDraftAssessment = (courseIdx: number, aIdx: number) => {
    setCourses((prev) =>
      prev.map((c, i) =>
        i === courseIdx ? { ...c, assessments: c.assessments.filter((_, j) => j !== aIdx) } : c
      )
    );
  };

  const goNext = () => {
    setError('');
    if (step === 1) {
      if (!academicYearName.trim() || !name.trim()) {
        setError('請填寫學年與學期名稱');
        return;
      }
      if (startDate && endDate && endDate < startDate) {
        setError('結束日期不可早於開始日期');
        return;
      }
    }
    if (step === 2) {
      const invalid = courses.some((c) => !c.name.trim());
      if (invalid) {
        setError('請填寫所有已新增科目的名稱');
        return;
      }
      setActiveCourseIdx(0);
    }
    if (step === 3) {
      for (const c of courses) {
        if (c.assessments.some((a) => !a.name.trim())) {
          setError(`「${c.name}」有尚未命名的評分項目`);
          return;
        }
      }
    }
    setStep((s) => Math.min(4, s + 1));
  };

  const handleConfirm = async () => {
    setSaving(true);
    setError('');
    try {
      await createSemester(
        {
          academicYearName: academicYearName.trim(),
          termType,
          name: name.trim(),
          startDate,
          endDate,
          isCurrent,
        },
        courses.filter((c) => c.name.trim())
      );
      onClose();
    } catch {
      // toast handled by context
    } finally {
      setSaving(false);
    }
  };

  const activeCourse = courses[activeCourseIdx];
  const activeWeight = activeCourse ? validateWeights(activeCourse.assessments) : null;

  return (
    <Modal open={open} onClose={onClose} title="新增學期" size="xl">
      {/* Stepper */}
      <div className="flex items-center justify-between gap-2 pb-6 mb-6 border-b border-gray-100 overflow-x-auto">
        {STEPS.map((s, idx) => {
          const done = step > s.id;
          const active = step === s.id;
          return (
            <div key={s.id} className="flex items-center gap-2 shrink-0">
              <div
                className={`w-7 h-7 rounded-full text-xs font-semibold flex items-center justify-center transition-colors ${
                  done
                    ? 'bg-emerald-600 text-white'
                    : active
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-500'
                }`}
              >
                {done ? <Check className="w-3.5 h-3.5" /> : s.id}
              </div>
              <span
                className={`text-xs sm:text-sm font-medium whitespace-nowrap ${
                  active ? 'text-gray-900' : 'text-gray-400'
                }`}
              >
                {s.label}
              </span>
              {idx < STEPS.length - 1 && <div className="w-6 sm:w-12 h-px bg-gray-200 mx-1" />}
            </div>
          );
        })}
      </div>

      {/* Step 1: Basic Info */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS} htmlFor="wiz-year">
                學年 *
              </label>
              <input
                id="wiz-year"
                className={INPUT_CLASS}
                value={academicYearName}
                onChange={(e) => {
                  const val = e.target.value;
                  setAcademicYearName(val);
                  if (termType !== 'custom') setName(`${val}${TERM_TYPE_LABELS[termType]}`);
                }}
                placeholder="例如：115 學年度"
              />
            </div>
            <div>
              <label className={LABEL_CLASS} htmlFor="wiz-term">
                學期類型 *
              </label>
              <select
                id="wiz-term"
                className={INPUT_CLASS}
                value={termType}
                onChange={(e) => handleTermChange(e.target.value as TermType)}
              >
                {(Object.keys(TERM_TYPE_LABELS) as TermType[]).map((k) => (
                  <option key={k} value={k}>
                    {TERM_TYPE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={LABEL_CLASS} htmlFor="wiz-name">
              學期名稱 *
            </label>
            <input
              id="wiz-name"
              className={INPUT_CLASS}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：115 學年度第一學期"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS} htmlFor="wiz-start">
                開始日期
              </label>
              <input
                id="wiz-start"
                type="date"
                className={`${INPUT_CLASS} tabular-nums`}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div>
              <label className={LABEL_CLASS} htmlFor="wiz-end">
                結束日期
              </label>
              <input
                id="wiz-end"
                type="date"
                className={`${INPUT_CLASS} tabular-nums`}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 pt-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isCurrent}
              onChange={(e) => setIsCurrent(e.target.checked)}
              className="w-4 h-4 rounded accent-blue-600"
            />
            <span className="text-sm text-gray-700">設為目前學期</span>
          </label>
        </div>
      )}

      {/* Step 2: Courses */}
      {step === 2 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">可先新增科目，或建立後再從首頁補充。</p>
            <button type="button" onClick={addDraftCourse} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              新增科目
            </button>
          </div>

          {courses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-200 p-10 text-center">
              <p className="text-sm text-gray-500 mb-3">尚未新增科目</p>
              <button type="button" onClick={addDraftCourse} className={BTN_SECONDARY}>
                <Plus className="w-4 h-4" />
                新增第一門科目
              </button>
            </div>
          ) : (
            <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
              {courses.map((c, idx) => (
                <div
                  key={c.tempId}
                  className="p-4 rounded-xl bg-[#F8F9FB] border border-gray-100 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-gray-500">科目 {idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => removeDraftCourse(idx)}
                      aria-label={`刪除科目 ${c.name || idx + 1}`}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="sm:col-span-2">
                      <input
                        className={INPUT_CLASS}
                        placeholder="科目名稱 *"
                        value={c.name}
                        onChange={(e) => updateDraftCourse(idx, { name: e.target.value })}
                      />
                    </div>
                    <input
                      className={INPUT_CLASS}
                      placeholder="授課教師（選填）"
                      value={c.instructor || ''}
                      onChange={(e) => updateDraftCourse(idx, { instructor: e.target.value })}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min="0"
                        max="20"
                        step="0.5"
                        className={`${INPUT_CLASS} tabular-nums`}
                        placeholder="學分"
                        value={c.credits ?? 3}
                        onChange={(e) => updateDraftCourse(idx, { credits: Number(e.target.value) })}
                      />
                      <input
                        type="number"
                        min="0"
                        max="100"
                        className={`${INPUT_CLASS} tabular-nums`}
                        placeholder="及格"
                        value={c.passScore}
                        onChange={(e) => updateDraftCourse(idx, { passScore: Number(e.target.value) })}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Step 3: Assessments */}
      {step === 3 && (
        <div className="space-y-4">
          {courses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-200 p-10 text-center text-sm text-gray-500">
              尚未新增任何科目，可直接前往下一步確認建立。
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {courses.map((c, idx) => {
                  const w = validateWeights(c.assessments);
                  return (
                    <button
                      key={c.tempId}
                      type="button"
                      onClick={() => setActiveCourseIdx(idx)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer flex items-center gap-2 ${
                        activeCourseIdx === idx
                          ? 'bg-gray-900 text-white'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      <span>{c.name || `科目 ${idx + 1}`}</span>
                      <span
                        className={`tabular-nums ${
                          activeCourseIdx === idx
                            ? 'text-white/80'
                            : w.status === 'complete'
                            ? 'text-emerald-600'
                            : w.status === 'over'
                            ? 'text-rose-600'
                            : 'text-amber-600'
                        }`}
                      >
                        {w.totalWeight}%
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeCourse && activeWeight && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl bg-[#F8F9FB]">
                    <div className="flex items-center gap-2 text-xs font-medium">
                      {activeWeight.status === 'complete' ? (
                        <span className="text-emerald-700 flex items-center gap-1.5">
                          <Check className="w-4 h-4" />
                          {activeWeight.message}
                        </span>
                      ) : activeWeight.status === 'over' ? (
                        <span className="text-rose-600 flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4" />
                          {activeWeight.message}
                        </span>
                      ) : (
                        <span className="text-amber-700 flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4" />
                          {activeWeight.message}（可先存為草稿）
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => addDraftAssessment(activeCourseIdx)}
                      className="text-xs font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      新增評分項目
                    </button>
                  </div>

                  <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                    {activeCourse.assessments.map((a, aIdx) => (
                      <div
                        key={aIdx}
                        className="grid grid-cols-12 gap-2 items-center bg-white border border-gray-100 rounded-xl p-2.5"
                      >
                        <input
                          className="col-span-12 sm:col-span-3 px-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:border-blue-500"
                          placeholder="項目名稱 *"
                          value={a.name}
                          onChange={(e) =>
                            updateDraftAssessment(activeCourseIdx, aIdx, { name: e.target.value })
                          }
                        />
                        <select
                          className="col-span-5 sm:col-span-2 px-2 py-2 text-xs border border-gray-200 rounded-lg bg-white focus:outline-none focus:border-blue-500"
                          value={a.type}
                          onChange={(e) =>
                            updateDraftAssessment(activeCourseIdx, aIdx, {
                              type: e.target.value as AssessmentType,
                            })
                          }
                        >
                          {(Object.keys(ASSESSMENT_TYPE_LABELS) as AssessmentType[]).map((k) => (
                            <option key={k} value={k}>
                              {ASSESSMENT_TYPE_LABELS[k]}
                            </option>
                          ))}
                        </select>
                        <div className="col-span-3 sm:col-span-2 flex items-center gap-1">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            className="w-full px-2 py-2 text-xs border border-gray-200 rounded-lg tabular-nums focus:outline-none focus:border-blue-500"
                            value={a.weight}
                            onChange={(e) =>
                              updateDraftAssessment(activeCourseIdx, aIdx, {
                                weight: Number(e.target.value),
                              })
                            }
                          />
                          <span className="text-xs text-gray-400">%</span>
                        </div>
                        <input
                          type="date"
                          className="col-span-4 sm:col-span-3 px-2 py-2 text-xs border border-gray-200 rounded-lg tabular-nums focus:outline-none focus:border-blue-500"
                          value={a.date || ''}
                          onChange={(e) =>
                            updateDraftAssessment(activeCourseIdx, aIdx, { date: e.target.value })
                          }
                        />
                        <div className="col-span-12 sm:col-span-2 flex items-center justify-end gap-1">
                          <select
                            className="px-2 py-2 text-xs border border-gray-200 rounded-lg bg-white"
                            value={a.mode}
                            onChange={(e) =>
                              updateDraftAssessment(activeCourseIdx, aIdx, {
                                mode: e.target.value as AssessmentMode,
                              })
                            }
                          >
                            <option value="individual">個人</option>
                            <option value="group">團體</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => removeDraftAssessment(activeCourseIdx, aIdx)}
                            aria-label="刪除項目"
                            className="p-1.5 text-gray-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Step 4: Summary */}
      {step === 4 && (
        <div className="space-y-4">
          <div className="p-5 rounded-2xl bg-[#F8F9FB] space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-base font-semibold text-gray-900">{name}</h3>
              <span className="text-xs text-gray-500 tabular-nums">
                {startDate || '—'} ～ {endDate || '—'}
              </span>
            </div>
            <p className="text-xs text-gray-500">
              {academicYearName} · {TERM_TYPE_LABELS[termType]}
              {isCurrent ? ' · 設為目前學期' : ''}
            </p>
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-gray-500">
              科目摘要（共 {courses.length} 門）
            </h4>
            {courses.length === 0 ? (
              <p className="text-sm text-gray-400">建立後可於首頁新增科目。</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {courses.map((c) => {
                  const w = validateWeights(c.assessments);
                  return (
                    <div
                      key={c.tempId}
                      className="p-4 rounded-xl border border-gray-100 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900 truncate">{c.name}</p>
                        <p className="text-xs text-gray-500 mt-0.5 tabular-nums">
                          {c.assessments.length} 項評分 · {c.credits ?? 3} 學分
                        </p>
                      </div>
                      <span
                        className={`text-xs font-medium tabular-nums ${
                          w.status === 'complete' ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      >
                        {w.totalWeight}%
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {error && <p className="text-xs text-rose-600 mt-4">{error}</p>}

      {/* Footer Navigation */}
      <div className="flex items-center justify-between pt-6 mt-6 border-t border-gray-100">
        <button
          type="button"
          onClick={() => (step === 1 ? onClose() : setStep((s) => s - 1))}
          className={BTN_SECONDARY}
        >
          {step === 1 ? (
            '取消'
          ) : (
            <>
              <ChevronLeft className="w-4 h-4" />
              上一步
            </>
          )}
        </button>

        {step < 4 ? (
          <button type="button" onClick={goNext} className={BTN_PRIMARY}>
            下一步
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button type="button" onClick={handleConfirm} disabled={saving} className={BTN_PRIMARY}>
            {saving ? '建立中...' : '確認建立'}
          </button>
        )}
      </div>
    </Modal>
  );
}

import { useState } from 'react';
import { BookOpen, ChevronRight, Edit2, Plus, Trash2 } from 'lucide-react';
import { useStudyFlow } from '../context/StudyFlowContext';
import type { Course } from '../types/studyflow';
import { calculateCourseGrades } from '../utils/grades';
import { CourseFormModal } from '../components/CourseFormModal';
import { BTN_PRIMARY, EmptyState, GradeBadge, TagBadge } from '../components/SharedUI';

export function CoursesPage() {
  const {
    semesters,
    currentSemester,
    setCurrentSemesterId,
    currentSemesterCourses,
    getAssessmentsForCourse,
    getTagById,
    badgeThresholds,
    profile,
    addCourse,
    editCourse,
    removeCourse,
    openCourseDetail,
    setWizardOpen,
    confirmAction,
  } = useStudyFlow();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);

  const totalCredits = currentSemesterCourses.reduce((sum, c) => sum + (c.credits ?? 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">課程管理</h1>
          {currentSemester && (
            <div className="flex flex-wrap items-center gap-3 mt-2">
              <select
                value={currentSemester.id}
                onChange={(e) => setCurrentSemesterId(e.target.value)}
                aria-label="選擇學期"
                className="px-3 py-1.5 rounded-lg bg-white border border-gray-200 text-xs sm:text-sm font-medium text-gray-700 cursor-pointer"
              >
                {semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <span className="text-xs text-gray-500 tabular-nums">
                {currentSemesterCourses.length} 門課程 · 共 {totalCredits} 學分
              </span>
            </div>
          )}
        </div>
        {currentSemester ? (
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className={BTN_PRIMARY}
          >
            <Plus className="w-4 h-4" />
            新增科目
          </button>
        ) : (
          <button type="button" onClick={() => setWizardOpen(true)} className={BTN_PRIMARY}>
            <Plus className="w-4 h-4" />
            新增學期
          </button>
        )}
      </div>

      {!currentSemester ? (
        <EmptyState
          icon={<BookOpen className="w-6 h-6" />}
          title="請先建立學期"
          description="建立學期後即可新增與管理所有課程。"
          action={
            <button type="button" onClick={() => setWizardOpen(true)} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              新增學期
            </button>
          }
        />
      ) : currentSemesterCourses.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-6 h-6" />}
          title="本學期尚無課程"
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
              新增第一門課程
            </button>
          }
        />
      ) : (
        <>
          {/* Mobile compact card list */}
          <div className="sm:hidden grid grid-cols-1 gap-2.5">
            {currentSemesterCourses.map((course) => {
              const summary = calculateCourseGrades(
                getAssessmentsForCourse(course.id),
                badgeThresholds
              );
              const score = summary.finalScore !== null ? summary.finalScore : summary.currentScore;
              return (
                <div key={course.id} className="sf-card p-3.5 flex items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => openCourseDetail(course.id)}
                    className="flex-1 min-w-0 text-left space-y-1.5 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <TagBadge tag={getTagById(course.tagId)} fallbackName={course.name} size="xs" />
                      <GradeBadge badge={summary.badge} />
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-500 tabular-nums">
                      <span className="font-semibold text-gray-900">
                        {score !== null ? `${score.toFixed(score % 1 === 0 ? 0 : 1)} 分` : '尚無成績'}
                      </span>
                      <span>·</span>
                      <span>{course.credits ?? 3} 學分</span>
                      <span>·</span>
                      <span>已評 {summary.gradedWeight}%</span>
                    </div>
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(course);
                        setModalOpen(true);
                      }}
                      aria-label={`編輯 ${course.name}`}
                      className="p-2 rounded-lg text-gray-400 hover:text-blue-600 cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        confirmAction({
                          title: `刪除課程「${course.name}」`,
                          description:
                            '將會同步刪除此課程的所有評分項目與專屬科目標籤，並解除任務、筆記、日曆事件的關聯。確定要刪除嗎？',
                          confirmLabel: '確認刪除',
                          destructive: true,
                          onConfirm: () => removeCourse(course),
                        })
                      }
                      aria-label={`刪除 ${course.name}`}
                      className="p-2 rounded-lg text-gray-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop table view */}
          <div className="hidden sm:block sf-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-100 text-xs font-medium text-gray-500 bg-[#FAFBFD]">
                    <th className="py-3.5 px-5">科目</th>
                    <th className="py-3.5 px-4">教師</th>
                    <th className="py-3.5 px-4 text-right">學分</th>
                    <th className="py-3.5 px-4 text-right">目前成績</th>
                    <th className="py-3.5 px-4">徽章</th>
                    <th className="py-3.5 px-4 text-right">已評比重</th>
                    <th className="py-3.5 px-5 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {currentSemesterCourses.map((course) => {
                    const summary = calculateCourseGrades(
                      getAssessmentsForCourse(course.id),
                      badgeThresholds
                    );
                    const score = summary.finalScore !== null ? summary.finalScore : summary.currentScore;
                    return (
                      <tr key={course.id} className="hover:bg-gray-50/70 transition-colors">
                        <td className="py-3.5 px-5">
                          <button
                            type="button"
                            onClick={() => openCourseDetail(course.id)}
                            className="flex items-center gap-2.5 text-left group cursor-pointer"
                          >
                            <TagBadge tag={getTagById(course.tagId)} fallbackName={course.name} />
                            <ChevronRight className="w-3.5 h-3.5 text-gray-300 group-hover:text-blue-600 transition-colors" />
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-gray-600">{course.instructor || '—'}</td>
                        <td className="py-3.5 px-4 text-right tabular-nums text-gray-600">
                          {course.credits ?? 3}
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums font-semibold text-gray-900">
                          {score !== null ? score.toFixed(score % 1 === 0 ? 0 : 2) : '尚無成績'}
                        </td>
                        <td className="py-3.5 px-4">
                          <GradeBadge badge={summary.badge} />
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums text-gray-500">
                          {summary.gradedWeight}%
                        </td>
                        <td className="py-3.5 px-5">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditing(course);
                                setModalOpen(true);
                              }}
                              aria-label={`編輯 ${course.name}`}
                              className="p-2 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                confirmAction({
                                  title: `刪除課程「${course.name}」`,
                                  description:
                                    '將會同步刪除此課程的所有評分項目與專屬科目標籤，並解除任務、筆記、日曆事件的關聯。確定要刪除嗎？',
                                  confirmLabel: '確認刪除',
                                  destructive: true,
                                  onConfirm: () => removeCourse(course),
                                })
                              }
                              aria-label={`刪除 ${course.name}`}
                              className="p-2 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <CourseFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        initialCourse={editing}
        defaultPassScore={profile?.defaultPassScore ?? 60}
        onSave={async (data) => {
          if (editing) {
            await editCourse(editing, data);
          } else if (currentSemester) {
            await addCourse(currentSemester.id, data);
          }
        }}
      />
    </div>
  );
}

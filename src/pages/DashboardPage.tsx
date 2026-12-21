import { useState } from 'react';
import { BookOpen, Calendar, CheckCircle2, ChevronRight, ExternalLink, Plus, Sparkles } from 'lucide-react';
import { useStudyFlow } from '../context/StudyFlowContext';
import { formatShortDate } from '../utils/date';
import { calculateCourseGrades } from '../utils/grades';
import { CourseFormModal } from '../components/CourseFormModal';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  E3_SYSTEM_URL,
  EmptyState,
  GradeBadge,
  STUDYFLOW_IMAGES,
} from '../components/SharedUI';

export function DashboardPage() {
  const {
    semesters,
    currentSemester,
    setCurrentSemesterId,
    currentSemesterCourses,
    getAssessmentsForCourse,
    badgeThresholds,
    profile,
    loadingData,
    setWizardOpen,
    addCourse,
    openCourseDetail,
    loadSampleData,
  } = useStudyFlow();

  const [courseModalOpen, setCourseModalOpen] = useState(false);

  if (loadingData && semesters.length === 0) {
    return (
      <div className="space-y-4">
        <div className="h-24 bg-gray-200/70 rounded-2xl animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="sf-card h-36 p-4 animate-pulse space-y-3">
              <div className="w-8 h-8 bg-gray-100 rounded-lg" />
              <div className="h-4 w-20 bg-gray-100 rounded-md" />
              <div className="h-2 w-full bg-gray-100 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Compact Modern Hero Strip */}
      <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden bg-gray-900 text-white shadow-sm">
        <img
          src={STUDYFLOW_IMAGES.heroDesk}
          alt="StudyFlow 個人學習總覽封面"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-gray-950/85 via-gray-900/65 to-gray-900/35" />

        <div className="relative p-4 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
          <div className="space-y-1.5 sm:space-y-2 min-w-0">
            <h1 className="text-lg sm:text-2xl font-bold tracking-tight">我的學習總覽</h1>
            {currentSemester ? (
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="semester-switcher" className="sr-only">
                  切換學期
                </label>
                <select
                  id="semester-switcher"
                  value={currentSemester.id}
                  onChange={(e) => setCurrentSemesterId(e.target.value)}
                  className="px-2.5 py-1 rounded-lg bg-white/15 backdrop-blur-md border border-white/25 text-xs font-medium text-white focus:outline-none focus:border-white cursor-pointer"
                >
                  {semesters.map((s) => (
                    <option key={s.id} value={s.id} className="text-gray-900">
                      {s.name}
                      {s.isCurrent ? '（目前）' : ''}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] sm:text-xs text-white/80 tabular-nums">
                  {currentSemesterCourses.length} 門課程
                </span>
              </div>
            ) : (
              <p className="text-xs text-white/80">建立學期即可開始追蹤課程與成績</p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={E3_SYSTEM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <span>E3 系統</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => setWizardOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:py-2 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              新增學期
            </button>
            {currentSemester && (
              <button
                type="button"
                onClick={() => setCourseModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                新增科目
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content: Compact Course Cards Grid (2-col mobile, 3-col desktop) */}
      {!currentSemester ? (
        <div className="sf-card p-6 sm:p-10 text-center flex flex-col items-center">
          <div className="w-40 sm:w-52 aspect-[4/3] rounded-2xl overflow-hidden bg-slate-100 mb-4 shadow-xs">
            <img
              src={STUDYFLOW_IMAGES.emptyBooks}
              alt="整齊堆疊的筆記與書籍插圖"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <h2 className="text-base font-semibold text-gray-900">尚未建立任何學期</h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-1 max-w-sm">
            建立第一個學期與科目，即可開始計算加權成績與管理學習任務。
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button type="button" onClick={() => setWizardOpen(true)} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              新增學期
            </button>
            <button
              type="button"
              onClick={() => void loadSampleData()}
              className={BTN_SECONDARY}
            >
              <Sparkles className="w-4 h-4" />
              建立範例學期
            </button>
          </div>
        </div>
      ) : currentSemesterCourses.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-5 h-5" />}
          title={`「${currentSemester.name}」尚無科目`}
          description="點擊下方按鈕新增課程，並設定各項評分比重。"
          action={
            <button
              type="button"
              onClick={() => setCourseModalOpen(true)}
              className={BTN_PRIMARY}
            >
              <Plus className="w-4 h-4" />
              新增科目
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {currentSemesterCourses.map((course) => {
            const list = getAssessmentsForCourse(course.id);
            const summary = calculateCourseGrades(list, badgeThresholds);
            const displayScore =
              summary.finalScore !== null ? summary.finalScore : summary.currentScore;
            const barPercent = displayScore !== null ? Math.min(100, Math.max(0, displayScore)) : 0;
            const isPassed = displayScore !== null && displayScore >= (course.passScore ?? 60);

            return (
              <button
                key={course.id}
                type="button"
                onClick={() => openCourseDetail(course.id)}
                className="sf-card-interactive p-3.5 sm:p-5 text-left flex flex-col gap-3 sm:gap-4 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {/* Top: icon box + badge */}
                <div className="flex items-start justify-between gap-2">
                  <div
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${course.color || '#2563EB'}15`,
                      color: course.color || '#2563EB',
                    }}
                  >
                    {isPassed ? (
                      <CheckCircle2 className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-emerald-600" />
                    ) : (
                      <BookOpen className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                    )}
                  </div>
                  <GradeBadge badge={summary.badge} />
                </div>

                {/* Title & Score */}
                <div className="space-y-0.5 sm:space-y-1 min-w-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <h2 className="text-sm sm:text-base font-semibold text-gray-900 truncate">
                      {course.name}
                    </h2>
                    <ChevronRight className="w-3.5 h-3.5 text-gray-300 shrink-0 hidden sm:block" />
                  </div>
                  <div className="flex items-baseline gap-1 tabular-nums">
                    {displayScore !== null ? (
                      <>
                        <span className="text-xl sm:text-2xl font-bold text-gray-900">
                          {displayScore.toFixed(displayScore % 1 === 0 ? 0 : 1)}
                        </span>
                        <span className="text-[11px] sm:text-xs text-gray-400 font-medium">/ 100</span>
                      </>
                    ) : (
                      <span className="text-sm sm:text-base font-semibold text-gray-400">尚無成績</span>
                    )}
                  </div>
                </div>

                {/* 0-100 Score Progress Bar */}
                <div className="w-full h-1.5 sm:h-2 rounded-full bg-gray-100 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${barPercent}%`,
                      backgroundColor: displayScore !== null ? summary.badge.dotColor : 'transparent',
                    }}
                  />
                </div>

                {/* Compact Meta Footer */}
                <div className="pt-2 border-t border-gray-100/90 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] sm:text-xs text-gray-500">
                  <div className="flex items-center gap-1.5 tabular-nums">
                    <span>已評 {summary.gradedWeight}%</span>
                    <span aria-hidden="true" className="text-gray-300">
                      ·
                    </span>
                    <span>待評 {summary.ungradedCount}</span>
                  </div>
                  {summary.nextUpcomingAssessment && (
                    <span className="inline-flex items-center gap-1 text-gray-600 font-medium tabular-nums truncate max-w-full sm:max-w-[145px]">
                      <Calendar className="w-3 h-3 text-gray-400 shrink-0" />
                      {formatShortDate(summary.nextUpcomingAssessment.date)}{' '}
                      {summary.nextUpcomingAssessment.name}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <CourseFormModal
        open={courseModalOpen}
        onClose={() => setCourseModalOpen(false)}
        defaultPassScore={profile?.defaultPassScore ?? 60}
        onSave={async (data) => {
          if (!currentSemester) return;
          await addCourse(currentSemester.id, data);
        }}
      />
    </div>
  );
}

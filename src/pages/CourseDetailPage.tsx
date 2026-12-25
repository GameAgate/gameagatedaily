import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Edit2,
  FileText,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useStudyFlow } from '../context/StudyFlowContext';
import {
  ASSESSMENT_TYPE_LABELS,
  REVIEW_STATUS_LABELS,
  type Assessment,
  type AssessmentMode,
  type AssessmentType,
  type Note,
  type ReviewStatus,
} from '../types/studyflow';
import { formatDate } from '../utils/date';
import {
  buildMidtermFinalTrend,
  calculateCourseGrades,
  normalizeCourseSeriesName,
} from '../utils/grades';
import { sanitizeHttpsUrl } from '../utils/security';
import { CourseFormModal } from '../components/CourseFormModal';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  GradeBadge,
  INPUT_CLASS,
  LABEL_CLASS,
  Modal,
  TagBadge,
} from '../components/SharedUI';

type TabId = 'assessments' | 'analysis' | 'notes';

export function CourseDetailPage() {
  const {
    selectedCourseId,
    courses,
    semesters,
    assessments,
    getCourseById,
    getTagById,
    getAssessmentsForCourse,
    badgeThresholds,
    profile,
    notes,
    attachments,
    setActivePage,
    editCourse,
    removeCourse,
    addAssessment,
    editAssessment,
    removeAssessment,
    addNote,
    editNote,
    removeNote,
    uploadHandout,
    downloadAttachment,
    removeAttachment,
    confirmAction,
  } = useStudyFlow();

  const course = getCourseById(selectedCourseId || undefined);
  const [tab, setTab] = useState<TabId>('assessments');
  const [courseModalOpen, setCourseModalOpen] = useState(false);

  const [assessmentModalOpen, setAssessmentModalOpen] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState<Assessment | null>(null);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'date' | 'weight' | 'score'>('date');

  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [uploading, setUploading] = useState(false);

  const courseAssessments = useMemo(
    () => (course ? getAssessmentsForCourse(course.id) : []),
    [course, getAssessmentsForCourse]
  );

  const summary = useMemo(
    () => calculateCourseGrades(courseAssessments, badgeThresholds),
    [courseAssessments, badgeThresholds]
  );

  const courseNotes = useMemo(
    () =>
      course
        ? notes.filter((n) => n.courseId === course.id || (course.tagId && n.tagId === course.tagId))
        : [],
    [notes, course]
  );

  const courseAttachments = useMemo(
    () => (course ? attachments.filter((a) => a.courseId === course.id) : []),
    [attachments, course]
  );

  if (!course) {
    return (
      <EmptyState
        icon={<FileText className="w-6 h-6" />}
        title="找不到指定的課程"
        action={
          <button type="button" onClick={() => setActivePage('dashboard')} className={BTN_PRIMARY}>
            返回首頁
          </button>
        }
      />
    );
  }

  const dateFmt = profile?.dateFormat || 'YYYY/MM/DD';

  const filteredAssessments = courseAssessments
    .filter((a) => (typeFilter === 'all' ? true : a.type === typeFilter))
    .slice()
    .sort((a, b) => {
      if (sortBy === 'weight') return b.weight - a.weight;
      if (sortBy === 'score') {
        const sa = a.actualScore !== undefined ? (a.actualScore / (a.maxScore || 100)) * 100 : -1;
        const sb = b.actualScore !== undefined ? (b.actualScore / (b.maxScore || 100)) * 100 : -1;
        return sb - sa;
      }
      return (a.date || '9999-99-99').localeCompare(b.date || '9999-99-99');
    });

  const itemChartData = courseAssessments
    .filter((a) => a.actualScore !== undefined && a.actualScore !== null)
    .map((a) => ({
      name: a.name.length > 8 ? `${a.name.slice(0, 8)}…` : a.name,
      score: Math.round((a.actualScore! / (a.maxScore || 100)) * 1000) / 10,
      date: a.date || '',
    }));

  const seriesName = normalizeCourseSeriesName(course.name);

  const trendData = buildMidtermFinalTrend(courses, semesters, assessments, seriesName);

  const typeChartData = summary.typeAverages.map((t) => ({
    name: ASSESSMENT_TYPE_LABELS[t.type],
    average: t.average,
  }));

  const effectiveScore = summary.finalScore !== null ? summary.finalScore : summary.currentScore;
  const isPassed = effectiveScore !== null && effectiveScore >= (course.passScore ?? 60);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await uploadHandout(file, { courseId: course.id });
    } catch {
      // handled in toast
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb + Course Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setActivePage('dashboard')}
            aria-label="返回總覽"
            className="p-2 rounded-xl bg-white border border-gray-200 text-gray-600 hover:bg-gray-50 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold tracking-tight text-gray-900 truncate">
                {course.name}
              </h1>
              <GradeBadge badge={summary.badge} />
              <TagBadge tag={getTagById(course.tagId)} size="xs" />
            </div>
            <p className="text-xs text-gray-500 mt-1 tabular-nums">
              {course.instructor ? `${course.instructor} · ` : ''}
              {course.credits ?? 3} 學分 · 及格標準 {course.passScore} 分
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCourseModalOpen(true)}
            className={BTN_SECONDARY}
          >
            <Edit2 className="w-4 h-4" />
            編輯課程
          </button>
          <button
            type="button"
            onClick={() =>
              confirmAction({
                title: `刪除課程「${course.name}」`,
                description: '所有評分項目與科目標籤將一併移除，相關任務與筆記會取消關聯。',
                confirmLabel: '確認刪除',
                destructive: true,
                onConfirm: () => removeCourse(course),
              })
            }
            className="p-2.5 rounded-xl bg-white border border-gray-200 text-gray-400 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
            aria-label="刪除課程"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Section 1: Grade Overview KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
        <StatCard
          label="目前成績"
          value={
            summary.currentScore !== null
              ? summary.currentScore.toFixed(summary.currentScore % 1 === 0 ? 0 : 2)
              : '尚無成績'
          }
          sub={
            isPassed
              ? '已達通過標準'
              : summary.ungradedCount > 0
                ? '待評分項目以 0 分計算'
                : '依總比重加權'
          }
          highlight={isPassed ? 'pass' : undefined}
        />
        <StatCard
          label="最終成績"
          value={
            summary.finalScore !== null
              ? summary.finalScore.toFixed(summary.finalScore % 1 === 0 ? 0 : 2)
              : '—'
          }
          sub={summary.finalScore !== null ? '已完成 100% 評分' : '需所有項目計分'}
          highlight={summary.finalScore !== null && summary.finalScore >= (course.passScore ?? 60) ? 'pass' : undefined}
        />
        <StatCard
          label="預估期末成績"
          value={
            summary.estimatedScore !== null
              ? summary.estimatedScore.toFixed(summary.estimatedScore % 1 === 0 ? 0 : 2)
              : '—'
          }
          sub={summary.hasAnyEstimate ? '含預估分數（不覆蓋實際）' : '可於項目填入預估'}
        />
        <StatCard
          label="已評分比重"
          value={`${summary.gradedWeight}%`}
          sub={`比重總計 ${summary.totalWeight}%`}
          highlight={summary.weightStatus.status !== 'complete' ? 'warn' : undefined}
        />
        <StatCard
          label="距下一個徽章"
          value={
            summary.currentScore === null
              ? '—'
              : summary.nextBadge
              ? `${summary.nextBadge.pointsNeeded} 分`
              : '已達最高'
          }
          sub={
            summary.currentScore === null
              ? '尚無成績'
              : summary.nextBadge
              ? `目標「${summary.nextBadge.nextLabel}」${summary.nextBadge.targetScore} 分`
              : '極好'
          }
        />
      </div>

      {/* Weight Warning Banner */}
      {summary.weightStatus.status !== 'complete' && (
        <div
          className={`flex items-center gap-2.5 px-4 py-3 rounded-xl text-xs font-medium ${
            summary.weightStatus.status === 'over'
              ? 'bg-rose-50 text-rose-700'
              : 'bg-amber-50 text-amber-800'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            {summary.weightStatus.message}。正式計算最終成績前，所有評分項目比重總和必須為 100%。
          </span>
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="flex items-center gap-1 p-1 bg-white border border-gray-200/80 rounded-xl w-fit">
        {[
          { id: 'assessments' as TabId, label: `評分項目（${courseAssessments.length}）` },
          { id: 'analysis' as TabId, label: '成績分析' },
          { id: 'notes' as TabId, label: `課程筆記（${courseNotes.length}）` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === item.id ? 'bg-[#F0F1F3] text-gray-900' : 'text-gray-500 hover:text-gray-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab 2: Assessments Table */}
      {tab === 'assessments' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                aria-label="篩選評分項目類型"
                className="px-3 py-2 rounded-xl bg-white border border-gray-200 text-xs font-medium text-gray-700 cursor-pointer"
              >
                <option value="all">全部類型</option>
                {(Object.keys(ASSESSMENT_TYPE_LABELS) as AssessmentType[]).map((k) => (
                  <option key={k} value={k}>
                    {ASSESSMENT_TYPE_LABELS[k]}
                  </option>
                ))}
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'date' | 'weight' | 'score')}
                aria-label="排序方式"
                className="px-3 py-2 rounded-xl bg-white border border-gray-200 text-xs font-medium text-gray-700 cursor-pointer"
              >
                <option value="date">依日期排序</option>
                <option value="weight">依比重排序</option>
                <option value="score">依得分排序</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingAssessment(null);
                setAssessmentModalOpen(true);
              }}
              className={BTN_PRIMARY}
            >
              <Plus className="w-4 h-4" />
              新增評分項目
            </button>
          </div>

          {filteredAssessments.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-6 h-6" />}
              title="尚無評分項目"
              description="新增作業、小考、期中或期末考並設定比重。"
              action={
                <button
                  type="button"
                  onClick={() => {
                    setEditingAssessment(null);
                    setAssessmentModalOpen(true);
                  }}
                  className={BTN_PRIMARY}
                >
                  <Plus className="w-4 h-4" />
                  新增評分項目
                </button>
              }
            />
          ) : (
            <div className="sf-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-100 text-xs font-medium text-gray-500 bg-[#FAFBFD]">
                      <th className="py-3.5 px-5">名稱</th>
                      <th className="py-3.5 px-4">類型</th>
                      <th className="py-3.5 px-4 text-right">比重</th>
                      <th className="py-3.5 px-4">日期</th>
                      <th className="py-3.5 px-4">個人/團體</th>
                      <th className="py-3.5 px-4 text-right">得分</th>
                      <th className="py-3.5 px-5 text-right">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-sm">
                    {filteredAssessments.map((a) => {
                      const hasScore = a.actualScore !== undefined && a.actualScore !== null;
                      const hasEst = a.estimatedScore !== undefined && a.estimatedScore !== null;
                      return (
                        <tr key={a.id} className="hover:bg-gray-50/70 transition-colors">
                          <td className="py-3.5 px-5">
                            <p className="font-medium text-gray-900">{a.name}</p>
                            {a.notes && (
                              <p className="text-xs text-gray-400 truncate max-w-[240px]">
                                {a.notes}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-gray-600 whitespace-nowrap">
                            {ASSESSMENT_TYPE_LABELS[a.type]}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums text-gray-700 font-medium">
                            {a.weight}%
                          </td>
                          <td className="py-3.5 px-4 text-xs tabular-nums text-gray-500 whitespace-nowrap">
                            {formatDate(a.date, dateFmt)}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-gray-500 whitespace-nowrap">
                            {a.mode === 'group' ? `團體${a.groupMembers ? `（${a.groupMembers}）` : ''}` : '個人'}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums whitespace-nowrap">
                            {hasScore ? (
                              <span className="font-semibold text-gray-900">
                                {a.actualScore}
                                <span className="text-gray-400 font-normal"> / {a.maxScore}</span>
                              </span>
                            ) : hasEst ? (
                              <span className="text-blue-600 text-xs font-medium">
                                預估 {a.estimatedScore} / {a.maxScore}
                              </span>
                            ) : (
                              <span className="text-xs text-gray-500">
                                <span className="font-semibold text-gray-700">0</span>
                                <span className="text-gray-400"> / {a.maxScore}</span>
                                <span className="ml-1.5 text-[11px] text-gray-400">待評分</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-5">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAssessment(a);
                                  setAssessmentModalOpen(true);
                                }}
                                aria-label={`編輯 ${a.name}`}
                                className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  confirmAction({
                                    title: `刪除「${a.name}」`,
                                    description: '刪除後將即時重新計算目前總成績。確定要刪除嗎？',
                                    confirmLabel: '刪除',
                                    destructive: true,
                                    onConfirm: () => removeAssessment(course.semesterId, course.id, a.id),
                                  })
                                }
                                aria-label={`刪除 ${a.name}`}
                                className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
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
              <div className="px-5 py-3 bg-[#FAFBFD] border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                <span className="tabular-nums">
                  已評分 {summary.gradedCount} 項 · 尚未評分 {summary.ungradedCount} 項
                </span>
                <span className="font-medium tabular-nums flex items-center gap-1.5">
                  {summary.weightStatus.status === 'complete' && (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  )}
                  總計比重 {summary.totalWeight}%
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Analysis Charts */}
      {tab === 'analysis' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-5">
          <div className="sf-card p-4 sm:p-6 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-semibold text-gray-900">
                  成績變化趨勢（跨學期 · 僅期中與期末）
                </h2>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  自動彙整同系列課程「{seriesName}」（含一／二／三跨學期）
                </p>
              </div>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 tabular-nums">
                共 {trendData.length} 筆
              </span>
            </div>
            {trendData.length === 0 ? (
              <p className="text-xs sm:text-sm text-gray-400 py-8 text-center">
                尚無已評分的期中考或期末考紀錄
              </p>
            ) : (
              <div className="h-[190px] sm:h-[235px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                    <XAxis
                      dataKey="shortLabel"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const pt = payload[0].payload as (typeof trendData)[number];
                        return (
                          <div className="bg-white border border-gray-200 rounded-xl shadow-lg px-3 py-2 text-xs space-y-0.5">
                            <p className="font-semibold text-gray-900">
                              {pt.courseName} · {pt.examLabel}
                            </p>
                            <p className="text-gray-500">{pt.semesterName}</p>
                            {pt.date && <p className="text-gray-400 tabular-nums">{formatDate(pt.date, dateFmt)}</p>}
                            <p className="text-blue-600 font-bold tabular-nums pt-0.5">{pt.score} 分</p>
                          </div>
                        );
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="score"
                      name="得分 (%)"
                      stroke="#2563EB"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#2563EB', strokeWidth: 2, stroke: '#fff' }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="sf-card p-4 sm:p-6">
            <h2 className="text-sm font-semibold text-gray-900 mb-3">各評分項目得分（%）</h2>
            {itemChartData.length === 0 ? (
              <p className="text-xs sm:text-sm text-gray-400 py-10 text-center">尚無已評分資料</p>
            ) : (
              <div className="h-[190px] sm:h-[230px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={itemChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }}
                    />
                    <Bar dataKey="score" name="得分 (%)" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={38} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="sf-card p-4 sm:p-6">
            <h2 className="text-sm font-semibold text-gray-900 mb-3">各類型平均分數</h2>
            {typeChartData.length === 0 ? (
              <p className="text-xs sm:text-sm text-gray-400 py-10 text-center">尚無已評分資料</p>
            ) : (
              <div className="h-[190px] sm:h-[230px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={typeChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }}
                    />
                    <Bar dataKey="average" name="平均 (%)" fill="#7C3AED" radius={[6, 6, 0, 0]} maxBarSize={38} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Course Notes & Handouts */}
      {tab === 'notes' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-gray-700">課程筆記與講義</h2>
            <div className="flex items-center gap-2">
              <label className={`${BTN_SECONDARY} ${uploading ? 'opacity-60 pointer-events-none' : ''}`}>
                <Upload className="w-4 h-4" />
                {uploading ? '上傳中...' : '上傳講義'}
                <input
                  type="file"
                  className="hidden"
                  accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.ppt,.pptx,.txt"
                  onChange={handleFileUpload}
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setEditingNote(null);
                  setNoteModalOpen(true);
                }}
                className={BTN_PRIMARY}
              >
                <Plus className="w-4 h-4" />
                新增筆記
              </button>
            </div>
          </div>

          {courseAttachments.length > 0 && (
            <div className="sf-card p-5 space-y-2.5">
              <h3 className="text-xs font-semibold text-gray-500">已上傳講義</h3>
              <div className="divide-y divide-gray-100">
                {courseAttachments.map((att) => {
                  const isLocalBlob = att.storagePath?.startsWith('idb:');
                  const safeUrl = sanitizeHttpsUrl(att.downloadURL);
                  return (
                    <div key={att.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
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
                            description: '檔案將永久刪除。',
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

          {courseNotes.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-6 h-6" />}
              title="此課程尚無筆記"
              action={
                <button
                  type="button"
                  onClick={() => {
                    setEditingNote(null);
                    setNoteModalOpen(true);
                  }}
                  className={BTN_PRIMARY}
                >
                  <Plus className="w-4 h-4" />
                  新增筆記
                </button>
              }
            />
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {courseNotes.map((n) => (
                <div key={n.id} className="sf-card p-5 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-gray-900 truncate">{n.title}</h3>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {n.chapter ? `${n.chapter} · ` : ''}
                        {REVIEW_STATUS_LABELS[n.reviewStatus]}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNote(n);
                          setNoteModalOpen(true);
                        }}
                        aria-label={`編輯 ${n.title}`}
                        className="p-1.5 text-gray-400 hover:text-blue-600 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          confirmAction({
                            title: `刪除筆記「${n.title}」`,
                            description: '確定要刪除此筆記嗎？',
                            confirmLabel: '刪除',
                            destructive: true,
                            onConfirm: () => removeNote(n.id),
                          })
                        }
                        aria-label={`刪除 ${n.title}`}
                        className="p-1.5 text-gray-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-gray-600 whitespace-pre-line line-clamp-4 leading-relaxed">
                    {n.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <CourseFormModal
        open={courseModalOpen}
        onClose={() => setCourseModalOpen(false)}
        initialCourse={course}
        onSave={(data) => editCourse(course, data)}
      />

      <AssessmentModal
        open={assessmentModalOpen}
        onClose={() => {
          setAssessmentModalOpen(false);
          setEditingAssessment(null);
        }}
        initial={editingAssessment}
        onSave={async (data, clears) => {
          if (editingAssessment) {
            await editAssessment(course.semesterId, course.id, editingAssessment.id, {
              ...data,
              ...clears,
            });
          } else {
            await addAssessment(course.semesterId, course.id, data);
          }
        }}
      />

      <CourseNoteModal
        open={noteModalOpen}
        onClose={() => {
          setNoteModalOpen(false);
          setEditingNote(null);
        }}
        initial={editingNote}
        onSave={async (data) => {
          if (editingNote) {
            await editNote(editingNote.id, data);
          } else {
            await addNote({
              ...data,
              courseId: course.id,
              semesterId: course.semesterId,
              tagId: course.tagId || '',
            });
          }
        }}
      />
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  highlight,
}: {
  label: string;
  value: string;
  sub: string;
  highlight?: 'warn' | 'pass';
}) {
  return (
    <div className="sf-card p-3.5 sm:p-4 space-y-1">
      <div className="flex items-center justify-between gap-1">
        <p className="text-[11px] sm:text-xs font-medium text-gray-500">{label}</p>
        {highlight === 'pass' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
      </div>
      <p
        className={`text-lg sm:text-xl font-bold tabular-nums ${
          highlight === 'warn'
            ? 'text-amber-600'
            : highlight === 'pass'
            ? 'text-emerald-700'
            : 'text-gray-900'
        }`}
      >
        {value}
      </p>
      <p className="text-[11px] text-gray-400 truncate">{sub}</p>
    </div>
  );
}

function AssessmentModal({
  open,
  onClose,
  initial,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  initial: Assessment | null;
  onSave: (
    data: Omit<Assessment, 'id' | 'ownerId' | 'semesterId' | 'courseId' | 'createdAt' | 'updatedAt'>,
    clears: { clearActualScore?: boolean; clearEstimatedScore?: boolean }
  ) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState<AssessmentType>('homework');
  const [weight, setWeight] = useState('10');
  const [date, setDate] = useState('');
  const [mode, setMode] = useState<AssessmentMode>('individual');
  const [groupMembers, setGroupMembers] = useState('');
  const [maxScore, setMaxScore] = useState('100');
  const [actualScore, setActualScore] = useState('');
  const [estimatedScore, setEstimatedScore] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Sync state when modal opens
  useEffect(() => {
    if (!open) return;
    if (initial) {
      setName(initial.name);
      setType(initial.type);
      setWeight(String(initial.weight));
      setDate(initial.date || '');
      setMode(initial.mode || 'individual');
      setGroupMembers(initial.groupMembers || '');
      setMaxScore(String(initial.maxScore || 100));
      setActualScore(initial.actualScore !== undefined ? String(initial.actualScore) : '');
      setEstimatedScore(initial.estimatedScore !== undefined ? String(initial.estimatedScore) : '');
      setNotes(initial.notes || '');
    } else {
      setName('');
      setType('homework');
      setWeight('10');
      setDate('');
      setMode('individual');
      setGroupMembers('');
      setMaxScore('100');
      setActualScore('');
      setEstimatedScore('');
      setNotes('');
    }
    setError('');
  }, [open, initial]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('請輸入項目名稱');
      return;
    }
    const w = Number(weight);
    const max = Number(maxScore);
    if (Number.isNaN(w) || w < 0 || w > 100) {
      setError('比重須介於 0 到 100%');
      return;
    }
    if (Number.isNaN(max) || max <= 0 || max > 1000) {
      setError('滿分須大於 0 且不超過 1000');
      return;
    }
    const parsedActual = actualScore.trim() === '' ? undefined : Number(actualScore);
    const parsedEst = estimatedScore.trim() === '' ? undefined : Number(estimatedScore);
    if (parsedActual !== undefined && (Number.isNaN(parsedActual) || parsedActual < 0 || parsedActual > max)) {
      setError(`實際得分須介於 0 到 ${max} 之間`);
      return;
    }
    if (parsedEst !== undefined && (Number.isNaN(parsedEst) || parsedEst < 0 || parsedEst > max)) {
      setError(`預估分數須介於 0 到 ${max} 之間`);
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave(
        {
          name: name.trim(),
          type,
          weight: w,
          date,
          mode,
          groupMembers: mode === 'group' ? groupMembers.trim() : '',
          maxScore: max,
          actualScore: parsedActual,
          estimatedScore: parsedEst,
          notes: notes.trim(),
        },
        {
          clearActualScore: parsedActual === undefined && initial?.actualScore !== undefined,
          clearEstimatedScore: parsedEst === undefined && initial?.estimatedScore !== undefined,
        }
      );
      onClose();
    } catch {
      // handled
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={initial ? '編輯評分項目' : '新增評分項目'} size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={LABEL_CLASS} htmlFor="asm-name">
              項目名稱 *
            </label>
            <input
              id="asm-name"
              className={INPUT_CLASS}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：期中考"
              required
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="asm-type">
              項目類型
            </label>
            <select
              id="asm-type"
              className={INPUT_CLASS}
              value={type}
              onChange={(e) => setType(e.target.value as AssessmentType)}
            >
              {(Object.keys(ASSESSMENT_TYPE_LABELS) as AssessmentType[]).map((k) => (
                <option key={k} value={k}>
                  {ASSESSMENT_TYPE_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label className={LABEL_CLASS} htmlFor="asm-weight">
              比重 (%)
            </label>
            <input
              id="asm-weight"
              type="number"
              step="0.5"
              min="0"
              max="100"
              className={`${INPUT_CLASS} tabular-nums`}
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="asm-max">
              滿分
            </label>
            <input
              id="asm-max"
              type="number"
              min="1"
              max="1000"
              className={`${INPUT_CLASS} tabular-nums`}
              value={maxScore}
              onChange={(e) => setMaxScore(e.target.value)}
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className={LABEL_CLASS} htmlFor="asm-date">
              日期
            </label>
            <input
              id="asm-date"
              type="date"
              className={`${INPUT_CLASS} tabular-nums`}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={LABEL_CLASS} htmlFor="asm-actual">
              實際得分（留空為未評分）
            </label>
            <input
              id="asm-actual"
              type="number"
              step="0.1"
              min="0"
              className={`${INPUT_CLASS} tabular-nums`}
              placeholder="待評分"
              value={actualScore}
              onChange={(e) => setActualScore(e.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="asm-est">
              預估分數（選填）
            </label>
            <input
              id="asm-est"
              type="number"
              step="0.1"
              min="0"
              className={`${INPUT_CLASS} tabular-nums`}
              placeholder="不覆蓋實際"
              value={estimatedScore}
              onChange={(e) => setEstimatedScore(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={LABEL_CLASS} htmlFor="asm-mode">
              個人／團體
            </label>
            <select
              id="asm-mode"
              className={INPUT_CLASS}
              value={mode}
              onChange={(e) => setMode(e.target.value as AssessmentMode)}
            >
              <option value="individual">個人</option>
              <option value="group">團體</option>
            </select>
          </div>
          {mode === 'group' && (
            <div>
              <label className={LABEL_CLASS} htmlFor="asm-members">
                團體成員
              </label>
              <input
                id="asm-members"
                className={INPUT_CLASS}
                placeholder="例如：王小明、陳大華"
                value={groupMembers}
                onChange={(e) => setGroupMembers(e.target.value)}
              />
            </div>
          )}
        </div>

        <div>
          <label className={LABEL_CLASS} htmlFor="asm-notes">
            備註
          </label>
          <textarea
            id="asm-notes"
            className={`${INPUT_CLASS} min-h-[70px]`}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {error && <p className="text-xs text-rose-600">{error}</p>}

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

function CourseNoteModal({
  open,
  onClose,
  initial,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  initial: Note | null;
  onSave: (data: {
    title: string;
    chapter: string;
    reviewStatus: ReviewStatus;
    content: string;
  }) => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [chapter, setChapter] = useState('');
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>('not_started');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setTitle(initial.title);
      setChapter(initial.chapter || '');
      setReviewStatus(initial.reviewStatus);
      setContent(initial.content);
    } else {
      setTitle('');
      setChapter('');
      setReviewStatus('not_started');
      setContent('');
    }
  }, [open, initial]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        chapter: chapter.trim(),
        reviewStatus,
        content,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={initial ? '編輯課程筆記' : '新增課程筆記'} size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={LABEL_CLASS} htmlFor="cn-title">
            標題 *
          </label>
          <input
            id="cn-title"
            className={INPUT_CLASS}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={LABEL_CLASS} htmlFor="cn-chapter">
              章節分類
            </label>
            <input
              id="cn-chapter"
              className={INPUT_CLASS}
              placeholder="例如：Ch.4"
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="cn-status">
              複習狀態
            </label>
            <select
              id="cn-status"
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
          <label className={LABEL_CLASS} htmlFor="cn-content">
            內容
          </label>
          <textarea
            id="cn-content"
            className={`${INPUT_CLASS} min-h-[160px]`}
            value={content}
            onChange={(e) => setContent(e.target.value)}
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

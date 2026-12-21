import { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Edit2, Pause, Play, Plus, Square, Trash2 } from 'lucide-react';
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
import type { StudySession } from '../types/studyflow';
import { addDaysISO, formatDate, formatDuration, getTodayISO, getWeekStartISO } from '../utils/date';
import { buildMidtermFinalTrend, getCourseSeriesList } from '../utils/grades';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  INPUT_CLASS,
  LABEL_CLASS,
  Modal,
  STUDYFLOW_IMAGES,
  TagBadge,
} from '../components/SharedUI';

export function AnalyticsPage() {
  const {
    studySessions,
    courses,
    semesters,
    assessments,
    tasks,
    currentSemester,
    getTagById,
    getAvailableTagsForCurrentSemester,
    profile,
    addStudySession,
    editStudySession,
    removeStudySession,
    confirmAction,
  } = useStudyFlow();

  const [seriesFilter, setSeriesFilter] = useState<string>('all');

  const todayISO = getTodayISO(profile?.timezone || 'Asia/Taipei');
  const weekStartISO = getWeekStartISO(todayISO);
  const monthPrefix = todayISO.slice(0, 7);
  const dateFmt = profile?.dateFormat || 'YYYY/MM/DD';
  const availableTags = getAvailableTagsForCurrentSemester();

  // Focus timer state
  const [timerStatus, setTimerStatus] = useState<'idle' | 'running' | 'paused'>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [timerTitle, setTimerTitle] = useState('');
  const [timerTagId, setTimerTagId] = useState('');
  const intervalRef = useRef<number | null>(null);

  // Save/Edit session modal
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<StudySession | null>(null);
  const [pendingTimerMinutes, setPendingTimerMinutes] = useState<number | null>(null);

  useEffect(() => {
    if (timerStatus === 'running') {
      intervalRef.current = window.setInterval(() => {
        setElapsedSeconds((s) => s + 1);
      }, 1000);
    } else if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, [timerStatus]);

  const stopTimer = () => {
    setTimerStatus('idle');
    const mins = Math.max(1, Math.round(elapsedSeconds / 60));
    setElapsedSeconds(0);
    setPendingTimerMinutes(mins);
    setEditingSession(null);
    setSessionModalOpen(true);
  };

  const formatTimer = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // KPI calculations
  const stats = useMemo(() => {
    let todayMins = 0;
    let weekMins = 0;
    let monthMins = 0;
    let totalMins = 0;
    const byTag = new Map<string, number>();

    for (const s of studySessions) {
      totalMins += s.durationMinutes;
      if (s.date === todayISO) todayMins += s.durationMinutes;
      if (s.date >= weekStartISO && s.date <= todayISO) weekMins += s.durationMinutes;
      if (s.date.startsWith(monthPrefix)) monthMins += s.durationMinutes;
      const key = s.tagId || 'none';
      byTag.set(key, (byTag.get(key) || 0) + s.durationMinutes);
    }

    const activeTasks = tasks.filter((t) => t.status !== 'cancelled');
    const doneTasks = activeTasks.filter((t) => t.status === 'done');
    const completionRate =
      activeTasks.length > 0 ? Math.round((doneTasks.length / activeTasks.length) * 100) : 0;

    // Weekly trend (last 7 days)
    const weeklyTrend = Array.from({ length: 7 }, (_, i) => {
      const iso = addDaysISO(todayISO, i - 6);
      const mins = studySessions
        .filter((s) => s.date === iso)
        .reduce((sum, s) => sum + s.durationMinutes, 0);
      return {
        label: iso.slice(5).replace('-', '/'),
        hours: Math.round((mins / 60) * 10) / 10,
      };
    });

    // By tag/subject hours
    const subjectChart = Array.from(byTag.entries()).map(([tId, mins]) => {
      const tag = getTagById(tId === 'none' ? undefined : tId);
      return {
        name: tag?.name || '未分類',
        hours: Math.round((mins / 60) * 10) / 10,
      };
    });

    return { todayMins, weekMins, monthMins, totalMins, completionRate, weeklyTrend, subjectChart };
  }, [studySessions, tasks, todayISO, weekStartISO, monthPrefix, getTagById]);

  const seriesList = useMemo(() => getCourseSeriesList(courses), [courses]);
  const midtermFinalTrend = useMemo(
    () => buildMidtermFinalTrend(courses, semesters, assessments, seriesFilter),
    [courses, semesters, assessments, seriesFilter]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">學習統計</h1>
          <p className="text-xs text-gray-500 mt-1">追蹤專注時數與每週學習趨勢</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setPendingTimerMinutes(null);
            setEditingSession(null);
            setSessionModalOpen(true);
          }}
          className={BTN_PRIMARY}
        >
          <Plus className="w-4 h-4" />
          手動紀錄
        </button>
      </div>

      {/* Focus Timer Card */}
      <div className="sf-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden bg-slate-100 shrink-0 shadow-xs">
            <img
              src={STUDYFLOW_IMAGES.focusCard}
              alt="專注學習視覺圖"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="space-y-0.5">
            <p className="text-[11px] sm:text-xs font-medium text-gray-500">專注計時器</p>
            <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight text-gray-900">
              {formatTimer(elapsedSeconds)}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 lg:max-w-xl">
          <input
            className={INPUT_CLASS}
            placeholder="本次學習主題（選填）"
            value={timerTitle}
            onChange={(e) => setTimerTitle(e.target.value)}
          />
          <select
            className={`${INPUT_CLASS} sm:w-36 shrink-0`}
            value={timerTagId}
            onChange={(e) => setTimerTagId(e.target.value)}
            aria-label="選擇科目或標籤"
          >
            <option value="">未分類</option>
            {availableTags.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {timerStatus === 'idle' && (
            <button
              type="button"
              onClick={() => setTimerStatus('running')}
              className={BTN_PRIMARY}
            >
              <Play className="w-4 h-4" />
              開始
            </button>
          )}
          {timerStatus === 'running' && (
            <button
              type="button"
              onClick={() => setTimerStatus('paused')}
              className={BTN_SECONDARY}
            >
              <Pause className="w-4 h-4" />
              暫停
            </button>
          )}
          {timerStatus === 'paused' && (
            <button
              type="button"
              onClick={() => setTimerStatus('running')}
              className={BTN_PRIMARY}
            >
              <Play className="w-4 h-4" />
              繼續
            </button>
          )}
          {timerStatus !== 'idle' && (
            <button
              type="button"
              onClick={stopTimer}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-sm font-medium cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              結束
            </button>
          )}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
        <KpiCard label="今日學習" value={formatDuration(stats.todayMins)} />
        <KpiCard label="本週學習" value={formatDuration(stats.weekMins)} />
        <KpiCard label="本月學習" value={formatDuration(stats.monthMins)} />
        <KpiCard label="累積總計" value={formatDuration(stats.totalMins)} />
        <KpiCard label="任務完成率" value={`${stats.completionRate}%`} />
      </div>

      {/* Cross-semester Midterm & Final Grade Trend */}
      <div className="sf-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-gray-900">
              跨學期成績變化趨勢（僅期中與期末）
            </h2>
            <p className="text-[11px] text-gray-400 mt-0.5">
              自動串聯（一）（二）（三）等同系列跨學期課程
            </p>
          </div>
          <select
            value={seriesFilter}
            onChange={(e) => setSeriesFilter(e.target.value)}
            aria-label="篩選課程系列"
            className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 text-xs font-medium text-gray-700 cursor-pointer"
          >
            <option value="all">全部系列課程</option>
            {seriesList.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {midtermFinalTrend.length === 0 ? (
          <div className="h-[170px] flex flex-col items-center justify-center text-gray-400 text-xs sm:text-sm">
            尚無已評分的期中考或期末考紀錄
          </div>
        ) : (
          <div className="h-[190px] sm:h-[225px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={midtermFinalTrend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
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
                    const pt = payload[0].payload as (typeof midtermFinalTrend)[number];
                    return (
                      <div className="bg-white border border-gray-200 rounded-xl shadow-lg px-3 py-2 text-xs space-y-0.5">
                        <p className="font-semibold text-gray-900">
                          {pt.courseName} · {pt.examLabel}
                        </p>
                        <p className="text-gray-500">{pt.semesterName}</p>
                        {pt.date && (
                          <p className="text-gray-400 tabular-nums">{formatDate(pt.date, dateFmt)}</p>
                        )}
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

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-5">
        <div className="sf-card p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-gray-900 mb-3">近 7 日學習趨勢（小時）</h2>
          <div className="h-[190px] sm:h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.weeklyTrend} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Bar dataKey="hours" name="小時" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="sf-card p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-gray-900 mb-3">各科目／標籤學習時數（小時）</h2>
          {stats.subjectChart.length === 0 ? (
            <div className="h-[190px] sm:h-[220px] flex flex-col items-center justify-center text-gray-400 text-xs sm:text-sm">
              <BarChart3 className="w-6 h-6 mb-2 text-gray-300" />
              尚無學習紀錄
            </div>
          ) : (
            <div className="h-[190px] sm:h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.subjectChart} layout="vertical" margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={76} tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }} />
                  <Bar dataKey="hours" name="小時" fill="#7C3AED" radius={[0, 6, 6, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Session History Table */}
      <div className="sf-card overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <h2 className="text-sm font-semibold text-gray-900">近期學習紀錄</h2>
        </div>
        {studySessions.length === 0 ? (
          <p className="text-sm text-gray-400 p-8 text-center">尚無紀錄，啟動專注計時器或點擊手動紀錄開始追蹤。</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {studySessions.slice(0, 30).map((s) => (
              <div key={s.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xs text-gray-500 tabular-nums shrink-0">
                    {formatDate(s.date, dateFmt)}
                  </span>
                  <span className="font-medium text-gray-900 truncate">{s.title || '專注學習'}</span>
                  {s.tagId && <TagBadge tag={getTagById(s.tagId)} size="xs" />}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-semibold text-gray-700 tabular-nums">
                    {formatDuration(s.durationMinutes)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingTimerMinutes(null);
                      setEditingSession(s);
                      setSessionModalOpen(true);
                    }}
                    aria-label="編輯紀錄"
                    className="p-1.5 text-gray-400 hover:text-blue-600 cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      confirmAction({
                        title: '刪除學習紀錄',
                        description: '確定要刪除此筆學習紀錄嗎？',
                        confirmLabel: '刪除',
                        destructive: true,
                        onConfirm: () => removeStudySession(s.id),
                      })
                    }
                    aria-label="刪除紀錄"
                    className="p-1.5 text-gray-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <SessionModal
        open={sessionModalOpen}
        onClose={() => {
          setSessionModalOpen(false);
          setEditingSession(null);
          setPendingTimerMinutes(null);
        }}
        initial={editingSession}
        defaultTitle={pendingTimerMinutes !== null ? timerTitle || '專注學習' : ''}
        defaultTagId={pendingTimerMinutes !== null ? timerTagId : ''}
        defaultMinutes={pendingTimerMinutes ?? 60}
        defaultDate={todayISO}
        tags={availableTags}
        semesterId={currentSemester?.id || ''}
        isFromTimer={pendingTimerMinutes !== null}
        onSave={async (data) => {
          if (editingSession) {
            await editStudySession(editingSession.id, data);
          } else {
            await addStudySession(data);
          }
          setTimerTitle('');
        }}
      />
    </div>
  );
}

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="sf-card p-3.5 sm:p-4 space-y-0.5">
      <p className="text-[11px] sm:text-xs font-medium text-gray-500">{label}</p>
      <p className="text-lg sm:text-xl font-bold tabular-nums text-gray-900">{value}</p>
    </div>
  );
}

function SessionModal({
  open,
  onClose,
  initial,
  defaultTitle,
  defaultTagId,
  defaultMinutes,
  defaultDate,
  tags,
  semesterId,
  isFromTimer,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  initial: StudySession | null;
  defaultTitle: string;
  defaultTagId: string;
  defaultMinutes: number;
  defaultDate: string;
  tags: ReturnType<ReturnType<typeof useStudyFlow>['getAvailableTagsForCurrentSemester']>;
  semesterId: string;
  isFromTimer: boolean;
  onSave: (data: Omit<StudySession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
}) {
  const [title, setTitle] = useState(defaultTitle);
  const [tagId, setTagId] = useState(defaultTagId);
  const [date, setDate] = useState(defaultDate);
  const [durationMinutes, setDurationMinutes] = useState(String(defaultMinutes));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setTitle(initial.title || '');
      setTagId(initial.tagId || '');
      setDate(initial.date);
      setDurationMinutes(String(initial.durationMinutes));
      setNotes(initial.notes || '');
    } else {
      setTitle(defaultTitle);
      setTagId(defaultTagId);
      setDate(defaultDate);
      setDurationMinutes(String(defaultMinutes));
      setNotes('');
    }
  }, [open, initial, defaultTitle, defaultTagId, defaultDate, defaultMinutes]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Number(durationMinutes);
    if (Number.isNaN(mins) || mins < 1) return;
    const tag = tags.find((t) => t.id === tagId);
    setSaving(true);
    try {
      await onSave({
        title: title.trim() || '專注學習',
        tagId,
        courseId: tag?.courseId || '',
        semesterId: tag?.semesterId || semesterId,
        date,
        durationMinutes: Math.round(mins),
        notes: notes.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? '編輯學習紀錄' : isFromTimer ? '是否儲存本次學習紀錄？' : '新增學習紀錄'}
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={LABEL_CLASS}>學習主題</label>
          <input className={INPUT_CLASS} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="專注學習" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={LABEL_CLASS}>日期</label>
            <input type="date" className={`${INPUT_CLASS} tabular-nums`} value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div>
            <label className={LABEL_CLASS}>時長（分鐘）</label>
            <input
              type="number"
              min="1"
              max="1440"
              className={`${INPUT_CLASS} tabular-nums`}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
              required
            />
          </div>
        </div>
        <div>
          <label className={LABEL_CLASS}>科目／標籤</label>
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
          <label className={LABEL_CLASS}>備註</label>
          <textarea className={`${INPUT_CLASS} min-h-[68px]`} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div className="flex justify-end gap-2.5 pt-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>
            {isFromTimer ? '不儲存' : '取消'}
          </button>
          <button type="submit" disabled={saving} className={BTN_PRIMARY}>
            {saving ? '儲存中...' : '儲存紀錄'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

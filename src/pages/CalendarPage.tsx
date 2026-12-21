import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Link2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useStudyFlow } from '../context/StudyFlowContext';
import {
  EVENT_TYPE_LABELS,
  getColorStyle,
  type CalendarEvent,
  type CalendarEventType,
} from '../types/studyflow';
import {
  addDaysISO,
  formatDate,
  getMonthGridDays,
  getTodayISO,
  getWeekStartISO,
  getWeekdayZh,
} from '../utils/date';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  INPUT_CLASS,
  LABEL_CLASS,
  Modal,
  TagBadge,
} from '../components/SharedUI';

type ViewMode = 'month' | 'week' | 'day';

interface CombinedItem {
  id: string;
  source: 'event' | 'assessment' | 'task';
  title: string;
  date: string;
  time?: string;
  tagId?: string;
  color: string;
  rawEvent?: CalendarEvent;
}

export function CalendarPage() {
  const {
    events,
    assessments,
    courses,
    tasks,
    getTagById,
    getAvailableTagsForCurrentSemester,
    currentSemester,
    profile,
    addEvent,
    editEvent,
    removeEvent,
    confirmAction,
    calendarConnected,
    googleCalendars,
    calendarSyncing,
    connectGoogleCalendar,
    selectGoogleCalendar,
    syncAllEventsToGoogle,
  } = useStudyFlow();

  const todayISO = getTodayISO(profile?.timezone || 'Asia/Taipei');
  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [cursorISO, setCursorISO] = useState(todayISO);
  const [tagFilter, setTagFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [defaultDate, setDefaultDate] = useState(todayISO);

  const availableTags = getAvailableTagsForCurrentSemester();
  const dateFmt = profile?.dateFormat || 'YYYY/MM/DD';

  const combinedItems = useMemo<CombinedItem[]>(() => {
    const out: CombinedItem[] = [];
    for (const ev of events) {
      if (tagFilter !== 'all' && ev.tagId !== tagFilter) continue;
      const tag = getTagById(ev.tagId);
      out.push({
        id: `ev-${ev.id}`,
        source: 'event',
        title: ev.title,
        date: ev.date,
        time: ev.allDay ? undefined : ev.startTime,
        tagId: ev.tagId,
        color: tag?.color || '#2563EB',
        rawEvent: ev,
      });
    }
    for (const a of assessments) {
      if (!a.date) continue;
      const course = courses.find((c) => c.id === a.courseId);
      const tId = course?.tagId || '';
      if (tagFilter !== 'all' && tId !== tagFilter) continue;
      out.push({
        id: `asm-${a.id}`,
        source: 'assessment',
        title: `${course?.name ? `${course.name} ` : ''}${a.name}`,
        date: a.date,
        tagId: tId,
        color: course?.color || '#7C3AED',
      });
    }
    for (const t of tasks) {
      if (!t.dueDate || t.status === 'cancelled') continue;
      if (tagFilter !== 'all' && t.tagId !== tagFilter) continue;
      const tag = getTagById(t.tagId);
      out.push({
        id: `tsk-${t.id}`,
        source: 'task',
        title: t.title,
        date: t.dueDate,
        time: t.startTime || undefined,
        tagId: t.tagId,
        color: tag?.color || '#64748B',
      });
    }
    return out;
  }, [events, assessments, courses, tasks, tagFilter, getTagById]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, CombinedItem[]>();
    for (const item of combinedItems) {
      const list = map.get(item.date) || [];
      list.push(item);
      map.set(item.date, list);
    }
    return map;
  }, [combinedItems]);

  const [cy, cm] = cursorISO.split('-').map(Number);
  const monthGrid = getMonthGridDays(cy, cm - 1);
  const weekStart = getWeekStartISO(cursorISO);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDaysISO(weekStart, i));

  const shiftCursor = (dir: -1 | 1) => {
    if (viewMode === 'month') {
      const dt = new Date(Date.UTC(cy, cm - 1 + dir, 1));
      setCursorISO(
        `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-01`
      );
    } else if (viewMode === 'week') {
      setCursorISO(addDaysISO(cursorISO, dir * 7));
    } else {
      setCursorISO(addDaysISO(cursorISO, dir));
    }
  };

  const heading =
    viewMode === 'month'
      ? `${cy} 年 ${cm} 月`
      : viewMode === 'week'
      ? `${formatDate(weekDays[0], dateFmt)} ～ ${formatDate(weekDays[6], dateFmt)}`
      : `${formatDate(cursorISO, dateFmt)} ${getWeekdayZh(cursorISO)}`;

  const openNewEvent = (iso: string) => {
    setEditing(null);
    setDefaultDate(iso);
    setModalOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">學習日曆</h1>
          <p className="text-xs text-gray-500 mt-1">整合考試、評分項目、學習任務與自訂事件</p>
        </div>
        <button type="button" onClick={() => openNewEvent(cursorISO)} className={BTN_PRIMARY}>
          <Plus className="w-4 h-4" />
          新增事件
        </button>
      </div>

      {/* Google Calendar Sync Bar (Honest State) */}
      <div className="sf-card px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5 text-gray-600">
          <Link2 className={`w-4 h-4 ${calendarConnected ? 'text-emerald-600' : 'text-gray-400'}`} />
          <span className="font-medium text-gray-800">
            {calendarConnected ? '已連接 Google Calendar' : '尚未連接 Google Calendar'}
          </span>
          {profile?.lastCalendarSyncAt && (
            <span className="text-gray-400 tabular-nums">
              最後同步：{new Date(profile.lastCalendarSyncAt).toLocaleString('zh-TW', { timeZone: profile.timezone || 'Asia/Taipei' })}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {calendarConnected && googleCalendars.length > 0 && (
            <select
              value={profile?.googleCalendarId || 'primary'}
              onChange={(e) => {
                const hit = googleCalendars.find((c) => c.id === e.target.value);
                if (hit) void selectGoogleCalendar(hit.id, hit.summary);
              }}
              aria-label="選擇同步日曆"
              className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs text-gray-700"
            >
              {googleCalendars.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.summary}
                </option>
              ))}
            </select>
          )}
          {calendarConnected ? (
            <button
              type="button"
              disabled={calendarSyncing}
              onClick={() =>
                confirmAction({
                  title: '同步至 Google Calendar',
                  description: `確定要將 ${events.length} 筆 StudyFlow 事件同步（新增或更新）至「${profile?.googleCalendarName || '主日曆'}」嗎？`,
                  confirmLabel: '開始同步',
                  onConfirm: syncAllEventsToGoogle,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 font-medium cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${calendarSyncing ? 'animate-spin' : ''}`} />
              {calendarSyncing ? '同步中...' : '手動同步'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void connectGoogleCalendar()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 font-medium cursor-pointer"
            >
              連接 Google Calendar
            </button>
          )}
        </div>
      </div>

      {/* Toolbar: Nav + View Switcher + Tag Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftCursor(-1)}
            aria-label="上一期"
            className="p-2 rounded-lg bg-white border border-gray-200 text-gray-600 hover:bg-gray-50 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setCursorISO(todayISO)}
            className="px-3 py-1.5 rounded-lg bg-white border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
          >
            今天
          </button>
          <button
            type="button"
            onClick={() => shiftCursor(1)}
            aria-label="下一期"
            className="p-2 rounded-lg bg-white border border-gray-200 text-gray-600 hover:bg-gray-50 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <h2 className="text-base font-semibold text-gray-900 ml-2 tabular-nums">{heading}</h2>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            aria-label="依標籤篩選日曆"
            className="px-3 py-1.5 rounded-lg bg-white border border-gray-200 text-xs font-medium text-gray-700 cursor-pointer"
          >
            <option value="all">全部標籤</option>
            {availableTags.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <div className="flex items-center p-1 bg-white border border-gray-200 rounded-lg">
            {([
              { id: 'month', label: '月' },
              { id: 'week', label: '週' },
              { id: 'day', label: '日' },
            ] as { id: ViewMode; label: string }[]).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id)}
                className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  viewMode === m.id ? 'bg-[#F0F1F3] text-gray-900' : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Month View */}
      {viewMode === 'month' && (
        <div className="sf-card overflow-hidden">
          <div className="grid grid-cols-7 border-b border-gray-100 bg-[#FAFBFD]">
            {['一', '二', '三', '四', '五', '六', '日'].map((d) => (
              <div key={d} className="py-2.5 text-center text-xs font-medium text-gray-500">
                週{d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-gray-100">
            {monthGrid.map((cell) => {
              const dayItems = itemsByDate.get(cell.iso) || [];
              const isToday = cell.iso === todayISO;
              return (
                <div
                  key={cell.iso}
                  onClick={() => openNewEvent(cell.iso)}
                  className={`min-h-[92px] sm:min-h-[110px] p-1.5 sm:p-2 cursor-pointer transition-colors hover:bg-gray-50/70 ${
                    cell.inMonth ? 'bg-white' : 'bg-[#FAFBFD] text-gray-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={`text-xs font-medium tabular-nums w-6 h-6 flex items-center justify-center rounded-full ${
                        isToday
                          ? 'bg-blue-600 text-white'
                          : cell.inMonth
                          ? 'text-gray-700'
                          : 'text-gray-300'
                      }`}
                    >
                      {cell.day}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {dayItems.slice(0, 3).map((item) => {
                      const style = getColorStyle(item.color);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (item.rawEvent) {
                              setEditing(item.rawEvent);
                              setModalOpen(true);
                            }
                          }}
                          className="w-full text-left px-1.5 py-0.5 rounded text-[11px] font-medium truncate cursor-pointer block"
                          style={{ backgroundColor: style.softBg, color: style.text }}
                          title={item.title}
                        >
                          {item.time ? `${item.time} ` : ''}
                          {item.title}
                        </button>
                      );
                    })}
                    {dayItems.length > 3 && (
                      <p className="text-[10px] text-gray-400 pl-1 tabular-nums">
                        +{dayItems.length - 3} 項
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Week View */}
      {viewMode === 'week' && (
        <div className="grid grid-cols-1 sm:grid-cols-7 gap-3">
          {weekDays.map((iso) => {
            const list = itemsByDate.get(iso) || [];
            const isToday = iso === todayISO;
            return (
              <div key={iso} className="sf-card p-3 min-h-[180px] flex flex-col gap-2">
                <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                  <span className={`text-xs font-semibold tabular-nums ${isToday ? 'text-blue-600' : 'text-gray-700'}`}>
                    {iso.slice(5).replace('-', '/')} {getWeekdayZh(iso)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openNewEvent(iso)}
                    aria-label={`新增 ${iso} 事件`}
                    className="p-1 text-gray-400 hover:text-blue-600 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="space-y-1.5">
                  {list.length === 0 ? (
                    <p className="text-[11px] text-gray-300">—</p>
                  ) : (
                    list.map((item) => {
                      const style = getColorStyle(item.color);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            if (item.rawEvent) {
                              setEditing(item.rawEvent);
                              setModalOpen(true);
                            }
                          }}
                          className="w-full text-left p-2 rounded-lg text-xs cursor-pointer"
                          style={{ backgroundColor: style.softBg, color: style.text }}
                        >
                          {item.time && <div className="text-[10px] opacity-80 tabular-nums">{item.time}</div>}
                          <div className="font-medium truncate">{item.title}</div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Day View */}
      {viewMode === 'day' && (
        <div className="sf-card p-6 space-y-3">
          {(itemsByDate.get(cursorISO) || []).length === 0 ? (
            <p className="text-sm text-gray-400 py-8 text-center">這一天沒有安排事件或截止項目</p>
          ) : (
            (itemsByDate.get(cursorISO) || []).map((item) => {
              const tag = getTagById(item.tagId);
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[#F8F9FB]"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-gray-900">{item.title}</span>
                      {tag && <TagBadge tag={tag} size="xs" />}
                    </div>
                    <p className="text-xs text-gray-500 tabular-nums">
                      {item.time || '全天'} ·{' '}
                      {item.source === 'event' ? '自訂事件' : item.source === 'assessment' ? '評分項目' : '任務截止'}
                    </p>
                  </div>
                  {item.rawEvent && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(item.rawEvent!);
                          setModalOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-blue-600 hover:bg-blue-50 cursor-pointer"
                      >
                        編輯
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          confirmAction({
                            title: `刪除事件「${item.title}」`,
                            description: item.rawEvent?.googleEventId
                              ? '此事件已同步至 Google Calendar，刪除後將一併嘗試從 Google 日曆移除。'
                              : '確定要刪除此事件嗎？',
                            confirmLabel: '刪除',
                            destructive: true,
                            onConfirm: () => removeEvent(item.rawEvent!.id),
                          })
                        }
                        aria-label={`刪除 ${item.title}`}
                        className="p-1.5 text-gray-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      <EventModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        initial={editing}
        defaultDate={defaultDate}
        tags={availableTags}
        semesterId={currentSemester?.id || ''}
        onSave={async (data) => {
          if (editing) {
            await editEvent(editing.id, data);
          } else {
            await addEvent(data);
          }
        }}
        onDelete={
          editing
            ? () =>
                confirmAction({
                  title: `刪除事件「${editing.title}」`,
                  description: editing.googleEventId
                    ? '此事件已同步至 Google Calendar，刪除後將一併嘗試移除。'
                    : '確定要刪除此事件嗎？',
                  confirmLabel: '刪除',
                  destructive: true,
                  onConfirm: async () => {
                    await removeEvent(editing.id);
                    setModalOpen(false);
                    setEditing(null);
                  },
                })
            : undefined
        }
      />
    </div>
  );
}

function EventModal({
  open,
  onClose,
  initial,
  defaultDate,
  tags,
  semesterId,
  onSave,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  initial: CalendarEvent | null;
  defaultDate: string;
  tags: ReturnType<ReturnType<typeof useStudyFlow>['getAvailableTagsForCurrentSemester']>;
  semesterId: string;
  onSave: (data: Omit<CalendarEvent, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDelete?: () => void;
}) {
  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState<CalendarEventType>('custom');
  const [tagId, setTagId] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [allDay, setAllDay] = useState(false);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setTitle(initial.title);
      setEventType(initial.eventType);
      setTagId(initial.tagId || '');
      setDate(initial.date);
      setAllDay(initial.allDay);
      setStartTime(initial.startTime || '09:00');
      setEndTime(initial.endTime || '10:00');
      setLocation(initial.location || '');
      setNotes(initial.notes || '');
    } else {
      setTitle('');
      setEventType('custom');
      setTagId('');
      setDate(defaultDate);
      setAllDay(false);
      setStartTime('09:00');
      setEndTime('10:00');
      setLocation('');
      setNotes('');
    }
  }, [open, initial, defaultDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const tag = tags.find((t) => t.id === tagId);
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        eventType,
        tagId,
        courseId: tag?.courseId || '',
        semesterId: tag?.semesterId || semesterId,
        date,
        allDay,
        startTime: allDay ? '' : startTime,
        endTime: allDay ? '' : endTime,
        location: location.trim(),
        notes: notes.trim(),
        googleEventId: initial?.googleEventId || '',
        googleCalendarId: initial?.googleCalendarId || '',
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={initial ? '編輯事件' : '新增事件'} size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={LABEL_CLASS} htmlFor="evt-title">
            事件名稱 *
          </label>
          <input
            id="evt-title"
            className={INPUT_CLASS}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={LABEL_CLASS}>類型</label>
            <select
              className={INPUT_CLASS}
              value={eventType}
              onChange={(e) => setEventType(e.target.value as CalendarEventType)}
            >
              {(Object.keys(EVENT_TYPE_LABELS) as CalendarEventType[]).map((k) => (
                <option key={k} value={k}>
                  {EVENT_TYPE_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={LABEL_CLASS}>標籤</label>
            <select className={INPUT_CLASS} value={tagId} onChange={(e) => setTagId(e.target.value)}>
              <option value="">未分類</option>
              {tags.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 items-end">
          <div>
            <label className={LABEL_CLASS}>日期</label>
            <input
              type="date"
              className={`${INPUT_CLASS} tabular-nums`}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>
          <label className="flex items-center gap-2 pb-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={allDay}
              onChange={(e) => setAllDay(e.target.checked)}
              className="w-4 h-4 accent-blue-600"
            />
            <span className="text-sm text-gray-700">全天事件</span>
          </label>
        </div>
        {!allDay && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLASS}>開始時間</label>
              <input type="time" className={`${INPUT_CLASS} tabular-nums`} value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </div>
            <div>
              <label className={LABEL_CLASS}>結束時間</label>
              <input type="time" className={`${INPUT_CLASS} tabular-nums`} value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>
          </div>
        )}
        <div>
          <label className={LABEL_CLASS}>地點</label>
          <input className={INPUT_CLASS} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="選填" />
        </div>
        <div>
          <label className={LABEL_CLASS}>備註</label>
          <textarea className={`${INPUT_CLASS} min-h-[70px]`} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div className="flex items-center justify-between pt-2">
          {onDelete ? (
            <button type="button" onClick={onDelete} className="text-xs font-medium text-rose-600 hover:text-rose-700 cursor-pointer">
              刪除事件
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={onClose} className={BTN_SECONDARY}>
              取消
            </button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>
              {saving ? '儲存中...' : '儲存'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

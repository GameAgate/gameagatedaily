import type {
  AcademicYear,
  Assessment,
  AssessmentMode,
  AssessmentType,
  CalendarEvent,
  CalendarEventType,
  Course,
  Note,
  ReviewStatus,
  Semester,
  StudySession,
  Tag,
  TagCategory,
  Task,
  TaskPriority,
  TaskStatus,
  TaskType,
  TermType,
  UserProfile,
} from '../types/studyflow';
import {
  ISO_DATE_REGEX,
  MAX_BACKUP_ITEMS_PER_COLLECTION,
  TIME_HHMM_REGEX,
  hasDangerousKeys,
  isSafeId,
  isSafeOptionalId,
  sanitizeHexColor,
} from './security';

export interface StudyFlowExportPayload {
  version: 2;
  exportedAt: string;
  profile?: Partial<UserProfile>;
  academicYears: AcademicYear[];
  semesters: Semester[];
  courses: Course[];
  assessments: Assessment[];
  tags: Tag[];
  tasks: Task[];
  events: CalendarEvent[];
  notes: Note[];
  studySessions: StudySession[];
}

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  data?: StudyFlowExportPayload;
  summary?: {
    semesters: number;
    courses: number;
    assessments: number;
    tags: number;
    tasks: number;
    events: number;
    notes: number;
    studySessions: number;
  };
}

const TERM_TYPES: readonly TermType[] = ['first', 'second', 'summer', 'custom'];
const ASSESSMENT_TYPES: readonly AssessmentType[] = [
  'homework',
  'report',
  'quiz',
  'midterm',
  'final',
  'attendance',
  'participation',
  'other',
];
const ASSESSMENT_MODES: readonly AssessmentMode[] = ['individual', 'group'];
const TAG_CATEGORIES: readonly TagCategory[] = ['course', 'admin'];
const TASK_TYPES: readonly TaskType[] = ['homework', 'report', 'review', 'exam_prep', 'admin', 'other'];
const TASK_PRIORITIES: readonly TaskPriority[] = ['low', 'medium', 'high'];
const TASK_STATUSES: readonly TaskStatus[] = ['todo', 'in_progress', 'done', 'cancelled'];
const EVENT_TYPES: readonly CalendarEventType[] = ['exam', 'homework', 'report', 'quiz', 'task', 'admin', 'custom'];
const REVIEW_STATUSES: readonly ReviewStatus[] = ['not_started', 'reviewing', 'mastered'];

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v) && !hasDangerousKeys(v as Record<string, unknown>));
}

function asStr(v: unknown, maxLen: number, fallback = ''): string {
  return typeof v === 'string' ? v.trim().slice(0, maxLen) : fallback;
}

function asDateOrEmpty(v: unknown): string {
  return typeof v === 'string' && ISO_DATE_REGEX.test(v) ? v : '';
}

function asTimeOrEmpty(v: unknown): string {
  return typeof v === 'string' && TIME_HHMM_REGEX.test(v) ? v : '';
}

function asClampedNum(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
}

function asEnum<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

function asOptId(v: unknown): string {
  return typeof v === 'string' && isSafeOptionalId(v) ? v : '';
}

export function validateBackupPayload(raw: unknown): BackupValidationResult {
  if (!isPlainObject(raw)) {
    return { valid: false, error: '匯入檔案不是有效的 JSON 物件，或包含不安全的欄位名稱。' };
  }
  const obj = raw;
  const arrayFields = [
    'academicYears',
    'semesters',
    'courses',
    'assessments',
    'tags',
    'tasks',
    'events',
    'notes',
    'studySessions',
  ] as const;

  for (const field of arrayFields) {
    const arr = obj[field];
    if (!Array.isArray(arr)) {
      return { valid: false, error: `缺少必要欄位或格式錯誤：${field}` };
    }
    if (arr.length > MAX_BACKUP_ITEMS_PER_COLLECTION) {
      return { valid: false, error: `${field} 筆數超過上限（${MAX_BACKUP_ITEMS_PER_COLLECTION} 筆）。` };
    }
  }

  const academicYears: AcademicYear[] = [];
  for (const item of obj.academicYears as unknown[]) {
    if (!isPlainObject(item) || !isSafeId(item.id) || !asStr(item.name, 80)) {
      return { valid: false, error: '學年資料格式不合法。' };
    }
    academicYears.push({
      id: item.id,
      ownerId: '',
      name: asStr(item.name, 80),
      startDate: asDateOrEmpty(item.startDate),
      endDate: asDateOrEmpty(item.endDate),
    });
  }

  const semesters: Semester[] = [];
  for (const item of obj.semesters as unknown[]) {
    if (!isPlainObject(item) || !isSafeId(item.id) || !asStr(item.name, 120)) {
      return { valid: false, error: '學期資料缺少必要欄位或 ID 格式不安全。' };
    }
    semesters.push({
      id: item.id,
      ownerId: '',
      academicYearId: asOptId(item.academicYearId),
      academicYearName: asStr(item.academicYearName, 80, asStr(item.name, 80)),
      termType: asEnum(item.termType, TERM_TYPES, 'custom'),
      name: asStr(item.name, 120),
      startDate: asDateOrEmpty(item.startDate),
      endDate: asDateOrEmpty(item.endDate),
      isCurrent: Boolean(item.isCurrent),
    });
  }

  const courses: Course[] = [];
  for (const item of obj.courses as unknown[]) {
    if (!isPlainObject(item) || !isSafeId(item.id) || !isSafeId(item.semesterId) || !asStr(item.name, 120)) {
      return { valid: false, error: '課程資料缺少必要欄位或 ID 格式不安全。' };
    }
    courses.push({
      id: item.id,
      ownerId: '',
      semesterId: item.semesterId,
      name: asStr(item.name, 120),
      instructor: asStr(item.instructor, 100),
      credits: asClampedNum(item.credits, 0, 20, 3),
      notes: asStr(item.notes, 2000),
      passScore: asClampedNum(item.passScore, 0, 100, 60),
      color: sanitizeHexColor(item.color, '#2563EB'),
      icon: asStr(item.icon, 40),
      tagId: asOptId(item.tagId),
    });
  }

  const assessments: Assessment[] = [];
  for (const item of obj.assessments as unknown[]) {
    if (
      !isPlainObject(item) ||
      !isSafeId(item.id) ||
      !isSafeId(item.semesterId) ||
      !isSafeId(item.courseId) ||
      !asStr(item.name, 120)
    ) {
      return { valid: false, error: '評分項目資料格式不合法或 ID 不安全。' };
    }
    const maxScore = asClampedNum(item.maxScore, 1, 1000, 100);
    const cleaned: Assessment = {
      id: item.id,
      ownerId: '',
      semesterId: item.semesterId,
      courseId: item.courseId,
      name: asStr(item.name, 120),
      type: asEnum(item.type, ASSESSMENT_TYPES, 'other'),
      weight: asClampedNum(item.weight, 0, 100, 0),
      date: asDateOrEmpty(item.date),
      mode: asEnum(item.mode, ASSESSMENT_MODES, 'individual'),
      groupMembers: asStr(item.groupMembers, 300),
      maxScore,
      notes: asStr(item.notes, 1000),
    };
    if (typeof item.actualScore === 'number' && Number.isFinite(item.actualScore)) {
      cleaned.actualScore = asClampedNum(item.actualScore, 0, maxScore, 0);
    }
    if (typeof item.estimatedScore === 'number' && Number.isFinite(item.estimatedScore)) {
      cleaned.estimatedScore = asClampedNum(item.estimatedScore, 0, maxScore, 0);
    }
    assessments.push(cleaned);
  }

  const tags: Tag[] = [];
  for (const item of obj.tags as unknown[]) {
    if (!isPlainObject(item) || !isSafeId(item.id) || !asStr(item.name, 60)) {
      return { valid: false, error: '標籤資料格式不合法或 ID 不安全。' };
    }
    tags.push({
      id: item.id,
      ownerId: '',
      name: asStr(item.name, 60),
      color: sanitizeHexColor(item.color, '#64748B'),
      category: asEnum(item.category, TAG_CATEGORIES, 'admin'),
      courseId: asOptId(item.courseId),
      semesterId: asOptId(item.semesterId),
    });
  }

  const tasks: Task[] = [];
  for (const item of obj.tasks as unknown[]) {
    if (!isPlainObject(item) || !isSafeId(item.id) || !asStr(item.title, 160)) {
      return { valid: false, error: '任務資料格式不合法或 ID 不安全。' };
    }
    tasks.push({
      id: item.id,
      ownerId: '',
      title: asStr(item.title, 160),
      tagId: asOptId(item.tagId),
      courseId: asOptId(item.courseId),
      semesterId: asOptId(item.semesterId),
      type: asEnum(item.type, TASK_TYPES, 'other'),
      dueDate: asDateOrEmpty(item.dueDate),
      startTime: asTimeOrEmpty(item.startTime),
      endTime: asTimeOrEmpty(item.endTime),
      estimatedMinutes: asClampedNum(item.estimatedMinutes, 0, 1440, 0),
      priority: asEnum(item.priority, TASK_PRIORITIES, 'medium'),
      status: asEnum(item.status, TASK_STATUSES, 'todo'),
      notes: asStr(item.notes, 2000),
    });
  }

  const events: CalendarEvent[] = [];
  for (const item of obj.events as unknown[]) {
    if (!isPlainObject(item) || !isSafeId(item.id) || !asStr(item.title, 160)) {
      return { valid: false, error: '行事曆事件資料格式不合法或 ID 不安全。' };
    }
    events.push({
      id: item.id,
      ownerId: '',
      title: asStr(item.title, 160),
      eventType: asEnum(item.eventType, EVENT_TYPES, 'custom'),
      tagId: asOptId(item.tagId),
      courseId: asOptId(item.courseId),
      semesterId: asOptId(item.semesterId),
      date: asDateOrEmpty(item.date),
      endDate: asDateOrEmpty(item.endDate),
      startTime: asTimeOrEmpty(item.startTime),
      endTime: asTimeOrEmpty(item.endTime),
      allDay: Boolean(item.allDay),
      location: asStr(item.location, 200),
      notes: asStr(item.notes, 2000),
      googleEventId: asStr(item.googleEventId, 256),
      googleCalendarId: asStr(item.googleCalendarId, 256),
    });
  }

  const notes: Note[] = [];
  for (const item of obj.notes as unknown[]) {
    if (!isPlainObject(item) || !isSafeId(item.id) || !asStr(item.title, 160)) {
      return { valid: false, error: '筆記資料格式不合法或 ID 不安全。' };
    }
    notes.push({
      id: item.id,
      ownerId: '',
      title: asStr(item.title, 160),
      content: typeof item.content === 'string' ? item.content.slice(0, 50000) : '',
      chapter: asStr(item.chapter, 100),
      tagId: asOptId(item.tagId),
      courseId: asOptId(item.courseId),
      semesterId: asOptId(item.semesterId),
      reviewStatus: asEnum(item.reviewStatus, REVIEW_STATUSES, 'not_started'),
    });
  }

  const studySessions: StudySession[] = [];
  for (const item of obj.studySessions as unknown[]) {
    if (!isPlainObject(item) || !isSafeId(item.id)) {
      return { valid: false, error: '學習紀錄資料格式不合法或 ID 不安全。' };
    }
    studySessions.push({
      id: item.id,
      ownerId: '',
      courseId: asOptId(item.courseId),
      semesterId: asOptId(item.semesterId),
      tagId: asOptId(item.tagId),
      title: asStr(item.title, 120, '專注學習'),
      date: asDateOrEmpty(item.date),
      durationMinutes: Math.round(asClampedNum(item.durationMinutes, 1, 1440, 1)),
      notes: asStr(item.notes, 1000),
    });
  }

  const sanitized: StudyFlowExportPayload = {
    version: 2,
    exportedAt: asStr(obj.exportedAt, 64, new Date().toISOString()),
    academicYears,
    semesters,
    courses,
    assessments,
    tags,
    tasks,
    events,
    notes,
    studySessions,
  };

  return {
    valid: true,
    data: sanitized,
    summary: {
      semesters: semesters.length,
      courses: courses.length,
      assessments: assessments.length,
      tags: tags.length,
      tasks: tasks.length,
      events: events.length,
      notes: notes.length,
      studySessions: studySessions.length,
    },
  };
}

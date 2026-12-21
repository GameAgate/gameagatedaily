import type {
  AcademicYear,
  Assessment,
  CalendarEvent,
  Course,
  Note,
  Semester,
  StudySession,
  Tag,
  Task,
  UserProfile,
} from '../types/studyflow';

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

export function validateBackupPayload(raw: unknown): BackupValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: '匯入檔案不是有效的 JSON 物件。' };
  }
  const obj = raw as Record<string, unknown>;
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
    if (!Array.isArray(obj[field])) {
      return { valid: false, error: `缺少必要欄位或格式錯誤：${field}` };
    }
  }

  const safe = obj as unknown as StudyFlowExportPayload;
  // Basic ID checks
  for (const sem of safe.semesters) {
    if (!sem?.id || !sem?.name) {
      return { valid: false, error: '學期資料缺少必要欄位（id / name）。' };
    }
  }
  for (const c of safe.courses) {
    if (!c?.id || !c?.semesterId || !c?.name) {
      return { valid: false, error: '課程資料缺少必要欄位（id / semesterId / name）。' };
    }
  }

  return {
    valid: true,
    data: safe,
    summary: {
      semesters: safe.semesters.length,
      courses: safe.courses.length,
      assessments: safe.assessments.length,
      tags: safe.tags.length,
      tasks: safe.tasks.length,
      events: safe.events.length,
      notes: safe.notes.length,
      studySessions: safe.studySessions.length,
    },
  };
}

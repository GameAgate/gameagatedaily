export type DateFormatOption = 'YYYY/MM/DD' | 'YYYY-MM-DD' | 'MM/DD/YYYY';

export type TermType = 'first' | 'second' | 'summer' | 'custom';

export type AssessmentType =
  | 'homework'
  | 'report'
  | 'quiz'
  | 'midterm'
  | 'final'
  | 'attendance'
  | 'participation'
  | 'other';

export type AssessmentMode = 'individual' | 'group';

export type TagCategory = 'course' | 'admin';

export type TaskType = 'homework' | 'report' | 'review' | 'exam_prep' | 'admin' | 'other';

export type TaskPriority = 'low' | 'medium' | 'high';

export type TaskStatus = 'todo' | 'in_progress' | 'done' | 'cancelled';

export type CalendarEventType = 'exam' | 'homework' | 'report' | 'quiz' | 'task' | 'admin' | 'custom';

export type ReviewStatus = 'not_started' | 'reviewing' | 'mastered';

export type BadgeLevel = 'excellent' | 'very_good' | 'pass' | 'failing' | 'pending';

export interface BadgeThresholds {
  excellentMin: number; // default 80
  veryGoodMin: number;  // default 70
  passMin: number;      // default 60
}

export interface UserProfile {
  ownerId: string;
  displayName: string;
  email?: string;
  photoURL?: string;
  defaultPassScore: number;
  badgeExcellentMin: number;
  badgeVeryGoodMin: number;
  badgePassMin: number;
  dateFormat: DateFormatOption;
  timezone: string;
  currentSemesterId?: string;
  googleCalendarId?: string;
  googleCalendarName?: string;
  lastCalendarSyncAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AcademicYear {
  id: string;
  ownerId: string;
  name: string;
  startDate?: string;
  endDate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Semester {
  id: string;
  ownerId: string;
  academicYearId?: string;
  academicYearName: string;
  termType: TermType;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Course {
  id: string;
  ownerId: string;
  semesterId: string;
  name: string;
  instructor?: string;
  credits?: number;
  notes?: string;
  passScore: number;
  color: string;
  icon?: string;
  tagId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Assessment {
  id: string;
  ownerId: string;
  semesterId: string;
  courseId: string;
  name: string;
  type: AssessmentType;
  weight: number;
  date?: string;
  mode: AssessmentMode;
  groupMembers?: string;
  maxScore: number;
  actualScore?: number;
  estimatedScore?: number;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Tag {
  id: string;
  ownerId: string;
  name: string;
  color: string;
  category: TagCategory;
  courseId?: string;
  semesterId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Task {
  id: string;
  ownerId: string;
  title: string;
  tagId?: string;
  courseId?: string;
  semesterId?: string;
  type: TaskType;
  dueDate?: string;
  startTime?: string;
  endTime?: string;
  estimatedMinutes?: number;
  priority: TaskPriority;
  status: TaskStatus;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CalendarEvent {
  id: string;
  ownerId: string;
  title: string;
  eventType: CalendarEventType;
  tagId?: string;
  courseId?: string;
  semesterId?: string;
  date: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  allDay: boolean;
  location?: string;
  notes?: string;
  googleEventId?: string;
  googleCalendarId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Note {
  id: string;
  ownerId: string;
  title: string;
  content: string;
  chapter?: string;
  tagId?: string;
  courseId?: string;
  semesterId?: string;
  reviewStatus: ReviewStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudySession {
  id: string;
  ownerId: string;
  courseId?: string;
  semesterId?: string;
  tagId?: string;
  title?: string;
  date: string;
  durationMinutes: number;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Attachment {
  id: string;
  ownerId: string;
  noteId?: string;
  courseId?: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  storagePath?: string;
  downloadURL: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PageId =
  | 'dashboard'
  | 'courses'
  | 'course-detail'
  | 'tasks'
  | 'calendar'
  | 'analytics'
  | 'notes'
  | 'semesters'
  | 'settings';

export const TERM_TYPE_LABELS: Record<TermType, string> = {
  first: '第一學期',
  second: '第二學期',
  summer: '暑期學期',
  custom: '自訂學期',
};

export const ASSESSMENT_TYPE_LABELS: Record<AssessmentType, string> = {
  homework: '作業',
  report: '報告',
  quiz: '小考',
  midterm: '期中考',
  final: '期末考',
  attendance: '出席',
  participation: '課堂參與',
  other: '其他',
};

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  homework: '作業',
  report: '報告',
  review: '複習',
  exam_prep: '考試準備',
  admin: '行政',
  other: '其他',
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: '低',
  medium: '中',
  high: '高',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: '待處理',
  in_progress: '進行中',
  done: '已完成',
  cancelled: '已取消',
};

export const EVENT_TYPE_LABELS: Record<CalendarEventType, string> = {
  exam: '考試',
  homework: '作業',
  report: '報告',
  quiz: '小考',
  task: '學習任務',
  admin: '行政事項',
  custom: '自訂事件',
};

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  not_started: '未開始',
  reviewing: '複習中',
  mastered: '已精熟',
};

export const TAG_COLOR_PALETTE: { name: string; value: string; softBg: string; text: string }[] = [
  { name: '藍', value: '#2563EB', softBg: '#EFF6FF', text: '#1D4ED8' },
  { name: '紫', value: '#7C3AED', softBg: '#F5F3FF', text: '#6D28D9' },
  { name: '綠', value: '#16A34A', softBg: '#F0FDF4', text: '#15803D' },
  { name: '青', value: '#0891B2', softBg: '#ECFEFF', text: '#0E7490' },
  { name: '橘', value: '#EA580C', softBg: '#FFF7ED', text: '#C2410C' },
  { name: '紅', value: '#DC2626', softBg: '#FEF2F2', text: '#B91C1C' },
  { name: '玫', value: '#DB2777', softBg: '#FDF2F8', text: '#BE185D' },
  { name: '灰', value: '#64748B', softBg: '#F1F5F9', text: '#475569' },
];

export const DEFAULT_BADGE_THRESHOLDS: BadgeThresholds = {
  excellentMin: 80,
  veryGoodMin: 70,
  passMin: 60,
};

export function getColorStyle(hex?: string) {
  return (
    TAG_COLOR_PALETTE.find((c) => c.value.toLowerCase() === (hex || '').toLowerCase()) ||
    TAG_COLOR_PALETTE[0]
  );
}

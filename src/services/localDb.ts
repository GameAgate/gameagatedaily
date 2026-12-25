import {
  DEFAULT_BADGE_THRESHOLDS,
  type AcademicYear,
  type Assessment,
  type Attachment,
  type CalendarEvent,
  type Course,
  type Note,
  type Semester,
  type StudySession,
  type Tag,
  type Task,
  type UserProfile,
} from '../types/studyflow';
import type { StudyFlowExportPayload } from '../utils/backup';
import { DEFAULT_TIMEZONE, addDaysISO, generateId, getTodayISO } from '../utils/date';
import {
  hasDangerousKeys,
  isSafeId,
  sanitizeHexColor,
  sanitizeHttpsUrl,
  validateAttachmentFile,
} from '../utils/security';

export const LOCAL_OWNER_ID = 'local';
const STORAGE_KEY = 'studyflow_workspace_v2';
const IDB_NAME = 'studyflow_attachments_db';
const IDB_STORE = 'blobs';

export interface LoadedWorkspaceData {
  academicYears: AcademicYear[];
  semesters: Semester[];
  courses: Course[];
  assessments: Assessment[];
  tags: Tag[];
  tasks: Task[];
  events: CalendarEvent[];
  notes: Note[];
  studySessions: StudySession[];
  attachments: Attachment[];
}

interface StoredWorkspaceState extends LoadedWorkspaceData {
  profile: UserProfile;
}

export interface WizardCourseDraft {
  tempId: string;
  name: string;
  instructor?: string;
  credits?: number;
  notes?: string;
  passScore: number;
  color: string;
  assessments: Omit<Assessment, 'id' | 'ownerId' | 'semesterId' | 'courseId' | 'createdAt' | 'updatedAt'>[];
}

function createDefaultProfile(displayName = '學習者'): UserProfile {
  return {
    ownerId: LOCAL_OWNER_ID,
    displayName: displayName.slice(0, 100),
    email: '',
    photoURL: '',
    defaultPassScore: 60,
    badgeExcellentMin: DEFAULT_BADGE_THRESHOLDS.excellentMin,
    badgeVeryGoodMin: DEFAULT_BADGE_THRESHOLDS.veryGoodMin,
    badgePassMin: DEFAULT_BADGE_THRESHOLDS.passMin,
    dateFormat: 'YYYY/MM/DD',
    timezone: DEFAULT_TIMEZONE,
  };
}

function createDefaultTags(): Tag[] {
  const defaults: { name: string; color: string }[] = [
    { name: '行政', color: '#64748B' },
    { name: '學校事務', color: '#0891B2' },
    { name: '社團', color: '#7C3AED' },
    { name: '個人', color: '#16A34A' },
  ];
  return defaults.map((t) => ({
    id: generateId('tag'),
    ownerId: LOCAL_OWNER_ID,
    name: t.name,
    color: t.color,
    category: 'admin',
  }));
}

function createEmptyState(): StoredWorkspaceState {
  return {
    profile: createDefaultProfile(),
    academicYears: [],
    semesters: [],
    courses: [],
    assessments: [],
    tags: createDefaultTags(),
    tasks: [],
    events: [],
    notes: [],
    studySessions: [],
    attachments: [],
  };
}

function readState(): StoredWorkspaceState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createEmptyState();
      writeState(initial);
      return initial;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || hasDangerousKeys(parsed as Record<string, unknown>)) {
      throw new Error('Invalid local workspace data');
    }
    const obj = parsed as Partial<StoredWorkspaceState>;
    const safeArr = <T>(val: unknown): T[] => (Array.isArray(val) ? (val as T[]) : []);
    return {
      profile: {
        ...createDefaultProfile(),
        ...(obj.profile && typeof obj.profile === 'object' ? obj.profile : {}),
        ownerId: LOCAL_OWNER_ID,
      },
      academicYears: safeArr<AcademicYear>(obj.academicYears),
      semesters: safeArr<Semester>(obj.semesters),
      courses: safeArr<Course>(obj.courses),
      assessments: safeArr<Assessment>(obj.assessments),
      tags: safeArr<Tag>(obj.tags),
      tasks: safeArr<Task>(obj.tasks),
      events: safeArr<CalendarEvent>(obj.events),
      notes: safeArr<Note>(obj.notes),
      studySessions: safeArr<StudySession>(obj.studySessions),
      attachments: safeArr<Attachment>(obj.attachments),
    };
  } catch {
    const initial = createEmptyState();
    try {
      writeState(initial);
    } catch {
      // ignore storage quota / privacy mode failures during recovery
    }
    return initial;
  }
}

function writeState(state: StoredWorkspaceState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    if (error instanceof DOMException && error.name === 'QuotaExceededError') {
      throw new Error('瀏覽器本地儲存空間已滿，請先匯出 JSON 備份並清理舊資料。');
    }
    throw new Error('無法儲存至瀏覽器本地空間，請確認瀏覽器未封鎖儲存功能。');
  }
}

// ---------- IndexedDB for Attachment Blobs ----------
function openAttachmentDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('此瀏覽器不支援本地檔案儲存功能。'));
      return;
    }
    const req = window.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('無法開啟本地附件資料庫。'));
  });
}

async function putAttachmentBlob(id: string, blob: Blob): Promise<void> {
  const db = await openAttachmentDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('儲存附件檔案失敗。'));
  });
  db.close();
}

async function getAttachmentBlob(id: string): Promise<Blob | null> {
  const db = await openAttachmentDB();
  const result = await new Promise<Blob | null>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(id);
    req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null);
    req.onerror = () => reject(req.error || new Error('讀取附件檔案失敗。'));
  });
  db.close();
  return result;
}

async function deleteAttachmentBlob(id: string): Promise<void> {
  try {
    const db = await openAttachmentDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore missing blob
  }
}

export async function downloadAttachmentFile(att: Attachment): Promise<void> {
  if (att.storagePath?.startsWith('idb:')) {
    const blob = await getAttachmentBlob(att.id);
    if (!blob) {
      throw new Error('找不到此裝置上的附件檔案（可能已遭瀏覽器清除）。');
    }
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = att.fileName || 'download';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
    return;
  }
  const safeUrl = sanitizeHttpsUrl(att.downloadURL);
  if (!safeUrl) {
    throw new Error('無效或非安全的附件連結。');
  }
  const a = document.createElement('a');
  a.href = safeUrl;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// ---------- Profile ----------
export async function getOrCreateUserProfile(): Promise<UserProfile> {
  return readState().profile;
}

export async function updateUserProfile(_uid: string, patch: Partial<UserProfile>): Promise<void> {
  const state = readState();
  state.profile = {
    ...state.profile,
    ...(patch.displayName !== undefined ? { displayName: patch.displayName.slice(0, 100) } : {}),
    ...(patch.defaultPassScore !== undefined ? { defaultPassScore: patch.defaultPassScore } : {}),
    ...(patch.badgeExcellentMin !== undefined ? { badgeExcellentMin: patch.badgeExcellentMin } : {}),
    ...(patch.badgeVeryGoodMin !== undefined ? { badgeVeryGoodMin: patch.badgeVeryGoodMin } : {}),
    ...(patch.badgePassMin !== undefined ? { badgePassMin: patch.badgePassMin } : {}),
    ...(patch.dateFormat !== undefined ? { dateFormat: patch.dateFormat } : {}),
    ...(patch.timezone !== undefined ? { timezone: patch.timezone.slice(0, 64) } : {}),
    ...(patch.currentSemesterId !== undefined ? { currentSemesterId: patch.currentSemesterId } : {}),
    ...(patch.googleCalendarId !== undefined ? { googleCalendarId: patch.googleCalendarId } : {}),
    ...(patch.googleCalendarName !== undefined ? { googleCalendarName: patch.googleCalendarName } : {}),
    ...(patch.lastCalendarSyncAt !== undefined ? { lastCalendarSyncAt: patch.lastCalendarSyncAt } : {}),
  };
  writeState(state);
}

// ---------- Bulk Load ----------
export async function loadAllWorkspaceData(): Promise<LoadedWorkspaceData> {
  const state = readState();
  return {
    academicYears: state.academicYears,
    semesters: [...state.semesters].sort((a, b) => (b.startDate || '').localeCompare(a.startDate || '')),
    courses: state.courses,
    assessments: state.assessments,
    tags: state.tags,
    tasks: state.tasks,
    events: state.events,
    notes: state.notes,
    studySessions: [...state.studySessions].sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    attachments: state.attachments,
  };
}

// ---------- Semesters ----------
export async function createSemesterBundle(
  uid: string,
  semesterInput: Omit<Semester, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  courseDrafts: WizardCourseDraft[]
): Promise<{
  semester: Semester;
  courses: Course[];
  assessments: Assessment[];
  newTags: Tag[];
  academicYear?: AcademicYear;
}> {
  const state = readState();
  const semId = generateId('sem');
  const yearId = semesterInput.academicYearId || generateId('ay');
  let academicYear: AcademicYear | undefined;

  if (!semesterInput.academicYearId && semesterInput.academicYearName.trim()) {
    academicYear = {
      id: yearId,
      ownerId: uid,
      name: semesterInput.academicYearName.trim().slice(0, 80),
      startDate: semesterInput.startDate || '',
      endDate: semesterInput.endDate || '',
    };
    state.academicYears.push(academicYear);
  }

  if (semesterInput.isCurrent) {
    state.semesters = state.semesters.map((s) => (s.isCurrent ? { ...s, isCurrent: false } : s));
  }

  const semester: Semester = {
    id: semId,
    ownerId: uid,
    academicYearId: yearId,
    academicYearName: semesterInput.academicYearName.trim().slice(0, 80),
    termType: semesterInput.termType,
    name: semesterInput.name.trim().slice(0, 120),
    startDate: semesterInput.startDate || '',
    endDate: semesterInput.endDate || '',
    isCurrent: semesterInput.isCurrent,
  };
  state.semesters.push(semester);

  if (semester.isCurrent) {
    state.profile.currentSemesterId = semId;
  }

  const courses: Course[] = [];
  const assessments: Assessment[] = [];
  const newTags: Tag[] = [];

  for (const draft of courseDrafts) {
    const courseId = generateId('crs');
    const tagId = generateId('tag');
    const courseColor = sanitizeHexColor(draft.color, '#2563EB');
    const courseName = draft.name.trim().slice(0, 120);

    const tag: Tag = {
      id: tagId,
      ownerId: uid,
      name: courseName.slice(0, 60),
      color: courseColor,
      category: 'course',
      courseId,
      semesterId: semId,
    };
    newTags.push(tag);
    state.tags.push(tag);

    const course: Course = {
      id: courseId,
      ownerId: uid,
      semesterId: semId,
      name: courseName,
      instructor: draft.instructor?.trim().slice(0, 100) || '',
      credits: typeof draft.credits === 'number' && !Number.isNaN(draft.credits) ? draft.credits : 3,
      notes: draft.notes?.trim().slice(0, 2000) || '',
      passScore: typeof draft.passScore === 'number' ? draft.passScore : 60,
      color: courseColor,
      tagId,
    };
    courses.push(course);
    state.courses.push(course);

    for (const a of draft.assessments) {
      const aId = generateId('asm');
      const assessment: Assessment = {
        id: aId,
        ownerId: uid,
        semesterId: semId,
        courseId,
        name: a.name.trim().slice(0, 120),
        type: a.type,
        weight: Number(a.weight) || 0,
        date: a.date || '',
        mode: a.mode || 'individual',
        groupMembers: a.groupMembers?.trim().slice(0, 300) || '',
        maxScore: Number(a.maxScore) > 0 ? Number(a.maxScore) : 100,
        notes: a.notes?.trim().slice(0, 1000) || '',
        ...(typeof a.actualScore === 'number' && Number.isFinite(a.actualScore)
          ? { actualScore: a.actualScore }
          : {}),
        ...(typeof a.estimatedScore === 'number' && Number.isFinite(a.estimatedScore)
          ? { estimatedScore: a.estimatedScore }
          : {}),
      };
      assessments.push(assessment);
      state.assessments.push(assessment);
    }
  }

  writeState(state);
  return { semester, courses, assessments, newTags, academicYear };
}

export async function updateSemesterRecord(
  _uid: string,
  semesterId: string,
  patch: Partial<Semester>
): Promise<void> {
  const state = readState();
  state.semesters = state.semesters.map((s) => {
    if (s.id === semesterId) {
      return {
        ...s,
        ...(patch.academicYearId !== undefined ? { academicYearId: patch.academicYearId } : {}),
        ...(patch.academicYearName !== undefined
          ? { academicYearName: patch.academicYearName.slice(0, 80) }
          : {}),
        ...(patch.termType !== undefined ? { termType: patch.termType } : {}),
        ...(patch.name !== undefined ? { name: patch.name.slice(0, 120) } : {}),
        ...(patch.startDate !== undefined ? { startDate: patch.startDate } : {}),
        ...(patch.endDate !== undefined ? { endDate: patch.endDate } : {}),
        ...(patch.isCurrent !== undefined ? { isCurrent: patch.isCurrent } : {}),
      };
    }
    if (patch.isCurrent) return { ...s, isCurrent: false };
    return s;
  });
  if (patch.isCurrent) {
    state.profile.currentSemesterId = semesterId;
  }
  writeState(state);
}

export async function deleteSemesterDeep(_uid: string, semesterId: string): Promise<void> {
  const state = readState();
  const removedCourseIds = new Set(
    state.courses.filter((c) => c.semesterId === semesterId).map((c) => c.id)
  );
  state.assessments = state.assessments.filter((a) => !removedCourseIds.has(a.courseId) && a.semesterId !== semesterId);
  state.courses = state.courses.filter((c) => c.semesterId !== semesterId);
  state.tags = state.tags.filter((t) => !(t.semesterId === semesterId && t.category === 'course'));
  state.semesters = state.semesters.filter((s) => s.id !== semesterId);
  if (state.profile.currentSemesterId === semesterId) {
    state.profile.currentSemesterId = state.semesters[0]?.id || '';
  }
  writeState(state);
}

// ---------- Courses ----------
export async function createCourseWithTag(
  uid: string,
  semesterId: string,
  input: Omit<Course, 'id' | 'ownerId' | 'semesterId' | 'tagId' | 'createdAt' | 'updatedAt'>
): Promise<{ course: Course; tag: Tag }> {
  const state = readState();
  const courseId = generateId('crs');
  const tagId = generateId('tag');
  const color = sanitizeHexColor(input.color, '#2563EB');
  const course: Course = {
    id: courseId,
    ownerId: uid,
    semesterId,
    name: input.name.trim().slice(0, 120),
    instructor: input.instructor?.trim().slice(0, 100) || '',
    credits: typeof input.credits === 'number' && !Number.isNaN(input.credits) ? input.credits : 3,
    notes: input.notes?.trim().slice(0, 2000) || '',
    passScore: typeof input.passScore === 'number' ? input.passScore : 60,
    color,
    tagId,
  };
  const tag: Tag = {
    id: tagId,
    ownerId: uid,
    name: course.name.slice(0, 60),
    color,
    category: 'course',
    courseId,
    semesterId,
  };
  state.courses.push(course);
  state.tags.push(tag);
  writeState(state);
  return { course, tag };
}

export async function updateCourseAndTag(
  _uid: string,
  course: Course,
  patch: Partial<Course>
): Promise<void> {
  const state = readState();
  const nextName = patch.name !== undefined ? patch.name.trim().slice(0, 120) : undefined;
  const nextColor = patch.color !== undefined ? sanitizeHexColor(patch.color, course.color) : undefined;
  state.courses = state.courses.map((c) =>
    c.id === course.id
      ? {
          ...c,
          ...(nextName !== undefined ? { name: nextName } : {}),
          ...(patch.instructor !== undefined ? { instructor: patch.instructor.trim().slice(0, 100) } : {}),
          ...(patch.credits !== undefined ? { credits: patch.credits } : {}),
          ...(patch.notes !== undefined ? { notes: patch.notes.trim().slice(0, 2000) } : {}),
          ...(patch.passScore !== undefined ? { passScore: patch.passScore } : {}),
          ...(nextColor !== undefined ? { color: nextColor } : {}),
        }
      : c
  );
  if (course.tagId && (nextName !== undefined || nextColor !== undefined)) {
    state.tags = state.tags.map((t) =>
      t.id === course.tagId
        ? {
            ...t,
            ...(nextName !== undefined ? { name: nextName.slice(0, 60) } : {}),
            ...(nextColor !== undefined ? { color: nextColor } : {}),
          }
        : t
    );
  }
  writeState(state);
}

export async function deleteCourseWithLinks(_uid: string, course: Course): Promise<void> {
  const state = readState();
  state.assessments = state.assessments.filter((a) => a.courseId !== course.id);
  if (course.tagId) {
    state.tags = state.tags.filter((t) => t.id !== course.tagId);
  }
  state.tasks = state.tasks.map((t) =>
    t.courseId === course.id || (course.tagId && t.tagId === course.tagId)
      ? { ...t, courseId: '', tagId: t.tagId === course.tagId ? '' : t.tagId || '' }
      : t
  );
  state.notes = state.notes.map((n) =>
    n.courseId === course.id || (course.tagId && n.tagId === course.tagId)
      ? { ...n, courseId: '', tagId: n.tagId === course.tagId ? '' : n.tagId || '' }
      : n
  );
  state.events = state.events.map((e) =>
    e.courseId === course.id || (course.tagId && e.tagId === course.tagId)
      ? { ...e, courseId: '', tagId: e.tagId === course.tagId ? '' : e.tagId || '' }
      : e
  );
  state.courses = state.courses.filter((c) => c.id !== course.id);
  writeState(state);
}

// ---------- Assessments ----------
export async function createAssessment(
  uid: string,
  semesterId: string,
  courseId: string,
  input: Omit<Assessment, 'id' | 'ownerId' | 'semesterId' | 'courseId' | 'createdAt' | 'updatedAt'>
): Promise<Assessment> {
  const state = readState();
  const id = generateId('asm');
  const assessment: Assessment = {
    id,
    ownerId: uid,
    semesterId,
    courseId,
    name: input.name.trim().slice(0, 120),
    type: input.type,
    weight: Number(input.weight) || 0,
    date: input.date || '',
    mode: input.mode || 'individual',
    groupMembers: input.groupMembers?.trim().slice(0, 300) || '',
    maxScore: Number(input.maxScore) > 0 ? Number(input.maxScore) : 100,
    notes: input.notes?.trim().slice(0, 1000) || '',
    ...(typeof input.actualScore === 'number' && Number.isFinite(input.actualScore)
      ? { actualScore: input.actualScore }
      : {}),
    ...(typeof input.estimatedScore === 'number' && Number.isFinite(input.estimatedScore)
      ? { estimatedScore: input.estimatedScore }
      : {}),
  };
  state.assessments.push(assessment);
  writeState(state);
  return assessment;
}

export async function updateAssessment(
  _uid: string,
  _semesterId: string,
  _courseId: string,
  assessmentId: string,
  patch: Partial<Assessment> & { clearActualScore?: boolean; clearEstimatedScore?: boolean }
): Promise<void> {
  const state = readState();
  state.assessments = state.assessments.map((a) => {
    if (a.id !== assessmentId) return a;
    const next: Assessment = {
      ...a,
      ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 120) } : {}),
      ...(patch.type !== undefined ? { type: patch.type } : {}),
      ...(patch.weight !== undefined ? { weight: patch.weight } : {}),
      ...(patch.date !== undefined ? { date: patch.date } : {}),
      ...(patch.mode !== undefined ? { mode: patch.mode } : {}),
      ...(patch.groupMembers !== undefined ? { groupMembers: patch.groupMembers.trim().slice(0, 300) } : {}),
      ...(patch.maxScore !== undefined ? { maxScore: patch.maxScore } : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes.trim().slice(0, 1000) } : {}),
    };
    if (patch.clearActualScore) delete next.actualScore;
    else if (typeof patch.actualScore === 'number' && Number.isFinite(patch.actualScore)) {
      next.actualScore = patch.actualScore;
    }
    if (patch.clearEstimatedScore) delete next.estimatedScore;
    else if (typeof patch.estimatedScore === 'number' && Number.isFinite(patch.estimatedScore)) {
      next.estimatedScore = patch.estimatedScore;
    }
    return next;
  });
  writeState(state);
}

export async function deleteAssessment(
  _uid: string,
  _semesterId: string,
  _courseId: string,
  assessmentId: string
): Promise<void> {
  const state = readState();
  state.assessments = state.assessments.filter((a) => a.id !== assessmentId);
  writeState(state);
}

// ---------- Tags ----------
export async function createTag(
  uid: string,
  input: Omit<Tag, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<Tag> {
  const state = readState();
  const tag: Tag = {
    id: generateId('tag'),
    ownerId: uid,
    name: input.name.trim().slice(0, 60),
    color: sanitizeHexColor(input.color, '#64748B'),
    category: input.category,
    courseId: input.courseId || '',
    semesterId: input.semesterId || '',
  };
  state.tags.push(tag);
  writeState(state);
  return tag;
}

export async function updateTag(_uid: string, tagId: string, patch: Partial<Tag>): Promise<void> {
  const state = readState();
  state.tags = state.tags.map((t) =>
    t.id === tagId
      ? {
          ...t,
          ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 60) } : {}),
          ...(patch.color !== undefined ? { color: sanitizeHexColor(patch.color, t.color) } : {}),
          ...(patch.category !== undefined ? { category: patch.category } : {}),
          ...(patch.courseId !== undefined ? { courseId: patch.courseId } : {}),
          ...(patch.semesterId !== undefined ? { semesterId: patch.semesterId } : {}),
        }
      : t
  );
  writeState(state);
}

export async function deleteTag(_uid: string, tagId: string): Promise<void> {
  const state = readState();
  state.tasks = state.tasks.map((t) => (t.tagId === tagId ? { ...t, tagId: '' } : t));
  state.notes = state.notes.map((n) => (n.tagId === tagId ? { ...n, tagId: '' } : n));
  state.events = state.events.map((e) => (e.tagId === tagId ? { ...e, tagId: '' } : e));
  state.tags = state.tags.filter((t) => t.id !== tagId);
  writeState(state);
}

// ---------- Tasks ----------
export async function createTask(
  uid: string,
  input: Omit<Task, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<Task> {
  const state = readState();
  const task: Task = {
    id: generateId('tsk'),
    ownerId: uid,
    title: input.title.trim().slice(0, 160),
    tagId: input.tagId || '',
    courseId: input.courseId || '',
    semesterId: input.semesterId || '',
    type: input.type,
    dueDate: input.dueDate || '',
    startTime: input.startTime || '',
    endTime: input.endTime || '',
    estimatedMinutes: typeof input.estimatedMinutes === 'number' ? input.estimatedMinutes : 0,
    priority: input.priority,
    status: input.status,
    notes: input.notes?.trim().slice(0, 2000) || '',
  };
  state.tasks.unshift(task);
  writeState(state);
  return task;
}

export async function updateTask(_uid: string, taskId: string, patch: Partial<Task>): Promise<void> {
  const state = readState();
  state.tasks = state.tasks.map((t) =>
    t.id === taskId
      ? {
          ...t,
          ...(patch.title !== undefined ? { title: patch.title.trim().slice(0, 160) } : {}),
          ...(patch.tagId !== undefined ? { tagId: patch.tagId } : {}),
          ...(patch.courseId !== undefined ? { courseId: patch.courseId } : {}),
          ...(patch.semesterId !== undefined ? { semesterId: patch.semesterId } : {}),
          ...(patch.type !== undefined ? { type: patch.type } : {}),
          ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate } : {}),
          ...(patch.startTime !== undefined ? { startTime: patch.startTime } : {}),
          ...(patch.endTime !== undefined ? { endTime: patch.endTime } : {}),
          ...(patch.estimatedMinutes !== undefined ? { estimatedMinutes: patch.estimatedMinutes } : {}),
          ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.notes !== undefined ? { notes: patch.notes.trim().slice(0, 2000) } : {}),
        }
      : t
  );
  writeState(state);
}

export async function deleteTask(_uid: string, taskId: string): Promise<void> {
  const state = readState();
  state.tasks = state.tasks.filter((t) => t.id !== taskId);
  writeState(state);
}

// ---------- Calendar Events ----------
export async function createEvent(
  uid: string,
  input: Omit<CalendarEvent, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<CalendarEvent> {
  const state = readState();
  const event: CalendarEvent = {
    id: generateId('evt'),
    ownerId: uid,
    title: input.title.trim().slice(0, 160),
    eventType: input.eventType,
    tagId: input.tagId || '',
    courseId: input.courseId || '',
    semesterId: input.semesterId || '',
    date: input.date || getTodayISO(),
    endDate: input.endDate || '',
    startTime: input.startTime || '',
    endTime: input.endTime || '',
    allDay: Boolean(input.allDay),
    location: input.location?.trim().slice(0, 200) || '',
    notes: input.notes?.trim().slice(0, 2000) || '',
    googleEventId: input.googleEventId || '',
    googleCalendarId: input.googleCalendarId || '',
  };
  state.events.push(event);
  writeState(state);
  return event;
}

export async function updateEvent(
  _uid: string,
  eventId: string,
  patch: Partial<CalendarEvent>
): Promise<void> {
  const state = readState();
  state.events = state.events.map((e) =>
    e.id === eventId
      ? {
          ...e,
          ...(patch.title !== undefined ? { title: patch.title.trim().slice(0, 160) } : {}),
          ...(patch.eventType !== undefined ? { eventType: patch.eventType } : {}),
          ...(patch.tagId !== undefined ? { tagId: patch.tagId } : {}),
          ...(patch.courseId !== undefined ? { courseId: patch.courseId } : {}),
          ...(patch.semesterId !== undefined ? { semesterId: patch.semesterId } : {}),
          ...(patch.date !== undefined ? { date: patch.date } : {}),
          ...(patch.endDate !== undefined ? { endDate: patch.endDate } : {}),
          ...(patch.startTime !== undefined ? { startTime: patch.startTime } : {}),
          ...(patch.endTime !== undefined ? { endTime: patch.endTime } : {}),
          ...(patch.allDay !== undefined ? { allDay: Boolean(patch.allDay) } : {}),
          ...(patch.location !== undefined ? { location: patch.location.trim().slice(0, 200) } : {}),
          ...(patch.notes !== undefined ? { notes: patch.notes.trim().slice(0, 2000) } : {}),
          ...(patch.googleEventId !== undefined ? { googleEventId: patch.googleEventId } : {}),
          ...(patch.googleCalendarId !== undefined ? { googleCalendarId: patch.googleCalendarId } : {}),
        }
      : e
  );
  writeState(state);
}

export async function deleteEvent(_uid: string, eventId: string): Promise<void> {
  const state = readState();
  state.events = state.events.filter((e) => e.id !== eventId);
  writeState(state);
}

// ---------- Notes ----------
export async function createNote(
  uid: string,
  input: Omit<Note, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<Note> {
  const state = readState();
  const note: Note = {
    id: generateId('note'),
    ownerId: uid,
    title: input.title.trim().slice(0, 160),
    content: (input.content || '').slice(0, 50000),
    chapter: input.chapter?.trim().slice(0, 100) || '',
    tagId: input.tagId || '',
    courseId: input.courseId || '',
    semesterId: input.semesterId || '',
    reviewStatus: input.reviewStatus || 'not_started',
  };
  state.notes.unshift(note);
  writeState(state);
  return note;
}

export async function updateNote(_uid: string, noteId: string, patch: Partial<Note>): Promise<void> {
  const state = readState();
  state.notes = state.notes.map((n) =>
    n.id === noteId
      ? {
          ...n,
          ...(patch.title !== undefined ? { title: patch.title.trim().slice(0, 160) } : {}),
          ...(patch.content !== undefined ? { content: patch.content.slice(0, 50000) } : {}),
          ...(patch.chapter !== undefined ? { chapter: patch.chapter.trim().slice(0, 100) } : {}),
          ...(patch.tagId !== undefined ? { tagId: patch.tagId } : {}),
          ...(patch.courseId !== undefined ? { courseId: patch.courseId } : {}),
          ...(patch.semesterId !== undefined ? { semesterId: patch.semesterId } : {}),
          ...(patch.reviewStatus !== undefined ? { reviewStatus: patch.reviewStatus } : {}),
        }
      : n
  );
  writeState(state);
}

export async function deleteNote(_uid: string, noteId: string): Promise<void> {
  const state = readState();
  state.notes = state.notes.filter((n) => n.id !== noteId);
  writeState(state);
}

// ---------- Study Sessions ----------
export async function createStudySession(
  uid: string,
  input: Omit<StudySession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<StudySession> {
  const state = readState();
  const session: StudySession = {
    id: generateId('ses'),
    ownerId: uid,
    courseId: input.courseId || '',
    semesterId: input.semesterId || '',
    tagId: input.tagId || '',
    title: input.title?.trim().slice(0, 120) || '專注學習',
    date: input.date || getTodayISO(),
    durationMinutes: Math.max(1, Math.min(1440, Math.round(input.durationMinutes))),
    notes: input.notes?.trim().slice(0, 1000) || '',
  };
  state.studySessions.unshift(session);
  writeState(state);
  return session;
}

export async function updateStudySession(
  _uid: string,
  sessionId: string,
  patch: Partial<StudySession>
): Promise<void> {
  const state = readState();
  state.studySessions = state.studySessions.map((s) =>
    s.id === sessionId
      ? {
          ...s,
          ...(patch.courseId !== undefined ? { courseId: patch.courseId } : {}),
          ...(patch.semesterId !== undefined ? { semesterId: patch.semesterId } : {}),
          ...(patch.tagId !== undefined ? { tagId: patch.tagId } : {}),
          ...(patch.title !== undefined ? { title: patch.title.trim().slice(0, 120) } : {}),
          ...(patch.date !== undefined ? { date: patch.date } : {}),
          ...(patch.durationMinutes !== undefined
            ? { durationMinutes: Math.max(1, Math.min(1440, Math.round(patch.durationMinutes))) }
            : {}),
          ...(patch.notes !== undefined ? { notes: patch.notes.trim().slice(0, 1000) } : {}),
        }
      : s
  );
  writeState(state);
}

export async function deleteStudySession(_uid: string, sessionId: string): Promise<void> {
  const state = readState();
  state.studySessions = state.studySessions.filter((s) => s.id !== sessionId);
  writeState(state);
}

// ---------- Local Attachments (IndexedDB) ----------
export async function uploadAttachment(
  uid: string,
  file: File,
  meta: { noteId?: string; courseId?: string }
): Promise<Attachment> {
  const check = validateAttachmentFile({ name: file.name, type: file.type, size: file.size });
  if (!check.valid) {
    throw new Error(check.error);
  }
  const id = generateId('att');
  await putAttachmentBlob(id, file);

  const attachment: Attachment = {
    id,
    ownerId: uid,
    noteId: meta.noteId && isSafeId(meta.noteId) ? meta.noteId : '',
    courseId: meta.courseId && isSafeId(meta.courseId) ? meta.courseId : '',
    fileName: check.safeName.slice(0, 255),
    fileType: check.safeMime.slice(0, 120),
    fileSize: file.size,
    storagePath: `idb:${id}`,
    downloadURL: '',
  };
  const state = readState();
  state.attachments.unshift(attachment);
  writeState(state);
  return attachment;
}

export async function deleteAttachmentRecord(_uid: string, att: Attachment): Promise<void> {
  if (att.storagePath?.startsWith('idb:')) {
    await deleteAttachmentBlob(att.id);
  }
  const state = readState();
  state.attachments = state.attachments.filter((a) => a.id !== att.id);
  writeState(state);
}

// ---------- Explicit One-Time Sample Data Seeder ----------
export async function seedExampleSemester(uid: string): Promise<{
  semester: Semester;
  courses: Course[];
  assessments: Assessment[];
  newTags: Tag[];
  academicYear?: AcademicYear;
  tasks: Task[];
  events: CalendarEvent[];
  notes: Note[];
  sessions: StudySession[];
}> {
  const today = getTodayISO();
  const nextWeek = addDaysISO(today, 4);
  const twoWeeks = addDaysISO(today, 12);

  const bundle = await createSemesterBundle(
    uid,
    {
      academicYearName: '115 學年度',
      termType: 'first',
      name: '115 學年度第一學期',
      startDate: '2026-09-07',
      endDate: '2027-01-15',
      isCurrent: true,
    },
    [
      {
        tempId: 'tmp1',
        name: '語言學',
        instructor: '陳雅雯',
        credits: 3,
        passScore: 60,
        color: '#2563EB',
        assessments: [
          { name: '作業一：語音學分析', type: 'homework', weight: 20, date: '2026-10-15', mode: 'individual', maxScore: 100, actualScore: 90 },
          { name: '小考一', type: 'quiz', weight: 20, date: '2026-10-29', mode: 'individual', maxScore: 100, actualScore: 80 },
          { name: '期中考', type: 'midterm', weight: 30, date: '2026-11-12', mode: 'individual', maxScore: 100, actualScore: 70 },
          { name: '期末考', type: 'final', weight: 30, date: nextWeek, mode: 'individual', maxScore: 100 },
        ],
      },
      {
        tempId: 'tmp2',
        name: '大一英文',
        instructor: '林志明',
        credits: 2,
        passScore: 60,
        color: '#7C3AED',
        assessments: [
          { name: '課堂參與', type: 'participation', weight: 20, date: '2026-12-01', mode: 'individual', maxScore: 100, actualScore: 92 },
          { name: '小組簡報', type: 'report', weight: 30, date: '2026-11-26', mode: 'group', groupMembers: '林小美、張哲瑋', maxScore: 100, actualScore: 85 },
          { name: '期末筆試', type: 'final', weight: 50, date: twoWeeks, mode: 'individual', maxScore: 100 },
        ],
      },
      {
        tempId: 'tmp3',
        name: '英文作文',
        instructor: '王思妤',
        credits: 2,
        passScore: 60,
        color: '#16A34A',
        assessments: [
          { name: 'Essay 1', type: 'homework', weight: 25, date: '2026-10-22', mode: 'individual', maxScore: 100, actualScore: 68 },
          { name: 'Essay 2', type: 'homework', weight: 25, date: '2026-11-20', mode: 'individual', maxScore: 100, actualScore: 64 },
          { name: 'Portfolio', type: 'report', weight: 50, date: twoWeeks, mode: 'individual', maxScore: 100 },
        ],
      },
    ]
  );

  const lingCourse = bundle.courses[0];
  const tasks: Task[] = [
    await createTask(uid, {
      title: '整理語言學期末複習重點',
      tagId: lingCourse.tagId,
      courseId: lingCourse.id,
      semesterId: bundle.semester.id,
      type: 'exam_prep',
      dueDate: nextWeek,
      estimatedMinutes: 120,
      priority: 'high',
      status: 'in_progress',
      notes: '重點：音韻規則、構詞樹狀圖。',
    }),
  ];

  const events: CalendarEvent[] = [
    await createEvent(uid, {
      title: '語言學 期末考',
      eventType: 'exam',
      tagId: lingCourse.tagId,
      courseId: lingCourse.id,
      semesterId: bundle.semester.id,
      date: nextWeek,
      startTime: '09:10',
      endTime: '11:00',
      allDay: false,
      location: '文學院 203',
    }),
  ];

  const notes: Note[] = [
    await createNote(uid, {
      title: 'Ch.4 構詞學重點',
      content: '自由詞素與約束詞素分類整理。\n\n衍生詞綴（derivational）會改變詞性或核心語意；屈折詞綴（inflectional）僅標記文法功能。',
      chapter: 'Ch.4',
      tagId: lingCourse.tagId,
      courseId: lingCourse.id,
      semesterId: bundle.semester.id,
      reviewStatus: 'reviewing',
    }),
  ];

  const sessions: StudySession[] = [
    await createStudySession(uid, {
      courseId: lingCourse.id,
      semesterId: bundle.semester.id,
      tagId: lingCourse.tagId,
      title: '語言學考前複習',
      date: today,
      durationMinutes: 90,
      notes: '完成第三章習題。',
    }),
  ];

  return { ...bundle, tasks, events, notes, sessions };
}

// ---------- Backup Import ----------
function upsertById<T extends { id: string }>(existing: T[], incoming: T[], mode: 'merge' | 'overwrite'): T[] {
  if (mode === 'overwrite') return incoming;
  const map = new Map(existing.map((item) => [item.id, item]));
  for (const item of incoming) {
    map.set(item.id, item);
  }
  return Array.from(map.values());
}

export async function importWorkspaceBackup(
  uid: string,
  payload: StudyFlowExportPayload,
  mode: 'merge' | 'overwrite'
): Promise<void> {
  const state = readState();
  const years = payload.academicYears
    .filter((y) => isSafeId(y.id))
    .map((y): AcademicYear => ({
      id: y.id,
      ownerId: uid,
      name: y.name,
      startDate: y.startDate || '',
      endDate: y.endDate || '',
    }));
  const semesters = payload.semesters
    .filter((s) => isSafeId(s.id))
    .map((s): Semester => ({
      id: s.id,
      ownerId: uid,
      academicYearId: s.academicYearId || '',
      academicYearName: s.academicYearName,
      termType: s.termType,
      name: s.name,
      startDate: s.startDate || '',
      endDate: s.endDate || '',
      isCurrent: Boolean(s.isCurrent),
    }));
  const courses = payload.courses
    .filter((c) => isSafeId(c.id) && isSafeId(c.semesterId))
    .map((c): Course => ({
      id: c.id,
      ownerId: uid,
      semesterId: c.semesterId,
      name: c.name,
      instructor: c.instructor || '',
      credits: c.credits ?? 3,
      notes: c.notes || '',
      passScore: c.passScore,
      color: sanitizeHexColor(c.color, '#2563EB'),
      icon: c.icon || '',
      tagId: c.tagId || '',
    }));
  const assessments = payload.assessments
    .filter((a) => isSafeId(a.id) && isSafeId(a.semesterId) && isSafeId(a.courseId))
    .map((a): Assessment => ({
      id: a.id,
      ownerId: uid,
      semesterId: a.semesterId,
      courseId: a.courseId,
      name: a.name,
      type: a.type,
      weight: a.weight,
      date: a.date || '',
      mode: a.mode,
      groupMembers: a.groupMembers || '',
      maxScore: a.maxScore,
      ...(a.actualScore !== undefined ? { actualScore: a.actualScore } : {}),
      ...(a.estimatedScore !== undefined ? { estimatedScore: a.estimatedScore } : {}),
      notes: a.notes || '',
    }));
  const tags = payload.tags
    .filter((t) => isSafeId(t.id))
    .map((t): Tag => ({
      id: t.id,
      ownerId: uid,
      name: t.name,
      color: sanitizeHexColor(t.color, '#64748B'),
      category: t.category,
      courseId: t.courseId || '',
      semesterId: t.semesterId || '',
    }));
  const tasks = payload.tasks
    .filter((t) => isSafeId(t.id))
    .map((t): Task => ({
      id: t.id,
      ownerId: uid,
      title: t.title,
      tagId: t.tagId || '',
      courseId: t.courseId || '',
      semesterId: t.semesterId || '',
      type: t.type,
      dueDate: t.dueDate || '',
      startTime: t.startTime || '',
      endTime: t.endTime || '',
      estimatedMinutes: t.estimatedMinutes ?? 0,
      priority: t.priority,
      status: t.status,
      notes: t.notes || '',
    }));
  const events = payload.events
    .filter((e) => isSafeId(e.id))
    .map((e): CalendarEvent => ({
      id: e.id,
      ownerId: uid,
      title: e.title,
      eventType: e.eventType,
      tagId: e.tagId || '',
      courseId: e.courseId || '',
      semesterId: e.semesterId || '',
      date: e.date || getTodayISO(),
      endDate: e.endDate || '',
      startTime: e.startTime || '',
      endTime: e.endTime || '',
      allDay: Boolean(e.allDay),
      location: e.location || '',
      notes: e.notes || '',
      googleEventId: e.googleEventId || '',
      googleCalendarId: e.googleCalendarId || '',
    }));
  const notes = payload.notes
    .filter((n) => isSafeId(n.id))
    .map((n): Note => ({
      id: n.id,
      ownerId: uid,
      title: n.title,
      content: n.content || '',
      chapter: n.chapter || '',
      tagId: n.tagId || '',
      courseId: n.courseId || '',
      semesterId: n.semesterId || '',
      reviewStatus: n.reviewStatus,
    }));
  const studySessions = payload.studySessions
    .filter((ss) => isSafeId(ss.id))
    .map((ss): StudySession => ({
      id: ss.id,
      ownerId: uid,
      courseId: ss.courseId || '',
      semesterId: ss.semesterId || '',
      tagId: ss.tagId || '',
      title: ss.title || '專注學習',
      date: ss.date || getTodayISO(),
      durationMinutes: ss.durationMinutes,
      notes: ss.notes || '',
    }));

  state.academicYears = upsertById(state.academicYears, years, mode);
  state.semesters = upsertById(state.semesters, semesters, mode);
  state.courses = upsertById(state.courses, courses, mode);
  state.assessments = upsertById(state.assessments, assessments, mode);
  state.tags = upsertById(state.tags, tags, mode);
  state.tasks = upsertById(state.tasks, tasks, mode);
  state.events = upsertById(state.events, events, mode);
  state.notes = upsertById(state.notes, notes, mode);
  state.studySessions = upsertById(state.studySessions, studySessions, mode);

  if (payload.profile) {
    state.profile = {
      ...state.profile,
      ...(payload.profile.displayName ? { displayName: payload.profile.displayName.slice(0, 100) } : {}),
      ...(payload.profile.defaultPassScore !== undefined ? { defaultPassScore: payload.profile.defaultPassScore } : {}),
      ...(payload.profile.badgeExcellentMin !== undefined ? { badgeExcellentMin: payload.profile.badgeExcellentMin } : {}),
      ...(payload.profile.badgeVeryGoodMin !== undefined ? { badgeVeryGoodMin: payload.profile.badgeVeryGoodMin } : {}),
      ...(payload.profile.badgePassMin !== undefined ? { badgePassMin: payload.profile.badgePassMin } : {}),
      ...(payload.profile.dateFormat ? { dateFormat: payload.profile.dateFormat } : {}),
      ...(payload.profile.timezone ? { timezone: payload.profile.timezone.slice(0, 64) } : {}),
    };
  }

  writeState(state);
}

export async function clearAllLocalData(): Promise<void> {
  const state = readState();
  for (const att of state.attachments) {
    if (att.storagePath?.startsWith('idb:')) {
      await deleteAttachmentBlob(att.id);
    }
  }
  const fresh = createEmptyState();
  writeState(fresh);
}

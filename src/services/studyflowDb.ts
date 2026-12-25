import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type FieldValue,
} from 'firebase/firestore';
import { getDownloadURL, ref as storageRef, uploadBytes, deleteObject } from 'firebase/storage';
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
import { isSafeId, sanitizeHexColor, validateAttachmentFile } from '../utils/security';
import { OperationType, db, handleFirestoreError, storage } from './firebase';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

// ---------- Profile ----------
export async function getOrCreateUserProfile(
  uid: string,
  defaults: { displayName: string; email?: string; photoURL?: string }
): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profile: Record<string, unknown> = stripUndefined({
      ownerId: uid,
      displayName: (defaults.displayName || '學習者').slice(0, 100),
      email: defaults.email?.slice(0, 200) || '',
      photoURL: defaults.photoURL?.slice(0, 500) || '',
      defaultPassScore: 60,
      badgeExcellentMin: DEFAULT_BADGE_THRESHOLDS.excellentMin,
      badgeVeryGoodMin: DEFAULT_BADGE_THRESHOLDS.veryGoodMin,
      badgePassMin: DEFAULT_BADGE_THRESHOLDS.passMin,
      dateFormat: 'YYYY/MM/DD',
      timezone: DEFAULT_TIMEZONE,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(ref, profile);

    // Seed the 4 default admin/personal tags once for brand-new accounts
    const defaultAdminTags: { name: string; color: string }[] = [
      { name: '行政', color: '#64748B' },
      { name: '學校事務', color: '#0891B2' },
      { name: '社團', color: '#7C3AED' },
      { name: '個人', color: '#16A34A' },
    ];
    const batch = writeBatch(db);
    for (const t of defaultAdminTags) {
      const id = generateId('tag');
      batch.set(doc(db, 'users', uid, 'tags', id), {
        id,
        ownerId: uid,
        name: t.name,
        color: t.color,
        category: 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    return (await getDoc(ref)).data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(uid: string, patch: Partial<UserProfile>): Promise<void> {
  const path = `users/${uid}`;
  try {
    const allowed: Record<string, unknown> = stripUndefined({
      displayName: patch.displayName?.slice(0, 100),
      email: patch.email?.slice(0, 200),
      photoURL: patch.photoURL?.slice(0, 500),
      defaultPassScore: patch.defaultPassScore,
      badgeExcellentMin: patch.badgeExcellentMin,
      badgeVeryGoodMin: patch.badgeVeryGoodMin,
      badgePassMin: patch.badgePassMin,
      dateFormat: patch.dateFormat,
      timezone: patch.timezone?.slice(0, 64),
      currentSemesterId: patch.currentSemesterId,
      googleCalendarId: patch.googleCalendarId,
      googleCalendarName: patch.googleCalendarName,
      lastCalendarSyncAt: patch.lastCalendarSyncAt,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', uid), allowed);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------- Bulk Initial Load ----------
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

export async function loadAllWorkspaceData(uid: string): Promise<LoadedWorkspaceData> {
  const basePath = `users/${uid}`;
  try {
    const [yearsSnap, semSnap, tagSnap, taskSnap, eventSnap, noteSnap, sessionSnap, attachSnap] =
      await Promise.all([
        getDocs(query(collection(db, basePath, 'academicYears'), limit(100))),
        getDocs(query(collection(db, basePath, 'semesters'), limit(100))),
        getDocs(query(collection(db, basePath, 'tags'), limit(200))),
        getDocs(query(collection(db, basePath, 'tasks'), limit(500))),
        getDocs(query(collection(db, basePath, 'events'), limit(500))),
        getDocs(query(collection(db, basePath, 'notes'), limit(500))),
        getDocs(query(collection(db, basePath, 'studySessions'), limit(500))),
        getDocs(query(collection(db, basePath, 'attachments'), limit(300))),
      ]);

    const semesters = semSnap.docs.map((d) => d.data() as Semester);

    // Load courses & assessments across semesters (bounded)
    const courseArrays = await Promise.all(
      semesters.map((s) =>
        getDocs(query(collection(db, basePath, 'semesters', s.id, 'courses'), limit(100))).then((snap) =>
          snap.docs.map((d) => d.data() as Course)
        )
      )
    );
    const courses = courseArrays.flat();

    const assessmentArrays = await Promise.all(
      courses.map((c) =>
        getDocs(
          query(
            collection(db, basePath, 'semesters', c.semesterId, 'courses', c.id, 'assessments'),
            limit(100)
          )
        ).then((snap) => snap.docs.map((d) => d.data() as Assessment))
      )
    );
    const assessments = assessmentArrays.flat();

    return {
      academicYears: yearsSnap.docs.map((d) => d.data() as AcademicYear),
      semesters: semesters.sort((a, b) => (b.startDate || '').localeCompare(a.startDate || '')),
      courses,
      assessments,
      tags: tagSnap.docs.map((d) => d.data() as Tag),
      tasks: taskSnap.docs.map((d) => d.data() as Task),
      events: eventSnap.docs.map((d) => d.data() as CalendarEvent),
      notes: noteSnap.docs.map((d) => d.data() as Note),
      studySessions: sessionSnap.docs
        .map((d) => d.data() as StudySession)
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
      attachments: attachSnap.docs.map((d) => d.data() as Attachment),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, basePath);
  }
}

// ---------- Semester Wizard Atomic Creation ----------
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

export async function createSemesterBundle(
  uid: string,
  semesterInput: Omit<Semester, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  courseDrafts: WizardCourseDraft[],
  existingSemesters: Semester[]
): Promise<{
  semester: Semester;
  courses: Course[];
  assessments: Assessment[];
  newTags: Tag[];
  academicYear?: AcademicYear;
}> {
  const path = `users/${uid}/semesters`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    const semId = generateId('sem');

    // Create academic year entry if new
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
      batch.set(doc(db, 'users', uid, 'academicYears', yearId), {
        ...academicYear,
        createdAt: now,
        updatedAt: now,
      });
    }

    // Unset previous current semesters if this one is current
    if (semesterInput.isCurrent) {
      for (const s of existingSemesters) {
        if (s.isCurrent) {
          batch.update(doc(db, 'users', uid, 'semesters', s.id), {
            isCurrent: false,
            updatedAt: now,
          });
        }
      }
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

    batch.set(doc(db, 'users', uid, 'semesters', semId), {
      ...semester,
      createdAt: now,
      updatedAt: now,
    });

    if (semester.isCurrent) {
      batch.update(doc(db, 'users', uid), {
        currentSemesterId: semId,
        updatedAt: now,
      });
    }

    const courses: Course[] = [];
    const assessments: Assessment[] = [];
    const newTags: Tag[] = [];

    for (const draft of courseDrafts) {
      const courseId = generateId('crs');
      const tagId = generateId('tag');
      const courseColor = draft.color || '#2563EB';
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
      batch.set(doc(db, 'users', uid, 'tags', tagId), {
        ...tag,
        createdAt: now,
        updatedAt: now,
      });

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
      batch.set(doc(db, 'users', uid, 'semesters', semId, 'courses', courseId), {
        ...stripUndefined(course as unknown as Record<string, unknown>),
        createdAt: now,
        updatedAt: now,
      });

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
        batch.set(
          doc(db, 'users', uid, 'semesters', semId, 'courses', courseId, 'assessments', aId),
          {
            ...stripUndefined(assessment as unknown as Record<string, unknown>),
            createdAt: now,
            updatedAt: now,
          }
        );
      }
    }

    await batch.commit();
    return { semester, courses, assessments, newTags, academicYear };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateSemesterRecord(
  uid: string,
  semesterId: string,
  patch: Partial<Semester>,
  allSemesters: Semester[]
): Promise<void> {
  const path = `users/${uid}/semesters/${semesterId}`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    if (patch.isCurrent) {
      for (const s of allSemesters) {
        if (s.id !== semesterId && s.isCurrent) {
          batch.update(doc(db, 'users', uid, 'semesters', s.id), {
            isCurrent: false,
            updatedAt: now,
          });
        }
      }
      batch.update(doc(db, 'users', uid), {
        currentSemesterId: semesterId,
        updatedAt: now,
      });
    }
    batch.update(doc(db, 'users', uid, 'semesters', semesterId), {
      ...stripUndefined({
        academicYearId: patch.academicYearId,
        academicYearName: patch.academicYearName?.slice(0, 80),
        termType: patch.termType,
        name: patch.name?.slice(0, 120),
        startDate: patch.startDate,
        endDate: patch.endDate,
        isCurrent: patch.isCurrent,
      }),
      updatedAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSemesterDeep(
  uid: string,
  semesterId: string,
  courses: Course[],
  assessments: Assessment[],
  tags: Tag[]
): Promise<void> {
  const path = `users/${uid}/semesters/${semesterId}`;
  try {
    const batch = writeBatch(db);
    const semCourses = courses.filter((c) => c.semesterId === semesterId);
    for (const c of semCourses) {
      const cAssessments = assessments.filter((a) => a.courseId === c.id);
      for (const a of cAssessments) {
        batch.delete(
          doc(db, 'users', uid, 'semesters', semesterId, 'courses', c.id, 'assessments', a.id)
        );
      }
      batch.delete(doc(db, 'users', uid, 'semesters', semesterId, 'courses', c.id));
    }
    for (const t of tags.filter((t) => t.semesterId === semesterId && t.category === 'course')) {
      batch.delete(doc(db, 'users', uid, 'tags', t.id));
    }
    batch.delete(doc(db, 'users', uid, 'semesters', semesterId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Courses ----------
export async function createCourseWithTag(
  uid: string,
  semesterId: string,
  input: Omit<Course, 'id' | 'ownerId' | 'semesterId' | 'tagId' | 'createdAt' | 'updatedAt'>
): Promise<{ course: Course; tag: Tag }> {
  const courseId = generateId('crs');
  const tagId = generateId('tag');
  const path = `users/${uid}/semesters/${semesterId}/courses/${courseId}`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    const course: Course = {
      id: courseId,
      ownerId: uid,
      semesterId,
      name: input.name.trim().slice(0, 120),
      instructor: input.instructor?.trim().slice(0, 100) || '',
      credits: typeof input.credits === 'number' && !Number.isNaN(input.credits) ? input.credits : 3,
      notes: input.notes?.trim().slice(0, 2000) || '',
      passScore: typeof input.passScore === 'number' ? input.passScore : 60,
      color: input.color || '#2563EB',
      tagId,
    };
    const tag: Tag = {
      id: tagId,
      ownerId: uid,
      name: course.name.slice(0, 60),
      color: course.color,
      category: 'course',
      courseId,
      semesterId,
    };
    batch.set(doc(db, 'users', uid, 'semesters', semesterId, 'courses', courseId), {
      ...stripUndefined(course as unknown as Record<string, unknown>),
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'users', uid, 'tags', tagId), {
      ...tag,
      createdAt: now,
      updatedAt: now,
    });
    await batch.commit();
    return { course, tag };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCourseAndTag(
  uid: string,
  course: Course,
  patch: Partial<Course>
): Promise<void> {
  const path = `users/${uid}/semesters/${course.semesterId}/courses/${course.id}`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    batch.update(doc(db, 'users', uid, 'semesters', course.semesterId, 'courses', course.id), {
      ...stripUndefined({
        name: patch.name?.trim().slice(0, 120),
        instructor: patch.instructor?.trim().slice(0, 100),
        credits: patch.credits,
        notes: patch.notes?.trim().slice(0, 2000),
        passScore: patch.passScore,
        color: patch.color,
      }),
      updatedAt: now,
    });
    // Sync linked course tag name & color automatically
    if (course.tagId && (patch.name !== undefined || patch.color !== undefined)) {
      batch.update(doc(db, 'users', uid, 'tags', course.tagId), {
        ...stripUndefined({
          name: patch.name?.trim().slice(0, 60),
          color: patch.color,
        }),
        updatedAt: now,
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCourseWithLinks(
  uid: string,
  course: Course,
  assessments: Assessment[],
  tasks: Task[],
  notes: Note[],
  events: CalendarEvent[]
): Promise<void> {
  const path = `users/${uid}/semesters/${course.semesterId}/courses/${course.id}`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    for (const a of assessments.filter((x) => x.courseId === course.id)) {
      batch.delete(
        doc(db, 'users', uid, 'semesters', course.semesterId, 'courses', course.id, 'assessments', a.id)
      );
    }
    if (course.tagId) {
      batch.delete(doc(db, 'users', uid, 'tags', course.tagId));
    }
    // Detach links cleanly on tasks, notes, events so no orphaned references remain
    for (const t of tasks.filter((x) => x.courseId === course.id || (course.tagId && x.tagId === course.tagId))) {
      batch.update(doc(db, 'users', uid, 'tasks', t.id), {
        courseId: '',
        tagId: t.tagId === course.tagId ? '' : t.tagId || '',
        updatedAt: now,
      });
    }
    for (const n of notes.filter((x) => x.courseId === course.id || (course.tagId && x.tagId === course.tagId))) {
      batch.update(doc(db, 'users', uid, 'notes', n.id), {
        courseId: '',
        tagId: n.tagId === course.tagId ? '' : n.tagId || '',
        updatedAt: now,
      });
    }
    for (const e of events.filter((x) => x.courseId === course.id || (course.tagId && x.tagId === course.tagId))) {
      batch.update(doc(db, 'users', uid, 'events', e.id), {
        courseId: '',
        tagId: e.tagId === course.tagId ? '' : e.tagId || '',
        updatedAt: now,
      });
    }
    batch.delete(doc(db, 'users', uid, 'semesters', course.semesterId, 'courses', course.id));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Assessments ----------
export async function createAssessment(
  uid: string,
  semesterId: string,
  courseId: string,
  input: Omit<Assessment, 'id' | 'ownerId' | 'semesterId' | 'courseId' | 'createdAt' | 'updatedAt'>
): Promise<Assessment> {
  const id = generateId('asm');
  const path = `users/${uid}/semesters/${semesterId}/courses/${courseId}/assessments/${id}`;
  try {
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
    await setDoc(doc(db, 'users', uid, 'semesters', semesterId, 'courses', courseId, 'assessments', id), {
      ...stripUndefined(assessment as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return assessment;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAssessment(
  uid: string,
  semesterId: string,
  courseId: string,
  assessmentId: string,
  patch: Partial<Assessment> & { clearActualScore?: boolean; clearEstimatedScore?: boolean }
): Promise<void> {
  const path = `users/${uid}/semesters/${semesterId}/courses/${courseId}/assessments/${assessmentId}`;
  try {
    const payload: Record<string, unknown | FieldValue> = stripUndefined({
      name: patch.name?.trim().slice(0, 120),
      type: patch.type,
      weight: patch.weight,
      date: patch.date,
      mode: patch.mode,
      groupMembers: patch.groupMembers?.trim().slice(0, 300),
      maxScore: patch.maxScore,
      notes: patch.notes?.trim().slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
    if (patch.clearActualScore) {
      payload.actualScore = deleteField();
    } else if (typeof patch.actualScore === 'number' && Number.isFinite(patch.actualScore)) {
      payload.actualScore = patch.actualScore;
    }
    if (patch.clearEstimatedScore) {
      payload.estimatedScore = deleteField();
    } else if (typeof patch.estimatedScore === 'number' && Number.isFinite(patch.estimatedScore)) {
      payload.estimatedScore = patch.estimatedScore;
    }
    await updateDoc(
      doc(db, 'users', uid, 'semesters', semesterId, 'courses', courseId, 'assessments', assessmentId),
      payload
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAssessment(
  uid: string,
  semesterId: string,
  courseId: string,
  assessmentId: string
): Promise<void> {
  const path = `users/${uid}/semesters/${semesterId}/courses/${courseId}/assessments/${assessmentId}`;
  try {
    await deleteDoc(
      doc(db, 'users', uid, 'semesters', semesterId, 'courses', courseId, 'assessments', assessmentId)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Tags ----------
export async function createTag(
  uid: string,
  input: Omit<Tag, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<Tag> {
  const id = generateId('tag');
  const path = `users/${uid}/tags/${id}`;
  try {
    const tag: Tag = {
      id,
      ownerId: uid,
      name: input.name.trim().slice(0, 60),
      color: input.color || '#64748B',
      category: input.category,
      courseId: input.courseId || '',
      semesterId: input.semesterId || '',
    };
    await setDoc(doc(db, 'users', uid, 'tags', id), {
      ...stripUndefined(tag as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return tag;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTag(uid: string, tagId: string, patch: Partial<Tag>): Promise<void> {
  const path = `users/${uid}/tags/${tagId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tags', tagId), {
      ...stripUndefined({
        name: patch.name?.trim().slice(0, 60),
        color: patch.color,
        category: patch.category,
        courseId: patch.courseId,
        semesterId: patch.semesterId,
      }),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTag(
  uid: string,
  tagId: string,
  tasks: Task[],
  notes: Note[],
  events: CalendarEvent[]
): Promise<void> {
  const path = `users/${uid}/tags/${tagId}`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    for (const t of tasks.filter((x) => x.tagId === tagId)) {
      batch.update(doc(db, 'users', uid, 'tasks', t.id), { tagId: '', updatedAt: now });
    }
    for (const n of notes.filter((x) => x.tagId === tagId)) {
      batch.update(doc(db, 'users', uid, 'notes', n.id), { tagId: '', updatedAt: now });
    }
    for (const e of events.filter((x) => x.tagId === tagId)) {
      batch.update(doc(db, 'users', uid, 'events', e.id), { tagId: '', updatedAt: now });
    }
    batch.delete(doc(db, 'users', uid, 'tags', tagId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Tasks ----------
export async function createTask(
  uid: string,
  input: Omit<Task, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<Task> {
  const id = generateId('tsk');
  const path = `users/${uid}/tasks/${id}`;
  try {
    const task: Task = {
      id,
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
    await setDoc(doc(db, 'users', uid, 'tasks', id), {
      ...stripUndefined(task as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return task;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTask(uid: string, taskId: string, patch: Partial<Task>): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      ...stripUndefined({
        title: patch.title?.trim().slice(0, 160),
        tagId: patch.tagId,
        courseId: patch.courseId,
        semesterId: patch.semesterId,
        type: patch.type,
        dueDate: patch.dueDate,
        startTime: patch.startTime,
        endTime: patch.endTime,
        estimatedMinutes: patch.estimatedMinutes,
        priority: patch.priority,
        status: patch.status,
        notes: patch.notes?.trim().slice(0, 2000),
      }),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTask(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Calendar Events ----------
export async function createEvent(
  uid: string,
  input: Omit<CalendarEvent, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<CalendarEvent> {
  const id = generateId('evt');
  const path = `users/${uid}/events/${id}`;
  try {
    const event: CalendarEvent = {
      id,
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
    await setDoc(doc(db, 'users', uid, 'events', id), {
      ...stripUndefined(event as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return event;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEvent(
  uid: string,
  eventId: string,
  patch: Partial<CalendarEvent>
): Promise<void> {
  const path = `users/${uid}/events/${eventId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'events', eventId), {
      ...stripUndefined({
        title: patch.title?.trim().slice(0, 160),
        eventType: patch.eventType,
        tagId: patch.tagId,
        courseId: patch.courseId,
        semesterId: patch.semesterId,
        date: patch.date,
        endDate: patch.endDate,
        startTime: patch.startTime,
        endTime: patch.endTime,
        allDay: patch.allDay,
        location: patch.location?.trim().slice(0, 200),
        notes: patch.notes?.trim().slice(0, 2000),
        googleEventId: patch.googleEventId,
        googleCalendarId: patch.googleCalendarId,
      }),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEvent(uid: string, eventId: string): Promise<void> {
  const path = `users/${uid}/events/${eventId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'events', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Notes ----------
export async function createNote(
  uid: string,
  input: Omit<Note, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<Note> {
  const id = generateId('note');
  const path = `users/${uid}/notes/${id}`;
  try {
    const note: Note = {
      id,
      ownerId: uid,
      title: input.title.trim().slice(0, 160),
      content: (input.content || '').slice(0, 50000),
      chapter: input.chapter?.trim().slice(0, 100) || '',
      tagId: input.tagId || '',
      courseId: input.courseId || '',
      semesterId: input.semesterId || '',
      reviewStatus: input.reviewStatus || 'not_started',
    };
    await setDoc(doc(db, 'users', uid, 'notes', id), {
      ...stripUndefined(note as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return note;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateNote(uid: string, noteId: string, patch: Partial<Note>): Promise<void> {
  const path = `users/${uid}/notes/${noteId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notes', noteId), {
      ...stripUndefined({
        title: patch.title?.trim().slice(0, 160),
        content: patch.content !== undefined ? patch.content.slice(0, 50000) : undefined,
        chapter: patch.chapter?.trim().slice(0, 100),
        tagId: patch.tagId,
        courseId: patch.courseId,
        semesterId: patch.semesterId,
        reviewStatus: patch.reviewStatus,
      }),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNote(uid: string, noteId: string): Promise<void> {
  const path = `users/${uid}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Study Sessions ----------
export async function createStudySession(
  uid: string,
  input: Omit<StudySession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<StudySession> {
  const id = generateId('ses');
  const path = `users/${uid}/studySessions/${id}`;
  try {
    const session: StudySession = {
      id,
      ownerId: uid,
      courseId: input.courseId || '',
      semesterId: input.semesterId || '',
      tagId: input.tagId || '',
      title: input.title?.trim().slice(0, 120) || '專注學習',
      date: input.date || getTodayISO(),
      durationMinutes: Math.max(1, Math.min(1440, Math.round(input.durationMinutes))),
      notes: input.notes?.trim().slice(0, 1000) || '',
    };
    await setDoc(doc(db, 'users', uid, 'studySessions', id), {
      ...stripUndefined(session as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return session;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudySession(
  uid: string,
  sessionId: string,
  patch: Partial<StudySession>
): Promise<void> {
  const path = `users/${uid}/studySessions/${sessionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'studySessions', sessionId), {
      ...stripUndefined({
        courseId: patch.courseId,
        semesterId: patch.semesterId,
        tagId: patch.tagId,
        title: patch.title?.trim().slice(0, 120),
        date: patch.date,
        durationMinutes:
          patch.durationMinutes !== undefined
            ? Math.max(1, Math.min(1440, Math.round(patch.durationMinutes)))
            : undefined,
        notes: patch.notes?.trim().slice(0, 1000),
      }),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudySession(uid: string, sessionId: string): Promise<void> {
  const path = `users/${uid}/studySessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studySessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Attachments ----------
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
  const sPath = `users/${uid}/attachments/${id}_${check.safeName}`;
  const path = `users/${uid}/attachments/${id}`;
  try {
    const fileRef = storageRef(storage, sPath);
    await uploadBytes(fileRef, file, { contentType: check.safeMime });
    const downloadURL = await getDownloadURL(fileRef);

    const attachment: Attachment = {
      id,
      ownerId: uid,
      noteId: meta.noteId && isSafeId(meta.noteId) ? meta.noteId : '',
      courseId: meta.courseId && isSafeId(meta.courseId) ? meta.courseId : '',
      fileName: check.safeName.slice(0, 255),
      fileType: check.safeMime.slice(0, 120),
      fileSize: file.size,
      storagePath: sPath,
      downloadURL,
    };
    await setDoc(doc(db, 'users', uid, 'attachments', id), {
      ...attachment,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return attachment;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAttachmentRecord(uid: string, att: Attachment): Promise<void> {
  const path = `users/${uid}/attachments/${att.id}`;
  try {
    if (att.storagePath) {
      await deleteObject(storageRef(storage, att.storagePath)).catch(() => undefined);
    }
    await deleteDoc(doc(db, 'users', uid, 'attachments', att.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Explicit One-Time Sample Data Seeder (User-Triggered Only) ----------
export async function seedExampleSemester(
  uid: string,
  existingSemesters: Semester[]
): Promise<{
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
    ],
    existingSemesters
  );

  const lingCourse = bundle.courses[0];
  const tasks: Task[] = [];
  const t1 = await createTask(uid, {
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
  });
  tasks.push(t1);

  const events: CalendarEvent[] = [];
  events.push(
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
    })
  );

  const notes: Note[] = [];
  notes.push(
    await createNote(uid, {
      title: 'Ch.4 構詞學重點',
      content: '自由詞素與約束詞素分類整理。\n\n衍生詞綴（derivational）會改變詞性或核心語意；屈折詞綴（inflectional）僅標記文法功能。',
      chapter: 'Ch.4',
      tagId: lingCourse.tagId,
      courseId: lingCourse.id,
      semesterId: bundle.semester.id,
      reviewStatus: 'reviewing',
    })
  );

  const sessions: StudySession[] = [];
  sessions.push(
    await createStudySession(uid, {
      courseId: lingCourse.id,
      semesterId: bundle.semester.id,
      tagId: lingCourse.tagId,
      title: '語言學考前複習',
      date: today,
      durationMinutes: 90,
      notes: '完成第三章習題。',
    })
  );

  return { ...bundle, tasks, events, notes, sessions };
}

// ---------- Backup Import ----------
export async function importWorkspaceBackup(
  uid: string,
  payload: StudyFlowExportPayload,
  mode: 'merge' | 'overwrite',
  currentData: LoadedWorkspaceData
): Promise<void> {
  const path = `users/${uid}`;
  try {
    // If overwrite, clear existing items in safe 400-op batches first
    if (mode === 'overwrite') {
      const delPaths: string[][] = [];
      for (const a of currentData.assessments) {
        delPaths.push(['users', uid, 'semesters', a.semesterId, 'courses', a.courseId, 'assessments', a.id]);
      }
      for (const c of currentData.courses) {
        delPaths.push(['users', uid, 'semesters', c.semesterId, 'courses', c.id]);
      }
      for (const s of currentData.semesters) delPaths.push(['users', uid, 'semesters', s.id]);
      for (const y of currentData.academicYears) delPaths.push(['users', uid, 'academicYears', y.id]);
      for (const t of currentData.tags) delPaths.push(['users', uid, 'tags', t.id]);
      for (const t of currentData.tasks) delPaths.push(['users', uid, 'tasks', t.id]);
      for (const e of currentData.events) delPaths.push(['users', uid, 'events', e.id]);
      for (const n of currentData.notes) delPaths.push(['users', uid, 'notes', n.id]);
      for (const ss of currentData.studySessions) delPaths.push(['users', uid, 'studySessions', ss.id]);

      for (let i = 0; i < delPaths.length; i += 400) {
        const batchDel = writeBatch(db);
        for (const p of delPaths.slice(i, i + 400)) {
          batchDel.delete(doc(db, ...(p as [string, ...string[]])));
        }
        await batchDel.commit();
      }
    }

    const now = serverTimestamp();
    const ops: { path: string[]; data: Record<string, unknown> }[] = [];

    for (const y of payload.academicYears) {
      if (!isSafeId(y.id)) continue;
      ops.push({
        path: ['users', uid, 'academicYears', y.id],
        data: { id: y.id, ownerId: uid, name: y.name, startDate: y.startDate || '', endDate: y.endDate || '' },
      });
    }
    for (const s of payload.semesters) {
      if (!isSafeId(s.id)) continue;
      ops.push({
        path: ['users', uid, 'semesters', s.id],
        data: {
          id: s.id,
          ownerId: uid,
          academicYearId: s.academicYearId || '',
          academicYearName: s.academicYearName,
          termType: s.termType,
          name: s.name,
          startDate: s.startDate || '',
          endDate: s.endDate || '',
          isCurrent: Boolean(s.isCurrent),
        },
      });
    }
    for (const c of payload.courses) {
      if (!isSafeId(c.id) || !isSafeId(c.semesterId)) continue;
      ops.push({
        path: ['users', uid, 'semesters', c.semesterId, 'courses', c.id],
        data: {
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
        },
      });
    }
    for (const a of payload.assessments) {
      if (!isSafeId(a.id) || !isSafeId(a.semesterId) || !isSafeId(a.courseId)) continue;
      ops.push({
        path: ['users', uid, 'semesters', a.semesterId, 'courses', a.courseId, 'assessments', a.id],
        data: stripUndefined({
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
          actualScore: a.actualScore,
          estimatedScore: a.estimatedScore,
          notes: a.notes || '',
        }),
      });
    }
    for (const t of payload.tags) {
      if (!isSafeId(t.id)) continue;
      ops.push({
        path: ['users', uid, 'tags', t.id],
        data: {
          id: t.id,
          ownerId: uid,
          name: t.name,
          color: sanitizeHexColor(t.color, '#64748B'),
          category: t.category,
          courseId: t.courseId || '',
          semesterId: t.semesterId || '',
        },
      });
    }
    for (const t of payload.tasks) {
      if (!isSafeId(t.id)) continue;
      ops.push({
        path: ['users', uid, 'tasks', t.id],
        data: {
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
        },
      });
    }
    for (const e of payload.events) {
      if (!isSafeId(e.id)) continue;
      ops.push({
        path: ['users', uid, 'events', e.id],
        data: {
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
        },
      });
    }
    for (const n of payload.notes) {
      if (!isSafeId(n.id)) continue;
      ops.push({
        path: ['users', uid, 'notes', n.id],
        data: {
          id: n.id,
          ownerId: uid,
          title: n.title,
          content: n.content || '',
          chapter: n.chapter || '',
          tagId: n.tagId || '',
          courseId: n.courseId || '',
          semesterId: n.semesterId || '',
          reviewStatus: n.reviewStatus,
        },
      });
    }
    for (const ss of payload.studySessions) {
      if (!isSafeId(ss.id)) continue;
      ops.push({
        path: ['users', uid, 'studySessions', ss.id],
        data: {
          id: ss.id,
          ownerId: uid,
          courseId: ss.courseId || '',
          semesterId: ss.semesterId || '',
          tagId: ss.tagId || '',
          title: ss.title || '專注學習',
          date: ss.date || getTodayISO(),
          durationMinutes: ss.durationMinutes,
          notes: ss.notes || '',
        },
      });
    }

    // Commit in chunks of 400 (Firestore batch limit is 500)
    for (let i = 0; i < ops.length; i += 400) {
      const chunk = ops.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const op of chunk) {
        const clean = stripUndefined({ ...op.data, createdAt: now, updatedAt: now });
        const docRef = doc(db, ...(op.path as [string, ...string[]]));
        batch.set(docRef, clean);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

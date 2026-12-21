import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from 'firebase/auth';
import {
  DEFAULT_BADGE_THRESHOLDS,
  type AcademicYear,
  type Assessment,
  type Attachment,
  type BadgeThresholds,
  type CalendarEvent,
  type Course,
  type Note,
  type PageId,
  type Semester,
  type StudySession,
  type Tag,
  type Task,
  type UserProfile,
} from '../types/studyflow';
import {
  authorizeGoogleCalendar,
  getCalendarAccessToken,
  getFriendlyErrorMessage,
  isAuthPopupInFlight,
  logoutGoogle,
  signInWithGoogle,
  subscribeAuthState,
} from '../services/firebase';
import {
  CalendarAuthError,
  deleteGoogleCalendarEvent,
  listGoogleCalendars,
  upsertGoogleCalendarEvent,
  type GoogleCalendarItem,
} from '../services/googleCalendar';
import {
  createAssessment as dbCreateAssessment,
  createCourseWithTag as dbCreateCourseWithTag,
  createEvent as dbCreateEvent,
  createNote as dbCreateNote,
  createSemesterBundle as dbCreateSemesterBundle,
  createStudySession as dbCreateStudySession,
  createTag as dbCreateTag,
  createTask as dbCreateTask,
  deleteAssessment as dbDeleteAssessment,
  deleteAttachmentRecord as dbDeleteAttachment,
  deleteCourseWithLinks as dbDeleteCourseWithLinks,
  deleteEvent as dbDeleteEvent,
  deleteNote as dbDeleteNote,
  deleteSemesterDeep as dbDeleteSemesterDeep,
  deleteStudySession as dbDeleteStudySession,
  deleteTag as dbDeleteTag,
  deleteTask as dbDeleteTask,
  getOrCreateUserProfile,
  importWorkspaceBackup as dbImportBackup,
  loadAllWorkspaceData,
  seedExampleSemester as dbSeedExampleSemester,
  updateAssessment as dbUpdateAssessment,
  updateCourseAndTag as dbUpdateCourseAndTag,
  updateEvent as dbUpdateEvent,
  updateNote as dbUpdateNote,
  updateSemesterRecord as dbUpdateSemester,
  updateStudySession as dbUpdateStudySession,
  updateTag as dbUpdateTag,
  updateTask as dbUpdateTask,
  updateUserProfile as dbUpdateProfile,
  uploadAttachment as dbUploadAttachment,
  type WizardCourseDraft,
} from '../services/studyflowDb';
import type { StudyFlowExportPayload } from '../utils/backup';
import { generateId } from '../utils/date';
import {
  ConfirmModal,
  PassCelebrationModal,
  ToastHost,
  type ConfirmState,
  type PassCelebrationState,
  type ToastMessage,
} from '../components/SharedUI';
import { calculateCourseGrades } from '../utils/grades';

interface StudyFlowContextValue {
  // Auth
  user: User | null;
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;

  // Loading & Error
  loadingData: boolean;
  dataError: string | null;
  refreshData: () => Promise<void>;

  // Navigation
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  selectedCourseId: string | null;
  openCourseDetail: (courseId: string) => void;

  // Data
  profile: UserProfile | null;
  academicYears: AcademicYear[];
  semesters: Semester[];
  currentSemesterId: string | null;
  currentSemester: Semester | null;
  setCurrentSemesterId: (id: string) => void;
  courses: Course[];
  currentSemesterCourses: Course[];
  assessments: Assessment[];
  tags: Tag[];
  tasks: Task[];
  events: CalendarEvent[];
  notes: Note[];
  studySessions: StudySession[];
  attachments: Attachment[];
  badgeThresholds: BadgeThresholds;

  // Helpers
  getCourseById: (id?: string) => Course | undefined;
  getTagById: (id?: string) => Tag | undefined;
  getAssessmentsForCourse: (courseId: string) => Assessment[];
  getAvailableTagsForCurrentSemester: () => Tag[];

  // Modals / Global UI
  wizardOpen: boolean;
  setWizardOpen: (open: boolean) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
  confirmAction: (state: ConfirmState) => void;

  // Profile
  saveProfile: (patch: Partial<UserProfile>) => Promise<void>;

  // Semesters
  createSemester: (
    semesterInput: Omit<Semester, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    courseDrafts: WizardCourseDraft[]
  ) => Promise<void>;
  updateSemester: (semesterId: string, patch: Partial<Semester>) => Promise<void>;
  removeSemester: (semesterId: string) => Promise<void>;
  copySemester: (sourceSemester: Semester, newName: string, academicYearName: string, startDate: string, endDate: string, setCurrent: boolean) => Promise<void>;
  loadSampleData: () => Promise<void>;

  // Courses
  addCourse: (
    semesterId: string,
    input: Omit<Course, 'id' | 'ownerId' | 'semesterId' | 'tagId' | 'createdAt' | 'updatedAt'>
  ) => Promise<Course | null>;
  editCourse: (course: Course, patch: Partial<Course>) => Promise<void>;
  removeCourse: (course: Course) => Promise<void>;

  // Assessments
  addAssessment: (
    semesterId: string,
    courseId: string,
    input: Omit<Assessment, 'id' | 'ownerId' | 'semesterId' | 'courseId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  editAssessment: (
    semesterId: string,
    courseId: string,
    assessmentId: string,
    patch: Partial<Assessment> & { clearActualScore?: boolean; clearEstimatedScore?: boolean }
  ) => Promise<void>;
  removeAssessment: (semesterId: string, courseId: string, assessmentId: string) => Promise<void>;

  // Tags
  addTag: (input: Omit<Tag, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<Tag | null>;
  editTag: (tagId: string, patch: Partial<Tag>) => Promise<void>;
  removeTag: (tagId: string) => Promise<void>;

  // Tasks
  addTask: (input: Omit<Task, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  editTask: (taskId: string, patch: Partial<Task>) => Promise<void>;
  removeTask: (taskId: string) => Promise<void>;

  // Events
  addEvent: (input: Omit<CalendarEvent, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<CalendarEvent | null>;
  editEvent: (eventId: string, patch: Partial<CalendarEvent>) => Promise<void>;
  removeEvent: (eventId: string) => Promise<void>;

  // Notes & Attachments
  addNote: (input: Omit<Note, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  editNote: (noteId: string, patch: Partial<Note>) => Promise<void>;
  removeNote: (noteId: string) => Promise<void>;
  uploadHandout: (file: File, meta: { noteId?: string; courseId?: string }) => Promise<void>;
  removeAttachment: (att: Attachment) => Promise<void>;

  // Study Sessions
  addStudySession: (input: Omit<StudySession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  editStudySession: (sessionId: string, patch: Partial<StudySession>) => Promise<void>;
  removeStudySession: (sessionId: string) => Promise<void>;

  // Backup
  buildExportPayload: () => StudyFlowExportPayload;
  importBackup: (payload: StudyFlowExportPayload, mode: 'merge' | 'overwrite') => Promise<void>;

  // Google Calendar Sync
  calendarConnected: boolean;
  googleCalendars: GoogleCalendarItem[];
  calendarSyncing: boolean;
  connectGoogleCalendar: () => Promise<void>;
  selectGoogleCalendar: (calId: string, calName: string) => Promise<void>;
  syncAllEventsToGoogle: () => Promise<void>;
}

const StudyFlowContext = createContext<StudyFlowContextValue | null>(null);

export function StudyFlowProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [currentSemesterId, setCurrentSemesterIdState] = useState<string | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [studySessions, setStudySessions] = useState<StudySession[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [passCelebration, setPassCelebration] = useState<PassCelebrationState | null>(null);

  const [calendarConnected, setCalendarConnected] = useState(false);
  const [googleCalendars, setGoogleCalendars] = useState<GoogleCalendarItem[]>([]);
  const [calendarSyncing, setCalendarSyncing] = useState(false);

  const notify = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const confirmAction = useCallback((state: ConfirmState) => {
    setConfirmState({
      ...state,
      onConfirm: async () => {
        setConfirmBusy(true);
        try {
          await state.onConfirm();
          setConfirmState(null);
        } finally {
          setConfirmBusy(false);
        }
      },
    });
  }, []);

  const loadWorkspaceForUser = useCallback(async (u: User) => {
    setLoadingData(true);
    setDataError(null);
    try {
      const prof = await getOrCreateUserProfile(u.uid, {
        displayName: u.displayName || '學習者',
        email: u.email || '',
        photoURL: u.photoURL || '',
      });
      const data = await loadAllWorkspaceData(u.uid);
      setProfile(prof);
      setAcademicYears(data.academicYears);
      setSemesters(data.semesters);
      setCourses(data.courses);
      setAssessments(data.assessments);
      setTags(data.tags);
      setTasks(data.tasks);
      setEvents(data.events);
      setNotes(data.notes);
      setStudySessions(data.studySessions);
      setAttachments(data.attachments);

      // Select current semester
      const preferred =
        data.semesters.find((s) => s.id === prof.currentSemesterId) ||
        data.semesters.find((s) => s.isCurrent) ||
        data.semesters[0] ||
        null;
      setCurrentSemesterIdState(preferred?.id ?? null);
    } catch (error) {
      setDataError(getFriendlyErrorMessage(error));
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const unsub = subscribeAuthState((u) => {
      if (isAuthPopupInFlight()) return;
      setUser(u);
      setAuthReady(true);
      setCalendarConnected(Boolean(getCalendarAccessToken()));
      if (u) {
        void loadWorkspaceForUser(u);
      } else {
        setProfile(null);
        setAcademicYears([]);
        setSemesters([]);
        setCourses([]);
        setAssessments([]);
        setTags([]);
        setTasks([]);
        setEvents([]);
        setNotes([]);
        setStudySessions([]);
        setAttachments([]);
        setCurrentSemesterIdState(null);
        setGoogleCalendars([]);
      }
    });
    return unsub;
  }, [loadWorkspaceForUser]);

  const signIn = useCallback(async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const { user: signedInUser, calendarToken } = await signInWithGoogle(true);
      setUser(signedInUser);
      setAuthReady(true);
      setCalendarConnected(Boolean(calendarToken));
      await loadWorkspaceForUser(signedInUser);
      if (calendarToken) {
        listGoogleCalendars(calendarToken)
          .then((list) => setGoogleCalendars(list))
          .catch(() => undefined);
      }
    } catch (error) {
      setAuthError(getFriendlyErrorMessage(error));
    } finally {
      setIsSigningIn(false);
    }
  }, [loadWorkspaceForUser]);

  const signOut = useCallback(async () => {
    await logoutGoogle();
    setUser(null);
    setCalendarConnected(false);
    setGoogleCalendars([]);
    setActivePage('dashboard');
    setSelectedCourseId(null);
  }, []);

  const refreshData = useCallback(async () => {
    if (!user) return;
    await loadWorkspaceForUser(user);
    notify('info', '已重新同步最新資料');
  }, [user, loadWorkspaceForUser, notify]);

  const openCourseDetail = useCallback((courseId: string) => {
    setSelectedCourseId(courseId);
    setActivePage('course-detail');
  }, []);

  const currentSemester = useMemo(
    () => semesters.find((s) => s.id === currentSemesterId) || semesters[0] || null,
    [semesters, currentSemesterId]
  );

  const currentSemesterCourses = useMemo(
    () => (currentSemester ? courses.filter((c) => c.semesterId === currentSemester.id) : []),
    [courses, currentSemester]
  );

  const setCurrentSemesterId = useCallback(
    (id: string) => {
      setCurrentSemesterIdState(id);
      if (user) {
        dbUpdateProfile(user.uid, { currentSemesterId: id }).catch(() => undefined);
      }
    },
    [user]
  );

  const badgeThresholds: BadgeThresholds = useMemo(
    () => ({
      excellentMin: profile?.badgeExcellentMin ?? DEFAULT_BADGE_THRESHOLDS.excellentMin,
      veryGoodMin: profile?.badgeVeryGoodMin ?? DEFAULT_BADGE_THRESHOLDS.veryGoodMin,
      passMin: profile?.badgePassMin ?? DEFAULT_BADGE_THRESHOLDS.passMin,
    }),
    [profile]
  );

  const getCourseById = useCallback((id?: string) => courses.find((c) => c.id === id), [courses]);
  const getTagById = useCallback((id?: string) => tags.find((t) => t.id === id), [tags]);
  const getAssessmentsForCourse = useCallback(
    (courseId: string) => assessments.filter((a) => a.courseId === courseId),
    [assessments]
  );

  const getAvailableTagsForCurrentSemester = useCallback(() => {
    const semId = currentSemester?.id;
    const courseTags = tags.filter((t) => t.category === 'course' && (!semId || t.semesterId === semId));
    const adminTags = tags.filter((t) => t.category === 'admin');
    return [...courseTags, ...adminTags];
  }, [tags, currentSemester]);

  // ---------- Profile ----------
  const saveProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!user) return;
      try {
        await dbUpdateProfile(user.uid, patch);
        setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
        notify('success', '設定已儲存');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  // ---------- Semesters ----------
  const createSemester = useCallback(
    async (
      semesterInput: Omit<Semester, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
      courseDrafts: WizardCourseDraft[]
    ) => {
      if (!user) return;
      try {
        const res = await dbCreateSemesterBundle(user.uid, semesterInput, courseDrafts, semesters);
        if (res.academicYear) {
          setAcademicYears((prev) => [...prev, res.academicYear!]);
        }
        setSemesters((prev) => {
          const next = res.semester.isCurrent ? prev.map((s) => ({ ...s, isCurrent: false })) : prev;
          return [res.semester, ...next].sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
        });
        setCourses((prev) => [...prev, ...res.courses]);
        setAssessments((prev) => [...prev, ...res.assessments]);
        setTags((prev) => [...prev, ...res.newTags]);
        setCurrentSemesterIdState(res.semester.id);
        notify('success', `已建立「${res.semester.name}」`);
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, semesters, notify]
  );

  const updateSemester = useCallback(
    async (semesterId: string, patch: Partial<Semester>) => {
      if (!user) return;
      try {
        await dbUpdateSemester(user.uid, semesterId, patch, semesters);
        setSemesters((prev) =>
          prev
            .map((s) => {
              if (s.id === semesterId) return { ...s, ...patch };
              if (patch.isCurrent) return { ...s, isCurrent: false };
              return s;
            })
            .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''))
        );
        if (patch.isCurrent) setCurrentSemesterIdState(semesterId);
        notify('success', '學期資料已更新');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, semesters, notify]
  );

  const removeSemester = useCallback(
    async (semesterId: string) => {
      if (!user) return;
      try {
        await dbDeleteSemesterDeep(user.uid, semesterId, courses, assessments, tags);
        const remainingSem = semesters.filter((s) => s.id !== semesterId);
        setSemesters(remainingSem);
        setCourses((prev) => prev.filter((c) => c.semesterId !== semesterId));
        setAssessments((prev) => prev.filter((a) => a.semesterId !== semesterId));
        setTags((prev) => prev.filter((t) => !(t.semesterId === semesterId && t.category === 'course')));
        if (currentSemesterId === semesterId) {
          setCurrentSemesterIdState(remainingSem[0]?.id ?? null);
        }
        notify('success', '已刪除學期');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, courses, assessments, tags, semesters, currentSemesterId, notify]
  );

  const copySemester = useCallback(
    async (
      sourceSemester: Semester,
      newName: string,
      academicYearName: string,
      startDate: string,
      endDate: string,
      setCurrent: boolean
    ) => {
      const sourceCourses = courses.filter((c) => c.semesterId === sourceSemester.id);
      const drafts: WizardCourseDraft[] = sourceCourses.map((c) => ({
        tempId: c.id,
        name: c.name,
        instructor: c.instructor,
        credits: c.credits,
        notes: c.notes,
        passScore: c.passScore,
        color: c.color,
        // Strictly copy structure only — NO old scores!
        assessments: assessments
          .filter((a) => a.courseId === c.id)
          .map((a) => ({
            name: a.name,
            type: a.type,
            weight: a.weight,
            date: '',
            mode: a.mode,
            groupMembers: '',
            maxScore: a.maxScore,
            notes: '',
          })),
      }));
      await createSemester(
        {
          academicYearName,
          termType: sourceSemester.termType,
          name: newName,
          startDate,
          endDate,
          isCurrent: setCurrent,
        },
        drafts
      );
    },
    [courses, assessments, createSemester]
  );

  const loadSampleData = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      const res = await dbSeedExampleSemester(user.uid, semesters);
      if (res.academicYear) setAcademicYears((prev) => [...prev, res.academicYear!]);
      setSemesters((prev) => [res.semester, ...prev.map((s) => ({ ...s, isCurrent: false }))]);
      setCourses((prev) => [...prev, ...res.courses]);
      setAssessments((prev) => [...prev, ...res.assessments]);
      setTags((prev) => [...prev, ...res.newTags]);
      setTasks((prev) => [...prev, ...res.tasks]);
      setEvents((prev) => [...prev, ...res.events]);
      setNotes((prev) => [...prev, ...res.notes]);
      setStudySessions((prev) => [...res.sessions, ...prev]);
      setCurrentSemesterIdState(res.semester.id);
      notify('success', '已建立範例學期與課程');
    } catch (e) {
      notify('error', getFriendlyErrorMessage(e));
    } finally {
      setLoadingData(false);
    }
  }, [user, semesters, notify]);

  // ---------- Courses ----------
  const addCourse = useCallback(
    async (
      semesterId: string,
      input: Omit<Course, 'id' | 'ownerId' | 'semesterId' | 'tagId' | 'createdAt' | 'updatedAt'>
    ) => {
      if (!user) return null;
      try {
        const { course, tag } = await dbCreateCourseWithTag(user.uid, semesterId, input);
        setCourses((prev) => [...prev, course]);
        setTags((prev) => [...prev, tag]);
        notify('success', `已新增課程「${course.name}」`);
        return course;
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  const editCourse = useCallback(
    async (course: Course, patch: Partial<Course>) => {
      if (!user) return;
      try {
        await dbUpdateCourseAndTag(user.uid, course, patch);
        setCourses((prev) => prev.map((c) => (c.id === course.id ? { ...c, ...patch } : c)));
        if (course.tagId && (patch.name !== undefined || patch.color !== undefined)) {
          setTags((prev) =>
            prev.map((t) =>
              t.id === course.tagId
                ? {
                    ...t,
                    name: patch.name !== undefined ? patch.name : t.name,
                    color: patch.color !== undefined ? patch.color : t.color,
                  }
                : t
            )
          );
        }
        notify('success', '課程已更新');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  const removeCourse = useCallback(
    async (course: Course) => {
      if (!user) return;
      try {
        await dbDeleteCourseWithLinks(user.uid, course, assessments, tasks, notes, events);
        setCourses((prev) => prev.filter((c) => c.id !== course.id));
        setAssessments((prev) => prev.filter((a) => a.courseId !== course.id));
        if (course.tagId) {
          setTags((prev) => prev.filter((t) => t.id !== course.tagId));
        }
        setTasks((prev) =>
          prev.map((t) =>
            t.courseId === course.id || (course.tagId && t.tagId === course.tagId)
              ? { ...t, courseId: '', tagId: t.tagId === course.tagId ? '' : t.tagId }
              : t
          )
        );
        setNotes((prev) =>
          prev.map((n) =>
            n.courseId === course.id || (course.tagId && n.tagId === course.tagId)
              ? { ...n, courseId: '', tagId: n.tagId === course.tagId ? '' : n.tagId }
              : n
          )
        );
        setEvents((prev) =>
          prev.map((e) =>
            e.courseId === course.id || (course.tagId && e.tagId === course.tagId)
              ? { ...e, courseId: '', tagId: e.tagId === course.tagId ? '' : e.tagId }
              : e
          )
        );
        if (selectedCourseId === course.id) {
          setSelectedCourseId(null);
          setActivePage('dashboard');
        }
        notify('success', `已刪除「${course.name}」`);
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, assessments, tasks, notes, events, selectedCourseId, notify]
  );

  // ---------- Assessments ----------
  const maybeCelebratePass = useCallback(
    (courseId: string, prevList: Assessment[], nextList: Assessment[]) => {
      const course = courses.find((c) => c.id === courseId);
      if (!course) return;
      const passScore = course.passScore ?? 60;
      const prevSummary = calculateCourseGrades(prevList, badgeThresholds);
      const nextSummary = calculateCourseGrades(nextList, badgeThresholds);
      const prevVal = prevSummary.finalScore !== null ? prevSummary.finalScore : prevSummary.currentScore;
      const nextVal = nextSummary.finalScore !== null ? nextSummary.finalScore : nextSummary.currentScore;

      if (nextVal !== null && nextVal >= passScore && (prevVal === null || prevVal < passScore)) {
        setPassCelebration({
          courseName: course.name,
          score: nextVal,
          passScore,
          badgeLabel: nextSummary.badge.label,
          isFinal: nextSummary.finalScore !== null,
        });
        notify('success', `恭喜通過「${course.name}」！（${nextVal} 分）`);
      }
    },
    [courses, badgeThresholds, notify]
  );

  const addAssessment = useCallback(
    async (
      semesterId: string,
      courseId: string,
      input: Omit<Assessment, 'id' | 'ownerId' | 'semesterId' | 'courseId' | 'createdAt' | 'updatedAt'>
    ) => {
      if (!user) return;
      try {
        const created = await dbCreateAssessment(user.uid, semesterId, courseId, input);
        const prevList = assessments.filter((a) => a.courseId === courseId);
        const nextList = [...prevList, created];
        setAssessments((prev) => [...prev, created]);
        notify('success', '已新增評分項目');
        maybeCelebratePass(courseId, prevList, nextList);
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, assessments, notify, maybeCelebratePass]
  );

  const editAssessment = useCallback(
    async (
      semesterId: string,
      courseId: string,
      assessmentId: string,
      patch: Partial<Assessment> & { clearActualScore?: boolean; clearEstimatedScore?: boolean }
    ) => {
      if (!user) return;
      try {
        await dbUpdateAssessment(user.uid, semesterId, courseId, assessmentId, patch);
        const prevList = assessments.filter((a) => a.courseId === courseId);
        const nextList = prevList.map((a) => {
          if (a.id !== assessmentId) return a;
          const next: Assessment = { ...a, ...patch };
          if (patch.clearActualScore) delete next.actualScore;
          if (patch.clearEstimatedScore) delete next.estimatedScore;
          return next;
        });
        setAssessments((prev) =>
          prev.map((a) => {
            if (a.id !== assessmentId) return a;
            const next: Assessment = { ...a, ...patch };
            if (patch.clearActualScore) delete next.actualScore;
            if (patch.clearEstimatedScore) delete next.estimatedScore;
            return next;
          })
        );
        notify('success', '評分項目已更新');
        maybeCelebratePass(courseId, prevList, nextList);
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, assessments, notify, maybeCelebratePass]
  );

  const removeAssessment = useCallback(
    async (semesterId: string, courseId: string, assessmentId: string) => {
      if (!user) return;
      try {
        await dbDeleteAssessment(user.uid, semesterId, courseId, assessmentId);
        setAssessments((prev) => prev.filter((a) => a.id !== assessmentId));
        notify('success', '已刪除評分項目');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  // ---------- Tags ----------
  const addTag = useCallback(
    async (input: Omit<Tag, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => {
      if (!user) return null;
      try {
        const tag = await dbCreateTag(user.uid, input);
        setTags((prev) => [...prev, tag]);
        notify('success', `已新增標籤「${tag.name}」`);
        return tag;
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  const editTag = useCallback(
    async (tagId: string, patch: Partial<Tag>) => {
      if (!user) return;
      try {
        await dbUpdateTag(user.uid, tagId, patch);
        setTags((prev) => prev.map((t) => (t.id === tagId ? { ...t, ...patch } : t)));
        notify('success', '標籤已更新');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  const removeTag = useCallback(
    async (tagId: string) => {
      if (!user) return;
      try {
        await dbDeleteTag(user.uid, tagId, tasks, notes, events);
        setTags((prev) => prev.filter((t) => t.id !== tagId));
        setTasks((prev) => prev.map((t) => (t.tagId === tagId ? { ...t, tagId: '' } : t)));
        setNotes((prev) => prev.map((n) => (n.tagId === tagId ? { ...n, tagId: '' } : n)));
        setEvents((prev) => prev.map((e) => (e.tagId === tagId ? { ...e, tagId: '' } : e)));
        notify('success', '已刪除標籤');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, tasks, notes, events, notify]
  );

  // ---------- Tasks ----------
  const addTask = useCallback(
    async (input: Omit<Task, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => {
      if (!user) return;
      try {
        const task = await dbCreateTask(user.uid, input);
        setTasks((prev) => [task, ...prev]);
        notify('success', '已新增任務');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  const editTask = useCallback(
    async (taskId: string, patch: Partial<Task>) => {
      if (!user) return;
      try {
        await dbUpdateTask(user.uid, taskId, patch);
        setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, ...patch } : t)));
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  const removeTask = useCallback(
    async (taskId: string) => {
      if (!user) return;
      try {
        await dbDeleteTask(user.uid, taskId);
        setTasks((prev) => prev.filter((t) => t.id !== taskId));
        notify('success', '已刪除任務');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  // ---------- Calendar Events ----------
  const addEvent = useCallback(
    async (input: Omit<CalendarEvent, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => {
      if (!user) return null;
      try {
        const ev = await dbCreateEvent(user.uid, input);
        setEvents((prev) => [...prev, ev]);
        notify('success', '已新增行事曆事件');
        return ev;
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  const editEvent = useCallback(
    async (eventId: string, patch: Partial<CalendarEvent>) => {
      if (!user) return;
      try {
        await dbUpdateEvent(user.uid, eventId, patch);
        setEvents((prev) => prev.map((e) => (e.id === eventId ? { ...e, ...patch } : e)));
        notify('success', '事件已更新');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  const removeEvent = useCallback(
    async (eventId: string) => {
      if (!user) return;
      const target = events.find((e) => e.id === eventId);
      try {
        // Delete synced Google Calendar event too if connected
        const token = getCalendarAccessToken();
        if (token && target?.googleEventId && target?.googleCalendarId) {
          await deleteGoogleCalendarEvent(token, target.googleCalendarId, target.googleEventId).catch(() => undefined);
        }
        await dbDeleteEvent(user.uid, eventId);
        setEvents((prev) => prev.filter((e) => e.id !== eventId));
        notify('success', '已刪除事件');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, events, notify]
  );

  // ---------- Notes & Attachments ----------
  const addNote = useCallback(
    async (input: Omit<Note, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => {
      if (!user) return;
      try {
        const note = await dbCreateNote(user.uid, input);
        setNotes((prev) => [note, ...prev]);
        notify('success', '已新增筆記');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  const editNote = useCallback(
    async (noteId: string, patch: Partial<Note>) => {
      if (!user) return;
      try {
        await dbUpdateNote(user.uid, noteId, patch);
        setNotes((prev) => prev.map((n) => (n.id === noteId ? { ...n, ...patch } : n)));
        notify('success', '筆記已更新');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  const removeNote = useCallback(
    async (noteId: string) => {
      if (!user) return;
      try {
        await dbDeleteNote(user.uid, noteId);
        setNotes((prev) => prev.filter((n) => n.id !== noteId));
        notify('success', '已刪除筆記');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  const uploadHandout = useCallback(
    async (file: File, meta: { noteId?: string; courseId?: string }) => {
      if (!user) return;
      try {
        const att = await dbUploadAttachment(user.uid, file, meta);
        setAttachments((prev) => [att, ...prev]);
        notify('success', `已上傳「${att.fileName}」`);
      } catch (e) {
        notify('error', `附件上傳失敗：${getFriendlyErrorMessage(e)}`);
        throw e;
      }
    },
    [user, notify]
  );

  const removeAttachment = useCallback(
    async (att: Attachment) => {
      if (!user) return;
      try {
        await dbDeleteAttachment(user.uid, att);
        setAttachments((prev) => prev.filter((a) => a.id !== att.id));
        notify('success', '已刪除附件');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  // ---------- Study Sessions ----------
  const addStudySession = useCallback(
    async (input: Omit<StudySession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => {
      if (!user) return;
      try {
        const s = await dbCreateStudySession(user.uid, input);
        setStudySessions((prev) => [s, ...prev].sort((a, b) => (b.date || '').localeCompare(a.date || '')));
        notify('success', '已儲存學習紀錄');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  const editStudySession = useCallback(
    async (sessionId: string, patch: Partial<StudySession>) => {
      if (!user) return;
      try {
        await dbUpdateStudySession(user.uid, sessionId, patch);
        setStudySessions((prev) =>
          prev
            .map((s) => (s.id === sessionId ? { ...s, ...patch } : s))
            .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
        );
        notify('success', '學習紀錄已更新');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  const removeStudySession = useCallback(
    async (sessionId: string) => {
      if (!user) return;
      try {
        await dbDeleteStudySession(user.uid, sessionId);
        setStudySessions((prev) => prev.filter((s) => s.id !== sessionId));
        notify('success', '已刪除學習紀錄');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      }
    },
    [user, notify]
  );

  // ---------- Backup ----------
  const buildExportPayload = useCallback((): StudyFlowExportPayload => {
    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      profile: profile
        ? {
            displayName: profile.displayName,
            defaultPassScore: profile.defaultPassScore,
            badgeExcellentMin: profile.badgeExcellentMin,
            badgeVeryGoodMin: profile.badgeVeryGoodMin,
            badgePassMin: profile.badgePassMin,
            dateFormat: profile.dateFormat,
            timezone: profile.timezone,
          }
        : undefined,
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
  }, [profile, academicYears, semesters, courses, assessments, tags, tasks, events, notes, studySessions]);

  const importBackup = useCallback(
    async (payload: StudyFlowExportPayload, mode: 'merge' | 'overwrite') => {
      if (!user) return;
      setLoadingData(true);
      try {
        await dbImportBackup(user.uid, payload, mode, {
          academicYears,
          semesters,
          courses,
          assessments,
          tags,
          tasks,
          events,
          notes,
          studySessions,
          attachments,
        });
        await loadWorkspaceForUser(user);
        notify('success', mode === 'overwrite' ? '已覆蓋並還原備份資料' : '已合併匯入備份資料');
      } catch (e) {
        notify('error', getFriendlyErrorMessage(e));
        throw e;
      } finally {
        setLoadingData(false);
      }
    },
    [user, academicYears, semesters, courses, assessments, tags, tasks, events, notes, studySessions, attachments, loadWorkspaceForUser, notify]
  );

  // ---------- Google Calendar Sync ----------
  const connectGoogleCalendar = useCallback(async () => {
    try {
      const token = await authorizeGoogleCalendar();
      setCalendarConnected(true);
      const list = await listGoogleCalendars(token);
      setGoogleCalendars(list);
      const primary = list.find((c) => c.primary) || list[0];
      if (primary && user && !profile?.googleCalendarId) {
        await dbUpdateProfile(user.uid, {
          googleCalendarId: primary.id,
          googleCalendarName: primary.summary,
        });
        setProfile((prev) =>
          prev
            ? { ...prev, googleCalendarId: primary.id, googleCalendarName: primary.summary }
            : prev
        );
      }
      notify('success', '已連接 Google Calendar');
    } catch (e) {
      setCalendarConnected(false);
      notify('error', getFriendlyErrorMessage(e));
    }
  }, [user, profile?.googleCalendarId, notify]);

  const selectGoogleCalendar = useCallback(
    async (calId: string, calName: string) => {
      if (!user) return;
      await dbUpdateProfile(user.uid, { googleCalendarId: calId, googleCalendarName: calName });
      setProfile((prev) => (prev ? { ...prev, googleCalendarId: calId, googleCalendarName: calName } : prev));
      notify('success', `已選擇同步日曆：${calName}`);
    },
    [user, notify]
  );

  const syncAllEventsToGoogle = useCallback(async () => {
    if (!user) return;
    const token = getCalendarAccessToken();
    if (!token) {
      notify('info', '請先重新授權連接 Google Calendar');
      return;
    }
    const calendarId = profile?.googleCalendarId || 'primary';
    setCalendarSyncing(true);
    try {
      let syncedCount = 0;
      const updatedMap = new Map<string, { googleEventId: string; googleCalendarId: string }>();
      for (const ev of events) {
        const gId = await upsertGoogleCalendarEvent(token, calendarId, ev, profile?.timezone || 'Asia/Taipei');
        updatedMap.set(ev.id, { googleEventId: gId, googleCalendarId: calendarId });
        if (ev.googleEventId !== gId || ev.googleCalendarId !== calendarId) {
          await dbUpdateEvent(user.uid, ev.id, { googleEventId: gId, googleCalendarId: calendarId });
        }
        syncedCount += 1;
      }
      const syncStamp = new Date().toISOString();
      await dbUpdateProfile(user.uid, { lastCalendarSyncAt: syncStamp });
      setProfile((prev) => (prev ? { ...prev, lastCalendarSyncAt: syncStamp } : prev));
      setEvents((prev) =>
        prev.map((e) => {
          const hit = updatedMap.get(e.id);
          return hit ? { ...e, ...hit } : e;
        })
      );
      notify('success', `已同步 ${syncedCount} 筆事件至 Google Calendar`);
    } catch (e) {
      if (e instanceof CalendarAuthError) {
        setCalendarConnected(false);
        notify('error', e.message);
      } else {
        notify('error', getFriendlyErrorMessage(e));
      }
    } finally {
      setCalendarSyncing(false);
    }
  }, [user, events, profile?.googleCalendarId, profile?.timezone, notify]);

  const value: StudyFlowContextValue = {
    user,
    authReady,
    isSigningIn,
    authError,
    signIn,
    signOut,
    loadingData,
    dataError,
    refreshData,
    activePage,
    setActivePage,
    selectedCourseId,
    openCourseDetail,
    profile,
    academicYears,
    semesters,
    currentSemesterId,
    currentSemester,
    setCurrentSemesterId,
    courses,
    currentSemesterCourses,
    assessments,
    tags,
    tasks,
    events,
    notes,
    studySessions,
    attachments,
    badgeThresholds,
    getCourseById,
    getTagById,
    getAssessmentsForCourse,
    getAvailableTagsForCurrentSemester,
    wizardOpen,
    setWizardOpen,
    notify,
    confirmAction,
    saveProfile,
    createSemester,
    updateSemester,
    removeSemester,
    copySemester,
    loadSampleData,
    addCourse,
    editCourse,
    removeCourse,
    addAssessment,
    editAssessment,
    removeAssessment,
    addTag,
    editTag,
    removeTag,
    addTask,
    editTask,
    removeTask,
    addEvent,
    editEvent,
    removeEvent,
    addNote,
    editNote,
    removeNote,
    uploadHandout,
    removeAttachment,
    addStudySession,
    editStudySession,
    removeStudySession,
    buildExportPayload,
    importBackup,
    calendarConnected,
    googleCalendars,
    calendarSyncing,
    connectGoogleCalendar,
    selectGoogleCalendar,
    syncAllEventsToGoogle,
  };

  return (
    <StudyFlowContext.Provider value={value}>
      {children}
      <ToastHost toasts={toasts} onDismiss={dismissToast} />
      <ConfirmModal state={confirmState} busy={confirmBusy} onClose={() => setConfirmState(null)} />
      <PassCelebrationModal state={passCelebration} onClose={() => setPassCelebration(null)} />
    </StudyFlowContext.Provider>
  );
}

export function useStudyFlow() {
  const ctx = useContext(StudyFlowContext);
  if (!ctx) throw new Error('useStudyFlow must be used inside StudyFlowProvider');
  return ctx;
}

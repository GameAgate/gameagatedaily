import { AlertTriangle, RefreshCw } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/AppShell';
import { SignedOutScreen } from './components/SignedOutScreen';
import { SemesterWizardModal } from './components/SemesterWizardModal';
import { StudyFlowProvider, useStudyFlow } from './context/StudyFlowContext';
import { DashboardPage } from './pages/DashboardPage';
import { CoursesPage } from './pages/CoursesPage';
import { CourseDetailPage } from './pages/CourseDetailPage';
import { TasksPage } from './pages/TasksPage';
import { CalendarPage } from './pages/CalendarPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { NotesPage } from './pages/NotesPage';
import { SemestersPage } from './pages/SemestersPage';
import { SettingsPage } from './pages/SettingsPage';

function StudyFlowRouter() {
  const {
    authReady,
    user,
    isSigningIn,
    authError,
    signIn,
    activePage,
    wizardOpen,
    setWizardOpen,
    dataError,
    refreshData,
  } = useStudyFlow();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-gray-200 border-t-blue-600 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <SignedOutScreen onSignIn={() => void signIn()} isSigningIn={isSigningIn} error={authError} />;
  }

  return (
    <AppShell>
      {dataError && (
        <div className="mb-5 flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="truncate">{dataError}</span>
          </div>
          <button
            type="button"
            onClick={() => void refreshData()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-rose-700 border border-rose-200 cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3 h-3" />
            重試
          </button>
        </div>
      )}

      {activePage === 'dashboard' && <DashboardPage />}
      {activePage === 'courses' && <CoursesPage />}
      {activePage === 'course-detail' && <CourseDetailPage />}
      {activePage === 'tasks' && <TasksPage />}
      {activePage === 'calendar' && <CalendarPage />}
      {activePage === 'analytics' && <AnalyticsPage />}
      {activePage === 'notes' && <NotesPage />}
      {activePage === 'semesters' && <SemestersPage />}
      {activePage === 'settings' && <SettingsPage />}

      <SemesterWizardModal open={wizardOpen} onClose={() => setWizardOpen(false)} />
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudyFlowProvider>
        <StudyFlowRouter />
      </StudyFlowProvider>
    </ErrorBoundary>
  );
}

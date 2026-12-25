import { useState, type ReactNode } from 'react';
import {
  BarChart3,
  BookOpen,
  Calendar,
  CalendarRange,
  CheckSquare,
  ExternalLink,
  FileText,
  Home,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import { useStudyFlow } from '../context/StudyFlowContext';
import type { PageId } from '../types/studyflow';
import { getTodayDisplay } from '../utils/date';
import { sanitizeHttpsUrl } from '../utils/security';
import { E3_SYSTEM_URL, StudyFlowLogo } from './SharedUI';

const NAV_ITEMS: { id: PageId; label: string; shortLabel: string; icon: typeof Home }[] = [
  { id: 'dashboard', label: '首頁', shortLabel: '首頁', icon: Home },
  { id: 'courses', label: '課程管理', shortLabel: '課程', icon: BookOpen },
  { id: 'tasks', label: '任務管理', shortLabel: '任務', icon: CheckSquare },
  { id: 'calendar', label: '學習日曆', shortLabel: '日曆', icon: Calendar },
  { id: 'analytics', label: '學習統計', shortLabel: '統計', icon: BarChart3 },
  { id: 'notes', label: '筆記與講義', shortLabel: '筆記', icon: FileText },
  { id: 'semesters', label: '學期管理', shortLabel: '學期', icon: CalendarRange },
  { id: 'settings', label: '設定', shortLabel: '設定', icon: Settings },
];

const MOBILE_TABS = NAV_ITEMS.slice(0, 5);

export function AppShell({ children }: { children: ReactNode }) {
  const { activePage, setActivePage, profile, user, signOut, refreshData, loadingData, confirmAction } =
    useStudyFlow();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const dateLabel = getTodayDisplay(profile?.timezone || 'Asia/Taipei', profile?.dateFormat || 'YYYY/MM/DD');
  const navActive = activePage === 'course-detail' ? 'courses' : activePage;

  const handleNav = (id: PageId) => {
    setActivePage(id);
    setMobileMenuOpen(false);
  };

  const handleSignOut = () => {
    confirmAction({
      title: '確認登出',
      description: '確定要登出目前帳號嗎？您的所有資料已安全儲存在雲端。',
      confirmLabel: '登出',
      onConfirm: signOut,
    });
  };

  return (
    <div className="min-h-screen flex bg-[#F5F6F8]">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex flex-col w-[236px] shrink-0 bg-white border-r border-gray-100 sticky top-0 h-screen">
        <div className="px-5 h-[64px] flex items-center shrink-0">
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xl"
            aria-label="回到首頁"
          >
            <StudyFlowLogo />
          </button>
        </div>

        <nav className="flex-1 px-3 py-1.5 space-y-0.5 overflow-y-auto" aria-label="主導覽選單">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = navActive === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-gray-900 text-white shadow-xs'
                    : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className={`w-[17px] h-[17px] shrink-0 ${active ? 'text-white' : 'text-gray-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-gray-100">
            <a
              href={E3_SYSTEM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium text-blue-600 bg-blue-50/70 hover:bg-blue-50 transition-colors whitespace-nowrap"
            >
              <span>E3 系統</span>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </a>
          </div>
        </nav>

        <div className="p-3 border-t border-gray-100 shrink-0">
          <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl">
            {sanitizeHttpsUrl(user?.photoURL) ? (
              <img
                src={sanitizeHttpsUrl(user?.photoURL)!}
                alt={profile?.displayName || '使用者頭像'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover shrink-0 bg-gray-100"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-700 font-semibold text-xs flex items-center justify-center shrink-0">
                {(profile?.displayName || user?.displayName || 'S').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-gray-900 truncate">
                {profile?.displayName || user?.displayName || '學習者'}
              </p>
              <p className="text-[11px] text-gray-400 truncate">{user?.email}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="登出"
              title="登出"
              className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-gray-900/35 backdrop-blur-[2px]"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-[260px] max-w-[82vw] h-full bg-white shadow-xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 h-14 flex items-center justify-between border-b border-gray-100">
              <StudyFlowLogo />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="關閉選單"
                className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-2.5 space-y-0.5 overflow-y-auto" aria-label="行動導覽選單">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = navActive === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-gray-900 text-white'
                        : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                    }`}
                  >
                    <Icon className="w-[17px] h-[17px] shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              <div className="pt-2.5 mt-2.5 border-t border-gray-100">
                <a
                  href={E3_SYSTEM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium text-blue-600 bg-blue-50/70"
                >
                  <span>E3 系統</span>
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </a>
              </div>
            </nav>
            <div className="p-3 border-t border-gray-100">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                登出
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact sticky top bar */}
        <header className="h-[52px] sm:h-14 bg-white/90 backdrop-blur-md border-b border-gray-100 px-3.5 sm:px-7 flex items-center justify-between gap-3 sticky top-0 z-30 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="開啟導覽選單"
              className="lg:hidden p-1.5 -ml-1.5 rounded-lg text-gray-600 hover:bg-gray-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden">
              <StudyFlowLogo compact />
            </div>
            <span className="text-xs sm:text-sm font-medium text-gray-500 tabular-nums whitespace-nowrap">
              {dateLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={E3_SYSTEM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50/80 hover:bg-blue-100/80 text-blue-700 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              aria-label="開啟 E3 教學平台"
            >
              <span>E3</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
            <button
              type="button"
              onClick={() => void refreshData()}
              disabled={loadingData}
              aria-label="重新同步資料"
              title="重新同步資料"
              className="p-1.5 sm:p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-7 pb-20 lg:pb-8 max-w-[1260px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Sleek compact mobile bottom navigation bar */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white/95 backdrop-blur-md border-t border-gray-100 flex items-center justify-around px-1"
        aria-label="快捷導覽列"
      >
        {MOBILE_TABS.map((item) => {
          const Icon = item.icon;
          const active = navActive === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-12 rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
                active ? 'text-gray-900' : 'text-gray-400 hover:text-gray-600'
              }`}
              aria-current={active ? 'page' : undefined}
            >
              <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2.4 : 1.8} />
              <span className={`text-[10px] ${active ? 'font-semibold' : 'font-medium'}`}>
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

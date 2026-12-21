import { BookOpen, Calendar, CheckCircle2, CheckSquare, Clock, ExternalLink } from 'lucide-react';
import { E3_SYSTEM_URL, STUDYFLOW_IMAGES, StudyFlowLogo } from './SharedUI';

interface Props {
  onSignIn: () => void;
  isSigningIn: boolean;
  error: string | null;
}

export function SignedOutScreen({ onSignIn, isSigningIn, error }: Props) {
  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-[940px] grid md:grid-cols-12 bg-white rounded-3xl shadow-[0_8px_32px_rgba(17,24,39,0.06)] border border-gray-100 overflow-hidden">
        {/* Right / Top Visual Banner */}
        <div className="md:col-span-6 md:order-2 relative h-[190px] sm:h-[240px] md:h-auto min-h-[190px] bg-gradient-to-br from-slate-100 to-blue-50 overflow-hidden">
          <img
            src={STUDYFLOW_IMAGES.heroDesk}
            alt="極簡現代風學習書桌與筆記空間"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-gray-950/75 via-gray-900/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6 text-white">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-900/60 backdrop-blur-md text-[11px] font-medium mb-2 border border-white/15">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>跨學期成績追蹤 · 通過即時祝賀</span>
            </div>
            <p className="text-xs sm:text-sm font-medium text-white/95 leading-snug">
              掌握期中與期末趨勢，整合 E3 課程與行事曆
            </p>
          </div>
        </div>

        {/* Left / Bottom Sign-in & Compact Features */}
        <div className="md:col-span-6 md:order-1 p-5 sm:p-9 flex flex-col justify-between gap-5 sm:gap-7">
          <div className="space-y-3.5 sm:space-y-5">
            <div className="flex items-center justify-between gap-3">
              <StudyFlowLogo />
              <a
                href={E3_SYSTEM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F3F5F8] hover:bg-gray-200/70 text-gray-700 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <span>E3 系統</span>
                <ExternalLink className="w-3 h-3 text-gray-500" />
              </a>
            </div>

            <div className="space-y-1.5">
              <h1 className="text-xl sm:text-[26px] font-bold tracking-tight text-gray-900 leading-tight text-balance">
                專注於重要的課程與成績
              </h1>
              <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
                個人大學學習管理空間。跨學期保存課程成績、期中期末趨勢與學習任務，支援 Google Calendar 同步。
              </p>
            </div>

            {/* Compact 2x2 feature grid */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <FeatureChip
                icon={<BookOpen className="w-3.5 h-3.5 text-blue-600" />}
                title="加權成績計算"
              />
              <FeatureChip
                icon={<CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                title="期中期末趨勢"
              />
              <FeatureChip
                icon={<Calendar className="w-3.5 h-3.5 text-violet-600" />}
                title="日曆雙向同步"
              />
              <FeatureChip
                icon={<CheckSquare className="w-3.5 h-3.5 text-slate-700" />}
                title="任務與講義筆記"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onSignIn}
              disabled={isSigningIn}
              className="gsi-material-button w-full"
            >
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="w-5 h-5 shrink-0"
                aria-hidden="true"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              <span>{isSigningIn ? '登入中...' : '使用 Google 帳號登入'}</span>
            </button>

            {error && (
              <p className="text-xs text-rose-600 bg-rose-50 px-3 py-2 rounded-xl" role="alert">
                {error}
              </p>
            )}

            <div className="flex items-center justify-between gap-2 text-[11px] text-gray-400 pt-0.5">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3 shrink-0" />
                Asia/Taipei · 雲端加密同步
              </span>
              <a
                href={E3_SYSTEM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-gray-500 hover:text-blue-600 transition-colors truncate"
              >
                前往 e3.emtech.cc
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FeatureChip({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-[#F7F8FA] border border-gray-100/90">
      <div className="w-6 h-6 rounded-lg bg-white flex items-center justify-center shrink-0 shadow-2xs">
        {icon}
      </div>
      <span className="text-xs font-medium text-gray-700 truncate">{title}</span>
    </div>
  );
}

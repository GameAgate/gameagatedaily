import { useEffect, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { getColorStyle, type Tag } from '../types/studyflow';
import type { GradeBadgeInfo } from '../utils/grades';

export const E3_SYSTEM_URL = 'https://e3.emtech.cc/#/';

export const STUDYFLOW_IMAGES = {
  heroDesk: './src/assets/images/studyflow_hero_desk_1797839167371.jpg',
  emptyBooks: './src/assets/images/studyflow_empty_books_1797839167120.jpg',
  focusCard: './src/assets/images/studyflow_focus_card_1797839165910.jpg',
} as const;

export function StudyFlowLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none shrink-0">
      <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-gray-900 to-gray-700 flex items-center justify-center shrink-0 shadow-xs">
        <svg
          viewBox="0 0 24 24"
          className="w-4 h-4 text-white"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 17l5-5 4 4 7-8" />
          <path d="M16 8h4v4" />
        </svg>
      </div>
      {!compact && (
        <span className="text-[17px] font-bold tracking-tight text-gray-900 whitespace-nowrap">
          StudyFlow
        </span>
      )}
    </div>
  );
}

export function TagBadge({
  tag,
  fallbackName,
  size = 'sm',
}: {
  tag?: Tag | null;
  fallbackName?: string;
  size?: 'xs' | 'sm';
}) {
  if (!tag && !fallbackName) return null;
  const style = getColorStyle(tag?.color || '#64748B');
  const label = tag?.name || fallbackName || '';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md font-medium whitespace-nowrap shrink-0 ${
        size === 'xs' ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-xs'
      }`}
      style={{
        backgroundColor: style.softBg,
        color: style.text,
      }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: style.value }}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}

export function GradeBadge({ badge }: { badge: GradeBadgeInfo }) {
  const isPassed =
    badge.level === 'pass' || badge.level === 'very_good' || badge.level === 'excellent';
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 ${badge.bgClass} ${badge.textClass}`}
    >
      {isPassed ? (
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ backgroundColor: badge.dotColor }}
          aria-hidden="true"
        />
      )}
      {badge.label}
    </span>
  );
}

export interface PassCelebrationState {
  courseName: string;
  score: number;
  passScore: number;
  badgeLabel: string;
  isFinal: boolean;
}

export function PassCelebrationModal({
  state,
  onClose,
}: {
  state: PassCelebrationState | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!state) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, onClose]);

  if (!state) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-label="恭喜通過"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sf-pop-in w-full max-w-sm bg-white rounded-3xl shadow-2xl border border-emerald-100 overflow-hidden text-center">
        <div className="bg-gradient-to-b from-emerald-50 to-white px-6 pt-8 pb-4">
          <div className="sf-check-pop w-20 h-20 rounded-full bg-emerald-500 text-white shadow-[0_8px_28px_rgba(16,185,129,0.38)] flex items-center justify-center mx-auto ring-8 ring-emerald-100/80">
            <CheckCircle2 className="w-11 h-11" strokeWidth={2.5} />
          </div>
          <h2 className="text-xl font-bold text-gray-900 mt-5">
            {state.isFinal ? '恭喜順利通過！' : '恭喜達到通過標準！'}
          </h2>
          <p className="text-sm text-gray-600 mt-1.5 font-medium">{state.courseName}</p>
        </div>

        <div className="px-6 pb-7 space-y-5">
          <div className="inline-flex items-baseline gap-1.5 px-5 py-2.5 rounded-2xl bg-emerald-50/70 tabular-nums">
            <span className="text-3xl font-bold text-emerald-700">
              {state.score.toFixed(state.score % 1 === 0 ? 0 : 2)}
            </span>
            <span className="text-xs font-medium text-emerald-600/80">/ 100 · {state.badgeLabel}</span>
          </div>
          <p className="text-xs text-gray-400">
            已高於及格標準 {state.passScore} 分，繼續保持！
          </p>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            太棒了
          </button>
        </div>
      </div>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const widthClass = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  }[size];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${widthClass} max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden`}
      >
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-gray-100 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-gray-900 truncate">{title}</h2>
            {subtitle && <p className="text-xs text-gray-500 mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉視窗"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export interface ConfirmState {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmModal({
  state,
  onClose,
  busy,
}: {
  state: ConfirmState | null;
  onClose: () => void;
  busy?: boolean;
}) {
  if (!state) return null;
  return (
    <Modal open={!!state} onClose={onClose} title={state.title} size="sm">
      <div className="space-y-5">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              state.destructive ? 'bg-rose-50 text-rose-600' : 'bg-blue-50 text-blue-600'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <p className="text-sm text-gray-600 leading-relaxed pt-1">{state.description}</p>
        </div>
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
          >
            {state.cancelLabel || '取消'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              await state.onConfirm();
            }}
            className={`px-4 py-2 rounded-xl text-sm font-medium text-white transition-colors cursor-pointer disabled:opacity-60 ${
              state.destructive
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {busy ? '處理中...' : state.confirmLabel || '確認'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export function ToastHost({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-16 lg:bottom-5 right-3 left-3 sm:left-auto sm:right-5 z-[60] flex flex-col gap-2 sm:max-w-sm pointer-events-none">
      {toasts.map((t) => {
        const icon =
          t.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : t.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-blue-600 shrink-0" />
          );
        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-center gap-2.5 bg-white border border-gray-100 shadow-lg rounded-xl px-4 py-3 text-sm text-gray-800"
            role="status"
          >
            {icon}
            <span className="flex-1 min-w-0 break-words">{t.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="關閉提示"
              className="text-gray-400 hover:text-gray-700 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="sf-card p-10 text-center flex flex-col items-center justify-center">
      <div className="w-12 h-12 rounded-2xl bg-[#F0F1F3] text-gray-600 flex items-center justify-center mb-4">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-gray-900">{title}</h3>
      {description && <p className="text-sm text-gray-500 mt-1.5 max-w-sm">{description}</p>}
      {action && <div className="mt-5 flex flex-wrap items-center justify-center gap-3">{action}</div>}
    </div>
  );
}

export const INPUT_CLASS =
  'w-full px-3.5 py-2.5 text-sm bg-white border border-gray-200 rounded-xl text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition-all';

export const LABEL_CLASS = 'block text-xs font-medium text-gray-600 mb-1.5';

export const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';

export const BTN_SECONDARY =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-gray-50 border border-gray-200 text-gray-700 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';

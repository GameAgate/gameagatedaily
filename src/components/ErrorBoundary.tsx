import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

import { sanitizeDiagnosticMessage } from '../utils/security';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let msg = error.message || '應用程式發生未預期的錯誤';
    try {
      const parsed = JSON.parse(msg);
      if (parsed?.error && typeof parsed.error === 'string') msg = parsed.error;
    } catch {
      // plain string
    }
    return { hasError: true, message: sanitizeDiagnosticMessage(msg) };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    console.error('StudyFlow ErrorBoundary:', sanitizeDiagnosticMessage(error.message || 'Unexpected error'));
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6F7F9] p-6">
          <div className="sf-card max-w-md w-full p-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-semibold text-gray-900 mb-2">系統暫時發生錯誤</h1>
            <p className="text-sm text-gray-500 mb-6 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              重新載入
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  resetKey?: string;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  override componentDidCatch(err: unknown) {
    console.error('[ErrorBoundary] Unhandled render error:', err);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="bg-white border border-slate-200 rounded-lg p-6 max-w-lg mx-auto my-8 text-center space-y-3"
        >
          <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-5 h-5 text-amber-700" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            Произошла ошибка при отображении раздела
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Сохранённые сметы и объекты не затронуты. Попробуйте обновить раздел или переключиться на другую вкладку.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Восстановить раздел
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { UiLanguage } from '../types/sign';
import type { AppDestination } from './AppShell';

interface ViewErrorBoundaryProps {
  uiLanguage: UiLanguage;
  resetKey?: string;
  onNavigateSafe?: (dest: AppDestination) => void;
  children: React.ReactNode;
}

interface ViewErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  prevResetKey?: string;
}

export class ViewErrorBoundary extends React.Component<
  ViewErrorBoundaryProps,
  ViewErrorBoundaryState
> {
  constructor(props: ViewErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      prevResetKey: props.resetKey,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ViewErrorBoundaryState> {
    return { hasError: true, error };
  }

  static getDerivedStateFromProps(
    props: ViewErrorBoundaryProps,
    state: ViewErrorBoundaryState
  ): Partial<ViewErrorBoundaryState> | null {
    if (props.resetKey !== state.prevResetKey) {
      return {
        hasError: false,
        error: null,
        prevResetKey: props.resetKey,
      };
    }
    return null;
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    if (typeof console !== 'undefined' && typeof console.error === 'function') {
      console.error('ViewErrorBoundary caught error:', error, info.componentStack);
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  private handleSafeNav = (dest: AppDestination) => {
    this.setState({ hasError: false, error: null });
    this.props.onNavigateSafe?.(dest);
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isEn = this.props.uiLanguage === 'en';
    const causeText =
      this.state.error?.message ||
      (this.state.error ? String(this.state.error) : isEn ? 'Unknown error' : 'ไม่ทราบสาเหตุ');

    return (
      <section
        role="alert"
        aria-live="assertive"
        className="mx-auto my-6 w-full max-w-xl rounded-panel border-2 border-ks-correction-depth bg-ks-surface p-5 text-ks-ink shadow-sm"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="mt-0.5 h-6 w-6 shrink-0 text-ks-correction-ink"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <h1 className="break-words text-lg font-bold leading-snug text-ks-ink">
              {isEn
                ? 'This view encountered an unexpected error'
                : 'หน้านี้เกิดข้อผิดพลาดชั่วคราว'}
            </h1>
            <p className="break-words text-sm font-medium leading-relaxed text-ks-ink-secondary">
              {isEn
                ? 'Your local progress and profile were not erased. You can retry this view or move to another section safely.'
                : 'ข้อมูลการเรียนและโปรไฟล์บนเครื่องไม่ได้ถูกลบ คุณสามารถลองเปิดหน้านี้อีกครั้งหรือไปยังส่วนอื่นได้อย่างปลอดภัย'}
            </p>
            <div className="rounded-control border border-ks-correction-depth bg-ks-correction-soft px-3 py-2">
              <p className="text-xs font-bold text-ks-correction-ink">
                {isEn ? 'Error details:' : 'รายละเอียดข้อผิดพลาด:'}
              </p>
              <code className="mt-0.5 block break-words font-mono text-xs text-ks-correction-ink">
                {causeText}
              </code>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={this.handleRetry}
            className="ks-focus-ring duo-btn-green inline-flex min-h-[48px] items-center justify-center gap-2 rounded-control px-4 py-2 text-sm font-bold"
          >
            <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{isEn ? 'Try again' : 'ลองเปิดหน้านี้อีกครั้ง'}</span>
          </button>

          {this.props.onNavigateSafe && (
            <>
              <button
                type="button"
                onClick={() => this.handleSafeNav('learn')}
                className="ks-focus-ring duo-btn-white inline-flex min-h-[48px] items-center justify-center rounded-control px-4 py-2 text-sm font-semibold"
              >
                {isEn ? 'Learn' : 'หน้าเรียน'}
              </button>
              <button
                type="button"
                onClick={() => this.handleSafeNav('dictionary')}
                className="ks-focus-ring duo-btn-white inline-flex min-h-[48px] items-center justify-center rounded-control px-4 py-2 text-sm font-semibold"
              >
                {isEn ? 'Dictionary' : 'พจนานุกรม'}
              </button>
              <button
                type="button"
                onClick={() => this.handleSafeNav('profile')}
                className="ks-focus-ring duo-btn-white inline-flex min-h-[48px] items-center justify-center rounded-control px-4 py-2 text-sm font-semibold"
              >
                {isEn ? 'Profile' : 'โปรไฟล์'}
              </button>
            </>
          )}
        </div>
      </section>
    );
  }
}

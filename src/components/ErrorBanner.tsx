import { AlertCircle, KeyRound, RotateCcw } from 'lucide-react';
import type { ApiErrorInfo } from '../types/udamo';

interface ErrorBannerProps {
  error: ApiErrorInfo;
  onRetry?: () => void;
  onDismiss?: () => void;
}

export function ErrorBanner({ error, onRetry, onDismiss }: ErrorBannerProps) {
  const isSetup = Boolean(
    error.setupRequired ||
      error.code === 'MISSING_API_KEY' ||
      error.code === 'API_KEY_INVALID'
  );

  return (
    <div
      role="alert"
      className="rounded-[var(--ud-radius)] border border-[var(--ud-danger-border)] bg-[var(--ud-danger-bg)] p-4 text-[var(--ud-text)]"
    >
      <div className="flex items-start gap-3">
        {isSetup ? (
          <KeyRound
            className="w-5 h-5 text-[var(--ud-danger)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
        ) : (
          <AlertCircle
            className="w-5 h-5 text-[var(--ud-danger)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
        )}
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-sm font-semibold text-[var(--ud-danger)]">
            {isSetup ? 'Gemini API Setup Required' : 'Something went wrong'}
          </p>
          <p className="text-sm leading-relaxed text-[var(--ud-text)]">
            {error.message}
          </p>
          {isSetup && (
            <p className="text-xs leading-relaxed text-[var(--ud-text-muted)]">
              Add or verify your <code className="px-1 py-0.5 rounded bg-[var(--ud-surface)] border border-[var(--ud-border)]">GEMINI_API_KEY</code> in your workspace <strong>Settings &gt; Secrets</strong> panel, then retry.
            </p>
          )}
          {(onRetry || onDismiss) && (
            <div className="flex items-center gap-2 pt-2">
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="ud-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              )}
              {onDismiss && (
                <button
                  type="button"
                  onClick={onDismiss}
                  className="ud-btn-ghost px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer"
                >
                  Dismiss
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import { Loader2, ShieldCheck, X } from 'lucide-react';
import { UdamoLogo } from './UdamoLogo';

interface AuthModalProps {
  open: boolean;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onSignInGoogle: () => void;
}

export function AuthModal({
  open,
  loading,
  error,
  onClose,
  onSignInGoogle,
}: AuthModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <button
        type="button"
        aria-label="Close sign in dialog"
        onClick={onClose}
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px] cursor-pointer"
      />

      <div className="relative z-10 ud-card max-w-md w-full p-7 space-y-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="ud-btn-ghost absolute top-4 right-4 p-2 cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="space-y-4 text-center pt-1">
          <div className="flex justify-center">
            <UdamoLogo size="lg" showTagline />
          </div>
          <div className="space-y-1.5">
            <h2
              id="auth-modal-title"
              className="text-xl font-bold text-[var(--ud-text)]"
            >
              Sign in to access UDAMO
            </h2>
            <p className="text-sm text-[var(--ud-text-muted)] leading-relaxed">
              Sign in with your Google account to unlock the workspace and keep all lessons, solutions, chats, quizzes, and diagrams saved to your personal database.
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-[var(--ud-radius-sm)] border border-[var(--ud-danger-border)] bg-[var(--ud-danger-bg)] px-4 py-3 text-xs leading-relaxed text-[var(--ud-danger)]"
          >
            {error}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={loading}
            onClick={onSignInGoogle}
            className="ud-btn-primary w-full py-3 px-4 inline-flex items-center justify-center gap-2.5 text-sm cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  <path
                    fill="currentColor"
                    d="M21.35 11.1H12v3.2h5.35c-.25 1.4-1.6 4.1-5.35 4.1-3.22 0-5.85-2.67-5.85-5.95S8.78 6.5 12 6.5c1.83 0 3.06.78 3.76 1.45l2.56-2.47C16.68 3.95 14.55 3 12 3 6.92 3 2.8 7.12 2.8 12.2S6.92 21.4 12 21.4c6.93 0 8.6-4.86 8.6-7.38 0-.5-.05-.88-.12-1.26l.87-1.66z"
                  />
                </svg>
                <span>Continue with Google</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="ud-btn-secondary w-full py-2.5 text-sm cursor-pointer"
          >
            Cancel
          </button>
        </div>

        <p className="flex items-center justify-center gap-1.5 text-xs text-[var(--ud-text-muted)]">
          <ShieldCheck className="w-3.5 h-3.5 text-[var(--ud-olive)] shrink-0" aria-hidden="true" />
          <span>Sign-in is required to protect your private study data.</span>
        </p>
      </div>
    </div>
  );
}

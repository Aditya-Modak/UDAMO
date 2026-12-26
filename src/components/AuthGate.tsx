import { ArrowLeft, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { UdamoLogo } from './UdamoLogo';
import type { ThemeMode } from '../types/udamo';

interface AuthGateProps {
  theme: ThemeMode;
  loading: boolean;
  checkingSession: boolean;
  error: string | null;
  onToggleTheme: () => void;
  onSignInGoogle: () => void;
  onBackHome: () => void;
}

export function AuthGate({
  theme,
  loading,
  checkingSession,
  error,
  onToggleTheme,
  onSignInGoogle,
  onBackHome,
}: AuthGateProps) {
  return (
    <div className="min-h-screen bg-[var(--ud-bg)] text-[var(--ud-text)] flex flex-col">
      <header className="h-16 px-5 sm:px-8 border-b border-[var(--ud-border)] bg-[var(--ud-bg)]/95 flex items-center justify-between">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--ud-text-muted)] hover:text-[var(--ud-text)] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to home</span>
        </button>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </header>

      <main className="flex-1 flex items-center justify-center p-5 sm:p-8">
        <div className="ud-card max-w-md w-full p-7 sm:p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-4">
            <UdamoLogo size="lg" showTagline />
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ud-olive)]">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign in required</span>
              </div>
              <h1 className="text-2xl font-bold tracking-[-0.02em] text-[var(--ud-text)]">
                Sign in to enter UDAMO
              </h1>
              <p className="text-sm leading-relaxed text-[var(--ud-text-muted)]">
                Your lessons, solved papers, AI Tutor chats, quiz history, and career focus climbs are linked directly to your student account.
              </p>
            </div>
          </div>

          {checkingSession ? (
            <div className="py-4 flex items-center justify-center gap-2.5 text-sm text-[var(--ud-text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--ud-primary)]" aria-hidden="true" />
              <span>Checking your session...</span>
            </div>
          ) : (
            <div className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="rounded-[var(--ud-radius-sm)] border border-[var(--ud-danger-border)] bg-[var(--ud-danger-bg)] px-4 py-3 text-xs leading-relaxed text-[var(--ud-danger)]"
                >
                  {error}
                </div>
              )}

              <button
                type="button"
                disabled={loading}
                onClick={onSignInGoogle}
                className="ud-btn-primary w-full py-3.5 px-4 inline-flex items-center justify-center gap-2.5 text-sm cursor-pointer"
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

              <div className="rounded-[var(--ud-radius-sm)] bg-[var(--ud-surface-muted)] border border-[var(--ud-border)] p-3.5 flex items-start gap-2.5 text-xs text-[var(--ud-text-muted)] leading-relaxed">
                <ShieldCheck
                  className="w-4 h-4 text-[var(--ud-olive)] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>
                  Every workspace tool stays protected inside your private student account and syncs automatically to the database.
                </span>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

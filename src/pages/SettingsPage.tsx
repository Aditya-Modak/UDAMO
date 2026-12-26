import type { User } from 'firebase/auth';
import {
  Check,
  Cloud,
  HardDrive,
  Loader2,
  LogIn,
  LogOut,
  Moon,
  Sun,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type { SyncStatus } from '../components/AppShell';
import { PWAInstallButton } from '../components/PWAInstallButton';
import type { ExplanationLevel, ThemeMode, UdamoSettings } from '../types/udamo';

interface SettingsPageProps {
  settings: UdamoSettings;
  user: User | null;
  authLoading: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  counts: {
    sessions: number;
    lessons: number;
    threads: number;
    quizzes: number;
    diagrams: number;
  };
  onUpdateSettings: (patch: Partial<UdamoSettings>) => void;
  onClearData: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

const LEVELS: Array<{
  id: ExplanationLevel;
  label: string;
  description: string;
}> = [
  {
    id: 'beginner',
    label: 'Beginner',
    description: 'Plain everyday language, gentle analogies, and defines every term first.',
  },
  {
    id: 'standard',
    label: 'Standard',
    description: 'Balanced clarity and rigor with accurate terminology and intuitive reasoning.',
  },
  {
    id: 'technical',
    label: 'Technical',
    description: 'Formal definitions, edge cases, rigorous derivations, and algorithmic precision.',
  },
  {
    id: 'exam',
    label: 'Exam',
    description: 'Concise, full-marks model answer structure highlighting units and key pitfalls.',
  },
];

function userInitials(user: User): string {
  const source = user.displayName || user.email || 'S';
  const parts = source.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function SettingsPage({
  settings,
  user,
  authLoading,
  syncStatus,
  syncError,
  counts,
  onUpdateSettings,
  onClearData,
  onOpenAuth,
  onLogout,
}: SettingsPageProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearedNotice, setClearedNotice] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const handleThemeSelect = (theme: ThemeMode) => {
    onUpdateSettings({ theme });
  };

  const handleConfirmClear = () => {
    onClearData();
    setConfirmClear(false);
    setClearedNotice(true);
    setTimeout(() => setClearedNotice(false), 3500);
  };

  const totalItems =
    counts.sessions +
    counts.lessons +
    counts.threads +
    counts.quizzes +
    counts.diagrams;

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[var(--ud-text)]">
          Settings
        </h1>
        <p className="text-sm text-[var(--ud-text-muted)]">
          Manage your student account, reading appearance, explanation depth, and saved study data.
        </p>
      </div>

      {/* Account & Cloud Sync */}
      <section className="ud-card p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--ud-text)]">
            Account &amp; Cloud Sync
          </h2>
          <p className="text-xs text-[var(--ud-text-muted)]">
            Sign in with Google to save your sessions, chats, quizzes, and diagrams to the database across devices.
          </p>
        </div>

        {syncError && (
          <div
            role="alert"
            className="rounded-[var(--ud-radius-sm)] border border-[var(--ud-danger-border)] bg-[var(--ud-danger-bg)] px-4 py-3 text-xs leading-relaxed text-[var(--ud-danger)]"
          >
            {syncError}
          </div>
        )}

        {user ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[var(--ud-radius-sm)] border border-[var(--ud-border)] bg-[var(--ud-surface-muted)] p-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {user.photoURL && !avatarFailed ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Student account'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-11 h-11 rounded-full object-cover border border-[var(--ud-border-strong)] shrink-0"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="w-11 h-11 rounded-full bg-[var(--ud-primary)] text-[var(--ud-primary-fg)] font-semibold text-sm inline-flex items-center justify-center shrink-0"
                >
                  {userInitials(user)}
                </span>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--ud-text)] truncate">
                  {user.displayName || 'Student'}
                </p>
                {user.email && (
                  <p className="text-xs text-[var(--ud-text-muted)] truncate">
                    {user.email}
                  </p>
                )}
                <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--ud-primary)] mt-1">
                  {syncStatus === 'syncing' ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                      <span>Syncing with database...</span>
                    </>
                  ) : syncStatus === 'error' ? (
                    <span className="text-[var(--ud-danger)]">Sync paused — check connection</span>
                  ) : (
                    <>
                      <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Connected to database</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={authLoading}
              onClick={onLogout}
              className="ud-btn-secondary inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Log out</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[var(--ud-radius-sm)] border border-[var(--ud-border)] bg-[var(--ud-surface-muted)] p-4">
            <div className="flex items-start gap-3">
              <HardDrive
                className="w-5 h-5 text-[var(--ud-olive)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-[var(--ud-text)]">
                  Sign in required
                </p>
                <p className="text-xs text-[var(--ud-text-muted)] mt-0.5 leading-relaxed">
                  Please sign in with Google to access UDAMO and sync your study data.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={authLoading}
              onClick={onOpenAuth}
              className="ud-btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm shrink-0 cursor-pointer"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Log in</span>
            </button>
          </div>
        )}

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ud-border)]">
          <p className="text-xs text-[var(--ud-text-muted)]">
            Install UDAMO on your phone, tablet, or desktop to open it like a standalone web app.
          </p>
          <PWAInstallButton />
        </div>
      </section>

      {/* Theme */}
      <section className="ud-card p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--ud-text)]">Appearance</h2>
          <p className="text-xs text-[var(--ud-text-muted)]">
            Your theme preference is remembered between visits.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          {(
            [
              {
                id: 'light' as ThemeMode,
                label: 'Light mode',
                desc: 'Warm Ivory & Deep Forest Green',
                icon: Sun,
              },
              {
                id: 'dark' as ThemeMode,
                label: 'Dark mode',
                desc: 'Deep Moss & Sage accents',
                icon: Moon,
              },
            ]
          ).map((opt) => {
            const Icon = opt.icon;
            const active = settings.theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleThemeSelect(opt.id)}
                className={`flex items-start justify-between gap-3 p-4 rounded-[var(--ud-radius-sm)] border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--ud-primary)] bg-[var(--ud-highlight)] text-[var(--ud-highlight-fg)]'
                    : 'border-[var(--ud-border)] bg-[var(--ud-surface)] text-[var(--ud-text)] hover:bg-[var(--ud-surface-muted)]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <Icon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold">{opt.label}</p>
                    <p className="text-xs opacity-80 mt-0.5">{opt.desc}</p>
                  </div>
                </div>
                {active && <Check className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </section>

      {/* Explanation Level */}
      <section className="ud-card p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--ud-text)]">
            Explanation Level
          </h2>
          <p className="text-xs text-[var(--ud-text-muted)]">
            Applies across Question Solver, AI Tutor, Quizzes, and Visual Studio.
          </p>
        </div>

        <div role="radiogroup" aria-label="Explanation level" className="grid sm:grid-cols-2 gap-3">
          {LEVELS.map((lvl) => {
            const active = settings.explanationLevel === lvl.id;
            return (
              <button
                key={lvl.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onUpdateSettings({ explanationLevel: lvl.id })}
                className={`text-left p-4 rounded-[var(--ud-radius-sm)] border transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--ud-primary)] bg-[var(--ud-highlight)] text-[var(--ud-highlight-fg)]'
                    : 'border-[var(--ud-border)] bg-[var(--ud-surface)] text-[var(--ud-text)] hover:bg-[var(--ud-surface-muted)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{lvl.label}</p>
                  {active && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
                </div>
                <p className="text-xs opacity-85 mt-1 leading-relaxed">
                  {lvl.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Saved Data */}
      <section className="ud-card p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--ud-text)]">
            Saved Study Data
          </h2>
          <p className="text-xs text-[var(--ud-text-muted)]">
            {user
              ? 'Stored securely in your personal cloud database.'
              : 'Stored locally in your browser via localStorage.'}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
          {[
            { label: 'Sessions', value: counts.sessions },
            { label: 'Lessons', value: counts.lessons },
            { label: 'Tutor Chats', value: counts.threads },
            { label: 'Quizzes', value: counts.quizzes },
            { label: 'Diagrams', value: counts.diagrams },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-[var(--ud-radius-sm)] bg-[var(--ud-surface-muted)] p-3"
            >
              <p className="text-lg font-bold font-mono tabular-nums text-[var(--ud-text)]">
                {stat.value}
              </p>
              <p className="text-[11px] text-[var(--ud-text-muted)]">{stat.label}</p>
            </div>
          ))}
        </div>

        {clearedNotice && (
          <p
            role="status"
            className="text-xs font-medium text-[var(--ud-highlight-fg)] bg-[var(--ud-highlight)] rounded-[var(--ud-radius-sm)] px-3.5 py-2.5"
          >
            All saved study data has been cleared. Your theme preference was kept.
          </p>
        )}

        {!confirmClear ? (
          <button
            type="button"
            disabled={totalItems === 0}
            onClick={() => setConfirmClear(true)}
            className="ud-btn-secondary inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm cursor-pointer"
          >
            <Trash2 className="w-4 h-4 text-[var(--ud-danger)]" aria-hidden="true" />
            <span>Clear saved data</span>
          </button>
        ) : (
          <div
            role="alertdialog"
            aria-label="Confirm clearing saved data"
            className="rounded-[var(--ud-radius-sm)] border border-[var(--ud-danger-border)] bg-[var(--ud-danger-bg)] p-4 space-y-3"
          >
            <p className="text-sm font-medium text-[var(--ud-text)]">
              Remove all {totalItems} saved item{totalItems === 1 ? '' : 's'} (sessions, lessons, tutor chats, quiz attempts, and diagrams)? This cannot be undone.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleConfirmClear}
                className="px-4 py-2 rounded-[var(--ud-radius-sm)] bg-[var(--ud-danger)] text-white text-xs font-semibold cursor-pointer hover:opacity-90"
              >
                Yes, clear all data
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="ud-btn-secondary px-4 py-2 text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

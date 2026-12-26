import type { User } from 'firebase/auth';
import {
  BarChart3,
  BookOpen,
  GitBranch,
  GraduationCap,
  HelpCircle,
  Home,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Mountain,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import type { ActiveFocusState } from './FocusAscentTimer';
import { PWAInstallButton } from './PWAInstallButton';
import { ThemeToggle } from './ThemeToggle';
import { UdamoLogo } from './UdamoLogo';
import type { AppRoute, ThemeMode } from '../types/udamo';
import { formatFocusTime } from '../utils/focusAscent';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

type WorkspaceRoute = Exclude<AppRoute, 'landing' | 'makers' | 'contact'>;

interface NavItem {
  id: WorkspaceRoute;
  label: string;
  shortLabel: string;
  icon: typeof Home;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: Home },
  { id: 'learn', label: 'Learn Studio', shortLabel: 'Learn', icon: GraduationCap },
  { id: 'tutor', label: 'AI Tutor', shortLabel: 'Tutor', icon: MessageSquare },
  { id: 'solver', label: 'Question Solver', shortLabel: 'Solver', icon: BookOpen },
  { id: 'quizzes', label: 'Quizzes', shortLabel: 'Quiz', icon: HelpCircle },
  { id: 'visual', label: 'Visual Studio', shortLabel: 'Visuals', icon: GitBranch },
  { id: 'progress', label: 'Progress', shortLabel: 'Progress', icon: BarChart3 },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

const MOBILE_BOTTOM_IDS = new Set<AppRoute>([
  'dashboard',
  'learn',
  'solver',
  'tutor',
  'progress',
]);

interface AppShellProps {
  route: WorkspaceRoute;
  onNavigate: (route: AppRoute) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  user: User | null;
  authLoading: boolean;
  syncStatus: SyncStatus;
  onOpenAuth: () => void;
  onLogout: () => void;
  activeFocus?: ActiveFocusState;
  lockNotice?: string | null;
  onDismissLockNotice?: () => void;
  children: ReactNode;
}

function getInitials(user: User): string {
  const source = user.displayName || user.email || 'S';
  const parts = source.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function UserAvatar({
  user,
  size = 'sm',
}: {
  user: User;
  size?: 'sm' | 'xs';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const dim = size === 'xs' ? 'w-7 h-7 text-[11px]' : 'w-8 h-8 text-xs';

  if (user.photoURL && !imgFailed) {
    return (
      <img
        src={user.photoURL}
        alt={user.displayName || 'Student account'}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${dim} rounded-full object-cover border border-[var(--ud-border-strong)] shrink-0`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${dim} rounded-full bg-[var(--ud-primary)] text-[var(--ud-primary-fg)] font-semibold inline-flex items-center justify-center shrink-0`}
    >
      {getInitials(user)}
    </span>
  );
}

function syncLabelText(status: SyncStatus): string {
  if (status === 'syncing') return 'Syncing...';
  if (status === 'error') return 'Sync issue';
  return 'Synced';
}

export function AppShell({
  route,
  onNavigate,
  theme,
  onToggleTheme,
  user,
  authLoading,
  syncStatus,
  onOpenAuth,
  onLogout,
  activeFocus,
  lockNotice,
  onDismissLockNotice,
  children,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeItem = NAV_ITEMS.find((item) => item.id === route) ?? NAV_ITEMS[0];
  const isFocusLive =
    activeFocus?.status === 'running' || activeFocus?.status === 'paused';

  return (
    <div className="min-h-screen bg-[var(--ud-bg)] text-[var(--ud-text)] flex">
      {/* Desktop Collapsible Sidebar */}
      <aside
        aria-label="Workspace navigation"
        className={`hidden md:flex flex-col shrink-0 border-r border-[var(--ud-border)] bg-[var(--ud-surface)] sticky top-0 h-screen transition-[width] duration-200 ${
          collapsed ? 'w-[76px]' : 'w-[248px]'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--ud-border)]">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            aria-label="Back to UDAMO home page"
            className="inline-flex items-center cursor-pointer rounded-[var(--ud-radius-sm)] p-1 hover:bg-[var(--ud-surface-muted)]"
          >
            <UdamoLogo compact={collapsed} size="sm" />
          </button>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              className="ud-btn-ghost p-1.5 cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto ud-scrollbar">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                title={collapsed ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-[var(--ud-radius-sm)] text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[var(--ud-primary)] text-[var(--ud-primary-fg)]'
                    : 'text-[var(--ud-text-muted)] hover:bg-[var(--ud-highlight)] hover:text-[var(--ud-highlight-fg)]'
                } ${collapsed ? 'justify-center px-2' : ''}`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {isFocusLive && activeFocus && (
          <div className="px-3 pb-2">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              title={activeFocus.topic || 'Open active Ascent Focus Timer'}
              className={`w-full rounded-[var(--ud-radius-sm)] border border-[var(--ud-gold)] bg-[var(--ud-gold-bg)] text-[var(--ud-text)] cursor-pointer transition-colors hover:opacity-95 ${
                collapsed ? 'p-2 flex flex-col items-center gap-0.5' : 'px-3 py-2 flex items-center justify-between gap-2'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                {activeFocus.lockEnabled ? (
                  <Lock className="w-3.5 h-3.5 text-[var(--ud-gold-text)] shrink-0" aria-hidden="true" />
                ) : (
                  <Mountain className="w-3.5 h-3.5 text-[var(--ud-gold-text)] shrink-0" aria-hidden="true" />
                )}
                {!collapsed && (
                  <span className="text-[11px] font-semibold truncate">
                    {activeFocus.topic || 'Climbing'}
                  </span>
                )}
              </span>
              <span className="text-[11px] font-bold font-mono tabular-nums shrink-0">
                {formatFocusTime(activeFocus.remainingSec)}
              </span>
            </button>
          </div>
        )}

        <div className="p-3 border-t border-[var(--ud-border)] space-y-2">
          {collapsed ? (
            <div className="flex flex-col items-center gap-1.5">
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('settings')}
                    title={user.displayName || user.email || 'Account'}
                    aria-label="Open account settings"
                    className="rounded-full p-0.5 hover:bg-[var(--ud-surface-muted)] cursor-pointer"
                  >
                    <UserAvatar user={user} size="sm" />
                  </button>
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={onLogout}
                    title="Log out"
                    aria-label="Log out"
                    className="ud-btn-ghost p-2 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={onOpenAuth}
                  title="Log in"
                  aria-label="Log in"
                  className="ud-btn-ghost p-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              <ThemeToggle theme={theme} onToggle={onToggleTheme} />
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
                className="ud-btn-ghost p-2 cursor-pointer"
              >
                <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <>
              {user ? (
                <div className="rounded-[var(--ud-radius-sm)] bg-[var(--ud-surface-muted)] border border-[var(--ud-border)] p-2.5 space-y-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('settings')}
                    className="w-full flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                  >
                    <UserAvatar user={user} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[var(--ud-text)] truncate">
                        {user.displayName || 'Student'}
                      </p>
                      <p className="text-[11px] text-[var(--ud-text-muted)] truncate">
                        {syncLabelText(syncStatus)}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={onLogout}
                    className="w-full ud-btn-secondary py-1.5 px-2.5 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Log out</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={onOpenAuth}
                  className="w-full ud-btn-primary py-2 px-3 text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Log in to sync</span>
                </button>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onNavigate('makers')}
                  className="ud-btn-ghost py-1.5 px-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Creators</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('contact')}
                  className="ud-btn-ghost py-1.5 px-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Contact</span>
                </button>
              </div>

              <PWAInstallButton className="w-full" />

              <ThemeToggle
                theme={theme}
                onToggle={onToggleTheme}
                showLabel
                className="w-full justify-start px-3"
              />
            </>
          )}
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/40 cursor-pointer"
          />
          <div className="relative z-10 w-[264px] max-w-[82vw] bg-[var(--ud-surface)] border-r border-[var(--ud-border)] flex flex-col h-full">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[var(--ud-border)]">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('landing');
                }}
                className="cursor-pointer"
              >
                <UdamoLogo size="sm" />
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="ud-btn-ghost p-2 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-3 rounded-[var(--ud-radius-sm)] text-sm font-medium cursor-pointer ${
                      active
                        ? 'bg-[var(--ud-primary)] text-[var(--ud-primary-fg)]'
                        : 'text-[var(--ud-text-muted)] hover:bg-[var(--ud-highlight)] hover:text-[var(--ud-highlight-fg)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-3 border-t border-[var(--ud-border)] space-y-2">
              {user ? (
                <div className="rounded-[var(--ud-radius-sm)] bg-[var(--ud-surface-muted)] border border-[var(--ud-border)] p-2.5 space-y-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar user={user} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[var(--ud-text)] truncate">
                        {user.displayName || 'Student'}
                      </p>
                      <p className="text-[11px] text-[var(--ud-text-muted)] truncate">
                        {syncLabelText(syncStatus)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full ud-btn-secondary py-1.5 px-2.5 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Log out</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth();
                  }}
                  className="w-full ud-btn-primary py-2.5 px-3 text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Log in to sync</span>
                </button>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate('makers');
                  }}
                  className="ud-btn-ghost py-2 px-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Creators</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate('contact');
                  }}
                  className="ud-btn-ghost py-2 px-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Contact</span>
                </button>
              </div>

              <ThemeToggle
                theme={theme}
                onToggle={onToggleTheme}
                showLabel
                className="w-full justify-start px-3"
              />
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Mobile Top Header */}
        <header className="md:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between border-b border-[var(--ud-border)] bg-[var(--ud-surface)]/95 backdrop-blur-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="ud-btn-ghost p-2 -ml-2 cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <span className="text-sm font-semibold text-[var(--ud-text)] truncate">
              {activeItem.label}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {isFocusLive && activeFocus && (
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                aria-label={`Active focus climb: ${formatFocusTime(activeFocus.remainingSec)} remaining`}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--ud-radius-sm)] border border-[var(--ud-gold)] bg-[var(--ud-gold-bg)] text-[11px] font-bold font-mono tabular-nums text-[var(--ud-text)] cursor-pointer"
              >
                {activeFocus.lockEnabled ? (
                  <Lock className="w-3 h-3 text-[var(--ud-gold-text)]" aria-hidden="true" />
                ) : (
                  <Mountain className="w-3 h-3 text-[var(--ud-gold-text)]" aria-hidden="true" />
                )}
                <span>{formatFocusTime(activeFocus.remainingSec)}</span>
              </button>
            )}
            {user ? (
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                aria-label="Account settings"
                className="rounded-full p-0.5 cursor-pointer"
              >
                <UserAvatar user={user} size="xs" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                aria-label="Log in"
                className="ud-btn-ghost p-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8 pb-24 md:pb-10 max-w-6xl w-full mx-auto">
          {lockNotice && route !== 'dashboard' && (
            <div
              role="status"
              className="mb-5 rounded-[var(--ud-radius-sm)] border border-[var(--ud-gold)] bg-[var(--ud-gold-bg)] px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-[var(--ud-text)]"
            >
              <span className="inline-flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[var(--ud-gold-text)] shrink-0" aria-hidden="true" />
                <span>{lockNotice}</span>
              </span>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="text-xs font-semibold text-[var(--ud-primary)] hover:underline cursor-pointer"
                >
                  Open timer
                </button>
                {onDismissLockNotice && (
                  <button
                    type="button"
                    onClick={onDismissLockNotice}
                    className="text-xs font-semibold underline cursor-pointer"
                  >
                    Dismiss
                  </button>
                )}
              </div>
            </div>
          )}
          {children}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Quick mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-15 border-t border-[var(--ud-border)] bg-[var(--ud-surface)]/98 backdrop-blur-sm grid grid-cols-5"
        >
          {NAV_ITEMS.filter((item) => MOBILE_BOTTOM_IDS.has(item.id)).map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
                  active ? 'text-[var(--ud-primary)]' : 'text-[var(--ud-text-muted)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-full px-1">{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

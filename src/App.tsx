import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppShell, type SyncStatus } from './components/AppShell';
import { AuthGate } from './components/AuthGate';
import { AuthModal } from './components/AuthModal';
import type { ActiveFocusState } from './components/FocusAscentTimer';
import { FocusDistractionOverlay } from './components/FocusDistractionOverlay';
import { OfflineIndicator } from './components/OfflineIndicator';
import { auth, googleProvider, testConnection } from './lib/firebase';
import { AiTutorPage } from './pages/AiTutorPage';
import { ContactPage } from './pages/ContactPage';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';
import { LearnStudioPage } from './pages/LearnStudioPage';
import { MakersPage } from './pages/MakersPage';
import { ProgressPage } from './pages/ProgressPage';
import { QuestionSolverPage } from './pages/QuestionSolverPage';
import { QuizzesPage } from './pages/QuizzesPage';
import { SettingsPage } from './pages/SettingsPage';
import { VisualStudioPage } from './pages/VisualStudioPage';
import {
  clearAllUserDataRemote,
  deleteDiagramRemote,
  deleteLessonRemote,
  deleteThreadRemote,
  ensureUserDocuments,
  loadAllUserDataRemote,
  saveQuizAttemptRemote,
  saveUserSettingsRemote,
  upsertDiagramRemote,
  upsertLessonRemote,
  upsertSessionRemote,
  upsertThreadRemote,
} from './services/dbService';
import type {
  AppRoute,
  DiagramSpec,
  LessonModule,
  PendingHandoff,
  QuizAttempt,
  StudySession,
  TutorThread,
  UdamoSettings,
} from './types/udamo';
import {
  clampDurationMinutes,
  formatFocusTime,
  type FocusRecord,
} from './utils/focusAscent';
import { computeProgressStats } from './utils/progress';
import {
  clearAllUdamoData,
  clearFocusHistory,
  loadFocusHistory,
  loadSettings,
  saveFocusHistory,
  saveSettings,
} from './utils/storage';

const INITIAL_FOCUS_STATE: ActiveFocusState = {
  status: 'idle',
  topic: '',
  durationSec: 25 * 60,
  remainingSec: 25 * 60,
  lockEnabled: true,
  distractions: 0,
  awaySinceMs: null,
  lastCompletedRecord: null,
};

function getInitialRoute(): AppRoute {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return 'dashboard';
    }
    const view = params.get('view');
    if (
      view === 'dashboard' ||
      view === 'learn' ||
      view === 'tutor' ||
      view === 'solver' ||
      view === 'quizzes' ||
      view === 'visual' ||
      view === 'progress' ||
      view === 'settings' ||
      view === 'makers' ||
      view === 'contact'
    ) {
      return view;
    }
  } catch {
    // ignore URL parsing errors
  }
  return 'landing';
}

function mapAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in window was closed before finishing. Try again whenever you are ready.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the sign-in popup. Please allow popups for this site and try again.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Another sign-in window is already open.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not authorized in Firebase Authentication settings yet.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while signing in. Check your connection and try again.';
  }
  return 'Could not sign in right now. Please try again.';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(getInitialRoute);
  const [settings, setSettings] = useState<UdamoSettings>(() => loadSettings());
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [threads, setThreads] = useState<TutorThread[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttempt[]>([]);
  const [diagrams, setDiagrams] = useState<DiagramSpec[]>([]);
  const [lessons, setLessons] = useState<LessonModule[]>([]);
  const [focusHistory, setFocusHistory] = useState<FocusRecord[]>([]);
  const [pendingHandoff, setPendingHandoff] = useState<PendingHandoff | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);

  const [focus, setFocus] = useState<ActiveFocusState>(INITIAL_FOCUS_STATE);
  const [distractionOpen, setDistractionOpen] = useState(false);
  const [lockNotice, setLockNotice] = useState<string | null>(null);

  const userRef = useRef<User | null>(null);
  const settingsRef = useRef<UdamoSettings>(settings);
  const threadsRef = useRef<TutorThread[]>(threads);
  const diagramsRef = useRef<DiagramSpec[]>(diagrams);
  const lessonsRef = useRef<LessonModule[]>(lessons);
  const focusRef = useRef<ActiveFocusState>(focus);
  const focusEndTimestampRef = useRef<number | null>(null);
  const syncInFlightRef = useRef(0);
  const syncFailedRef = useRef(false);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    threadsRef.current = threads;
  }, [threads]);

  useEffect(() => {
    diagramsRef.current = diagrams;
  }, [diagrams]);

  useEffect(() => {
    lessonsRef.current = lessons;
  }, [lessons]);

  useEffect(() => {
    focusRef.current = focus;
  }, [focus]);

  const isFocusLocked =
    (focus.status === 'running' || focus.status === 'paused') &&
    focus.lockEnabled;

  // Verify Firestore connectivity on boot
  useEffect(() => {
    void testConnection();
  }, []);

  // Keep <html> .dark class in sync with theme preference and persist locally
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveSettings(settings);
  }, [settings]);

  // Close AuthModal on Escape key
  useEffect(() => {
    if (!authModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAuthModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen]);

  const finishFocusSession = useCallback(
    (completedEarly: boolean) => {
      focusEndTimestampRef.current = null;
      setDistractionOpen(false);
      setLockNotice(null);

      const current = focusRef.current;
      const elapsedSec = Math.max(0, current.durationSec - current.remainingSec);
      const completedMinutes = completedEarly
        ? Math.max(1, Math.round(elapsedSec / 60))
        : Math.max(1, Math.round(current.durationSec / 60));

      const record: FocusRecord = {
        id:
          typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : `focus-${Date.now()}`,
        topic: current.topic.trim(),
        durationMinutes: Math.max(1, Math.round(current.durationSec / 60)),
        completedMinutes,
        distractions: current.distractions,
        locked: current.lockEnabled,
        completedAt: new Date().toISOString(),
      };

      const uid = userRef.current?.uid;
      setFocusHistory((prev) => {
        const next = [record, ...prev].slice(0, 200);
        if (uid) saveFocusHistory(uid, next);
        return next;
      });

      setFocus({
        ...current,
        status: 'completed',
        remainingSec: 0,
        awaySinceMs: null,
        lastCompletedRecord: record,
      });
    },
    []
  );

  // Accurate monotonic tick loop for the running Focus Ascent Timer
  useEffect(() => {
    if (focus.status !== 'running') return;
    if (focusEndTimestampRef.current === null) {
      focusEndTimestampRef.current = Date.now() + focusRef.current.remainingSec * 1000;
    }

    const timer = window.setInterval(() => {
      const endTs = focusEndTimestampRef.current;
      if (endTs === null) return;
      const nextRemaining = Math.max(0, Math.ceil((endTs - Date.now()) / 1000));
      setFocus((prev) => {
        if (prev.status !== 'running' || prev.remainingSec === nextRemaining) return prev;
        return { ...prev, remainingSec: nextRemaining };
      });
      if (nextRemaining <= 0) {
        window.clearInterval(timer);
        finishFocusSession(false);
      }
    }, 500);

    return () => window.clearInterval(timer);
  }, [finishFocusSession, focus.status]);

  // Warn user before closing/refreshing tab while Focus Lock is active
  useEffect(() => {
    if (!isFocusLocked) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isFocusLocked]);

  // Detect leaving the UDAMO tab/app during Focus Lock Mode and pause the climb
  useEffect(() => {
    if (focus.status !== 'running' || !focus.lockEnabled) return;

    const handleLeave = () => {
      if (focusRef.current.status !== 'running' || !focusRef.current.lockEnabled) {
        return;
      }
      const endTs = focusEndTimestampRef.current;
      const remaining =
        endTs !== null
          ? Math.max(1, Math.ceil((endTs - Date.now()) / 1000))
          : focusRef.current.remainingSec;
      focusEndTimestampRef.current = null;
      setFocus((prev) => {
        if (prev.status !== 'running') return prev;
        return {
          ...prev,
          status: 'paused',
          remainingSec: remaining,
          distractions: prev.distractions + 1,
          awaySinceMs: Date.now(),
        };
      });
      setDistractionOpen(true);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        handleLeave();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [focus.lockEnabled, focus.status]);

  // Sync Firebase Auth state & load Firestore records
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;

      if (!nextUser) {
        setUser(null);
        setAuthReady(true);
        setSyncStatus('idle');
        setSyncError(null);
        setSessions([]);
        setThreads([]);
        setQuizAttempts([]);
        setDiagrams([]);
        setLessons([]);
        setFocusHistory([]);
        threadsRef.current = [];
        diagramsRef.current = [];
        lessonsRef.current = [];
        focusEndTimestampRef.current = null;
        setFocus(INITIAL_FOCUS_STATE);
        setDistractionOpen(false);
        setLockNotice(null);
        return;
      }

      setUser(nextUser);
      setAuthReady(true);
      setAuthModalOpen(false);
      setAuthError(null);
      syncFailedRef.current = false;
      setSyncStatus('syncing');
      setSyncError(null);
      setFocusHistory(loadFocusHistory(nextUser.uid));

      try {
        const remoteSettings = await ensureUserDocuments(
          nextUser,
          settingsRef.current
        );
        const data = await loadAllUserDataRemote(nextUser.uid);
        if (!active || auth.currentUser?.uid !== nextUser.uid) return;

        if (remoteSettings) {
          setSettings((prev) => ({ ...prev, ...remoteSettings }));
        }
        setSessions(data.sessions);
        setThreads(data.threads);
        setQuizAttempts(data.quizzes);
        setDiagrams(data.diagrams);
        setLessons(data.lessons);
        threadsRef.current = data.threads;
        diagramsRef.current = data.diagrams;
        lessonsRef.current = data.lessons;
        setSyncStatus('synced');
      } catch (error) {
        if (!active) return;
        console.error('Failed to sync account data:', error);
        setSyncStatus('error');
        setSyncError('Could not load your saved cloud data. Please check your connection.');
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const runRemoteSync = useCallback(async (task: () => Promise<void>) => {
    syncInFlightRef.current += 1;
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      await task();
      syncInFlightRef.current = Math.max(0, syncInFlightRef.current - 1);
      if (syncInFlightRef.current === 0 && !syncFailedRef.current) {
        setSyncStatus('synced');
      }
    } catch (error) {
      syncInFlightRef.current = Math.max(0, syncInFlightRef.current - 1);
      syncFailedRef.current = true;
      console.error('Cloud sync failed:', error);
      setSyncStatus('error');
      setSyncError('Some changes could not be saved to the database.');
    }
  }, []);

  const handleOpenAuth = useCallback(() => {
    setAuthError(null);
    setAuthModalOpen(true);
  }, []);

  const handleSignInGoogle = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setAuthModalOpen(false);
    } catch (error) {
      setAuthError(mapAuthError(error));
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleLogout = useCallback(async () => {
    if (isFocusLocked) {
      setLockNotice(
        `Focus Lock is active (${formatFocusTime(
          focusRef.current.remainingSec
        )} left). Complete your topic or hold to abandon your climb before logging out.`
      );
      return;
    }
    setAuthLoading(true);
    setSyncError(null);
    try {
      await signOut(auth);
      setUser(null);
      setSyncStatus('idle');
      setSessions([]);
      setThreads([]);
      setQuizAttempts([]);
      setDiagrams([]);
      setLessons([]);
      setFocusHistory([]);
      threadsRef.current = [];
      diagramsRef.current = [];
      lessonsRef.current = [];
      focusEndTimestampRef.current = null;
      setFocus(INITIAL_FOCUS_STATE);
      setDistractionOpen(false);
      setLockNotice(null);
      setRoute('landing');
    } catch (error) {
      console.error('Sign out failed:', error);
      setSyncError('Could not sign out right now. Please try again.');
    } finally {
      setAuthLoading(false);
    }
  }, [isFocusLocked]);

  const handleToggleTheme = useCallback(() => {
    setSettings((prev) => {
      const next: UdamoSettings = {
        ...prev,
        theme: prev.theme === 'dark' ? 'light' : 'dark',
      };
      const uid = userRef.current?.uid;
      if (uid) {
        void runRemoteSync(() => saveUserSettingsRemote(uid, next));
      }
      return next;
    });
  }, [runRemoteSync]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<UdamoSettings>) => {
      setSettings((prev) => {
        const next: UdamoSettings = { ...prev, ...patch };
        const uid = userRef.current?.uid;
        if (uid) {
          void runRemoteSync(() => saveUserSettingsRemote(uid, next));
        }
        return next;
      });
    },
    [runRemoteSync]
  );

  const handleSaveSession = useCallback(
    (session: StudySession) => {
      const uid = userRef.current?.uid;
      if (!uid) return;
      setSessions((prev) => {
        const filtered = prev.filter((s) => s.id !== session.id);
        return [session, ...filtered].slice(0, 100);
      });
      void runRemoteSync(() => upsertSessionRemote(uid, session));
    },
    [runRemoteSync]
  );

  const handleSaveThreads = useCallback(
    (nextThreads: TutorThread[]) => {
      const uid = userRef.current?.uid;
      if (!uid) return;
      const prevThreads = threadsRef.current;
      threadsRef.current = nextThreads;
      setThreads(nextThreads);

      const prevMap = new Map(prevThreads.map((t) => [t.id, t]));
      const nextIds = new Set(nextThreads.map((t) => t.id));
      const deleted = prevThreads.filter((t) => !nextIds.has(t.id));
      const changed = nextThreads.filter((t) => {
        const old = prevMap.get(t.id);
        if (!old) return true;
        return (
          old.updatedAt !== t.updatedAt ||
          old.title !== t.title ||
          old.messages.length !== t.messages.length ||
          old.messages[old.messages.length - 1]?.content !==
            t.messages[t.messages.length - 1]?.content
        );
      });

      if (deleted.length > 0 || changed.length > 0) {
        void runRemoteSync(async () => {
          await Promise.all([
            ...deleted.map((t) => deleteThreadRemote(uid, t.id)),
            ...changed.map((t) => upsertThreadRemote(uid, t)),
          ]);
        });
      }
    },
    [runRemoteSync]
  );

  const handleSaveQuizAttempt = useCallback(
    (attempt: QuizAttempt) => {
      const uid = userRef.current?.uid;
      if (!uid) return;
      setQuizAttempts((prev) => [attempt, ...prev].slice(0, 100));
      void runRemoteSync(() => saveQuizAttemptRemote(uid, attempt));
    },
    [runRemoteSync]
  );

  const handleSaveDiagrams = useCallback(
    (nextDiagrams: DiagramSpec[]) => {
      const uid = userRef.current?.uid;
      if (!uid) return;
      const prevDiagrams = diagramsRef.current;
      diagramsRef.current = nextDiagrams;
      setDiagrams(nextDiagrams);

      const prevIds = new Set(prevDiagrams.map((d) => d.id));
      const nextIds = new Set(nextDiagrams.map((d) => d.id));
      const deleted = prevDiagrams.filter((d) => !nextIds.has(d.id));
      const added = nextDiagrams.filter((d) => !prevIds.has(d.id));

      if (deleted.length > 0 || added.length > 0) {
        void runRemoteSync(async () => {
          await Promise.all([
            ...deleted.map((d) => deleteDiagramRemote(uid, d.id)),
            ...added.map((d) => upsertDiagramRemote(uid, d)),
          ]);
        });
      }
    },
    [runRemoteSync]
  );

  const handleSaveLessons = useCallback(
    (nextLessons: LessonModule[]) => {
      const uid = userRef.current?.uid;
      if (!uid) return;
      const prevLessons = lessonsRef.current;
      lessonsRef.current = nextLessons;
      setLessons(nextLessons);

      const prevMap = new Map(prevLessons.map((l) => [l.id, l]));
      const nextIds = new Set(nextLessons.map((l) => l.id));
      const deleted = prevLessons.filter((l) => !nextIds.has(l.id));
      const changed = nextLessons.filter((l) => {
        const old = prevMap.get(l.id);
        if (!old) return true;
        return old.updatedAt !== l.updatedAt;
      });

      if (deleted.length > 0 || changed.length > 0) {
        void runRemoteSync(async () => {
          await Promise.all([
            ...deleted.map((l) => deleteLessonRemote(uid, l.id)),
            ...changed.map((l) => upsertLessonRemote(uid, l)),
          ]);
        });
      }
    },
    [runRemoteSync]
  );

  const handleClearData = useCallback(() => {
    const uid = userRef.current?.uid;
    syncFailedRef.current = false;
    threadsRef.current = [];
    diagramsRef.current = [];
    lessonsRef.current = [];
    setSessions([]);
    setThreads([]);
    setQuizAttempts([]);
    setDiagrams([]);
    setLessons([]);
    setFocusHistory([]);
    if (uid) {
      clearFocusHistory(uid);
      void runRemoteSync(() => clearAllUserDataRemote(uid));
    } else {
      clearAllUdamoData();
    }
  }, [runRemoteSync]);

  const handleHandoff = useCallback((handoff: PendingHandoff) => {
    setPendingHandoff(handoff);
    setRoute(handoff.target);
    window.scrollTo({ top: 0 });
  }, []);

  const handleConsumeHandoff = useCallback(() => {
    setPendingHandoff(null);
  }, []);

  const handleNavigate = useCallback(
    (nextRoute: AppRoute) => {
      if (
        (nextRoute === 'landing' ||
          nextRoute === 'makers' ||
          nextRoute === 'contact') &&
        isFocusLocked
      ) {
        setLockNotice(
          `Focus Lock is active (${formatFocusTime(
            focusRef.current.remainingSec
          )} left). Stay inside UDAMO to study or hold to abandon your climb.`
        );
        return;
      }
      setRoute(nextRoute);
      window.scrollTo({ top: 0 });
    },
    [isFocusLocked]
  );

  // Focus Ascent Timer handlers
  const handleStartFocus = useCallback(
    ({
      topic,
      durationMinutes,
      lockEnabled,
    }: {
      topic: string;
      durationMinutes: number;
      lockEnabled: boolean;
    }) => {
      const safeMins = clampDurationMinutes(durationMinutes);
      const durationSec = safeMins * 60;
      focusEndTimestampRef.current = Date.now() + durationSec * 1000;
      setLockNotice(null);
      setDistractionOpen(false);
      setFocus({
        status: 'running',
        topic,
        durationSec,
        remainingSec: durationSec,
        lockEnabled,
        distractions: 0,
        awaySinceMs: null,
        lastCompletedRecord: null,
      });
    },
    []
  );

  const handleToggleFocusPause = useCallback(() => {
    setFocus((prev) => {
      if (prev.status === 'running') {
        const endTs = focusEndTimestampRef.current;
        const remaining =
          endTs !== null
            ? Math.max(1, Math.ceil((endTs - Date.now()) / 1000))
            : prev.remainingSec;
        focusEndTimestampRef.current = null;
        return { ...prev, status: 'paused', remainingSec: remaining };
      }
      if (prev.status === 'paused') {
        focusEndTimestampRef.current = Date.now() + prev.remainingSec * 1000;
        setDistractionOpen(false);
        return { ...prev, status: 'running', awaySinceMs: null };
      }
      return prev;
    });
  }, []);

  const handleResumeFromDistraction = useCallback(() => {
    setDistractionOpen(false);
    setFocus((prev) => {
      if (prev.status !== 'paused') return prev;
      focusEndTimestampRef.current = Date.now() + prev.remainingSec * 1000;
      return { ...prev, status: 'running', awaySinceMs: null };
    });
  }, []);

  const handleAbandonFocus = useCallback(() => {
    focusEndTimestampRef.current = null;
    setDistractionOpen(false);
    setLockNotice(null);
    setFocus((prev) => ({
      ...INITIAL_FOCUS_STATE,
      lockEnabled: prev.lockEnabled,
    }));
  }, []);

  const handleResetFocus = useCallback(() => {
    focusEndTimestampRef.current = null;
    setDistractionOpen(false);
    setLockNotice(null);
    setFocus((prev) => ({
      ...INITIAL_FOCUS_STATE,
      lockEnabled: prev.lockEnabled,
    }));
  }, []);

  const handleUpdateDraftFocusLock = useCallback((lockEnabled: boolean) => {
    setFocus((prev) => ({ ...prev, lockEnabled }));
  }, []);

  const topicSuggestions = useMemo(() => {
    const names = new Set<string>();
    for (const lesson of lessons) {
      if (lesson.title) names.add(lesson.title);
      for (const c of lesson.concepts.slice(0, 3)) {
        if (!c.mastered && c.title) names.add(c.title);
      }
    }
    return Array.from(names).slice(0, 8);
  }, [lessons]);

  const stats = useMemo(
    () =>
      computeProgressStats({
        sessions,
        quizzes: quizAttempts,
        threads,
        diagrams,
        lessons,
      }),
    [diagrams, lessons, quizAttempts, sessions, threads]
  );

  // Compulsory login gate for every workspace route (Landing, Who Made It, and Contact stay public)
  const isPublicRoute =
    route === 'landing' || route === 'makers' || route === 'contact';
  const requiresAuthGate = !isPublicRoute && !user;

  return (
    <>
      {route === 'landing' ? (
        <LandingPage
          theme={settings.theme}
          onToggleTheme={handleToggleTheme}
          onStartApp={(target = 'dashboard') => handleNavigate(target)}
          user={user}
          onOpenAuth={handleOpenAuth}
          onLogout={handleLogout}
        />
      ) : route === 'makers' ? (
        <MakersPage
          theme={settings.theme}
          onToggleTheme={handleToggleTheme}
          onNavigate={handleNavigate}
          isSignedIn={Boolean(user)}
        />
      ) : route === 'contact' ? (
        <ContactPage
          theme={settings.theme}
          onToggleTheme={handleToggleTheme}
          onNavigate={handleNavigate}
          user={user}
        />
      ) : requiresAuthGate ? (
        <AuthGate
          theme={settings.theme}
          loading={authLoading}
          checkingSession={!authReady}
          error={authError}
          onToggleTheme={handleToggleTheme}
          onSignInGoogle={handleSignInGoogle}
          onBackHome={() => setRoute('landing')}
        />
      ) : (
        <AppShell
          route={route}
          onNavigate={handleNavigate}
          theme={settings.theme}
          onToggleTheme={handleToggleTheme}
          user={user}
          authLoading={authLoading}
          syncStatus={syncStatus}
          onOpenAuth={handleOpenAuth}
          onLogout={handleLogout}
          activeFocus={focus}
          lockNotice={lockNotice}
          onDismissLockNotice={() => setLockNotice(null)}
        >
          {route === 'dashboard' && (
            <DashboardPage
              stats={stats}
              sessions={sessions}
              focus={focus}
              focusHistory={focusHistory}
              topicSuggestions={topicSuggestions}
              lockNotice={lockNotice}
              onDismissLockNotice={() => setLockNotice(null)}
              onStartFocus={handleStartFocus}
              onToggleFocusPause={handleToggleFocusPause}
              onCompleteFocusTopic={() => finishFocusSession(true)}
              onAbandonFocus={handleAbandonFocus}
              onResetFocus={handleResetFocus}
              onUpdateDraftFocusLock={handleUpdateDraftFocusLock}
              onHandoff={handleHandoff}
              onNavigate={handleNavigate}
            />
          )}

          {route === 'learn' && (
            <LearnStudioPage
              explanationLevel={settings.explanationLevel}
              lessons={lessons}
              onSaveLessons={handleSaveLessons}
              onSaveSession={handleSaveSession}
              pendingHandoff={pendingHandoff}
              onConsumeHandoff={handleConsumeHandoff}
              onHandoff={handleHandoff}
            />
          )}

          {route === 'solver' && (
            <QuestionSolverPage
              explanationLevel={settings.explanationLevel}
              sessions={sessions}
              pendingHandoff={pendingHandoff}
              onConsumeHandoff={handleConsumeHandoff}
              onSaveSession={handleSaveSession}
              onHandoff={handleHandoff}
            />
          )}

          {route === 'tutor' && (
            <AiTutorPage
              explanationLevel={settings.explanationLevel}
              threads={threads}
              onSaveThreads={handleSaveThreads}
              onSaveSession={handleSaveSession}
              pendingHandoff={pendingHandoff}
              onConsumeHandoff={handleConsumeHandoff}
              onHandoff={handleHandoff}
            />
          )}

          {route === 'quizzes' && (
            <QuizzesPage
              explanationLevel={settings.explanationLevel}
              attempts={quizAttempts}
              onSaveAttempt={handleSaveQuizAttempt}
              onSaveSession={handleSaveSession}
              pendingHandoff={pendingHandoff}
              onConsumeHandoff={handleConsumeHandoff}
              onHandoff={handleHandoff}
            />
          )}

          {route === 'visual' && (
            <VisualStudioPage
              explanationLevel={settings.explanationLevel}
              diagrams={diagrams}
              onSaveDiagrams={handleSaveDiagrams}
              onSaveSession={handleSaveSession}
              pendingHandoff={pendingHandoff}
              onConsumeHandoff={handleConsumeHandoff}
              onHandoff={handleHandoff}
            />
          )}

          {route === 'progress' && (
            <ProgressPage
              stats={stats}
              onNavigate={handleNavigate}
              onHandoff={handleHandoff}
            />
          )}

          {route === 'settings' && (
            <SettingsPage
              settings={settings}
              user={user}
              authLoading={authLoading}
              syncStatus={syncStatus}
              syncError={syncError}
              counts={{
                sessions: sessions.length,
                lessons: lessons.length,
                threads: threads.length,
                quizzes: quizAttempts.length,
                diagrams: diagrams.length,
              }}
              onUpdateSettings={handleUpdateSettings}
              onClearData={handleClearData}
              onOpenAuth={handleOpenAuth}
              onLogout={handleLogout}
            />
          )}
        </AppShell>
      )}

      <FocusDistractionOverlay
        open={distractionOpen && Boolean(user)}
        topic={focus.topic}
        remainingSec={focus.remainingSec}
        distractions={focus.distractions}
        onResume={handleResumeFromDistraction}
      />

      <AuthModal
        open={authModalOpen}
        loading={authLoading}
        error={authError}
        onClose={() => setAuthModalOpen(false)}
        onSignInGoogle={handleSignInGoogle}
      />

      <OfflineIndicator />
    </>
  );
}

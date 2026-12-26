import type { User } from 'firebase/auth';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  FileSearch,
  GitBranch,
  HelpCircle,
  Layers,
  LogIn,
  LogOut,
  MessageSquare,
  SlidersHorizontal,
} from 'lucide-react';
import { useState } from 'react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { ThemeToggle } from '../components/ThemeToggle';
import { UdamoLogo } from '../components/UdamoLogo';
import type { AppRoute, ThemeMode } from '../types/udamo';

interface LandingPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onStartApp: (route?: AppRoute) => void;
  user?: User | null;
  onOpenAuth?: () => void;
  onLogout?: () => void;
}

const SIX_STEPS = [
  {
    num: '01',
    title: 'Input',
    description: 'Type a question, paste study notes, or upload a .txt, .pdf, or image of your sheet.',
  },
  {
    num: '02',
    title: 'Understand',
    description: 'Follow structured explanations that clarify why each formula, rule, or line of code applies.',
  },
  {
    num: '03',
    title: 'Visualize',
    description: 'Turn dense concepts into clean flowcharts, mind maps, timelines, and algorithm steps.',
  },
  {
    num: '04',
    title: 'Interact',
    description: 'Ask follow-ups with the AI Tutor using quick pivots like Simplify or Another Example.',
  },
  {
    num: '05',
    title: 'Practice',
    description: 'Generate targeted quizzes from your exact topic or notes and review every explanation.',
  },
  {
    num: '06',
    title: 'Improve',
    description: 'Track real accuracy over time, spot weak concepts, and focus your next study session.',
  },
];

const PRICING_TIERS = [
  {
    id: 'free',
    name: 'Free',
    audience: 'For everyday self-learners',
    price: '$0',
    cadence: 'Available now',
    description: 'Core study workspace synced to your student account.',
    features: [
      'Question Solver with 4 answer modes',
      'Multi-question paper detection',
      'Context-aware AI Tutor chat',
      'Quizzes with detailed explanations',
      'Visual Studio SVG diagrams',
      'Real progress charts & streak tracking',
    ],
    actionLabel: 'Start Learning Free',
    isOpen: true,
  },
  {
    id: 'pro',
    name: 'Pro',
    audience: 'For dedicated students',
    price: '$9',
    cadence: 'Planned monthly',
    description: 'Deeper study archives and expanded paper workflows when released.',
    features: [
      'Everything in Free',
      'Cloud sync across devices',
      'Higher daily batch-solving limits',
      'Export full study guides to PDF',
      'Spaced-repetition review queues',
    ],
    actionLabel: 'Not open yet',
    isOpen: false,
  },
  {
    id: 'premium',
    name: 'Premium',
    audience: 'For intensive exam prep',
    price: '$19',
    cadence: 'Planned monthly',
    description: 'Long-form syllabus planning and collaborative study rooms when released.',
    features: [
      'Everything in Pro',
      'Full-semester exam roadmaps',
      'Priority model capacity',
      'Shared study notebooks',
      'Custom rubric grading templates',
    ],
    actionLabel: 'Not open yet',
    isOpen: false,
  },
];

type PreviewTab = 'steps' | 'visual' | 'check';

export function LandingPage({
  theme,
  onToggleTheme,
  onStartApp,
  user = null,
  onOpenAuth,
  onLogout,
}: LandingPageProps) {
  const [previewTab, setPreviewTab] = useState<PreviewTab>('steps');
  const [planNotice, setPlanNotice] = useState<string | null>(null);
  const [checkChoice, setCheckChoice] = useState<string | null>(null);

  return (
    <div className="min-h-screen bg-[var(--ud-bg)] text-[var(--ud-text)] flex flex-col">
      {/* Sticky Top Bar — clean 3-zone contract */}
      <header className="sticky top-0 z-40 border-b border-[var(--ud-border)] bg-[var(--ud-bg)]/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <a
            href="#top"
            className="inline-flex items-center whitespace-nowrap shrink-0"
            aria-label="UDAMO Home"
          >
            <UdamoLogo />
          </a>

          <nav
            aria-label="Primary"
            className="hidden lg:flex items-center gap-4 xl:gap-6 text-[13px] xl:text-sm font-medium text-[var(--ud-text-muted)]"
          >
            <a
              href="#problem"
              className="hover:text-[var(--ud-text)] transition-colors whitespace-nowrap shrink-0"
            >
              Problem
            </a>
            <a
              href="#how-it-works"
              className="hover:text-[var(--ud-text)] transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#features"
              className="hover:text-[var(--ud-text)] transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#pricing"
              className="hover:text-[var(--ud-text)] transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <button
              type="button"
              onClick={() => onStartApp('makers')}
              className="hover:text-[var(--ud-text)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Who Made It
            </button>
            <button
              type="button"
              onClick={() => onStartApp('contact')}
              className="hover:text-[var(--ud-text)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Contact Us
            </button>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            {user && onLogout ? (
              <button
                type="button"
                aria-label="Log out"
                title="Log out"
                onClick={onLogout}
                className="ud-btn-secondary inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs sm:text-sm whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Log out</span>
              </button>
            ) : onOpenAuth ? (
              <button
                type="button"
                aria-label="Log in"
                title="Log in"
                onClick={onOpenAuth}
                className="ud-btn-secondary inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs sm:text-sm whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Log in</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => onStartApp('dashboard')}
              className="ud-btn-primary px-3 sm:px-4 py-2 text-xs sm:text-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start Learning Free
            </button>
          </div>
        </div>

        {/* Always-visible compact navigation bar for preview panes, tablets, and mobile (< 1024px) */}
        <nav
          aria-label="Quick navigation"
          className="lg:hidden border-t border-[var(--ud-border)] bg-[var(--ud-bg)]/95 overflow-x-auto ud-scrollbar"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-8 h-10 flex items-center sm:justify-center gap-5 text-xs font-medium text-[var(--ud-text-muted)]">
            <a
              href="#problem"
              className="hover:text-[var(--ud-text)] transition-colors whitespace-nowrap shrink-0"
            >
              Problem
            </a>
            <a
              href="#how-it-works"
              className="hover:text-[var(--ud-text)] transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#features"
              className="hover:text-[var(--ud-text)] transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#pricing"
              className="hover:text-[var(--ud-text)] transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <button
              type="button"
              onClick={() => onStartApp('makers')}
              className="hover:text-[var(--ud-text)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Who Made It
            </button>
            <button
              type="button"
              onClick={() => onStartApp('contact')}
              className="hover:text-[var(--ud-text)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Contact Us
            </button>
          </div>
        </nav>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-14 pb-20 lg:pt-20 lg:pb-24">
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            <div className="lg:col-span-6 space-y-6">
              <p className="text-sm font-medium text-[var(--ud-olive)] tracking-wide">
                Calm, step-by-step AI learning
              </p>
              <h1
                className="font-bold tracking-[-0.025em] text-[var(--ud-text)] leading-[1.08]"
                style={{
                  fontSize: 'clamp(2.35rem, 4.4vw, 3.8rem)',
                  textWrap: 'balance',
                }}
              >
                Don&apos;t Just Watch. Understand.
              </h1>
              <p className="text-base sm:text-lg leading-[1.68] text-[var(--ud-text-muted)] max-w-xl">
                UDAMO teaches the reasoning behind every formula, paragraph, and line of code. Upload a question, explore interactive diagrams, talk through doubts, and practice until it clicks.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onStartApp('dashboard')}
                  className="ud-btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm whitespace-nowrap cursor-pointer"
                >
                  <span>Start Learning Free</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <a
                  href="#how-it-works"
                  className="ud-btn-secondary inline-flex items-center justify-center px-6 py-3 text-sm whitespace-nowrap"
                >
                  Explore UDAMO
                </a>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--ud-text-muted)] pt-1">
                {user ? (
                  <>
                    <span>
                      Signed in as{' '}
                      <strong className="font-semibold text-[var(--ud-text)]">
                        {user.displayName || user.email || 'Student'}
                      </strong>
                    </span>
                    {onLogout && (
                      <button
                        type="button"
                        onClick={onLogout}
                        className="inline-flex items-center gap-1 font-medium text-[var(--ud-primary)] hover:underline cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Log out</span>
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <span>Free student account required · Synced to cloud</span>
                    {onOpenAuth && (
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="inline-flex items-center gap-1 font-medium text-[var(--ud-primary)] hover:underline cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Sign in now</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Interactive Teaching Preview Mockup */}
            <div className="lg:col-span-6">
              <div className="ud-card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--ud-border)] bg-[var(--ud-surface-muted)]">
                  <span className="text-xs font-medium text-[var(--ud-text-muted)]">
                    Sample Lesson · Kinematics
                  </span>
                  <div
                    role="tablist"
                    aria-label="Lesson preview mode"
                    className="flex items-center gap-1 p-0.5 rounded-[var(--ud-radius-sm)] bg-[var(--ud-bg)] border border-[var(--ud-border)]"
                  >
                    {(
                      [
                        { id: 'steps', label: 'Steps' },
                        { id: 'visual', label: 'Diagram' },
                        { id: 'check', label: 'Quick Check' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        role="tab"
                        aria-selected={previewTab === tab.id}
                        type="button"
                        onClick={() => setPreviewTab(tab.id)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-[6px] whitespace-nowrap cursor-pointer transition-colors ${
                          previewTab === tab.id
                            ? 'bg-[var(--ud-surface)] text-[var(--ud-text)] shadow-sm'
                            : 'text-[var(--ud-text-muted)] hover:text-[var(--ud-text)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-6 space-y-5 min-h-[340px]">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-[var(--ud-olive)]">
                      Question
                    </p>
                    <p className="text-sm sm:text-[15px] font-medium leading-relaxed text-[var(--ud-text)]">
                      A cyclist accelerates uniformly from 4 m/s to 12 m/s in 4 seconds. How far does the cyclist travel?
                    </p>
                  </div>

                  {previewTab === 'steps' && (
                    <div className="space-y-4 pt-2 border-t border-[var(--ud-border)]">
                      <div className="grid grid-cols-2 gap-3 text-xs sm:text-sm">
                        <div className="rounded-[var(--ud-radius-sm)] bg-[var(--ud-surface-muted)] p-3">
                          <p className="font-semibold text-[var(--ud-text)] mb-1">Given</p>
                          <p className="text-[var(--ud-text-muted)] font-mono tabular-nums leading-snug">
                            u = 4 m/s<br />
                            v = 12 m/s · t = 4 s
                          </p>
                        </div>
                        <div className="rounded-[var(--ud-radius-sm)] bg-[var(--ud-surface-muted)] p-3">
                          <p className="font-semibold text-[var(--ud-text)] mb-1">Unknown</p>
                          <p className="text-[var(--ud-text-muted)] font-mono">
                            s (displacement in m)
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-[var(--ud-primary)]">
                          Formula &amp; Why It Applies
                        </p>
                        <p className="text-sm text-[var(--ud-text)] leading-relaxed">
                          Because acceleration is constant, the average velocity sits halfway between start and end speed: <code className="font-mono text-xs px-1 py-0.5 rounded bg-[var(--ud-highlight)] text-[var(--ud-highlight-fg)]">s = ((u + v) / 2) × t</code>.
                        </p>
                      </div>

                      <div className="rounded-[var(--ud-radius-sm)] bg-[var(--ud-highlight)] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--ud-highlight-fg)]">
                          ((4 + 12) / 2) × 4 = 8 × 4
                        </span>
                        <span className="text-sm font-bold text-[var(--ud-highlight-fg)] font-mono tabular-nums">
                          s = 32 m
                        </span>
                      </div>
                    </div>
                  )}

                  {previewTab === 'visual' && (
                    <div className="pt-2 border-t border-[var(--ud-border)] space-y-3">
                      <p className="text-xs font-semibold text-[var(--ud-primary)]">
                        Concept Flow
                      </p>
                      <svg
                        viewBox="0 0 460 170"
                        className="w-full h-auto block"
                        role="img"
                        aria-label="Average velocity concept diagram"
                      >
                        <defs>
                          <marker id="hero-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--ud-olive)" />
                          </marker>
                        </defs>
                        <rect x="8" y="24" width="124" height="58" rx="8" fill="var(--ud-surface-muted)" stroke="var(--ud-border-strong)" />
                        <text x="70" y="49" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--ud-text)">Uniform Change</text>
                        <text x="70" y="66" textAnchor="middle" fontSize="10" fill="var(--ud-text-muted)">4 → 12 m/s</text>

                        <line x1="132" y1="53" x2="164" y2="53" stroke="var(--ud-olive)" strokeWidth="1.5" markerEnd="url(#hero-arrow)" />

                        <rect x="168" y="24" width="124" height="58" rx="8" fill="var(--ud-highlight)" stroke="var(--ud-primary)" />
                        <text x="230" y="49" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--ud-highlight-fg)">Average Speed</text>
                        <text x="230" y="66" textAnchor="middle" fontSize="10" fill="var(--ud-highlight-fg)">(4 + 12) / 2 = 8 m/s</text>

                        <line x1="292" y1="53" x2="324" y2="53" stroke="var(--ud-olive)" strokeWidth="1.5" markerEnd="url(#hero-arrow)" />

                        <rect x="328" y="24" width="124" height="58" rx="8" fill="var(--ud-gold-bg)" stroke="var(--ud-gold)" />
                        <text x="390" y="49" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--ud-text)">Distance Covered</text>
                        <text x="390" y="66" textAnchor="middle" fontSize="10" fill="var(--ud-text)">8 m/s × 4 s = 32 m</text>

                        <line x1="24" y1="142" x2="436" y2="142" stroke="var(--ud-border-strong)" strokeWidth="1.2" />
                        <polygon points="48,142 48,124 220,104 220,142" fill="var(--ud-highlight)" opacity="0.85" />
                        <line x1="48" y1="124" x2="220" y2="104" stroke="var(--ud-primary)" strokeWidth="2" />
                        <text x="134" y="135" textAnchor="middle" fontSize="10" fill="var(--ud-highlight-fg)" fontWeight="600">Area = 32 m</text>
                        <text x="330" y="128" textAnchor="middle" fontSize="11" fill="var(--ud-text-muted)">Area under v-t trapezoid = displacement</text>
                      </svg>
                    </div>
                  )}

                  {previewTab === 'check' && (
                    <div className="pt-2 border-t border-[var(--ud-border)] space-y-3">
                      <p className="text-sm font-medium text-[var(--ud-text)]">
                        Why could we average 4 m/s and 12 m/s directly here?
                      </p>
                      <div className="space-y-2">
                        {[
                          { id: 'a', text: 'Because the time interval was exactly 4 seconds.' },
                          { id: 'b', text: 'Because the acceleration was uniform (constant).' },
                          { id: 'c', text: 'Because speed always doubles when moving downhill.' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setCheckChoice(opt.id)}
                            className={`w-full text-left px-3.5 py-2.5 rounded-[var(--ud-radius-sm)] border text-xs sm:text-sm transition-colors cursor-pointer ${
                              checkChoice === opt.id
                                ? opt.id === 'b'
                                  ? 'border-[var(--ud-primary)] bg-[var(--ud-highlight)] text-[var(--ud-highlight-fg)] font-medium'
                                  : 'border-[var(--ud-danger-border)] bg-[var(--ud-danger-bg)] text-[var(--ud-text)]'
                                : 'border-[var(--ud-border)] bg-[var(--ud-surface)] hover:bg-[var(--ud-surface-muted)] text-[var(--ud-text)]'
                            }`}
                          >
                            {opt.text}
                          </button>
                        ))}
                      </div>
                      {checkChoice && (
                        <p className="text-xs leading-relaxed text-[var(--ud-text-muted)] pt-1">
                          {checkChoice === 'b'
                            ? 'Correct. Constant acceleration makes velocity change linearly, so the midpoint speed equals the true time-average.'
                            : 'Not quite. Averaging start and end speed only works when velocity changes at a steady, uniform rate.'}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Problem Section */}
        <section
          id="problem"
          className="border-y border-[var(--ud-border)] bg-[var(--ud-surface)] py-20"
        >
          <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-12">
            <div className="max-w-2xl space-y-3">
              <p className="text-sm font-medium text-[var(--ud-olive)]">
                The problem
              </p>
              <h2
                className="text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-[var(--ud-text)] leading-tight"
                style={{ textWrap: 'balance' }}
              >
                Learning shouldn&apos;t feel like memorizing.
              </h2>
              <p className="text-base leading-relaxed text-[var(--ud-text-muted)]">
                Watching solved videos and copying final answers creates familiarity, not mastery. When the question changes slightly on an exam, memorized shortcuts fall apart.
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-8">
              <div className="rounded-[var(--ud-radius)] border border-[var(--ud-border)] bg-[var(--ud-surface-muted)] p-7 space-y-4">
                <h3 className="text-lg font-semibold text-[var(--ud-text)]">
                  Passive studying
                </h3>
                <ul className="space-y-3 text-sm leading-relaxed text-[var(--ud-text-muted)]">
                  <li>Skips straight to the final formula or code snippet without stating why it applies.</li>
                  <li>Drops or ignores half a worksheet when you paste several questions at once.</li>
                  <li>Repeats the same textbook definition when you ask for a clearer explanation.</li>
                  <li>Leaves you guessing which concepts still need practice before a test.</li>
                </ul>
              </div>

              <div className="rounded-[var(--ud-radius)] border border-[var(--ud-primary)] bg-[var(--ud-highlight)] p-7 space-y-4">
                <h3 className="text-lg font-semibold text-[var(--ud-highlight-fg)]">
                  Learning with UDAMO
                </h3>
                <ul className="space-y-3 text-sm leading-relaxed text-[var(--ud-highlight-fg)]">
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Explains givens, formula reasoning, intermediate steps, and sanity checks.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Detects and numbers every question in an uploaded paper, flagging unclear parts honestly.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Shifts perspective on demand with fresh examples, analogies, and SVG concept maps.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Tracks genuine quiz performance to point you directly toward weak topics.</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Six Steps Section */}
        <section id="how-it-works" className="max-w-6xl mx-auto px-5 sm:px-8 py-20 space-y-12">
          <div className="max-w-2xl space-y-3">
            <p className="text-sm font-medium text-[var(--ud-olive)]">
              How it works
            </p>
            <h2
              className="text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-[var(--ud-text)]"
              style={{ textWrap: 'balance' }}
            >
              Six calm steps from confusion to clarity.
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
            {SIX_STEPS.map((step) => (
              <div
                key={step.num}
                className="border-t border-[var(--ud-border-strong)] pt-5 space-y-2.5"
              >
                <span className="text-sm font-semibold font-mono tabular-nums text-[var(--ud-olive)]">
                  {step.num}
                </span>
                <h3 className="text-lg font-semibold text-[var(--ud-text)]">
                  {step.title}
                </h3>
                <p className="text-sm leading-relaxed text-[var(--ud-text-muted)]">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Features Asymmetric Grid */}
        <section
          id="features"
          className="border-y border-[var(--ud-border)] bg-[var(--ud-surface)] py-20"
        >
          <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-12">
            <div className="max-w-2xl space-y-3">
              <p className="text-sm font-medium text-[var(--ud-olive)]">
                Workspace
              </p>
              <h2
                className="text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-[var(--ud-text)]"
                style={{ textWrap: 'balance' }}
              >
                Everything built to deepen real understanding.
              </h2>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              <div className="ud-card md:col-span-2 p-7 space-y-4">
                <BookOpen className="w-5 h-5 text-[var(--ud-olive)]" aria-hidden="true" />
                <h3 className="text-xl font-semibold text-[var(--ud-text)]">
                  Adaptive Question Solver
                </h3>
                <p className="text-sm leading-relaxed text-[var(--ud-text-muted)] max-w-xl">
                  Switch between Quick Answer, Step-by-Step, Teach Me From Basics, and Exam-Ready. Numerical problems show givens, formula rationale, units, and a check. Code questions show approach, sample I/O, and complexity. Multiple-choice items explain why every distractor is wrong.
                </p>
                <button
                  type="button"
                  onClick={() => onStartApp('solver')}
                  className="ud-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
                >
                  <span>Open Question Solver</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="ud-card p-7 space-y-3">
                <FileSearch className="w-5 h-5 text-[var(--ud-olive)]" aria-hidden="true" />
                <h3 className="text-lg font-semibold text-[var(--ud-text)]">
                  Multi-Question Papers
                </h3>
                <p className="text-sm leading-relaxed text-[var(--ud-text-muted)]">
                  Long sheets are scanned in overlapping batches so no question is quietly dropped. Solve them one by one or all together, with clear flags on anything unreadable.
                </p>
              </div>

              <div className="ud-card p-7 space-y-3">
                <MessageSquare className="w-5 h-5 text-[var(--ud-olive)]" aria-hidden="true" />
                <h3 className="text-lg font-semibold text-[var(--ud-text)]">
                  Context-Aware AI Tutor
                </h3>
                <p className="text-sm leading-relaxed text-[var(--ud-text-muted)]">
                  Keep full conversation context with one-click pivots: Explain differently, Another example, Simplify, Explain with a diagram, and Test my understanding.
                </p>
              </div>

              <div className="ud-card p-7 space-y-3">
                <HelpCircle className="w-5 h-5 text-[var(--ud-olive)]" aria-hidden="true" />
                <h3 className="text-lg font-semibold text-[var(--ud-text)]">
                  Structured Quizzes
                </h3>
                <p className="text-sm leading-relaxed text-[var(--ud-text-muted)]">
                  Generate validated MCQ, True/False, Fill in the Blank, or Short Answer sets with topic-wise scoring and instant reasoning feedback.
                </p>
              </div>

              <div className="ud-card p-7 space-y-3">
                <GitBranch className="w-5 h-5 text-[var(--ud-olive)]" aria-hidden="true" />
                <h3 className="text-lg font-semibold text-[var(--ud-text)]">
                  Visual Studio
                </h3>
                <p className="text-sm leading-relaxed text-[var(--ud-text-muted)]">
                  Interactive flowcharts, mind maps, timelines, and algorithm steps rendered safely as crisp SVG with node-by-node explanations and export.
                </p>
              </div>

              <div className="ud-card md:col-span-2 p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="space-y-2.5 max-w-lg">
                  <BarChart3 className="w-5 h-5 text-[var(--ud-olive)]" aria-hidden="true" />
                  <h3 className="text-lg font-semibold text-[var(--ud-text)]">
                    Honest Progress Analytics
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--ud-text-muted)]">
                    Charts and study suggestions built strictly from your saved quizzes and sessions — never placeholder scores or fabricated streaks.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onStartApp('progress')}
                  className="ud-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>View Progress</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="ud-card p-7 space-y-3">
                <SlidersHorizontal className="w-5 h-5 text-[var(--ud-olive)]" aria-hidden="true" />
                <h3 className="text-lg font-semibold text-[var(--ud-text)]">
                  Depth Controls
                </h3>
                <p className="text-sm leading-relaxed text-[var(--ud-text-muted)]">
                  Tailor every explanation to Beginner, Standard, Technical, or Exam level inside Settings.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section id="pricing" className="max-w-6xl mx-auto px-5 sm:px-8 py-20 space-y-12">
          <div className="max-w-2xl space-y-3">
            <p className="text-sm font-medium text-[var(--ud-olive)]">
              Plans
            </p>
            <h2
              className="text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-[var(--ud-text)]"
              style={{ textWrap: 'balance' }}
            >
              Start free with the complete learning workspace.
            </h2>
            <p className="text-sm sm:text-base text-[var(--ud-text-muted)]">
              No payment processing is active. Paid plans (Pro and Premium) are not open yet — everything in the Free plan is available today.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 items-stretch">
            {PRICING_TIERS.map((tier) => (
              <div
                key={tier.id}
                className={`ud-card p-7 flex flex-col justify-between gap-6 ${
                  tier.id === 'free' ? 'border-[var(--ud-primary)]' : ''
                }`}
              >
                <div className="space-y-5">
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-xl font-bold text-[var(--ud-text)]">
                        {tier.name}
                      </h3>
                      <span className="text-xs font-medium text-[var(--ud-text-muted)]">
                        {tier.cadence}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--ud-text-muted)]">
                      {tier.audience}
                    </p>
                  </div>

                  <div className="flex items-baseline gap-1.5">
                    <span className="text-4xl font-bold font-mono tabular-nums text-[var(--ud-text)]">
                      {tier.price}
                    </span>
                    {tier.price !== '$0' && (
                      <span className="text-sm text-[var(--ud-text-muted)]">/month</span>
                    )}
                  </div>

                  <p className="text-sm leading-relaxed text-[var(--ud-text-muted)]">
                    {tier.description}
                  </p>

                  <ul className="space-y-2.5 text-sm text-[var(--ud-text)] border-t border-[var(--ud-border)] pt-5">
                    {tier.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check
                          className="w-4 h-4 text-[var(--ud-olive)] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {tier.isOpen ? (
                  <button
                    type="button"
                    onClick={() => onStartApp('dashboard')}
                    className="ud-btn-primary w-full py-2.5 text-sm cursor-pointer"
                  >
                    {tier.actionLabel}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setPlanNotice(
                        `${tier.name} is not open yet. No payment is collected — you can use all Free workspace features right now.`
                      )
                    }
                    className="ud-btn-secondary w-full py-2.5 text-sm cursor-pointer"
                  >
                    {tier.actionLabel}
                  </button>
                )}
              </div>
            ))}
          </div>

          {planNotice && (
            <div
              role="status"
              className="rounded-[var(--ud-radius-sm)] border border-[var(--ud-border)] bg-[var(--ud-highlight)] px-4 py-3 text-sm text-[var(--ud-highlight-fg)] flex flex-wrap items-center justify-between gap-3"
            >
              <span>{planNotice}</span>
              <button
                type="button"
                onClick={() => setPlanNotice(null)}
                className="text-xs font-semibold underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
        </section>

        {/* Final CTA */}
        <section className="border-t border-[var(--ud-border)] bg-[var(--ud-surface)] py-20">
          <div className="max-w-3xl mx-auto px-5 sm:px-8 text-center space-y-6">
            <Layers className="w-6 h-6 text-[var(--ud-olive)] mx-auto" aria-hidden="true" />
            <h2
              className="text-3xl sm:text-4xl font-bold tracking-[-0.02em] text-[var(--ud-text)]"
              style={{ textWrap: 'balance' }}
            >
              Your next learning breakthrough starts here.
            </h2>
            <p className="text-base text-[var(--ud-text-muted)] max-w-xl mx-auto leading-relaxed">
              Bring one question you have been struggling with. Work through the reasoning step by step and leave with real understanding.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onStartApp('dashboard')}
                className="ud-btn-primary inline-flex items-center gap-2 px-7 py-3.5 text-sm cursor-pointer"
              >
                <span>Start Learning Free</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[var(--ud-border)] bg-[var(--ud-bg)] py-10">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <UdamoLogo size="sm" />
            <p className="text-xs text-[var(--ud-text-muted)]">
              Don&apos;t just watch. Understand.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[var(--ud-text-muted)]">
            <a href="#problem" className="hover:text-[var(--ud-text)]">Problem</a>
            <a href="#how-it-works" className="hover:text-[var(--ud-text)]">How It Works</a>
            <a href="#features" className="hover:text-[var(--ud-text)]">Features</a>
            <a href="#pricing" className="hover:text-[var(--ud-text)]">Pricing</a>
            <button
              type="button"
              onClick={() => onStartApp('makers')}
              className="hover:text-[var(--ud-text)] cursor-pointer"
            >
              Who Made It
            </button>
            <button
              type="button"
              onClick={() => onStartApp('contact')}
              className="hover:text-[var(--ud-text)] cursor-pointer"
            >
              Contact Us
            </button>
            {user && onLogout ? (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1 hover:text-[var(--ud-text)] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Log out</span>
              </button>
            ) : onOpenAuth ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1 hover:text-[var(--ud-text)] cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Log in</span>
              </button>
            ) : null}
            <PWAInstallButton variant="ghost" className="px-2.5 py-1.5" />
            <ThemeToggle theme={theme} onToggle={onToggleTheme} showLabel />
          </div>
        </div>
        <div className="max-w-6xl mx-auto px-5 sm:px-8 mt-6 pt-5 border-t border-[var(--ud-border)] text-xs text-[var(--ud-text-muted)]">
          © {new Date().getFullYear()} UDAMO. Calm, step-by-step AI learning workspace.
        </div>
      </footer>
    </div>
  );
}

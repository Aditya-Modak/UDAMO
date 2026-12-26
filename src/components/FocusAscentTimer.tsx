import {
  CheckCircle2,
  Lock,
  Maximize2,
  Minimize2,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Unlock,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import {
  ASCENT_STAGES,
  clampDurationMinutes,
  computeCareerRank,
  computeFocusProgress,
  computeTodayFocusMinutes,
  computeTotalFocusMinutes,
  formatFocusTime,
  getAscentStage,
  type FocusRecord,
} from '../utils/focusAscent';

export interface ActiveFocusState {
  status: 'idle' | 'running' | 'paused' | 'completed';
  topic: string;
  durationSec: number;
  remainingSec: number;
  lockEnabled: boolean;
  distractions: number;
  awaySinceMs: number | null;
  lastCompletedRecord: FocusRecord | null;
}

interface FocusAscentTimerProps {
  focus: ActiveFocusState;
  history: FocusRecord[];
  topicSuggestions: string[];
  lockNotice: string | null;
  onDismissLockNotice: () => void;
  onStart: (params: { topic: string; durationMinutes: number; lockEnabled: boolean }) => void;
  onTogglePause: () => void;
  onCompleteTopic: () => void;
  onAbandon: () => void;
  onReset: () => void;
  onUpdateDraftLock: (lockEnabled: boolean) => void;
}

const PRESET_MINUTES = [15, 25, 45, 60] as const;

// Coordinates for the 5 ascending career steps in a 420x215 SVG viewport
const STEP_POINTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 56, y: 162 },
  { x: 132, y: 138 },
  { x: 210, y: 112 },
  { x: 288, y: 82 },
  { x: 364, y: 48 },
];

function interpolateClimber(progress: number): { x: number; y: number } {
  const clamped = Math.max(0, Math.min(1, progress));
  const scaled = clamped * (STEP_POINTS.length - 1);
  const idx = Math.min(STEP_POINTS.length - 2, Math.floor(scaled));
  const localT = scaled - idx;
  const a = STEP_POINTS[idx];
  const b = STEP_POINTS[idx + 1];
  return {
    x: a.x + (b.x - a.x) * localT,
    y: a.y + (b.y - a.y) * localT,
  };
}

function AscentIllustration({
  progress,
  isRunning,
  isCompleted,
}: {
  progress: number;
  isRunning: boolean;
  isCompleted: boolean;
}) {
  const uid = useId();
  const skyGradId = `ud-ascent-sky-${uid.replace(/:/g, '')}`;
  const pathGradId = `ud-ascent-path-${uid.replace(/:/g, '')}`;
  const climber = interpolateClimber(progress);
  const stageInfo = getAscentStage(progress);

  const polylinePoints = STEP_POINTS.map((p) => `${p.x},${p.y}`).join(' ');

  // Total polyline segment path for smooth stroke-dashoffset animation
  const dPath = STEP_POINTS.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  return (
    <div className="relative rounded-[var(--ud-radius-sm)] overflow-hidden border border-[var(--ud-border)] bg-[var(--ud-surface-muted)]">
      <svg
        viewBox="0 0 420 206"
        className="w-full h-auto block"
        role="img"
        aria-label={`Career ascent progress at ${Math.round(progress * 100)}%, stage ${stageInfo.current.label}`}
      >
        <defs>
          <linearGradient id={skyGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--ud-highlight)" stopOpacity="0.65" />
            <stop offset="100%" stopColor="var(--ud-surface-muted)" stopOpacity="1" />
          </linearGradient>
          <linearGradient id={pathGradId} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--ud-primary)" />
            <stop offset="70%" stopColor="var(--ud-primary)" />
            <stop offset="100%" stopColor="var(--ud-gold)" />
          </linearGradient>
        </defs>

        {/* Soft atmospheric backdrop */}
        <rect x="0" y="0" width="420" height="206" fill={`url(#${skyGradId})`} />

        {/* Subtle sun/horizon beacon behind the summit */}
        <circle
          cx="364"
          cy="48"
          r={isCompleted ? 44 : 34}
          fill="var(--ud-gold)"
          opacity={isCompleted ? 0.22 : 0.1}
        />
        <circle cx="364" cy="48" r="20" fill="var(--ud-gold)" opacity={isCompleted ? 0.28 : 0.12} />

        {/* Layered calm mountain ridges */}
        <path
          d="M 0 185 L 95 130 L 170 156 L 265 98 L 364 48 L 420 82 L 420 206 L 0 206 Z"
          fill="var(--ud-secondary)"
          opacity="0.2"
        />
        <path
          d="M 0 198 L 76 164 L 154 176 L 245 128 L 340 100 L 420 128 L 420 206 L 0 206 Z"
          fill="var(--ud-primary)"
          opacity="0.1"
        />

        {/* Architectural career terrace pillars under each milestone */}
        {STEP_POINTS.map((p, idx) => {
          const reached = progress + 0.005 >= ASCENT_STAGES[idx].minProgress;
          const colW = 54;
          const colX = p.x - colW / 2;
          return (
            <g key={ASCENT_STAGES[idx].label}>
              <rect
                x={colX}
                y={p.y + 8}
                width={colW}
                height={206 - p.y}
                rx="4"
                fill={reached ? 'var(--ud-surface)' : 'var(--ud-bg)'}
                stroke={reached ? 'var(--ud-border-strong)' : 'var(--ud-border)'}
                strokeWidth="1"
                opacity={reached ? 0.96 : 0.72}
              />
              {/* Top ledge accent */}
              <rect
                x={colX}
                y={p.y + 8}
                width={colW}
                height="4"
                rx="2"
                fill={
                  idx === ASCENT_STAGES.length - 1 && isCompleted
                    ? 'var(--ud-gold)'
                    : reached
                    ? 'var(--ud-primary)'
                    : 'var(--ud-border-strong)'
                }
                opacity={reached ? 0.85 : 0.5}
              />
              {/* Minimalist step label */}
              <text
                x={p.x}
                y={p.y + 28}
                textAnchor="middle"
                fontSize="8.5"
                fontWeight={reached ? '700' : '600'}
                fill={reached ? 'var(--ud-text)' : 'var(--ud-text-muted)'}
              >
                {ASCENT_STAGES[idx].label}
              </text>
            </g>
          );
        })}

        {/* Baseline climb track */}
        <polyline
          points={polylinePoints}
          fill="none"
          stroke="var(--ud-border-strong)"
          strokeWidth="2.5"
          strokeDasharray="4 4"
          strokeLinecap="round"
        />

        {/* Active illuminated climb trail */}
        <path
          d={dPath}
          fill="none"
          stroke={`url(#${pathGradId})`}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
          strokeDasharray="100"
          strokeDashoffset={Math.max(0, 100 - progress * 100)}
          style={{ transition: 'stroke-dashoffset 650ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />

        {/* Summit flag at peak */}
        <g transform="translate(364, 18)">
          <line
            x1="0"
            y1="26"
            x2="0"
            y2="3"
            stroke={isCompleted ? 'var(--ud-gold-text)' : 'var(--ud-olive)'}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M 0 3 L 15 8.5 L 0 14 Z"
            fill={isCompleted ? 'var(--ud-gold)' : 'var(--ud-secondary)'}
            opacity={isCompleted ? 1 : 0.8}
          />
        </g>

        {/* Step nodes */}
        {STEP_POINTS.map((p, idx) => {
          const reached = progress + 0.005 >= ASCENT_STAGES[idx].minProgress;
          const isPeak = idx === STEP_POINTS.length - 1;
          return (
            <circle
              key={`node-${idx}`}
              cx={p.x}
              cy={p.y}
              r={isPeak ? 5.5 : 4.2}
              fill={
                reached
                  ? isPeak
                    ? 'var(--ud-gold)'
                    : 'var(--ud-primary)'
                  : 'var(--ud-surface)'
              }
              stroke={reached ? 'var(--ud-surface)' : 'var(--ud-border-strong)'}
              strokeWidth="1.8"
            />
          );
        })}

        {/* Moving climber beacon */}
        <g
          transform={`translate(${climber.x}, ${climber.y})`}
          style={{ transition: 'transform 650ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        >
          {isRunning && (
            <circle
              r="14"
              fill="var(--ud-gold)"
              opacity="0.22"
            >
              <animate
                attributeName="r"
                values="9;16;9"
                dur="2.4s"
                repeatCount="indefinite"
              />
              <animate
                attributeName="opacity"
                values="0.32;0.06;0.32"
                dur="2.4s"
                repeatCount="indefinite"
              />
            </circle>
          )}
          <circle
            r="7.5"
            fill={isCompleted ? 'var(--ud-gold)' : 'var(--ud-primary)'}
            stroke="var(--ud-surface)"
            strokeWidth="2.5"
          />
          <circle r="2.6" fill={isCompleted ? 'var(--ud-text)' : 'var(--ud-gold)'} />
        </g>

        {/* Quiet corner elevation badge */}
        <g transform="translate(14, 14)">
          <rect
            x="0"
            y="0"
            width="108"
            height="24"
            rx="6"
            fill="var(--ud-surface)"
            stroke="var(--ud-border)"
            opacity="0.92"
          />
          <text
            x="10"
            y="15.5"
            fontSize="10"
            fontWeight="700"
            fill="var(--ud-text)"
          >
            {stageInfo.current.label} · {Math.round(progress * 100)}%
          </text>
        </g>
      </svg>
    </div>
  );
}

export function FocusAscentTimer({
  focus,
  history,
  topicSuggestions,
  lockNotice,
  onDismissLockNotice,
  onStart,
  onTogglePause,
  onCompleteTopic,
  onAbandon,
  onReset,
  onUpdateDraftLock,
}: FocusAscentTimerProps) {
  const [selectedMinutes, setSelectedMinutes] = useState<number>(25);
  const [topicInput, setTopicInput] = useState<string>('');
  const [holdProgress, setHoldProgress] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);

  const totalMinutes = computeTotalFocusMinutes(history);
  const todayMinutes = computeTodayFocusMinutes(history);
  const rank = computeCareerRank(totalMinutes);

  const isActive = focus.status === 'running' || focus.status === 'paused';
  const progress =
    focus.status === 'completed'
      ? 1
      : isActive
      ? computeFocusProgress(focus.durationSec, focus.remainingSec)
      : 0;
  const stageInfo = getAscentStage(progress);

  // Track Fullscreen API state gracefully
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Cleanup hold interval on unmount
  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) {
        window.clearInterval(holdTimerRef.current);
      }
    };
  }, []);

  const toggleFullscreen = async () => {
    setFullscreenError(null);
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      } else {
        setFullscreenError('Fullscreen is unavailable in this browser window.');
      }
    } catch {
      setFullscreenError('Fullscreen was blocked by the browser or preview frame.');
    }
  };

  const startHoldToAbandon = () => {
    if (holdTimerRef.current !== null) return;
    holdStartRef.current = Date.now();
    holdTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - holdStartRef.current;
      const pct = Math.min(100, (elapsed / 2500) * 100);
      setHoldProgress(pct);
      if (elapsed >= 2500) {
        if (holdTimerRef.current !== null) {
          window.clearInterval(holdTimerRef.current);
          holdTimerRef.current = null;
        }
        setHoldProgress(0);
        onAbandon();
      }
    }, 50);
  };

  const cancelHoldToAbandon = () => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldProgress(0);
  };

  const handleBeginClimb = () => {
    const mins = clampDurationMinutes(selectedMinutes);
    onStart({
      topic: topicInput.trim(),
      durationMinutes: mins,
      lockEnabled: focus.lockEnabled,
    });
  };

  const displayTime = isActive
    ? formatFocusTime(focus.remainingSec)
    : focus.status === 'completed'
    ? '00:00'
    : formatFocusTime(clampDurationMinutes(selectedMinutes) * 60);

  return (
    <section aria-label="Career Ascent Focus Timer" className="ud-card p-5 sm:p-6 space-y-5">
      {/* Header row with title & career rank */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Mountain className="w-4 h-4 text-[var(--ud-primary)]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-[var(--ud-text)]">
              Ascent Focus Timer
            </h2>
          </div>
          <p className="text-xs text-[var(--ud-text-muted)]">
            Every focused block moves you one step higher toward your goals.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen study mode'}
          aria-label={isFullscreen ? 'Exit fullscreen study mode' : 'Enter fullscreen study mode'}
          className="ud-btn-ghost p-2 cursor-pointer"
        >
          {isFullscreen ? (
            <Minimize2 className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Maximize2 className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {fullscreenError && (
        <p className="text-xs text-[var(--ud-text-muted)] bg-[var(--ud-surface-muted)] rounded-[var(--ud-radius-sm)] px-3 py-2">
          {fullscreenError}
        </p>
      )}

      {lockNotice && (
        <div
          role="status"
          className="rounded-[var(--ud-radius-sm)] border border-[var(--ud-gold)] bg-[var(--ud-gold-bg)] px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs text-[var(--ud-text)]"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-[var(--ud-gold-text)] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{lockNotice}</span>
          </div>
          <button
            type="button"
            onClick={onDismissLockNotice}
            className="font-semibold underline shrink-0 cursor-pointer"
          >
            OK
          </button>
        </div>
      )}

      {/* Unique Career Ascent SVG Illustration */}
      <AscentIllustration
        progress={progress}
        isRunning={focus.status === 'running'}
        isCompleted={focus.status === 'completed'}
      />

      {/* Timer Readout & Stage Status */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <p className="text-xs font-medium text-[var(--ud-olive)]">
            {focus.status === 'completed'
              ? 'Summit Reached'
              : isActive
              ? focus.topic || 'Deep Focus Session'
              : stageInfo.current.subtitle}
          </p>
          <p
            aria-live="polite"
            className="text-4xl font-bold font-mono tabular-nums tracking-[-0.03em] text-[var(--ud-text)] leading-none"
          >
            {displayTime}
          </p>
        </div>

        <div className="text-right space-y-1">
          <p className="text-xs font-semibold text-[var(--ud-text)]">
            {rank.title}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--ud-text-muted)]">
            {todayMinutes}m today · {totalMinutes}m total
          </p>
        </div>
      </div>

      {/* Career Elevation Progress Bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-[var(--ud-text-muted)]">
          <span>Career Elevation</span>
          <span className="font-mono tabular-nums">
            {rank.nextMinutes === null
              ? 'Max rank reached'
              : `${totalMinutes} / ${rank.nextMinutes} min to next rank`}
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-[var(--ud-surface-muted)] overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${Math.max(0, Math.min(100, rank.progressToNext * 100))}%`,
              backgroundColor: rank.nextMinutes === null ? 'var(--ud-gold)' : 'var(--ud-primary)',
            }}
          />
        </div>
      </div>

      {/* State-specific Controls */}
      {focus.status === 'idle' && (
        <div className="space-y-4 pt-1 border-t border-[var(--ud-border)]">
          {/* Topic Commitment */}
          <div className="space-y-1.5">
            <label
              htmlFor="focus-topic-input"
              className="text-xs font-medium text-[var(--ud-text)]"
            >
              Commit to a topic (optional)
            </label>
            <input
              id="focus-topic-input"
              type="text"
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
              placeholder="e.g., Master Recursion, Kinematics Chapter 3"
              list="focus-topic-suggestions"
              maxLength={80}
              className="ud-input w-full px-3.5 py-2 text-sm"
            />
            {topicSuggestions.length > 0 && (
              <datalist id="focus-topic-suggestions">
                {topicSuggestions.slice(0, 6).map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            )}
          </div>

          {/* Duration Picker */}
          <div className="flex flex-wrap items-center gap-2">
            {PRESET_MINUTES.map((mins) => {
              const active = selectedMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedMinutes(mins)}
                  className={`px-3 py-1.5 rounded-[var(--ud-radius-sm)] text-xs font-semibold font-mono tabular-nums border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--ud-primary)] text-[var(--ud-primary-fg)] border-[var(--ud-primary)]'
                      : 'bg-[var(--ud-surface)] text-[var(--ud-text)] border-[var(--ud-border)] hover:bg-[var(--ud-surface-muted)]'
                  }`}
                >
                  {mins}m
                </button>
              );
            })}
            <label className="inline-flex items-center gap-1.5 ml-auto text-xs text-[var(--ud-text-muted)]">
              <span>Custom</span>
              <input
                type="number"
                min={5}
                max={180}
                value={selectedMinutes}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) setSelectedMinutes(val);
                }}
                onBlur={() => setSelectedMinutes((m) => clampDurationMinutes(m))}
                aria-label="Custom focus minutes"
                className="ud-input w-16 px-2 py-1 text-xs font-mono tabular-nums text-center"
              />
            </label>
          </div>

          {/* Focus Lock Toggle + Honest Scope Note */}
          <div className="space-y-1.5">
            <button
              type="button"
              role="switch"
              aria-checked={focus.lockEnabled}
              onClick={() => onUpdateDraftLock(!focus.lockEnabled)}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--ud-radius-sm)] border text-left transition-colors cursor-pointer ${
                focus.lockEnabled
                  ? 'border-[var(--ud-primary)] bg-[var(--ud-highlight)] text-[var(--ud-highlight-fg)]'
                  : 'border-[var(--ud-border)] bg-[var(--ud-surface)] text-[var(--ud-text)]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {focus.lockEnabled ? (
                  <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Unlock className="w-4 h-4 shrink-0 text-[var(--ud-olive)]" aria-hidden="true" />
                )}
                <span className="text-xs font-semibold truncate">
                  Focus Lock Mode {focus.lockEnabled ? 'ON' : 'OFF'}
                </span>
              </div>
              <span className="text-[11px] font-medium shrink-0">
                {focus.lockEnabled ? 'Active' : 'Optional'}
              </span>
            </button>
            <p className="text-[11px] leading-snug text-[var(--ud-text-muted)]">
              Locks leaving UDAMO and alerts if you switch tabs. Browsers cannot block external apps.
            </p>
          </div>

          <button
            type="button"
            onClick={handleBeginClimb}
            className="ud-btn-primary w-full py-2.5 px-4 inline-flex items-center justify-center gap-2 text-sm cursor-pointer"
          >
            <Play className="w-4 h-4" aria-hidden="true" />
            <span>Start Ascent ({clampDurationMinutes(selectedMinutes)} min)</span>
          </button>
        </div>
      )}

      {isActive && (
        <div className="space-y-3 pt-2 border-t border-[var(--ud-border)]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ud-text-muted)]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ud-text)]">
              {focus.lockEnabled ? (
                <Lock className="w-3.5 h-3.5 text-[var(--ud-primary)]" aria-hidden="true" />
              ) : (
                <Unlock className="w-3.5 h-3.5 text-[var(--ud-olive)]" aria-hidden="true" />
              )}
              <span>{focus.lockEnabled ? 'Focus Lock active' : 'Standard climb'}</span>
            </span>
            <span className="font-mono tabular-nums">
              {focus.distractions === 0
                ? '0 tab switches'
                : `${focus.distractions} switch${focus.distractions === 1 ? '' : 'es'}`}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onTogglePause}
              className="ud-btn-secondary py-2.5 px-3 inline-flex items-center justify-center gap-2 text-xs sm:text-sm cursor-pointer"
            >
              {focus.status === 'running' ? (
                <>
                  <Pause className="w-4 h-4" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" aria-hidden="true" />
                  <span>Resume</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onCompleteTopic}
              className="ud-btn-primary py-2.5 px-3 inline-flex items-center justify-center gap-2 text-xs sm:text-sm cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Topic Done</span>
            </button>
          </div>

          {focus.lockEnabled ? (
            <button
              type="button"
              onPointerDown={startHoldToAbandon}
              onPointerUp={cancelHoldToAbandon}
              onPointerLeave={cancelHoldToAbandon}
              onPointerCancel={cancelHoldToAbandon}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') startHoldToAbandon();
              }}
              onKeyUp={cancelHoldToAbandon}
              className="relative w-full overflow-hidden rounded-[var(--ud-radius-sm)] border border-[var(--ud-border)] bg-[var(--ud-surface)] py-2 px-3 text-xs font-medium text-[var(--ud-text-muted)] cursor-pointer select-none"
            >
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 bg-[var(--ud-danger-bg)] transition-[width] duration-75"
                style={{ width: `${holdProgress}%` }}
              />
              <span className="relative z-10">
                {holdProgress > 0
                  ? 'Keep holding to abandon climb...'
                  : 'Hold 2.5s to abandon climb early'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onAbandon}
              className="w-full ud-btn-ghost py-2 px-3 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>End climb early</span>
            </button>
          )}
        </div>
      )}

      {focus.status === 'completed' && (
        <div className="space-y-3 pt-2 border-t border-[var(--ud-border)]">
          <div className="rounded-[var(--ud-radius-sm)] border border-[var(--ud-gold)] bg-[var(--ud-gold-bg)] p-4 space-y-1">
            <p className="text-sm font-semibold text-[var(--ud-text)] inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[var(--ud-gold-text)]" aria-hidden="true" />
              <span>Summit reached</span>
            </p>
            <p className="text-xs leading-relaxed text-[var(--ud-text-muted)]">
              {focus.lastCompletedRecord
                ? `Logged ${focus.lastCompletedRecord.completedMinutes} focused minute${
                    focus.lastCompletedRecord.completedMinutes === 1 ? '' : 's'
                  }${
                    focus.lastCompletedRecord.topic
                      ? ` on "${focus.lastCompletedRecord.topic}"`
                      : ''
                  } with ${focus.lastCompletedRecord.distractions} tab switch${
                    focus.lastCompletedRecord.distractions === 1 ? '' : 'es'
                  }.`
                : 'Great climb. Your focus progress has been saved.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onReset}
            className="ud-btn-primary w-full py-2.5 px-4 text-sm cursor-pointer"
          >
            Plan Next Ascent
          </button>
        </div>
      )}
    </section>
  );
}

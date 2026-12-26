import { AlertCircle, ArrowRight, Lock } from 'lucide-react';
import { formatFocusTime } from '../utils/focusAscent';

interface FocusDistractionOverlayProps {
  open: boolean;
  topic: string;
  remainingSec: number;
  distractions: number;
  onResume: () => void;
}

export function FocusDistractionOverlay({
  open,
  topic,
  remainingSec,
  distractions,
  onResume,
}: FocusDistractionOverlayProps) {
  if (!open) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="focus-return-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-5 bg-[var(--ud-bg)]/90 backdrop-blur-sm"
    >
      <div className="ud-card max-w-md w-full p-7 text-center space-y-5">
        <div className="w-12 h-12 rounded-full bg-[var(--ud-gold-bg)] border border-[var(--ud-gold)] flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6 text-[var(--ud-gold-text)]" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ud-olive)]">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Focus Lock paused your climb</span>
          </p>
          <h2
            id="focus-return-title"
            className="text-xl font-bold text-[var(--ud-text)]"
          >
            Welcome back to your climb
          </h2>
          <p className="text-sm leading-relaxed text-[var(--ud-text-muted)]">
            You stepped away from {topic ? `"${topic}"` : 'your study session'}. Return now to keep building real momentum —{' '}
            <span className="font-mono font-semibold text-[var(--ud-text)]">
              {formatFocusTime(remainingSec)}
            </span>{' '}
            remains on your timer.
          </p>
        </div>

        <p className="text-xs font-mono tabular-nums text-[var(--ud-text-muted)] bg-[var(--ud-surface-muted)] rounded-[var(--ud-radius-sm)] py-2 px-3">
          Tab switches this climb: {distractions}
        </p>

        <button
          type="button"
          onClick={onResume}
          className="ud-btn-primary w-full py-3 px-4 inline-flex items-center justify-center gap-2 text-sm cursor-pointer"
        >
          <span>Resume Climb</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

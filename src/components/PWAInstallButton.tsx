import { Download, Share, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'secondary' | 'ghost' | 'primary';
  className?: string;
}

export function PWAInstallButton({
  variant = 'secondary',
  className = '',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const buttonClass =
    variant === 'primary'
      ? 'ud-btn-primary'
      : variant === 'ghost'
        ? 'ud-btn-ghost'
        : 'ud-btn-secondary';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`${buttonClass} inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${className}`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`${buttonClass} inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${className}`}
        >
          <Share className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          >
            <div className="ud-card relative max-w-sm w-full p-6 space-y-4">
              <button
                type="button"
                aria-label="Close install instructions"
                onClick={() => setShowIOSGuide(false)}
                className="ud-btn-ghost absolute top-3 right-3 p-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
              <div className="space-y-1.5 pr-6">
                <h3
                  id="ios-install-title"
                  className="text-base font-bold text-[var(--ud-text)]"
                >
                  Install UDAMO on iPhone or iPad
                </h3>
                <p className="text-sm text-[var(--ud-text-muted)] leading-relaxed">
                  1. Tap the <strong className="text-[var(--ud-text)]">Share</strong> button in Safari&apos;s toolbar.
                  <br />
                  2. Scroll down and tap <strong className="text-[var(--ud-text)]">Add to Home Screen</strong>.
                  <br />
                  3. Tap <strong className="text-[var(--ud-text)]">Add</strong> to open UDAMO like a standalone app.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="ud-btn-primary w-full py-2.5 text-sm cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

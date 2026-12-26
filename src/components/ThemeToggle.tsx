import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../types/udamo';

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
  showLabel?: boolean;
  className?: string;
}

export function ThemeToggle({
  theme,
  onToggle,
  showLabel = false,
  className = '',
}: ThemeToggleProps) {
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      className={`ud-btn-ghost inline-flex items-center justify-center gap-2 h-10 px-2.5 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-[var(--ud-gold)] shrink-0" aria-hidden="true" />
      ) : (
        <Moon className="w-4 h-4 text-[var(--ud-olive)] shrink-0" aria-hidden="true" />
      )}
      {showLabel && <span>{isDark ? 'Light mode' : 'Dark mode'}</span>}
    </button>
  );
}

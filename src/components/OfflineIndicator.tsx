import { WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 md:bottom-4 left-4 z-50 rounded-[var(--ud-radius-sm)] border border-[var(--ud-gold)] bg-[var(--ud-gold-bg)] text-[var(--ud-text)] px-3.5 py-2 text-xs font-medium shadow-md inline-flex items-center gap-2"
    >
      <WifiOff className="w-3.5 h-3.5 text-[var(--ud-gold-text)] shrink-0" aria-hidden="true" />
      <span>Offline mode — showing cached app shell</span>
    </div>
  );
}

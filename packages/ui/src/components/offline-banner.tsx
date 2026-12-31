'use client';

import * as React from 'react';

export function OfflineBanner({ message }: { message: string }) {
  const [offline, setOffline] = React.useState(false);

  React.useEffect(() => {
    const sync = () => {
      setOffline(typeof navigator !== 'undefined' && navigator.onLine === false);
    };
    const goOffline = () => setOffline(true);
    const goOnline = () => setOffline(false);
    sync();
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    const timer = window.setInterval(sync, 500);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  if (!offline) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-banner"
      className="border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-center text-sm text-destructive"
    >
      {message}
    </div>
  );
}

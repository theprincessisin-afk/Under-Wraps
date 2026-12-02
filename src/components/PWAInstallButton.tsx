import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'full' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'full'
            ? 'w-full flex items-center justify-center gap-2 rounded-xl bg-[var(--uw-primary)] px-4 py-3 text-sm font-semibold text-[var(--uw-primary-fg)] hover:bg-[var(--uw-primary-hover)] transition-colors min-h-[44px]'
            : 'flex items-center gap-1.5 rounded-lg border border-[var(--uw-border)] bg-[var(--uw-surface)] px-3 py-2 text-xs font-semibold text-[var(--uw-text)] hover:bg-[var(--uw-surface-muted)] transition-colors whitespace-nowrap shrink-0 min-h-[40px]'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'full'
              ? 'w-full flex items-center justify-center gap-2 rounded-xl border border-[var(--uw-border)] bg-[var(--uw-surface)] px-4 py-3 text-sm font-semibold text-[var(--uw-text)] hover:bg-[var(--uw-surface-muted)] transition-colors min-h-[44px]'
              : 'flex items-center gap-1.5 rounded-lg border border-[var(--uw-border)] bg-[var(--uw-surface)] px-3 py-2 text-xs font-semibold text-[var(--uw-text)] hover:bg-[var(--uw-surface-muted)] transition-colors whitespace-nowrap shrink-0 min-h-[40px]'
          }
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-6 shadow-xl text-[var(--uw-text)]">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg font-bold">Install on iPhone or iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-[var(--uw-surface-muted)]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="space-y-2.5 text-sm text-[var(--uw-text-muted)] list-decimal pl-5">
                <li>Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> to keep Under Wraps handy year-round.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-[var(--uw-primary)] py-2.5 text-sm font-semibold text-[var(--uw-primary-fg)] min-h-[44px]"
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
};

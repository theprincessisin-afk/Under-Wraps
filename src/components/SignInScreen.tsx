import React from 'react';
import { Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { GiftMarkIcon, WrappedGiftsIllustration } from './BrandVisuals';
import { PWAInstallButton } from './PWAInstallButton';

export const SignInScreen: React.FC = () => {
  const { signInWithGoogle, authError, clearAuthError, theme } = useApp();

  return (
    <div className="min-h-screen flex flex-col bg-[var(--uw-bg)] text-[var(--uw-text)]">
      <header className="bg-[var(--uw-header)] text-[var(--uw-header-fg)] px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <GiftMarkIcon className="w-7 h-7 text-[var(--uw-accent)]" />
          <span className="font-serif-display text-xl font-bold tracking-tight whitespace-nowrap">
            Under Wraps
          </span>
        </div>
        <PWAInstallButton />
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="max-w-4xl w-full grid md:grid-cols-2 gap-8 items-center">
          <div className="space-y-6">
            <p className="text-sm font-semibold text-[var(--uw-primary)]">
              Good gifts. Better secrets.
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold leading-tight text-balance">
              A warm, private home for thoughtful gifting all year round.
            </h1>
            <p className="text-base text-[var(--uw-text-muted)] leading-relaxed">
              Keep your personal radar of friends and family, capture gift ideas the moment they
              spark, and run a practical shopping list without spoiling a single surprise.
            </p>

            <div className="space-y-3 pt-1">
              <div className="flex items-start gap-3 text-sm text-[var(--uw-text-muted)]">
                <ShieldCheck className="w-5 h-5 text-[var(--uw-forest)] shrink-0 mt-0.5" />
                <span>Surprises stay hidden from intended recipients at the database level.</span>
              </div>
              <div className="flex items-start gap-3 text-sm text-[var(--uw-text-muted)]">
                <Lock className="w-5 h-5 text-[var(--uw-forest)] shrink-0 mt-0.5" />
                <span>Your shopping list, actual prices paid, and wrapped status stay strictly private.</span>
              </div>
              <div className="flex items-start gap-3 text-sm text-[var(--uw-text-muted)]">
                <Sparkles className="w-5 h-5 text-[var(--uw-accent)] shrink-0 mt-0.5" />
                <span>Works cleanly for solo organising today, ready for trusted circles later.</span>
              </div>
            </div>
          </div>

          <div className="rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-8 shadow-sm space-y-6">
            <div className="flex justify-center py-2">
              <WrappedGiftsIllustration theme={theme} className="w-48 h-36" />
            </div>

            <div className="text-center space-y-1.5">
              <h2 className="text-xl font-bold">Sign in to your gifting board</h2>
              <p className="text-sm text-[var(--uw-text-muted)]">
                Use your Google account to sync securely across phone and desktop.
              </p>
            </div>

            {authError && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-900 flex items-center justify-between gap-3">
                <span>{authError}</span>
                <button
                  type="button"
                  onClick={clearAuthError}
                  className="text-xs font-semibold underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="w-full flex items-center justify-center gap-3 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] px-5 py-3.5 text-base font-semibold hover:bg-[var(--uw-primary-hover)] transition-colors shadow-sm min-h-[48px] cursor-pointer"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>

            <p className="text-xs text-center text-[var(--uw-text-muted)]">
              Online-only app · Free Google authentication and cloud storage · No offline data stored
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};

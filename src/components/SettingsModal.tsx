import React, { useEffect, useState } from 'react';
import { Check, LogOut, Sparkles, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { seedSampleFamilyData, updateUserProfile } from '../services/firestoreService';
import { CURRENCIES, type AppTheme, type NotificationSettings } from '../types/domain';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  onWishlist?: () => void;
  open: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ open, onClose, onWishlist }) => {
  const { firebaseUser, profile, logout } = useApp();
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [birthday, setBirthday] = useState(profile?.birthday || '');
  const [currency, setCurrency] = useState(profile?.preferredCurrency || 'NZD');
  const [theme, setTheme] = useState<AppTheme>(profile?.theme || 'christmas');
  const [notifSettings, setNotifSettings] = useState<NotificationSettings>(
    profile?.notificationSettings || {
      invitations: true,
      accessRequests: true,
      placeholderRegistered: true,
      jointPurchases: true,
      wishlistRemoved: true,
      replies: true,
      birthdays: true,
    }
  );
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !profile) return;
    setDisplayName(profile.displayName || '');
    setBirthday(profile.birthday || '');
    setCurrency(profile.preferredCurrency || 'NZD');
    setTheme(profile.theme || 'christmas');
    if (profile.notificationSettings) {
      setNotifSettings(profile.notificationSettings);
    }
    setFeedback(null);
  }, [open, profile]);

  if (!open || !firebaseUser) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await updateUserProfile(firebaseUser.uid, {
        displayName: displayName || profile?.displayName || 'Friend',
        birthday: birthday || null,
        preferredCurrency: currency,
        theme,
        notificationSettings: notifSettings,
      });
      setFeedback('Settings saved.');
      setTimeout(() => setFeedback(null), 2500);
    } catch {
      setFeedback('Could not save settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    setFeedback(null);
    try {
      await seedSampleFamilyData(firebaseUser.uid, currency);
      setFeedback('Sample fictional family, events, ideas, and shopping items added.');
    } catch {
      setFeedback('Could not add sample data. Please try again.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] shadow-xl text-[var(--uw-text)]">
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-[var(--uw-surface)] border-b border-[var(--uw-border)]">
          <h2 className="text-lg font-bold">Account &amp; Preferences</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--uw-surface-muted)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="p-6 space-y-6">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-semibold mb-1.5" htmlFor="settings-name">
                Display name
              </label>
              <input
                id="settings-name"
                type="text"
                required
                maxLength={120}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--uw-ring)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold mb-1.5" htmlFor="settings-birthday">
                  Your birthday (optional)
                </label>
                <input
                  id="settings-birthday"
                  type="date"
                  value={birthday}
                  onChange={(e) => setBirthday(e.target.value)}
                  className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--uw-ring)]"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1.5" htmlFor="settings-currency">
                  Preferred currency
                </label>
                <select
                  id="settings-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--uw-ring)]"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <span className="block text-sm font-semibold">Visual theme</span>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTheme('christmas')}
                className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  theme === 'christmas'
                    ? 'border-[var(--uw-primary)] bg-[var(--uw-accent-soft)]/50 ring-1 ring-[var(--uw-primary)]'
                    : 'border-[var(--uw-border)] bg-[var(--uw-bg)] hover:bg-[var(--uw-surface-muted)]'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-sm">Christmas</span>
                  {theme === 'christmas' && <Check className="w-4 h-4 text-[var(--uw-primary)]" />}
                </div>
                <p className="text-xs text-[var(--uw-text-muted)]">
                  Rich forest green, cranberry red, warm ivory &amp; gold
                </p>
              </button>

              <button
                type="button"
                onClick={() => setTheme('everyday')}
                className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  theme === 'everyday'
                    ? 'border-[var(--uw-primary)] bg-[var(--uw-sage-soft)]/60 ring-1 ring-[var(--uw-primary)]'
                    : 'border-[var(--uw-border)] bg-[var(--uw-bg)] hover:bg-[var(--uw-surface-muted)]'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-sm">Everyday</span>
                  {theme === 'everyday' && <Check className="w-4 h-4 text-[var(--uw-primary)]" />}
                </div>
                <p className="text-xs text-[var(--uw-text-muted)]">
                  Calmer botanical sage &amp; linen for year-round gifting
                </p>
              </button>
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[var(--uw-border)]">
            <span className="block text-sm font-semibold">Discreet notifications</span>
            <p className="text-xs text-[var(--uw-text-muted)]">
              Choose which updates appear in the in-app notification panel.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {(
                [
                  ['birthdays', 'Upcoming birthdays'],
                  ['invitations', 'Invitations'],
                  ['accessRequests', 'Circle access requests'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2.5 text-sm py-1.5 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={notifSettings[key]}
                    onChange={(e) =>
                      setNotifSettings((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[var(--uw-primary)] rounded"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          {feedback && (
            <div className="rounded-xl bg-[var(--uw-sage-soft)] px-4 py-2.5 text-sm font-medium text-[var(--uw-text)]">
              {feedback}
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] py-3 text-sm font-semibold hover:bg-[var(--uw-primary-hover)] transition-colors min-h-[44px] disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save preferences'}
            </button>
          </div>
        </form>

        <div className="px-6 pb-6 space-y-3 border-t border-[var(--uw-border)] pt-5">
          {onWishlist && <button type="button" className="min-h-11 w-full rounded-xl border border-[var(--uw-border)] font-semibold" onClick={onWishlist}>My wishlist</button>}
          <PWAInstallButton variant="full" />

          <button
            type="button"
            onClick={() => void handleSeed()}
            disabled={seeding}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-4 py-3 text-sm font-semibold hover:bg-[var(--uw-surface-muted)] transition-colors min-h-[44px] disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4 text-[var(--uw-accent)]" />
            <span>{seeding ? 'Adding sample family...' : 'Add fictional sample family & gifts'}</span>
          </button>

          <div className="flex items-center justify-between pt-2 text-xs text-[var(--uw-text-muted)]">
            <span className="truncate max-w-[220px]">Signed in as {firebaseUser.email}</span>
            <button
              type="button"
              onClick={() => {
                onClose();
                void logout();
              }}
              className="inline-flex items-center gap-1.5 font-semibold text-[var(--uw-primary)] hover:underline min-h-[40px] px-2"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

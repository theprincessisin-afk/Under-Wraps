import React, { useMemo, useState } from 'react';
import {
  Binoculars,
  Calendar,
  ChevronRight,
  Lightbulb,
  Plus,
  ShoppingCart,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { seedSampleFamilyData } from '../services/firestoreService';
import { computeShoppingItemTotal, formatMoney, productUrl } from '../types/domain';
import { nextAnnualDate } from '../types/planning';
import { PersonAvatar, WrappedGiftsIllustration } from './BrandVisuals';

export type NavTab = 'home' | 'people' | 'ideas' | 'shopping' | 'events' | 'sharing';

interface HomeViewProps {
  onNavigate: (tab: NavTab) => void;
  onAddGift: (url?: string, idea?: string) => void;
}

function daysUntilMonthDay(dateStr?: string | null): number | null {
  const now = new Date();
  const next = dateStr ? nextAnnualDate(dateStr, now) : null;
  if (!next) return null;
  const [year, month, day] = next.split('-').map(Number);
  return Math.round((new Date(year, month - 1, day).getTime()
    - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
}

export const HomeView: React.FC<HomeViewProps> = ({ onNavigate, onAddGift }) => {
  const { firebaseUser, profile, people, collections, gifts, shoppingItems, theme } = useApp();
  const [capture, setCapture] = useState('');
  const [captureError, setCaptureError] = useState('');
  const [seeding, setSeeding] = useState(false);

  const firstName = useMemo(() => {
    const raw = profile?.displayName || firebaseUser?.displayName || 'there';
    return raw.split(/\s+/)[0];
  }, [profile?.displayName, firebaseUser?.displayName]);

  const activePeople = useMemo(() => people.filter((p) => !p.archived), [people]);
  const radarPeople = useMemo(() => activePeople.filter((p) => p.onRadar), [activePeople]);
  const activeGifts = useMemo(() => gifts.filter((g) => !g.archived), [gifts]);
  const inboxCount = useMemo(() => activeGifts.filter((g) => g.isInbox).length, [activeGifts]);
  const activeCollections = useMemo(() => collections.filter((c) => !c.archived), [collections]);
  const toBuyItems = useMemo(
    () => shoppingItems.filter((s) => !s.archived && !s.purchased),
    [shoppingItems]
  );

  const upcomingItems = useMemo(() => {
    const events: Array<{
      id: string;
      title: string;
      subtitle: string;
      days: number;
      kind: 'event' | 'birthday';
      personColor?: string | null;
    }> = [];

    for (const col of activeCollections) {
      if (col.eventDate) {
        const next = col.isRecurring ? nextAnnualDate(col.eventDate, new Date()) : col.eventDate;
        if (!next) continue;
        const parts = next.split('-').map(Number);
        if (parts.length === 3) {
          const d = new Date(parts[0], parts[1] - 1, parts[2]);
          const now = new Date();
          const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
          const diff = Math.round((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
          if (diff >= 0 && diff <= 365) {
            events.push({
              id: `col-${col.id}`,
              title: col.name,
              subtitle: `${next} · ${col.personIds.length} people`,
              days: diff,
              kind: 'event',
            });
          }
        }
      }
    }

    for (const p of activePeople) {
      const days = profile?.notificationSettings?.birthdays === false ? null : daysUntilMonthDay(p.birthday);
      if (days !== null && days <= 120) {
        events.push({
          id: `bday-${p.id}`,
          title: `${p.name}'s Birthday`,
          subtitle: days === 0 ? 'Today' : `In ${days} days`,
          days,
          kind: 'birthday',
          personColor: p.avatarColor,
        });
      }
    }

    return events.sort((a, b) => a.days - b.days).slice(0, 5);
  }, [activeCollections, activePeople, profile?.notificationSettings?.birthdays]);

  const isEmptyAccount = activePeople.length === 0 && activeGifts.length === 0 && shoppingItems.length === 0;

  const handleSeed = async () => {
    if (!firebaseUser) return;
    setSeeding(true);
    try {
      await seedSampleFamilyData(firebaseUser.uid, profile?.preferredCurrency || 'NZD');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Hero Greeting Card */}
      <section className="rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <h1 className="text-3xl sm:text-4xl font-bold text-balance">
            Hello, {firstName}!
          </h1>
          <form className="space-y-2 pt-2" onSubmit={(event) => {
            event.preventDefault();
            const raw = capture.trim();
            if (!raw) return;
            const link = productUrl(raw);
            if (!link && (/^https?:/i.test(raw) || /^www\./i.test(raw))) {
              setCaptureError('Enter the complete HTTP or HTTPS link.');
              return;
            }
            setCapture('');
            onAddGift(link, link ? undefined : raw);
          }}>
            <label htmlFor="home-capture" className="block text-sm font-semibold">Capture a product link</label>
            <div className="flex flex-wrap gap-2">
              <input id="home-capture" type="text" inputMode="url" value={capture} maxLength={2000} required
                onChange={(event) => { setCapture(event.target.value); setCaptureError(''); }}
                className="min-w-0 flex-1 rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3 py-2 text-sm"
                placeholder="Paste a product link or type an idea" />
              <button className="min-h-11 rounded-xl bg-[var(--uw-primary)] px-4 py-2 text-sm font-semibold text-[var(--uw-primary-fg)]">Review and save</button>
            </div>
            {captureError && <p role="alert" className="text-sm">{captureError}</p>}
          </form>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onAddGift()}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--uw-border)] px-4 py-2.5 text-sm font-semibold hover:bg-[var(--uw-primary-hover)] transition-colors min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              <span>Add without a link</span>
            </button>
            {isEmptyAccount && (
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeed()}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-4 py-2.5 text-sm font-semibold hover:bg-[var(--uw-surface-muted)] transition-colors min-h-[44px]"
              >
                <Sparkles className="w-4 h-4 text-[var(--uw-accent)]" />
                <span>{seeding ? 'Loading sample...' : 'Load sample family & gifts'}</span>
              </button>
            )}
          </div>
        </div>

        <WrappedGiftsIllustration theme={theme} className="hidden h-32 w-40 shrink-0 self-center sm:block sm:h-36 sm:w-48 md:self-auto" />
      </section>

      {/* 4 Summary Tiles */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('people')}
          className="rounded-2xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-5 text-left hover:bg-[var(--uw-surface-muted)]/40 transition-colors space-y-2"
        >
          <Binoculars className="w-6 h-6 text-[var(--uw-forest)]" />
          <div>
            <h2 className="text-base font-bold">My Radar</h2>
            <p className="text-xs text-[var(--uw-text-muted)] mt-0.5 tabular-nums">
              {radarPeople.length} {radarPeople.length === 1 ? 'person' : 'people'} &amp; interests
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('ideas')}
          className="rounded-2xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-5 text-left hover:bg-[var(--uw-surface-muted)]/40 transition-colors space-y-2"
        >
          <Lightbulb className="w-6 h-6 text-[var(--uw-accent)]" />
          <div>
            <h2 className="text-base font-bold">Gift Ideas</h2>
            <p className="text-xs text-[var(--uw-text-muted)] mt-0.5 tabular-nums">
              {activeGifts.length} ideas · {inboxCount} in inbox
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('shopping')}
          className="rounded-2xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-5 text-left hover:bg-[var(--uw-surface-muted)]/40 transition-colors space-y-2"
        >
          <ShoppingCart className="w-6 h-6 text-[var(--uw-primary)]" />
          <div>
            <h2 className="text-base font-bold">Shopping</h2>
            <p className="text-xs text-[var(--uw-text-muted)] mt-0.5 tabular-nums">
              {toBuyItems.length} left to buy
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('events')}
          className="rounded-2xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-5 text-left hover:bg-[var(--uw-surface-muted)]/40 transition-colors space-y-2"
        >
          <Calendar className="w-6 h-6 text-[var(--uw-forest)]" />
          <div>
            <h2 className="text-base font-bold">Events</h2>
            <p className="text-xs text-[var(--uw-text-muted)] mt-0.5 tabular-nums">
              {activeCollections.length} active {activeCollections.length === 1 ? 'event' : 'events'}
            </p>
          </div>
        </button>
      </section>

      {/* Two-Column Coming Up & Shopping Snapshot */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <div className="rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Coming Up</h2>
            <button
              type="button"
              onClick={() => onNavigate('events')}
              className="text-xs font-semibold text-[var(--uw-primary)] hover:underline min-h-[36px]"
            >
              See all events
            </button>
          </div>

          {upcomingItems.length === 0 ? (
            <p className="text-sm text-[var(--uw-text-muted)] py-4">
              Add birthdays to people on your radar or create an event collection to see upcoming
              dates here.
            </p>
          ) : (
            <div className="divide-y divide-[var(--uw-border)]">
              {upcomingItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.kind === 'birthday' ? 'people' : 'events')}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--uw-bg)]/60 rounded-xl px-2 -mx-2 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.kind === 'birthday' ? (
                      <PersonAvatar
                        name={item.title}
                        color={item.personColor}
                        size="sm"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[var(--uw-accent-soft)] flex items-center justify-center shrink-0">
                        <Calendar className="w-4 h-4 text-[var(--uw-primary)]" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{item.title}</p>
                      <p className="text-xs text-[var(--uw-text-muted)]">{item.subtitle}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--uw-text-muted)] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Next to Buy</h2>
            <button
              type="button"
              onClick={() => onNavigate('shopping')}
              className="text-xs font-semibold text-[var(--uw-primary)] hover:underline min-h-[36px]"
            >
              Open shopping list
            </button>
          </div>

          {toBuyItems.length === 0 ? (
            <p className="text-sm text-[var(--uw-text-muted)] py-4">
              Nothing left to buy right now. Claim a gift idea whenever you&apos;re ready to shop.
            </p>
          ) : (
            <div className="divide-y divide-[var(--uw-border)]">
              {toBuyItems.slice(0, 5).map((item) => {
                const total = computeShoppingItemTotal(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate('shopping')}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--uw-bg)]/60 rounded-xl px-2 -mx-2 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{item.name}</p>
                      <p className="text-xs text-[var(--uw-text-muted)] truncate">
                        {item.retailer || 'Any store'}
                        {item.quantity > 1 && !item.isSharedGift ? ` · Qty ${item.quantity}` : ''}
                      </p>
                    </div>
                    <span className="text-sm font-bold tabular-nums shrink-0">
                      {total !== null ? formatMoney(total, item.currency) : 'Unpriced'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

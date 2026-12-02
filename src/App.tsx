import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Home,
  Lightbulb,
  Plus,
  Settings,
  ShoppingCart,
  Share2,
  Users,
} from 'lucide-react';
import { GiftMarkIcon } from './components/BrandVisuals';
import { CollectionsView } from './components/CollectionsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GiftFormModal } from './components/GiftFormModal';
import { GiftsAndInboxView } from './components/GiftsAndInboxView';
import { HomeView, type NavTab } from './components/HomeView';
import { NoticeCenter } from './components/NoticeCenter';
import { PeopleRadarView } from './components/PeopleRadarView';
import { SettingsModal } from './components/SettingsModal';
import { SharingView } from './components/SharingView';
import { ShoppingListView } from './components/ShoppingListView';
import { SignInScreen } from './components/SignInScreen';
import { AppProvider, useApp } from './contexts/AppContext';
import { useEmulators } from './lib/firebase';
import type { GiftIdea } from './types/domain';
import { extractProductLink } from './types/planning';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'people', label: 'People', icon: Users },
  { id: 'ideas', label: 'Ideas', icon: Lightbulb },
  { id: 'shopping', label: 'Shopping', icon: ShoppingCart },
  { id: 'events', label: 'Events', icon: Calendar },
  { id: 'sharing', label: 'Sharing', icon: Share2 },
];

type CaptureProps = { pendingCapture: string; consumeCapture: () => void };
const AppShell: React.FC<CaptureProps> = ({ pendingCapture, consumeCapture }) => {
  const { firebaseUser, profile, authReady, dataLoading, dataError } = useApp();
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [captureUrl, setCaptureUrl] = useState('');
  const [giftModalOpen, setGiftModalOpen] = useState(false);
  const [editingGift, setEditingGift] = useState<GiftIdea | null>(null);
  const [giftDefaultPerson, setGiftDefaultPerson] = useState<string | null>(null);
  const [giftDefaultInbox, setGiftDefaultInbox] = useState(false);
  const [giftDefaultCollection, setGiftDefaultCollection] = useState<string | null>(null);
  const [ideasCollectionFilter, setIdeasCollectionFilter] = useState('all');

  useEffect(() => {
    if (!firebaseUser || !authReady || dataLoading || dataError || !pendingCapture) return;
    setCaptureUrl(pendingCapture);
    setEditingGift(null);
    setGiftDefaultPerson(null);
    setGiftDefaultCollection(null);
    setGiftDefaultInbox(true);
    setGiftModalOpen(true);
    consumeCapture();
  }, [firebaseUser, authReady, dataLoading, dataError, pendingCapture, consumeCapture]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--uw-bg)] text-[var(--uw-text)]">
        <div className="text-center space-y-3">
          <GiftMarkIcon className="w-10 h-10 text-[var(--uw-primary)] mx-auto" />
          <p className="text-sm font-semibold text-[var(--uw-text-muted)]">
            Opening Under Wraps...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <SignInScreen />;
  }

  const openNewGift = (opts?: {
    personId?: string | null;
    inbox?: boolean;
    collectionId?: string | null;
  }) => {
    setCaptureUrl('');
    setEditingGift(null);
    setGiftDefaultPerson(opts?.personId ?? null);
    setGiftDefaultInbox(Boolean(opts?.inbox));
    setGiftDefaultCollection(opts?.collectionId ?? null);
    setGiftModalOpen(true);
  };

  const openEditGift = (gift: GiftIdea) => {
    setCaptureUrl('');
    setEditingGift(gift);
    setGiftDefaultPerson(null);
    setGiftDefaultInbox(gift.isInbox);
    setGiftDefaultCollection(null);
    setGiftModalOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--uw-bg)] text-[var(--uw-text)] pb-20 md:pb-10">
      {/* Desktop Top Bar Contract (1-line wordmark — 5 nav links — 1 primary CTA) */}
      <header className="sticky top-0 z-30 bg-[var(--uw-header)] text-[var(--uw-header-fg)] border-b border-black/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-4 xl:gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2.5 text-lg font-bold font-serif-display tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
          >
            <GiftMarkIcon className="w-6 h-6 text-[var(--uw-accent)]" />
            <span>Under Wraps</span>
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-3 lg:gap-6 text-sm font-semibold"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'ideas') setIdeasCollectionFilter('all');
                    setActiveTab(item.id);
                  }}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? 'border-[var(--uw-accent)] text-white'
                      : 'border-transparent text-[var(--uw-header-fg)]/80 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openNewGift()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] px-3.5 py-2 text-xs font-bold hover:bg-[var(--uw-primary-hover)] transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <Plus className="w-4 h-4" />
              <span>Add gift</span>
            </button>
          </div>
        </div>
      </header>

      {/* Subtle Secondary Account / Theme Strip below fold of header */}
      <div className="border-b border-[var(--uw-border)] bg-[var(--uw-surface)]/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between text-xs text-[var(--uw-text-muted)]">
          <span className="truncate">
            Theme: <strong className="text-[var(--uw-text)]">{profile?.theme === 'everyday' ? 'Everyday' : 'Christmas'}</strong>
            {' · '}
            Currency: <strong className="text-[var(--uw-text)]">{profile?.preferredCurrency || 'NZD'}</strong>
          </span>
          <div className="flex items-center gap-1">
          <NoticeCenter openSharing={() => setActiveTab('sharing')} />
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center gap-1.5 font-semibold text-[var(--uw-text)] hover:text-[var(--uw-primary)] whitespace-nowrap shrink-0 py-1 px-2 rounded-lg"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Settings</span>
          </button>
          </div>
        </div>
      </div>

      {/* Main Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {dataError ? (
          <p role="alert" className="rounded-2xl border border-[var(--uw-border)] bg-[var(--uw-surface)] p-4">
            {dataError}
          </p>
        ) : dataLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-28 rounded-2xl bg-[var(--uw-surface)] border border-[var(--uw-border)] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <>
            {activeTab === 'home' && (
              <HomeView
                onNavigate={(tab) => {
                  if (tab === 'ideas') setIdeasCollectionFilter('all');
                  setActiveTab(tab);
                }}
                onAddGift={() => openNewGift()}
              />
            )}
            {activeTab === 'people' && (
              <PeopleRadarView
                onAddGiftForPerson={(personId) => openNewGift({ personId })}
              />
            )}
            {activeTab === 'ideas' && (
              <GiftsAndInboxView
                initialCollectionFilter={ideasCollectionFilter}
                onOpenNewGift={(opts) => openNewGift(opts)}
                onEditGift={openEditGift}
                onGoToShopping={() => setActiveTab('shopping')}
              />
            )}
            {activeTab === 'shopping' && <ShoppingListView />}
            {activeTab === 'sharing' && <SharingView />}
            {activeTab === 'events' && (
              <CollectionsView
                onOpenGiftsForCollection={(colId) => {
                  setIdeasCollectionFilter(colId);
                  setActiveTab('ideas');
                }}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Tab Bar (5 tabs, <= 64px height so combined sticky surfaces stay <= 15% viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--uw-surface)]/95 backdrop-blur-md border-t border-[var(--uw-border)] grid grid-cols-6 h-16"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'ideas') setIdeasCollectionFilter('all');
                setActiveTab(item.id);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${
                active ? 'text-[var(--uw-primary)] font-bold' : 'text-[var(--uw-text-muted)] font-medium'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] leading-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <GiftFormModal
        open={giftModalOpen}
        onClose={() => setGiftModalOpen(false)}
        editingGift={editingGift}
        defaultPersonId={giftDefaultPerson}
        defaultInbox={giftDefaultInbox}
        captureUrl={captureUrl}
        defaultCollectionId={giftDefaultCollection}
      />

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
};

function AccountShell(props: CaptureProps) {
  const { firebaseUser } = useApp();
  return <AppShell key={firebaseUser?.uid ?? 'signed-out'} {...props} />;
}

export default function App() {
  const [pendingCapture, setPendingCapture] = useState('');
  useEffect(() => {
    const incoming = new URL(window.location.href);
    const params = ['captureUrl', 'captureText', 'captureTitle'];
    if (!params.some((key) => incoming.searchParams.has(key))) return;
    const url = incoming.searchParams.get('captureUrl') ||
      incoming.searchParams.get('captureText')?.match(/https?:\/\/[^\s]+/)?.[0] || '';
    setPendingCapture(extractProductLink(url)?.url ?? '');
    params.forEach((key) => incoming.searchParams.delete(key));
    window.history.replaceState(window.history.state, '', incoming);
  }, []);
  return (
    <ErrorBoundary>
      {useEmulators && <p className="bg-[var(--uw-primary)] p-2 text-center text-xs text-[var(--uw-primary-fg)]">Local Firebase emulator · synthetic accounts only</p>}
      <AppProvider>
        <AccountShell pendingCapture={pendingCapture} consumeCapture={() => setPendingCapture('')} />
      </AppProvider>
    </ErrorBoundary>
  );
}

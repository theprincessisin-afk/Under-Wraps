import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Home,
  Lightbulb,
  Plus,
  Settings,
  Search,
  ShoppingCart,
  Users,
} from 'lucide-react';
import { GiftMarkIcon } from './components/BrandVisuals';
import { CollectionsView } from './components/CollectionsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GiftFormModal } from './components/GiftFormModal';
import { GiftsAndInboxView } from './components/GiftsAndInboxView';
import { HomeView, type NavTab } from './components/HomeView';
import { NoticeCenter } from './components/NoticeCenter';
import { PeopleSharing, type PeopleEntry } from './components/PeopleSharing';
import { PeopleRadarView } from './components/PeopleRadarView';
import { SearchPanel, type SearchHit } from './components/SearchPanel';
import { SettingsModal } from './components/SettingsModal';
import { SharingView } from './components/SharingView';
import { ShoppingListView } from './components/ShoppingListView';
import { SignInScreen } from './components/SignInScreen';
import { AppProvider, useApp } from './contexts/AppContext';
import { useEmulators } from './lib/firebase';
import { readSharingLink, type SharingEntry } from './types/sharingLinks';
import { productUrl, type GiftIdea, type PersonProfile } from './types/domain';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'people', label: 'People', icon: Users },
  { id: 'ideas', label: 'Ideas', icon: Lightbulb },
  { id: 'shopping', label: 'Shopping', icon: ShoppingCart },
  { id: 'events', label: 'Events', icon: Calendar },
];

type CaptureProps = {
  pendingCapture: string;
  consumeCapture: () => void;
  pendingSharing: SharingEntry | null;
  pendingPeople: PeopleEntry | null;
  consumePeople: () => void;
  consumeSharing: () => void;
};
const AppShell: React.FC<CaptureProps> = ({ pendingCapture, consumeCapture, pendingSharing, consumeSharing, pendingPeople, consumePeople }) => {
  const { firebaseUser, profile, authReady, dataLoading, dataError, gifts, people } = useApp();
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [peoplePanel, setPeoplePanel] = useState(false);
  const [panelPersonId, setPanelPersonId] = useState('');
  const [peopleEntry, setPeopleEntry] = useState<PeopleEntry | null>(null);
  const [peopleRequests, setPeopleRequests] = useState(false);
  const panelPerson = people.find((person) => person.id === panelPersonId) ?? null;
  const openPeoplePanel = (person?: PersonProfile, requests = false) => {
    setPanelPersonId(person?.id ?? '');
    setPeopleEntry(null);
    setPeopleRequests(requests);
    setPeoplePanel(true);
    setActiveTab('people');
  };
  const openSharing = (target: SharingEntry) => {
    setSharingEntry(target);
    setActiveTab('sharing');
  };
  const [sharingEntry, setSharingEntry] = useState<SharingEntry | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchHit, setSearchHit] = useState<SearchHit | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [captureIdea, setCaptureIdea] = useState('');
  const [captureUrl, setCaptureUrl] = useState('');
  const [giftModalOpen, setGiftModalOpen] = useState(false);
  const [editingGift, setEditingGift] = useState<GiftIdea | null>(null);
  const [giftDefaultPerson, setGiftDefaultPerson] = useState<string | null>(null);
  const [giftDefaultInbox, setGiftDefaultInbox] = useState(false);
  const [giftDefaultCollection, setGiftDefaultCollection] = useState<string | null>(null);
  const [ideasCollectionFilter, setIdeasCollectionFilter] = useState('all');

  useEffect(() => {
    if (!firebaseUser || !authReady || dataLoading || dataError || !pendingCapture) return;
    setCaptureIdea('');
    setCaptureUrl(pendingCapture);
    setEditingGift(null);
    setGiftDefaultPerson(null);
    setGiftDefaultCollection(null);
    setGiftDefaultInbox(true);
    setGiftModalOpen(true);
    consumeCapture();
  }, [firebaseUser, authReady, dataLoading, dataError, pendingCapture, consumeCapture]);

  useEffect(() => {
    if (!firebaseUser || !authReady || dataLoading || dataError || !pendingSharing) return;
    setSharingEntry(pendingSharing);
    setActiveTab('sharing');
    consumeSharing();
  }, [firebaseUser, authReady, dataLoading, dataError, pendingSharing, consumeSharing]);

  useEffect(() => {
    if (!firebaseUser || !authReady || dataLoading || dataError || !pendingPeople) return;
    setPeopleEntry(pendingPeople);
    setPanelPersonId('');
    setPeopleRequests(true);
    setPeoplePanel(true);
    setActiveTab('people');
    consumePeople();
  }, [firebaseUser, authReady, dataLoading, dataError, pendingPeople, consumePeople]);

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
    url?: string;
    idea?: string;
  }) => {
    setCaptureIdea(opts?.idea ?? '');
    setCaptureUrl(opts?.url ?? '');
    setEditingGift(null);
    setGiftDefaultPerson(opts?.personId ?? null);
    setGiftDefaultInbox(opts?.inbox ?? (!opts?.personId && !opts?.collectionId));
    setGiftDefaultCollection(opts?.collectionId ?? null);
    setGiftModalOpen(true);
  };

  const openEditGift = (gift: GiftIdea) => {
    setCaptureIdea('');
    setCaptureUrl('');
    setEditingGift(gift);
    setGiftDefaultPerson(null);
    setGiftDefaultInbox(gift.isInbox);
    setGiftDefaultCollection(null);
    setGiftModalOpen(true);
  };

  const openSearchResult = (hit: SearchHit) => {
    setSearchOpen(false);
    setSearchHit(hit);
    if (hit.kind === 'ideas') {
      const gift = gifts.find((entry) => entry.id === hit.id);
      if (gift) openEditGift(gift);
      setIdeasCollectionFilter('all');
    }
    setActiveTab(hit.kind);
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
                  aria-current={active ? 'page' : undefined}
                  type="button"
                  onClick={() => {
                    setSearchHit(null);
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

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button type="button" aria-label="Search workspace" onClick={() => setSearchOpen(true)}
              className="grid size-10 place-items-center rounded-xl text-[var(--uw-header-fg)] hover:bg-white/10">
              <Search className="size-5" />
            </button>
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
          <button type="button" onClick={() => openSharing({ kind: 'circles' })}
            className="rounded-lg px-2 py-1 text-xs font-semibold">Sharing</button>
          <NoticeCenter openSharing={(target) => { setSharingEntry(target); setActiveTab('sharing'); }}
            openPeople={() => { setSearchHit(null); setActiveTab('people'); }}
            openConnections={() => openPeoplePanel(undefined, true)} />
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
                onAddGift={(url, idea) => openNewGift({ url, idea })}
              />
            )}
            {activeTab === 'people' && (
              <>
              {peoplePanel && <PeopleSharing key={`${panelPersonId}/${peopleEntry?.id ?? ''}/${peopleRequests}`} person={panelPerson}
                entry={peopleEntry} showRequests={peopleRequests} onClose={() => setPeoplePanel(false)}
                onWishlist={() => openSharing({ kind: 'myWishlist' })}
                onPlan={(person) => openSharing({ kind: 'personPlan', id: person.id })} />}
              <PeopleRadarView key={searchHit?.kind === 'people' ? searchHit.id : 'all'}
                initialPersonId={searchHit?.kind === 'people' ? searchHit.id : null}
                onSharePerson={(person) => openPeoplePanel(person)} onManageFamily={() => openPeoplePanel()}
                onAddGiftForPerson={(personId) => openNewGift({ personId })}
              /></>
            )}
            {activeTab === 'ideas' && (
              <GiftsAndInboxView
                initialCollectionFilter={ideasCollectionFilter}
                onOpenNewGift={(opts) => openNewGift(opts)}
                onEditGift={openEditGift}
                onGoToPlan={(id) => openSharing({ kind: 'openPlan', id })}
                onGoToShopping={() => setActiveTab('shopping')}
              />
            )}
            {activeTab === 'shopping' && <ShoppingListView key={searchHit?.kind === 'shopping' ? searchHit.id : 'all'}
              initialItemId={searchHit?.kind === 'shopping' ? searchHit.id : null} />}
            {activeTab === 'sharing' && <SharingView entry={sharingEntry} clearEntry={() => setSharingEntry(null)} />}
            {activeTab === 'events' && (
              <CollectionsView initialEventId={searchHit?.kind === 'events' ? searchHit.id : null}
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
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--uw-surface)]/95 backdrop-blur-md border-t border-[var(--uw-border)] grid grid-cols-5 h-16"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              aria-current={active ? 'page' : undefined}
              type="button"
              onClick={() => {
                setSearchHit(null);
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
        onSharedPlan={(id) => openSharing({ kind: 'openPlan', id })}
        editingGift={editingGift}
        defaultPersonId={giftDefaultPerson}
        defaultInbox={giftDefaultInbox}
        captureUrl={captureUrl}
        captureIdea={captureIdea}
        defaultCollectionId={giftDefaultCollection}
      />

      {searchOpen && <SearchPanel onClose={() => setSearchOpen(false)} onOpen={openSearchResult} />}
      <SettingsModal onWishlist={() => { setSettingsOpen(false); openSharing({ kind: 'myWishlist' }); }} open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
};

function AccountShell(props: CaptureProps) {
  const { firebaseUser } = useApp();
  return <AppShell key={firebaseUser?.uid ?? 'signed-out'} {...props} />;
}

export default function App() {
  const [pendingPeople, setPendingPeople] = useState<PeopleEntry | null>(null);
  const [pendingSharing, setPendingSharing] = useState<SharingEntry | null>(null);
  const [pendingCapture, setPendingCapture] = useState('');
  useEffect(() => {
    const incoming = new URL(window.location.href);
    const params = ['captureUrl', 'captureText', 'captureTitle', 'invite', 'request', 'wishlist', 'connection', 'family'];
    if (!params.some((key) => incoming.searchParams.has(key))) return;
    setPendingSharing(readSharingLink(incoming));
    const connection = incoming.searchParams.get('connection');
    const family = incoming.searchParams.get('family');
    if (connection && /^[a-f0-9]{32}$/.test(connection)) setPendingPeople({ kind: 'connection', id: connection });
    else if (family && /^[a-f0-9]{32}\.[a-f0-9]{32}$/.test(family)) setPendingPeople({ kind: 'family', id: family });
    const url = incoming.searchParams.get('captureUrl') ||
      incoming.searchParams.get('captureText')?.match(/https?:\/\/[^\s]+/)?.[0] || '';
    setPendingCapture(productUrl(url) ?? '');
    params.forEach((key) => incoming.searchParams.delete(key));
    window.history.replaceState(window.history.state, '', incoming);
  }, []);
  return (
    <ErrorBoundary>
      {useEmulators && <p className="bg-[var(--uw-primary)] p-2 text-center text-xs text-[var(--uw-primary-fg)]">Local Firebase emulator · synthetic accounts only</p>}
      <AppProvider>
        <AccountShell pendingCapture={pendingCapture} consumeCapture={() => setPendingCapture('')}
          pendingPeople={pendingPeople} consumePeople={() => setPendingPeople(null)} pendingSharing={pendingSharing} consumeSharing={() => setPendingSharing(null)} />
      </AppProvider>
    </ErrorBoundary>
  );
}

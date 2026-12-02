import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Gift,
  Inbox,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { matchesSearch } from '../types/search';
import { useApp } from '../contexts/AppContext';
import {
  claimGiftToShoppingList,
  deleteGift,
  updateGift,
} from '../services/firestoreService';
import {
  DEFAULT_GIFT_CATEGORIES,
  formatMoney,
  sanitizeExternalUrl,
  type GiftIdea,
} from '../types/domain';

interface GiftsAndInboxViewProps {
  initialCollectionFilter?: string;
  onOpenNewGift: (opts?: { inbox?: boolean; collectionId?: string | null }) => void;
  onEditGift: (gift: GiftIdea) => void;
  onGoToPlan: (id: string) => void;
  onGoToShopping: () => void;
}

export const GiftsAndInboxView: React.FC<GiftsAndInboxViewProps> = ({
  initialCollectionFilter = 'all',
  onOpenNewGift,
  onEditGift,
  onGoToShopping,
  onGoToPlan,
}) => {
  const { firebaseUser, gifts, people, collections } = useApp();
  const [scopeTab, setScopeTab] = useState<'all' | 'boards' | 'inbox'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [personFilter, setPersonFilter] = useState('all');
  const [collectionFilter, setCollectionFilter] = useState(initialCollectionFilter);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'idea' | 'claimed' | 'purchased'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'name' | 'price'>('recent');

  const [duplicateClaimGift, setDuplicateClaimGift] = useState<GiftIdea | null>(null);
  const [assigningGift, setAssigningGift] = useState<GiftIdea | null>(null);
  const [assignRecipients, setAssignRecipients] = useState<string[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const personMap = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const activePeople = useMemo(() => people.filter((p) => !p.archived), [people]);
  const activeCollections = useMemo(() => collections.filter((c) => !c.archived), [collections]);

  const counts = useMemo(() => {
    const active = gifts.filter((g) => !g.archived);
    return {
      all: active.length,
      boards: active.filter((g) => !g.isInbox).length,
      inbox: active.filter((g) => g.isInbox).length,
    };
  }, [gifts]);

  const filteredGifts = useMemo(() => {
    const personNames = new Map(people.map((person) => [person.id, person.name]));
    const occasionNames = new Map(collections.map((event) => [event.id, event.name]));
    const list = gifts.filter((g) => {
      if (g.archived) return false;
      if (scopeTab === 'boards' && g.isInbox) return false;
      if (scopeTab === 'inbox' && !g.isInbox) return false;
      if (personFilter !== 'all' && !g.recipientIds.includes(personFilter)) return false;
      if (collectionFilter !== 'all' && !g.collectionIds.includes(collectionFilter)) return false;
      if (categoryFilter !== 'all' && !g.categories.includes(categoryFilter)) return false;
      if (statusFilter !== 'all' && g.status !== statusFilter) return false;
      return matchesSearch(searchTerm, g.name, g.retailer, g.description, g.notes, g.productCategory,
        g.availability, ...g.categories, ...g.recipientIds.map((id) => personNames.get(id)),
        ...g.collectionIds.map((id) => occasionNames.get(id)));
    });

    if (sortBy === 'name') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortBy === 'price') {
      return [...list].sort((a, b) => Number(a.suggestedPrice == null) - Number(b.suggestedPrice == null)
        || a.currency.localeCompare(b.currency)
        || (a.suggestedPrice ?? 0) - (b.suggestedPrice ?? 0));
    }
    return list;
  }, [gifts, people, collections, scopeTab, personFilter, collectionFilter, categoryFilter, statusFilter, searchTerm, sortBy]);

  const handleGiftAction = async (operation: () => Promise<void>) => {
    setActionError(null);
    try {
      await operation();
    } catch {
      setActionError('Could not update the gift. Refresh the list and try again.');
    }
  };

  const handleClaimClick = async (gift: GiftIdea) => {
    if (!firebaseUser) return;
    if (gift.planCircleId) { onGoToPlan(gift.planCircleId); return; }
    if (gift.isInbox) {
      setAssignRecipients([]);
      setAssigningGift(gift);
      return;
    }
    if (gift.status !== 'idea') {
      setDuplicateClaimGift(gift);
      return;
    }
    await claimGiftToShoppingList(firebaseUser.uid, gift.id);
    setToast(`Added "${gift.name}" to your personal shopping list.`);
    setTimeout(() => setToast(null), 3500);
  };

  const confirmDuplicateClaim = async () => {
    if (!firebaseUser || !duplicateClaimGift) return;
    await claimGiftToShoppingList(firebaseUser.uid, duplicateClaimGift.id, true);
    setToast(`Added another shopping entry for "${duplicateClaimGift.name}".`);
    setDuplicateClaimGift(null);
    setTimeout(() => setToast(null), 3500);
  };

  const confirmAssignInbox = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !assigningGift || assignRecipients.length === 0) return;
    await updateGift(firebaseUser.uid, assigningGift.id, {
      isInbox: false,
      recipientIds: assignRecipients,
    });
    setAssigningGift(null);
    setToast(`Moved "${assigningGift.name}" onto recipient board.`);
    setTimeout(() => setToast(null), 3500);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">Gift Ideas &amp; Inbox</h1>
          <p className="text-sm text-[var(--uw-text-muted)] mt-1">
            Capture ideas across people or park unallocated finds in your private Ideas Inbox.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenNewGift({ inbox: true })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--uw-border)] bg-[var(--uw-surface)] px-3.5 py-2.5 text-sm font-semibold hover:bg-[var(--uw-surface-muted)] min-h-[44px] whitespace-nowrap"
          >
            <Inbox className="w-4 h-4 text-[var(--uw-accent)]" />
            <span>Quick inbox</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onOpenNewGift({
                inbox: scopeTab === 'all' ? undefined : scopeTab === 'inbox',
                collectionId: collectionFilter !== 'all' ? collectionFilter : null,
              })
            }
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] px-4 py-2.5 text-sm font-semibold hover:bg-[var(--uw-primary-hover)] transition-colors min-h-[44px] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add idea</span>
          </button>
        </div>
      </div>

      {actionError && <p role="alert" className="text-sm text-[var(--uw-primary)]">{actionError}</p>}
      {toast && (
        <div className="rounded-2xl bg-[var(--uw-sage-soft)] border border-[var(--uw-sage)]/30 px-4 py-3 text-sm flex items-center justify-between gap-3">
          <span className="font-medium">{toast}</span>
          <button
            type="button"
            onClick={onGoToShopping}
            className="font-bold text-[var(--uw-forest)] hover:underline whitespace-nowrap"
          >
            View shopping list
          </button>
        </div>
      )}

      {/* Scope Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--uw-surface-muted)] self-start">
          {(
            [
              ['all', `All (${counts.all})`],
              ['boards', `Recipient Boards (${counts.boards})`],
              ['inbox', `Ideas Inbox (${counts.inbox})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setScopeTab(key)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[36px] ${
                scopeTab === key
                  ? 'bg-[var(--uw-surface)] text-[var(--uw-text)] shadow-sm'
                  : 'text-[var(--uw-text-muted)] hover:text-[var(--uw-text)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[var(--uw-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search gift, retailer, notes..."
            className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-surface)] pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--uw-ring)]"
          />
        </div>
      </div>

      {/* Filters Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <select
          aria-label="Filter by recipient"
          value={personFilter}
          onChange={(e) => setPersonFilter(e.target.value)}
          className="rounded-xl border border-[var(--uw-border)] bg-[var(--uw-surface)] px-3 py-2 text-xs font-medium min-h-[40px]"
        >
          <option value="all">All recipients</option>
          {activePeople.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by event collection"
          value={collectionFilter}
          onChange={(e) => setCollectionFilter(e.target.value)}
          className="rounded-xl border border-[var(--uw-border)] bg-[var(--uw-surface)] px-3 py-2 text-xs font-medium min-h-[40px]"
        >
          <option value="all">All events</option>
          {activeCollections.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-[var(--uw-border)] bg-[var(--uw-surface)] px-3 py-2 text-xs font-medium min-h-[40px]"
        >
          <option value="all">All categories</option>
          {DEFAULT_GIFT_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="rounded-xl border border-[var(--uw-border)] bg-[var(--uw-surface)] px-3 py-2 text-xs font-medium min-h-[40px]"
        >
          <option value="all">Any status</option>
          <option value="idea">Idea</option>
          <option value="claimed">Claimed</option>
          <option value="purchased">Purchased</option>
        </select>

        <select
          aria-label="Sort gift ideas"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="rounded-xl border border-[var(--uw-border)] bg-[var(--uw-surface)] px-3 py-2 text-xs font-medium min-h-[40px] col-span-2 sm:col-span-1"
        >
          <option value="recent">Sort: Newest</option>
          <option value="name">Sort: Name</option>
          <option value="price">Sort: Price</option>
        </select>
      </div>

      {/* Gift Cards Grid */}
      {filteredGifts.length === 0 ? (
        <div className="rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-10 text-center max-w-xl mx-auto">
          <Gift className="w-10 h-10 text-[var(--uw-accent)] mx-auto mb-3" />
          <h2 className="text-lg font-bold mb-1.5">No gift ideas match</h2>
          <p className="text-sm text-[var(--uw-text-muted)] mb-5">
            Start your stash with a thoughtful idea for someone special, or save a great find in
            your Ideas Inbox.
          </p>
          <button
            type="button"
            onClick={() => onOpenNewGift({ inbox: scopeTab === 'all' ? undefined : scopeTab === 'inbox' })}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] px-5 py-2.5 text-sm font-semibold min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            <span>Add a gift idea</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredGifts.map((gift) => {
            const recipientNames = gift.recipientIds
              .map((id) => personMap.get(id)?.name)
              .filter(Boolean) as string[];
            const safeUrl = sanitizeExternalUrl(gift.url);
            const safePhoto = sanitizeExternalUrl(gift.photoUrl);
            const statusText =
              gift.status === 'purchased'
                ? 'Purchased'
                : gift.status === 'claimed'
                  ? 'Claimed'
                  : 'Idea';

            return (
              <article
                key={gift.id}
                className="rounded-2xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex gap-4">
                  {/* Thumbnail or styled fallback */}
                  <div className="w-16 h-16 rounded-xl bg-[var(--uw-bg)] border border-[var(--uw-border)] overflow-hidden shrink-0 flex items-center justify-center">
                    {safePhoto ? (
                      <img
                        src={safePhoto}
                        alt={gift.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Gift className="w-7 h-7 text-[var(--uw-accent)]" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-base leading-snug line-clamp-2">{gift.name}</h3>
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          referrerPolicy="no-referrer"
                          aria-label={`Open link for ${gift.name}`}
                          className="p-1.5 text-[var(--uw-text-muted)] hover:text-[var(--uw-primary)] shrink-0"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                    </div>

                    <p className="text-xs text-[var(--uw-text-muted)] mt-1">
                      {gift.isInbox ? (
                        <span className="font-semibold text-[var(--uw-primary)]">
                          Ideas Inbox · {gift.retailer}
                        </span>
                      ) : (
                        <>
                          For {recipientNames.join(', ') || 'Unassigned'}
                          {gift.retailer ? ` · ${gift.retailer}` : ''}
                        </>
                      )}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--uw-text-muted)] mt-1">
                      <span
                        className={
                          gift.status === 'purchased'
                            ? 'font-semibold text-[var(--uw-forest)]'
                            : gift.status === 'claimed'
                              ? 'font-semibold text-[var(--uw-primary)]'
                              : ''
                        }
                      >
                        {statusText}
                      </span>
                      {gift.categories.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{gift.categories[0]}</span>
                        </>
                      )}
                      {gift.isSharedGift && gift.recipientIds.length > 1 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Shared by {gift.recipientIds.length}</span>
                        </>
                      )}
                      {!gift.isSharedGift && gift.quantity > 1 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Qty {gift.quantity}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {(gift.productCategory || gift.availability) && (
                  <p className="text-xs text-[var(--uw-text-muted)] break-words">
                    {[gift.productCategory, gift.availability].filter(Boolean).join(' · ')}
                  </p>
                )}

                {gift.description && (
                  <p className="text-xs text-[var(--uw-text-muted)] line-clamp-2 leading-relaxed">
                    {gift.description}
                  </p>
                )}

                <div className="pt-3 border-t border-[var(--uw-border)] flex items-center justify-between gap-2">
                  <span className="text-sm font-bold tabular-nums">
                    {gift.suggestedPrice !== null && gift.suggestedPrice !== undefined
                      ? formatMoney(gift.suggestedPrice, gift.currency)
                      : 'Unpriced'}
                    {gift.quantity > 1 && !gift.isSharedGift && gift.suggestedPrice != null
                      ? ` ea`
                      : ''}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {gift.isInbox ? (
                      <button
                        type="button"
                        onClick={() => void handleGiftAction(() => handleClaimClick(gift))}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] px-3 py-2 text-xs font-semibold min-h-[38px]"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Assign person</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleGiftAction(() => handleClaimClick(gift))}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold min-h-[38px] ${
                          gift.status === 'idea'
                            ? 'bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] hover:bg-[var(--uw-primary-hover)]'
                            : 'border border-[var(--uw-border)] bg-[var(--uw-bg)] text-[var(--uw-text)] hover:bg-[var(--uw-surface-muted)]'
                        }`}
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>{gift.planCircleId ? 'Open plan' : gift.status === 'idea' ? 'Claim' : 'Claim again'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onEditGift(gift)}
                      aria-label={`Edit ${gift.name}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-[var(--uw-border)] hover:bg-[var(--uw-surface-muted)]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => firebaseUser && void handleGiftAction(() => deleteGift(firebaseUser.uid, gift.id))}
                      aria-label={`Delete ${gift.name}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-[var(--uw-border)] text-[var(--uw-text-muted)] hover:text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Duplicate Claim Coordination Prompt */}
      {duplicateClaimGift && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-6 shadow-xl space-y-4">
            <h2 className="text-lg font-bold">Already claimed on a shopping list</h2>
            <p className="text-sm text-[var(--uw-text-muted)] leading-relaxed">
              <strong>{duplicateClaimGift.name}</strong> is already marked{' '}
              <strong>{duplicateClaimGift.status}</strong>. Adding another entry works well for
              joint gifts or buying an extra unit — would you like to add it to your shopping list
              too?
            </p>
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setDuplicateClaimGift(null)}
                className="flex-1 rounded-xl border border-[var(--uw-border)] py-2.5 text-sm font-semibold min-h-[44px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleGiftAction(confirmDuplicateClaim)}
                className="flex-1 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] py-2.5 text-sm font-semibold min-h-[44px]"
              >
                Add to shopping list
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign Inbox Gift to Recipient Modal */}
      {assigningGift && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <form
            onSubmit={(e) => void handleGiftAction(() => confirmAssignInbox(e))}
            className="w-full max-w-md rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-6 shadow-xl space-y-4"
          >
            <h2 className="text-lg font-bold">Assign &ldquo;{assigningGift.name}&rdquo;</h2>
            <p className="text-xs text-[var(--uw-text-muted)]">
              Choose who this idea is for to move it from your Ideas Inbox onto their board.
            </p>
            <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto">
              {activePeople.map((p) => {
                const selected = assignRecipients.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setAssignRecipients((prev) =>
                        prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                      )
                    }
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border min-h-[38px] ${
                      selected
                        ? 'bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] border-[var(--uw-primary)]'
                        : 'bg-[var(--uw-bg)] border-[var(--uw-border)]'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setAssigningGift(null)}
                className="flex-1 rounded-xl border border-[var(--uw-border)] py-2.5 text-sm font-semibold min-h-[44px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={assignRecipients.length === 0}
                className="flex-1 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] py-2.5 text-sm font-semibold min-h-[44px] disabled:opacity-50"
              >
                Move to board
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

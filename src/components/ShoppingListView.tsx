import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Edit3,
  ExternalLink,
  Gift,
  Lock,
  Plus,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { matchesSearch } from '../types/search';
import { BudgetPanel } from './BudgetPanel';
import { useApp } from '../contexts/AppContext';
import {
  createShoppingItem,
  releaseShoppingClaim,
  toggleShoppingPurchased,
  toggleShoppingWrapped,
  updateShoppingItemOverrides,
} from '../services/firestoreService';
import {
  computeShoppingItemTotal,
  CURRENCIES,
  formatMoney,
  getManualEquivalent,
  summarizeShoppingCosts,
  sanitizeExternalUrl,
  type ShoppingItem,
} from '../types/domain';

export const ShoppingListView: React.FC<{ initialItemId?: string | null }> = ({ initialItemId }) => {
  const { firebaseUser, profile, shoppingItems, gifts, people, collections } = useApp();
  const [selectedItemId, setSelectedItemId] = useState(initialItemId);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'recent' | 'name' | 'price'>('recent');
  const [groupBy, setGroupBy] = useState<'all' | 'store' | 'recipient'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'to_buy' | 'purchased' | 'wrapped'>('all');
  const [collectionFilter, setCollectionFilter] = useState('all');
  const [personFilter, setPersonFilter] = useState('all');
  const [collapsePurchased, setCollapsePurchased] = useState(false);

  // Override / Add direct shopping item modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ShoppingItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [recipientIds, setRecipientIds] = useState<string[]>([]);
  const [collectionIds, setCollectionIds] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [isSharedGift, setIsSharedGift] = useState(false);
  const [unitPrice, setUnitPrice] = useState('');
  const [personalContribution, setPersonalContribution] = useState('');
  const [isJointPurchase, setIsJointPurchase] = useState(false);
  const [currency, setCurrency] = useState(profile?.preferredCurrency || 'NZD');
  const [allocations, setAllocations] = useState<Record<string, string>>({});
  const [manualEquivalent, setManualEquivalent] = useState('');
  const [retailer, setRetailer] = useState('');
  const [branch, setBranch] = useState('');
  const [url, setUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const personMap = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const giftMap = useMemo(() => new Map(gifts.map((g) => [g.id, g])), [gifts]);
  const activePeople = useMemo(() => people.filter((p) => !p.archived), [people]);
  const activeCollections = useMemo(() => collections.filter((c) => !c.archived), [collections]);
  const preferredCurrency = profile?.preferredCurrency || 'NZD';

  const filteredItems = useMemo(() => {
    return shoppingItems.filter((item) => {
      if (selectedItemId && item.id !== selectedItemId) return false;
      if (item.archived && item.id !== selectedItemId) return false;
      if (!matchesSearch(search, item.name, item.notes, item.retailer, ...item.categories)) return false;
      if (statusFilter === 'to_buy' && item.purchased) return false;
      if (statusFilter === 'purchased' && !item.purchased) return false;
      if (statusFilter === 'wrapped' && !item.wrapped) return false;
      if (collectionFilter !== 'all' && !item.collectionIds.includes(collectionFilter)) return false;
      if (personFilter !== 'all' && !item.recipientIds.includes(personFilter)) return false;
      return true;
    }).sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name);
      if (sort === 'price') {
        const first = computeShoppingItemTotal(a);
        const second = computeShoppingItemTotal(b);
        return Number(first === null) - Number(second === null) || a.currency.localeCompare(b.currency)
          || (first ?? 0) - (second ?? 0);
      }
      return 0;
    });
  }, [shoppingItems, statusFilter, collectionFilter, personFilter, search, sort, selectedItemId]);

  const currencyTotals = useMemo(
    () => summarizeShoppingCosts(filteredItems, preferredCurrency),
    [filteredItems, preferredCurrency]
  );

  const groupedSections = useMemo(() => {
    const visible = collapsePurchased
      ? filteredItems.filter((i) => !i.purchased)
      : filteredItems;

    if (groupBy === 'all') {
      return [{ key: 'all', title: 'Shopping List', items: visible }];
    }

    if (groupBy === 'store') {
      const map = new Map<string, ShoppingItem[]>();
      for (const item of visible) {
        const key = item.retailer?.trim() || 'No store set';
        const list = map.get(key) || [];
        list.push(item);
        map.set(key, list);
      }
      return Array.from(map.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([store, items]) => ({ key: store, title: store, items }));
    }

    const map = new Map<string | null, ShoppingItem[]>();
    for (const item of visible) {
      const recipients = item.recipientIds.length ? [...new Set(item.recipientIds)] : [null];
      for (const id of recipients) {
        const list = map.get(id) ?? [];
        list.push(item);
        map.set(id, list);
      }
    }
    return Array.from(map.entries()).map(([id, items]) => ({
      key: id ?? 'unassigned', title: id ? personMap.get(id)?.name ?? 'Former recipient' : 'Unassigned', items,
    })).sort((a, b) => a.title.localeCompare(b.title));
  }, [filteredItems, groupBy, collapsePurchased, personMap]);

  const purchasedCollapsedCount = useMemo(
    () => (collapsePurchased ? filteredItems.filter((i) => i.purchased).length : 0),
    [filteredItems, collapsePurchased]
  );

  const openNewDirect = () => {
    setEditingItem(null);
    setItemName('');
    setRecipientIds([]);
    setCollectionIds(collectionFilter !== 'all' ? [collectionFilter] : []);
    setQuantity(1);
    setIsSharedGift(false);
    setUnitPrice('');
    setPersonalContribution('');
    setIsJointPurchase(false);
    setCurrency(preferredCurrency);
    setManualEquivalent('');
    setAllocations({});
    setRetailer('');
    setBranch('');
    setUrl('');
    setNotes('');
    setModalError(null);
    setModalOpen(true);
  };

  const openEditItem = (item: ShoppingItem) => {
    setEditingItem(item);
    setItemName(item.name);
    setRecipientIds(item.recipientIds);
    setCollectionIds(item.collectionIds);
    setQuantity(item.quantity);
    setIsSharedGift(item.isSharedGift);
    setUnitPrice(
      item.unitPrice !== null && item.unitPrice !== undefined ? String(item.unitPrice) : ''
    );
    setPersonalContribution(
      item.personalContribution !== null && item.personalContribution !== undefined
        ? String(item.personalContribution)
        : ''
    );
    setIsJointPurchase(item.isJointPurchase);
    setCurrency(item.currency);
    setManualEquivalent(
      getManualEquivalent(item, preferredCurrency)?.toString() ?? ''
    );
    setAllocations(Object.fromEntries(Object.entries(item.recipientAllocations ?? {}).map(([id, amount]) => [id, String(amount)])));
    setRetailer(item.retailer || '');
    setBranch(item.branch || '');
    setUrl(item.url || '');
    setNotes(item.notes || '');
    setModalError(null);
    setModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setModalError(null);

    if (!itemName.trim()) {
      setModalError('Item name is required.');
      return;
    }
    const safeUrl = url.trim() ? sanitizeExternalUrl(url) : null;
    if (url.trim() && !safeUrl) {
      setModalError('Link must start with https:// or http://');
      return;
    }

    const parsedUnit = unitPrice.trim() ? Number(unitPrice) : null;
    const parsedContrib = isJointPurchase && personalContribution.trim() ? Number(personalContribution) : null;
    const parsedEquiv =
      currency !== preferredCurrency && manualEquivalent.trim() ? Number(manualEquivalent) : null;

    if ([parsedUnit, parsedContrib, parsedEquiv].some((amount) =>
      amount !== null && (!Number.isFinite(amount) || amount < 0))) {
      setModalError('Enter valid, non-negative amounts.');
      return;
    }

    const shared = isSharedGift && recipientIds.length > 1;
    const allocated = Object.fromEntries(recipientIds.slice(0, 8).flatMap((id) =>
      allocations[id]?.trim() ? [[id, Number(allocations[id])]] : []));
    const allocationValues = Object.values(allocated);
    const total = computeShoppingItemTotal({
      personalContribution: parsedContrib, unitPrice: parsedUnit, quantity, isSharedGift: shared,
    });
    if (allocationValues.some((amount) => !Number.isFinite(amount) || amount < 0 || amount > 1000000)
      || (allocationValues.length > 0 && (total === null || allocationValues.reduce((a, b) => a + b, 0) > total + 1e-8))) {
      setModalError('Allocations need a known total and cannot add up to more than it.');
      return;
    }

    const preserveOtherEquivalent = editingItem?.currency === currency
      && editingItem.manualEquivalentCurrency !== preferredCurrency
      && parsedEquiv === null;

    setSaving(true);
    try {
      const payload = {
        name: itemName,
        recipientIds,
        collectionIds,
        categories: editingItem?.categories || [],
        quantity: isSharedGift && recipientIds.length > 1 ? 1 : quantity,
        isSharedGift: recipientIds.length > 1 ? isSharedGift : false,
        unitPrice: parsedUnit,
        personalContribution: parsedContrib,
        recipientAllocations: allocated,
        isJointPurchase,
        currency,
        ...(preserveOtherEquivalent ? {} : {
          manualEquivalentPrice: parsedEquiv,
          manualEquivalentCurrency: parsedEquiv === null ? null : preferredCurrency,
        }),
        retailer: retailer || null,
        branch: branch || null,
        url: safeUrl,
        notes: notes || null,
      };
      if (editingItem) {
        await updateShoppingItemOverrides(firebaseUser.uid, editingItem.id, payload);
      } else {
        await createShoppingItem(firebaseUser.uid, payload);
      }
      setModalOpen(false);
    } catch {
      setModalError('Could not save this shopping item. Check the values and try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleShoppingAction = async (operation: () => Promise<void>) => {
    setActionError(null);
    try {
      await operation();
    } catch {
      setActionError('Could not update the shopping list. Refresh the list and try again.');
    }
  };

  const handleRelease = async (item: ShoppingItem) => {
    if (!firebaseUser) return;
    if (item.purchased) {
      setModalError('Purchased items are protected from deletion. Uncheck purchased first.');
      return;
    }
    try {
      await releaseShoppingClaim(firebaseUser.uid, item.id);
      setModalOpen(false);
    } catch {
      setModalError('Could not remove this item. Refresh the list and try again.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold">Personal Shopping List</h1>
            <Lock className="w-4 h-4 text-[var(--uw-text-muted)]" aria-label="Strictly private" />
          </div>
          <p className="text-sm text-[var(--uw-text-muted)] mt-1">
            Private to you — personal prices, store overrides, and wrapped checks never alter shared
            gift ideas.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewDirect}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] px-4 py-2.5 text-sm font-semibold hover:bg-[var(--uw-primary-hover)] transition-colors min-h-[44px] whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add shopping item</span>
        </button>
      </div>

      {actionError && <p role="alert" className="text-sm text-[var(--uw-primary)]">{actionError}</p>}

      <BudgetPanel />

      {/* Totals Summary Bar */}
      {filteredItems.length > 0 && (
        <div className="rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-5 space-y-3">
          {currencyTotals.map(([cur, stats]) => (
            <div
              key={cur}
              className="grid grid-cols-2 sm:grid-cols-4 gap-4 items-center"
            >
              <div>
                <span className="block text-xs text-[var(--uw-text-muted)]">
                  Outstanding ({cur})
                </span>
                <span className="text-xl font-bold tabular-nums text-[var(--uw-primary)]">
                  {stats.outstanding === null ? '—' : formatMoney(stats.outstanding, cur)}
                </span>
              </div>
              <div>
                <span className="block text-xs text-[var(--uw-text-muted)]">
                  Purchased ({cur})
                </span>
                <span className="text-xl font-bold tabular-nums text-[var(--uw-forest)]">
                  {stats.purchased === null ? '—' : formatMoney(stats.purchased, cur)}
                </span>
              </div>
              <div>
                <span className="block text-xs text-[var(--uw-text-muted)]">
                  Total committed ({cur})
                </span>
                <span className="text-xl font-bold tabular-nums">
                  {stats.total === null ? '—' : formatMoney(stats.total, cur)}
                </span>
              </div>
              <div>
                <span className="block text-xs text-[var(--uw-text-muted)]">Unpriced items</span>
                <span className="text-base font-semibold tabular-nums">
                  {stats.unpricedCount} {stats.unpricedCount === 1 ? 'item' : 'items'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {selectedItemId && <button type="button" className="rounded-xl border border-[var(--uw-border)] p-2 text-sm"
          onClick={() => setSelectedItemId(null)}>Show all shopping</button>}
        <input type="search" aria-label="Search shopping" value={search} onChange={(event) => setSearch(event.target.value)}
          placeholder="Find an item, store or note" className="min-w-0 flex-1 rounded-xl border border-[var(--uw-border)] bg-[var(--uw-surface)] px-3 py-2 text-sm" />
        <select aria-label="Sort shopping" value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}
          className="rounded-xl border border-[var(--uw-border)] bg-[var(--uw-surface)] px-3 py-2 text-sm">
          <option value="recent">Recent</option><option value="name">Name</option><option value="price">Price by currency</option>
        </select>
      </div>
      {/* Grouping & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--uw-surface-muted)]">
            {(
              [
                ['all', 'All'],
                ['store', 'By Store'],
                ['recipient', 'By Recipient'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setGroupBy(key)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[36px] ${
                  groupBy === key
                    ? 'bg-[var(--uw-surface)] text-[var(--uw-text)] shadow-sm'
                    : 'text-[var(--uw-text-muted)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCollapsePurchased((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold min-h-[40px] ${
              collapsePurchased
                ? 'bg-[var(--uw-sage-soft)] border-[var(--uw-sage)] text-[var(--uw-text)]'
                : 'bg-[var(--uw-surface)] border-[var(--uw-border)] text-[var(--uw-text-muted)]'
            }`}
          >
            {collapsePurchased ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>{collapsePurchased ? 'Show purchased' : 'Collapse purchased'}</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 [&>select]:min-w-0">
          <select
            aria-label="Filter shopping by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="rounded-xl border border-[var(--uw-border)] bg-[var(--uw-surface)] px-3 py-2 text-xs font-medium min-h-[40px]"
          >
            <option value="all">All statuses</option>
            <option value="to_buy">To buy</option>
            <option value="purchased">Purchased</option>
            <option value="wrapped">Wrapped</option>
          </select>

          <select
            aria-label="Filter shopping by event"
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
            aria-label="Filter shopping by recipient"
            value={personFilter}
            onChange={(e) => setPersonFilter(e.target.value)}
            className="rounded-xl border border-[var(--uw-border)] bg-[var(--uw-surface)] px-3 py-2 text-xs font-medium min-h-[40px]"
          >
            <option value="all">All people</option>
            {activePeople.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Shopping Sections */}
      {filteredItems.length === 0 ? (
        <div className="rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-10 text-center max-w-xl mx-auto">
          <ShoppingCart className="w-10 h-10 text-[var(--uw-accent)] mx-auto mb-3" />
          <h2 className="text-lg font-bold mb-1.5">All caught up!</h2>
          <p className="text-sm text-[var(--uw-text-muted)] mb-5">
            Claim a gift idea or add an item directly to track stores, personal prices, and
            wrapping progress.
          </p>
          <button
            type="button"
            onClick={openNewDirect}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] px-5 py-2.5 text-sm font-semibold min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            <span>Add shopping item</span>
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedSections.map((section) => {
            if (section.items.length === 0) return null;
            return (
              <section
                key={section.key}
                className="rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] overflow-hidden"
              >
                <div className="px-5 py-3.5 bg-[var(--uw-surface-muted)]/50 border-b border-[var(--uw-border)] flex items-center justify-between">
                  <h2 className="text-base font-bold">{section.title}</h2>
                  <span className="text-xs font-semibold text-[var(--uw-text-muted)] tabular-nums">
                    {section.items.length} {section.items.length === 1 ? 'item' : 'items'}
                  </span>
                </div>

                <div className="divide-y divide-[var(--uw-border)]">
                  {section.items.map((item) => {
                    const recipientNames = item.recipientIds
                      .map((id) => personMap.get(id)?.name)
                      .filter(Boolean) as string[];
                    const linkedGift = item.giftId ? giftMap.get(item.giftId) : undefined;
                    const itemTotal = computeShoppingItemTotal(item);
                    const equivalent = getManualEquivalent(item, preferredCurrency);
                    const safeUrl = sanitizeExternalUrl(item.url);

                    const hasPriceOverride =
                      linkedGift &&
                      linkedGift.suggestedPrice !== null &&
                      linkedGift.suggestedPrice !== undefined &&
                      item.unitPrice !== null &&
                      item.unitPrice !== undefined &&
                      linkedGift.suggestedPrice !== item.unitPrice;

                    return (
                      <div
                        key={`${section.key}-${item.id}`}
                        className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--uw-bg)]/50 transition-colors"
                      >
                        <div className="flex items-start sm:items-center gap-3 flex-1 min-w-0">
                          {/* Purchased Checkbox */}
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={item.purchased}
                            aria-label={`Mark ${item.name} as purchased`}
                            onClick={() =>
                              firebaseUser &&
                              void handleShoppingAction(() =>
                                toggleShoppingPurchased(firebaseUser.uid, item.id, !item.purchased))
                            }
                            className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center shrink-0"
                          >
                            <span
                              className={`w-6 h-6 rounded-lg border flex items-center justify-center transition-colors ${
                                item.purchased
                                  ? 'bg-[var(--uw-forest)] border-[var(--uw-forest)] text-white'
                                  : 'border-[var(--uw-border)] bg-[var(--uw-bg)]'
                              }`}
                            >
                              {item.purchased && <Check className="w-4 h-4" strokeWidth={3} />}
                            </span>
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`font-semibold text-sm sm:text-base ${
                                  item.purchased ? 'line-through text-[var(--uw-text-muted)]' : ''
                                }`}
                              >
                                {item.name}
                              </span>
                              {item.quantity > 1 && !item.isSharedGift && (
                                <span className="text-xs font-bold text-[var(--uw-text-muted)] tabular-nums">
                                  ×{item.quantity}
                                </span>
                              )}
                              {item.isSharedGift && item.recipientIds.length > 1 && (
                                <span className="text-xs font-semibold text-[var(--uw-primary)]">
                                  Shared ({item.recipientIds.length} people)
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--uw-text-muted)] mt-0.5">
                              <span>
                                {recipientNames.length > 0
                                  ? `For ${recipientNames.join(', ')}`
                                  : 'Unassigned'}
                              </span>
                              {item.retailer && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {item.retailer}
                                    {item.branch ? ` (${item.branch})` : ''}
                                  </span>
                                </>
                              )}
                              {item.isJointPurchase && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Your joint share</span>
                                </>
                              )}
                              {hasPriceOverride && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    Suggestion:{' '}
                                    {formatMoney(linkedGift!.suggestedPrice!, linkedGift!.currency)}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 pl-10 sm:pl-0">
                          {/* Private Wrapped Checkbox */}
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={item.wrapped}
                            aria-label={`Mark ${item.name} as wrapped`}
                            onClick={() =>
                              firebaseUser &&
                              void handleShoppingAction(() => toggleShoppingWrapped(firebaseUser.uid, item.id, !item.wrapped))
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border min-h-[38px] transition-colors ${
                              item.wrapped
                                ? 'bg-[var(--uw-sage-soft)] border-[var(--uw-sage)] text-[var(--uw-text)]'
                                : 'bg-[var(--uw-bg)] border-[var(--uw-border)] text-[var(--uw-text-muted)]'
                            }`}
                          >
                            <Gift className="w-3.5 h-3.5" />
                            <span>{item.wrapped ? 'Wrapped' : 'Wrap'}</span>
                          </button>

                          <div className="text-right min-w-[78px]">
                            <span className="block text-sm font-bold tabular-nums">
                              {itemTotal !== null
                                ? formatMoney(itemTotal, item.currency)
                                : 'Unpriced'}
                            </span>
                            {equivalent !== null && (
                                <span className="block text-[11px] text-[var(--uw-text-muted)] tabular-nums">
                                  ≈ {formatMoney(equivalent, preferredCurrency)}
                                </span>
                              )}
                          </div>

                          <div className="flex items-center gap-1">
                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                referrerPolicy="no-referrer"
                                aria-label={`Open shopping link for ${item.name}`}
                                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-[var(--uw-surface-muted)] text-[var(--uw-text-muted)]"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditItem(item)}
                              aria-label={`Edit personal shopping details for ${item.name}`}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-[var(--uw-surface-muted)] text-[var(--uw-text-muted)]"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {collapsePurchased && purchasedCollapsedCount > 0 && (
            <button
              type="button"
              onClick={() => setCollapsePurchased(false)}
              className="w-full rounded-2xl border border-[var(--uw-border)] bg-[var(--uw-surface)] py-3 text-xs font-semibold text-[var(--uw-text-muted)] hover:text-[var(--uw-text)]"
            >
              {purchasedCollapsedCount} purchased{' '}
              {purchasedCollapsedCount === 1 ? 'item' : 'items'} collapsed — click to show
            </button>
          )}
        </div>
      )}

      {/* Personal Overrides / Direct Add Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] shadow-xl text-[var(--uw-text)]">
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-[var(--uw-surface)] border-b border-[var(--uw-border)]">
              <h2 className="text-lg font-bold">
                {editingItem ? 'Personal shopping details' : 'Add shopping item'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close shopping item modal"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--uw-surface-muted)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveItem(e)} className="p-6 space-y-4">
              {editingItem?.giftId && (
                <div className="rounded-xl bg-[var(--uw-bg)] border border-[var(--uw-border)] px-3.5 py-2.5 text-xs text-[var(--uw-text-muted)]">
                  Changes here only update <strong>your personal shopping list</strong>. The original
                  gift suggestion remains unchanged.
                </div>
              )}

              {modalError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-sm text-red-900">
                  {modalError}
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold mb-1.5" htmlFor="shop-name">
                  Item name *
                </label>
                <input
                  id="shop-name"
                  type="text"
                  required
                  maxLength={200}
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <span className="block text-sm font-semibold mb-1.5">Recipients</span>
                <div className="flex flex-wrap gap-2">
                  {activePeople.map((p) => {
                    const active = recipientIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          setRecipientIds((prev) =>
                            prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                          )
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border min-h-[36px] ${
                          active
                            ? 'bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] border-[var(--uw-primary)]'
                            : 'bg-[var(--uw-bg)] border-[var(--uw-border)]'
                        }`}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {recipientIds.length > 1 && (
                <label className="flex items-center gap-2.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isSharedGift}
                    onChange={(e) => setIsSharedGift(e.target.checked)}
                    className="w-4 h-4 accent-[var(--uw-primary)]"
                  />
                  <span>One shared gift split across selected recipients (counted once)</span>
                </label>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-semibold mb-1.5" htmlFor="shop-price">
                    {isJointPurchase ? 'Full price' : 'Unit price'}
                  </label>
                  <input
                    id="shop-price"
                    type="number"
                    step="0.01"
                    min="0"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3 py-2.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1.5" htmlFor="shop-currency">
                    Currency
                  </label>
                  <select
                    id="shop-currency"
                    value={currency}
                    onChange={(e) => {
                      setCurrency(e.target.value);
                      setManualEquivalent('');
                      setAllocations({});
                    }}
                    className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3 py-2.5 text-sm"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1.5" htmlFor="shop-qty">
                    Quantity
                  </label>
                  <input
                    id="shop-qty"
                    type="number"
                    min="1"
                    max="999"
                    value={isSharedGift && recipientIds.length > 1 ? 1 : quantity}
                    disabled={isSharedGift && recipientIds.length > 1}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3 py-2.5 text-sm tabular-nums"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={isJointPurchase}
                  onChange={(e) => setIsJointPurchase(e.target.checked)}
                  className="w-4 h-4 accent-[var(--uw-primary)]"
                />
                <span>Joint purchase (record my private contribution)</span>
              </label>

              {isJointPurchase && (
                <div>
                  <label className="block text-sm font-semibold mb-1.5" htmlFor="shop-contrib">
                    Your total private contribution ({currency})
                  </label>
                  <input
                    id="shop-contrib"
                    type="number"
                    step="0.01"
                    min="0"
                    value={personalContribution}
                    onChange={(e) => setPersonalContribution(e.target.value)}
                    placeholder="Amount you are paying"
                    className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm tabular-nums"
                  />
                </div>
              )}

              {recipientIds.length > 1 && <fieldset className="space-y-2">
                <legend className="text-sm font-semibold">Private recipient allocations ({currency})</legend>
                <p className="text-xs text-[var(--uw-text-muted)]">Optional amounts for up to eight recipients. Leave a field blank if its share is unknown.</p>
                {recipientIds.slice(0, 8).map((id) => <label key={id} className="block text-sm">
                  {personMap.get(id)?.name ?? 'Recipient'}
                  <input type="number" min="0" max="1000000" step="0.01"
                    className="block w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3 py-2"
                    value={allocations[id] ?? ''} onChange={(event) => {
                      const amount = event.target.value;
                      setAllocations((previous) => ({ ...previous, [id]: amount }));
                    }} />
                </label>)}
              </fieldset>}

              {currency !== preferredCurrency && (
                <div>
                  <label className="block text-sm font-semibold mb-1.5" htmlFor="shop-equiv">
                    Manual total equivalent in {preferredCurrency} (optional)
                  </label>
                  <input
                    id="shop-equiv"
                    type="number"
                    step="0.01"
                    min="0"
                    value={manualEquivalent}
                    onChange={(e) => setManualEquivalent(e.target.value)}
                    placeholder={`Enter ${preferredCurrency} total manually`}
                    className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm tabular-nums"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-semibold mb-1.5" htmlFor="shop-retailer">
                    Store override
                  </label>
                  <input
                    id="shop-retailer"
                    type="text"
                    maxLength={120}
                    value={retailer}
                    onChange={(e) => setRetailer(e.target.value)}
                    className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1.5" htmlFor="shop-branch">
                    Branch
                  </label>
                  <input
                    id="shop-branch"
                    type="text"
                    maxLength={120}
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1.5" htmlFor="shop-url">
                  Personal purchase link
                </label>
                <input
                  id="shop-url"
                  type="url"
                  maxLength={2000}
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1.5" htmlFor="shop-notes">
                  Private shopping notes
                </label>
                <textarea
                  id="shop-notes"
                  rows={2}
                  maxLength={2000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2 text-sm"
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 rounded-xl border border-[var(--uw-border)] py-3 text-sm font-semibold min-h-[44px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] py-3 text-sm font-semibold min-h-[44px] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save changes'}
                </button>
              </div>

              {editingItem && (
                <div className="pt-3 border-t border-[var(--uw-border)] flex items-center justify-between">
                  <button
                    type="button"
                    disabled={editingItem.purchased}
                    onClick={() => void handleRelease(editingItem)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 disabled:text-[var(--uw-text-muted)] disabled:cursor-not-allowed min-h-[38px]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {editingItem.purchased
                        ? 'Purchased items are protected from deletion'
                        : 'Release claim & remove from list'}
                    </span>
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

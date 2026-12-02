import React, { useEffect, useMemo, useState } from 'react';
import { Inbox, ShoppingBag, Users, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { createGift, updateGift } from '../services/firestoreService';
import {
  CURRENCIES,
  DEFAULT_GIFT_CATEGORIES,
  sanitizeExternalUrl,
  type GiftIdea,
} from '../types/domain';

import { extractProductLink } from '../types/planning';

interface GiftFormModalProps {
  open: boolean;
  onClose: () => void;
  editingGift?: GiftIdea | null;
  defaultPersonId?: string | null;
  defaultInbox?: boolean;
  defaultCollectionId?: string | null;
  captureUrl?: string;
}

export const GiftFormModal: React.FC<GiftFormModalProps> = ({
  open,
  onClose,
  editingGift = null,
  defaultPersonId = null,
  defaultInbox = false,
  defaultCollectionId = null,
  captureUrl = '',
}) => {
  const { firebaseUser, profile, people, collections, gifts, shoppingItems } = useApp();

  const [name, setName] = useState('');
  const [isInbox, setIsInbox] = useState(false);
  const [recipientIds, setRecipientIds] = useState<string[]>([]);
  const [collectionIds, setCollectionIds] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [suggestedPrice, setSuggestedPrice] = useState('');
  const [currency, setCurrency] = useState(profile?.preferredCurrency || 'NZD');
  const [retailer, setRetailer] = useState('');
  const [branch, setBranch] = useState('');
  const [url, setUrl] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [isSharedGift, setIsSharedGift] = useState(false);
  const [claimOnCreation, setClaimOnCreation] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activePeople = useMemo(() => people.filter((p) => !p.archived), [people]);
  const activeCollections = useMemo(() => collections.filter((c) => !c.archived), [collections]);

  const knownRetailers = useMemo(() => {
    const set = new Set<string>();
    for (const g of [...gifts, ...shoppingItems]) {
      if (g.retailer?.trim()) set.add(g.retailer.trim());
    }
    return Array.from(set).sort();
  }, [gifts, shoppingItems]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingGift) {
      setName(editingGift.name);
      setIsInbox(editingGift.isInbox);
      setRecipientIds(editingGift.recipientIds);
      setCollectionIds(editingGift.collectionIds);
      setCategories(editingGift.categories);
      setSuggestedPrice(
        editingGift.suggestedPrice !== null && editingGift.suggestedPrice !== undefined
          ? String(editingGift.suggestedPrice)
          : ''
      );
      setCurrency(editingGift.currency);
      setRetailer(editingGift.retailer || '');
      setBranch(editingGift.branch || '');
      setUrl(editingGift.url || '');
      setPhotoUrl(editingGift.photoUrl || '');
      setDescription(editingGift.description || '');
      setNotes(editingGift.notes || '');
      setQuantity(editingGift.quantity || 1);
      setIsSharedGift(editingGift.isSharedGift);
      setClaimOnCreation(false);
    } else {
      const captured = captureUrl ? extractProductLink(captureUrl) : null;
      setName(captured?.title ?? '');
      setIsInbox(defaultInbox);
      setRecipientIds(defaultPersonId ? [defaultPersonId] : []);
      setCollectionIds(defaultCollectionId ? [defaultCollectionId] : []);
      setCategories([]);
      setSuggestedPrice('');
      setCurrency(profile?.preferredCurrency || 'NZD');
      setRetailer(captured?.retailer ?? '');
      setBranch('');
      setUrl(captured?.url ?? '');
      setPhotoUrl('');
      setDescription('');
      setNotes('');
      setQuantity(1);
      setIsSharedGift(false);
      setClaimOnCreation(false);
    }
  }, [open, editingGift, defaultPersonId, defaultInbox, defaultCollectionId, profile?.preferredCurrency, captureUrl]);

  if (!open || !firebaseUser) return null;

  const toggleItem = (list: string[], val: string, setter: (next: string[]) => void) => {
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const useLinkDetails = () => {
    setError(null);
    const details = extractProductLink(url);
    if (!details) {
      setError('Enter an HTTP or HTTPS product link.');
      return;
    }
    if (!name.trim()) setName(details.title);
    if (!retailer.trim()) setRetailer(details.retailer);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Please enter a gift name.');
      return;
    }
    if (isInbox && !retailer.trim()) {
      setError('Private Ideas Inbox items require a store or source (e.g. Weekend Market, Bookshop).');
      return;
    }
    if (!isInbox && recipientIds.length === 0) {
      setError('Please select at least one recipient, or save this to your Ideas Inbox.');
      return;
    }

    const safeUrl = url.trim() ? sanitizeExternalUrl(url) : null;
    if (url.trim() && !safeUrl) {
      setError('Product link must start with https:// or http://');
      return;
    }
    const safePhoto = photoUrl.trim() ? sanitizeExternalUrl(photoUrl) : null;
    if (photoUrl.trim() && !safePhoto) {
      setError('Photo link must start with https:// or http://');
      return;
    }

    const parsedPrice = suggestedPrice.trim() ? Number(suggestedPrice) : null;
    if (parsedPrice !== null && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
      setError('Please enter a valid price.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name,
        description: description || null,
        photoUrl: safePhoto,
        url: safeUrl,
        isInbox,
        recipientIds: isInbox ? [] : recipientIds,
        collectionIds,
        categories,
        suggestedPrice: parsedPrice,
        currency,
        retailer: retailer || null,
        branch: branch || null,
        notes: notes || null,
        quantity: !isInbox && isSharedGift && recipientIds.length > 1 ? 1 : quantity,
        isSharedGift: !isInbox && recipientIds.length > 1 ? isSharedGift : false,
      };

      if (editingGift) {
        await updateGift(firebaseUser.uid, editingGift.id, payload);
      } else {
        await createGift(firebaseUser.uid, {
          ...payload,
          claimOnCreation: !isInbox && claimOnCreation,
        });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] shadow-xl text-[var(--uw-text)]">
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-[var(--uw-surface)] border-b border-[var(--uw-border)]">
          <h2 className="text-lg font-bold">
            {editingGift ? 'Edit gift idea' : 'Add gift idea'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close gift form"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--uw-surface-muted)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-5">
          {/* Destination Mode: Recipient Board vs Ideas Inbox */}
          <div className="grid grid-cols-2 gap-2.5 p-1 rounded-2xl bg-[var(--uw-surface-muted)]">
            <button
              type="button"
              onClick={() => setIsInbox(false)}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-colors min-h-[42px] ${
                !isInbox
                  ? 'bg-[var(--uw-surface)] text-[var(--uw-text)] shadow-sm'
                  : 'text-[var(--uw-text-muted)]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>For recipient(s)</span>
            </button>
            <button
              type="button"
              onClick={() => setIsInbox(true)}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-colors min-h-[42px] ${
                isInbox
                  ? 'bg-[var(--uw-surface)] text-[var(--uw-text)] shadow-sm'
                  : 'text-[var(--uw-text-muted)]'
              }`}
            >
              <Inbox className="w-4 h-4" />
              <span>Private Ideas Inbox</span>
            </button>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-900">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold mb-1.5" htmlFor="gift-name">
              Gift name *
            </label>
            <input
              id="gift-name"
              type="text"
              required
              maxLength={200}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Merino wool scarf or Ceramic pour-over"
              className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--uw-ring)]"
            />
          </div>

          {!isInbox && (
            <div>
              <span className="block text-sm font-semibold mb-1.5">Recipients *</span>
              {activePeople.length === 0 ? (
                <p className="text-xs text-[var(--uw-text-muted)]">
                  No people on your radar yet — switch to Private Ideas Inbox above, or add a person first.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {activePeople.map((p) => {
                    const selected = recipientIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleItem(recipientIds, p.id, setRecipientIds)}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors min-h-[38px] ${
                          selected
                            ? 'bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] border-[var(--uw-primary)]'
                            : 'bg-[var(--uw-bg)] text-[var(--uw-text)] border-[var(--uw-border)] hover:bg-[var(--uw-surface-muted)]'
                        }`}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {recipientIds.length > 1 && (
                <div className="mt-3 rounded-2xl bg-[var(--uw-bg)] border border-[var(--uw-border)] p-3.5 space-y-2">
                  <span className="block text-xs font-bold">Multiple recipients selected</span>
                  <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="shared-mode"
                      checked={isSharedGift}
                      onChange={() => setIsSharedGift(true)}
                      className="mt-0.5 accent-[var(--uw-primary)]"
                    />
                    <span>
                      <strong>One shared gift</strong> between {recipientIds.length} people (e.g.
                      one $60 board game shared by kids — counts as $60 total)
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="shared-mode"
                      checked={!isSharedGift}
                      onChange={() => setIsSharedGift(false)}
                      className="mt-0.5 accent-[var(--uw-primary)]"
                    />
                    <span>
                      <strong>Individual units</strong> (adjust quantity below, e.g. {recipientIds.length}{' '}
                      separate items)
                    </span>
                  </label>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold mb-1.5" htmlFor="gift-retailer">
                {isInbox ? 'Store or source *' : 'Retailer / source'}
              </label>
              <input
                id="gift-retailer"
                type="text"
                list="uw-retailer-list"
                required={isInbox}
                maxLength={120}
                value={retailer}
                onChange={(e) => setRetailer(e.target.value)}
                placeholder={isInbox ? 'e.g. Saturday Market, Unity Books' : 'Optional retailer'}
                className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm"
              />
              <datalist id="uw-retailer-list">
                {knownRetailers.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1.5" htmlFor="gift-branch">
                Branch / location
              </label>
              <input
                id="gift-branch"
                type="text"
                maxLength={120}
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="e.g. Wellington CBD or Online"
                className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-semibold mb-1.5" htmlFor="gift-price">
                Suggested price
              </label>
              <input
                id="gift-price"
                type="number"
                step="0.01"
                min="0"
                max="1000000"
                value={suggestedPrice}
                onChange={(e) => setSuggestedPrice(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1.5" htmlFor="gift-currency">
                Currency
              </label>
              <select
                id="gift-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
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
              <label className="block text-sm font-semibold mb-1.5" htmlFor="gift-qty">
                Quantity
              </label>
              <input
                id="gift-qty"
                type="number"
                min="1"
                max="999"
                value={!isInbox && isSharedGift && recipientIds.length > 1 ? 1 : quantity}
                disabled={!isInbox && isSharedGift && recipientIds.length > 1}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold mb-1.5" htmlFor="gift-url">
                Product link (URL)
              </label>
              <input
                id="gift-url"
                type="url"
                maxLength={2000}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm"
              />
              <button type="button" onClick={useLinkDetails} disabled={!url.trim()}
                className="mt-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-[var(--uw-primary)] disabled:opacity-50">
                Fill from link
              </button>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1.5" htmlFor="gift-photo">
                Photo URL (optional)
              </label>
              <input
                id="gift-photo"
                type="url"
                maxLength={2000}
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          {activeCollections.length > 0 && (
            <div>
              <span className="block text-sm font-semibold mb-1.5">Event collections</span>
              <div className="flex flex-wrap gap-2">
                {activeCollections.map((c) => {
                  const active = collectionIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleItem(collectionIds, c.id, setCollectionIds)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors min-h-[36px] ${
                        active
                          ? 'bg-[var(--uw-forest)] text-white border-[var(--uw-forest)]'
                          : 'bg-[var(--uw-bg)] text-[var(--uw-text)] border-[var(--uw-border)]'
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <span className="block text-sm font-semibold mb-1.5">Categories</span>
            <div className="flex flex-wrap gap-1.5">
              {DEFAULT_GIFT_CATEGORIES.map((cat) => {
                const active = categories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleItem(categories, cat, setCategories)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors min-h-[34px] ${
                      active
                        ? 'bg-[var(--uw-accent-soft)] text-[var(--uw-text)] border-[var(--uw-accent)] font-bold'
                        : 'bg-[var(--uw-bg)] text-[var(--uw-text-muted)] border-[var(--uw-border)]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold mb-1.5" htmlFor="gift-desc">
              Description &amp; notes
            </label>
            <textarea
              id="gift-desc"
              rows={2}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Colour, edition, size, or why they would love it"
              className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2 text-sm"
            />
          </div>

          {!editingGift && !isInbox && (
            <label className="flex items-center gap-2.5 rounded-2xl bg-[var(--uw-bg)] border border-[var(--uw-border)] p-3.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={claimOnCreation}
                onChange={(e) => setClaimOnCreation(e.target.checked)}
                className="w-4 h-4 accent-[var(--uw-primary)]"
              />
              <ShoppingBag className="w-4 h-4 text-[var(--uw-primary)] shrink-0" />
              <span className="font-semibold">
                Claim right away and add to my personal shopping list
              </span>
            </label>
          )}

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-[var(--uw-border)] py-3 text-sm font-semibold min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] py-3 text-sm font-semibold min-h-[44px] disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingGift ? 'Save changes' : 'Save gift idea'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

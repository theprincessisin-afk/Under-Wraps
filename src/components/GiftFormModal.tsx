import { listCircles, type Circle } from '../services/collaboration';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Inbox, ShoppingBag, Users, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { createGift, updateGift } from '../services/firestoreService';
import {
  CURRENCIES,
  DEFAULT_GIFT_CATEGORIES,
  productUrl,
  type GiftIdea,
} from '../types/domain';

import type { ProductMetadata } from '../services/productMetadata';

interface GiftFormModalProps {
  open: boolean;
  onClose: () => void;
  onSharedPlan: (id: string) => void;
  editingGift?: GiftIdea | null;
  defaultPersonId?: string | null;
  defaultInbox?: boolean;
  defaultCollectionId?: string | null;
  captureUrl?: string;
  captureIdea?: string;
}

export const GiftFormModal: React.FC<GiftFormModalProps> = ({
  open,
  onClose,
  onSharedPlan,
  editingGift = null,
  defaultPersonId = null,
  defaultInbox = false,
  defaultCollectionId = null,
  captureUrl = '',
  captureIdea = '',
}) => {
  const { firebaseUser, profile, people, collections, gifts, shoppingItems } = useApp();

  const [plans, setPlans] = useState<Circle[]>([]);
  const [audienceChoice, setAudienceChoice] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [isInbox, setIsInbox] = useState(false);
  const [recipientIds, setRecipientIds] = useState<string[]>([]);
  const [collectionIds, setCollectionIds] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [suggestedPrice, setSuggestedPrice] = useState('');
  const [currency, setCurrency] = useState('');
  const [retailer, setRetailer] = useState('');
  const [branch, setBranch] = useState('');
  const [url, setUrl] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [productCategory, setProductCategory] = useState('');
  const [availability, setAvailability] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [isSharedGift, setIsSharedGift] = useState(false);
  const [claimOnCreation, setClaimOnCreation] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lookup, setLookup] = useState('');
  const [retry, setRetry] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const touched = useRef(new Set<keyof ProductMetadata>());
  const extracted = useRef(new Set<keyof ProductMetadata>());
  const previousUrl = useRef('');
  const preferredCurrency = profile?.preferredCurrency || 'NZD';
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !firebaseUser) return;
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => { if (element?.open) element.close(); };
  }, [open, firebaseUser]);

  useEffect(() => {
    setPlans([]);
    setAudienceChoice(null);
    if (!open || editingGift || !firebaseUser) return;
    let active = true;
    void listCircles(firebaseUser.uid).then((data) => { if (active) setPlans(data); }).catch(() => {});
    return () => { active = false; };
  }, [open, editingGift, firebaseUser]);
  const selectedPeople = people.filter((person) => recipientIds.includes(person.id));
  const planOptions = plans.flatMap((circle) => {
    if (isInbox || editingGift || !selectedPeople.length || selectedPeople.length !== recipientIds.length) return [];
    const subject = selectedPeople.find((person) => (circle.createdByUid === firebaseUser?.uid && circle.subjectPersonId === person.id)
      || (circle.subjectUserId && person.linkedUserId === circle.subjectUserId));
    const others = selectedPeople.filter((person) => person.id !== subject?.id);
    if (!subject || selectedPeople.some((person) => person.linkedUserId === firebaseUser?.uid)
      || others.some((person) => !person.linkedUserId)) return [];
    return [{ circle, excluded: others.map((person) => person.linkedUserId!) }];
  });
  const selectedAudience = audienceChoice ?? (planOptions.length === 1 ? planOptions[0].circle.id : '');
  const activePlan = planOptions.find((plan) => plan.circle.id === selectedAudience);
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
    setLookup('');
    setRetry(0);
    touched.current.clear();
    extracted.current.clear();
    previousUrl.current = '';
    if (editingGift) {
      for (const key of ['name', 'photoUrl', 'description', 'suggestedPrice', 'currency', 'retailer', 'productCategory', 'availability'] as const) {
        if (editingGift[key] != null && editingGift[key] !== '') touched.current.add(key);
      }
      previousUrl.current = editingGift.url ?? '';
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
      setProductCategory(editingGift.productCategory ?? '');
      setAvailability(editingGift.availability ?? '');
      setNotes(editingGift.notes || '');
      setQuantity(editingGift.quantity || 1);
      setIsSharedGift(editingGift.isSharedGift);
      setClaimOnCreation(false);
    } else {
      setName(captureIdea.slice(0, 200));
      if (captureIdea) touched.current.add('name');
      setIsInbox(defaultInbox);
      setRecipientIds(defaultPersonId ? [defaultPersonId] : []);
      setCollectionIds(defaultCollectionId ? [defaultCollectionId] : []);
      setCategories([]);
      setSuggestedPrice('');
      setCurrency('');
      setRetailer('');
      setBranch('');
      setUrl(captureUrl);
      setPhotoUrl('');
      setDescription('');
      setProductCategory('');
      setAvailability('');
      setNotes(captureIdea.length > 200 ? captureIdea : '');
      setQuantity(1);
      setIsSharedGift(false);
      setClaimOnCreation(false);
    }
  }, [open, editingGift, defaultPersonId, defaultInbox, defaultCollectionId, captureUrl, captureIdea]);

  useEffect(() => {
    if (!open || !firebaseUser) return;
    const link = productUrl(url);
    const setters = {
      name: setName, photoUrl: setPhotoUrl, description: setDescription, retailer: setRetailer,
      suggestedPrice: setSuggestedPrice, currency: setCurrency, productCategory: setProductCategory, availability: setAvailability,
    };
    if (previousUrl.current !== url) {
      for (const key of extracted.current) {
        if (!touched.current.has(key)) setters[key]('');
      }
      extracted.current.clear();
      previousUrl.current = url;
    }
    if (!link || (retry === 0 && editingGift?.url === url)) {
      setLookup('');
      return;
    }
    setLookup('Looking for product details…');
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const { fetchProductMetadata } = await import('../services/productMetadata');
        if (controller.signal.aborted) return;
        const details = await fetchProductMetadata(link, controller.signal);
        if (controller.signal.aborted) return;
        let applied = false;
        for (const key of Object.keys(setters) as Array<keyof ProductMetadata>) {
          const value = details[key];
          if (!value || touched.current.has(key)) continue;
          if (key === 'suggestedPrice' && touched.current.has('currency')) continue;
          if (key === 'currency' && touched.current.has('suggestedPrice')) continue;
          setters[key](value);
          extracted.current.add(key);
          applied = true;
        }
        setLookup(applied ? 'Product details added. Review or edit before saving.' : 'No additional product details found. You can still save the link.');
      } catch {
        if (!controller.signal.aborted) setLookup('Could not read product details. You can still save the link or add details manually.');
      }
    }, 450);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, firebaseUser, url, editingGift, retry]);

  const edit = (field: keyof ProductMetadata, setter: (value: string) => void, value: string) => {
    if (field === 'currency' && value !== currency && extracted.current.has('suggestedPrice') && !touched.current.has('suggestedPrice')) {
      setSuggestedPrice('');
      extracted.current.delete('suggestedPrice');
    }
    touched.current.add(field);
    setter(value);
  };
  const canSaveLink = Boolean(productUrl(url));

  if (!open || !firebaseUser) return null;

  const toggleItem = (list: string[], val: string, setter: (next: string[]) => void) => {
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const quickSave = submitter?.getAttribute('value') === 'quick-inbox';

    if (!name.trim() && !(isInbox && canSaveLink)) {
      setError('Please enter a gift name.');
      return;
    }
    if (isInbox && !retailer.trim() && !canSaveLink) {
      setError('Private Ideas Inbox items require a store or source (e.g. Weekend Market, Bookshop).');
      return;
    }
    if (!isInbox && recipientIds.length === 0) {
      setError('Please select at least one recipient, or save this to your Ideas Inbox.');
      return;
    }

    const safeUrl = productUrl(url) ?? null;
    if (url.trim() && !safeUrl) {
      setError('Product link must start with https:// or http://');
      return;
    }
    const safePhoto = productUrl(photoUrl) ?? null;
    if (photoUrl.trim() && !safePhoto) {
      setError('Photo link must start with https:// or http://');
      return;
    }

    const parsedPrice = suggestedPrice.trim() ? Number(suggestedPrice) : null;
    if (parsedPrice !== null && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
      setError('Please enter a valid price.');
      return;
    }

    if ((parsedPrice !== null || currency) && !/^[A-Z]{3}$/.test(currency)) {
      setError('Choose a currency for this price.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim() || safeUrl!.slice(0, 200),
        description: description || null,
        photoUrl: safePhoto,
        url: safeUrl,
        isInbox,
        recipientIds: isInbox ? [] : recipientIds,
        collectionIds: quickSave ? [] : collectionIds,
        categories,
        suggestedPrice: parsedPrice,
        currency: currency || preferredCurrency,
        productCategory: productCategory || null,
        availability: availability || null,
        retailer: retailer.trim() || (isInbox && safeUrl ? new URL(safeUrl).hostname.slice(0, 120) : null),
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
        }, activePlan);
      }
      onClose();
      if (activePlan) onSharedPlan(activePlan.circle.id);
    } catch {
      setError('Could not save this gift. Check the values and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog ref={dialog} aria-labelledby="gift-form-title" onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none items-end justify-center bg-transparent p-0 text-[var(--uw-text)] backdrop:bg-black/50 open:flex sm:items-center sm:p-4">
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] shadow-xl text-[var(--uw-text)]">
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-[var(--uw-surface)] border-b border-[var(--uw-border)]">
          <h2 id="gift-form-title" className="text-lg font-bold">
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
          <div className="space-y-2">
            <label className="block text-sm font-semibold" htmlFor="gift-url">Product URL</label>
            <div className="flex flex-wrap gap-2">
              <input id="gift-url" autoFocus={!editingGift} type="url" maxLength={2000} value={url} onChange={(event) => setUrl(event.target.value)}
                placeholder="Paste a product link"
                className="min-w-0 flex-1 rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm" />
              <button type="button" onClick={() => setRetry((attempt) => attempt + 1)} disabled={!canSaveLink}
                className="rounded-xl border border-[var(--uw-border)] px-3 py-2 text-sm font-semibold disabled:opacity-50">Get details</button>
              {!editingGift && isInbox && canSaveLink && <button type="submit" value="quick-inbox" disabled={saving}
                className="rounded-xl bg-[var(--uw-primary)] px-3 py-2 text-sm font-semibold text-[var(--uw-primary-fg)] disabled:opacity-50">Save to inbox</button>}
            </div>
            {lookup && <p role="status" className="text-sm text-[var(--uw-text-muted)]">{lookup}</p>}
          </div>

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
              disabled={Boolean(editingGift?.planCircleId)}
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
              Gift name
            </label>
            <input
              id="gift-name"
              type="text"
              required={!(isInbox && canSaveLink)}
              maxLength={200}
              value={name}
              onChange={(e) => edit('name', setName, e.target.value)}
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
                required={isInbox && !canSaveLink}
                maxLength={120}
                value={retailer}
                onChange={(e) => edit('retailer', setRetailer, e.target.value)}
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
                step="any"
                min="0"
                max="1000000"
                value={suggestedPrice}
                onChange={(e) => edit('suggestedPrice', setSuggestedPrice, e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1.5" htmlFor="gift-currency">
                Currency
              </label>
              <input id="gift-currency" list="gift-currency-codes" maxLength={3} value={currency}
                onChange={(event) => edit('currency', setCurrency, event.target.value.toUpperCase())}
                placeholder="e.g. NZD"
                className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm" />
              <datalist id="gift-currency-codes">
                {CURRENCIES.map((entry) => <option key={entry.code} value={entry.code} />)}
              </datalist>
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
              <label className="block text-sm font-semibold mb-1.5" htmlFor="gift-photo">
                Photo URL (optional)
              </label>
              <input
                id="gift-photo"
                type="url"
                maxLength={2000}
                value={photoUrl}
                onChange={(e) => edit('photoUrl', setPhotoUrl, e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-sm font-semibold">Product category
              <input maxLength={120} value={productCategory} onChange={(event) => edit('productCategory', setProductCategory, event.target.value)}
                className="block w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3 py-2" />
            </label>
            <label className="block text-sm font-semibold">Availability
              <input maxLength={120} value={availability} onChange={(event) => edit('availability', setAvailability, event.target.value)}
                className="block w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3 py-2" />
            </label>
          </div>
          {(!isInbox || collectionIds.length > 0) && activeCollections.length > 0 && (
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
              onChange={(e) => edit('description', setDescription, e.target.value)}
              placeholder="Colour, edition, size, or why they would love it"
              className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2 text-sm"
            />
          </div>

          {!isInbox && !editingGift && planOptions.length > 0 && <label className="block text-sm font-semibold">
            Planning audience
            <select className="block w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] p-2" value={activePlan?.circle.id ?? ''}
              onChange={(event) => setAudienceChoice(event.target.value)}>
              <option value="">Only me</option>
              {planOptions.map(({ circle }) => <option key={circle.id} value={circle.id}>{circle.subjectPersonName} · planning partners</option>)}
            </select>
            {activePlan && <span className="block font-normal">Eligible current and future partners see the name, description, product link and suggested price. Recipients are excluded. Your notes and shopping stay private.</span>}
          </label>}

          {!editingGift && !isInbox && !activePlan && (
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
              {saving ? 'Saving...' : editingGift ? 'Save changes' : isInbox && canSaveLink ? 'Save link and details' : 'Save gift idea'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
};

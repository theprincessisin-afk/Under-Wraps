import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Calendar,
  Copy,
  Edit3,
  Plus,
  Repeat,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  createCollection,
  deleteCollection,
  reuseEventWithIdeas,
  setCollectionArchived,
  updateCollection,
} from '../services/firestoreService';
import { computeShoppingItemTotal, formatMoney, type CollectionType, type EventCollection } from '../types/domain';
import { nextAnnualDate } from '../types/planning';
import { PersonAvatar } from './BrandVisuals';

interface CollectionsViewProps {
  initialEventId?: string | null;
  onOpenGiftsForCollection: (collectionId: string) => void;
}

const COLLECTION_TYPES: Array<{ value: CollectionType; label: string }> = [
  { value: 'christmas', label: 'Christmas' },
  { value: 'birthday', label: 'Birthday' },
  { value: 'occasion', label: 'Special occasion' },
  { value: 'secret_santa', label: 'Secret Santa' },
  { value: 'other', label: 'Other' },
];

export const CollectionsView: React.FC<CollectionsViewProps> = ({ onOpenGiftsForCollection, initialEventId = null }) => {
  const { firebaseUser, collections, people, gifts, shoppingItems } = useApp();
  const [tab, setTab] = useState<'active' | 'archived'>(collections.some((event) => event.id === initialEventId && event.archived) ? 'archived' : 'active');
  const [formOpen, setFormOpen] = useState(false);
  const [reuseFrom, setReuseFrom] = useState<EventCollection | null>(null);
  const [carryIdeas, setCarryIdeas] = useState(false);
  const [editing, setEditing] = useState<EventCollection | null>(null);

  const [name, setName] = useState('');
  const [type, setType] = useState<CollectionType>('christmas');
  const [eventDate, setEventDate] = useState('');
  const [isRecurring, setIsRecurring] = useState(true);
  const [personIds, setPersonIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const activePeople = useMemo(() => people.filter((p) => !p.archived), [people]);

  const visibleCollections = useMemo(
    () => collections.filter((c) => (tab === 'archived' ? c.archived : !c.archived)),
    [collections, tab]
  );

  useEffect(() => {
    if (initialEventId) document.getElementById(`event-card-${initialEventId}`)?.scrollIntoView({ block: 'center' });
  }, [initialEventId, tab]);

  const openCreate = () => {
    setReuseFrom(null);
    setEditing(null);
    setName('');
    setType('christmas');
    setEventDate('');
    setIsRecurring(true);
    setPersonIds([]);
    setNotes('');
    setSaveError(null);
    setFormOpen(true);
  };

  const openEdit = (col: EventCollection) => {
    setReuseFrom(null);
    setEditing(col);
    setName(col.name);
    setType(col.type);
    setEventDate(col.eventDate || '');
    setIsRecurring(col.isRecurring);
    setPersonIds(col.personIds);
    setNotes(col.notes || '');
    setSaveError(null);
    setFormOpen(true);
  };

  const openReuse = (col: EventCollection) => {
    setEditing(null);
    setReuseFrom(col);
    setCarryIdeas(true);
    setName(`${col.name} (Next)`);
    setType(col.type);
    let date = '';
    if (col.isRecurring && col.eventDate) {
      const [year, month, day] = col.eventDate.split('-').map(Number);
      const nextDay = new Date(year, month - 1, day + 1);
      const today = new Date();
      date = nextAnnualDate(col.eventDate, nextDay > today ? nextDay : today) ?? '';
    }
    setEventDate(date);
    setIsRecurring(col.isRecurring);
    setPersonIds(col.personIds);
    setNotes(col.notes || '');
    setSaveError(null);
    setFormOpen(true);
  };

  const togglePerson = (id: string) => {
    setPersonIds((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !name.trim()) return;
    setSaveError(null);
    setSaving(true);
    try {
      const payload = {
        name,
        type,
        eventDate: eventDate || null,
        isRecurring,
        personIds,
        notes: notes || null,
      };
      if (editing) {
        await updateCollection(firebaseUser.uid, editing.id, payload);
      } else if (reuseFrom && carryIdeas) {
        await reuseEventWithIdeas(firebaseUser.uid, payload, gifts.filter((gift) => gift.collectionIds.includes(reuseFrom.id)));
      } else {
        await createCollection(firebaseUser.uid, payload);
      }
      setFormOpen(false);
    } catch {
      setSaveError('Could not save this event. Check the values and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">Event Collections</h1>
          <p className="text-sm text-[var(--uw-text-muted)] mt-1">
            Organise Christmas, birthdays, and special occasions. Archiving preserves your people
            and purchase history.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] px-4 py-2.5 text-sm font-semibold hover:bg-[var(--uw-primary-hover)] transition-colors min-h-[44px] whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New event</span>
        </button>
      </div>

      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--uw-surface-muted)]">
        <button
          type="button"
          onClick={() => setTab('active')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors min-h-[36px] ${
            tab === 'active'
              ? 'bg-[var(--uw-surface)] text-[var(--uw-text)] shadow-sm'
              : 'text-[var(--uw-text-muted)]'
          }`}
        >
          Active events
        </button>
        <button
          type="button"
          onClick={() => setTab('archived')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors min-h-[36px] ${
            tab === 'archived'
              ? 'bg-[var(--uw-surface)] text-[var(--uw-text)] shadow-sm'
              : 'text-[var(--uw-text-muted)]'
          }`}
        >
          Archived
        </button>
      </div>

      {visibleCollections.length === 0 ? (
        <div className="rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-10 text-center max-w-xl mx-auto">
          <Calendar className="w-10 h-10 text-[var(--uw-accent)] mx-auto mb-3" />
          <h2 className="text-lg font-bold mb-1.5">
            {tab === 'archived' ? 'No archived events' : 'No event collections yet'}
          </h2>
          <p className="text-sm text-[var(--uw-text-muted)] mb-5">
            Create an optional event collection for Christmas, a milestone birthday, or Father&apos;s
            Day to group recipients and ideas together.
          </p>
          {tab === 'active' && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] px-5 py-2.5 text-sm font-semibold min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              <span>Create first event</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {visibleCollections.map((col) => {
            const members = people.filter((p) => col.personIds.includes(p.id));
            const ideaCount = gifts.filter(
              (g) => !g.archived && g.collectionIds.includes(col.id)
            ).length;
            const shopCount = shoppingItems.filter(
              (s) => !s.archived && s.collectionIds.includes(col.id)
            ).length;

            return (
              <div
                key={col.id}
                id={`event-card-${col.id}`}
                className="rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold">{col.name}</h2>
                      <p className="text-xs text-[var(--uw-text-muted)] mt-0.5">
                        {COLLECTION_TYPES.find((t) => t.value === col.type)?.label || col.type}
                        {col.eventDate ? ` · ${col.eventDate}` : ''}
                        {col.isRecurring ? ' · Recurring' : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEdit(col)}
                      aria-label={`Edit ${col.name}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--uw-surface-muted)] text-[var(--uw-text-muted)]"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  </div>

                  {col.notes && (
                    <p className="text-sm text-[var(--uw-text-muted)]">{col.notes}</p>
                  )}

                  <div className="flex items-center gap-2 flex-wrap pt-1">
                    {members.length === 0 ? (
                      <span className="text-xs text-[var(--uw-text-muted)] inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" /> No recipients linked yet
                      </span>
                    ) : (
                      members.slice(0, 6).map((m) => (
                        <div key={m.id} className="inline-flex items-center gap-1.5 text-xs">
                          <PersonAvatar name={m.name} color={m.avatarColor} size="sm" />
                          <span className="font-medium">{m.name.split(' ')[0]}</span>
                        </div>
                      ))
                    )}
                    {members.length > 6 && (
                      <span className="text-xs text-[var(--uw-text-muted)]">
                        +{members.length - 6} more
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-4 border-t border-[var(--uw-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onOpenGiftsForCollection(col.id)}
                    className="font-semibold text-[var(--uw-primary)] hover:underline min-h-[36px]"
                  >
                    View {ideaCount} {ideaCount === 1 ? 'idea' : 'ideas'} · {shopCount} in shopping
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openReuse(col)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--uw-border)] px-2.5 py-1.5 font-semibold hover:bg-[var(--uw-surface-muted)] min-h-[36px]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Reuse list</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        firebaseUser &&
                        void setCollectionArchived(firebaseUser.uid, col.id, !col.archived)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--uw-border)] px-2.5 py-1.5 font-semibold hover:bg-[var(--uw-surface-muted)] min-h-[36px]"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>{col.archived ? 'Restore' : 'Archive'}</span>
                    </button>
                    {col.archived && (
                      <button
                        type="button"
                        onClick={() =>
                          firebaseUser && void deleteCollection(firebaseUser.uid, col.id)
                        }
                        aria-label={`Delete ${col.name}`}
                        className="inline-flex items-center justify-center rounded-lg p-1.5 text-red-700 hover:bg-red-50 min-h-[36px] min-w-[36px]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {shoppingItems.some((item) => item.purchased && item.collectionIds.includes(col.id)) && (
                  <details className="text-sm">
                    <summary className="cursor-pointer font-semibold">Gift history</summary>
                    <ul className="mt-2 space-y-1">
                      {shoppingItems.filter((item) => item.purchased && item.collectionIds.includes(col.id)).map((item) => {
                        const total = computeShoppingItemTotal(item);
                        return <li key={item.id} className="flex flex-wrap justify-between gap-2">
                          <span>{item.name}</span>
                          <span>{total === null ? 'Price unknown' : formatMoney(total, item.currency)}</span>
                        </li>;
                      })}
                    </ul>
                  </details>
                )}
              </div>
            );
          })}
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] shadow-xl">
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-[var(--uw-surface)] border-b border-[var(--uw-border)]">
              <h2 className="text-lg font-bold">
                {editing ? `Edit ${editing.name}` : 'Create event collection'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Close event form"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--uw-surface-muted)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="p-6 space-y-4">
              {reuseFrom && <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={carryIdeas} onChange={(event) => setCarryIdeas(event.target.checked)} />
                Carry forward unpurchased ideas as new ideas
              </label>}
              {saveError && <p role="alert" className="text-sm text-[var(--uw-primary)]">{saveError}</p>}
              <div>
                <label className="block text-sm font-semibold mb-1.5" htmlFor="col-name">
                  Event name *
                </label>
                <input
                  id="col-name"
                  type="text"
                  required
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Christmas 2026, Father's Day"
                  className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-semibold mb-1.5" htmlFor="col-type">
                    Occasion type
                  </label>
                  <select
                    id="col-type"
                    value={type}
                    onChange={(e) => setType(e.target.value as CollectionType)}
                    className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm"
                  >
                    {COLLECTION_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold mb-1.5" htmlFor="col-date">
                    Event date (optional)
                  </label>
                  <input
                    id="col-date"
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                  className="w-4 h-4 accent-[var(--uw-primary)]"
                />
                <Repeat className="w-4 h-4 text-[var(--uw-text-muted)]" />
                <span>Recurring annual event</span>
              </label>

              <div>
                <span className="block text-sm font-semibold mb-1.5">
                  People in this collection
                </span>
                <p className="text-xs text-[var(--uw-text-muted)] mb-2">
                  Organises your gifting list only — membership never grants access to others.
                </p>
                {activePeople.length === 0 ? (
                  <p className="text-xs text-[var(--uw-text-muted)] italic">
                    Add people to your radar first to include them here.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto p-2 rounded-xl bg-[var(--uw-bg)] border border-[var(--uw-border)]">
                    {activePeople.map((p) => {
                      const active = personIds.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => togglePerson(p.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors min-h-[36px] ${
                            active
                              ? 'bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] border-[var(--uw-primary)]'
                              : 'bg-[var(--uw-surface)] text-[var(--uw-text)] border-[var(--uw-border)]'
                          }`}
                        >
                          <span>{p.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1.5" htmlFor="col-notes">
                  Notes
                </label>
                <textarea
                  id="col-notes"
                  rows={2}
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional theme, Secret Santa notes, or reminder"
                  className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2 text-sm"
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="flex-1 rounded-xl border border-[var(--uw-border)] py-3 text-sm font-semibold min-h-[44px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] py-3 text-sm font-semibold min-h-[44px] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Save event' : 'Create event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

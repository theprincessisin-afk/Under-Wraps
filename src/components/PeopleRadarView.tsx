import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Cake,
  ChevronRight,
  Gift,
  Mail,
  Plus,
  Radar,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  createPerson,
  deletePerson,
  setPersonArchived,
  updatePerson,
} from '../services/firestoreService';
import {
  AVATAR_PALETTE,
  formatMoney,
  computeShoppingItemTotal,
  type PersonProfile,
  type PersonProfileType,
} from '../types/domain';
import { nextAnnualDate } from '../types/planning';
import { PersonAvatar } from './BrandVisuals';

interface PeopleRadarViewProps {
  onSharePerson: (person: PersonProfile) => void;
  onManageFamily: () => void;
  initialPersonId?: string | null;
  onAddGiftForPerson: (personId: string) => void;
}

const PROFILE_TYPE_LABELS: Record<PersonProfileType, string> = {
  registered: 'Registered account link',
  dependant: 'Dependant profile',
  placeholder: 'Placeholder profile',
};

function getDaysUntilBirthday(birthday?: string | null): number | null {
  if (!birthday) return null;
  const now = new Date();
  const next = nextAnnualDate(birthday, now);
  if (!next) return null;
  const [year, month, day] = next.split('-').map(Number);
  return Math.round((new Date(year, month - 1, day).getTime()
    - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);

}

export const PeopleRadarView: React.FC<PeopleRadarViewProps> = ({ onAddGiftForPerson, onSharePerson, onManageFamily, initialPersonId = null }) => {
  const { firebaseUser, people, gifts, shoppingItems, collections } = useApp();
  const [filterTab, setFilterTab] = useState<'radar' | 'all' | 'archived'>('radar');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(initialPersonId);
  const [formOpen, setFormOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState<PersonProfile | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [profileType, setProfileType] = useState<PersonProfileType>('placeholder');
  const [relationship, setRelationship] = useState('');
  const [email, setEmail] = useState('');
  const [birthday, setBirthday] = useState('');
  const [avatarColor, setAvatarColor] = useState<string>(AVATAR_PALETTE[0]);
  const [onRadar, setOnRadar] = useState(true);
  const [sizes, setSizes] = useState('');
  const [interests, setInterests] = useState('');
  const [preferences, setPreferences] = useState('');
  const [existingPossessions, setExistingPossessions] = useState('');
  const [privateNotes, setPrivateNotes] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditingPerson(null);
    setName('');
    setProfileType('placeholder');
    setRelationship('');
    setEmail('');
    setBirthday('');
    setAvatarColor(AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)]);
    setOnRadar(true);
    setSizes('');
    setInterests('');
    setPreferences('');
    setExistingPossessions('');
    setPrivateNotes('');
    setSaveError(null);
    setFormOpen(true);
  };

  const openEdit = (p: PersonProfile) => {
    setEditingPerson(p);
    setName(p.name);
    setProfileType(p.profileType);
    setRelationship(p.relationship || '');
    setEmail(p.email || '');
    setBirthday(p.birthday || '');
    setAvatarColor(p.avatarColor || AVATAR_PALETTE[0]);
    setOnRadar(p.onRadar);
    setSizes(p.referenceInfo?.sizes || '');
    setInterests(p.referenceInfo?.interests || '');
    setPreferences(p.referenceInfo?.preferences || '');
    setExistingPossessions(p.referenceInfo?.existingPossessions || '');
    setPrivateNotes(p.privateNotes || '');
    setSaveError(null);
    setFormOpen(true);
  };

  const handleSavePerson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !name.trim()) return;
    setSaveError(null);
    setSaving(true);
    try {
      const payload = {
        name,
        profileType,
        relationship: relationship || null,
        email: email || null,
        birthday: birthday || null,
        avatarColor,
        onRadar,
        associatedAdultIds: profileType === 'dependant' ? [firebaseUser.uid] : [],
        referenceInfo: {
          sizes: sizes.trim() || undefined,
          interests: interests.trim() || undefined,
          preferences: preferences.trim() || undefined,
          existingPossessions: existingPossessions.trim() || undefined,
        },
        privateNotes: privateNotes || null,
      };
      if (editingPerson) {
        await updatePerson(firebaseUser.uid, editingPerson.id, payload);
      } else {
        const newId = await createPerson(firebaseUser.uid, payload);
        setSelectedPersonId(newId);
      }
      setFormOpen(false);
    } catch {
      setSaveError('Could not save this person. Check the values and try again.');
    } finally {
      setSaving(false);
    }
  };

  const filteredPeople = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return people.filter((p) => {
      if (filterTab === 'archived' && !p.archived) return false;
      if (filterTab === 'radar' && (p.archived || !p.onRadar)) return false;
      if (filterTab === 'all' && p.archived) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.relationship || '').toLowerCase().includes(q) ||
        (p.referenceInfo?.interests || '').toLowerCase().includes(q)
      );
    });
  }, [people, filterTab, searchTerm]);

  const selectedPerson = useMemo(
    () => people.find((p) => p.id === selectedPersonId) || null,
    [people, selectedPersonId]
  );

  useEffect(() => {
    if (selectedPersonId && window.matchMedia('(max-width: 1023px)').matches) {
      document.getElementById('person-detail')?.scrollIntoView({ block: 'start' });
    }
  }, [selectedPersonId]);

  const recipientIds = new Set(selectedPerson
    ? [selectedPerson.id, ...people.filter((entry) => entry.mergedIntoPersonId === selectedPerson.id).map((entry) => entry.id)]
    : []);
  const aliases = people.filter((entry) => selectedPerson && entry.mergedIntoPersonId === selectedPerson.id);

  const selectedPersonGifts = useMemo(() => {
    if (!selectedPerson) return [];
    return gifts.filter((g) => !g.archived && g.recipientIds.some((id) => recipientIds.has(id)));
  }, [gifts, selectedPerson, people]);

  const selectedPersonShopping = useMemo(() => {
    if (!selectedPerson) return [];
    return shoppingItems.filter((s) => !s.archived && s.recipientIds.some((id) => recipientIds.has(id)));
  }, [shoppingItems, selectedPerson, people]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">People</h1>
          <p className="text-sm text-[var(--uw-text-muted)] mt-1">
            Keep recipient preferences, birthdays and purchase history together.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] px-4 py-2.5 text-sm font-semibold hover:bg-[var(--uw-primary-hover)] transition-colors min-h-[44px] whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>Add person</span>
        </button>
      </div>

      <button type="button" onClick={onManageFamily} className="min-h-11 rounded-xl border border-[var(--uw-border)] px-3 text-sm font-semibold">Family groups and connections</button>

      {firebaseUser?.emailVerified && firebaseUser.email && people.filter((person) =>
        !person.archived && !person.linkedUserId && person.email?.trim().toLowerCase() === firebaseUser.email?.toLowerCase()
      ).map((candidate) => <div key={candidate.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--uw-border)] p-3 text-sm">
        <p>{candidate.name} has your verified sign-in email. Confirm before linking.</p>
        <button type="button" onClick={() => onSharePerson(candidate)} className="min-h-11 underline">Review possible self-match</button>
      </div>)}

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--uw-surface-muted)] self-start">
          {(
            [
              ['radar', 'On radar'],
              ['all', 'All active'],
              ['archived', 'Archived'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterTab(key)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[36px] ${
                filterTab === key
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
            placeholder="Search name, relationship, interests..."
            className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-surface)] pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--uw-ring)]"
          />
        </div>
      </div>

      {/* Main Responsive Split: People List + Person Detail */}
      {filteredPeople.length === 0 ? (
        <div className="rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-10 text-center max-w-xl mx-auto">
          <Radar className="w-10 h-10 text-[var(--uw-accent)] mx-auto mb-3" />
          <h2 className="text-lg font-bold mb-1.5">
            {filterTab === 'archived' ? 'No archived people' : 'Your radar is ready'}
          </h2>
          <p className="text-sm text-[var(--uw-text-muted)] mb-5">
            Add people you buy gifts for — even if they don&apos;t have an account yet — along with
            birthdays, clothing sizes, and gift hints.
          </p>
          {filterTab !== 'archived' && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] px-5 py-2.5 text-sm font-semibold min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              <span>Add your first person</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-2.5">
            {filteredPeople.map((person) => {
              const ideaCount = gifts.filter(
                (g) => !g.archived && g.recipientIds.includes(person.id)
              ).length;
              const daysUntil = getDaysUntilBirthday(person.birthday);
              const isSelected = selectedPerson?.id === person.id;

              return (
                <div key={person.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => setSelectedPersonId(person.id)}
                  className={`w-full text-left rounded-2xl p-4 border transition-colors flex items-center gap-3.5 min-h-[68px] ${
                    isSelected
                      ? 'bg-[var(--uw-surface)] border-[var(--uw-primary)] ring-1 ring-[var(--uw-primary)]'
                      : 'bg-[var(--uw-surface)] border-[var(--uw-border)] hover:bg-[var(--uw-surface-muted)]/50'
                  }`}
                >
                  <PersonAvatar
                    name={person.name}
                    color={person.avatarColor}
                    photoUrl={person.avatarUrl}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-base truncate">{person.name}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--uw-text-muted)] mt-0.5">
                      <span>{person.relationship || PROFILE_TYPE_LABELS[person.profileType]}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {ideaCount} {ideaCount === 1 ? 'idea' : 'ideas'}
                      </span>
                      {daysUntil !== null && daysUntil <= 60 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[var(--uw-primary)]">
                            {daysUntil === 0 ? 'Birthday today' : `Birthday in ${daysUntil}d`}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--uw-text-muted)] shrink-0" />
                </button>
                <button type="button" onClick={() => onSharePerson(person)}
                  className="min-h-11 rounded-lg px-3 text-left text-sm font-semibold text-[var(--uw-primary)]">
                  {person.linkedUserId === firebaseUser?.uid ? 'Share my information' : `Share ${person.name}`}
                </button>
                </div>
              );
            })}
          </div>

          {/* Selected Person Detail Panel */}
          <div id="person-detail" className="scroll-mt-20 lg:col-span-7">
            {selectedPerson ? (
              <div className="rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <PersonAvatar
                      name={selectedPerson.name}
                      color={selectedPerson.avatarColor}
                      photoUrl={selectedPerson.avatarUrl}
                      size="lg"
                    />
                    <div>
                      <h2 className="text-xl font-bold">{selectedPerson.name}</h2>
                      <p className="text-xs text-[var(--uw-text-muted)] mt-1">
                        {PROFILE_TYPE_LABELS[selectedPerson.profileType]}
                        {selectedPerson.relationship ? ` · ${selectedPerson.relationship}` : ''}
                        {selectedPerson.onRadar ? ' · On radar' : ' · Off radar'}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--uw-text-muted)] mt-1.5">
                        {selectedPerson.birthday && (
                          <span className="inline-flex items-center gap-1">
                            <Cake className="w-3.5 h-3.5" />
                            {selectedPerson.birthday}
                          </span>
                        )}
                        {selectedPerson.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3.5 h-3.5" />
                            {selectedPerson.email}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onAddGiftForPerson(selectedPerson.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] px-3.5 py-2 text-xs font-semibold min-h-[40px]"
                    >
                      <Gift className="w-3.5 h-3.5" />
                      <span>Add gift idea</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(selectedPerson)}
                      className="rounded-xl border border-[var(--uw-border)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--uw-surface-muted)] min-h-[40px]"
                    >
                      Edit
                    </button>
                  </div>
                </div>

                {/* Reference Information & Private Notes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[var(--uw-border)]">
                  <div>
                    <h3 className="text-xs font-semibold text-[var(--uw-text-muted)] mb-1">
                      Interests
                    </h3>
                    <p className="text-sm">
                      {selectedPerson.referenceInfo?.interests || 'No interests noted yet.'}
                    </p>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-[var(--uw-text-muted)] mb-1">
                      Sizes &amp; fit
                    </h3>
                    <p className="text-sm">
                      {selectedPerson.referenceInfo?.sizes || 'No sizes recorded yet.'}
                    </p>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-[var(--uw-text-muted)] mb-1">
                      Preferences &amp; style
                    </h3>
                    <p className="text-sm">
                      {selectedPerson.referenceInfo?.preferences || 'None recorded yet.'}
                    </p>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-[var(--uw-text-muted)] mb-1">
                      Already owns
                    </h3>
                    <p className="text-sm">
                      {selectedPerson.referenceInfo?.existingPossessions || 'None recorded yet.'}
                    </p>
                  </div>
                </div>

                {selectedPerson.privateNotes && (
                  <div className="rounded-2xl bg-[var(--uw-bg)] p-4">
                    <h3 className="text-xs font-semibold text-[var(--uw-text-muted)] mb-1">
                      Private personal notes
                    </h3>
                    <p className="text-sm leading-relaxed">{selectedPerson.privateNotes}</p>
                  </div>
                )}

                {/* Gift Ideas & Shopping Summary for Person */}
                <div className="pt-4 border-t border-[var(--uw-border)] space-y-3">
                  <h3 className="text-sm font-bold">
                    Gift ideas ({selectedPersonGifts.length}) · Shopping list (
                    {selectedPersonShopping.length})
                  </h3>
                  {selectedPersonGifts.length === 0 ? (
                    <p className="text-sm text-[var(--uw-text-muted)]">
                      No gift ideas assigned to {selectedPerson.name} yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--uw-border)]">
                      {selectedPersonGifts.map((g) => (
                        <div key={g.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{g.name}</p>
                            <p className="text-xs text-[var(--uw-text-muted)]">
                              {g.status === 'purchased'
                                ? 'Purchased'
                                : g.status === 'claimed'
                                  ? 'Claimed'
                                  : 'Idea'}
                              {g.retailer ? ` · ${g.retailer}` : ''}
                              {g.isSharedGift ? ' · Shared gift' : ''}
                            </p>
                          </div>
                          <span className="text-sm font-semibold tabular-nums shrink-0">
                            {g.suggestedPrice !== null && g.suggestedPrice !== undefined
                              ? formatMoney(g.suggestedPrice, g.currency)
                              : 'Unpriced'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border-t border-[var(--uw-border)] pt-4 space-y-2">
                  <h3 className="text-sm font-bold">Purchase history</h3>
                  {!shoppingItems.some((item) => item.purchased && item.recipientIds.some((id) => recipientIds.has(id))) &&
                    <p className="text-sm text-[var(--uw-text-muted)]">No purchases recorded for this person yet.</p>}
                  <ul className="divide-y divide-[var(--uw-border)]">
                    {shoppingItems.filter((item) => item.purchased && item.recipientIds.some((id) => recipientIds.has(id)))
                      .sort((a, b) => (b.purchasedAt?.toMillis() ?? 0) - (a.purchasedAt?.toMillis() ?? 0)).map((item) => {
                        const amount = item.recipientIds.length > 1 ? item.recipientIds.filter((id) => recipientIds.has(id)).map((id) => item.recipientAllocations?.[id]).reduce<number | undefined>((sum, value) => value === undefined ? sum : (sum ?? 0) + value, undefined) : computeShoppingItemTotal(item);
                        const occasions = collections.filter((occasion) => item.collectionIds.includes(occasion.id)).map((occasion) => occasion.name);
                        return <li key={item.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                          <div><span className="block font-semibold break-words">{item.name}</span>
                            <span className="text-xs text-[var(--uw-text-muted)]">
                              {[item.purchasedAt?.toDate().toLocaleDateString(), ...occasions].filter(Boolean).join(' · ') || 'Purchase date unknown'}
                            </span></div>
                          <span>{amount == null ? (item.recipientIds.length > 1 ? 'Share not allocated' : 'Price unknown') : formatMoney(amount, item.currency)}</span>
                        </li>;
                      })}
                  </ul>
                </div>

                {aliases.length > 0 && <details className="text-sm">
                  <summary className="font-semibold">Original records and private notes</summary>
                  {aliases.map((alias) => <div key={alias.id} className="pt-2">
                    <p className="font-semibold">{alias.name}</p><p className="whitespace-pre-wrap">{alias.privateNotes || 'No private notes.'}</p>
                  </div>)}
                </details>}
                {/* Actions Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--uw-border)] text-xs">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        firebaseUser &&
                        void updatePerson(firebaseUser.uid, selectedPerson.id, {
                          onRadar: !selectedPerson.onRadar,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--uw-border)] px-3 py-2 font-semibold hover:bg-[var(--uw-surface-muted)] min-h-[38px]"
                    >
                      <Radar className="w-3.5 h-3.5" />
                      <span>{selectedPerson.onRadar ? 'Remove from radar' : 'Keep on radar'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        firebaseUser &&
                        void setPersonArchived(
                          firebaseUser.uid,
                          selectedPerson.id,
                          !selectedPerson.archived
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--uw-border)] px-3 py-2 font-semibold hover:bg-[var(--uw-surface-muted)] min-h-[38px]"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>{selectedPerson.archived ? 'Restore' : 'Archive'}</span>
                    </button>
                  </div>

                  {!selectedPerson.linkedUserId && <button
                    type="button"
                    onClick={() => {
                      if (!firebaseUser) return;
                      void deletePerson(firebaseUser.uid, selectedPerson.id);
                      setSelectedPersonId(null);
                    }}
                    className="inline-flex items-center gap-1 text-red-700 hover:underline font-semibold min-h-[38px] px-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete profile</span>
                  </button>}
                </div>
              </div>
            ) : (
              <div className="rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-8 text-center">
                <Users className="w-9 h-9 text-[var(--uw-text-muted)] mx-auto mb-2" />
                <p className="text-sm font-semibold">Select a person to view details</p>
                <p className="text-xs text-[var(--uw-text-muted)] mt-1">
                  See their sizes, interests, private notes, and gift ideas.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Person Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--uw-surface)] border border-[var(--uw-border)] shadow-xl">
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-[var(--uw-surface)] border-b border-[var(--uw-border)]">
              <h2 className="text-lg font-bold">
                {editingPerson ? `Edit ${editingPerson.name}` : 'Add person to radar'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Close person form"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--uw-surface-muted)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSavePerson(e)} className="p-6 space-y-4">
              {saveError && <p role="alert" className="text-sm text-[var(--uw-primary)]">{saveError}</p>}
              <div>
                <label className="block text-sm font-semibold mb-1.5" htmlFor="person-name">
                  Name *
                </label>
                <input
                  id="person-name"
                  type="text"
                  required
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Margaret (Mum)"
                  className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--uw-ring)]"
                />
              </div>

              <div>
                <span className="block text-sm font-semibold mb-1.5">Profile type</span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['placeholder', 'Placeholder', 'No account needed'],
                      ['dependant', 'Dependant', 'Managed child/other'],
                      ['registered', 'Registered', 'Account member'],
                    ] as const
                  ).map(([val, title, desc]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setProfileType(val)}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        profileType === val
                          ? 'border-[var(--uw-primary)] bg-[var(--uw-accent-soft)]/50 ring-1 ring-[var(--uw-primary)]'
                          : 'border-[var(--uw-border)] bg-[var(--uw-bg)]'
                      }`}
                    >
                      <div className="flex items-center gap-1 text-xs font-bold">
                        {val === 'registered' && <UserCheck className="w-3.5 h-3.5" />}
                        <span>{title}</span>
                      </div>
                      <p className="text-[11px] text-[var(--uw-text-muted)] mt-0.5">{desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-semibold mb-1.5" htmlFor="person-rel">
                    Relationship
                  </label>
                  <input
                    id="person-rel"
                    type="text"
                    maxLength={80}
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                    placeholder="e.g. Sister, Friend, Nephew"
                    className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1.5" htmlFor="person-bday">
                    Birthday
                  </label>
                  <input
                    id="person-bday"
                    type="date"
                    value={birthday}
                    onChange={(e) => setBirthday(e.target.value)}
                    className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1.5" htmlFor="person-email">
                  Optional email (for future invite matching)
                </label>
                <input
                  id="person-email"
                  type="email"
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Optional — does not send an invite or grant access"
                  className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <span className="block text-sm font-semibold mb-1.5">Avatar colour</span>
                <div className="flex items-center gap-2.5">
                  {AVATAR_PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setAvatarColor(hex)}
                      aria-label={`Select colour ${hex}`}
                      className={`w-8 h-8 rounded-full transition-transform ${
                        avatarColor === hex ? 'ring-2 ring-offset-2 ring-[var(--uw-primary)] scale-110' : ''
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-[var(--uw-border)] space-y-3">
                <p className="text-xs font-semibold text-[var(--uw-text-muted)]">
                  Helpful gifting details
                </p>
                <input
                  type="text"
                  value={interests}
                  onChange={(e) => setInterests(e.target.value)}
                  placeholder="Interests & hobbies (e.g. pottery, trail running)"
                  className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2 text-sm"
                />
                <input
                  type="text"
                  value={sizes}
                  onChange={(e) => setSizes(e.target.value)}
                  placeholder="Sizes (e.g. Medium knitwear, EU 39)"
                  className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2 text-sm"
                />
                <input
                  type="text"
                  value={preferences}
                  onChange={(e) => setPreferences(e.target.value)}
                  placeholder="Style & preferences (e.g. muted greens, no logos)"
                  className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2 text-sm"
                />
                <input
                  type="text"
                  value={existingPossessions}
                  onChange={(e) => setExistingPossessions(e.target.value)}
                  placeholder="Already owns (avoid duplicates)"
                  className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2 text-sm"
                />
                <textarea
                  rows={2}
                  maxLength={4000}
                  value={privateNotes}
                  onChange={(e) => setPrivateNotes(e.target.value)}
                  placeholder="Private personal notes (only you can see these)"
                  className="w-full rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3.5 py-2 text-sm"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={onRadar}
                  onChange={(e) => setOnRadar(e.target.checked)}
                  className="w-4 h-4 accent-[var(--uw-primary)]"
                />
                <span>Keep on permanent personal radar</span>
              </label>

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
                  {saving ? 'Saving...' : editingPerson ? 'Save changes' : 'Add person'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

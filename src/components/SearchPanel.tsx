import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { matchesSearch } from '../types/search';

type Kind = 'ideas' | 'people' | 'shopping' | 'events';
export interface SearchHit { kind: Kind; id: string; title: string; detail: string; date: number; text: string[] }

const kinds: Record<Kind, string> = { ideas: 'Gift ideas', people: 'People', shopping: 'Shopping and purchases', events: 'Events' };
const field = 'min-w-0 rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] p-2.5 text-sm';

export function SearchPanel({ onClose, onOpen }: { onClose: () => void; onOpen: (hit: SearchHit) => void }) {
  const { gifts, people, shoppingItems, collections } = useApp();
  const dialog = useRef<HTMLDialogElement>(null);
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<Kind | 'all'>('all');
  const [sort, setSort] = useState<'recent' | 'name'>('recent');

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { if (element?.open) element.close(); };
  }, []);

  const entries = useMemo(() => {
    const personNames = new Map(people.map(({ id, name }) => [id, name]));
    const eventNames = new Map(collections.map(({ id, name }) => [id, name]));
    const withLinks = (record: { recipientIds: string[]; collectionIds: string[] }) => [
      ...record.recipientIds.map((id) => personNames.get(id) ?? ''),
      ...record.collectionIds.map((id) => eventNames.get(id) ?? ''),
    ];
    const build = (kind: Kind, id: string, title: string, detail: string, date: number, text: Array<string | null | undefined>): SearchHit =>
      ({ kind, id, title, detail, date, text: text.filter((value): value is string => Boolean(value)) });
    return [
      ...gifts.filter((gift) => !gift.archived).map((gift) => build('ideas', gift.id, gift.name,
        gift.isInbox ? 'Private inbox' : gift.status, gift.updatedAt?.toMillis() ?? 0,
        [gift.retailer, gift.notes, gift.description, gift.url, gift.productCategory, gift.availability, ...gift.categories, ...withLinks(gift)])),
      ...people.map((person) => build('people', person.id, person.name, person.archived ? 'Archived person' : person.relationship ?? 'Person',
        person.updatedAt?.toMillis() ?? 0, [person.email, person.birthday, person.privateNotes, person.referenceInfo?.interests,
          person.referenceInfo?.preferences, person.referenceInfo?.sizes, person.referenceInfo?.existingPossessions])),
      ...shoppingItems.filter((item) => !item.archived || item.purchased).map((item) => build('shopping', item.id, item.name,
        item.purchased ? 'Purchased' : 'To buy', item.purchasedAt?.toMillis() ?? item.updatedAt?.toMillis() ?? 0,
        [item.retailer, item.notes, item.url, item.currency, ...item.categories, ...withLinks(item)])),
      ...collections.map((event) => build('events', event.id, event.name, event.archived ? 'Archived event' : event.eventDate ?? 'Event',
        event.updatedAt?.toMillis() ?? 0, [event.type, event.notes, event.eventDate, ...event.personIds.map((id) => personNames.get(id))])),
    ];
  }, [gifts, people, shoppingItems, collections]);

  const found = search.trim() ? entries.filter((hit) =>
    (scope === 'all' || scope === hit.kind) && matchesSearch(search, hit.title, hit.detail, ...hit.text))
    .sort((a, b) => sort === 'name' ? a.title.localeCompare(b.title) : b.date - a.date || a.title.localeCompare(b.title)) : [];

  return <dialog ref={dialog} aria-labelledby="private-search-title" onCancel={onClose}
    className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-1.5rem)] max-w-xl overflow-auto rounded-2xl border border-[var(--uw-border)] bg-[var(--uw-surface)] p-4 text-[var(--uw-text)] backdrop:bg-black/50">
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 id="private-search-title" className="text-lg font-bold">Search your workspace</h2>
      <button type="button" aria-label="Close search" onClick={onClose} className="grid size-11 place-items-center rounded-xl border border-[var(--uw-border)]"><X className="size-5" /></button>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <label className="col-span-2 block text-sm font-semibold">Search
        <input autoFocus type="search" className={`block w-full ${field}`} value={search}
          onChange={(event) => setSearch(event.target.value)} placeholder="Names, ideas, stores, notes or occasions" />
      </label>
      <select aria-label="Result type" value={scope} className={field} onChange={(event) => setScope(event.target.value as typeof scope)}>
        <option value="all">All results</option>
        {(Object.keys(kinds) as Kind[]).map((kind) => <option value={kind} key={kind}>{kinds[kind]}</option>)}
      </select>
      <select aria-label="Sort results" value={sort} className={field} onChange={(event) => setSort(event.target.value as typeof sort)}>
        <option value="recent">Most recent</option><option value="name">Name</option>
      </select>
    </div>
    <p role="status" className="py-3 text-sm text-[var(--uw-text-muted)]">{!search.trim()
      ? 'Searches private ideas, people, shopping and events. Open a circle to search its shared ideas.'
      : found.length ? `${found.length} results` : 'No matches. Try a name, occasion or fewer words.'}</p>
    <ul className="divide-y divide-[var(--uw-border)]">
      {found.slice(0, 60).map((hit) => <li key={`${hit.kind}/${hit.id}`}>
        <button type="button" className="block w-full rounded-lg px-2 py-3 text-left hover:bg-[var(--uw-bg)]" onClick={() => onOpen(hit)}>
          <span className="block break-words text-sm font-semibold">{hit.title}</span>
          <span className="block text-xs text-[var(--uw-text-muted)]">{kinds[hit.kind]} · {hit.detail}</span>
        </button>
      </li>)}
    </ul>
    {found.length > 60 && <p className="pt-2 text-sm">Showing 60 results. Narrow your search to find more.</p>}
  </dialog>;
}

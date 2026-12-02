import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useApp } from '../contexts/AppContext';
import {
  createConnection, createFamily, decideConnection, decideFamily, familyInvitation, listConnections, listFamilies,
  loadFamily, markMyself, publishPerson, reconcileDuplicate, requestConnection, requestFamily, setFamilyRole,
  sharedKeys, watchFamilyMembership, editSharedPerson, unsharePerson, type Role, type SharedFields, type Family, type Connection,
} from '../services/peopleSharing';
import { sendInvitation } from '../services/collaboration';
import { sanitizeExternalUrl, type PersonProfile } from '../types/domain';

export type PeopleEntry = { kind: 'connection' | 'family'; id: string };
const field = 'block w-full min-w-0 rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3 py-2 text-sm';
const button = 'min-h-11 rounded-xl border border-[var(--uw-border)] px-3 py-2 text-sm font-semibold disabled:opacity-50';
const card = 'space-y-3 rounded-2xl border border-[var(--uw-border)] bg-[var(--uw-surface)] p-4';
const labels = {
  name: 'Name', photoUrl: 'Photo link', birthday: 'Birthday', interests: 'Interests', sizes: 'Sizes',
  preferences: 'Preferences', existingPossessions: 'Already owns',
};
type FamilyDetails = Awaited<ReturnType<typeof loadFamily>>;

function linkFor(kind: 'connection' | 'family' | 'invite', token: string) {
  const url = new URL(window.location.pathname, window.location.origin);
  url.searchParams.set(kind, token);
  return url.href;
}

export function PeopleSharing({ person, entry, showRequests = false, onClose, onWishlist, onPlan }: {
  person: PersonProfile | null; entry?: PeopleEntry | null; showRequests?: boolean;
  onClose: () => void; onWishlist: () => void; onPlan: (person: PersonProfile) => void;
}) {
  const { firebaseUser, people } = useApp();
  const uid = firebaseUser?.uid;
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { panel.current?.scrollIntoView({ block: 'start' }); }, []);
  const [families, setFamilies] = useState<Family[]>([]);
  const [groupId, setGroupId] = useState('');
  const [details, setDetails] = useState<FamilyDetails | null>(null);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [link, setLink] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [entryHandled, setEntryHandled] = useState(false);
  const [candidate, setCandidate] = useState('');
  const family = families.find((group) => group.id === groupId);

  useEffect(() => {
    let active = true;
    void Promise.all([listFamilies(), listConnections()]).then(([groups, matches]) => {
      if (active) { setFamilies(groups); setConnections(matches); }
    }).catch(() => { if (active) setError('Could not load people sharing.'); });
    return () => { active = false; };
  }, [uid, refresh]);

  useEffect(() => {
    if (!groupId || !uid) return;
    let active = true;
    const stop = watchFamilyMembership(groupId, () => {
      if (active) { setDetails(null); setGroupId(''); setError('You no longer have access to this group.'); }
    });
    void loadFamily(groupId).then((data) => { if (active) setDetails(data); })
      .catch(() => { if (active) { setDetails(null); setError('Could not load this family group.'); } });
    return () => { active = false; stop(); };
  }, [uid, groupId, refresh]);

  async function act(work: () => Promise<unknown>, success: string) {
    if (busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await work();
      setMessage(success);
      setRefresh((value) => value + 1);
    } catch {
      setError('Could not complete this action. The link may have expired or your access may have changed.');
    } finally { setBusy(false); }
  }

  const submit = (event: FormEvent<HTMLFormElement>, run: (data: FormData) => Promise<unknown>, done: string) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void act(() => run(data), done);
  };

  const shareFields: SharedFields = person ? {
    name: person.name, photoUrl: person.avatarUrl ?? undefined, birthday: person.birthday ?? undefined, ...person.referenceInfo,
  } : {};
  const myPerson = person?.linkedUserId === uid;
  const canPublish = person && (!person.linkedUserId || myPerson);
  const pending = connections.filter((match) => match.status === 'pending' || match.status === 'requested');
  const labelFor = (id: string) => id === uid ? 'You' : people.find((entry) => entry.linkedUserId === id)?.name ?? `Member · ${id.slice(-6)}`;

  return <section ref={panel} className={`${card} scroll-mt-20`} aria-label="People sharing">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-bold">{person ? `Share ${person.name}` : showRequests ? 'Connections and family invitations' : 'Family and connections'}</h2>
      <button type="button" className={button} onClick={onClose}>Close</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {link && <div className="space-y-2">
      <label className="text-sm font-semibold">Invitation link<input className={field} value={link} readOnly onFocus={(event) => event.target.select()} /></label>
      <div className="flex flex-wrap gap-2">
        <button className={button} onClick={() => {
          if (!navigator.clipboard) { setMessage('Select the link to copy it.'); return; }
          void navigator.clipboard.writeText(link).then(() => setMessage('Link copied.')).catch(() => setMessage('Select the link to copy it.'));
        }}>Copy link</button>
        {typeof navigator.share === 'function' && <button className={button} onClick={() => void navigator.share({ title: 'Under Wraps invitation', url: link }).catch(() => {})}>Share link</button>}
        <a className={button} href={`mailto:?subject=${encodeURIComponent('Under Wraps invitation')}&body=${encodeURIComponent(link)}`}>Open email draft</a>
      </div>
    </div>}
    {entry && !entryHandled && <div className={card}>
      <h3 className="font-bold">{entry.kind === 'family' ? 'Request family access' : 'Request an account connection'}</h3>
      {entry.kind === 'connection' && <label className="text-sm">Reuse a person from your People list
        <select className={field} value={candidate} onChange={(event) => setCandidate(event.target.value)}>
          <option value="">Connect without selecting a profile</option>
          {people.filter((item) => !item.archived && !item.linkedUserId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>}
      <button className={button} disabled={busy} onClick={() => void act(async () => {
        if (entry.kind === 'family') await requestFamily(entry.id);
        else await requestConnection(entry.id, candidate || null);
        setEntryHandled(true);
      }, 'Request submitted. The sender needs to confirm it.')}>Send request</button>
    </div>}
    {!person && <button type="button" className={button}
      onClick={() => { setLink(new URL(window.location.pathname, window.location.origin).href); setMessage('Signup link ready. No message was sent.'); }}>
      Invite to Under Wraps
    </button>}
    {person && <div className="flex flex-wrap gap-2">
      {myPerson && <button className={button} onClick={onWishlist}>My wishlist</button>}
      {!myPerson && <button className={button} onClick={() => onPlan(person)}>Plan gifts with others</button>}
      {!person.linkedUserId && <>
        <button className={button} disabled={busy} onClick={() => {
          if (window.confirm('Link this private record to your own account? Existing surprise plans for this record will be hidden from you.')) {
            void act(() => markMyself(person.id), 'Identified as yourself. Your record and history were kept.');
          }
        }}>That’s me</button>
        <button className={button} disabled={busy} onClick={() => void act(async () => {
          setLink(linkFor('connection', await createConnection(person.id)));
        }, 'Connection link created. No message was sent.')}>Create account connection link</button>
        {person.email && person.profileType === 'placeholder' && <button className={button} disabled={busy} onClick={() => void act(async () => {
          setLink(linkFor('invite', await sendInvitation(uid!, person.email!, { placeholderPersonId: person.id })));
        }, 'Email-matched invitation created. No message was sent.')}>Connect using {person.email}</button>}
      </>}
      {!canPublish && <p className="text-sm">This person has a linked account. They can choose what to share about themselves.</p>}
    </div>}
    {person && person.id !== 'myself' && !person.archived && <details>
      <summary className="cursor-pointer text-sm font-semibold">Reconcile a duplicate</summary>
      <form className="mt-2 space-y-2" onSubmit={(event) => submit(event, async (data) => {
        if (!window.confirm('Keep this record as an archived alias? Its original notes and gift references will be retained. Shared fields are not combined.')) return;
        await reconcileDuplicate(person.id, String(data.get('target')));
      }, 'Duplicate recorded as an archived alias.')}>
        <label className="text-sm">Keep this confirmed account profile
          <select className={field} name="target" required defaultValue=""><option value="" disabled>Choose profile</option>
            {people.filter((item) => item.id !== person.id && !item.archived && item.linkedUserId &&
              (!person.linkedUserId || item.linkedUserId === person.linkedUserId)).map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
        </label>
        <p className="text-sm">Review both profiles first. Choose which information to publish in the shared profile editor.</p>
        <button className={button} disabled={busy}>Keep both records and combine history</button>
      </form>
    </details>}
    <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => submit(event, async (data) => {
      setGroupId(await createFamily(String(data.get('name'))));
    }, 'Family group created. People are private until selected for sharing.')}>
      <label className="min-w-0 flex-1 text-sm">New family group<input name="name" className={field} maxLength={120} required /></label>
      <button className={button} disabled={busy}>Create group</button>
    </form>
    <label className="text-sm font-semibold">Family group
      <select className={field} value={groupId} onChange={(event) => { setDetails(null); setGroupId(event.target.value); }}>
        <option value="">Choose a group</option>{families.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
      </select>
    </label>
    {groupId && details && <>
      {details.role === 'owner' && <button className={button} disabled={busy} onClick={() => void act(async () => {
        setLink(linkFor('family', await familyInvitation(groupId)));
      }, 'Family invitation link created. No message was sent.')}>Create family invitation link</button>}
      {canPublish && (details.role !== 'viewer' || myPerson) && <FieldEditor key={`${groupId}/${person.id}`} initial={shareFields} selectable explicit busy={busy}
        onSave={(fields) => act(() => publishPerson(groupId, person.id, fields), 'Selected fields shared with this family group.')} />}
      {details.profiles.length === 0 && <p>No people are shared in this group yet.</p>}
      {details.profiles.map((projection) => <div className={card} key={projection.id}>
        <h3 className="font-bold">{projection.fields.name || 'Shared profile'}</h3>
        <dl className="text-sm">{sharedKeys.filter((key) => key !== 'name' && projection.fields[key]).map((key) => <div key={key}>
          <dt className="font-semibold">{labels[key]}</dt>
          <dd className="break-words">{key === 'photoUrl' && sanitizeExternalUrl(projection.fields[key])
            ? <a className="underline" href={sanitizeExternalUrl(projection.fields[key])!} target="_blank" rel="noreferrer">Open photo</a> : projection.fields[key]}</dd>
        </div>)}</dl>
        {(projection.publisher === uid || details.role !== 'viewer') && <details>
          <summary className="cursor-pointer text-sm">Edit permitted fields</summary>
          <FieldEditor initial={projection.fields} selectable={projection.publisher === uid} busy={busy}
            onSave={(fields) => act(() => editSharedPerson(groupId, projection.id, fields), 'Shared information updated.')} />
        </details>}
        {(projection.publisher === uid || details.role === 'owner') && <button className={button} disabled={busy}
          onClick={() => void act(() => unsharePerson(groupId, projection.id), 'Profile no longer shared.')}>Stop sharing profile</button>}
      </div>)}
      {details.role === 'owner' && <div className="space-y-2">
        <h3 className="font-bold">Access and ownership</h3>
        {details.members.map((member) => <label key={member.id} className="block text-sm">{labelFor(member.id)}
          {member.id === family?.founder ? <span> · founding owner</span> :
            <select className={field} value={member.role} disabled={busy} onChange={(event) => {
              const role = event.target.value as Role | 'remove';
              if (role === 'remove' && !window.confirm('Revoke family access for this member?')) return;
              void act(() => setFamilyRole(groupId, member.id, role), 'Access updated.');
            }}>
              <option value="viewer">Viewer</option><option value="editor">Editor</option><option value="owner">Owner</option><option value="remove">Revoke access</option>
            </select>}
        </label>)}
        {details.requests.map((request) => <div key={request.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="break-all">{request.email}</span>
          <button className={button} disabled={busy} onClick={() => void act(() => decideFamily(groupId, request.id, true), 'Viewer access granted.')}>Approve viewer</button>
          <button className={button} disabled={busy} onClick={() => void act(() => decideFamily(groupId, request.id, false), 'Request declined.')}>Decline</button>
        </div>)}
      </div>}
    </>}
    <div className="space-y-2">
      <h3 className="font-bold">Account connections</h3>
      {!pending.length && <p className="text-sm">No connections awaiting confirmation.</p>}
      {(showRequests ? connections : pending).map((match) => {
        const expired = (match.status === 'pending' || match.status === 'requested') && match.createdAt.toMillis() + 7 * 86_400_000 <= Date.now();
        return <div key={match.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span>{match.claimantEmail ?? 'Connection link'} · {expired ? 'Expired' : match.status === 'pending' ? 'Awaiting request' : match.status === 'requested' ? 'Awaiting confirmation' : match.status}</span>
          {!expired && match.issuer === uid && match.status === 'pending' && <button className={button} onClick={() => setLink(linkFor('connection', match.id))}>Show link</button>}
          {!expired && match.issuer === uid && match.status === 'requested' && <button className={button} disabled={busy}
            onClick={() => void act(() => decideConnection(match, true), 'Connection confirmed for both accounts.')}>Confirm connection</button>}
          {!expired && (match.status === 'pending' || match.status === 'requested') && <button className={button} disabled={busy}
            onClick={() => void act(() => decideConnection(match, false), 'Connection request closed.')}>{match.issuer === uid ? 'Revoke' : 'Decline'}</button>}
        </div>;
      })}
    </div>
  </section>;
}

function FieldEditor({ initial, selectable, explicit, busy, onSave }: {
  initial: SharedFields; selectable: boolean; explicit?: boolean; busy: boolean; onSave: (fields: SharedFields) => void;
}) {
  const [selected, setSelected] = useState(() => new Set(sharedKeys.filter((key) => Boolean(initial[key]) && (!explicit || key === 'name'))));
  return <form className="mt-3 space-y-2" onSubmit={(event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave(Object.fromEntries(sharedKeys.flatMap((key) => {
      const raw = selectable && !selected.has(key) ? '' : String(data.get(key) ?? '').trim();
      return raw ? [[key, raw]] : [];
    })));
  }}>
    <fieldset className="grid gap-2 sm:grid-cols-2">
      <legend className="text-sm font-semibold">Shared information</legend>
      {sharedKeys.filter((key) => selectable || Object.hasOwn(initial, key)).map((key) => <div key={key}>
        {selectable && <label className="flex min-h-9 items-center gap-2 text-sm">
          <input type="checkbox" checked={selected.has(key)} onChange={(event) => setSelected((current) => {
            const next = new Set(current);
            if (event.target.checked) next.add(key); else next.delete(key);
            return next;
          })} /> Include {labels[key].toLowerCase()}
        </label>}
        <label className="block text-sm">{labels[key]}
          <input className={field} name={key} defaultValue={initial[key]} disabled={selectable && !selected.has(key)}
            type={key === 'birthday' ? 'date' : key === 'photoUrl' ? 'url' : 'text'}
            maxLength={key === 'name' ? 120 : key === 'photoUrl' ? 2000 : 4000} />
        </label>
      </div>)}
    </fieldset>
    <button className={button} disabled={busy}>Save shared fields</button>
  </form>;
}

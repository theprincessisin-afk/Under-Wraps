import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useApp } from '../contexts/AppContext';
import {
  addIdeaComment, changeWishlistShare, coordinateClaim, createCircle, decideAccess, decideInvitation, deleteSharedIdea, editSharedIdea, invitationState,
  linkPlaceholder, listCircleDetails, listCircles, watchIdeaDetails, listInvitations, listWishlist, moderateComment,
  publishSharedIdea, enableCircleAudience, readInvitation, revokeInvitation, removeWishlistIdea, requestCircleAccess, revokeAccess, saveSharedReference, saveWishlistIdea,
  sendInvitation, setGuardianRole, watchCircleMembership, watchSharedWishlist, type Circle, type Invitation, type WishlistItem, type Comment, type Coordination,
} from '../services/collaboration';
import { createShoppingItem } from '../services/firestoreService';
import { formatMoney, sanitizeExternalUrl } from '../types/domain';

import { matchesSearch } from '../types/search';
import { readSharingLink, sharingLink, type SharingEntry } from '../types/sharingLinks';

const card = 'rounded-2xl border border-[var(--uw-border)] bg-[var(--uw-surface)] p-4 space-y-3';
const field = 'w-full min-w-0 rounded-xl border border-[var(--uw-border)] bg-[var(--uw-bg)] px-3 py-2 text-sm';
const action = 'min-h-10 rounded-xl border border-[var(--uw-border)] px-3 py-2 text-sm font-semibold hover:bg-[var(--uw-surface-muted)] disabled:opacity-50';
const primary = 'min-h-10 rounded-xl bg-[var(--uw-primary)] px-3 py-2 text-sm font-semibold text-[var(--uw-primary-fg)] disabled:opacity-50';
const small = 'text-sm text-[var(--uw-text-muted)]';
type Section = 'circles' | 'invitations' | 'wishlists';
type CircleDetails = Awaited<ReturnType<typeof listCircleDetails>>;
type IdeaDetails = { comments: Comment[]; coordination: Coordination | null };
const textValue = (data: FormData, name: string) => String(data.get(name) ?? '').trim();

function Field({ label, name, required, maxLength, type = 'text' }: {
  label: string; name: string; required?: boolean; maxLength?: number; type?: string;
}) {
  return <label className="block text-sm font-semibold">{label}
    <input className={field} name={name} required={required} maxLength={maxLength} type={type} />
  </label>;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className={card}><h2 className="text-lg font-bold">{title}</h2>{children}</section>;
}

export function SharingView({ entry = null, clearEntry }: { entry?: SharingEntry | null; clearEntry?: () => void }) {
  const { firebaseUser, profile, people } = useApp();
  const uid = firebaseUser?.uid ?? '';
  const currency = profile?.preferredCurrency ?? 'NZD';
  const linkedPeople = people.filter((person) => !person.archived && person.linkedUserId && person.linkedUserId !== uid);

  const [planPerson, setPlanPerson] = useState('');
  const [section, setSection] = useState<Section>('circles');
  const [circles, setCircles] = useState<Circle[]>([]);
  const [circleId, setCircleId] = useState('');
  const [circleDetails, setCircleDetails] = useState<CircleDetails | null>(null);
  const [ideaSearch, setIdeaSearch] = useState('');
  const [ideaSort, setIdeaSort] = useState<'recent' | 'name'>('recent');
  const [giftId, setGiftId] = useState('');
  const [ideaDetails, setIdeaDetails] = useState<IdeaDetails | null>(null);
  const [invitations, setInvitations] = useState<{ sent: Invitation[]; received: Invitation[] }>({ sent: [], received: [] });
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [sharedList, setSharedList] = useState<WishlistItem[] | null>(null);
  const [requestCode, setRequestCode] = useState('');
  const [focusedInvite, setFocusedInvite] = useState<Invitation | null>(null);
  const [shareUrl, setShareUrl] = useState('');
  const [sharedOwner, setSharedOwner] = useState('');
  const [viewer, setViewer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [refresh, setRefresh] = useState(0);
  const received = focusedInvite && !invitations.received.some((invite) => invite.id === focusedInvite.id)
    ? [focusedInvite, ...invitations.received] : invitations.received;
  const circle = circles.find((entry) => entry.id === circleId);
  const gift = circleDetails?.gifts.find((entry) => entry.id === giftId);
  const listedIdeas = circleDetails?.gifts.filter((idea) => matchesSearch(ideaSearch, idea.name, idea.description, idea.currency)) ?? [];
  if (ideaSort === 'name') listedIdeas.sort((a, b) => a.name.localeCompare(b.name));
  const personName = (id: string) => id === uid ? 'You' : linkedPeople.find((person) => person.linkedUserId === id)?.name ?? `Member · ${id.slice(-6)}`;
  const creator = circle?.createdByUid === uid;
  const moderator = creator || circleDetails?.members.some((member) => member.uid === uid && member.role === 'adult_guardian');

  useEffect(() => {
    if (!uid || !entry) return;
    if (entry.kind === 'openPlan') {
      setSection('circles');
      setCircleId(entry.id);
    } else if (entry.kind === 'personPlan') {
      setSection('circles');
      setPlanPerson(entry.id);
    } else if (entry.kind === 'myWishlist') {
      setSection('wishlists');
    } else if (entry.kind === 'invite' && 'id' in entry) {
      setSection('invitations');
      const token = entry.id;
      void readInvitation(uid, token).then((invite) => {
        if (!invite) setError('This invitation is unavailable. Sign in with the email it was sent to.');
        setFocusedInvite(invite);
      }).catch(() => setError('This invitation is unavailable. Sign in with the email it was sent to.'));
    } else if (entry.kind === 'wishlist' && 'id' in entry) {
      setSection('wishlists');
      setSharedOwner(entry.id);
    } else {
      setSection(entry.kind === 'invitations' ? 'invitations' : 'circles');
      if (entry.kind === 'request' && 'id' in entry) setRequestCode(entry.id);
    }
    clearEntry?.();
  }, [uid, entry, clearEntry]);

  useEffect(() => {
    if (!uid || !sharedOwner || section !== 'wishlists') return;
    setSharedList(null);
    return watchSharedWishlist(uid, sharedOwner, setSharedList, () => {
      setSharedList(null);
      setError('Could not open that wishlist. Check the link and account.');
    });
  }, [uid, sharedOwner, section]);

  useEffect(() => {
    if (shareUrl) document.getElementById('sharing-link')?.scrollIntoView({ block: 'nearest' });
  }, [shareUrl]);

  useEffect(() => {
    if (!planPerson || !uid) return;
    const match = circles.find((item) => item.createdByUid === uid && item.subjectPersonId === planPerson);
    if (match) setCircleId(match.id);
  }, [planPerson, circles, uid]);

  const showLink = (kind: 'invite' | 'request' | 'wishlist', id: string) => setShareUrl(sharingLink(kind, id));

  useEffect(() => {
    if (!uid) return;
    let active = true;
    const run = async () => {
      try {
        if (section === 'circles') {
          const result = await listCircles(uid);
          if (active) setCircles(result);
        } else if (section === 'invitations') {
          const result = await listInvitations(uid);
          if (active) setInvitations(result);
        } else {
          const result = await listWishlist(uid);
          if (active) setWishlist(result);
        }
      } catch {
        if (active) setError('Could not load this section. Try refreshing.');
      }
    };
    void run();
    return () => { active = false; };
  }, [uid, refresh, section]);

  useEffect(() => {
    if (!uid || !circle || section !== 'circles') return;
    let active = true;
    let revoked = false;
    const clear = () => {
      if (!active) return;
      revoked = true;
      setCircles((current) => current.filter((entry) => entry.id !== circle.id));
      setCircleDetails(null);
      setIdeaDetails(null);
      setCircleId('');
      setGiftId('');
      setError('Access to this circle has changed.');
    };
    const unsubscribe = watchCircleMembership(uid, circle, clear);
    void listCircleDetails(uid, circle).then((result) => {
      if (active && !revoked) setCircleDetails(result);
    }).catch((cause) => {
      if (!active || revoked) return;
      if (cause?.code === 'permission-denied') { clear(); return; }
      setCircleDetails(null);
      setIdeaDetails(null);
      setError(cause?.code === 'failed-precondition'
        ? 'This circle’s search indexes are not ready. Try again later.'
        : 'Could not load this circle. Try refreshing.');
    });
    return () => { active = false; unsubscribe(); };
  }, [uid, circle, section, refresh]);

  useEffect(() => {
    if (!uid || !circle || !gift || section !== 'circles') return;
    let active = true;
    let valid = true;
    const end = watchIdeaDetails(uid, circle, gift, (details) => {
      if (active && valid) setIdeaDetails(details);
    }, () => {
      valid = false;
      if (active) {
        setIdeaDetails(null);
        setGiftId('');
        setError('This shared idea is no longer available.');
      }
    });
    return () => { active = false; end(); };
  }, [uid, circle, gift, section]);

  const perform = async (operation: () => Promise<unknown>, message: string, reload = true) => {
    if (busy || !uid) return;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      await operation();
      if (message) setFeedback(message);
      if (reload) setRefresh((value) => value + 1);
    } catch (cause) {
      const hasFirebaseCode = cause instanceof Error && 'code' in cause;
      setError(cause instanceof Error && !hasFirebaseCode
        ? cause.message : 'This action could not be completed. Check access and the values you entered.');
      if (reload) setRefresh((value) => value + 1);
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>, operation: (data: FormData) => Promise<unknown>, message: string, reload = true) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void perform(async () => {
      await operation(data);
      form.reset();
    }, message, reload);
  };

  return <div className="space-y-5">
    <div><h1 className="text-2xl sm:text-3xl font-bold">Sharing</h1>
      <p className={small}>Plan with your circles or share a wishlist with someone you choose.</p></div>
    <div className="flex flex-wrap gap-2">
      {(['circles', 'invitations', 'wishlists'] as const).map((value) => <button key={value}
        type="button" aria-pressed={section === value} className={section === value ? primary : action}
        onClick={() => { setSection(value); setError(''); setFeedback(''); }}>
        {value === 'circles' ? 'Circles' : value === 'invitations' ? 'Invitations' : 'Wishlists'}
      </button>)}
      <button type="button" className={action} onClick={() => setRefresh((value) => value + 1)}>Refresh</button>
    </div>
    {error && <p role="alert" className="rounded-xl border border-[var(--uw-border)] p-3 text-sm">{error}</p>}
    {feedback && <p role="status" className={small}>{feedback}</p>}
    {shareUrl && <div className={card}>
      <label className="block text-sm font-semibold">Shareable link
        <input id="sharing-link" className={`${field} scroll-mt-24`} value={shareUrl} readOnly onFocus={(event) => event.target.select()} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={action} onClick={() => {
          if (!navigator.clipboard) { setFeedback('Select and copy the link above.'); return; }
          void navigator.clipboard.writeText(shareUrl).then(() => setFeedback('Link copied.'))
            .catch(() => setFeedback('Select and copy the link above.'));
        }}>Copy link</button>
        {typeof navigator.share === 'function' && <button type="button" className={action}
          onClick={() => void navigator.share({ title: 'Under Wraps link', url: shareUrl }).catch(() => {})}>Share link</button>}
        <a className={action} href={`mailto:?subject=${encodeURIComponent('Under Wraps link')}&body=${encodeURIComponent(shareUrl)}`}>Open email draft</a>
        <button type="button" className={action} onClick={() => setShareUrl('')}>Close link</button>
      </div>
    </div>}
    {section === 'circles' && <>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Your circles">
          {circles.length === 0 && <p className={small}>No circles yet.</p>}
          <div className="flex flex-wrap gap-2">{circles.map((entry) => <button key={entry.id} className={entry.id === circleId ? primary : action}
            onClick={() => { setCircleDetails(null); setIdeaDetails(null); setGiftId(''); setCircleId(entry.id); }}>
            {entry.subjectPersonName}
          </button>)}</div>
          <form className="space-y-2" onSubmit={(event) => submit(event, async (data) => {
            const personId = textValue(data, 'person');
            const name = textValue(data, 'name') || people.find((person) => person.id === personId)?.name || '';
            const created = await createCircle(uid, name, textValue(data, 'subject'), personId);
            setCircleDetails(null);
            setGiftId('');
            setCircleId(created);
          }, 'Circle created.')}>
            <Field label="Circle name (optional when selecting a person)" name="name" maxLength={120} />
            <label className="block text-sm font-semibold">Person from your radar (optional)
              <select key={planPerson} className={field} name="person" defaultValue={planPerson}><option value="">Choose a person</option>
                {people.filter((person) => !person.archived).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
            </label>
            <details><summary className="cursor-pointer text-sm">Advanced recipient options</summary>
              <Field label="Or registered recipient account ID" name="subject" maxLength={128} />
            </details>
            <p className={small}>A linked account is automatically excluded from its surprise circle. For someone outside your radar, enter their exact account ID.</p>
            <button className={primary} disabled={busy}>Create circle</button>
          </form>
        </Panel>
        <Panel title="Request access">
          <form className="space-y-2" onSubmit={(event) => submit(event,
            (data) => requestCircleAccess(uid, textValue(data, 'code')), 'Request sent to the circle owner.')}>
            <label className="block text-sm font-semibold">Circle code
              <input className={field} name="code" maxLength={128} value={requestCode} required
                onChange={(event) => setRequestCode(event.target.value)} />
            </label>
            <p className={small}>The circle owner sees your verified email with the request.</p>
            <button className={primary} disabled={busy}>Request access</button>
          </form>
        </Panel>
      </div>
      {circle && circleDetails && <>
        <Panel title={circle.subjectPersonName}>
          {creator && <>
            <button type="button" className={action} onClick={() => showLink('request', circle.id)}>Share access request link</button>
            <form className="space-y-2" onSubmit={(event) => submit(event,
              async (data) => showLink('invite', await sendInvitation(uid, textValue(data, 'email'), { circleId: circle.id })), 'Invitation created.')}>
              <label className="block text-sm font-semibold">Invite their Google email
                <input className={field} name="email" type="email" maxLength={254} list="circle-invitees" required />
                <datalist id="circle-invitees">{people.filter((person) => !person.archived && person.email).map((person) =>
                  <option key={person.id} value={person.email!}>{person.name}</option>)}</datalist>
              </label>
              <button className={primary} disabled={busy}>Invite to circle</button>
            </form>
            {circleDetails.requests.map((request) => <div key={request.uid} className="flex flex-wrap items-center gap-2">
              <span className={small}>{request.displayName}
                {request.email && <span className="block break-all">{request.email}</span>}
              </span>
              <button className={action} disabled={busy} onClick={() => void perform(
                () => decideAccess(uid, circle.id, request.uid, true), 'Access approved.')}>Approve</button>
              <button className={action} disabled={busy} onClick={() => void perform(
                () => decideAccess(uid, circle.id, request.uid, false), 'Request dismissed.')}>Dismiss</button>
            </div>)}
          </>}
          <details><summary className="cursor-pointer text-sm font-semibold">Circle members ({circleDetails.members.length})</summary>
            <ul className="space-y-1 pt-2">{circleDetails.members.map((member) => <li key={member.uid} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="break-words">{personName(member.uid)}</span> <span>{member.role.replace('_', ' ')}</span>
              {member.uid !== uid && creator && <>
                <button className={action} disabled={busy} onClick={() => void perform(
                  () => setGuardianRole(uid, circle.id, member), 'Guardian role updated.')}>
                  {member.role === 'adult_guardian' ? 'Remove guardian role' : 'Make guardian'}
                </button>
                <button className={action} disabled={busy}
                  onClick={() => void perform(() => revokeAccess(uid, circle.id, member.uid), 'Access revoked.')}>Revoke</button>
              </>}
              {member.uid === uid && !creator && <button className={action} disabled={busy}
                onClick={() => void perform(async () => { await revokeAccess(uid, circle.id, uid); setCircleId(''); }, 'You left the circle.')}>Leave</button>}
            </li>)}</ul>
          </details>
        </Panel>
        {(creator || circle.sharedReference) && <Panel title="Shared recipient reference">
          {creator ? <form key={circle.id + JSON.stringify(circle.sharedReference ?? {})}
            className="grid gap-2 sm:grid-cols-2" onSubmit={(event) => submit(event, (data) => saveSharedReference(uid, circle.id, {
              interests: textValue(data, 'interests'), sizes: textValue(data, 'sizes'),
              preferences: textValue(data, 'preferences'), existingPossessions: textValue(data, 'existingPossessions'),
            }), 'Shared reference updated.')}>
            {([
              ['interests', 'Interests'], ['sizes', 'Sizes'], ['preferences', 'Preferences'], ['existingPossessions', 'Already owns'],
            ] as const).map(([key, label]) => <label key={key} className="block text-sm font-semibold">{label}
              <textarea className={field} name={key} maxLength={4000} defaultValue={circle.sharedReference?.[key] ?? ''} />
            </label>)}
            <p className={small}>Only add information you intend to share with your circle. Private People notes stay separate.</p>
            <button className={primary} disabled={busy}>Save shared reference</button>
          </form> : <dl className="grid gap-2 sm:grid-cols-2 text-sm">
            {([
              ['interests', 'Interests'], ['sizes', 'Sizes'], ['preferences', 'Preferences'], ['existingPossessions', 'Already owns'],
            ] as const).filter(([key]) => circle.sharedReference?.[key]).map(([key, label]) => <div key={key}>
              <dt className="font-semibold">{label}</dt><dd className="whitespace-pre-wrap break-words">{circle.sharedReference?.[key]}</dd>
            </div>)}
          </dl>}
        </Panel>}
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Share an idea">
            <form className="space-y-2" onSubmit={(event) => submit(event, (data) => {
              const price = textValue(data, 'price');
              return publishSharedIdea(uid, circle, {
                currency, name: textValue(data, 'name'), description: textValue(data, 'description'),
                recipientIds: data.getAll('recipients').map(String), suggestedPrice: price ? Number(price) : null,
              });
            }, 'Idea shared with eligible circle members.')}>
              <Field label="Gift idea" name="name" maxLength={200} required />
              <Field label="Notes for collaborators" name="description" maxLength={2000} />
              <fieldset className="space-y-1">
                <legend className="text-sm font-semibold">Additional recipients to exclude</legend>
                <p className={small}>The circle’s recipient is already excluded. Pick any other linked people who should not see this gift.</p>
                {people.filter((person) => !person.archived && person.linkedUserId && person.linkedUserId !== uid)
                  .map((person) => <label key={person.id} className="flex min-h-10 items-center gap-2 text-sm">
                    <input type="checkbox" name="recipients" value={person.linkedUserId!} /> {person.name}
                  </label>)}
              </fieldset>
              <label className="block text-sm font-semibold">Suggested price ({currency})
                <input className={field} name="price" type="number" min="0" max="1000000" step="0.01" />
              </label>
              <button className={primary} disabled={busy}>Share idea</button>
            </form>
          </Panel>
          <Panel title="Shared ideas">
            {circleDetails.gifts.length > 0 && <div className="flex flex-wrap gap-2">
              <input type="search" aria-label="Search shared ideas" placeholder="Find a shared idea" className={`${field} flex-1`} value={ideaSearch}
                onChange={(event) => setIdeaSearch(event.target.value)} />
              <select aria-label="Sort shared ideas" value={ideaSort} onChange={(event) => setIdeaSort(event.target.value as typeof ideaSort)}
                className="rounded-xl border border-[var(--uw-border)] p-2 text-sm"><option value="recent">Recent</option><option value="name">Name</option></select>
            </div>}
            {listedIdeas.length === 0 && <p className={small}>{ideaSearch ? 'No shared ideas match your search.' : 'No shared ideas are visible to you yet.'}</p>}
            {listedIdeas.map((entry) => <button key={entry.id} className={entry.id === giftId ? primary : action}
              onClick={() => { setIdeaDetails(null); setGiftId(entry.id); }}>{entry.name}</button>)}
          </Panel>
        </div>
        {gift && <Panel title={gift.name}>
          {gift.description && <p className={small}>{gift.description}</p>}
          {sanitizeExternalUrl(gift.url) && <a className="text-sm underline" href={sanitizeExternalUrl(gift.url)!} target="_blank" rel="noreferrer">View product</a>}
          <details><summary className="cursor-pointer text-sm font-semibold">Edit shared details</summary>
            <form key={gift.id} className="space-y-2" onSubmit={(event) => submit(event, (data) => {
              const price = textValue(data, 'price');
              const raw = textValue(data, 'url');
              const url = sanitizeExternalUrl(raw);
              if (raw && !url) throw new Error('Enter a valid product URL.');
              return editSharedIdea(uid, circle, gift, {
                description: textValue(data, 'description'), suggestedPrice: price ? Number(price) : null, url,
              });
            }, 'Shared details saved.')}>
              <label className="block text-sm">Description<textarea className={field} name="description" maxLength={2000} defaultValue={gift.description} /></label>
              <label className="block text-sm">Suggested price ({gift.currency})<input className={field} name="price" type="number" min="0" max="1000000" step="any" defaultValue={gift.suggestedPrice ?? ''} /></label>
              <label className="block text-sm">Product URL<input className={field} name="url" type="url" maxLength={2000} defaultValue={gift.url ?? ''} /></label>
              <button className={primary} disabled={busy}>Save shared details</button>
            </form>
          </details>
          {gift.suggestedPrice != null && <p className={small}>{formatMoney(gift.suggestedPrice, gift.currency)}</p>}
          {gift.authorUid === uid && <div className="flex flex-wrap gap-2">
            {!gift.audienceMode && <button className={action} disabled={busy} onClick={() => {
              if (window.confirm('Share this existing idea and its discussion with current and future eligible circle members?')) {
                void perform(() => enableCircleAudience(uid, circle, gift), 'Eligible circle members can now see this idea.');
              }
            }}>Enable access for new members</button>}
            {ideaDetails && !ideaDetails.coordination && <button className={action} disabled={busy} onClick={() => {
              if (window.confirm('Remove this shared idea and close its discussion?')) void perform(async () => {
                await deleteSharedIdea(uid, circle, gift);
                setGiftId('');
              }, 'Shared idea removed.');
            }}>Remove shared idea</button>}
          </div>}
          {ideaDetails && <>
            <ClaimActions key={gift.id} uid={uid} circle={circle} gift={gift} details={ideaDetails} busy={busy} creator={creator} perform={perform} />
            <div className="space-y-2">
              <h3 className="font-bold">Discussion</h3>
              {ideaDetails.comments.map((comment) => <article key={comment.id} className="rounded-xl bg-[var(--uw-bg)] p-3 text-sm">
                <span className="font-semibold">{comment.authorName}</span>
                <p className="whitespace-pre-wrap break-words">{comment.body}</p>
                {moderator && <button className={action} disabled={busy} onClick={() => void perform(
                  () => moderateComment(uid, circle, gift, comment.id), 'Comment removed.', false)}>Remove comment</button>}
              </article>)}
              <form className="space-y-2" onSubmit={(event) => submit(event,
                (data) => addIdeaComment(uid, circle, gift, textValue(data, 'comment')), 'Comment posted.', false)}>
                <label className="block text-sm font-semibold">Comment<textarea name="comment" className={field} required maxLength={2000} /></label>
                <button className={primary} disabled={busy}>Post comment</button>
              </form>
            </div>
          </>}
        </Panel>}
      </>}
    </>}
    {section === 'invitations' && <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Received">
        {received.length === 0 && <p className={small}>No invitations.</p>}
        {received.map((invite) => <div key={invite.id} className="space-y-2 rounded-xl bg-[var(--uw-bg)] p-3">
          <p className={small}>{invite.inviterName} · {invite.inviteType === 'circle' ? 'Circle invitation' : 'Connect a placeholder'} · {invitationState(invite)}</p>
          {invitationState(invite) === 'awaiting acceptance' && <div className="flex flex-wrap gap-2">
            <button className={primary} disabled={busy} onClick={() => void perform(
              async () => { await decideInvitation(uid, invite, true); setFocusedInvite(null); }, 'Invitation accepted.')}>Accept</button>
            <button className={action} disabled={busy} onClick={() => void perform(
              async () => { await decideInvitation(uid, invite, false); setFocusedInvite(null); }, 'Invitation declined.')}>Decline</button>
          </div>}
        </div>)}
      </Panel>
      <Panel title="Sent">
        <form className="space-y-2" onSubmit={(event) => submit(event,
          async (data) => showLink('invite', await sendInvitation(uid, textValue(data, 'email'), { placeholderPersonId: textValue(data, 'person') })),
          'Invitation created.')}>
          <label className="block text-sm font-semibold">Placeholder
            <select className={field} name="person" required defaultValue="">
              <option value="" disabled>Select a placeholder</option>
              {people.filter((person) => person.profileType === 'placeholder' && !person.archived).map((person) =>
                <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
          <Field label="Their Google email" name="email" type="email" required maxLength={254} />
          <button className={primary} disabled={busy}>Invite to register</button>
        </form>
        {invitations.sent.map((invite) => <div key={invite.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="break-all">{invite.inviteeEmail}</span><span>{invitationState(invite)}</span>
          {invitationState(invite) === 'awaiting acceptance' && <>
            <button type="button" className={action} onClick={() => showLink('invite', invite.id)}>Show invitation link</button>
            <button type="button" className={action} disabled={busy}
              onClick={() => void perform(() => revokeInvitation(uid, invite.id), 'Invitation revoked.')}>Revoke invitation</button>
          </>}
          {invite.inviteType === 'register' && invite.status === 'accepted' &&
            people.some((person) => person.id === invite.placeholderPersonId && person.profileType === 'placeholder') &&
            <button className={action} disabled={busy} onClick={() => void perform(
              () => linkPlaceholder(uid, invite), 'Placeholder linked. Its private notes stay in your account.')}>Link account</button>}
        </div>)}
      </Panel>
    </div>}
    {section === 'wishlists' && <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="My wishlist">
        <form className="space-y-2" onSubmit={(event) => submit(event, (data) => {
          const raw = textValue(data, 'url');
          const url = sanitizeExternalUrl(raw);
          if (raw && !url) throw new Error('Enter an HTTP or HTTPS link.');
          return saveWishlistIdea(uid, { name: textValue(data, 'name'), notes: textValue(data, 'notes'), url, currency });
        }, 'Wishlist idea saved.')}>
          <Field label="Wishlist idea" name="name" required maxLength={200} />
          <Field label="Product URL" name="url" type="url" maxLength={2000} />
          <Field label="Notes to include if shared" name="notes" maxLength={2000} />
          <button className={primary} disabled={busy}>Add to wishlist</button>
        </form>
        <label className="block text-sm font-semibold">Share with
          <select className={field} value={viewer} onChange={(event) => setViewer(event.target.value)}>
            <option value="">Choose a linked person</option>
            {linkedPeople.map((person) => <option key={person.id} value={person.linkedUserId!}>{person.name}</option>)}
          </select>
        </label>
        {!linkedPeople.length && <button type="button" className={action} onClick={() => setSection('invitations')}>Link a person first</button>}
        {wishlist.filter((item) => !item.archived).map((item) => <div key={item.id} className="space-y-2 rounded-xl bg-[var(--uw-bg)] p-3">
          <WishlistIdea item={item} />
          {item.sharedWith?.map((id) => <div key={id} className="flex flex-wrap items-center gap-2 text-sm">
            <span>{linkedPeople.find((person) => person.linkedUserId === id)?.name ?? 'Previously linked person'}</span>
            <button className={action} disabled={busy} onClick={() => void perform(
              () => changeWishlistShare(uid, id, item, false), 'Shared copy removed.')}>Revoke access</button>
          </div>)}
          <div className="flex flex-wrap gap-2">
            <button className={action} disabled={busy || !viewer.trim()} onClick={() => void perform(
              async () => { await changeWishlistShare(uid, viewer, item, true); showLink('wishlist', uid); }, 'Item shared.')}>Share item</button>
            {!!item.sharedWith?.length && <button type="button" className={action} onClick={() => showLink('wishlist', uid)}>Show wishlist link</button>}
            <button className={action} disabled={busy} onClick={() => void perform(
              () => removeWishlistIdea(uid, item.id), 'Wishlist item and its shared copies removed.')}>Remove private item</button>
          </div>
        </div>)}
      </Panel>
      <Panel title="View a shared wishlist">
        <form className="space-y-2" onSubmit={(event) => submit(event,
          async (data) => {
            const target = readSharingLink(new URL(textValue(data, 'link'), window.location.origin));
            if (target?.kind !== 'wishlist' || !('id' in target)) throw new Error('Paste the wishlist link you received.');
            setSharedOwner(target.id);
          }, '')}>
          <Field label="Wishlist link" name="link" type="url" required maxLength={2000} />
          <button className={primary} disabled={busy}>Open wishlist</button>
        </form>
        {sharedList?.length === 0 && <p className={small}>There are no items shared with you.</p>}
        {sharedList?.map((item) => <div key={item.id} className="rounded-xl bg-[var(--uw-bg)] p-3">
          <WishlistIdea item={item} />
          <button className={action} disabled={busy} onClick={() => void perform(() => createShoppingItem(uid, {
            name: item.name, url: sanitizeExternalUrl(item.url), notes: item.notes,
            recipientIds: people.filter((person) => !person.archived && person.linkedUserId === item.ownerId).map((person) => person.id).slice(0, 1),
            collectionIds: [], categories: [], quantity: 1, isSharedGift: false, currency: item.currency,
          }, `wishlist_${item.id.slice(0, 119)}`), 'Added to your private shopping list.')}>Add to private shopping</button>
        </div>)}
      </Panel>
    </div>}
  </div>;
}

function WishlistIdea({ item }: { item: WishlistItem }) {
  const url = sanitizeExternalUrl(item.url);
  return <div className="space-y-1 text-sm"><h3 className="font-bold">{item.name}</h3>
    {item.notes && <p className="break-words">{item.notes}</p>}
    {url && <a className="underline" href={url} target="_blank" rel="noreferrer">Product link</a>}
  </div>;
}

function ClaimActions({ uid, circle, gift, details, busy, creator, perform }: {
  uid: string; circle: Circle; gift: NonNullable<CircleDetails['gifts'][number]>; details: IdeaDetails;
  busy: boolean; creator: boolean; perform: (operation: () => Promise<unknown>, message: string, reload?: boolean) => Promise<void>;
}) {
  const state = details.coordination;
  const participating = state?.participants.includes(uid);
  const [contribution, setContribution] = useState('');
  const { shoppingItems, people, collections } = useApp();
  const [recipientIds, setRecipientIds] = useState(() => people.filter((person) => !person.archived && (
    (circle.createdByUid === uid && person.id === circle.subjectPersonId)
    || (person.linkedUserId && (person.linkedUserId === circle.subjectUserId || gift.recipientUserIds.includes(person.linkedUserId)))
  )).map((person) => person.id));
  const [eventId, setEventId] = useState('');
  const privateItemId = `circle_${gift.id}`;
  const saved = shoppingItems.some((item) => item.id === privateItemId);
  const saveShopping = () => void perform(async () => {
    const amount = contribution.trim() ? Number(contribution) : null;
    if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount > 1000000)) {
      throw new Error('Enter a valid private contribution.');
    }
    await createShoppingItem(uid, {
      name: gift.name, notes: gift.description, currency: gift.currency, unitPrice: state?.joint ? null : gift.suggestedPrice,
      personalContribution: amount, isJointPurchase: state?.joint ?? false, isSharedGift: true, quantity: 1,
      recipientIds, collectionIds: eventId ? [eventId] : [], categories: [],
    }, privateItemId);
  }, 'Added to your private shopping list.');
  return <div className="space-y-2 rounded-xl bg-[var(--uw-bg)] p-3">
    <h3 className="font-bold">Shopping coordination</h3>
    <p className={small}>{state ? state.joint ? `Joint purchase · ${state.participants.length} joined` : participating ? 'Claimed by you' : 'Already claimed' : 'Available to claim'}</p>
    <div className="flex flex-wrap gap-2">
      {!state && <>
        <button className={action} disabled={busy} onClick={() => void perform(() => coordinateClaim(uid, circle, gift, 'claim'), 'Gift claimed.', false)}>Claim gift</button>
        <button className={action} disabled={busy} onClick={() => void perform(() => coordinateClaim(uid, circle, gift, 'joint'), 'Joint purchase opened.', false)}>Start joint purchase</button>
      </>}
      {state?.joint && state.claimantUid !== uid && <button className={action} disabled={busy}
        onClick={() => void perform(() => coordinateClaim(uid, circle, gift, participating ? 'leave' : 'join'), participating ? 'You left the joint purchase.' : 'You joined the joint purchase.', false)}>
        {participating ? 'Leave joint purchase' : 'Join joint purchase'}
      </button>}
      {state && (state.claimantUid === uid || creator || gift.authorUid === uid) && <button className={action} disabled={busy}
        onClick={() => void perform(() => coordinateClaim(uid, circle, gift, 'release'), 'Coordination released.', false)}>Release claim</button>}
    </div>
    {participating && <div className="space-y-2">
      {state?.joint && <label className="block text-sm font-semibold">Your private contribution ({gift.currency})
        <input className={field} type="number" min="0" step="0.01" max="1000000" value={contribution} onChange={(event) => setContribution(event.target.value)} />
      </label>}
      {!saved && <details><summary className="cursor-pointer text-sm font-semibold">Private recipients and event</summary>
        <fieldset className="mt-2 flex flex-wrap gap-2">
          <legend className={small}>Recipients in your list</legend>
          {people.filter((person) => !person.archived).map((person) => <label key={person.id} className="text-sm">
            <input type="checkbox" checked={recipientIds.includes(person.id)} onChange={(event) => {
              setRecipientIds((current) => event.target.checked ? [...current, person.id] : current.filter((id) => id !== person.id));
            }} /> {person.name}
          </label>)}
        </fieldset>
        <label className="mt-2 block text-sm">Shopping event
          <select className={field} value={eventId} onChange={(event) => setEventId(event.target.value)}><option value="">No event</option>
            {collections.filter((event) => !event.archived).map((event) => <option key={event.id} value={event.id}>{event.name}</option>)}
          </select>
        </label>
      </details>}
      <button className={primary} disabled={busy || saved} onClick={saveShopping}>{saved ? 'Added to shopping' : 'Add to private shopping'}</button>
    </div>}
  </div>;
}

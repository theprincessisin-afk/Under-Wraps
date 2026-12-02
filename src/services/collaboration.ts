import {
  collection, deleteDoc, doc, getDocFromServer, getDocsFromServer, onSnapshot, query, runTransaction,
  serverTimestamp, setDoc, updateDoc, where, writeBatch, type Timestamp, type Query,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { FIELD_LIMITS, makeId, type PersonReferenceInfo } from '../types/domain';

export interface Circle {
  id: string;
  createdByUid: string;
  subjectPersonName: string;
  subjectUserId?: string | null;
  subjectPersonId?: string | null;
  sharedReference?: PersonReferenceInfo;
  archived: boolean;
}
export interface Member { uid: string; role: 'creator' | 'collaborator' | 'adult_guardian' }
export interface AccessRequest { uid: string; displayName: string }
export interface Invitation {
  id: string;
  inviterId: string;
  inviterName: string;
  inviteeEmail: string;
  inviteType: 'register' | 'circle';
  circleId?: string;
  placeholderPersonId?: string;
  acceptedByUid?: string;
  status: 'pending' | 'accepted' | 'declined' | 'revoked';
}
export interface SharedIdea {
  id: string;
  authorUid: string;
  name: string;
  description?: string;
  currency: string;
  suggestedPrice?: number | null;
  recipientUserIds: string[];
  viewerUids: string[];
  createdAt: Timestamp;
}
export interface Comment { id: string; authorName: string; body: string }
export interface Coordination { claimantUid: string; participants: string[]; joint: boolean }
export interface WishlistItem {
  id: string; ownerId: string; name: string; notes?: string; url?: string | null;
  currency: string; categories: string[]; quantity: number; archived: boolean; sharedWith?: string[];
}

function account(uid: string) {
  const user = auth.currentUser;
  if (user?.uid !== uid) throw new Error('Your signed-in account has changed.');
  return user;
}
function id(value: string) {
  const clean = value.trim();
  if (!FIELD_LIMITS.ID_PATTERN.test(clean) || clean.length > FIELD_LIMITS.ID_MAX) {
    throw new Error('Enter a valid account or circle ID.');
  }
  return clean;
}
const timestamps = () => ({ createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
const circleRef = (circleId: string) => doc(db, 'circles', circleId);
const memberRef = (circleId: string, uid: string) => doc(db, 'circles', circleId, 'members', uid);
const linkRef = (circleId: string, uid: string) => doc(db, 'circleLinks', uid, 'entries', circleId);
const ideaRef = (circle: Circle, giftId: string) => doc(circleRef(circle.id), 'sharedIdeas', giftId);
const coordinationRef = (circle: Circle, gift: SharedIdea) => doc(ideaRef(circle, gift.id), 'coordination', 'state');
const rows = async <T,>(source: Query) =>
  (await getDocsFromServer(source)).docs.map((entry) => entry.data() as T);

export async function listCircles(uid: string) {
  account(uid);
  const links = await rows<{ circleId: string }>(collection(db, 'circleLinks', uid, 'entries'));
  const circles = await Promise.allSettled(links.map(({ circleId }) => getDocFromServer(circleRef(circleId))));
  return circles.flatMap((result) => {
    if (result.status !== 'fulfilled' || !result.value.exists()) return [];
    const circle = result.value.data() as Circle;
    return circle.archived ? [] : [circle];
  });
}

export async function createCircle(uid: string, subjectPersonName: string, subjectUid: string, personId: string) {
  account(uid);
  const circleId = makeId('circle');
  if (personId && subjectUid) throw new Error('Choose a person or enter an account ID, rather than both.');
  const subjectUserId = subjectUid.trim() ? id(subjectUid) : null;
  if (!subjectPersonName.trim()) throw new Error('Enter a name for the circle.');
  const batch = writeBatch(db);
  batch.set(circleRef(circleId), {
    id: circleId, createdByUid: uid, subjectPersonName: subjectPersonName.trim().slice(0, 120),
    subjectUserId, subjectPersonId: personId ? id(personId) : null, archived: false, ...timestamps(),
  });
  batch.set(memberRef(circleId, uid), { uid, circleId, role: 'creator', joinedAt: serverTimestamp() });
  batch.set(linkRef(circleId, uid), { circleId });
  await batch.commit();
  return circleId;
}

export function watchCircleMembership(uid: string, circle: Circle, revoked: () => void) {
  return onSnapshot(memberRef(circle.id, uid), { includeMetadataChanges: true }, (snapshot) => {
    if (!snapshot.metadata.fromCache && !snapshot.exists()) revoked();
  }, revoked);
}

export async function listCircleDetails(uid: string, circle: Circle) {
  account(uid);
  const [members, gifts, requests] = await Promise.all([
    rows<Member>(collection(circleRef(circle.id), 'members')),
    rows<SharedIdea>(query(collection(circleRef(circle.id), 'sharedIdeas'), where('viewerUids', 'array-contains', uid))),
    uid === circle.createdByUid ? rows<AccessRequest>(collection(circleRef(circle.id), 'accessRequests')) : Promise.resolve([]),
  ]);
  return { members, gifts, requests };
}

export async function requestCircleAccess(uid: string, code: string) {
  const user = account(uid);
  await setDoc(doc(circleRef(id(code)), 'accessRequests', uid), {
    uid, displayName: (user.displayName || 'Under Wraps user').slice(0, 120), createdAt: serverTimestamp(),
  });
}
export async function decideAccess(uid: string, circleId: string, requester: string, approve: boolean) {
  account(uid);
  const batch = writeBatch(db);
  if (approve) {
    batch.set(memberRef(circleId, requester), { uid: requester, circleId, role: 'collaborator', joinedAt: serverTimestamp() });
    batch.set(linkRef(circleId, requester), { circleId });
  }
  batch.delete(doc(circleRef(circleId), 'accessRequests', requester));
  await batch.commit();
}
export async function revokeAccess(uid: string, circleId: string, member: string) {
  account(uid);
  const batch = writeBatch(db);
  batch.delete(memberRef(circleId, member));
  batch.delete(linkRef(circleId, member));
  await batch.commit();
}

export async function setGuardianRole(uid: string, circleId: string, member: Member) {
  account(uid);
  await updateDoc(memberRef(circleId, member.uid), { role: member.role === 'adult_guardian' ? 'collaborator' : 'adult_guardian' });
}

export async function saveSharedReference(uid: string, circleId: string, reference: PersonReferenceInfo) {
  account(uid);
  await updateDoc(circleRef(circleId), { sharedReference: reference, updatedAt: serverTimestamp() });
}

export async function deleteSharedIdea(uid: string, circle: Circle, gift: SharedIdea) {
  account(uid);
  await deleteDoc(ideaRef(circle, gift.id));
}

export async function listAccessRequests(uid: string, circle: Circle) {
  account(uid);
  return rows<AccessRequest>(collection(circleRef(circle.id), 'accessRequests'));
}

export async function listInvitations(uid: string) {
  const user = account(uid);
  const source = collection(db, 'invitations');
  const [sent, received] = await Promise.all([
    rows<Invitation>(query(source, where('inviterId', '==', uid))),
    user.email && user.emailVerified
      ? rows<Invitation>(query(source, where('inviteeEmail', '==', user.email))) : Promise.resolve([]),
  ]);
  return { sent, received };
}
export async function sendInvitation(uid: string, email: string, target: { circleId: string } | { placeholderPersonId: string }) {
  const user = account(uid);
  const invitationId = makeId('invite');
  await setDoc(doc(db, 'invitations', invitationId), {
    id: invitationId, inviterId: uid, inviterName: (user.displayName || 'Under Wraps user').slice(0, 120),
    inviteeEmail: email.trim(), inviteType: 'circleId' in target ? 'circle' : 'register',
    grantsBoardAccess: false, status: 'pending', ...target, ...timestamps(),
  });
}
export async function decideInvitation(uid: string, invitation: Invitation, accept: boolean) {
  account(uid);
  const batch = writeBatch(db);
  batch.update(doc(db, 'invitations', invitation.id), {
    status: accept ? 'accepted' : 'declined', acceptedByUid: uid, updatedAt: serverTimestamp(),
  });
  if (accept && invitation.inviteType === 'circle' && invitation.circleId) {
    const circleId = invitation.circleId;
    batch.set(memberRef(circleId, uid), {
      uid, circleId, role: 'collaborator', joinedAt: serverTimestamp(), inviteId: invitation.id,
    });
    batch.set(linkRef(circleId, uid), { circleId });
  }
  await batch.commit();
}
export async function linkPlaceholder(uid: string, invitation: Invitation) {
  account(uid);
  if (!invitation.placeholderPersonId || !invitation.acceptedByUid) throw new Error('The invitation has not been accepted.');
  await updateDoc(doc(db, 'users', uid, 'people', invitation.placeholderPersonId), {
    profileType: 'registered', linkedUserId: invitation.acceptedByUid, registrationInviteId: invitation.id,
    updatedAt: serverTimestamp(),
  });
}

async function circleExclusions(uid: string, circle: Circle, additional: string[]) {
  const excluded = new Set<string>(additional);
  if (circle.subjectUserId) excluded.add(circle.subjectUserId);
  if (circle.subjectPersonId && circle.createdByUid === uid) {
    const person = await getDocFromServer(doc(db, 'users', uid, 'people', circle.subjectPersonId));
    const linked = person.data()?.linkedUserId;
    if (typeof linked === 'string') excluded.add(linked);
  }
  return excluded;
}
export async function publishSharedIdea(uid: string, circle: Circle, members: Member[], input: {
  name: string; description: string; recipientIds: string; currency: string; suggestedPrice: number | null;
}) {
  account(uid);
  const giftId = makeId('shared');
  const recipientUserIds = input.recipientIds.split(/[\s,]+/).filter(Boolean).map(id);
  const maxRecipients = circle.subjectPersonId ? 7 : 8;
  if (new Set(recipientUserIds).size !== recipientUserIds.length || recipientUserIds.length > maxRecipients) {
    throw new Error(`Use up to ${maxRecipients} distinct account IDs.`);
  }
  if (recipientUserIds.includes(uid)) throw new Error('A recipient cannot publish their own surprise gift.');
  const excluded = await circleExclusions(uid, circle, recipientUserIds);
  account(uid);
  const viewerUids = [uid, ...members.map((member) => member.uid).filter((member) => member !== uid && !excluded.has(member))];
  if (viewerUids.length > 20) throw new Error('Shared ideas support up to 20 viewers.');
  await setDoc(ideaRef(circle, giftId), {
    id: giftId, circleId: circle.id, authorUid: uid, subjectUserId: circle.subjectUserId ?? null,
    recipientUserIds, viewerUids, memberUids: [], name: input.name.trim(), description: input.description.trim(),
    categories: [], currency: input.currency, quantity: 1, suggestedPrice: input.suggestedPrice,
    isSharedGift: true, status: 'idea', ...timestamps(),
  });
}
export async function refreshIdeaAudience(uid: string, circle: Circle, gift: SharedIdea, members: Member[]) {
  account(uid);
  const excluded = await circleExclusions(uid, circle, gift.recipientUserIds);
  account(uid);
  await updateDoc(ideaRef(circle, gift.id), {
    viewerUids: members.map((member) => member.uid).filter((member) => !excluded.has(member)),
    updatedAt: serverTimestamp(),
  });
}
export async function listIdeaDetails(uid: string, circle: Circle, gift: SharedIdea) {
  account(uid);
  const [comments, state] = await Promise.all([
    rows<Comment>(query(collection(ideaRef(circle, gift.id), 'comments'),
      where('giftCreatedAt', '==', gift.createdAt), where('moderatedRemoved', '==', false))),
    getDocFromServer(coordinationRef(circle, gift)),
  ]);
  return { comments, coordination: state.exists() ? state.data() as Coordination : null };
}
export async function addIdeaComment(uid: string, circle: Circle, gift: SharedIdea, body: string) {
  const user = account(uid);
  const commentId = makeId('comment');
  await setDoc(doc(ideaRef(circle, gift.id), 'comments', commentId), {
    id: commentId, circleId: circle.id, giftId: gift.id, giftCreatedAt: gift.createdAt,
    authorUid: uid, authorName: (user.displayName || 'Circle member').slice(0, 120),
    subjectUserId: circle.subjectUserId ?? null, memberUids: [], body: body.trim(),
    moderatedRemoved: false, ...timestamps(),
  });
}
export async function moderateComment(uid: string, circle: Circle, gift: SharedIdea, commentId: string) {
  account(uid);
  await updateDoc(doc(ideaRef(circle, gift.id), 'comments', commentId), {
    moderatedRemoved: true, moderatedByUid: uid, updatedAt: serverTimestamp(),
  });
}
export async function coordinateClaim(uid: string, circle: Circle, gift: SharedIdea, action: 'claim' | 'joint' | 'join' | 'leave' | 'release') {
  account(uid);
  const ref = coordinationRef(circle, gift);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    account(uid);
    const current = snapshot.data() as Coordination | undefined;
    if (action === 'claim' || action === 'joint') {
      if (current) throw new Error('Another shopper has already coordinated this gift.');
      transaction.set(ref, {
        giftCreatedAt: gift.createdAt, claimantUid: uid, participants: [uid], joint: action === 'joint', updatedAt: serverTimestamp(),
      });
    } else if (!current) {
      throw new Error('This claim has already been released.');
    } else if (action === 'release') {
      transaction.delete(ref);
    } else {
      const participants = new Set(current.participants);
      if (action === 'join') participants.add(uid);
      else participants.delete(uid);
      transaction.update(ref, { participants: [...participants], updatedAt: serverTimestamp() });
    }
  });
}

const privateWishlist = (uid: string) => collection(db, 'users', uid, 'wishlists');
const sharedWishlist = (uid: string, viewer: string) => collection(db, 'wishlistShares', uid, 'viewers', viewer, 'items');
export async function listWishlist(uid: string, owner = uid) {
  account(uid);
  return rows<WishlistItem>(owner === uid ? privateWishlist(uid) : sharedWishlist(id(owner), uid));
}
export async function saveWishlistIdea(uid: string, input: { name: string; url: string | null; notes: string; currency: string }) {
  account(uid);
  const itemId = makeId('wish');
  await setDoc(doc(privateWishlist(uid), itemId), {
    id: itemId, ownerId: uid, ...input, quantity: 1, categories: [], archived: false, ...timestamps(),
  });
}
export async function removeWishlistIdea(uid: string, itemId: string) {
  account(uid);
  const source = doc(privateWishlist(uid), itemId);
  await runTransaction(db, async (transaction) => {
    const existing = await transaction.get(source);
    account(uid);
    if (!existing.exists()) return;
    const item = existing.data() as WishlistItem;
    for (const viewer of item.sharedWith ?? []) transaction.delete(doc(sharedWishlist(uid, viewer), itemId));
    transaction.delete(source);
  });
}

export async function changeWishlistShare(uid: string, viewer: string, item: WishlistItem, share: boolean) {
  account(uid);
  const viewerId = id(viewer);
  const ref = doc(sharedWishlist(uid, viewerId), item.id);
  const source = doc(privateWishlist(uid), item.id);
  await runTransaction(db, async (transaction) => {
    const existing = await transaction.get(source);
    account(uid);
    if (!existing.exists()) throw new Error('The wishlist item no longer exists.');
    const current = existing.data() as WishlistItem;
    const viewers = new Set(current.sharedWith ?? []);
    if (share) viewers.add(viewerId);
    else viewers.delete(viewerId);
    if (viewers.size > 8) throw new Error('Share each wishlist item with up to eight accounts.');
    transaction.update(source, { sharedWith: [...viewers], updatedAt: serverTimestamp() });
    if (share) {
      transaction.set(ref, {
        id: current.id, ownerId: uid, name: current.name, currency: current.currency, categories: [], quantity: 1,
        archived: false, url: current.url ?? null, notes: current.notes ?? null, ...timestamps(),
      });
    } else transaction.delete(ref);
  });
}

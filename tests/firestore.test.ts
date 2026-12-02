import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, type Firestore,
  serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore';

import { claimPersonalGift, releasePersonalClaim, setPersonalPurchase } from '../src/services/shoppingClaims';
import { withShoppingStatuses, type GiftIdea, type ShoppingItem } from '../src/types/domain';

const projectId = 'demo-under-wraps';
let emulator: RulesTestEnvironment;
const db = (uid: string, verified = true) => emulator.authenticatedContext(uid, {
  email: `${uid}@example.invalid`, email_verified: verified,
}).firestore();
// Rules-unit-testing exposes the compat wrapper supported by the modular SDK.
const modular = (instance: ReturnType<typeof db>) => instance as unknown as Firestore;
const circlePath = 'circles/c1';
const giftPath = `${circlePath}/sharedGifts`;
const discussionPath = `${circlePath}/discussions`;
const times = () => ({ createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
const circle = { id: 'c1', createdByUid: 'owner', subjectUserId: 'subject', subjectPersonName: 'Test subject', archived: false };
const shared = {
  id: 'gift', circleId: 'c1', authorUid: 'owner', subjectUserId: 'subject',
  memberUids: ['owner', 'reader', 'recipient', 'subject', 'revoked'],
  recipientUserIds: ['recipient'], name: 'Test gift', categories: [],
  currency: 'NZD', quantity: 1, isSharedGift: false, status: 'idea',
};
const discussion = {
  id: 'general', circleId: 'c1', authorUid: 'reader', authorName: 'Test name',
  subjectUserId: 'subject', memberUids: shared.memberUids, giftId: null, body: 'Test comment', moderatedRemoved: false,
};
const person = {
  id: 'p1', ownerId: 'owner', name: 'Test person', profileType: 'placeholder', onRadar: true, archived: false,
};
const personalGift = {
  id: 'gift', ownerId: 'owner', createdByUid: 'owner', name: 'Test idea', isInbox: false,
  recipientIds: ['p1'], recipientUserIds: [], collectionIds: [], categories: [], currency: 'NZD',
  quantity: 1, isSharedGift: false, status: 'idea', visibility: 'private', isWishlistItem: false, archived: false,
};
const shopping = {
  id: 'item', ownerId: 'owner', giftId: 'gift', giftOwnerId: 'owner', name: 'Test item',
  recipientIds: ['p1'], collectionIds: [], categories: [], currency: 'NZD',
  quantity: 1, isSharedGift: false, purchased: false, wrapped: false, isJointPurchase: false,
  sourceWishlistRemoved: false, archived: false, purchasedAt: null, allocations: [],
};

before(async () => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? '', /^(127\.0\.0\.1|localhost):\d+$/,
    'Run with a local Firestore emulator');
  emulator = await initializeTestEnvironment({
    projectId,
    firestore: { rules: await readFile('firestore.rules', 'utf8') },
  });
});
after(async () => { await emulator?.cleanup(); });
beforeEach(async () => { await emulator.clearFirestore(); });

async function seedCircle() {
  await emulator.withSecurityRulesDisabled(async (context) => {
    const admin = context.firestore();
    const batch = writeBatch(admin);
    for (const uid of ['subject', 'recipient', ...Array.from({ length: 8 }, (_, i) => `extra${i}`)]) {
      batch.set(doc(admin, 'users', uid), { uid, displayName: 'Test user', preferredCurrency: 'NZD', theme: 'christmas', ...times() });
    }
    batch.set(doc(admin, circlePath), { ...circle, ...times() });
    for (const [uid, role] of Object.entries({
      owner: 'creator', reader: 'collaborator', recipient: 'collaborator',
      subject: 'collaborator', revoked: 'collaborator', guardian: 'adult_guardian',
    })) {
      batch.set(doc(admin, circlePath, 'members', uid), { uid, circleId: 'c1', role, joinedAt: serverTimestamp() });
    }
    batch.set(doc(admin, giftPath, 'gift'), { ...shared, ...times() });
    batch.set(doc(admin, giftPath, 'open'), { ...shared, id: 'open', recipientUserIds: [], ...times() });
    batch.set(doc(admin, discussionPath, 'general'), { ...discussion, ...times() });
    batch.set(doc(admin, discussionPath, 'linked'), { ...discussion, id: 'linked', giftId: 'gift', giftCreatedAt: serverTimestamp(), ...times() });
    await batch.commit();
  });
}

const publicGiftQuery = (uid: string) => query(collection(db(uid), giftPath),
  where('subjectUserId', '==', 'subject'), where('recipientUserIds', '==', []));
const generalDiscussionQuery = (uid: string) => query(collection(db(uid), discussionPath),
  where('subjectUserId', '==', 'subject'), where('giftId', '==', null), where('moderatedRemoved', '==', false));

test('private ordered queries work for their path owner only', async () => {
  const owner = db('owner');
  await assertSucceeds(setDoc(doc(owner, 'users/owner/people/p1'), { ...person, ...times() }));
  const owned = await assertSucceeds(getDocs(query(collection(owner, 'users/owner/people'), orderBy('name'))));
  assert.equal(owned.size, 1);
  for (const name of ['collections', 'gifts', 'shoppingItems', 'budgets', 'wishlists', 'notifications']) {
    await assertSucceeds(getDocs(query(collection(owner, `users/owner/${name}`), orderBy('createdAt'))));
    await assertFails(getDocs(collection(db('other'), `users/owner/${name}`)));
  }
  await assertFails(getDoc(doc(emulator.unauthenticatedContext().firestore(), 'users/owner/people/p1')));
  await assertFails(getDoc(doc(db('other'), 'users/owner/people/p1')));
});

test('field validation rejects spoofing, deep invalid values, and forged timestamps', async () => {
  const ref = doc(db('owner'), 'users/owner/people/p1');
  for (const change of [
    { ownerId: 'other' }, { isAdmin: true }, { linkedUserId: 'other' }, { createdAt: Timestamp.fromMillis(0) },
    { associatedAdultIds: ['valid', 42] }, { referenceInfo: { interests: ['invalid'] } },
  ]) {
    await assertFails(setDoc(ref, { ...person, ...times(), ...change }));
  }
  await assertFails(setDoc(doc(db('owner'), 'users/owner/people/not.valid'), { ...person, id: 'not.valid', ...times() }));
  await assertFails(setDoc(doc(db('owner'), 'users/owner/gifts/gift'), {
    ...personalGift, isInbox: true, recipientIds: [], retailer: '  ', ...times(),
  }));
  await assertFails(setDoc(doc(db('owner', false), ref.path), { ...person, ...times() }));
  await assertFails(setDoc(doc(db('owner'), 'users/owner/gifts/gift'), {
    ...personalGift, ...times(), quantity: 1.5,
  }));
  await assertFails(setDoc(doc(db('owner'), 'users/owner/shoppingItems/item'), {
    ...shopping, ...times(), giftOwnerId: 'other',
  }));
  await assertFails(setDoc(doc(db('owner'), 'users/owner/shoppingItems/item'), {
    ...shopping, ...times(),
  }));
});

test('valid profile settings and full-size reference lists fit the rules budget', async () => {
  const owner = db('owner');
  const profile = doc(owner, 'users/owner');
  await assertSucceeds(setDoc(profile, {
    uid: 'owner', displayName: 'Test owner', preferredCurrency: 'NZD', theme: 'christmas',
    notificationSettings: { invitations: true, birthdays: false }, ...times(),
  }));
  await assertFails(updateDoc(profile, { notificationSettings: { birthdays: 'yes' }, updatedAt: serverTimestamp() }));
  const event = doc(owner, 'users/owner/collections/test');
  const personIds = Array.from({ length: 50 }, (_, i) => `person_${i}`);
  await assertSucceeds(setDoc(event, {
    id: 'test', ownerId: 'owner', name: 'Test event', type: 'other',
    isRecurring: false, archived: false, personIds, ...times(),
  }));
  await assertFails(updateDoc(event, { personIds: [...personIds.slice(0, 49), 'embedded|separator'], updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(event, { personIds: [...personIds.slice(0, 49), 'a'.repeat(129)], updatedAt: serverTimestamp() }));
});

test('personal idea, claim, purchase and removal batch transitions', async () => {
  const owner = db('owner');
  const idea = doc(owner, 'users/owner/gifts/gift');
  const item = doc(owner, 'users/owner/shoppingItems/item');
  await assertSucceeds(setDoc(idea, { ...personalGift, ...times(), isInbox: true, recipientIds: [], retailer: 'Test source' }));
  await assertSucceeds(updateDoc(idea, { isInbox: false, recipientIds: ['p1'], updatedAt: serverTimestamp() }));
  const claim = writeBatch(owner);
  claim.set(item, { ...shopping, ...times() });
  claim.update(idea, { status: 'claimed', updatedAt: serverTimestamp() });
  await assertSucceeds(claim.commit());
  await assertSucceeds(updateDoc(item, {
    personalContribution: 3, currency: 'USD', manualEquivalentPrice: 5, manualEquivalentCurrency: 'NZD',
    updatedAt: serverTimestamp(),
  }));
  await assertSucceeds(updateDoc(item, { purchased: true, purchasedAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  await assertFails(deleteDoc(item));
  await assertSucceeds(updateDoc(item, { purchased: false, purchasedAt: null, updatedAt: serverTimestamp() }));
  await assertFails(deleteDoc(item));
  await assertSucceeds(releasePersonalClaim(modular(owner), 'owner', item.id, () => {}));
});

test('circle reads and queries stop after membership revocation despite stale memberUids', async () => {
  await seedCircle();
  await assertSucceeds(getDoc(doc(db('revoked'), giftPath, 'gift')));
  assert.equal((await assertSucceeds(getDocs(publicGiftQuery('revoked')))).size, 1);
  assert.equal((await assertSucceeds(getDocs(generalDiscussionQuery('revoked')))).size, 1);
  await assertSucceeds(deleteDoc(doc(db('owner'), circlePath, 'members', 'revoked')));
  await assertFails(getDoc(doc(db('revoked'), giftPath, 'gift')));
  await assertFails(getDocs(publicGiftQuery('revoked')));
  await assertFails(getDoc(doc(db('revoked'), discussionPath, 'general')));
  await assertFails(getDocs(generalDiscussionQuery('revoked')));
});

test('a placeholder circle can bootstrap, and archiving blocks member content', async () => {
  const owner = db('owner');
  const reader = db('reader');
  const { subjectUserId: _, ...placeholderCircle } = circle;
  await assertSucceeds(setDoc(doc(owner, circlePath), { ...placeholderCircle, ...times() }));
  for (const [uid, role] of [['owner', 'creator'], ['reader', 'collaborator']]) {
    await assertSucceeds(setDoc(doc(owner, circlePath, 'members', uid), {
      uid, circleId: 'c1', role, joinedAt: serverTimestamp(),
    }));
  }
  const gift = doc(owner, giftPath, 'gift');
  await assertSucceeds(setDoc(gift, { ...shared, subjectUserId: null, recipientUserIds: [], ...times() }));
  await assertSucceeds(getDocs(query(collection(reader, giftPath),
    where('subjectUserId', '==', null), where('recipientUserIds', '==', []))));
  await assertSucceeds(updateDoc(doc(owner, circlePath), { archived: true, updatedAt: serverTimestamp() }));
  await assertFails(getDoc(doc(reader, gift.path)));
  await assertFails(setDoc(doc(owner, circlePath, 'members', 'other'), {
    uid: 'other', circleId: 'c1', role: 'collaborator', joinedAt: serverTimestamp(),
  }));
});

test('subject and gift recipients cannot access protected gift data or linked discussions', async () => {
  await seedCircle();
  await assertFails(getDoc(doc(db('subject'), circlePath)));
  await assertFails(getDocs(publicGiftQuery('subject')));
  await assertFails(getDoc(doc(db('recipient'), giftPath, 'gift')));
  await assertFails(getDoc(doc(db('recipient'), discussionPath, 'linked')));
  await assertFails(getDocs(query(collection(db('reader'), discussionPath), where('giftId', '==', 'gift'))));
  await assertSucceeds(getDoc(doc(db('reader'), discussionPath, 'linked')));
  const parent = await getDoc(doc(db('reader'), giftPath, 'gift'));
  const giftCreatedAt = parent.data()?.createdAt;
  await assertSucceeds(setDoc(doc(db('reader'), discussionPath, 'allowed'), {
    ...discussion, id: 'allowed', authorUid: 'reader', giftId: 'gift', giftCreatedAt, ...times(),
  }));
  await assertFails(setDoc(doc(db('recipient'), discussionPath, 'new'), {
    ...discussion, id: 'new', authorUid: 'recipient', giftId: 'gift', giftCreatedAt, ...times(),
  }));
  await assertFails(setDoc(doc(db('reader'), discussionPath, 'new'), {
    ...discussion, id: 'new', authorUid: 'reader', giftId: 'missing', giftCreatedAt, ...times(),
  }));
});

test('deleting and recreating a parent gift does not publish its old comments', async () => {
  await seedCircle();
  await assertSucceeds(deleteDoc(doc(db('owner'), giftPath, 'gift')));
  await assertSucceeds(setDoc(doc(db('owner'), giftPath, 'gift'), { ...shared, recipientUserIds: [], ...times() }));
  await assertSucceeds(getDoc(doc(db('recipient'), giftPath, 'gift')));
  await assertFails(getDoc(doc(db('recipient'), discussionPath, 'linked')));
  await assertFails(getDoc(doc(db('reader'), discussionPath, 'linked')));
});

test('moderation hides content even from authors and prevents edits or restoration', async () => {
  await seedCircle();
  const ref = doc(db('guardian'), discussionPath, 'general');
  const moderated = { moderatedRemoved: true, moderatedByUid: 'guardian', updatedAt: serverTimestamp() };
  await assertFails(updateDoc(doc(db('reader'), ref.path), moderated));
  await assertSucceeds(updateDoc(ref, moderated));
  await assertFails(getDoc(ref));
  await assertFails(getDoc(doc(db('reader'), ref.path)));
  assert.equal((await assertSucceeds(getDocs(generalDiscussionQuery('reader')))).size, 0);
  await assertFails(updateDoc(doc(db('reader'), ref.path), { body: 'New body', updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref, { moderatedRemoved: false, updatedAt: serverTimestamp() }));
});

test('creator, author, recipient and invitation identities cannot grant unintended privileges', async () => {
  await seedCircle();
  for (const [actor, uid, role] of [
    ['reader', 'stranger', 'adult_guardian'], ['owner', 'stranger', 'creator'], ['owner', 'subject', 'collaborator'],
  ]) {
    await assertFails(setDoc(doc(db(actor), circlePath, 'members', uid), {
      uid, circleId: 'c1', role, joinedAt: serverTimestamp(),
    }));
  }
  await assertFails(setDoc(doc(db('reader'), giftPath, 'new'), { ...shared, id: 'new', ...times() }));
  await assertFails(setDoc(doc(db('reader'), giftPath, 'new'), {
    ...shared, id: 'new', authorUid: 'reader', subjectUserId: 'other', ...times(),
  }));
  await assertSucceeds(setDoc(doc(db('reader'), giftPath, 'new'), {
    ...shared, id: 'new', authorUid: 'reader', ...times(),
  }));
  await assertFails(updateDoc(doc(db('owner'), giftPath, 'gift'), {
    recipientUserIds: [], updatedAt: serverTimestamp(),
  }));
  const invite = { id: 'invite', inviterId: 'reader', inviterName: 'Test', status: 'pending', grantsBoardAccess: true };
  for (const inviteType of ['register', 'circle']) {
    await assertFails(setDoc(doc(db('reader'), 'invitations/invite'), { ...invite, inviteType, circleId: 'c1', ...times() }));
  }
});


test('recipient identities must be distinct registered UIDs', async () => {
  await seedCircle();
  const owner = db('owner');
  const ref = doc(owner, giftPath, 'new');
  for (const recipientUserIds of [['recipient', 'Missing'], ['recipient', 'recipient '], ['recipient', 'RECIPIENT'],
    ['recipient', 'recipient'], ['recipient', 'owner'], Array.from({ length: 9 }, (_, i) => `extra${i}`)]) {
    await assertFails(setDoc(ref, { ...shared, id: 'new', recipientUserIds, ...times() }));
  }
  await assertSucceeds(setDoc(ref, { ...shared, id: 'new', recipientUserIds: Array.from({ length: 8 }, (_, i) => `extra${i}`), ...times() }));
  for (const subjectUserId of ['subject ', 'unknown']) {
    await assertFails(setDoc(doc(owner, 'circles/another'), { ...circle, id: 'another', subjectUserId, ...times() }));
  }
  await assertSucceeds(setDoc(doc(owner, 'circles/another'), { ...circle, id: 'another', ...times() }));
});

test('concurrent ordinary claims admit one entry and repeat claims keep status current', async () => {
  const owner = db('owner');
  const secondTab = db('owner');
  const check = () => {};
  const giftRef = doc(owner, 'users/owner/gifts/gift');
  await setDoc(giftRef, { ...personalGift, ...times(), status: 'purchased' });
  const attempts = await Promise.allSettled([
    claimPersonalGift(modular(owner), 'owner', 'gift', false, check),
    claimPersonalGift(modular(secondTab), 'owner', 'gift', false, check),
  ]);
  const first = attempts.find((result) => result.status === 'fulfilled');
  assert.ok(first && first.status === 'fulfilled');
  assert.equal(attempts.filter((result) => result.status === 'fulfilled').length, 1);
  const [, repeat] = await Promise.all([
    releasePersonalClaim(modular(owner), 'owner', first.value, check),
    claimPersonalGift(modular(secondTab), 'owner', 'gift', true, check),
  ]);
  const status = async () => {
    const rows = await getDocs(collection(owner, 'users/owner/shoppingItems'));
    const gift = (await getDoc(giftRef)).data() as GiftIdea;
    return withShoppingStatuses([gift], rows.docs.map((row) => row.data() as ShoppingItem))[0].status;
  };
  assert.equal(await status(), 'claimed');
  await setPersonalPurchase(modular(owner), 'owner', repeat, true, check);
  const third = await claimPersonalGift(modular(secondTab), 'owner', 'gift', true, check);
  assert.equal(await status(), 'purchased');
  await setPersonalPurchase(modular(owner), 'owner', repeat, false, check);
  await Promise.all([releasePersonalClaim(modular(owner), 'owner', repeat, check), releasePersonalClaim(modular(secondTab), 'owner', third, check)]);
  assert.equal(await status(), 'idea');
});

test('published multi-recipient ideas and their comment queries use the same audience', async () => {
  await seedCircle();
  const owner = db('owner');
  const reader = db('reader');
  const recipient = db('recipient');
  const ref = doc(owner, circlePath, 'sharedIdeas', 'new');
  const data = { ...shared, id: 'new', recipientUserIds: ['recipient', 'extra0'], viewerUids: ['owner', 'reader'] };
  await assertFails(setDoc(ref, { ...data, viewerUids: ['owner', 'recipient'], ...times() }));
  await assertFails(setDoc(ref, { ...data, viewerUids: ['owner', 'subject'], ...times() }));
  await assertSucceeds(setDoc(ref, { ...data, ...times() }));
  const visible = (user: ReturnType<typeof db>, uid: string) => query(collection(user, circlePath, 'sharedIdeas'), where('viewerUids', 'array-contains', uid));
  assert.equal((await assertSucceeds(getDocs(visible(reader, 'reader')))).size, 1);
  assert.equal((await assertSucceeds(getDocs(visible(recipient, 'recipient')))).size, 0);
  await assertFails(getDocs(collection(reader, circlePath, 'sharedIdeas')));
  await assertFails(getDoc(doc(recipient, ref.path)));
  await assertFails(updateDoc(ref, { viewerUids: ['owner', 'recipient'], updatedAt: serverTimestamp() }));
  const giftCreatedAt = (await getDoc(ref)).data()?.createdAt;
  const comment = doc(reader, ref.path, 'comments', 'linked');
  await assertSucceeds(setDoc(comment, { ...discussion, id: 'linked', giftId: 'new', giftCreatedAt, ...times() }));
  const comments = (user: ReturnType<typeof db>) => query(collection(user, ref.path, 'comments'),
    where('giftCreatedAt', '==', giftCreatedAt), where('moderatedRemoved', '==', false));
  assert.equal((await assertSucceeds(getDocs(comments(reader)))).size, 1);
  await assertFails(getDocs(comments(recipient)));
  const state = doc(reader, ref.path, 'coordination', 'state');
  await assertSucceeds(setDoc(state, { giftCreatedAt, claimantUid: 'reader', joint: true, participants: ['reader'], updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(owner, state.path), { participants: ['reader', 'guardian'], updatedAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(owner, state.path), { participants: ['reader', 'owner'], updatedAt: serverTimestamp() }));
  await assertFails(getDoc(doc(recipient, state.path)));
  await assertSucceeds(updateDoc(doc(owner, comment.path), { moderatedRemoved: true, moderatedByUid: 'owner', updatedAt: serverTimestamp() }));
  assert.equal((await assertSucceeds(getDocs(comments(reader)))).size, 0);
  await assertSucceeds(deleteDoc(doc(owner, circlePath, 'members', 'reader')));
  await assertFails(getDocs(comments(reader)));
  await assertFails(getDocs(visible(reader, 'reader')));
});

test('accepting a circle invitation atomically binds the verified account and rejects the subject', async () => {
  await seedCircle();
  const owner = db('owner');
  const invite = { inviterId: 'owner', inviterName: 'Test', inviteType: 'circle', circleId: 'c1', status: 'pending', grantsBoardAccess: false };
  for (const uid of ['new-member', 'subject']) {
    const inviteId = 'invite-' + uid;
    await assertSucceeds(setDoc(doc(owner, 'invitations', inviteId), {
      ...invite, id: inviteId, inviteeEmail: uid + '@example.invalid', ...times(),
    }));
    const user = db(uid);
    const batch = writeBatch(user);
    batch.update(doc(user, 'invitations', inviteId), { status: 'accepted', acceptedByUid: uid, updatedAt: serverTimestamp() });
    batch.set(doc(user, circlePath, 'members', uid), { uid, circleId: 'c1', role: 'collaborator', inviteId, joinedAt: serverTimestamp() });
    batch.set(doc(user, 'circleLinks', uid, 'entries', 'c1'), { circleId: 'c1' });
    if (uid === 'subject') await assertFails(batch.commit());
    else {
      await assertSucceeds(batch.commit());
      await assertSucceeds(getDoc(doc(user, circlePath)));
    }
  }
});

test('registration links only the invited account to a placeholder without sharing private fields', async () => {
  await seedCircle();
  const owner = db('owner');
  const placeholder = doc(owner, 'users/owner/people/p1');
  const applicant = db('recipient');
  const invite = doc(owner, 'invitations', 'registration');
  await assertSucceeds(setDoc(placeholder, { ...person, privateNotes: 'Private', ...times() }));
  await assertSucceeds(setDoc(invite, {
    id: invite.id, inviterId: 'owner', inviterName: 'Test', inviteeEmail: 'recipient@example.invalid',
    inviteType: 'register', placeholderPersonId: 'p1', grantsBoardAccess: false, status: 'pending', ...times(),
  }));
  const link = { linkedUserId: 'recipient', registrationInviteId: invite.id, profileType: 'registered', updatedAt: serverTimestamp() };
  await assertFails(updateDoc(placeholder, link));
  await assertSucceeds(updateDoc(doc(applicant, invite.path), { status: 'accepted', acceptedByUid: 'recipient', updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(placeholder, { ...link, linkedUserId: 'subject' }));
  await assertSucceeds(updateDoc(placeholder, link));
  await assertFails(deleteDoc(placeholder));
  await assertFails(getDoc(doc(applicant, placeholder.path)));
});

test('wishlist copies are visible to the chosen viewer and carry no claim fields', async () => {
  await seedCircle();
  const owner = db('owner');
  const base = 'wishlistShares/owner/viewers/recipient/items';
  const item = { id: 'wish', ownerId: 'owner', name: 'Test wish', categories: [], currency: 'NZD', quantity: 1, archived: false, ...times() };
  const privateItem = doc(owner, 'users/owner/wishlists/wish');
  await assertSucceeds(setDoc(privateItem, item));
  await assertFails(setDoc(doc(owner, base, 'wish'), item));
  await assertFails(setDoc(doc(owner, base, 'wish'), { ...item, claimedByUid: 'reader' }));
  const publish = writeBatch(owner);
  publish.update(privateItem, { sharedWith: ['recipient'], updatedAt: serverTimestamp() });
  publish.set(doc(owner, base, 'wish'), item);
  await assertSucceeds(publish.commit());
  assert.equal((await assertSucceeds(getDocs(collection(db('recipient'), base)))).size, 1);
  await assertFails(getDocs(collection(db('reader'), base)));
  await assertFails(setDoc(doc(db('recipient'), base, 'wish'), item));
  await assertSucceeds(deleteDoc(doc(owner, base, 'wish')));
  assert.equal((await assertSucceeds(getDocs(collection(db('recipient'), base)))).size, 0);
});


test('linked placeholders immediately lose access to their existing surprise circle', async () => {
  await seedCircle();
  const owner = db('owner');
  const recipient = db('recipient');
  const privatePerson = doc(owner, 'users/owner/people/p1');
  await setDoc(privatePerson, { ...person, ...times() });
  const placeholderCircle = doc(owner, 'circles/placeholder');
  const boot = writeBatch(owner);
  boot.set(placeholderCircle, { ...circle, id: 'placeholder', subjectUserId: null, subjectPersonId: 'p1', ...times() });
  for (const uid of ['owner', 'recipient']) boot.set(doc(owner, placeholderCircle.path, 'members', uid), {
    uid, circleId: 'placeholder', role: uid === 'owner' ? 'creator' : 'collaborator', joinedAt: serverTimestamp(),
  });
  boot.set(doc(owner, 'circleLinks/owner/entries/placeholder'), { circleId: 'placeholder' });
  await assertSucceeds(boot.commit());
  await assertSucceeds(getDoc(doc(recipient, placeholderCircle.path)));
  const invite = doc(owner, 'invitations/placeholder');
  await setDoc(invite, { id: invite.id, inviterId: 'owner', inviterName: 'Test', inviteeEmail: 'recipient@example.invalid',
    inviteType: 'register', placeholderPersonId: 'p1', grantsBoardAccess: false, status: 'pending', ...times() });
  await updateDoc(doc(recipient, invite.path), { status: 'accepted', acceptedByUid: 'recipient', updatedAt: serverTimestamp() });
  await updateDoc(privatePerson, { linkedUserId: 'recipient', registrationInviteId: invite.id,
    profileType: 'registered', updatedAt: serverTimestamp() });
  await assertFails(getDoc(doc(recipient, placeholderCircle.path)));
  await assertFails(getDocs(query(collection(recipient, placeholderCircle.path, 'sharedIdeas'),
    where('viewerUids', 'array-contains', 'recipient'))));
});

test('budgets and recipient allocations validate boundaries and remain private', async () => {
  const owner = db('owner');
  const budget = doc(owner, 'users/owner/budgets/event');
  const budgetData = { id: 'event', ownerId: 'owner', label: 'Test', scope: 'collection', amount: 100,
    currency: 'NZD', collectionId: 'event', ...times() };
  await assertSucceeds(setDoc(budget, budgetData));
  await assertFails(updateDoc(budget, { currency: 'nzd', updatedAt: serverTimestamp() }));
  await assertFails(getDoc(doc(db('other'), budget.path)));
  const item = doc(owner, 'users/owner/shoppingItems/item');
  const data = { ...shopping, giftId: null, giftOwnerId: null, recipientIds: ['p1', 'p2'], unitPrice: 10, ...times() };
  await assertFails(setDoc(item, { ...data, recipientAllocations: { p1: 3, p2: '5' } }));
  await assertFails(setDoc(item, { ...data, recipientAllocations: { outsider: 3 } }));
  await assertSucceeds(setDoc(item, { ...data, recipientAllocations: { p1: 3, p2: 5 } }));
  await assertFails(getDoc(doc(db('other'), item.path)));
});

test('access requests and guardian roles do not allow self-grants or leak private reference', async () => {
  await seedCircle();
  const owner = db('owner');
  const requester = db('applicant');
  const request = doc(requester, circlePath, 'accessRequests', 'applicant');
  await assertSucceeds(setDoc(request, { uid: 'applicant', displayName: 'Test applicant', email: 'applicant@example.invalid', createdAt: serverTimestamp() }));
  await assertFails(getDoc(doc(requester, circlePath)));
  await assertFails(getDocs(collection(db('reader'), circlePath, 'accessRequests')));
  await assertFails(setDoc(doc(requester, circlePath, 'members', 'applicant'), {
    uid: 'applicant', circleId: 'c1', role: 'collaborator', joinedAt: serverTimestamp(),
  }));
  const approval = writeBatch(owner);
  const member = doc(owner, circlePath, 'members', 'applicant');
  approval.set(member, { uid: 'applicant', circleId: 'c1', role: 'collaborator', joinedAt: serverTimestamp() });
  approval.set(doc(owner, 'circleLinks/applicant/entries/c1'), { circleId: 'c1' });
  approval.delete(doc(owner, request.path));
  await assertSucceeds(approval.commit());
  await assertFails(updateDoc(doc(requester, member.path), { role: 'adult_guardian' }));
  await assertSucceeds(updateDoc(member, { role: 'adult_guardian' }));
  await assertFails(updateDoc(doc(owner, circlePath), { sharedReference: { privateNotes: 'Not allowed' }, updatedAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(owner, circlePath), { sharedReference: { interests: 'Only explicit text' }, updatedAt: serverTimestamp() }));
  await assertSucceeds(getDoc(doc(requester, circlePath)));
  await assertFails(getDoc(doc(db('subject'), circlePath)));
});


test('private inbox stores editable product details without a recipient or event', async () => {
  const owner = db('owner');
  const ref = doc(owner, 'users/owner/gifts/gift');
  await assertSucceeds(setDoc(ref, {
    ...personalGift, isInbox: true, recipientIds: [], collectionIds: [], retailer: 'Test shop',
    url: 'https://example.invalid/product', productCategory: 'Homeware', availability: 'In stock', ...times(),
  }));
  await assertSucceeds(updateDoc(ref, { availability: 'Backorder', updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref, { productCategory: ['Homeware'], updatedAt: serverTimestamp() }));
  await assertFails(getDoc(doc(db('other'), ref.path)));
});

test('circle history is queryable by future members without exposing excluded UIDs or comments', async () => {
  const { circleAudienceBounds, circleAudienceFilters } = await import('../src/services/circleAudience');
  await seedCircle();
  const owner = db('owner');
  const gift = doc(owner, circlePath, 'sharedIdeas', 'history');
  const recipients = ['extra0', 'recipient'];
  const data = { ...shared, id: 'history', recipientUserIds: recipients, audienceMode: 'circle' };
  const coverage = circleAudienceBounds(recipients);
  await assertFails(setDoc(gift, { ...data, audienceBounds: { ...coverage, p1: '~' }, ...times() }));
  await assertSucceeds(setDoc(gift, { ...data, audienceBounds: coverage, ...times() }));
  const giftCreatedAt = (await getDoc(gift)).data()?.createdAt;
  await assertSucceeds(setDoc(doc(owner, gift.path, 'comments/history'), {
    ...discussion, id: 'history', authorUid: 'owner', giftId: 'history', giftCreatedAt, ...times(),
  }));
  const joined = db('new-member');
  for (const [uid, client, expected] of [['new-member', joined, 1], ['recipient', db('recipient'), 0]] as const) {
    if (uid === 'new-member') {
      await assertFails(getDoc(doc(client, gift.path)));
      await setDoc(doc(owner, circlePath, 'members', uid), { uid, circleId: 'c1', role: 'collaborator', joinedAt: serverTimestamp() });
    }
    const matches = await Promise.all(circleAudienceFilters(uid).map((filter) =>
      assertSucceeds(getDocs(query(collection(client, circlePath, 'sharedIdeas'), filter)))));
    assert.equal(matches.reduce((count, part) => count + part.size, 0), expected);
  }
  const comments = (client: ReturnType<typeof db>) => query(collection(client, gift.path, 'comments'),
    where('moderatedRemoved', '==', false), where('giftCreatedAt', '==', giftCreatedAt));
  await assertSucceeds(getDocs(comments(joined)));
  await assertFails(getDocs(comments(db('recipient'))));
  await deleteDoc(doc(owner, circlePath, 'members', 'new-member'));
  await assertFails(getDocs(query(collection(joined, circlePath, 'sharedIdeas'), circleAudienceFilters('new-member')[0])));
  await assertFails(getDocs(comments(joined)));
});


test('a registration link can bind only its verified invitee and cannot change or read private notes', async () => {
  await seedCircle();
  const owner = db('owner'), participant = db('recipient'), wrong = db('subject');
  const source = 'users/owner/people/p1';
  const invitePath = 'invitations/new-link';
  await setDoc(doc(owner, source), { ...person, privateNotes: 'Private synthetic notes', ...times() });
  await setDoc(doc(owner, invitePath), { id: 'new-link', inviterId: 'owner', inviterName: 'Test', inviteeEmail: 'recipient@example.invalid',
    inviteType: 'register', placeholderPersonId: 'p1', grantsBoardAccess: false, status: 'pending', ...times() });
  const acceptance = (client: ReturnType<typeof db>, uid: string, extras = {}) => {
    const batch = writeBatch(client);
    batch.update(doc(client, invitePath), { status: 'accepted', acceptedByUid: uid, updatedAt: serverTimestamp() });
    batch.update(doc(client, source), { profileType: 'registered', linkedUserId: uid, registrationInviteId: 'new-link',
      updatedAt: serverTimestamp(), ...extras });
    return batch.commit();
  };
  await assertFails(acceptance(wrong, 'subject'));
  await assertFails(acceptance(participant, 'recipient', { privateNotes: 'Attempted overwrite' }));
  await assertSucceeds(acceptance(participant, 'recipient'));
  await assertFails(getDoc(doc(participant, source)));
  assert.equal((await getDoc(doc(owner, source))).data()?.privateNotes, 'Private synthetic notes');
});

test('widening a fixed audience preserves the recipient set and full-size coverage works', async () => {
  const { circleAudienceBounds, circleAudienceFilters } = await import('../src/services/circleAudience');
  const { deleteField } = await import('firebase/firestore');
  await seedCircle();
  const owner = db('owner');
  const path = doc(owner, circlePath, 'sharedIdeas', 'legacy');
  const recipients = ['recipient', 'extra0'];
  await setDoc(path, { ...shared, id: 'legacy', recipientUserIds: recipients, viewerUids: ['owner'], ...times() });
  await assertFails(getDoc(doc(db('reader'), path.path)));
  const widen = (ids: string[]) => ({
    recipientUserIds: ids, viewerUids: deleteField(), audienceMode: 'circle',
    audienceBounds: circleAudienceBounds(ids), updatedAt: serverTimestamp(),
  });
  await assertFails(updateDoc(path, widen(['extra0'])));
  await assertSucceeds(updateDoc(path, widen(recipients.toSorted())));
  await assertSucceeds(getDoc(doc(db('reader'), path.path)));
  await assertFails(getDoc(doc(db('recipient'), path.path)));

  const atLimit = Array.from({ length: 8 }, (_, i) => `extra${i}`);
  const max = doc(owner, circlePath, 'sharedIdeas', 'maximum');
  await assertSucceeds(setDoc(max, { ...shared, id: 'maximum', recipientUserIds: atLimit,
    audienceMode: 'circle', audienceBounds: circleAudienceBounds(atLimit), ...times() }));
  const lastGap = circleAudienceFilters('reader').at(-1)!;
  assert.equal((await getDocs(query(collection(db('reader'), circlePath, 'sharedIdeas'), lastGap))).size, 1);
});

test('reciprocal connection requires a verified requester and preserves both private records', async () => {
  const sender = db('owner');
  const receiver = db('recipient');
  const wrong = db('other');
  const source = 'users/owner/people/p1', target = 'users/recipient/people/p2';
  await setDoc(doc(sender, source), { ...person, privateNotes: 'Private sender note', ...times() });
  await setDoc(doc(receiver, target), { ...person, id: 'p2', ownerId: 'recipient', privateNotes: 'Private receiver note', ...times() });
  await setDoc(doc(receiver, 'users/recipient'), { uid: 'recipient', displayName: 'Test', preferredCurrency: 'NZD',
    theme: 'christmas', ...times() });
  const invite = 'connections/link';
  await setDoc(doc(sender, invite), { issuer: 'owner', issuerPerson: 'p1', status: 'pending', createdAt: serverTimestamp() });
  await assertFails(getDocs(collection(wrong, 'connections')));
  const request = { claimant: 'recipient', claimantEmail: 'recipient@example.invalid', claimantPerson: 'p2', status: 'requested' };
  await assertFails(updateDoc(doc(wrong, invite), request));
  await assertSucceeds(updateDoc(doc(receiver, invite), request));
  await assertFails(updateDoc(doc(sender, invite), { status: 'accepted' }));
  const confirm = writeBatch(sender);
  confirm.update(doc(sender, invite), { status: 'accepted' });
  confirm.update(doc(sender, source), { linkedUserId: 'recipient', connectionId: 'link', profileType: 'registered', updatedAt: serverTimestamp() });
  confirm.update(doc(sender, target), { linkedUserId: 'owner', connectionId: 'link', profileType: 'registered', updatedAt: serverTimestamp() });
  confirm.set(doc(sender, 'users/owner/connections/recipient'), { id: 'link' });
  confirm.set(doc(sender, 'users/recipient/connections/owner'), { id: 'link' });
  await assertSucceeds(confirm.commit());
  await assertSucceeds(getDoc(doc(receiver, 'users/recipient/connections/owner')));
  await assertFails(getDoc(doc(sender, target)));
  await assertFails(getDoc(doc(receiver, source)));
  assert.equal((await getDoc(doc(receiver, target))).data()?.privateNotes, 'Private receiver note');
});

test('family sharing exposes only selected fields and gives no authority to viewers or editors', async () => {
  const owner = db('owner'), partner = db('reader'), excluded = db('recipient');
  const family = 'families/group';
  const group = writeBatch(owner);
  group.set(doc(owner, family), { founder: 'owner', name: 'Fictional family' });
  group.set(doc(owner, family, 'members/owner'), { role: 'owner' });
  group.set(doc(owner, 'familyLinks/owner/groups/group'), { groupId: 'group' });
  await assertSucceeds(group.commit());
  await setDoc(doc(owner, 'users/owner/people/p1'), { ...person, profileType: 'dependant', privateNotes: 'Never shared', ...times() });
  await setDoc(doc(owner, family, 'joinLinks/token'), { createdAt: serverTimestamp() });
  await assertFails(setDoc(doc(partner, family, 'requests/reader'), { token: 'token', email: 'owner@example.invalid' }));
  await setDoc(doc(partner, family, 'requests/reader'), { token: 'token', email: 'reader@example.invalid' });
  await assertFails(setDoc(doc(partner, family, 'members/reader'), { role: 'owner' }));
  const accept = writeBatch(owner);
  accept.set(doc(owner, family, 'members/reader'), { role: 'viewer' });
  accept.set(doc(owner, 'familyLinks/reader/groups/group'), { groupId: 'group' });
  accept.delete(doc(owner, family, 'requests/reader'));
  await assertSucceeds(accept.commit());
  const card = doc(owner, family, 'sharedPeople/card');
  await assertFails(setDoc(card, { publisher: 'owner', personId: 'p1', fields: { name: 'Test', privateNotes: 'forbidden' } }));
  await assertSucceeds(setDoc(card, { publisher: 'owner', personId: 'p1', fields: { name: 'Test' } }));
  assert.deepEqual((await getDoc(doc(partner, card.path))).data()?.fields, { name: 'Test' });
  await assertFails(getDoc(doc(excluded, card.path)));
  await assertFails(getDoc(doc(partner, 'users/owner/people/p1')));
  await assertFails(updateDoc(doc(partner, card.path), { fields: { name: 'Unauthorized' } }));
  await updateDoc(doc(owner, family, 'members/reader'), { role: 'editor' });
  await assertSucceeds(updateDoc(doc(partner, card.path), { fields: { name: 'Permitted edit' } }));
  await assertFails(updateDoc(doc(partner, card.path), { fields: { name: 'Test', birthday: '2020-01-01' } }));
  await assertFails(updateDoc(doc(partner, family, 'members/reader'), { role: 'owner' }));
  await updateDoc(doc(owner, family, 'members/reader'), { role: 'owner' });
  await assertSucceeds(updateDoc(doc(partner, card.path), { fields: { name: 'Joint owner' } }));
  await assertFails(getDoc(doc(partner, circlePath)));
  await deleteDoc(doc(owner, family, 'members/reader'));
  await assertFails(getDoc(doc(partner, card.path)));
});

test('Myself adoption and duplicate aliases keep original notes and block arbitrary identity links', async () => {
  const owner = db('owner');
  const original = doc(owner, 'users/owner/people/myself');
  const privatePerson = doc(owner, 'users/owner/people/p1');
  await assertFails(setDoc(original, { ...person, id: 'myself', linkedUserId: 'reader', profileType: 'registered', ...times() }));
  await assertSucceeds(setDoc(original, { ...person, id: 'myself', linkedUserId: 'owner', profileType: 'registered', ...times() }));
  await setDoc(privatePerson, { ...person, privateNotes: 'Keep these notes', ...times() });
  const batch = writeBatch(owner);
  batch.update(privatePerson, { linkedUserId: 'owner', profileType: 'registered', updatedAt: serverTimestamp() });
  batch.update(original, { mergedIntoPersonId: 'p1', archived: true, onRadar: false, updatedAt: serverTimestamp() });
  await assertSucceeds(batch.commit());
  assert.equal((await getDoc(privatePerson)).data()?.privateNotes, 'Keep these notes');
  await assertFails(deleteDoc(original));
});

test('planning copies keep private notes separate and claimed ideas cannot be deleted', async () => {
  const { circleAudienceBounds } = await import('../src/services/circleAudience');
  await seedCircle();
  const owner = db('owner'), reader = db('reader');
  const gift = doc(owner, circlePath, 'sharedIdeas/planned');
  const privateCopy = doc(owner, 'users/owner/gifts/planned');
  const create = writeBatch(owner);
  create.set(privateCopy, { ...personalGift, id: 'planned', planCircleId: 'c1', notes: 'Private', ...times() });
  create.set(gift, { ...shared, id: 'planned', recipientUserIds: [], audienceMode: 'circle', audienceBounds: circleAudienceBounds([]), ...times() });
  await assertSucceeds(create.commit());
  await assertFails(getDoc(doc(reader, privateCopy.path)));
  await assertSucceeds(updateDoc(doc(reader, gift.path), { description: 'Shared edit', suggestedPrice: 15, updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(reader, gift.path), { recipientUserIds: ['owner'], updatedAt: serverTimestamp() }));
  const stamp = (await getDoc(gift)).data()?.createdAt;
  await assertSucceeds(setDoc(doc(reader, gift.path, 'coordination/state'), {
    giftCreatedAt: stamp, claimantUid: 'reader', joint: false, participants: ['reader'], updatedAt: serverTimestamp(),
  }));
  await assertFails(deleteDoc(gift));
});

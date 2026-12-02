import {
  collection, deleteDoc, doc, getDocFromServer, getDocsFromServer, onSnapshot, query, runTransaction, serverTimestamp, setDoc, updateDoc,
  where, writeBatch, type Query, type Timestamp,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

export type Role = 'viewer' | 'editor' | 'owner';
export const sharedKeys = ['name', 'photoUrl', 'birthday', 'interests', 'sizes', 'preferences', 'existingPossessions'] as const;
export type SharedFields = Partial<Record<typeof sharedKeys[number], string>>;
export interface Family { id: string; founder: string; name: string }
export interface SharedPerson { id: string; publisher: string; personId: string; fields: SharedFields }
interface FamilyRequest { id: string; email: string }
interface FamilyMember { id: string; role: Role }
export interface Connection {
  id: string; issuer: string; issuerPerson: string; claimant?: string; claimantPerson?: string | null;
  claimantEmail?: string; createdAt: Timestamp; status: 'pending' | 'requested' | 'accepted' | 'declined' | 'revoked';
}
const key = () => crypto.randomUUID().replace(/-/g, '');
function account() {
  const user = auth.currentUser;
  if (!user?.emailVerified) throw new Error('Sign in with your verified account.');
  return user;
}
const family = (id: string) => doc(db, 'families', id);
const familyLink = (uid: string, id: string) => doc(db, 'familyLinks', uid, 'groups', id);
const person = (uid: string, id: string) => doc(db, 'users', uid, 'people', id);
const rows = async <T,>(ref: Query) =>
  (await getDocsFromServer(ref)).docs.map((row) => ({ ...row.data(), id: row.id } as T));

export async function markMyself(personId: string) {
  const user = account();
  await runTransaction(db, async (transaction) => {
    const original = person(user.uid, 'myself');
    const current = await transaction.get(original);
    if (account().uid !== user.uid) throw new Error('Your active account changed.');
    if (current.data()?.mergedIntoPersonId) throw new Error('You already identified a profile. Reconcile duplicates with it.');
    transaction.update(person(user.uid, personId), {
      linkedUserId: user.uid, profileType: 'registered', updatedAt: serverTimestamp(),
    });
    if (current.exists() && current.data().linkedUserId === user.uid && personId !== 'myself') {
      transaction.update(original, { mergedIntoPersonId: personId, archived: true, onRadar: false, updatedAt: serverTimestamp() });
    }
  });
}
export async function reconcileDuplicate(sourceId: string, targetId: string) {
  const { uid } = account();
  const target = await getDocFromServer(person(uid, targetId));
  const linkedUserId = target.data()?.linkedUserId;
  if (!linkedUserId) throw new Error('Pick a confirmed linked profile first.');
  if (account().uid !== uid) throw new Error('Your active account changed.');
  await updateDoc(person(uid, sourceId), {
    mergedIntoPersonId: targetId, linkedUserId, profileType: 'registered', archived: true, onRadar: false, updatedAt: serverTimestamp(),
  });
}

export function watchFamilyMembership(id: string, revoked: () => void) {
  const user = account();
  return onSnapshot(doc(family(id), 'members', user.uid), { includeMetadataChanges: true }, (snapshot) => {
    if (!snapshot.metadata.fromCache && !snapshot.exists()) revoked();
  }, revoked);
}

export async function listFamilies() {
  const user = account();
  const references = await rows<{ id: string }>(collection(db, 'familyLinks', user.uid, 'groups'));
  const results = await Promise.allSettled(references.map(({ id }) => getDocFromServer(family(id))));
  return results.flatMap((result) => result.status === 'fulfilled' && result.value.exists()
    ? [{ ...result.value.data(), id: result.value.id } as Family] : []);
}
export async function countFamilyRequests() {
  const { uid } = account();
  const groups = await listFamilies();
  const counts = await Promise.all(groups.map(async ({ id }) => {
    const role = await getDocFromServer(doc(family(id), 'members', uid));
    if (role.data()?.role !== 'owner') return 0;
    return (await getDocsFromServer(collection(family(id), 'requests'))).size;
  }));
  return counts.reduce((total, count) => total + count, 0);
}
export async function createFamily(name: string) {
  const user = account();
  const id = key();
  const batch = writeBatch(db);
  batch.set(family(id), { founder: user.uid, name: name.trim() });
  batch.set(doc(family(id), 'members', user.uid), { role: 'owner' });
  batch.set(familyLink(user.uid, id), { groupId: id });
  await batch.commit();
  return id;
}
export async function loadFamily(id: string) {
  const user = account();
  const ref = family(id);
  const mine = await getDocFromServer(doc(ref, 'members', user.uid));
  const role = mine.data()?.role as Role | undefined;
  if (!role) throw new Error('You no longer have access.');
  const [keys, members, requests] = await Promise.all([
    rows<{ id: string }>(collection(ref, 'profileCards')),
    rows<FamilyMember>(collection(ref, 'members')),
    role === 'owner' ? rows<FamilyRequest>(collection(ref, 'requests')) : [],
  ]);
  const results = await Promise.allSettled(keys.map(({ id }) => getDocFromServer(doc(ref, 'sharedPeople', id))));
  const profiles = results.flatMap((result) => result.status === 'fulfilled' && result.value.exists()
    ? [{ ...result.value.data(), id: result.value.id } as SharedPerson] : []);
  return { role, profiles, members, requests };
}
export async function publishPerson(groupId: string, personId: string, fields: SharedFields) {
  const user = account();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${groupId}/${user.uid}/${personId}`));
  const id = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (account().uid !== user.uid) throw new Error('Your active account changed.');
  const ref = doc(family(groupId), 'sharedPeople', id);
  const current = await getDocFromServer(ref).catch(() => null);
  // A new projection and its discovery card are created atomically.
  if (current?.exists()) await updateDoc(ref, { fields });
  else {
    const batch = writeBatch(db);
    batch.set(ref, { publisher: user.uid, personId, fields });
    batch.set(doc(family(groupId), 'profileCards', id), { id });
    await batch.commit();
  }
}
export async function editSharedPerson(groupId: string, id: string, fields: SharedFields) {
  account();
  await updateDoc(doc(family(groupId), 'sharedPeople', id), { fields });
}
export async function unsharePerson(groupId: string, id: string) {
  account();
  const batch = writeBatch(db);
  batch.delete(doc(family(groupId), 'profileCards', id));
  batch.delete(doc(family(groupId), 'sharedPeople', id));
  await batch.commit();
}
export async function familyInvitation(groupId: string) {
  account();
  const token = key();
  await setDoc(doc(family(groupId), 'joinLinks', token), { createdAt: serverTimestamp() });
  return `${groupId}.${token}`;
}
export async function requestFamily(value: string) {
  const user = account();
  const [groupId, token, extra] = value.split('.');
  if (extra || !groupId || !token || !/^[a-f0-9]{32}$/.test(groupId) || !/^[a-f0-9]{32}$/.test(token)) {
    throw new Error('Use a current family invitation link.');
  }
  await setDoc(doc(family(groupId), 'requests', user.uid), { token, email: user.email });
}
export async function decideFamily(groupId: string, uid: string, accept: boolean) {
  account();
  const batch = writeBatch(db);
  if (accept) {
    batch.set(doc(family(groupId), 'members', uid), { role: 'viewer' });
    batch.set(familyLink(uid, groupId), { groupId });
  }
  batch.delete(doc(family(groupId), 'requests', uid));
  await batch.commit();
}
export async function setFamilyRole(groupId: string, uid: string, role: Role | 'remove') {
  account();
  const ref = doc(family(groupId), 'members', uid);
  if (role !== 'remove') return updateDoc(ref, { role });
  const batch = writeBatch(db);
  batch.delete(ref);
  batch.delete(familyLink(uid, groupId));
  await batch.commit();
}

export async function createConnection(personId: string) {
  const user = account();
  const id = key();
  await setDoc(doc(db, 'connections', id), {
    issuer: user.uid, issuerPerson: personId, status: 'pending', createdAt: serverTimestamp(),
  });
  return id;
}
export async function listConnections() {
  const user = account();
  const source = collection(db, 'connections');
  const [issued, received] = await Promise.all([
    rows<Connection>(query(source, where('issuer', '==', user.uid))),
    rows<Connection>(query(source, where('claimant', '==', user.uid))),
  ]);
  return [...issued, ...received];
}
export async function requestConnection(id: string, personId: string | null) {
  const user = account();
  if (!/^[a-f0-9]{32}$/.test(id)) throw new Error('Use a current connection link.');
  await updateDoc(doc(db, 'connections', id), {
    claimant: user.uid, claimantEmail: user.email, claimantPerson: personId, status: 'requested',
  });
}
export async function decideConnection(connection: Connection, accept: boolean) {
  const user = account();
  const ref = doc(db, 'connections', connection.id);
  if (!accept) {
    await updateDoc(ref, { status: user.uid === connection.issuer ? 'revoked' : 'declined' });
    return;
  }
  if (!connection.claimant || connection.issuer !== user.uid) throw new Error('Only the sender can confirm this request.');
  const batch = writeBatch(db);
  const link = (uid: string) => ({ linkedUserId: uid, connectionId: connection.id, profileType: 'registered', updatedAt: serverTimestamp() });
  batch.update(ref, { status: 'accepted' });
  batch.update(person(user.uid, connection.issuerPerson), link(connection.claimant));
  if (connection.claimantPerson) batch.update(person(connection.claimant, connection.claimantPerson), link(user.uid));
  batch.set(doc(db, 'users', user.uid, 'connections', connection.claimant), { id: connection.id });
  batch.set(doc(db, 'users', connection.claimant, 'connections', user.uid), { id: connection.id });
  await batch.commit();
}

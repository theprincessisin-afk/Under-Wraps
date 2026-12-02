import {
  deleteDoc,
  doc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
  type Transaction,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AVATAR_PALETTE,
  FIELD_LIMITS,
  makeId,
  type AppTheme,
  type CollectionType,
  type EventCollection,
  type GiftIdea,
  type NotificationSettings,
  type PersonProfile,
  type PersonProfileType,
  type PersonReferenceInfo,
  type ShoppingItem,
} from '../types/domain';

const DEFAULT_NOTIFICATIONS: NotificationSettings = {
  invitations: true,
  accessRequests: true,
  placeholderRegistered: true,
  jointPurchases: true,
  wishlistRemoved: true,
  replies: true,
  birthdays: true,
};

function clampStr(val: string | null | undefined, max: number): string | null {
  if (val === null || val === undefined) return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function requireCurrentAccount(uid: string): User {
  const user = auth.currentUser;
  if (!user || user.uid !== uid) throw new Error('Your signed-in account has changed.');
  return user;
}

export async function ensureUserProfile(user: User): Promise<void> {
  const { uid } = user;
  const ref = doc(db, 'users', uid);
  await runTransaction(db, async (transaction) => {
    requireCurrentAccount(uid);
    const snapshot = await transaction.get(ref);
    const currentUser = requireCurrentAccount(uid);
    if (snapshot.exists()) return;

    transaction.set(ref, {
      uid,
      displayName: (currentUser.displayName || 'Friend').trim().slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX) || 'Friend',
      email: clampStr(currentUser.email, FIELD_LIMITS.EMAIL_MAX),
      photoUrl: clampStr(currentUser.photoURL, FIELD_LIMITS.URL_MAX),
      preferredCurrency: 'NZD',
      theme: 'christmas',
      notificationSettings: DEFAULT_NOTIFICATIONS,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
}

export async function updateUserProfile(
  uid: string,
  updates: {
    displayName?: string;
    birthday?: string | null;
    preferredCurrency?: string;
    theme?: AppTheme;
    notificationSettings?: NotificationSettings;
  }
): Promise<void> {
  requireCurrentAccount(uid);
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) {
      payload.displayName = updates.displayName.trim().slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX) || 'Friend';
    }
    if (updates.birthday !== undefined) {
      payload.birthday = clampStr(updates.birthday, 10);
    }
    if (updates.preferredCurrency !== undefined) {
      payload.preferredCurrency = updates.preferredCurrency.toUpperCase().slice(0, 3);
    }
    if (updates.theme !== undefined) {
      payload.theme = updates.theme;
    }
    if (updates.notificationSettings !== undefined) {
      payload.notificationSettings = updates.notificationSettings;
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

function cleanReferenceInfo(info: PersonReferenceInfo | null | undefined): PersonReferenceInfo {
  const entries = Object.entries(info ?? {}).flatMap(([field, value]) => {
    const clean = clampStr(value, FIELD_LIMITS.NOTES_MAX);
    return clean === null ? [] : [[field, clean]];
  });
  return Object.fromEntries(entries);
}

export interface PersonInput {
  name: string;
  profileType: PersonProfileType;
  email?: string | null;
  birthday?: string | null;
  relationship?: string | null;
  avatarColor?: string | null;
  associatedAdultIds?: string[] | null;
  referenceInfo?: PersonReferenceInfo | null;
  privateNotes?: string | null;
  onRadar?: boolean;
}

export async function createPerson(uid: string, input: PersonInput): Promise<string> {
  const personId = makeId('person');
  requireCurrentAccount(uid);
  const path = `users/${uid}/people/${personId}`;
  try {
    const color =
      input.avatarColor ||
      AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)];
    await setDoc(doc(db, 'users', uid, 'people', personId), {
      id: personId,
      ownerId: uid,
      name: input.name.trim().slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX),
      profileType: input.profileType,
      email: clampStr(input.email, FIELD_LIMITS.EMAIL_MAX),
      birthday: clampStr(input.birthday, 10),
      relationship: clampStr(input.relationship, FIELD_LIMITS.RELATIONSHIP_MAX),
      avatarColor: color,
      associatedAdultIds: (input.associatedAdultIds || []).slice(0, 10),
      referenceInfo: cleanReferenceInfo(input.referenceInfo),
      privateNotes: clampStr(input.privateNotes, FIELD_LIMITS.NOTES_MAX),
      onRadar: input.onRadar ?? true,
      archived: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return personId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePerson(
  uid: string,
  personId: string,
  input: Partial<PersonInput>
): Promise<void> {
  requireCurrentAccount(uid);
  const path = `users/${uid}/people/${personId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (input.name !== undefined) payload.name = input.name.trim().slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX);
    if (input.profileType !== undefined) payload.profileType = input.profileType;
    if (input.email !== undefined) payload.email = clampStr(input.email, FIELD_LIMITS.EMAIL_MAX);
    if (input.birthday !== undefined) payload.birthday = clampStr(input.birthday, 10);
    if (input.relationship !== undefined) payload.relationship = clampStr(input.relationship, FIELD_LIMITS.RELATIONSHIP_MAX);
    if (input.avatarColor !== undefined) payload.avatarColor = clampStr(input.avatarColor, 32);
    if (input.associatedAdultIds !== undefined) payload.associatedAdultIds = (input.associatedAdultIds || []).slice(0, 10);
    if (input.referenceInfo !== undefined) payload.referenceInfo = cleanReferenceInfo(input.referenceInfo);
    if (input.privateNotes !== undefined) payload.privateNotes = clampStr(input.privateNotes, FIELD_LIMITS.NOTES_MAX);
    if (input.onRadar !== undefined) payload.onRadar = input.onRadar;
    await updateDoc(doc(db, 'users', uid, 'people', personId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function setPersonArchived(uid: string, personId: string, archived: boolean): Promise<void> {
  requireCurrentAccount(uid);
  const path = `users/${uid}/people/${personId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'people', personId), {
      archived,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deletePerson(uid: string, personId: string): Promise<void> {
  requireCurrentAccount(uid);
  const path = `users/${uid}/people/${personId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'people', personId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export interface CollectionInput {
  name: string;
  type: CollectionType;
  eventDate?: string | null;
  isRecurring: boolean;
  personIds: string[];
  notes?: string | null;
}

export async function createCollection(uid: string, input: CollectionInput): Promise<string> {
  const collectionId = makeId('col');
  requireCurrentAccount(uid);
  const path = `users/${uid}/collections/${collectionId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'collections', collectionId), {
      id: collectionId,
      ownerId: uid,
      name: input.name.trim().slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX),
      type: input.type,
      eventDate: clampStr(input.eventDate, 10),
      isRecurring: input.isRecurring,
      archived: false,
      personIds: input.personIds.slice(0, FIELD_LIMITS.COLLECTION_PEOPLE_MAX),
      notes: clampStr(input.notes, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return collectionId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCollection(
  uid: string,
  collectionId: string,
  input: Partial<CollectionInput>
): Promise<void> {
  requireCurrentAccount(uid);
  const path = `users/${uid}/collections/${collectionId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (input.name !== undefined) payload.name = input.name.trim().slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX);
    if (input.type !== undefined) payload.type = input.type;
    if (input.eventDate !== undefined) payload.eventDate = clampStr(input.eventDate, 10);
    if (input.isRecurring !== undefined) payload.isRecurring = input.isRecurring;
    if (input.personIds !== undefined) payload.personIds = input.personIds.slice(0, FIELD_LIMITS.COLLECTION_PEOPLE_MAX);
    if (input.notes !== undefined) payload.notes = clampStr(input.notes, 1000);
    await updateDoc(doc(db, 'users', uid, 'collections', collectionId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function setCollectionArchived(uid: string, collectionId: string, archived: boolean): Promise<void> {
  requireCurrentAccount(uid);
  const path = `users/${uid}/collections/${collectionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'collections', collectionId), {
      archived,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCollection(uid: string, collectionId: string): Promise<void> {
  requireCurrentAccount(uid);
  const path = `users/${uid}/collections/${collectionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'collections', collectionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export interface GiftInput {
  name: string;
  description?: string | null;
  photoUrl?: string | null;
  url?: string | null;
  isInbox: boolean;
  recipientIds: string[];
  collectionIds: string[];
  categories: string[];
  suggestedPrice?: number | null;
  currency: string;
  retailer?: string | null;
  branch?: string | null;
  notes?: string | null;
  quantity: number;
  isSharedGift: boolean;
  claimOnCreation?: boolean;
}

export async function createGift(uid: string, input: GiftInput): Promise<string> {
  const giftId = makeId('gift');
  requireCurrentAccount(uid);
  const path = `users/${uid}/gifts/${giftId}`;
  const cleanQty = input.isSharedGift ? 1 : Math.min(FIELD_LIMITS.QUANTITY_MAX, Math.max(FIELD_LIMITS.QUANTITY_MIN, Math.round(input.quantity || 1)));
  const cleanPrice =
    input.suggestedPrice !== undefined && input.suggestedPrice !== null && !Number.isNaN(input.suggestedPrice)
      ? Math.min(FIELD_LIMITS.PRICE_MAX, Math.max(0, Number(input.suggestedPrice)))
      : null;

  const shouldClaim = Boolean(input.claimOnCreation && !input.isInbox && input.recipientIds.length > 0);
  try {
    const batch = writeBatch(db);
    const giftRef = doc(db, 'users', uid, 'gifts', giftId);
    batch.set(giftRef, {
      id: giftId,
      ownerId: uid,
      createdByUid: uid,
      name: input.name.trim().slice(0, FIELD_LIMITS.GIFT_NAME_MAX),
      description: clampStr(input.description, FIELD_LIMITS.DESCRIPTION_MAX),
      photoUrl: clampStr(input.photoUrl, FIELD_LIMITS.URL_MAX),
      url: clampStr(input.url, FIELD_LIMITS.URL_MAX),
      isInbox: input.isInbox,
      recipientIds: input.isInbox ? [] : input.recipientIds.slice(0, FIELD_LIMITS.RECIPIENTS_MAX),
      recipientUserIds: [],
      collectionIds: input.collectionIds.slice(0, FIELD_LIMITS.COLLECTIONS_MAX),
      categories: input.categories.slice(0, FIELD_LIMITS.CATEGORIES_MAX),
      suggestedPrice: cleanPrice,
      currency: input.currency.toUpperCase().slice(0, 3),
      retailer: clampStr(input.retailer, FIELD_LIMITS.RETAILER_MAX),
      branch: clampStr(input.branch, FIELD_LIMITS.BRANCH_MAX),
      notes: clampStr(input.notes, FIELD_LIMITS.DESCRIPTION_MAX),
      quantity: cleanQty,
      isSharedGift: input.isSharedGift,
      status: shouldClaim ? 'claimed' : 'idea',
      visibility: 'private',
      isWishlistItem: false,
      archived: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (shouldClaim) {
      const shopId = makeId('shop');
      const shopRef = doc(db, 'users', uid, 'shoppingItems', shopId);
      batch.set(shopRef, {
        id: shopId,
        ownerId: uid,
        giftId,
        giftOwnerId: uid,
        name: input.name.trim().slice(0, FIELD_LIMITS.GIFT_NAME_MAX),
        recipientIds: input.recipientIds.slice(0, FIELD_LIMITS.RECIPIENTS_MAX),
        collectionIds: input.collectionIds.slice(0, FIELD_LIMITS.COLLECTIONS_MAX),
        categories: input.categories.slice(0, FIELD_LIMITS.CATEGORIES_MAX),
        quantity: cleanQty,
        isSharedGift: input.isSharedGift,
        unitPrice: cleanPrice,
        personalContribution: null,
        currency: input.currency.toUpperCase().slice(0, 3),
        manualEquivalentPrice: null,
        retailer: clampStr(input.retailer, FIELD_LIMITS.RETAILER_MAX),
        branch: clampStr(input.branch, FIELD_LIMITS.BRANCH_MAX),
        url: clampStr(input.url, FIELD_LIMITS.URL_MAX),
        photoUrl: clampStr(input.photoUrl, FIELD_LIMITS.URL_MAX),
        notes: clampStr(input.notes, FIELD_LIMITS.DESCRIPTION_MAX),
        purchased: false,
        wrapped: false,
        isJointPurchase: false,
        sourceWishlistRemoved: false,
        allocations: [],
        archived: false,
        purchasedAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return giftId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateGift(
  uid: string,
  giftId: string,
  input: Partial<Omit<GiftInput, 'claimOnCreation'>>
): Promise<void> {
  requireCurrentAccount(uid);
  const path = `users/${uid}/gifts/${giftId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (input.name !== undefined) payload.name = input.name.trim().slice(0, FIELD_LIMITS.GIFT_NAME_MAX);
    if (input.description !== undefined) payload.description = clampStr(input.description, FIELD_LIMITS.DESCRIPTION_MAX);
    if (input.photoUrl !== undefined) payload.photoUrl = clampStr(input.photoUrl, FIELD_LIMITS.URL_MAX);
    if (input.url !== undefined) payload.url = clampStr(input.url, FIELD_LIMITS.URL_MAX);
    if (input.isInbox !== undefined) payload.isInbox = input.isInbox;
    if (input.recipientIds !== undefined) payload.recipientIds = input.recipientIds.slice(0, FIELD_LIMITS.RECIPIENTS_MAX);
    if (input.collectionIds !== undefined) payload.collectionIds = input.collectionIds.slice(0, FIELD_LIMITS.COLLECTIONS_MAX);
    if (input.categories !== undefined) payload.categories = input.categories.slice(0, FIELD_LIMITS.CATEGORIES_MAX);
    if (input.suggestedPrice !== undefined) {
      payload.suggestedPrice =
        input.suggestedPrice !== null && !Number.isNaN(input.suggestedPrice)
          ? Math.min(FIELD_LIMITS.PRICE_MAX, Math.max(0, Number(input.suggestedPrice)))
          : null;
    }
    if (input.currency !== undefined) payload.currency = input.currency.toUpperCase().slice(0, 3);
    if (input.retailer !== undefined) payload.retailer = clampStr(input.retailer, FIELD_LIMITS.RETAILER_MAX);
    if (input.branch !== undefined) payload.branch = clampStr(input.branch, FIELD_LIMITS.BRANCH_MAX);
    if (input.notes !== undefined) payload.notes = clampStr(input.notes, FIELD_LIMITS.DESCRIPTION_MAX);
    if (input.quantity !== undefined) {
      payload.quantity = Math.min(FIELD_LIMITS.QUANTITY_MAX, Math.max(FIELD_LIMITS.QUANTITY_MIN, Math.round(input.quantity || 1)));
    }
    if (input.isSharedGift !== undefined) payload.isSharedGift = input.isSharedGift;

    await updateDoc(doc(db, 'users', uid, 'gifts', giftId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteGift(uid: string, giftId: string): Promise<void> {
  requireCurrentAccount(uid);
  const path = `users/${uid}/gifts/${giftId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'gifts', giftId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function claimGiftToShoppingList(uid: string, giftId: string, allowDuplicate = false): Promise<string> {
  const shopId = makeId('shop');
  requireCurrentAccount(uid);
  const path = `users/${uid}/shoppingItems/${shopId}`;
  try {
    await runTransaction(db, async (transaction) => {
      const giftRef = doc(db, 'users', uid, 'gifts', giftId);
      const giftSnapshot = await transaction.get(giftRef);
      requireCurrentAccount(uid);
      if (!giftSnapshot.exists()) throw new Error('This gift is no longer available.');
      const gift = giftSnapshot.data() as GiftIdea;
      if (gift.isInbox || gift.archived || gift.recipientIds.length === 0) {
        throw new Error('Assign this gift to an active recipient before claiming it.');
      }
      if (gift.status !== 'idea' && !allowDuplicate) {
        throw new Error('This gift is already on the shopping list.');
      }
      const shopRef = doc(db, 'users', uid, 'shoppingItems', shopId);
      transaction.set(shopRef, {
        id: shopId,
        ownerId: uid,
        giftId,
        giftOwnerId: uid,
        name: gift.name,
        recipientIds: gift.recipientIds.slice(0, FIELD_LIMITS.RECIPIENTS_MAX),
        collectionIds: gift.collectionIds.slice(0, FIELD_LIMITS.COLLECTIONS_MAX),
        categories: gift.categories.slice(0, FIELD_LIMITS.CATEGORIES_MAX),
        quantity: gift.isSharedGift ? 1 : gift.quantity,
        isSharedGift: gift.isSharedGift,
        unitPrice: gift.suggestedPrice ?? null,
        personalContribution: null,
        currency: gift.currency,
        manualEquivalentPrice: null,
        retailer: gift.retailer ?? null,
        branch: gift.branch ?? null,
        url: gift.url ?? null,
        photoUrl: gift.photoUrl ?? null,
        notes: gift.notes ?? null,
        purchased: false,
        wrapped: false,
        isJointPurchase: false,
        sourceWishlistRemoved: false,
        allocations: [],
        archived: false,
        purchasedAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (gift.status === 'idea') {
        transaction.update(giftRef, {
          status: 'claimed',
          updatedAt: serverTimestamp(),
        });
      }
    });
    return shopId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export interface ShoppingItemInput {
  name: string;
  recipientIds: string[];
  collectionIds: string[];
  categories: string[];
  quantity: number;
  isSharedGift: boolean;
  unitPrice?: number | null;
  personalContribution?: number | null;
  currency: string;
  manualEquivalentPrice?: number | null;
  manualEquivalentCurrency?: string | null;
  retailer?: string | null;
  branch?: string | null;
  url?: string | null;
  notes?: string | null;
  isJointPurchase?: boolean;
}

export async function createShoppingItem(uid: string, input: ShoppingItemInput): Promise<string> {
  const shopId = makeId('shop');
  requireCurrentAccount(uid);
  const path = `users/${uid}/shoppingItems/${shopId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'shoppingItems', shopId), {
      id: shopId,
      ownerId: uid,
      giftId: null,
      giftOwnerId: null,
      name: input.name.trim().slice(0, FIELD_LIMITS.GIFT_NAME_MAX),
      recipientIds: input.recipientIds.slice(0, FIELD_LIMITS.RECIPIENTS_MAX),
      collectionIds: input.collectionIds.slice(0, FIELD_LIMITS.COLLECTIONS_MAX),
      categories: input.categories.slice(0, FIELD_LIMITS.CATEGORIES_MAX),
      quantity: input.isSharedGift ? 1 : Math.min(FIELD_LIMITS.QUANTITY_MAX, Math.max(FIELD_LIMITS.QUANTITY_MIN, Math.round(input.quantity || 1))),
      isSharedGift: input.isSharedGift,
      unitPrice: input.unitPrice ?? null,
      personalContribution: input.personalContribution ?? null,
      currency: input.currency.toUpperCase().slice(0, 3),
      manualEquivalentPrice: input.manualEquivalentPrice ?? null,
      manualEquivalentCurrency: input.manualEquivalentCurrency ?? null,
      retailer: clampStr(input.retailer, FIELD_LIMITS.RETAILER_MAX),
      branch: clampStr(input.branch, FIELD_LIMITS.BRANCH_MAX),
      url: clampStr(input.url, FIELD_LIMITS.URL_MAX),
      photoUrl: null,
      notes: clampStr(input.notes, FIELD_LIMITS.DESCRIPTION_MAX),
      purchased: false,
      wrapped: false,
      isJointPurchase: Boolean(input.isJointPurchase),
      sourceWishlistRemoved: false,
      allocations: [],
      archived: false,
      purchasedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return shopId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateShoppingItemOverrides(
  uid: string,
  itemId: string,
  updates: Partial<ShoppingItemInput>
): Promise<void> {
  requireCurrentAccount(uid);
  const path = `users/${uid}/shoppingItems/${itemId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) payload.name = updates.name.trim().slice(0, FIELD_LIMITS.GIFT_NAME_MAX);
    if (updates.recipientIds !== undefined) payload.recipientIds = updates.recipientIds.slice(0, FIELD_LIMITS.RECIPIENTS_MAX);
    if (updates.collectionIds !== undefined) payload.collectionIds = updates.collectionIds.slice(0, FIELD_LIMITS.COLLECTIONS_MAX);
    if (updates.categories !== undefined) payload.categories = updates.categories.slice(0, FIELD_LIMITS.CATEGORIES_MAX);
    if (updates.quantity !== undefined) {
      payload.quantity = Math.min(FIELD_LIMITS.QUANTITY_MAX, Math.max(FIELD_LIMITS.QUANTITY_MIN, Math.round(updates.quantity || 1)));
    }
    if (updates.isSharedGift !== undefined) payload.isSharedGift = updates.isSharedGift;
    if (updates.unitPrice !== undefined) {
      payload.unitPrice =
        updates.unitPrice !== null && !Number.isNaN(updates.unitPrice)
          ? Math.min(FIELD_LIMITS.PRICE_MAX, Math.max(0, Number(updates.unitPrice)))
          : null;
    }
    if (updates.personalContribution !== undefined) {
      payload.personalContribution =
        updates.personalContribution !== null && !Number.isNaN(updates.personalContribution)
          ? Math.min(FIELD_LIMITS.PRICE_MAX, Math.max(0, Number(updates.personalContribution)))
          : null;
    }
    if (updates.currency !== undefined) payload.currency = updates.currency.toUpperCase().slice(0, 3);
    if (updates.manualEquivalentPrice !== undefined) payload.manualEquivalentPrice = updates.manualEquivalentPrice;
    if (updates.manualEquivalentCurrency !== undefined) payload.manualEquivalentCurrency = updates.manualEquivalentCurrency;
    if (updates.retailer !== undefined) payload.retailer = clampStr(updates.retailer, FIELD_LIMITS.RETAILER_MAX);
    if (updates.branch !== undefined) payload.branch = clampStr(updates.branch, FIELD_LIMITS.BRANCH_MAX);
    if (updates.url !== undefined) payload.url = clampStr(updates.url, FIELD_LIMITS.URL_MAX);
    if (updates.notes !== undefined) payload.notes = clampStr(updates.notes, FIELD_LIMITS.DESCRIPTION_MAX);
    if (updates.isJointPurchase !== undefined) payload.isJointPurchase = updates.isJointPurchase;

    await updateDoc(doc(db, 'users', uid, 'shoppingItems', itemId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

async function readLinkedGift(
  transaction: Transaction,
  uid: string,
  item: ShoppingItem
) {
  if (!item.giftId || item.giftOwnerId !== uid) return null;
  const snapshot = await transaction.get(doc(db, 'users', uid, 'gifts', item.giftId));
  return snapshot.exists() ? snapshot.ref : null;
}

async function readOtherClaims(
  transaction: Transaction,
  uid: string,
  item: ShoppingItem,
  candidateItemIds: string[]
): Promise<ShoppingItem[]> {
  const otherClaims = await Promise.all(candidateItemIds
    .filter((id) => id !== item.id)
    .map((id) => transaction.get(doc(db, 'users', uid, 'shoppingItems', id))));
  return otherClaims.flatMap((entry) => {
    const row = entry.data() as ShoppingItem | undefined;
    return row && !row.archived && row.giftId === item.giftId && row.giftOwnerId === uid ? [row] : [];
  });
}

export async function toggleShoppingPurchased(
  uid: string,
  itemId: string,
  purchased: boolean,
  candidateItemIds: string[]
): Promise<void> {
  requireCurrentAccount(uid);
  const itemRef = doc(db, 'users', uid, 'shoppingItems', itemId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(itemRef);
    if (!snapshot.exists()) throw new Error('This shopping item is no longer available.');
    const item = snapshot.data() as ShoppingItem;
    const giftRef = await readLinkedGift(transaction, uid, item);
    const otherClaims = giftRef && !purchased ? await readOtherClaims(transaction, uid, item, candidateItemIds) : [];
    requireCurrentAccount(uid);
    transaction.update(itemRef, {
      purchased,
      purchasedAt: purchased ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
    if (giftRef) {
      transaction.update(giftRef, {
        status: purchased || otherClaims.some((row) => row.purchased) ? 'purchased' : 'claimed',
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function toggleShoppingWrapped(uid: string, itemId: string, wrapped: boolean): Promise<void> {
  requireCurrentAccount(uid);
  await updateDoc(doc(db, 'users', uid, 'shoppingItems', itemId), {
    wrapped,
    updatedAt: serverTimestamp(),
  });
}

export async function releaseShoppingClaim(
  uid: string,
  itemId: string,
  candidateItemIds: string[]
): Promise<void> {
  requireCurrentAccount(uid);
  const itemRef = doc(db, 'users', uid, 'shoppingItems', itemId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(itemRef);
    if (!snapshot.exists()) return;
    const item = snapshot.data() as ShoppingItem;
    if (item.purchased) throw new Error('Uncheck purchased before removing this item.');
    const giftRef = await readLinkedGift(transaction, uid, item);
    const remaining = giftRef ? await readOtherClaims(transaction, uid, item, candidateItemIds) : [];
    requireCurrentAccount(uid);
    transaction.delete(itemRef);
    if (giftRef) {
      transaction.update(giftRef, {
        status: remaining.some((row) => row.purchased) ? 'purchased' : remaining.length ? 'claimed' : 'idea',
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function seedSampleFamilyData(uid: string, preferredCurrency = 'NZD'): Promise<void> {
  requireCurrentAccount(uid);
  const path = `users/${uid}/seed`;
  try {
    const batch = writeBatch(db);
    const mumId = makeId('person');
    const alexId = makeId('person');
    const lauraId = makeId('person');
    const leoId = makeId('person');
    const arthurId = makeId('person');

    const xmasId = makeId('col');
    const mumBdayId = makeId('col');

    const now = serverTimestamp();

    const people: Array<Omit<PersonProfile, 'createdAt' | 'updatedAt'> & { createdAt: unknown; updatedAt: unknown }> = [
      {
        id: mumId,
        ownerId: uid,
        name: 'Margaret (Mum)',
        profileType: 'registered',
        relationship: 'Mother',
        birthday: '1958-02-14',
        avatarColor: '#9B2D3D',
        referenceInfo: {
          interests: 'Mediterranean cooking, botanical gardening, pottery',
          sizes: 'Medium knitwear, EU 39 shoes',
          preferences: 'Prefers practical kitchenware and warm linen',
          existingPossessions: 'Already owns a KitchenAid mixer and cast iron dutch oven',
        },
        privateNotes: 'Hinted that her old olive wood salad servers cracked last summer.',
        onRadar: true,
        archived: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: alexId,
        ownerId: uid,
        name: 'Alex',
        profileType: 'registered',
        relationship: 'Partner',
        birthday: '1991-08-22',
        avatarColor: '#1F4D3B',
        referenceInfo: {
          interests: 'Specialty coffee, trail running, jazz vinyl',
          sizes: 'Large tees, US 10.5 runners',
          preferences: 'Understated forest or charcoal tones, no logos',
        },
        privateNotes: 'Looking into a manual espresso grinder upgrade.',
        onRadar: true,
        archived: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: lauraId,
        ownerId: uid,
        name: 'Laura',
        profileType: 'placeholder',
        email: 'laura.example@example.org',
        relationship: 'Sister',
        birthday: '1994-12-19',
        avatarColor: '#8C6A2E',
        referenceInfo: {
          interests: 'Board games, merino scarves, ceramic mugs',
          preferences: 'Cosy textures and earthy greens',
        },
        privateNotes: 'Placeholder profile — invite once she decides to join.',
        onRadar: true,
        archived: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: leoId,
        ownerId: uid,
        name: 'Leo',
        profileType: 'dependant',
        relationship: 'Nephew (Age 7)',
        birthday: '2019-04-05',
        avatarColor: '#3B596A',
        associatedAdultIds: [uid],
        referenceInfo: {
          interests: 'Dinosaurs, space books, collaborative board games',
          sizes: 'Kids size 8',
        },
        privateNotes: 'Managed dependant profile — check with Laura before noisy toys.',
        onRadar: true,
        archived: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: arthurId,
        ownerId: uid,
        name: 'Arthur (Grandad)',
        profileType: 'placeholder',
        relationship: 'Grandfather',
        birthday: '1945-06-11',
        avatarColor: '#6E4E5E',
        referenceInfo: {
          interests: 'Crosswords, birdwatching, dark chocolate',
        },
        privateNotes: 'Keep stocking filler ideas handy for winter visits.',
        onRadar: true,
        archived: false,
        createdAt: now,
        updatedAt: now,
      },
    ];

    for (const p of people) {
      batch.set(doc(db, 'users', uid, 'people', p.id), p);
    }

    batch.set(doc(db, 'users', uid, 'collections', xmasId), {
      id: xmasId,
      ownerId: uid,
      name: 'Christmas 2026',
      type: 'christmas',
      eventDate: '2026-12-25',
      isRecurring: true,
      archived: false,
      personIds: [mumId, alexId, lauraId, leoId, arthurId],
      notes: 'Main family Christmas gift exchange & stocking fillers.',
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'users', uid, 'collections', mumBdayId), {
      id: mumBdayId,
      ownerId: uid,
      name: "Mum's Birthday",
      type: 'birthday',
      eventDate: '2027-02-14',
      isRecurring: true,
      archived: false,
      personIds: [mumId],
      notes: 'Family dinner + thoughtful keepsake.',
      createdAt: now,
      updatedAt: now,
    });

    const g1Id = makeId('gift');
    const g2Id = makeId('gift');
    const g3Id = makeId('gift');
    const g4Id = makeId('gift');
    const inboxGiftId = makeId('gift');

    batch.set(doc(db, 'users', uid, 'gifts', g1Id), {
      id: g1Id,
      ownerId: uid,
      createdByUid: uid,
      name: 'Mediterranean Table Cookbook',
      description: 'Hardcover edition with seasonal olive-oil and herb recipes.',
      isInbox: false,
      recipientIds: [mumId],
      recipientUserIds: [],
      collectionIds: [xmasId],
      categories: ['Books & stationery'],
      suggestedPrice: 45,
      currency: preferredCurrency,
      retailer: 'Unity Books',
      branch: 'Wellington',
      notes: 'Ask for gift receipt just in case.',
      quantity: 1,
      isSharedGift: false,
      status: 'purchased',
      visibility: 'private',
      isWishlistItem: false,
      archived: false,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'users', uid, 'gifts', g2Id), {
      id: g2Id,
      ownerId: uid,
      createdByUid: uid,
      name: 'Compact Espresso Grinder',
      description: 'Stepless burr grinder in matte black.',
      isInbox: false,
      recipientIds: [alexId],
      recipientUserIds: [],
      collectionIds: [xmasId],
      categories: ['Home & kitchen'],
      suggestedPrice: 400,
      currency: preferredCurrency,
      retailer: 'Coffee Supreme',
      notes: 'Suggestion was $400 — watch for seasonal bundle pricing.',
      quantity: 1,
      isSharedGift: false,
      status: 'claimed',
      visibility: 'private',
      isWishlistItem: false,
      archived: false,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'users', uid, 'gifts', g3Id), {
      id: g3Id,
      ownerId: uid,
      createdByUid: uid,
      name: 'Forest Trail Wool Scarf',
      description: 'Soft brushed merino wool scarf in deep pine green.',
      isInbox: false,
      recipientIds: [lauraId],
      recipientUserIds: [],
      collectionIds: [xmasId],
      categories: ['Clothing & accessories'],
      suggestedPrice: 79,
      currency: preferredCurrency,
      retailer: 'Untouched World',
      quantity: 1,
      isSharedGift: false,
      status: 'idea',
      visibility: 'private',
      isWishlistItem: false,
      archived: false,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'users', uid, 'gifts', g4Id), {
      id: g4Id,
      ownerId: uid,
      createdByUid: uid,
      name: 'Cascadia Family Board Game',
      description: 'One shared tile-laying board game for Laura & Leo to play together.',
      isInbox: false,
      recipientIds: [lauraId, leoId],
      recipientUserIds: [],
      collectionIds: [xmasId],
      categories: ['Toys & games'],
      suggestedPrice: 60,
      currency: preferredCurrency,
      retailer: 'Vagabond Games',
      quantity: 1,
      isSharedGift: true,
      status: 'claimed',
      visibility: 'private',
      isWishlistItem: false,
      archived: false,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'users', uid, 'gifts', inboxGiftId), {
      id: inboxGiftId,
      ownerId: uid,
      createdByUid: uid,
      name: 'Hand-thrown Ceramic Pour-Over Dripper',
      description: 'Saw a stoneware speckled dripper that would suit someone who loves slow coffee.',
      isInbox: true,
      recipientIds: [],
      recipientUserIds: [],
      collectionIds: [],
      categories: ['Home & kitchen', 'Handmade'],
      suggestedPrice: 54,
      currency: preferredCurrency,
      retailer: 'Harbourside Saturday Market (Pottery Stall)',
      notes: 'Captured in Ideas Inbox — decide later whether for Alex or Mum.',
      quantity: 1,
      isSharedGift: false,
      status: 'idea',
      visibility: 'private',
      isWishlistItem: false,
      archived: false,
      createdAt: now,
      updatedAt: now,
    });

    // Claimed shopping items (demonstrating independent personal price override & shared gift math)
    const s1Id = makeId('shop');
    const s2Id = makeId('shop');
    const s3Id = makeId('shop');

    batch.set(doc(db, 'users', uid, 'shoppingItems', s1Id), {
      id: s1Id,
      ownerId: uid,
      giftId: g1Id,
      giftOwnerId: uid,
      name: 'Mediterranean Table Cookbook',
      recipientIds: [mumId],
      collectionIds: [xmasId],
      categories: ['Books & stationery'],
      quantity: 1,
      isSharedGift: false,
      unitPrice: 45,
      personalContribution: null,
      currency: preferredCurrency,
      retailer: 'Unity Books',
      branch: 'Wellington',
      purchased: true,
      wrapped: true,
      isJointPurchase: false,
      sourceWishlistRemoved: false,
      allocations: [],
      archived: false,
      purchasedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'users', uid, 'shoppingItems', s2Id), {
      id: s2Id,
      ownerId: uid,
      giftId: g2Id,
      giftOwnerId: uid,
      name: 'Compact Espresso Grinder',
      recipientIds: [alexId],
      collectionIds: [xmasId],
      categories: ['Home & kitchen'],
      quantity: 1,
      isSharedGift: false,
      // Personal override: $350 while original gift suggestion stays $400
      unitPrice: 350,
      personalContribution: null,
      currency: preferredCurrency,
      retailer: 'Mojo Roastery Online',
      notes: 'Found on member sale for $350 (suggestion stays $400).',
      purchased: false,
      wrapped: false,
      isJointPurchase: false,
      sourceWishlistRemoved: false,
      allocations: [],
      archived: false,
      purchasedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'users', uid, 'shoppingItems', s3Id), {
      id: s3Id,
      ownerId: uid,
      giftId: g4Id,
      giftOwnerId: uid,
      name: 'Cascadia Family Board Game',
      recipientIds: [lauraId, leoId],
      collectionIds: [xmasId],
      categories: ['Toys & games'],
      quantity: 1,
      isSharedGift: true,
      unitPrice: 60,
      personalContribution: null,
      currency: preferredCurrency,
      retailer: 'Vagabond Games',
      notes: '1 shared gift for Laura & Leo ($60 total, not $120).',
      purchased: false,
      wrapped: false,
      isJointPurchase: false,
      sourceWishlistRemoved: false,
      allocations: [],
      archived: false,
      purchasedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export type { Timestamp };

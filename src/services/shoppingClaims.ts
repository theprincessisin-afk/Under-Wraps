import {
  collection, doc, getDocsFromServer, query, runTransaction, serverTimestamp, where, type Firestore,
} from 'firebase/firestore';
import { FIELD_LIMITS, makeId, type GiftIdea, type ShoppingItem } from '../types/domain';

export async function claimPersonalGift(
  db: Firestore, uid: string, giftId: string, allowDuplicate: boolean, checkAccount: () => void,
): Promise<string> {
  const shopId = makeId('shop');
  const giftRef = doc(db, 'users', uid, 'gifts', giftId);
  const shopRef = doc(db, 'users', uid, 'shoppingItems', shopId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(giftRef);
    checkAccount();
    if (!snapshot.exists()) throw new Error('This gift is no longer available.');
    const gift = snapshot.data() as GiftIdea;
    if (gift.isInbox || gift.archived || gift.recipientIds.length === 0) {
      throw new Error('Assign this gift to an active recipient before claiming it.');
    }

    if (!allowDuplicate) {
      // The Web SDK cannot query in a transaction. The gift read above and write
      // below fence the server query against concurrent claim-set changes.
      const claims = await getDocsFromServer(query(
        collection(db, 'users', uid, 'shoppingItems'), where('giftId', '==', giftId)
      ));
      if (claims.docs.some((row) => !row.data().archived && row.data().giftOwnerId === uid)) {
        throw new Error('This gift is already on the shopping list.');
      }
    }

    checkAccount();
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
    transaction.update(giftRef, { updatedAt: serverTimestamp() });
  });
  return shopId;
}

export async function setPersonalPurchase(
  db: Firestore, uid: string, itemId: string, purchased: boolean, checkAccount: () => void,
): Promise<void> {
  const itemRef = doc(db, 'users', uid, 'shoppingItems', itemId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(itemRef);
    checkAccount();
    if (!snapshot.exists()) throw new Error('This shopping item is no longer available.');
    if (snapshot.data().purchased === purchased) return;
    transaction.update(itemRef, {
      purchased,
      purchasedAt: purchased ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function releasePersonalClaim(
  db: Firestore, uid: string, itemId: string, checkAccount: () => void,
): Promise<void> {
  const itemRef = doc(db, 'users', uid, 'shoppingItems', itemId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(itemRef);
    checkAccount();
    if (!snapshot.exists()) return;
    const item = snapshot.data() as ShoppingItem;
    if (item.purchased) throw new Error('Uncheck purchased before removing this item.');
    const gift = item.giftId && item.giftOwnerId === uid
      ? await transaction.get(doc(db, 'users', uid, 'gifts', item.giftId))
      : null;
    checkAccount();
    transaction.delete(itemRef);
    if (gift?.exists()) transaction.update(gift.ref, { updatedAt: serverTimestamp() });
  });
}

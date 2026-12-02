/**
 * Under Wraps — Security Rules Verification & Dirty Dozen Payload Fixtures
 * Documents expected PERMISSION_DENIED vs ALLOW assertions for Phase 0 TDD.
 */

export interface RulesAssertionCase {
  id: string;
  title: string;
  actorUid: string | null;
  actorEmailVerified: boolean;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'ALLOW' | 'PERMISSION_DENIED';
  reason: string;
}

export const DIRTY_DOZEN_CASES: RulesAssertionCase[] = [
  {
    id: 'DD-01',
    title: 'Unauthenticated read of personal gifts',
    actorUid: null,
    actorEmailVerified: false,
    operation: 'get',
    path: '/users/alice/gifts/gift1',
    expected: 'PERMISSION_DENIED',
    reason: 'request.auth == null blocked by Master Gate',
  },
  {
    id: 'DD-02',
    title: 'Cross-user read of private shopping list',
    actorUid: 'bob',
    actorEmailVerified: true,
    operation: 'get',
    path: '/users/alice/shoppingItems/item1',
    expected: 'PERMISSION_DENIED',
    reason: 'isOwner(userId) fails for bob on alice subtree',
  },
  {
    id: 'DD-03',
    title: 'Identity spoofing ownerId on gift creation',
    actorUid: 'bob',
    actorEmailVerified: true,
    operation: 'create',
    path: '/users/bob/gifts/gift1',
    payload: { id: 'gift1', ownerId: 'alice', createdByUid: 'bob', name: 'Scarf' },
    expected: 'PERMISSION_DENIED',
    reason: 'isValidGiftIdea requires ownerId == userId == request.auth.uid',
  },
  {
    id: 'DD-04',
    title: 'Shadow / ghost field injection on person profile',
    actorUid: 'alice',
    actorEmailVerified: true,
    operation: 'create',
    path: '/users/alice/people/person1',
    payload: { id: 'person1', ownerId: 'alice', name: 'Mum', profileType: 'placeholder', isAdmin: true },
    expected: 'PERMISSION_DENIED',
    reason: 'hasOnly() rejects undeclared ghost field isAdmin',
  },
  {
    id: 'DD-05',
    title: 'Unverified email user attempting write',
    actorUid: 'alice',
    actorEmailVerified: false,
    operation: 'create',
    path: '/users/alice/gifts/gift1',
    payload: { id: 'gift1', ownerId: 'alice', name: 'Book' },
    expected: 'PERMISSION_DENIED',
    reason: 'isVerifiedUser() requires request.auth.token.email_verified == true',
  },
  {
    id: 'DD-06',
    title: 'Intended recipient attempting to read surprise gift in circle',
    actorUid: 'bob',
    actorEmailVerified: true,
    operation: 'get',
    path: '/circles/circle_bob/sharedGifts/gift_for_bob',
    expected: 'PERMISSION_DENIED',
    reason: 'resource.data.subjectUserId != request.auth.uid rejects bob',
  },
  {
    id: 'DD-07',
    title: 'Intended recipient attempting to list circle sharedGifts',
    actorUid: 'bob',
    actorEmailVerified: true,
    operation: 'list',
    path: '/circles/circle_bob/sharedGifts',
    expected: 'PERMISSION_DENIED',
    reason: 'list rule evaluates resource.data.subjectUserId and recipientUserIds',
  },
  {
    id: 'DD-08',
    title: 'Registration invitation attempting to grant board access',
    actorUid: 'alice',
    actorEmailVerified: true,
    operation: 'create',
    path: '/invitations/inv1',
    payload: {
      id: 'inv1',
      inviterId: 'alice',
      inviterName: 'Alice',
      inviteType: 'register',
      grantsBoardAccess: true,
      status: 'pending',
    },
    expected: 'PERMISSION_DENIED',
    reason: 'isValidInvitation requires grantsBoardAccess == false when inviteType == register',
  },
  {
    id: 'DD-09',
    title: 'Client-forged createdAt timestamp instead of serverTimestamp',
    actorUid: 'alice',
    actorEmailVerified: true,
    operation: 'create',
    path: '/users/alice/collections/col1',
    payload: { id: 'col1', ownerId: 'alice', name: 'Christmas', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
    reason: 'incoming().createdAt == request.time enforces server timestamp',
  },
  {
    id: 'DD-10',
    title: 'ID poisoning with invalid characters',
    actorUid: 'alice',
    actorEmailVerified: true,
    operation: 'create',
    path: '/users/alice/people/bad$id',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidId enforces ^[a-zA-Z0-9_\\-]+$ and <= 128 chars',
  },
  {
    id: 'DD-11',
    title: 'Private Ideas inbox gift created without store/source',
    actorUid: 'alice',
    actorEmailVerified: true,
    operation: 'create',
    path: '/users/alice/gifts/inbox1',
    payload: { id: 'inbox1', ownerId: 'alice', isInbox: true, recipientIds: [], retailer: '' },
    expected: 'PERMISSION_DENIED',
    reason: 'isValidGiftIdea requires non-empty retailer when isInbox == true',
  },
  {
    id: 'DD-12',
    title: 'Purchased shopping item deletion attempt',
    actorUid: 'alice',
    actorEmailVerified: true,
    operation: 'delete',
    path: '/users/alice/shoppingItems/purchased_item',
    expected: 'PERMISSION_DENIED',
    reason: 'delete rule protects existing purchases (existing().purchased == false)',
  },
];

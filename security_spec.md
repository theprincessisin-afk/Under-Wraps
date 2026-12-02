# Under Wraps — Security Specification (Phase 0)

## 1. Data Invariants
1. **Default Deny**: Every document path not explicitly matched is denied for all reads and writes.
2. **Verified Identity**: All authenticated mutations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Owner Isolation for Personal Radar & Shopping**: `/users/{userId}` and all subcollections (`people`, `collections`, `gifts`, `shoppingItems`, `budgets`, `wishlists`, `notifications`) are readable and writable strictly by `request.auth.uid == userId`. No blanket reads or cross-user `list` queries exist.
4. **Surprise Protection (Recipient Exclusion)**: In `/circles/{circleId}` and subcollections (`sharedGifts`, `discussions`), any user whose `request.auth.uid` matches `subjectUserId` or appears in `recipientUserIds` is strictly denied read and write access at the database rule level.
5. **Private Financial & Shopping Override Isolation**: Personal prices, contributions, retailer overrides, link overrides, wrapped flags, and budgets live strictly under `/users/{userId}/shoppingItems` and `/users/{userId}/budgets`, preventing collaborators or joint purchasers from reading another purchaser's financial details.
6. **Invitation Safety**: An invitation with `inviteType == 'register'` MUST have `grantsBoardAccess == false`. Accepting an invitation does not grant access to any gift board.
7. **Temporal & Structural Integrity**: Document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), `createdAt` equals `request.time` on creation and is immutable, `updatedAt` equals `request.time` on updates, and shadow/ghost fields are blocked via `hasOnly()`.

## 2. "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: Anonymous request reading `/users/alice/gifts/gift1`.
2. **Cross-User Shopping List Read**: Authenticated `bob` reading `/users/alice/shoppingItems/item1`.
3. **Identity Spoofing on Create**: `bob` creating `/users/bob/gifts/g1` with `ownerId: "alice"`.
4. **Ghost Field / Shadow Write**: `alice` creating `/users/alice/people/p1` with extra `isAdmin: true` field.
5. **Unverified Email Mutation**: User with `email_verified: false` creating `/users/user1/gifts/g1`.
6. **Recipient Surprise Leak**: Intended recipient `bob` (`uid == subjectUserId`) reading `/circles/c1/sharedGifts/sg1`.
7. **Recipient List Scraping**: `bob` querying `/circles/c1/sharedGifts` where `bob` is in `recipientUserIds`.
8. **Registration Invitation Privilege Escalation**: Creating `/invitations/inv1` with `inviteType: "register"` and `grantsBoardAccess: true`.
9. **Client Timestamp Forgery**: Creating `/users/alice/gifts/g1` with a backdated `createdAt` instead of `serverTimestamp()`.
10. **ID Poisoning**: Creating `/users/alice/people/bad$id..slash` with invalid path characters or >128 chars.
11. **Inbox Source Bypass**: Creating an unassigned inbox gift (`isInbox: true`) with an empty `retailer` string.
12. **Immutable Owner Tampering**: Updating `/users/alice/shoppingItems/s1` to change `ownerId` or `createdAt`.

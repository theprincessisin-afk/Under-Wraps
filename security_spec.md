# Under Wraps security specification

## Personal boundary and shopping consistency

Unmatched paths deny all access. Firebase Auth supplies identity. Personal subcollections authorize from the authenticated UID in the path, so an owner can query directly and order by fields. An editable record's owner, auth-linked IDs, creator and timestamps are never authority for reading a different account. Writes require the verified email claim, validate fields and enforce their allowed transitions. Private contribution, price, allocation, budget, shopping and preference fields stay under `/users/{uid}`.

Personal purchase status comes from whether any active linked shopping row is purchased, claimed, or absent. The stored gift status is retained as a legacy field. The official Web SDK client fences the ordinary claim's server query with a transaction on the gift document. Creating a linked row, deleting one with a live parent, or changing its archive state requires the gift's update in the same commit. Concurrent official clients cannot create two ordinary claims. Explicit repeats are allowed. The owner could deliberately create multiple rows with a custom client since the database cannot inspect a transactional query's intent. Rows still produce a consistent displayed status.

## Circle identities

All content is governed by the circle's active state and a current membership document. A registered subject is validated against an existing canonical account at creation and remains immutable. A circle can instead anchor its subject to the creator's private person record. After a verified registration invitation binds that placeholder to a UID, the rules exclude the linked account dynamically, including if it already had a membership. Clients cannot delete linked records. If an unlinked referenced private record disappears, circle content fails closed.

Additional recipients are exact, distinct and case-sensitive registered UIDs, validated at publication. The direct subject is independently excluded. An author cannot add any explicit recipient or the stored subject to the gift's audience, remove recipient exclusions in an update, or change authorship. Placeholder and dependant labels never confer permissions. Guarding against an authorized author intentionally entering the wrong recipient or copying known secrets is outside the confidentiality the system can provide.

Circle creation, discovery and membership are separate. Each account has a private discovery list in `circleLinks/{uid}/entries`. These links contain only an opaque circle ID and never grant access. A verified invitation matches the Auth token email exactly. Accepting a circle invitation atomically creates that user's collaborator role using the origin invitation in the same commit. A verified recipient can accept a registration invite and update only the permitted linkage fields of its designated private placeholder in the same commit. The write grants no read access or circle membership. Access requests with an opaque circle code remain visible only to the requester or circle owner. Approval and guardian moderation require the actual creator relationship. Guardian role changes cannot promote a collaborator to creator.

## Queryable gifts and private discussions

Household ideas use sorted recipient UID boundaries and strict range queries over the gaps. The rules validate each boundary against the immutable exclusions. Every read still checks the live circle and current membership.

| Path | Query or access |
| --- | --- |
| `circles/{circleId}/sharedIdeas` | Query one adjacent UID gap at a time with `audienceMode == circle`. For historical fixed-audience records, query `viewerUids array-contains auth.uid`. A fixed audience stays intact until an author explicitly opts in to household access. |
| `sharedIdeas/{giftId}/comments` | Query `giftCreatedAt == parent.createdAt` and `moderatedRemoved == false`. The fixed parent path supplies the authorization for the entire query. Moderated rows are hidden from clients and cannot be restored via client writes. |
| `sharedIdeas/{giftId}/coordination/state` | Read under the same gift access check. A transaction claims the one coordination record. Participants in a joint purchase may add or remove only their own UID. No amount, private shopping record or payment information can be stored here. |
| `wishlistShares/{owner}/viewers/{viewer}/items` | Only the two parties can query. Private wishlists remain owner-only. Copies contain explicitly selected details and no claim fields. The owner publishes a copy with matching viewer metadata on the private source, and the app removes tracked copies when deleting the original. |
| Legacy `sharedGifts` and flat discussions | Unrestricted legacy gifts and general comments can be queried using the existing filters. Known-document reads enforce additional exclusions and, for linked comments, their parent generation. Their content is not automatically promoted to the new model. |

Generation binding prevents a new gift at a reused ID from exposing comments or coordination belonging to the old gift. Newly approved members can query existing household ideas immediately. Legacy widening must keep the exact original recipient set. An expired audience entry or leftover discovery link never overrides live membership. The app watches the selected circle's membership and clears its screens when the server removes access. The server cannot revoke bytes an authorized client previously received.

## People First boundaries

Self adoption can only bind the caller's UID in their own workspace. A separate mutual connection must start with an opaque expiring token, a verified claimant and issuer confirmation. Only the selected profiles' link fields can change in the acceptance batch. Its reciprocal edges are private. Private emails do not form an account directory.

Group joins require a recent link and owner approval. Viewer starts as the default, editors can change values already published for an unlinked dependant, and only owners can alter member roles. Group projections contain a field allowlist and omit withheld fields entirely. Loss of group membership closes future profile reads. Linking a dependant to an account closes earlier proxy publication. Family rules do not grant any access to plans, claims, discussions or finances.

Reconciliation keeps the original record and its resolved UID to preserve old surprise exclusions. Published idea descriptions, links and suggested prices are editable by authorized collaborators. A present coordination record prevents deletion, even by the author.

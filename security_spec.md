# Under Wraps security specification

## Personal data

Firestore denies unmatched paths by default. The verified email claim is required for writes. The authenticated UID must match the account segment of every personal document path. A query under `/users/{uid}/people`, `collections`, `gifts`, `shoppingItems`, `budgets`, `wishlists`, or `notifications` uses that same path boundary and may order by a field without filtering on a document-supplied owner. Account collection and broad collection-group reads are denied.

Document IDs, ownership and creation timestamps are checked on writes. Updates use an allowlist of affected fields and server timestamps. Private shopping links may identify a gift owned by that account. Private profile labels and relationship metadata never grant access. Only recognized fields and types are accepted in editable maps. Bounded reference and category lists validate every entry and reserve the pipe character as a separator. Shopping price overrides, contributions, flags and budgets stay inside the owner's account.

## Circles and discussions

A circle's subject is set by its parent document and cannot be changed by clients. Circle content requires a current membership document and an active circle. A user who is the circle's subject cannot read its content even if a legacy membership exists. Only the recorded creator can grant or revoke roles. A collaborator can leave by deleting their own membership. The creator can manage the roster and restore their own creator membership. Archived circles block content access and new memberships.

A shared gift also excludes the document's subject and any UID in its immutable recipient list. An authorized author sets additional gift recipients when creating the gift. The parent circle defines the primary subject, so the author cannot override that exclusion. Gift authorship, gift scope and recipient exclusions cannot be reassigned through updates. Existing member arrays are metadata and have no permission-granting effect. Invitation acceptance never creates a membership.

General discussions follow the circle boundary. Gift-linked comments additionally depend on the current visibility of the linked gift in that circle and match its immutable `createdAt` through `giftCreatedAt`. Deleting a gift, or later reusing its ID, does not expose old comments. The creator or an adult guardian with current content access can moderate. Removed comments cannot be fetched, listed, edited or restored by clients.

## Query contracts

| Collection | Client query contract |
| --- | --- |
| Personal subcollections | Query the collection under the authenticated UID. |
| Shared gifts | An active, non-subject member can query with both `subjectUserId == circle.subjectUserId` and `recipientUserIds == []`. Use `get` with a known ID for gifts that specify excluded users. |
| General discussions | Query with `subjectUserId == circle.subjectUserId`, `giftId == null` and `moderatedRemoved == false`. Store an explicit null gift ID on general comments intended for listing. |
| Gift-linked discussions | Use a known comment ID with `get`. Broad lists cannot prove that every parent gift is visible to the caller. |
| Invitations | Query by actual inviter UID or by the verified email claim as invitee. Registration invitations cannot grant board access. Only a circle creator can issue a circle invitation. |

For circles without a registered subject, new shared documents record a null `subjectUserId`. Firestore rules evaluate possible query results rather than filtering inaccessible documents. Broad discovery for recipient-filtered gifts and gift-linked comments requires further data model work.

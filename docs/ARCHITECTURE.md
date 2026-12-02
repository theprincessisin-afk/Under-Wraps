# Architecture

Under Wraps is a static React and Vite PWA using Firebase Auth and the Firestore database ID in `firebase-applet-config.json`. It uses no application server, proxy, Cloud Function or paid extraction API. Firebase Auth supplies the current verified account.

| Area | Data and boundary |
| --- | --- |
| Personal workspace | Profile, people, gifts, shopping, events, budgets and wishlists live under `users/{uid}`. `AppContext` clears private state and listeners on account change and waits for server-confirmed snapshots. Private global search indexes those local snapshots in memory. |
| Invites and access | `invitations/{id}` is readable by sender or verified invitee. The invite link carries only its opaque ID. Acceptance can atomically add current membership or bind the designated placeholder. `circleLinks/{uid}/entries` indexes discoverable circles without granting access. A creator sees access requests with verified email. |
| Circle history | Household ideas store sorted, exact recipient boundaries. Empty positions are padded above the permitted UID alphabet. One strict range query per gap returns only eligible documents. Rules validate every boundary against immutable recipient UIDs and then separately check live membership and the primary subject. Nine composite indexes support the queries. Existing fixed audiences remain unchanged unless their author opts in. |
| Discussion and coordination | Comments and claim state are children of an authorized gift and bind its creation timestamp. Moderation and revocation stop future reads. Selected idea listeners refresh comments and coordination. The singleton coordination document serializes claim transitions. |
| Private shopping | A shopping row owns the amount, recipient allocation, wrapping and purchase state. A personal idea's status is a projection of its shopping rows. The ordinary-claim query is fenced by a parent transaction, and rules require linked shopping membership changes to update that parent. |
| Wishlist copies | A wishlist stays private. Selected copies live under a particular viewer account. A share link carries the owner's ID to locate the copy path. It is never a bearer grant. Removing a share deletes its copy and updates open authorized views. |
| Product capture | The browser reads JSON-LD and Open Graph directly from readable public retailer pages. The parser is loaded on demand. A bounded request omits credentials and referrers, and it does not execute merchant JavaScript. A failed lookup still allows the original URL to be saved. |

A circle view uses up to nine household-audience queries plus one legacy query, on demand. Firestore can bill a minimum read per query and additional rule-dependent reads. Avoid polling those queries and verify actual Spark usage before release. No current browser can erase information an authorized collaborator already received or copied.

## People First additions

Verified sign-in initializes the reserved Myself document idempotently. Self adoption and aliases preserve identity and historical paths. Mutually confirmed connections create reciprocal owner-readable edges in the same write as the approved link fields on the selected profiles.

Families have their own membership role and separate published profile projections. Owner-controlled disclosure chooses individual fields. Reading a family record never authorizes a surprise plan. Group membership and publisher eligibility are checked on every projection read.

A recipient-specific idea can atomically create a private companion and a shared planning copy. Shared claim coordination stays on the original circle boundary. The private pointer opens that plan and is not itself a grant or secondary claim.

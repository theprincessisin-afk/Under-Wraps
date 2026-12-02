# Under Wraps

Under Wraps is a private gift planner built with React, Vite and Firebase. It uses the existing Google sign-in provider and the Firestore database named in `firebase-applet-config.json`.

## Development

Use Node.js 24 and Bun.

```sh
bun install --frozen-lockfile
bun run dev
```

Vite listens on port 3000. By default the application uses the checked-in Firebase project and requires a Google Auth authorized origin. Use the isolated emulators for development and synthetic data.

## What you can do

| Area | Workflow |
| --- | --- |
| People | Create registered, placeholder and dependant profiles. Keep birthdays, sizes, preferences and notes private. Send a registration invitation and link an accepted account to a placeholder. |
| Sharing | Create a surprise circle for a radar person or a registered account. Invite a Google email or give someone the circle code so they can request access. Review requests, manage members and grant guardian moderation. Share recipient reference details explicitly. |
| Shared ideas | Publish an idea for one or more excluded recipients. Members can discuss visible gifts, claim one, start a joint purchase, or join an existing joint purchase. Each shopper records their own contribution in their private shopping list. |
| Wishlists | Create private wishlist items. Share individual items with selected account IDs, revoke the copies, and view items somebody shared directly with you. Gift claims, spending and shopping changes never flow back into the owner's wishlist. |
| Shopping | Track purchases and wrapping, adjust personal contributions and prices, and set event, person or group budgets. Allocate known amounts across recipients without counting a shared gift multiple times. |
| Events | View upcoming annual events and birthdays. Reuse an event for its next occurrence, optionally carrying unpurchased ideas forward as fresh ideas. The original event retains purchase history. |
| Capture | Paste a product URL in Add gift. Editable metadata fills automatically when the retailer allows it. Save directly to the private inbox while details are still loading or complete them later. Retailer autocomplete uses past ideas and shopping items. The installed PWA accepts shared web links on platforms that support the Web Share Target API. |
| Notifications | Open the in-app notification panel for counts of invitations, access requests, accepted placeholder links and upcoming birthdays. The panel omits gift names and prices. |

## Verification

```sh
bun run test
bun run lint
bun run build
bun run test:rules
```

The rules suite starts a local Firestore emulator for demo project `demo-under-wraps` on port 8787. The pinned Firebase CLI downloads an emulator from `storage.googleapis.com` on first use. If that destination is unavailable, start a compatible official Cloud SDK Firestore emulator with Java, the same project ID and port on loopback, then run:

```sh
FIRESTORE_EMULATOR_HOST=127.0.0.1:8787 bun run test:rules:local
```

The rule tests explicitly load the repository rules and clear the demo Firestore instance between cases. Never run them alongside a browser session using the same emulator data.

For signed-in browser tests, start the two local emulators and a separate demo Vite process:

```sh
bun x firebase emulators:start --config firebase.emulator.json --project demo-under-wraps --only auth,firestore
VITE_USE_FIREBASE_EMULATORS=true bun x vite --host 127.0.0.1 --port 3017 --strictPort
bun run test:browser
```

Run those commands in separate terminals. The browser test requires Chromium, with `CHROMIUM_PATH` available to override its path. The test creates synthetic verified users in the demo Auth emulator and blocks non-loopback navigation and requests. It exercises the signed-in app using emulator Auth. Live Google OAuth and device-native install and share behavior require separate verification. When the Firebase CLI cannot download its Firestore emulator, use the separate official Firestore emulator and run the Firebase CLI with `--only auth`. Load `firestore.rules` before browser testing.

## Acceptance results

| Acceptance area | Verification |
| --- | --- |
| Account isolation and authorization | Firestore tests exercised anonymous and cross-account denials, owner-scoped queries, verified writes and protected identity fields. Chromium switched accounts in the same browser context and confirmed the former account's circle was gone. |
| Circle, recipient and discussion privacy | Firestore tests covered revoked membership, canonical additional recipients, linked placeholder exclusion, constrained gift and comment queries, moderation and stale parent generations. Chromium exercised invite acceptance, recipient denial and comment removal. |
| Shopping and financial correctness | Concurrent emulator clients produced one ordinary claim, and explicit repeats, release and purchase changes produced the expected displayed status. Unit tests covered contributions, single-count shared gifts, currency separation, unknown prices and scoped allocations. Chromium saved a private joint contribution and event budget. |
| Everyday workflows | Chromium exercised wishlist creation, direct sharing and revocation, recurring event reuse, product-link capture and a 390 px layout. The build generated a standalone PWA manifest, share target and network-only service worker. |

Eight unit tests and 20 Firestore emulator tests passed. TypeScript, the frozen dependency install, the production build, and the signed-in browser workflow suite also passed. Firestore tests used the official Cloud SDK Firestore emulator 1.23.0 with Java 25. The build still reports a Vite configuration deprecation and a large JavaScript chunk. Browser-native install and Google OAuth against the live project were outside the test scope.

## Architecture and privacy

- `AppContext` owns the account lifecycle and private Firestore listeners. A change of account clears private state and UI. Initial data needs server confirmation, and Firebase's disk persistence is left disabled for Firestore.
- Personal gift status is derived from current shopping rows. The ordinary claim transaction reads the gift and queries active claims from the server, then touches the gift in the same commit as the shopping insert. Rules require claim-set changes to touch that gift, so a competing insert or release invalidates the transaction's read. An explicit repeat claim creates a separate shopping entry. Purchase toggles update only the row. A deleted personal idea leaves shopping history usable.
- `sharedIdeas` is the queryable circle model. A checked positive audience enables an ordinary Firestore query while live parent-circle membership enforces revocation. Comments and coordination are under the fixed gift path. Collaboration documents contain no private purchases or contribution amounts.
- A shared line counts once, a personal contribution is the whole amount, and an unknown price stays unknown. Totals stay separated by currency. A manual equivalent applies only to the currency stored alongside it, and legacy untagged amounts must be re-entered. Group budgets count a line once. Partial recipient budgets use explicit allocations and show unresolved rows separately.
- The PWA remains network-only. It uses the original branding and Google's existing Auth integration. See [the security specification](security_spec.md) for detailed rule and query contracts.

## Limits

- Invitations and requests are in-app. Share the app or circle code separately. There is no email delivery, push service, or background reminder scheduler. Notifications are loaded on demand. Existing settings for replies, joint purchases and wishlist removals do not send separate alerts.
- Collaborators added after publication need the author to refresh the gift audience. Shared ideas support 20 viewers and up to eight additional registered recipients, or seven for a radar-linked subject. Registered IDs identify accounts. The person creating a circle or gift still has to choose the intended people correctly.
- Existing `sharedGifts` and flat discussions keep their legacy access paths. The new UI uses `sharedIdeas`. Legacy linked comments without a trusted parent timestamp remain hidden. No migration of live data was run. Revocation and moderation prevent future server access and cannot remove content previously seen. Removed comments and orphaned child documents require an administrator's retention policy.
- A linked placeholder can be archived. Client deletion is blocked so replacing its ID cannot remove a surprise-circle exclusion. Full Firebase Auth account deletion and recursive data erasure are separate work.
- Joint coordination tracks participation, not payments or other members' amounts. A shopping copy is independent and remains in the shopper's account after shared coordination ends.
- The browser reads public product metadata directly using JSON-LD and Open Graph when the retailer allows cross-origin requests. No proxy, paid API, merchant login, or live stock check is used. Redirects, retailer CORS restrictions, client-rendered pages and ambiguous offers can leave fields blank. A link-only save uses the URL as its label and its host as the source. Price amounts without an unambiguous currency stay blank.
- Firebase Spark quotas and the eligibility of the existing database determine whether operation stays free. No server, Cloud Functions, paid API, paid push service or billing change was added. Rules' dependent reads and normal Firebase use consume quota.

## Deployment handoff

1. Review and approve the PR, verify the target Firebase project and its Spark/free-quota eligibility, and confirm the exact `firestoreDatabaseId` in `firebase-applet-config.json`. Check which project and named database contain existing data before preparing any deployment.
2. Run all checks with the demo emulators. Review the changed field allowlists and any legacy circle, discussion, allocation or wishlist data. Keep any migration separate from deployment.
3. Prepare a deployment config that targets the verified database, using a Firestore array entry such as `{"firestore":[{"database":"<verified database ID>","rules":"firestore.rules"}]}`. Keep the rules path relative to the config in the repository. `firebase.emulator.json` is for local testing.
4. Once deployment is approved separately, a Firebase project administrator can apply the reviewed rules with the Firebase CLI targeting that explicit project and config, then publish the built `dist/` to the existing static host. Configure the actual origin in Firebase Authentication's authorized domains and serve over HTTPS. Recheck the production index requirements for the audience and comment queries. Test the new bundle and rules as one release, since older clients may issue writes the hardened rules deny.
5. Smoke-test the approved release with dedicated synthetic accounts. Confirm sign-in, sign-out, recipient exclusion, cost separation and supported device installation. Keep the old rules and static bundle available for rollback together.

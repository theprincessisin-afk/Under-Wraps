# Under Wraps

Under Wraps is a private gift planner for people, gift ideas, shopping and events. It is a React and Vite PWA using Firebase Authentication with Google sign-in and the Firestore database named in `firebase-applet-config.json`.

## Development

Use Node.js 24 and Bun. Install the pinned dependencies and start Vite.

```sh
bun install --frozen-lockfile
bun run dev
```

The dev server listens on port 3000. Google sign-in against the configured project requires an authorized Firebase Auth origin. Keep development and test data fictional. The application configuration points to its existing Firebase project. The automated tests use an isolated demo project instead.

## Verification

```sh
bun run lint        # TypeScript
bun run build       # Production Vite output and PWA assets
bun run test        # Shopping calculations and currency handling
bun run test:rules  # Firestore rules using demo-under-wraps on 127.0.0.1:8787
```

Rules tests require Java and a local Firestore emulator. The pinned Firebase CLI downloads its emulator on first run from `storage.googleapis.com`. If the network blocks that download, an official compatible Cloud SDK Firestore emulator can run the same tests. Start it with project ID `demo-under-wraps` on loopback, then run `FIRESTORE_EMULATOR_HOST=127.0.0.1:8787 node --import tsx --test tests/firestore.test.ts`. The suite loads the checked-in rules explicitly and accepts only loopback emulator endpoints. `firebase.emulator.json` configures the demo emulator only.

Sprint 1 verified the rule suite with the official Cloud SDK Firestore emulator 1.23.0 and Java 25. The tests cover authorized and denied private queries, ownership and schema validation, inbox assignment and shopping transitions, current circle membership, recipient and commentary privacy, moderation, and invitation permissions. Live Google sign-in and production Firebase settings require separate verification.

## Architecture and costs

- `src/contexts/AppContext.tsx` owns the account lifecycle and Firestore listeners. Each account change tears down the previous listeners and resets profile, lists and account-scoped UI. The view waits for server-confirmed initial snapshots.
- `src/services/firestoreService.ts` handles personal Firestore mutations. Claim and purchase transactions read the current documents. Explicit repeat claims create separate shopping entries. Deleting an idea leaves its shopping entries and purchase history usable.
- `src/types/domain.ts` defines the data types and shopping calculations. A shared shopping line counts once. A personal contribution is the full amount owed. Unknown costs stay unknown, with known subtotals grouped by currency. A manual equivalent must name its target currency before it can be included in that currency's subtotal. Untagged legacy equivalents are preserved and must be re-entered to apply them.
- `firestore.rules` is the authorization boundary. See [the security specification](security_spec.md) for access predicates and query contracts.
- The PWA service worker uses a network-only strategy. Account data is read through Firebase and the app enables no Firestore disk persistence.

Sprint 1 adds no server, Cloud Functions, paid APIs, or billing changes. Zero operating cost depends on the existing project's eligibility and remaining Firebase free quotas. Live listeners, rule-dependent document reads, and database use count toward quotas. This work does not verify the live project's billing, quotas, or named-database configuration.

## Limits and follow-up

- Circles, sharing invitations, discussions, wishlists, budgets and notification delivery have no complete end-user workflow. Rules and data shapes alone do not enable those features.
- Gift-linked discussions need an immutable parent creation timestamp. Legacy linked comments without it are hidden until a trusted migration can establish their original parent. Legacy data with unsupported allocation payloads or malformed fields can be read by its owner, but may need correction before updates can pass validation.
- Membership revocation and moderation prevent subsequent server access. They cannot remove content previously received or copied by an authorized user. Moderated documents still exist for administrators.
- Purchase state on an idea is a summary for the personal workflow. Transactions verify the shopping rows they know about. A new duplicate created concurrently in another tab can leave the saved gift status stale until another shopping update. A future collaboration workflow will need a transactional claim index.
- Account profile documents can be deleted under the existing rules. That operation does not delete Firebase Auth accounts or recursively erase their data. A complete account-deletion workflow remains outstanding.

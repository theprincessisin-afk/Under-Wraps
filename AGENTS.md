# Working on Under Wraps

Under Wraps is a mobile-first private gift planner. Preserve the forest-green, ivory, cranberry and gold visual language and the Christmas and Everyday themes. Use the existing React, Vite, Firebase Authentication and Firestore architecture. The [product guide](docs/PRODUCT.md), [architecture](docs/ARCHITECTURE.md), [security rules contract](security_spec.md), [test guide](docs/TESTING.md), and [Google AI Studio handover](docs/AI-STUDIO-HANDOVER.md) describe the current workflow and release boundaries.

Use Node.js 24 and Bun. Run the app from the existing checkout. Cloud tasks are already isolated. Create another checkout or worktree only when requested.

## Development and review

- Use `bun install --frozen-lockfile` and keep `bun.lock` in sync with intended dependency changes.
- Read the relevant rules and client query together before changing Firebase code. Changes to access or query predicates need positive and negative emulator tests, including cross-account paths.
- Use only fictional accounts and the loopback demo project for automated tests. Keep live Firebase credentials and data out of tests, fixtures, screenshots and logs. The checked-in web configuration is client configuration, and the access boundary is Firestore rules.
- Confirm the selected account still matches pending browser operations. Keep private data and combined search inside its account. Never use mutable labels, email text or client claims as identity. A verified email invitation can bind a placeholder, and only the linked UID can supply its identity as an exclusion.
- Treat circle membership, subject and gift exclusions as security boundaries. Keep coordination and discussion under the current gift generation. Keep personal contributions, allocations, budgets and shopping rows private. Preserve an older fixed audience until its author explicitly widens it.
- Keep browser metadata lookup optional and local to the pasted URL. Preserve manual edits. Treat prices and currencies as a pair, keep unknown values unknown, and allow immediate link-only inbox capture.
- Prefer existing components, semantic labels and keyboard behavior. Test small-screen layout with real browser controls. Avoid paid APIs, background functions and billing changes for household use.
- Run the documented checks before opening or updating a PR. Report what remains untested. A PR does not authorize merging, cloud configuration changes or deployment.

For identity changes, start with [People First compatibility and rollback](docs/PEOPLE-MIGRATION.md). Keep family projection ACLs independent of planning ACLs. Never publish private contact addresses automatically or add a global email lookup. Distinguish the [retailer network evidence](docs/RETAILER-RETRIEVAL.md) from synthetic extraction fixtures.

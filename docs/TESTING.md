# Tests

Use Node.js 24, Bun, Java and a local Chromium executable. The demo environment uses synthetic addresses and does not contact the live Firebase project.

```sh
bun install --frozen-lockfile
bun run test
bun run lint
bun run build
bun run test:rules
```

The rules suite uses Firestore on `127.0.0.1:8787` and clears the isolated `demo-under-wraps` project between tests. If the CLI's emulator download is unavailable, start the official Cloud SDK Firestore emulator with `--host 127.0.0.1 --port 8787 --project_id demo-under-wraps --single_project_mode true --rules firestore.rules`. Then use `FIRESTORE_EMULATOR_HOST=127.0.0.1:8787 bun run test:rules:local`. The rules tests load the repository rules explicitly. Run the rules suite separately from the browser journey because it clears demo data.

For the browser journey, run these commands in separate terminals:

```sh
bun x firebase emulators:start --config firebase.emulator.json --project demo-under-wraps --only auth,firestore
VITE_USE_FIREBASE_EMULATORS=true bun x vite --host 127.0.0.1 --port 3017 --strictPort
bun run test:browser
```

If you run the Firestore emulator separately, start Firebase CLI with `--only auth` and load the current Firestore rules before the browser suite. Use `CHROMIUM_PATH` when Chromium is installed somewhere other than `/usr/bin/chromium`. The browser fixture creates verified synthetic Auth accounts and blocks non-loopback requests except mocked retailer pages. It exercises invitation links, historical access, surprise denials, moderation, private joint contributions, wishlist view and live revocation, account linking, search, event reuse, budgeting, URL capture and account switching.

Emulator checks verify security rules and application journeys. They do not verify live OAuth, a production Firestore index build, browser-native installation, retailer support or provisioning. See the [handover](AI-STUDIO-HANDOVER.md) for production checks.

People First adds demo coverage for reciprocal identity binding, self adoption, scoped family fields, viewer/editor/owner boundaries, private planning companions and claim deletion protection. See [retailer retrieval evidence](RETAILER-RETRIEVAL.md) for the outbound blocker. Synthetic metadata tests do not prove compatibility with a live retailer.

Verification on the People First branch passed TypeScript, the production build, 11 unit tests, 27 Firestore emulator tests and the Chromium journey. The browser exercised initial Myself creation, family invitation links and a viewer-only projection in addition to existing invitation, sharing, shopping, budgeting, events, URL capture, revocation and account-switch flows. Reciprocal different-email binding, editorial and ownership permissions, and self adoption were verified in the Firestore suite. No production data or accounts were used.

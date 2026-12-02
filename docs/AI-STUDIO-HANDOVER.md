# Google AI Studio handover

Use this repository as the application source. Preserve its existing Firebase client configuration, database architecture, Firestore rules and indexes. Do not let an AI Studio prototype rewrite production IDs, replace Google sign-in, or switch to a billing-backed deployment target automatically.

## Confirm the live project

1. In Firebase Console, verify the intended project, billing plan, existing dataset and exact database ID. Compare the public web app values in `firebase-applet-config.json`, especially `projectId`, `authDomain`, `appId` and the app-specific `firestoreDatabaseId`, with the console. Keep admin service-account keys and OAuth client secrets outside the repo and AI Studio prompts.
2. Ensure Google is enabled under Firebase Authentication and add the actual HTTPS hostname to Authorized domains. If a custom Auth domain or OAuth client is used, verify the corresponding redirect configuration and consent setup. Do not enable extra sign-in methods just to pass development tests. The app uses popup sign-in, so check popup handling on mobile and in an ordinary browser tab outside Studio preview.
3. Confirm Spark eligibility and current free quotas for the existing Firestore database and any static Firebase Hosting site. Free Firestore quota applies to one eligible database per project, and creating an extra database can require billing. If the current named database is ineligible or a wizard asks for billing, stop and report the blocker to the project owner before making changes. Static hosting and its traffic quotas are separate from Firestore. The change set adds no billing-backed server or paid service. See [Firestore quotas](https://firebase.google.com/docs/firestore/quotas) and [Firebase pricing](https://firebase.google.com/pricing).

## Prepare an approved release

1. Merge and deploy only after separate approval. Run [all local checks](TESTING.md), review legacy documents and decide which fixed-audience ideas should retain that scope. The existing author-controlled widening is available per idea. No live data migration is part of this PR.
2. Create a release config in the repo root for the verified project and database. Example Firestore entry:

   ```json
   {
     "firestore": [{
       "database": "<verified database ID>",
       "rules": "firestore.rules",
       "indexes": "firestore.indexes.json"
     }]
   }
   ```

   Add Hosting configuration only if using the existing static Firebase site. Serve `dist/` and route app entries to `index.html`. Keep the staging/emulator config separate. A project administrator can use `firebase deploy --only firestore:indexes --config firebase.release.json --project "$APP_PROJECT"` once approved. Wait until every required index is ready in Console. Then release the reviewed rules with `firebase deploy --only firestore:rules --config firebase.release.json --project "$APP_PROJECT"` and publish the static build in the same release window. Explicitly verify the named database target before either command. Retain the prior rules, index config and static bundle for rollback.
3. Use the existing approved HTTPS static host, or Firebase Hosting on Spark where applicable. Review its rewrite and cache settings. Avoid forcing a SPA rewrite over actual manifest, icon and service-worker files. Google AI Studio deployment paths that require Cloud Run, Firebase App Hosting, or billing are outside this zero-cost design. A studio preview is useful for local inspection but does not prove production Auth, quotas or indexes work.

## Production smoke test with dedicated fictional accounts

- From the actual site origin, open Google sign-in, sign out and switch accounts. Check that no old account's screen or search results remain. Verify that the data appears in the intended named database only.
- Create one circle, publish an idea before inviting someone, and accept the copied link in the matching account. The new member should see the older idea. Check that the surprise recipient gets no content, even with a direct link, and that revoked membership stops future reads. Check all household-audience gap queries after the indexes are ready.
- Link a placeholder using a second verified account and verify that its private notes stay private. Share a wishlist with a linked person, open the link from a third account, and verify it reveals no copy. Revoke the share while the intended viewer is on the screen.
- Claim from two browser sessions. Check one ordinary personal claim, the separate explicit repeat path, and joint coordination with private contributions. Verify recipient history, event reuse, budgets and cross-currency totals against synthetic data.
- Paste an eligible product link and a blocked product link. Check editable metadata, a manual edit during lookup, and link-only inbox saving. Availability reflects captured metadata, and retailer or browser restrictions can prevent extraction.
- Test installation from a supported Android browser and **Add to Home Screen** on iOS. Open the installed app and test Google popup or normal tab sign-in, top and bottom safe areas, back navigation and PWA shared-link capture where supported. The app is network-only. Browsers own install prompts and share-target support.
- Recheck live read, write and hosting usage after the smoke test and before widening access. Keep billing disabled when operating this release under the free household model.

## People First handover

Read [data compatibility and rollback](PEOPLE-MIGRATION.md) before any live inspection or release. Use the fictional family, overlapping sharing, verified-email and different-email connection journeys in the demo project. Verify legacy surprise safety after identity binding, role changes and revocation. Neither automated email nor Gemini is configured. Review the [retailer evidence](RETAILER-RETRIEVAL.md) before changing extraction.

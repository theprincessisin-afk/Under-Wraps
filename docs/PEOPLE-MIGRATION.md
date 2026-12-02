# People First compatibility and rollback

This release is additive. Existing Auth UIDs, person IDs, gift references, claims, shopping history, notes and relationships keep their original paths. On verified sign-in the client creates the reserved Myself record only if its document is absent. An occupied legacy ID is preserved. No live migration has been run.

## Dry run and review

Use the demo emulators with fictional existing accounts, old profiles, shopping history and fixed-audience plans. Check old paths before and after sign-in. Exercise an addressed invitation, a mutual connection with another email, self adoption and alias reconciliation. Verify both original notes and purchase rows remain at their former IDs. Check that an alias used in an existing surprise plan now excludes the confirmed recipient. Test two household members and both allowed and withheld fields.

Obtain separate approval before inventorying or backing up live data. If an inventory finds reserved-ID collisions or conflicting confirmed account links, stop and submit a read-only report. A future repair requires a dry run with per-record outcomes, a verified backup, approval and a rollback drill against a separately approved copy. This release requires no repair or export.

## Rollback

Keep the prior static bundle, Firebase rules and index configuration. Rehearse restoration together on demo data. Old rules can deny edits to records containing new fields. Use a reviewed compatibility release if access to those fields must continue. Leave additive data in place during a rollback. Removing a confirmed UID or alias could re-open surprise access or orphan history. Restoration against production requires separate approval.

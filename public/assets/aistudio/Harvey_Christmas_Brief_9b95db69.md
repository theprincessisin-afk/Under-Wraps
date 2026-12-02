# Harvey Christmas — living build brief
Version 0.1 · 2 December 2026 · Status: scope agreed in principle; implementation staged

## Purpose
A private, attractive, uncluttered, year-round gifting website for friends and family. Independent shopping is as valid as collaboration. Preserve surprises, reuse information across years, and make mobile shopping easy. Target NZ$0 additional operating cost; no paid services without approval. Online only; installable PWA if free. No native apps, budget policing, inventory management or payment processing.

## Accounts and people
Google sign-in; display name, optional photo, birthday, preferred currency, theme and notification settings. Registered people, dependants (multiple associated adults), and placeholders (name, optional email). No public directory or family-wide administrator. Permanent personal radar independent of connections. Manual duplicate merges preserve records and permissions; never merge by name automatically. Independent profiles may coexist. Associated adults manage dependant access, core profile and moderation, including removing others’ comments and reference contributions.

## Invitations and sharing
Simple optional email invitation when adding a person or later. Match verified registration email to placeholder with confirmation. Free fallback: shareable invitation link or prefilled email in user's mail client. Invitation does not grant gift-board access. Recipient-specific gifting circles support invitations and access requests; reusable sharing groups and private ideas supported. Default to recipient circle when available. New circle members see existing and future circle-shared content, not other restricted content. Revocation stops future retrieval. Never expose surprise gifts to any intended recipient, including via search, notifications, media, direct links or summaries. Own wishlist suggestions remain visible to their author without claim, purchaser, purchase or discussion information. Enforce permissions on server, not merely UI.

## Radar and collections
Permanent radar; optional event collections (Christmas, birthdays, Father's Day, Secret Santa etc.). Multiple memberships; recurring or one-off; reuse membership for a new event, archive without deleting people. Surface upcoming birthdays. Categories including stocking fillers; collection membership does not confer access. Keep unpurchased ideas available and retain purchase history.

## Gift capture
One gift concept for ideas and purchases. Name, photo or URL required; optional description, recipients (required on recipient boards), occasion, categories, suggested price/currency, retailer, branch, URL, notes, quantity default one. Private Ideas inbox allows unassigned ideas but requires store/source, including free-text sources. Retailer autocomplete. Manual entry, photo upload and URL metadata extraction (name, image, description, price, retailer); extraction failure must not block saving. Never overwrite manual values silently. Mobile browser sharing and optional ChatGPT natural-language entry subject to feasibility.

## Claims and shopping
Claim on creation or later; create personal shopping entry populated from suggestion. Shared status idea/claimed/purchased. Duplicate claim prompt encourages coordination, not rigid prohibition. Joint purchasers supported; each enters private contribution, no forced equal split. Personal price, retailer and link overrides only on shopping list; shared suggestion unchanged. Quantity and unit price; distinguish one gift shared by several recipients from multiple units. Purchased checkbox, optional private wrapped checkbox; collapse purchased items. Group by store, recipient or all; show purchased, outstanding and total committed costs, and count unpriced items. Release claim; protect existing purchases from deletion. Gift history by recipient, repeat purchase, archive and carry forward. Removing a claimed wishlist suggestion preserves purchaser entry and discreetly notifies purchaser, never reveals claim to recipient.

## Budgets and currencies
Optional private budgets at collection, individual and recipient-group levels. No warnings for overspending. Preferred currency per user; original suggestion retains currency. Manual equivalent price for foreign purchases; never sum mixed currencies. No automatic FX. Use personal contribution/price times quantity as applicable; count each expenditure once overall. Equal allocation among recipients by default, manually adjustable; automatic allocations recalculate on price change, manual allocations require reconciliation. Group totals must not double count shared expenditure.

## Profiles, discussion and discovery
Collaborative optional reference info (sizes, interests, preferences, existing possessions); private personal notes. Recipient discussion and gift comments, restricted to authorised collaborators and hidden from recipient. Associated adult moderation. Search respects permissions; combine filters for recipient, occasion/collection, category, retailer, price, claim/purchase status, sharing and purchaser as applicable. Sort by price, recipient, retailer, date and name.

## Notifications and interface
Proposed defaults: invitations, access requests, placeholder registration, joint purchase requests, removed claimed wishlist, replies/mentions enabled; birthdays and shared activity optional; no outstanding-shopping or budget nags. Discreet notifications and individual preferences. Home, People, Shopping, My Wishlist; prominent Add gift, inbox, search and settings. Visual cards and compact lists, touch-friendly, desktop responsive, accessible contrast and status labels. Christmas and everyday themes; branding not final. Optional personal data export/account deletion details unresolved.

## Implementation sequence
1. Verify free hosting, database, Google OAuth, secure media, email and PWA feasibility.
2. Design data model and server-side access policies before external deployment.
3. Build personal core: people, radar, collections, gifts, inbox, shopping.
4. Collaboration, permissions, invitations, wishlists, moderation.
5. Budgets, allocations, currencies, history.
6. Metadata extraction, photos, notifications, search and mobile sharing.
7. Responsive polish, deployment and security testing.
8. Optional authenticated ChatGPT integration; core independent of AI.

## Acceptance tests
- Recipient cannot retrieve surprise gift or infer claims from own wishlist.
- $400 shared suggestion remains unchanged when purchaser enters $350.
- $60 shared gift for three people totals $60, not $180; adjustable allocations sum to $60.
- Joint purchasers see only own contributions; foreign currencies never silently summed.
- Revoked circle member cannot retrieve restricted content; adult can remove dependant comments.
- Merge preserves records without broadening access; archive retains history and people.
- Failed extraction permits manual entry; independent shopping works without collaboration.
- Email invitation grants no gift permissions; verified registration association requires confirmation.

## Open decisions and blockers
Shared original-description editing rights; cross-owner merge authorisation; joint purchase status semantics; exact notification defaults; account deletion/export; final navigation and branding. Hosting, OAuth, persistent storage, email delivery, product extraction, media storage and AI integration not yet verified. Do not treat a local prototype as a secure deployed multi-user application.

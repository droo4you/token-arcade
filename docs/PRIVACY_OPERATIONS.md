# Privacy release and operations

## November 29 release preparation (current)

Reconciled PR #43 with deployed `main` at `324fc3a402b164ae95b6321a1dba5df39824681d`, preserving the approved Coindle 1.1.1 and Mood Swings 2.1.0 presentation releases. The combined suite passes **176/176**, including six privacy tests, and the production build passes. A regression reproduced an opaque `Origin: null` returning 500; malformed/opaque origins now fail closed with 403.

Desktop Chromium preview checks passed for the public notice without eligibility, the 375px age form, a synthetic adult entering and retaining access across navigation, a synthetic ineligible visitor remaining blocked after reload, export feedback, reviewed-deletion request confirmation, and expired eligibility returning an already-open account page to the form after a server restart. These use an isolated in-memory demo database on HTTP. They do not establish real HTTPS cookie acceptance, real Privy authentication, mobile Safari behavior, or provider network/storage behavior.

The Render production service was accessed through its web shell. Node 22.12 created a SQLite-native `VACUUM INTO` backup under `/var/data/privacy-backups/`, mode 0600. An isolated temporary copy passed `integrity_check`, had zero foreign-key violations, and completed a write/rollback transaction. Temporary copies were removed. The live database was opened read-only; no production account rows were changed or exported. The retained pre-release backup is `pre-privacy-1795987868014.sqlite` (815104 bytes). This proves a one-time consistent backup and isolated recovery, not a recurring backup schedule or off-service disaster recovery.

The workspace's default log destination remains unset. Current [Render log-stream documentation](https://render.com/docs/log-streams) restricts individual destination overrides to Scale/Enterprise; the inspected workspace is Hobby and its service Settings page has no Log Stream section. Repository review found no application log-forwarding integration. Render's own infrastructure processing remains covered by its notice.

Current [Privy deletion documentation](https://docs.privy.io/user-management/users/managing-users/deleting-users) says deletion disassociates and archives embedded wallets; recovery is not guaranteed. Do not treat provider user deletion as wallet erasure or perform it as a test. The [SDK analytics documentation](https://docs.privy.io/basics/troubleshooting/analytics-cors) describes background usage analytics. The notice now distinguishes disabled Token Arcade Free Play analytics from Privy's SDK analytics after eligibility. No supported analytics-disable option was established in the installed React SDK's public types.

**Still required before release:** sign into the Privy project to inspect the actual login/security settings and provider workflow; verify an existing-account sign-in and save sync on HTTPS; confirm ownership of the daily request queue and monitored privacy mailbox. The Privy dashboard is currently at its sign-in page. No real account was deleted, no provider settings changed, and this PR is not deployed. The older dated sections below are history; this section supersedes their check status.

### Repeatable backup and deletion recovery

With `ARCADE_DB_PATH` explicitly set to the live persistent database, run `node --experimental-sqlite scripts/privacy-backup.mjs /var/data/privacy-backups/NEW_NAME.sqlite` from the repository. The script refuses an existing destination, uses SQLite's consistent snapshot operation, restricts the file to 0600, then rehearses a writable recovery on a temporary copy and removes that copy. It never replaces the live database and does not print personal rows. Failure leaves the candidate backup for operator inspection; do not use it until verification succeeds.

Keep private backup copies for at most seven days unless an identified obligation requires otherwise. The one-time November 29 pre-release copy must be retired by December 6, 2026, or earlier if a deletion requires it. No automatic backup-expiry job is configured. Deleting a current backup does not remove provider disk snapshots; account for their separate seven-day expiry when answering a request.

Before completing an erasure, preserve the minimum current deletion decision (request ID, player ID, completion time and any justified exception) in the operator's restricted case record outside the backup being restored. Do not store credentials or wallet keys. A restore may predate the request itself: on an isolated database, recreate the reviewed request with the same ID/player reference if absent, then reapply `completeDeletion`, retention cleanup and any manually reviewed shared-event redactions before opening access. Never infer that there were no later deletions from an older backup's queue. The automated recovery test restores a backup that still contains an erased account, reapplies the current decision, and confirms that the erased account stays absent while another account survives.

## November 28 maintenance review

Reconciled this draft with the deployed Two Places maintenance release at `c06b16adef4e1aa9e1b9fb5d80d721252734441d`. The new cookie regression failed before the fix: extra cookie segments were accepted, and a non-ASCII signature could reach a byte-length mismatch in the timing-safe comparison. Parsing now rejects malformed receipts as unknown without throwing.

The combined application suite passed 172/172, including five privacy tests; the production build passed. Production-mode HTTP tests confirm Secure/HttpOnly/SameSite cookie attributes, no-store responses, mandatory eligibility despite a false development override, rejection of local-demo identities, and disabled stale-client guest telemetry with no stored rows. These are local server tests, not real HTTPS browser acceptance or live provider verification.

Release remains blocked on the browser/mobile and provider operations checks below. The November 28 Render inspection confirms a paid API service with an attached persistent disk; the repository's free-plan blueprint is stale. Dashboard verification now confirms ARCADE_DB_PATH points inside the persistent mount and seven daily snapshots exist. A database-consistent recovery test and a monitored deletion-request workflow remain open. No real account was deleted, no provider configuration changed, and this draft is not deployed.

Scope: app data, adults-only screening, providers, retention and deletion. This is an implementation record, not legal clearance. Intended audience confirmed by the owner: adults in crypto communities; no children.

## Implemented

- Neutral date-of-birth entry before loading Privy or game modules. Only a signed eligibility cookie is retained, never the birth date in the app database. Adults: 30 days; rejected eligibility: one day. Restart invalidates cookies. Production authenticated APIs require a valid cookie, including for existing accounts. A false birth date or cleared cookies can bypass self-reported screening; this is not identity verification.
- Privacy notice and unauthenticated email contact accessible without entering the arcade. Contact: droober.business@gmail.com (existing project contact).
- Guest run tracking disabled at client and server. Old clients receive HTTP 410. Legacy guest ID removed from arcade localStorage. Local saves and authenticated account-save sync continue.
- Removed remote Google Fonts requests from the entry page. Referrer-Policy: no-referrer and X-Content-Type-Options: nosniff added at the API/web server.
- Own-account JSON export and idempotent deletion-request queue; admin-only queue in Admin Tools. This is reviewed deletion, not instant erasure. The UI explicitly says so.
- Hourly/startup deletion of legacy analytics and diagnostics older than 30 days; expired wallet challenges older than one day. Completed request records expire after 30 days. Account history and saves remain until reviewed deletion. No blanket deletion of shared financial records.

## Render inspection, November 28

Read-only inspection of the connected production workspace confirmed:

| Component | Actual configuration |
| --- | --- |
| API | `token-arcade`, Starter plan, Docker, Oregon, one instance |
| API disk | `arcade-data`, 1 GB, mounted at `/var/data` |
| Configured database | `ARCADE_DB_PATH=/var/data/arcade-v2.sqlite`, inspected in the service Environment page |
| Disk snapshots | Seven entries displayed, dated November 22 through November 28, 2026 |
| Workspace | Hobby plan; log explorer enables seven days, with 14/30-day options disabled |
| Blueprint management | Workspace lists no Blueprint instances |
| Default log stream | Workspace Observability page shows no configured default destination |
| Cartridges | `token-arcade-cartridges`, Starter plan, Docker, no attached disk reported |
| Deployment source | Both services follow `main` with automatic deployment on commit |
| Live API revision | `c06b16adef4e1aa9e1b9fb5d80d721252734441d`, confirmed in Render's live deployment record |

The checked-in `render.yaml` still specifies free plans and `/app/apps/api/data/arcade.sqlite`. It does **not** describe the inspected production infrastructure. Do not apply it to production as a cleanup step: doing so could change plans or point the API at another database. The dashboard confirms no Blueprint instances in this workspace, so this file is not currently synchronized to these services. Reconcile it with the verified configuration before using it for provisioning; do not create a new Blueprint merely to clean up documentation.

The connector did not expose the needed environment and snapshot settings, so the follow-up used the signed-in dashboard. Only the noncredential database-path value was revealed and then hidden again. The Environment page confirms `/var/data/arcade-v2.sqlite`, and the Disk page confirms its parent mount and seven available daily snapshots. This verifies the configured persistence path; no production database rows were opened or exported.

Render's [disk documentation](https://render.com/docs/disks) and the Disk page state that snapshots run daily and remain available for seven days. The actual snapshot list was inspected, but no restore was performed. Filesystem snapshots alone do not establish a consistent SQLite recovery procedure. Establish a database-consistent backup and rehearse recovery on an isolated copy before marking recovery tested.

The workspace settings show Hobby, and the log explorer enables seven-day history while disabling 14/30-day options. Render's [logging documentation](https://render.com/docs/logging) specifies seven-day retention for Hobby. The workspace Observability page shows no default external log destination. Per-service overrides and application-managed external logging were not conclusively ruled out; do not generalize the default setting into a promise that logs never leave Render. No provider-retention promise was added to the public privacy notice.

No service settings, plans, disks, environment variables, backups, or deployments were changed during this inspection.

## Before production release

1. Build/test and deploy this branch to staging. Confirm NODE_ENV=production. The production gate cannot be disabled through AuthSettings.
2. Test on the actual domain over HTTPS: pre-screen requests go only to the arcade origin; no Privy, fonts, RPC or cartridge traffic before eligibility. Inspect provider SDK traffic after eligibility and actual cookies/storage. Check mobile navigation, sign-in, progress sync and one existing game. Confirm expired screening returns to the form.
3. Render's configured database path, disk, snapshot availability and workspace log retention are verified above. Finish the database-consistent backup/recovery check and confirm any per-service or application-managed log forwarding. Do not log request bodies (the age form transports a date transiently). Recheck provider settings before making specific retention promises.
4. Review Privy project login methods, provider data collection, tracking configuration, retention and deletion procedures. The application can create an embedded wallet when opening Passport. Do not destroy a wallet or recovery access as a side effect of account deletion.
5. Confirm the privacy mailbox is monitored and check Admin Tools → Privacy requests daily. No automatic email delivery was configured.
6. Review intended/actual audience and visuals against COPPA criteria with qualified counsel if uncertain. An 18+ statement or this self-reported gate is not a substitute for that assessment. Do not market to children or add child-oriented features without reassessment. This release does not supply parental consent.
7. Test restore procedures: reapply retention and completed deletion decisions before reopening a restored database. Restrict access to backup copies; document provider expiry and any lawful retention exceptions.
8. Publish/deploy, then repeat the network/storage checks. A merged PR alone does not prove production is updated.

## Handling requests

- Verify ownership through the signed-in request or a proportionate email process. Never ask for private keys. For a parent/minor report, stop further account access/collection through the provider while reviewing; do not require the child to pass the adult gate or create an account.
- Export returns direct account rows; provider account data, shared event JSON, relevant logs and backups may need a supplemental manual response. Do not claim the download is a complete provider export.
- Review active events, creator ownership, public-chain records, custody/recovery and any necessary retention. Explain limitations and applicable response deadlines to the requester. Do not use indefinite "manual review" as a reason to leave requests unanswered.
- Complete appropriate Privy/provider deletion after securing the user's wallet/recovery wishes. The local script does not delete provider data. Record the provider result without retaining unnecessary personal information.
- Stop the API while doing local erasure (prevents in-flight requests recreating records). Set ARCADE_DB_PATH explicitly; run:

```sh
node --experimental-strip-types scripts/privacy-request.mjs list
node --experimental-strip-types scripts/privacy-request.mjs complete REQUEST_ID --provider-reviewed
```

- The script clears profile, identity link, progress, imports, operations, sessions, accepted results, wallet links/challenges, analytics and diagnostics. It anonymizes finalized nonfunded event entries and clears associated Coindle rapid state. It refuses creator-owned cabinets, active event participation or funded-event records: review those individually and retain/redact only what is necessary. Do not override the refusal blindly.
- Restart, verify no account records remain, deal with backups/provider records, then confirm the outcome to the requester. Keep public blockchain limitations explicit. Completed requests expire from the database after 30 days; maintain only the minimum separate evidence needed for actual obligations.

## Remaining limits

The read-only Render audit verifies the configured persistent database path, available disk snapshots and workspace log-retention period. Database-consistent backup recovery, any per-service/application log forwarding, and Privy settings remain unverified. Self-reported screening is not age assurance. No legal opinion is provided about COPPA, California privacy law, international users, tokens or contests. The code has no automatic inactive-account expiry; document the account-retention basis and revisit it as the service grows. The repository blueprint is stale and is not synchronized to production. The service's inspected ARCADE_DB_PATH is inside the persistent mount; no live database-file or contents inspection was performed. Selected startup logs were reviewed; database contents, request logs and backup contents were not inspected.

References: FTC COPPA FAQ https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions ; FTC app security https://www.ftc.gov/business-guidance/resources/app-developers-start-security .

## Validation in this change

- Existing full automated suite: 166/166 passed after updating retired-analytics expectations.
- Additional erasure regression: passed (privacy suite now 3/3), including other-account preservation and a funded-record refusal.
- TypeScript check and production build passed.
- Browser smoke testing was attempted but could not run: the Chromium download returned an invalid/truncated archive. Mobile layout, real provider traffic, deployed cookies and live account flows remain release checks; do not mark them verified from this report.

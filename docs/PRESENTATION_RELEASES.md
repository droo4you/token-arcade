# November 29 presentation releases

## Scope and approval

The owner approved the displayed before/after polish for Mood Swings and Coindle. Coindle's mystery coin sparkline must hide prices. No rule, level, scoring or economic changes were requested.

- Mood Swings 2.1.0: staged in #45, compatible with the byte-identical 2.0.0 simulation and progress format.
- Coindle 1.1.1: staged in #44, unchanged Rapid Fire rules. Removes start/end prices and chart value accessibility while retaining the 90-day shape. No price tooltip is mounted.
- Source baseline: `c06b16adef4e1aa9e1b9fb5d80d721252734441d`.
- Mood staging tested commit: `d272414d8deeb5fc07e14426541049774a511f84`, 168 tests plus build; merged as `1e01af3ffa3601f6e94efc2dc6a155ada5cb4c1a`.
- Coindle staging tested commit: `02eaa14b5447112fc024014fd7626fefd02a9dc8`, 169 tests, build and 3 adapter tests; merged as `ba5272079449b7727946bc5bb34b959b4af19ad9`.
- Final promotion: 171 application tests and build. The promotion PR records the exact tested commit and observed deployment SHA after release.

## Safe rollout

Staging deploys both runtime files and compatible verifiers while keeping the old registry versions. Verify the separate cartridge host before merging promotion. The promotion changes only default selection and untouched imported cabinets; it waits for unconsumed sessions (including unknown expiry) and unsettled events. Owner/creator-edited cabinets stay unchanged. Restart after a genuine drain to retry a deferred promotion; do not erase sessions or finalize events just to force a release.

Published Coindle 1.0.0/1.1.0 bundles are retained in `cartridges/coindle/releases/*/published`. Their hashes were verified against live HTTPS responses and a clean build of the baseline. Tests verify the served bytes. New source changes build only 1.1.1. Older Mood Swings files remain untouched.

## Verification and limits

Check `https://token-arcade.onrender.com/api/health` for the deployed API commit and `/api/games` for the selected versions. Compare every runtime HTML/JS/CSS/font at `https://token-arcade-cartridges.onrender.com` with the tested checkout, including older frozen bundles. Font license text is retained in GitHub; the cartridge asset server intentionally does not expose text files.

Browser QA used normal Free Play controls and a 375px-wide Coindle frame. Mood Swings start, movement, pause/resume, results and saved best worked. Coindle consumed live read-only prices/history. No production competitive submissions, wallet transactions, paid entries or funded payouts were used. These checks do not replace physical iOS/Android playtesting.

## Rollback

Keep both releases and verifiers hosted. If needed, pause only the affected cabinet and let issued sessions and events finish. Revert the promotion defaults and disable its migration before selecting the former immutable entry (Mood 2.0.0 or Coindle 1.1.0) through the normal operator flow. Preserve cabinet metadata, history and account progress. Reverting launch defaults alone does not downgrade an already-migrated database record. Do not restore an old database snapshot merely to undo a visual release.

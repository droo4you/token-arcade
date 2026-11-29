# Token Arcade status

Checked November 28, 2026. The live [API health endpoint](https://token-arcade.onrender.com/api/health) reported release `f379a8abcc4622f4b9eb0dc5077e05f48c551ba9`, matching `main` at audit time. Cabinet versions below come from the public [game registry](https://token-arcade.onrender.com/api/games). Later documentation-only commits may change the reported SHA without changing game code.

## Published cabinets

These versions were listed as published by the live registry at the time of the check. This is a dated observation, not a guarantee that every live service or game interaction has been tested.

| Game | Published version | Competitive verification |
| --- | --- | --- |
| Coindle | 1.1.0 | Server judges guesses and the timed round |
| Mood Swings | 2.0.0 | Server replays the issued seed and inputs |
| Skip to 10K | 1.1.0 | Server replay with versioned rules |
| Skrumpey Slide | 1.4.0 | Server replay with versioned rules |
| Two Places at Once | 1.1.0 | Server replay of level runs |

[Play the arcade](https://token-arcade.onrender.com/). Guest Free Play needs no account or wallet. Passport Play and Community Raids use separate competitive sessions.

The registry reports each cabinet's optional economy as pending or coming soon. Earlier testnet contract and payout work is documented in this repository; this check did not exercise a funded raid, send transactions, verify payouts or establish mainnet readiness.

## Reproducible checks

On a fresh checkout with Node.js 24, `npm ci` and `npm test` passed all 165 application tests. `npm run setup:cartridges` and `npm run build` also passed. Use the [CI runs](https://github.com/droo4you/token-arcade/actions/workflows/ci.yml) for subsequent results rather than treating this count as permanent.

The application suite is distinct from `contracts/` tests and from browser/device playtesting. See [how the project is built](HOW_ITS_BUILT.md).

## Reading older notes

- [Architecture](ARCHITECTURE.md) describes the original integration design. Its dated implementation and economy-status statements need to be read alongside this status page and the current code.
- [Release queue](RELEASE_QUEUE.md) records the October 23 checkpoint. Its live/not-live labels are historical.
- [Development handoff history](RESUME.md) means resuming development, not an employment resume. Old branch heads, local paths and release instructions are retained for context.
- [Integration reference](INTEGRATION_REFERENCE.md) preserves the previous root README, including the local token rehearsal instructions. Its cabinet list and release-status statements are historical.

Unmerged preview branches are not additional published cabinets. Review them separately and record deployment evidence before describing a change as live.

## Stabilization freeze

The owner chose to freeze new arcade features while preparing the job-search campaign. Fixes need a demonstrated problem in the deployed version, a scoped change, and relevant validation. Unreleased games remain parked. A closed PR below means deferred or superseded, not shipped or deleted.

| PR | Disposition | Reason / next requirement |
| --- | --- | --- |
| [#48](https://github.com/droo4you/token-arcade/pull/48) | Parked, closed | Phantom Phase; retain branch for a later release. |
| [#46](https://github.com/droo4you/token-arcade/pull/46), [#47](https://github.com/droo4you/token-arcade/pull/47) | Parked, closed | Powderline and its competing art direction; retain both branches. |
| [#24](https://github.com/droo4you/token-arcade/pull/24), [#22](https://github.com/droo4you/token-arcade/pull/22) | Parked, closed | Skrumpey 3D preview and design; keep separate from live 1.4.0. |
| [#3](https://github.com/droo4you/token-arcade/pull/3) | Historical, closed | Readiness helper contains stale settlement/claim assumptions. Reconcile with current funded-raid tools before reuse. |
| [#25](https://github.com/droo4you/token-arcade/pull/25) | Superseded, closed | Share media targets Uppers and old versions; diff also changes gameplay/build code. Rebuild a focused proposal from the current release if needed. |
| [#27](https://github.com/droo4you/token-arcade/pull/27) | Historical, closed | Promo video describes an older rollout. Retain assets and license notes, but recheck claims before campaign use. |
| [#4](https://github.com/droo4you/token-arcade/pull/4) | Draft, needs reproduction | Changes the root Two Places source, not the frozen live 1.1.0 source. Root solver passes 20 levels; isolate the reported crate-overlap problem before a new versioned fix. |
| [#44](https://github.com/droo4you/token-arcade/pull/44) | Draft, held | Coindle visual pass edits a frozen 1.0.0 file and uses recorded chart data for QA. Needs versioning and live-data/mobile review. |
| [#45](https://github.com/droo4you/token-arcade/pull/45) | Draft, held | Mood Swings 2.1.0 includes release migration. Needs visual approval and session/raid checks; 2.0.0 stays live. |
| [#43](https://github.com/droo4you/token-arcade/pull/43) | Draft, pending validation | Privacy/access controls are not deployed. Browser, HTTPS-cookie and provider operations checks remain open. |

Forty completed Token Arcade branches were removed in the cleanup. The named backup branches and every branch with unmerged work were retained. Removing a completed branch does not remove its merged history.

## Deployment evidence and limits

- API release: `f379a8abcc4622f4b9eb0dc5077e05f48c551ba9` via `GET /api/health`.
- Cartridge origin: `https://token-arcade-cartridges.onrender.com`. The served Skrumpey 1.4.0, Mood Swings 2.0.0 and Skip 1.1.0 simulation files, plus Two Places 1.1.0 `src/world.js`, matched repository bytes at that commit. This samples deployed code; it does not prove every asset or the cartridge server's exact deployment SHA.
- The API reported production Privy enabled and local demo auth disabled. General paid entry/prize settlement and MiniCoin deployment were not ready. Configured automatic **testnet** payouts do not prove a successful live payout or mainnet readiness.
- The arcade Coindle cartridge is distinct from the standalone Coindle site/repository. A fix in one is not automatically a fix in the other.
- At the verified baseline, Node 24 application tests passed 165/165 and the production build passed. The root Two Places solver passed 20/20. These are automated checks, not a complete physical-device playthrough.

## Release record required for future changes

Record the live URL and pre-change SHA, exact PR head tested, affected cabinet/version, tests and playtest evidence, deployment SHA, and post-deploy verification. Never treat a merge or a green test run alone as proof a change is live. Keep one current proposal per change; explicitly close superseded proposals. Do not edit immutable published game versions in place.

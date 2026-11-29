# Token Arcade status

Checked November 28, 2026 against repository commit `05d59eff5a7026d81d9f4091fbba8a173c67913c` and the public [game registry](https://token-arcade.onrender.com/api/games).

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

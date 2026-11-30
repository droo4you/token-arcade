# Token Arcade

**The Internet Is Fun.** A browser arcade for community games, with instant guest play, shared player profiles and server-verified competitive runs.

[Play the arcade](https://token-arcade.onrender.com/) · [Current status](docs/STATUS.md) · [Docs guide](docs/README.md) · [How I build it](docs/HOW_ITS_BUILT.md) · [CI runs](https://github.com/droo4you/token-arcade/actions/workflows/ci.yml)

## Start here

Play without a wallet or account. The published lineup includes Coindle, Mood Swings, Skip to 10K, Skrumpey Slide and Two Places at Once. Sign-in adds Passport Play, saved account progress and Community Raids where supported.

I lead the product direction, game concepts and playtesting, working with AI coding agents on implementation. My focus is turning community ideas into games people can pick up and play, then improving them from feedback.

## What is worth looking at

- **Verified results:** competitive runs use server-issued sessions and game-specific verification. The browser cannot choose its own accepted score.
- **Games that stay independent:** cartridges run on a separate origin, with a shared lifecycle for mounting, pausing, reporting results and cleanup.
- **Versioned competition:** older simulations and rules remain available so a new release does not rewrite the meaning of an earlier run.
- **Iteration you can inspect:** regression tests cover replay tampering, phone controls, account progress and game integration. [Build decisions and evidence](docs/HOW_ITS_BUILT.md).

Optional token economies remain pending or coming soon in the live registry. The repository includes testnet experiments; those are separate from a completed mainnet economy. See the dated [status check](docs/STATUS.md).

## Run locally

Use Node.js 24 and npm. The declared minimum is Node.js 22.12.

```bash
npm ci
npm run setup:cartridges
# Create .env from .env.example only if you do not already have one.
npm run build:cartridges
npm run dev
```

Open `http://127.0.0.1:5173`. The API uses port 8787; the separate cartridge server uses 8788.

Real sign-in requires matching Privy app configuration in `.env`. Keep `PRIVY_APP_SECRET` server-side. `LOCAL_DEMO_MODE=true` is only for loopback development; it is disabled in production. Coindle's price clues need `PYTH_API_KEY`; unavailable data is not replaced with invented prices.

```bash
npm test
npm run build
npm start
```

The built app runs at `http://127.0.0.1:8787`. Local SQLite data and environment files are ignored by Git. The application CI runs tests and builds without production credentials; it does not deploy or send chain transactions.

## Explore the repository

| Area | What it contains |
| --- | --- |
| [`apps/web`](apps/web) | Arcade UI, player Passport and creator/admin screens |
| [`apps/api`](apps/api) | Identity, sessions, score verification, progress and registry |
| [`cartridges`](cartridges) | Games and their pinned releases |
| [`packages/sdk`](packages/sdk) | Game bridge and lifecycle interfaces |
| [`contracts`](contracts) | Separate economy and testnet tooling |

[Architecture](docs/ARCHITECTURE.md) · [Cartridge developer guide](docs/CARTRIDGE_DEVELOPER.md) · [Integration audit](docs/GAME_INTEGRATION.md) · [Historical integration and rehearsal reference](docs/INTEGRATION_REFERENCE.md)

Original code and documentation contributions are available under the [MIT License](LICENSE), subject to the [license scope and existing third-party terms](LICENSE_SCOPE.md). Skrumpeys artwork is CC0, from [@skrumpeys' public declaration on February 24, 2026](https://x.com/skrumpeys/status/2026304682403176657). See the [asset provenance](cartridges/skrumpey-slide/ASSET_PROVENANCE.md).

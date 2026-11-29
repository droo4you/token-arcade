# How I build Token Arcade

I set the product direction, game ideas and acceptance criteria, then work with AI coding agents on implementation. I playtest, report what feels wrong, choose what to keep and direct the next pass. The code in this repository includes substantial AI-generated work.

The decisions and revisions are part of the project. A few examples you can inspect:

| Decision | Reason | Evidence |
| --- | --- | --- |
| Let guests play without a wallet | Someone should be able to try a game before deciding whether to make an account. | [Free Play integration](GAME_INTEGRATION.md) |
| Verify competitive scores on the server | A score submitted by the browser is not enough to establish a result. | [Verification architecture](ARCHITECTURE.md#verification-and-board-identity), [replay tests](../apps/api/test/gameVerification.test.ts) |
| Keep older rules and game versions available | A new release should not change how an earlier competitive run is judged. | [Skrumpey version tests](../apps/api/test/skrumpeyVerification.test.ts) |
| Treat phone feedback as implementation work | Multi-touch, rotation and jump/dive conflicts affect whether the game is playable. | [Touch regressions](../apps/api/test/skrumpeyTouch.test.ts), [historical playtest notes](RESUME.md) |
| Separate gameplay from optional economies | A playable cabinet does not establish that its proposed token economy is ready. | [Current status](STATUS.md), [economy documentation](ARCHITECTURE.md#economy-boundary) |

## Checking a change

Automated tests cover identity, game sessions, replay verification, progression and cartridge integration. The build checks TypeScript and generates the web app and Coindle cartridges. Neither replaces hands-on playtesting or proves production readiness.

The [CI workflow](../.github/workflows/ci.yml) runs the application tests and build on pushes and pull requests. Contract tests live in a separate package and are not included in that application check.

For gameplay changes, I also check the experience: can someone understand the controls, recover from mistakes and tell why a run ended? Unfinished experiments remain separate from the published cabinets.

## Credit

Community characters, fonts, music and imported code retain their own attribution and terms. The [Skrumpey asset record](../cartridges/skrumpey-slide/ASSET_PROVENANCE.md) identifies the original sources. Permission to use a community asset should be recorded separately from a license for the surrounding code.

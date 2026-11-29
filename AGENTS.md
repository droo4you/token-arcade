# Working on Token Arcade

## Current scope

Read `docs/STATUS.md` before changing code. The owner has frozen new features during campaign stabilization. Focus on verified defects in the deployed five-cabinet baseline and accurate documentation. Phantom Phase, Powderline and Skrumpey 3D are parked; do not reopen or ship them under a general cleanup request.

## Before implementation

- Check the current default branch, open PRs and live `/api/health` release. Do not assume an old handoff or a branch name describes production.
- Identify the affected cabinet and the source directory actually served by `scripts/cartridges.mjs`. Standalone games and arcade cartridges are different deployments.
- Reproduce a reported defect before changing rules, geometry or scoring. Keep presentation changes separate from gameplay changes.
- Preserve immutable published releases. Use a deliberate new version and compatible verification/migration for a runtime change.

## Finish the work

- Use one focused PR for one change. Update an existing relevant proposal instead of creating duplicates. Keep unfinished proposals as drafts and explain the blocker.
- Run relevant tests and the production build for runtime changes. Commands: `npm ci`, `npm run setup:cartridges`, `npm test`, `npm run build`. Game-local test scripts may require that game's directory as the working directory.
- Record the exact commit tested and what was not tested. A test pass is not visual approval or deployment evidence.
- After merging an authorized change, verify its actual deployment and update the status record. Remove completed branches only after checking merge history, newer commits and deployment use. Preserve unique unfinished work.
- Do not enable paid entry, economic writes, or deploy contracts as part of repository cleanup.

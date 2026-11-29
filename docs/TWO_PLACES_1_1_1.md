# Two Places 1.1.1 maintenance release

November 28, 2026. This fixes the RC crate trap reported in PR #4. Its unrelated level geometry, menus and sentry artwork remain on the original branch.

## Reproduction

Start level 19. Walk Droober to the crate and pick it up. Switch to RC and move into the place where Droober sets down the crate. Switch back and use down + interact to set it down, then switch to RC and hold right. In published 1.1.0, RC remains at the same position after 60 frames. The regression test uses only normal inputs from the level's starting state.

## Change

An RC already overlapping a crate can move out of it. Collision checks still apply to tiles, other solids, and crates approached from outside. No levels, graphics, scoring formula, input format or other characters' collision behavior changed. Frozen 1.1.0 files remain byte-for-byte unchanged. The server chooses the simulation matching the issued game version.

## Validation

- Application suite: 167/167 passed; production build passed.
- Frozen 1.1.1 level solver: 20/20 passed, including level 19.
- Regression confirms 1.1.0 is stuck and 1.1.1 escapes; tiles and other solid collisions still block movement.
- Existing recorded speedrun verifies against both versions; unknown versions are rejected.
- Cartridge HTTP tests serve the correct 1.1.1 bytes and reject that version for unrelated games.
- No physical-device playtest or economic transaction was performed.

## Release sequence

Stage the immutable cartridge and verifier first, leaving the published registry on 1.1.0. Verify the hosted 1.1.1 entry and simulation bytes before promoting it. Promotion must preserve old history, operator-owned/edited cabinets and any active sessions or unsettled raids. Existing saves use the same format.

Rollback: keep the frozen 1.1.0 build and verifier available. Never replace its files or silently relabel a 1.1.1 run as 1.1.0. Drain issued sessions and active raids before any registry rollback.

## Promotion evidence

The staged API reported release `1558718aa88ff84c30e67148f61019d392779f26`. The deployed 1.1.1 files matched repository bytes before selection changed:

| File | SHA-256 |
| --- | --- |
| `src/world.js` | `b103619c9a0fe92a7fbac18619b2de26b80f9caa5c260aa436871c72bfb875bf` |
| `src/main.js` | `d2977276b3f9388f505573b87e442d4ecd8d72cbf023b5894bebb75621091ac1` |
| `arcade.html` | `4a65ee877527c183b0b7c3f2d4005898b91735cf1d772b280b916d4d355ca414` |

The promotion suite passed 168/168 and the build passed. It checks draining issued runs and unsettled events, preserving local account saves and accepted history, preserving operator/creator/custom entries, pinning new raids to their game version, and rejecting reopening an old-version event against new physics. Existing unversioned raid history is interpreted as 1.1.0. No real raid was created or changed.

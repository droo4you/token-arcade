# Frozen Coindle releases

`1.0.0/published` and `1.1.0/published` retain the exact HTML, CSS and JavaScript served by the cartridge host on November 29, 2026. Every file was compared against both the live HTTPS response and a clean build of main `c06b16adef4e1aa9e1b9fb5d80d721252734441d`. SHA-256 digests are in `published-sha256.json`.

These bundles deliberately remain checked in: rebuilding them from the shared `src/` would alter already-published releases whenever presentation or Tailwind classes change. Their corresponding source and lockfile are in that commit. Do not regenerate or edit these bundles. The older 1.0.0 source entry remains here for historical reference.

`arcade/` and `src/` now build the 1.1.1 presentation release. It hides price values on the mystery coin sparkline, including hover and accessible chart values, while retaining the approved chart shape and tile polish. Rapid Fire rules are unchanged. Registry promotion is separate from staging assets so the API cannot point to an unavailable cartridge.

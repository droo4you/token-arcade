import assert from "node:assert/strict";
import { test } from "node:test";
import { anvilDevAccountKey, anvilKeyCopies, formatAnvilKeyCopies, scanAnvilKeyCopies } from "../../../scripts/check-anvil-dev-key.ts";

const previousCopies = [
  "apps/api/test/minicoin.local-chain.ts",
  "apps/api/test/testnet-launch.local-chain.ts",
  "contracts/scripts/rehearse-economy-local.cjs",
  "scripts/local-minicoin-rehearsal.mjs",
];

test("the Anvil account #0 key is imported from scripts/anvil-dev-account.cjs", () => {
  const copies = scanAnvilKeyCopies();
  assert.deepEqual(copies, [], formatAnvilKeyCopies(copies));
});

test("the Anvil key check flags the four files that used to paste it", () => {
  const key = anvilDevAccountKey();
  const copies = anvilKeyCopies(previousCopies.map((path) => ({ path, text: `const key = "${key}";` })));
  assert.deepEqual(copies, [...previousCopies].sort());
  assert.match(formatAnvilKeyCopies(copies), /Import it from scripts\/anvil-dev-account\.cjs/);
});

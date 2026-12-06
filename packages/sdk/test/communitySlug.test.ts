import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { toSlug, gameCommunityId } from "../src/platform.ts";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "test" ? [] : sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".test.ts") ? [full] : [];
  });
}

test("static guard: slug formatting must use toSlug/gameCommunityId from packages/sdk/src/platform.ts", () => {
  const inlineSlug = /\.toLowerCase\(\)\.replace\(\/\[\^a-z0-9\]\+\/g\s*,\s*["']-["']\)/;
  const files = [...sourceFiles("apps/api/src"), ...sourceFiles("apps/web/src"), ...sourceFiles("packages/sdk/src")];
  for (const file of files) {
    if (file.endsWith("packages/sdk/src/platform.ts")) continue;
    const source = readFileSync(file, "utf8");
    assert.equal(
      inlineSlug.test(source),
      false,
      `Do not duplicate slug formatting in ${file}; import toSlug or gameCommunityId from packages/sdk/src/platform.ts.`,
    );
  }
});

test("toSlug and gameCommunityId match existing raid community ID rules", () => {
  assert.equal(toSlug("eMONAD"), "emonad");
  assert.equal(toSlug("COIN / RWA"), "coin-rwa");
  assert.equal(toSlug("  --ETH / WETH!! "), "eth-weth");
  assert.equal(
    gameCommunityId({
      community: { id: "verified-id", name: "Verified", type: "erc20", chainId: 1, address: `0x${"0".repeat(40)}` },
      communityConcept: { name: "Ignored Concept", type: "concept", verification: "unverified" },
    }),
    "verified-id",
  );
  assert.equal(
    gameCommunityId({ communityConcept: { name: "COIN / RWA", type: "concept", verification: "unverified" } }),
    "coin-rwa",
  );
  assert.equal(gameCommunityId({}), undefined);
});

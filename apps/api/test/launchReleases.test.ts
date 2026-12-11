import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { launchCabinets } from "../../../packages/sdk/src/launch.ts";

interface CartridgeRelease {
  entry: string;
  versions: Record<string, string>;
}

test("launch versions match cartridge release maps and cabinet README version URLs", async () => {
  const cartridgeMap = "../../../scripts/cartridges.mjs";
  const { CARTRIDGE_RELEASES } = await import(cartridgeMap) as { CARTRIDGE_RELEASES: Record<string, CartridgeRelease> };
  const problems: string[] = [];
  for (const game of launchCabinets()) {
    const id = game.manifest.id;
    const version = game.manifest.version;
    const release = CARTRIDGE_RELEASES[id];
    const relativeDir = release?.versions?.[version];
    if (!release || !relativeDir) {
      problems.push(`${id} ${version} is missing from scripts/cartridges.mjs CARTRIDGE_RELEASES. Add that published directory before describing it as live.`);
      continue;
    }
    if (!relativeDir.includes("arcade-dist")) {
      const entry = join("cartridges", id, relativeDir === "." ? "" : relativeDir, release.entry);
      if (!existsSync(entry)) problems.push(`Missing cartridge entry for ${id} ${version}: ${entry}`);
    }
    const readmePath = join("cartridges", id, "README.md");
    if (!existsSync(readmePath)) continue;
    const cited = [...new Set([...readFileSync(readmePath, "utf8").matchAll(new RegExp(`/${id}/v/([^/\\s]+)/`, "g"))].map((match) => (match[1] ?? "").replace(/`$/, "")))];
    if (cited.length > 0 && !cited.includes(version)) {
      problems.push(`${readmePath} cites /${id}/v/${cited.join("|")}/ and omits launch version ${version}. Update the hosted URL to the version in packages/sdk/src/launch.ts.`);
    }
  }
  assert.deepEqual(problems, [], problems.join("\n"));
});

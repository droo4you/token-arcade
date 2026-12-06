import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { rejectReplay, replayDurationPlausible } from "../src/seededReplay.ts";

test("static guard: score verifiers must use rejectReplay and replayDurationPlausible from seededReplay.ts", () => {
  const srcDir = new URL("../src/", import.meta.url);
  const verifierFiles = readdirSync(srcDir).filter(
    (name) => name !== "seededReplay.ts" && (name.endsWith("Verification.ts") || name.endsWith("Boards.ts")),
  );
  const localReject = /\b(?:const|function)\s+(?:reject|no)\s*=.*valid:\s*false/;
  const inlineTiming = /Date\.parse\(result\.finishedAt\)\s*-\s*Date\.parse\(config\.startedAt\)/;
  const violations: string[] = [];

  for (const name of verifierFiles) {
    const source = readFileSync(new URL(name, srcDir), "utf8");
    if (localReject.test(source)) {
      violations.push(`apps/api/src/${name}: defines a local reject/no helper — import rejectReplay from ./seededReplay.ts`);
    }
    if (inlineTiming.test(source)) {
      violations.push(`apps/api/src/${name}: duplicates wall-clock timing math — use replayDurationPlausible from ./seededReplay.ts`);
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Duplicated score-verifier boilerplate found:\n${violations.join("\n")}`,
  );
});

test("rejectReplay and replayDurationPlausible enforce 2s timing slop and reject malformed dates", () => {
  assert.deepEqual(rejectReplay("bad proof"), { valid: false, reason: "bad proof" });

  const start = Date.UTC(2026, 10, 1, 12, 0, 0);
  const config = { startedAt: new Date(start).toISOString() };
  assert.equal(replayDurationPlausible(config, { finishedAt: new Date(start + 10_000).toISOString() }, 10_000, start + 10_000), true);
  assert.equal(replayDurationPlausible(config, { finishedAt: new Date(start + 8_000).toISOString() }, 10_000, start + 10_000), true);
  assert.equal(replayDurationPlausible(config, { finishedAt: new Date(start + 7_999).toISOString() }, 10_000, start + 10_000), false);
  assert.equal(replayDurationPlausible(config, { finishedAt: new Date(start + 10_000).toISOString() }, 10_000, start + 7_999), false);
  assert.equal(replayDurationPlausible({ startedAt: "invalid" }, { finishedAt: new Date(start + 10_000).toISOString() }, 10_000, start + 10_000), false);
});

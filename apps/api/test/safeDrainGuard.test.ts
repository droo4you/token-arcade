import assert from "node:assert/strict";
import { readdirSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import type { GameRunConfig, Raid } from "../../../packages/sdk/src/index.ts";
import { ArcadeStore } from "../src/store.ts";
import { createArcadeServer } from "../src/server.ts";

test("static guard: active-run checks must go through store.hasActiveRun, never raw run_sessions SQL", () => {
  const srcDir = new URL("../src/", import.meta.url);
  const files = readdirSync(srcDir).filter((name) => name.endsWith(".ts"));
  for (const name of files) {
    const source = readFileSync(new URL(name, srcDir), "utf8");
    if (name !== "store.ts") {
      assert.equal(
        /\brun_sessions\b/.test(source),
        false,
        `Do not query run_sessions directly in apps/api/src/${name}; use store.hasActiveRun(gameId) so unknown or malformed expiresAt values are never treated as expired.`,
      );
    } else {
      const inlineGameQueries = source.match(/FROM\s+run_sessions\s+WHERE\s+game_id\b/g) ?? [];
      assert.equal(
        inlineGameQueries.length,
        1,
        `Expected exactly 1 run_sessions game_id query in apps/api/src/store.ts (inside hasActiveRun), found ${inlineGameQueries.length}. Reuse this.hasActiveRun(gameId) and register new cabinet rollouts in LEGACY_PROMOTIONS instead of copy-pasting drain checks.`,
      );
    }
  }
});

test("emonad-cabinet 1.0.0 -> 2.0.0 promotion enforces the same drain and ownership guards as newer rollouts", () => {
  const dir = mkdtempSync(join(tmpdir(), "emonad-safe-drain-"));
  const file = join(dir, "arcade.sqlite");
  let store = new ArcadeStore(file, false);
  const restart = () => { store.close(); store = new ArcadeStore(file, false); };
  try {
    const current = store.getGame("emonad-cabinet")!;
    const legacy = {
      ...current,
      status: "paused" as const,
      legacyImportRevision: 4,
      manifest: {
        ...current.manifest,
        version: "1.0.0",
        adapterId: "buy-bounce",
        entry: { kind: "iframe" as const, origin: "https://cart.example", url: "https://cart.example/emonad-cabinet/v/1.0.0/" },
      },
    };
    store.saveGame(legacy);

    const player = store.getOrCreatePassport("drain-player");
    const unknownExpiryRun: GameRunConfig = {
      runId: "unknown-expiry-run",
      gameId: "emonad-cabinet",
      gameVersion: "1.0.0",
      mode: "ranked",
      objective: "score",
      startedAt: new Date().toISOString(),
    };
    store.createSession({ config: unknownExpiryRun, playerId: player.playerId });
    restart();
    assert.deepEqual(store.getGame("emonad-cabinet"), legacy, "unknown expiresAt must block promotion");

    store.acceptResult(
      store.getSession(unknownExpiryRun.runId)!,
      { ...unknownExpiryRun, primaryMetric: 100, result: "completed", finishedAt: new Date().toISOString() },
      (p) => p,
    );

    const closedUnfinalizedRaid: Raid = {
      id: "unfinalized-free-raid",
      gameId: "emonad-cabinet",
      gameVersion: "1.0.0",
      name: "Unfinalized free raid",
      communityId: "emonad",
      objective: "score",
      seed: "old",
      maxAttempts: 3,
      startsAt: "2026-01-01T00:00:00Z",
      endsAt: "2026-01-02T00:00:00Z",
      reward: { type: "none" },
      feeSplitBps: { prize: 0, community: 0, treasury: 10_000 },
      status: "closed",
    };
    store.saveRaid(closedUnfinalizedRaid);
    restart();
    assert.deepEqual(store.getGame("emonad-cabinet"), legacy, "closed but unfinalized free raid must block promotion");

    store.saveRaid({
      ...closedUnfinalizedRaid,
      reward: { type: "native", asset: `0x${"0".repeat(40)}` },
      finalResult: { entries: [], finalizedAt: "2026-01-02T01:00:00Z" },
    });
    restart();
    assert.deepEqual(store.getGame("emonad-cabinet"), legacy, "finalized reward-bearing raid must settle before promotion");

    store.saveRaid({
      ...closedUnfinalizedRaid,
      finalResult: { entries: [], finalizedAt: "2026-01-02T01:00:00Z" },
    });

    for (const protectedRecord of [
      { ...legacy, creatorId: "creator-1" },
      { ...legacy, manifest: { ...legacy.manifest, entry: { ...legacy.manifest.entry, url: "https://cart.example/custom/" } } },
    ]) {
      store.saveGame(protectedRecord);
      restart();
      assert.deepEqual(store.getGame("emonad-cabinet"), protectedRecord, "creator-owned or custom-entry cabinets must stay untouched");
    }

    store.saveGame(legacy);
    restart();
    const promoted = store.getGame("emonad-cabinet")!;
    assert.equal(promoted.manifest.version, "2.0.0");
    assert.equal(promoted.manifest.entry?.url, "https://cart.example/emonad-cabinet/v/2.0.0/");
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("admin game PATCH blocks when an unconsumed run has missing or malformed expiresAt", async () => {
  const store = new ArcadeStore(":memory:", false);
  const server = createArcadeServer({ store, authSettings: { localDemoMode: true }, staticRoot: "nonexistent" });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const game = store.getGame("emonad-cabinet")!;
    store.saveGame({ ...game, status: "paused" });
    const player = store.getOrCreatePassport("patch-player");
    const run: GameRunConfig = {
      runId: "missing-expiry-admin-patch",
      gameId: "emonad-cabinet",
      gameVersion: game.manifest.version,
      mode: "ranked",
      objective: "score",
      startedAt: new Date().toISOString(),
    };
    store.createSession({ config: run, playerId: player.playerId });

    const response = await fetch(`${origin}/api/admin/games/emonad-cabinet`, {
      method: "PATCH",
      headers: { authorization: "Bearer local-demo:admin", "content-type": "application/json" },
      body: JSON.stringify({ manifest: { ...game.manifest, description: "Updated while run has unknown expiry" } }),
    });
    const body = await response.json() as { error?: { code?: string } };
    assert.equal(response.status, 409);
    assert.equal(body.error?.code, "ACTIVE_RUNS");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    store.close();
  }
});

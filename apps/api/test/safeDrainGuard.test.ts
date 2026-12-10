import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { copyFileSync, readdirSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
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

test("copied store snapshot with open runs and unsettled raids preserves work across upgrade and settles cleanly", () => {
  const dir = mkdtempSync(join(tmpdir(), "store-snapshot-upgrade-"));
  const sourcePath = join(dir, "source.sqlite");
  const copyPath = join(dir, "copy.sqlite");

  const legacyCases = [
    { id: "emonad-cabinet", fromVersion: "1.0.0", fromAdapter: "buy-bounce", expectedNext: "2.0.0", objective: "score" as const },
    { id: "two-places", fromVersion: "1.1.0", fromAdapter: "two-places-v2", expectedNext: "1.1.1", objective: "completion_time" as const },
    { id: "coindle", fromVersion: "1.1.0", fromAdapter: "coindle-v2", expectedNext: "1.1.1", objective: "coins_solved" as const },
    { id: "skip-to-10k", fromVersion: "1.0.0", fromAdapter: "skip-to-10k", expectedNext: "1.1.0", objective: "score" as const },
  ];

  const seedStore = new ArcadeStore(sourcePath, false);
  const player = seedStore.getOrCreatePassport("snapshot-player");
  const runsByGame = new Map<string, GameRunConfig>();
  const raidsByGame = new Map<string, Raid>();
  try {
    for (const item of legacyCases) {
      const current = seedStore.getGame(item.id)!;
      seedStore.saveGame({
        ...current,
        manifest: {
          ...current.manifest,
          version: item.fromVersion,
          adapterId: item.fromAdapter,
          entry: { kind: "iframe", origin: "https://cart.example", url: `https://cart.example/${item.id}/v/${item.fromVersion}/` },
        },
      });
      const run: GameRunConfig = {
        runId: `open-run-${item.id}`,
        gameId: item.id,
        gameVersion: item.fromVersion,
        mode: "ranked",
        objective: item.objective,
        startedAt: new Date().toISOString(),
        ...(item.id === "emonad-cabinet" ? {} : { expiresAt: new Date(Date.now() + 600_000).toISOString() }),
      };
      seedStore.createSession({ config: run, playerId: player.playerId });
      runsByGame.set(item.id, run);

      const raid: Raid = {
        id: `unsettled-raid-${item.id}`,
        gameId: item.id,
        gameVersion: item.fromVersion,
        name: `Legacy ${item.id} raid`,
        communityId: "snapshot-community",
        objective: item.objective,
        seed: `seed-${item.id}`,
        maxAttempts: 3,
        startsAt: "2026-01-01T00:00:00.000Z",
        endsAt: "2026-01-02T00:00:00.000Z",
        reward: item.id === "coindle" ? { type: "native", asset: `0x${"0".repeat(40)}` } : { type: "none" },
        feeSplitBps: { prize: 0, community: 0, treasury: 10_000 },
        status: "closed",
        ...(item.id === "coindle" ? { finalResult: { finalizedAt: "2026-01-02T01:00:00.000Z", entries: [] } } : {}),
      };
      seedStore.saveRaid(raid);
      raidsByGame.set(item.id, raid);
    }
  } finally {
    seedStore.close();
  }

  // Run the upgrade path against a copy of the snapshot (never the original).
  copyFileSync(sourcePath, copyPath);
  let upgraded = new ArcadeStore(copyPath, false);
  try {
    // 1. Open runs and unsettled raids block premature cabinet upgrades and remain intact.
    for (const item of legacyCases) {
      assert.equal(upgraded.getGame(item.id)?.manifest.version, item.fromVersion, `${item.id} must not upgrade while open work exists`);
      const session = upgraded.getSession(`open-run-${item.id}`);
      assert.ok(session && !session.consumedAt, `${item.id} open run must be preserved`);
      assert.ok(upgraded.getRaid(`unsettled-raid-${item.id}`), `${item.id} unsettled raid must be preserved`);

      // 2. Open runs can still complete and settle on the preserved legacy version.
      const run = runsByGame.get(item.id)!;
      const accepted = upgraded.acceptResult(
        session,
        { ...run, primaryMetric: 42, result: "completed", finishedAt: new Date().toISOString() },
        (passport) => ({ ...passport, rankedRuns: passport.rankedRuns + 1 }),
      );
      assert.ok(accepted, `${item.id} open run must accept cleanly`);

      // 3. Unsettled raids can still finalize / settle.
      const raid = raidsByGame.get(item.id)!;
      if (raid.reward.type === "none") {
        const finalized = upgraded.finalizeFreeRaid(raid.id, () => [{
          rank: 1,
          playerId: player.playerId,
          displayName: player.displayName,
          primaryMetric: 42,
          objective: item.objective,
          finishedAt: new Date().toISOString(),
          runId: run.runId,
        }]);
        assert.ok(finalized?.finalResult, `${item.id} free raid must finalize cleanly`);
      } else {
        upgraded.saveRaid({ ...raid, status: "settled" });
      }
    }

    assert.equal(upgraded.getPassport(player.playerId)?.rankedRuns, legacyCases.length);
    assert.equal(upgraded.getPassport(player.playerId)?.wins, 3);

    // 4. Once drained, restarting upgrades every legacy cabinet while keeping accepted results & raids.
    upgraded.close();
    upgraded = new ArcadeStore(copyPath, false);
    for (const item of legacyCases) {
      assert.equal(upgraded.getGame(item.id)?.manifest.version, item.expectedNext, `${item.id} should promote once drained`);
      assert.equal(upgraded.listAcceptedResults(item.id, "ranked").length, 1, `${item.id} accepted results must be retained`);
      assert.equal(upgraded.getRaid(`unsettled-raid-${item.id}`)?.gameVersion, item.fromVersion, `${item.id} raid version stays pinned`);
    }
  } finally {
    upgraded.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("optional snapshot check: ARCADE_STORE_COPY verifies upgrade safety on a copied real store", () => {
  const sourceSnapshot = process.env.ARCADE_STORE_COPY;
  if (!sourceSnapshot) return;
  const dir = mkdtempSync(join(tmpdir(), "real-store-copy-"));
  const workingCopy = join(dir, "arcade-copy.sqlite");
  copyFileSync(sourceSnapshot, workingCopy);

  const beforeDb = new DatabaseSync(workingCopy, { readOnly: true });
  const versionsBefore = new Map<string, string>();
  let sessionsBefore = 0, raidsBefore = 0, resultsBefore = 0;
  try {
    for (const row of beforeDb.prepare("SELECT id, json FROM games").all() as { id: string; json: string }[]) {
      versionsBefore.set(row.id, (JSON.parse(row.json) as { manifest: { version: string } }).manifest.version);
    }
    sessionsBefore = (beforeDb.prepare("SELECT COUNT(*) AS count FROM run_sessions").get() as { count: number }).count;
    raidsBefore = (beforeDb.prepare("SELECT COUNT(*) AS count FROM raids").get() as { count: number }).count;
    resultsBefore = (beforeDb.prepare("SELECT COUNT(*) AS count FROM accepted_results").get() as { count: number }).count;
  } finally {
    beforeDb.close();
  }

  const store = new ArcadeStore(workingCopy, false);
  try {
    for (const game of store.listGames()) {
      const id = game.manifest.id;
      const beforeVersion = versionsBefore.get(id);
      if (beforeVersion && (store.hasActiveRun(id) || store.hasUnsettledRaid(id))) {
        assert.equal(game.manifest.version, beforeVersion, `${id} must not change version while active runs or unsettled raids exist`);
      }
    }
    assert.equal((store.db.prepare("SELECT COUNT(*) AS count FROM run_sessions").get() as { count: number }).count, sessionsBefore, "run_sessions rows must be preserved");
    assert.equal((store.db.prepare("SELECT COUNT(*) AS count FROM raids").get() as { count: number }).count, raidsBefore, "raids rows must be preserved");
    assert.equal((store.db.prepare("SELECT COUNT(*) AS count FROM accepted_results").get() as { count: number }).count, resultsBefore, "accepted_results rows must be preserved");
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

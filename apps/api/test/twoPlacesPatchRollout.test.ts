import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ArcadeStore } from "../src/store.ts";
import { initializeProgress } from "../src/freePlayProgress.ts";
import type { GameRunConfig, Raid } from "../../../packages/sdk/src/index.ts";

test("Two Places patch drains issued runs and unsettled raids without rewriting saves or history", () => {
  const dir = mkdtempSync(join(tmpdir(), "two-patch-")), path = join(dir, "db.sqlite");
  let store = new ArcadeStore(path, false);
  initializeProgress(store);
  const restart = () => { store.close(); store = new ArcadeStore(path, false); };
  try {
    const current = store.getGame("two-places")!;
    assert.equal(current.manifest.version, "1.1.1");
    const legacy = { ...current, status: "paused" as const, manifest: { ...current.manifest, version: "1.1.0",
      entry: { kind: "iframe" as const, origin: "https://cartridges.example", url: "https://cartridges.example/two-places/v/1.1.0/" } } };
    store.saveGame(legacy);
    const player = store.getOrCreatePassport("patch-player");
    store.db.prepare("INSERT INTO account_progress VALUES (?,?,?)").run(player.playerId, "two-places", '{"unlocked":19}');
    const config: GameRunConfig = { runId: "issued-old-run", gameId: "two-places", gameVersion: "1.1.0", mode: "ranked", objective: "completion_time",
      startedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 600000).toISOString() };
    store.createSession({ config, playerId: player.playerId });
    restart(); assert.deepEqual(store.getGame("two-places"), legacy, "issued old run blocks promotion");
    const result = { ...config, primaryMetric: 9000, result: "completed" as const, finishedAt: new Date().toISOString() };
    store.acceptResult(store.getSession(config.runId)!, result, p => p);
    const history = store.listAcceptedResults("two-places", "ranked");
    const raid: Raid = { id: "pending-event", gameId: "two-places", gameVersion: "1.1.0", name: "Pending event", communityId: "test", objective: "score", seed: "old", maxAttempts: 3,
      startsAt: "2026-01-01T00:00:00Z", endsAt: "2026-01-02T00:00:00Z", reward: { type: "none" }, feeSplitBps: { prize: 0, community: 0, treasury: 10000 }, status: "closed" };
    store.saveRaid(raid); restart();
    assert.deepEqual(store.getGame("two-places"), legacy, "closed but unfinalized event still blocks promotion");
    store.saveRaid({ ...raid, finalResult: { entries: [], finalizedAt: "2026-01-02T01:00:00Z" } }); restart();
    const promoted = store.getGame("two-places")!;
    assert.equal(promoted.manifest.version, "1.1.1");
    assert.equal(promoted.manifest.entry?.url, "https://cartridges.example/two-places/v/1.1.1/");
    assert.equal(promoted.status, "paused", "operator publication status is preserved");
    assert.deepEqual(promoted.economy, legacy.economy);
    assert.deepEqual(store.listAcceptedResults("two-places", "ranked"), history);
    assert.equal(store.getRaid(raid.id)?.gameVersion, "1.1.0");
    assert.equal(store.db.prepare("SELECT json FROM account_progress WHERE player_id=?").get(player.playerId)?.json, '{"unlocked":19}');
    for (const protectedRecord of [
      { ...legacy, creatorId: "creator" },
      { ...legacy, review: { approvedBy: "operator", approvedAt: new Date().toISOString() } },
      { ...legacy, manifest: { ...legacy.manifest, entry: { ...legacy.manifest.entry, url: "https://cartridges.example/custom/" } } },
    ]) {
      store.saveGame(protectedRecord); restart(); assert.deepEqual(store.getGame("two-places"), protectedRecord);
    }
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});

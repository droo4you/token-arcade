import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ArcadeStore } from "../src/store.ts";
import { initializeProgress } from "../src/freePlayProgress.ts";
import type { GameRunConfig, Raid } from "../../../packages/sdk/src/index.ts";

for (const [id, oldVersion, newVersion] of [["emonad-cabinet", "2.0.0", "2.1.0"], ["coindle", "1.1.0", "1.1.1"]]) test(`${id} presentation release preserves live runs, raids, saves and history`, () => {
  const dir = mkdtempSync(join(tmpdir(), "presentation-rollout-")), path = join(dir, "db.sqlite");
  let store = new ArcadeStore(path, false);
  initializeProgress(store);
  const restart = () => { store.close(); store = new ArcadeStore(path, false); };
  try {
    const current = store.getGame(id)!;
    assert.equal(current.manifest.version, newVersion);
    const legacy = { ...current, status: "paused" as const, manifest: { ...current.manifest, version: oldVersion,
      entry: { kind: "iframe" as const, origin: "https://cartridges.example", url: `https://cartridges.example/${id}/v/${oldVersion}/` } } };
    store.saveGame(legacy);
    const player = store.getOrCreatePassport("patch-player");
    store.db.prepare("INSERT INTO account_progress VALUES (?,?,?)").run(player.playerId, id, '{"unlocked":19}');
    const config: GameRunConfig = { runId: "issued-old-run", gameId: id, gameVersion: oldVersion, mode: "ranked", objective: "score",
      startedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 600000).toISOString() };
    store.createSession({ config, playerId: player.playerId });
    restart(); assert.deepEqual(store.getGame(id), legacy, "issued old run blocks promotion");
    store.db.prepare("UPDATE run_sessions SET json=? WHERE id=?").run(JSON.stringify({ ...config, expiresAt: undefined }), config.runId);
    restart(); assert.deepEqual(store.getGame(id), legacy, "unknown expiry cannot silently expire a run");
    const result = { ...config, primaryMetric: 9000, result: "completed" as const, finishedAt: new Date().toISOString() };
    store.acceptResult(store.getSession(config.runId)!, result, p => p);
    const history = store.listAcceptedResults(id, "ranked");
    const raid: Raid = { id: "pending-event", gameId: id, gameVersion: oldVersion, name: "Pending event", communityId: "test", objective: "score", seed: "old", maxAttempts: 3,
      startsAt: "2026-01-01T00:00:00Z", endsAt: "2026-01-02T00:00:00Z", reward: { type: "none" }, feeSplitBps: { prize: 0, community: 0, treasury: 10000 }, status: "closed" };
    store.saveRaid(raid); restart();
    assert.deepEqual(store.getGame(id), legacy, "closed but unfinalized event still blocks promotion");
    store.saveRaid({ ...raid, reward: { type: "native", asset: `0x${"0".repeat(40)}` }, finalResult: { entries: [], finalizedAt: "2026-01-02T01:00:00Z" } });
    restart(); assert.deepEqual(store.getGame(id), legacy, "reward-bearing event must settle");
    store.saveRaid({ ...raid, finalResult: { entries: [], finalizedAt: "2026-01-02T01:00:00Z" } }); restart();
    const promoted = store.getGame(id)!;
    assert.equal(promoted.manifest.version, newVersion);
    assert.equal(promoted.manifest.entry?.url, `https://cartridges.example/${id}/v/${newVersion}/`);
    assert.equal(promoted.status, "paused", "operator publication status is preserved");
    assert.deepEqual(promoted.economy, legacy.economy);
    assert.deepEqual(store.listAcceptedResults(id, "ranked"), history);
    assert.equal(store.getRaid(raid.id)?.gameVersion, oldVersion);
    assert.equal(store.db.prepare("SELECT json FROM account_progress WHERE player_id=?").get(player.playerId)?.json, '{"unlocked":19}');
    for (const protectedRecord of [
      { ...legacy, creatorId: "creator" },
      { ...legacy, review: { approvedBy: "operator", approvedAt: new Date().toISOString() } },
      { ...legacy, manifest: { ...legacy.manifest, entry: { ...legacy.manifest.entry, url: "https://cartridges.example/custom/" } } },
    ]) {
      store.saveGame(protectedRecord); restart(); assert.deepEqual(store.getGame(id), protectedRecord);
    }
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});

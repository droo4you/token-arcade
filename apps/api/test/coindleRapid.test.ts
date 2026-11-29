import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { AddressInfo } from "node:net";
import { DatabaseSync } from "node:sqlite";
import type { GameRunConfig } from "../../../packages/sdk/src/index.ts";
import { createArcadeServer } from "../src/server.ts";
import { ArcadeStore } from "../src/store.ts";
import { createCoindleRapid, judge, RAPID_RULES, RAPID_RAID_RULES } from "../src/coindleRapid.ts";
import { COINS } from "../../../cartridges/coindle/src/lib/coins.ts";

const live = COINS.filter((coin) => !coin.retired);
const runId = "11111111-2222-3333-4444-555555555555";
const config = (rules = RAPID_RULES): GameRunConfig => ({ runId, gameId: "coindle", gameVersion: "1.0.0", mode: "ranked", objective: "coins_solved", rules,
  startedAt: new Date(0).toISOString(), expiresAt: new Date(600_000).toISOString() });

function unit(rules = RAPID_RULES, history?: (ticker: string) => Promise<{ price: number }[]>) {
  let clock = 0;
  const db = new DatabaseSync(":memory:");
  const rapid = createCoindleRapid({ db, getSession: () => ({ playerId: "p", config: config(rules) }), prices: async () => ({}), history, now: () => clock, pick: () => 0 });
  const answer = () => (JSON.parse((db.prepare("SELECT json FROM coindle_rapid").get() as { json: string }).json) as { current: { answer: string } }).current.answer;
  return { rapid, answer, tick: (ms: number) => { clock += ms; } };
}

test("Rapid Fire hints expose only a normalized silhouette for the current active puzzle", async () => {
  let requested = "";
  const { rapid, answer, tick } = unit(RAPID_RULES, async ticker => {
    requested = ticker;
    return [{ price: 1000 }, { price: 3000 }, { price: 2000 }];
  });
  await assert.rejects(rapid.hint(runId, 1), /Start the Rapid Fire clock/);
  rapid.start(runId);
  assert.deepEqual(await rapid.hint(runId, 1), { puzzle: 1, points: [0, 1, 0.5] });
  assert.equal(requested, answer());
  await assert.rejects(rapid.hint(runId, NaN), /valid puzzle/);
  await assert.rejects(rapid.hint(runId, 2), /puzzle has changed/);
  assert.equal(rapid.state(runId)?.totalGuesses, 0);
  tick(180_000);
  await assert.rejects(rapid.hint(runId, 1), /window has ended/);
});

test("Rapid Fire discards a delayed hint after a skip; missing history does not block play", async () => {
  let resolve!: (points: { price: number }[]) => void;
  const { rapid } = unit(RAPID_RULES, () => new Promise(done => { resolve = done; }));
  rapid.start(runId);
  const pending = rapid.hint(runId, 1);
  rapid.skip(runId);
  resolve([{ price: 2 }, { price: 3 }]);
  await assert.rejects(pending, /puzzle has changed/);
  const fallback = unit(RAPID_RULES, async () => { throw new Error("History offline"); });
  fallback.rapid.start(runId);
  assert.deepEqual(await fallback.rapid.hint(runId, 1), { puzzle: 1, points: [] });
  assert.equal(fallback.rapid.skip(runId).puzzle, 2);
});

test("Rapid Fire keeps legacy runs without hints and rejects unknown hint rules", async () => {
  const { priceHint, ...legacyRules } = RAPID_RULES;
  const { rapid } = unit(legacyRules);
  assert.equal(rapid.start(runId).priceHint, false);
  await assert.rejects(rapid.hint(runId, 1), /without price hints/);
  assert.equal(rapid.skip(runId).puzzle, 2);
  assert.throws(() => unit({ ...RAPID_RULES, priceHint: "unreviewed" }).rapid.start(runId), /reviewed Rapid Fire rules/);
});

test("Rapid Fire: server picks, judges and times; answers never leak before a solve or miss", async () => {
  const clue = judge(live[0], live[1], { [live[0].ticker]: { tier: 2 }, [live[1].ticker]: { tier: 4 } });
  assert.equal(clue.priceTier, 2, "display the guessed coin's judged price tier, never the answer's");
  assert.equal(clue.priceRangeDirection, "up");
  const { rapid, answer, tick } = unit();
  await assert.rejects(rapid.guess(runId, "BTC"), /Start the Rapid Fire clock/);
  const started = rapid.start(runId);
  assert.equal(started.remainingMs, 180_000);
  assert.deepEqual(rapid.start(runId).endsAt, started.endsAt, "start is idempotent: no clock reset");
  const first = answer();
  const wrong = live.find((coin) => coin.ticker !== first)!.ticker;
  const miss = await rapid.guess(runId, wrong);
  assert.equal(miss.correct, false);
  assert.equal("revealed" in miss, false);
  assert.equal(JSON.stringify(miss).includes(`"${first}"`), false, "answer not in a wrong-guess reply");
  await assert.rejects(rapid.guess(runId, wrong), /Already guessed/);
  await assert.rejects(rapid.guess(runId, "NOTACOIN"), /known, active coin/);
  const hit = await rapid.guess(runId, first);
  assert.equal(hit.correct, true); assert.equal(hit.revealed, first); assert.equal(hit.solved, 1); assert.equal(hit.totalGuesses, 2);
  assert.notEqual(answer(), first, "no repeats within a run");
  // Out of guesses: reveals and moves on, counts as unsolved.
  const second = answer();
  const others = live.filter((coin) => coin.ticker !== second).slice(0, 6);
  let last: Awaited<ReturnType<typeof rapid.guess>> | undefined;
  for (const coin of others) last = await rapid.guess(runId, coin.ticker);
  assert.equal(last!.revealed, second); assert.equal(last!.solved, 1); assert.equal(last!.totalGuesses, 8);
  assert.equal(last!.skips, 0, "exhausting guesses is distinct from explicitly skipping");
  const skipped = rapid.skip(runId);
  assert.equal(skipped.puzzle, 4);
  tick(180_000);
  await assert.rejects(rapid.guess(runId, answer()), /window has ended/);
  assert.throws(() => rapid.skip(runId), /window has ended/);
});

test("Rapid Fire verifier only accepts the server ledger after the window closes", async () => {
  const { rapid, answer, tick } = unit();
  rapid.start(runId);
  await rapid.guess(runId, answer());
  const result = (solved: number, guesses: number) => ({ ...config(), seed: undefined, primaryMetric: solved, secondaryMetrics: { guesses }, result: "completed" as const,
    startedAt: new Date(0).toISOString(), finishedAt: new Date(1000).toISOString(), rules: RAPID_RULES });
  assert.equal((await rapid.verifier.verify(config(), result(1, 1))).valid, false, "window still open");
  tick(179_999);
  assert.equal((await rapid.verifier.verify(config(), result(1, 1))).valid, false);
  tick(1);
  assert.equal((await rapid.verifier.verify(config(), result(2, 1))).valid, false, "inflated solves rejected");
  assert.equal((await rapid.verifier.verify(config(), result(1, 0))).valid, false, "understated guesses rejected");
  assert.equal((await rapid.verifier.verify(config(), { ...result(1, 1), objective: "guesses" })).valid, false);
  assert.deepEqual(await rapid.verifier.verify(config(), result(1, 1)), { valid: true });
  const other = unit({ format: "daily" });
  assert.throws(() => other.rapid.start(runId), /Rapid Fire rules/);
});

// ── HTTP: Passport Play board and Community Raid total ──
test("Rapid Fire requires reviewed limits, rejects expired starts, and never repeats an exhausted pool", async () => {
  for (const rules of [{ ...RAPID_RULES, windowSeconds: -1 }, { ...RAPID_RULES, maxGuessesPerCoin: 100 }]) {
    assert.throws(() => unit(rules).rapid.start(runId), /reviewed Rapid Fire rules/);
  }
  const expired = unit(); expired.tick(600_000);
  assert.throws(() => expired.rapid.start(runId), /Not enough session time/);
  const { rapid, answer } = unit(); rapid.start(runId);
  const seen = new Set<string>();
  for (let i = 0; i < live.length; i++) {
    const coin = answer(); assert.equal(seen.has(coin), false); seen.add(coin);
    await rapid.guess(runId, coin);
  }
  assert.equal(rapid.state(runId)?.ended, true);
  assert.equal(rapid.state(runId)?.solved, live.length);
  assert.throws(() => rapid.skip(runId), /window has ended/);
});

const store = new ArcadeStore(":memory:", true);
const server = createArcadeServer({ store, authSettings: { localDemoMode: true }, staticRoot: "nonexistent-build" });
let base = "";
before(async () => { await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
after(async () => { await new Promise<void>((resolve) => server.close(() => resolve())); store.close(); });
async function api(path: string, options: { method?: string; auth?: string; body?: unknown } = {}) {
  const response = await fetch(base + path, { method: options.method ?? "GET",
    headers: { ...(options.auth ? { authorization: `Bearer local-demo:${options.auth}` } : {}), ...(options.body !== undefined ? { "content-type": "application/json" } : {}) },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}) });
  return { status: response.status, body: await response.json() as any };
}
const answerOf = (id: string) => (JSON.parse((store.db.prepare("SELECT json FROM coindle_rapid WHERE run_id = ?").get(id) as { json: string }).json)).current.answer as string;

async function play(player: string, solves: number, wrongFirst: number, raidId?: string, skips = 0) {
  const issued = await api("/api/runs", { method: "POST", auth: player, body: { gameId: "coindle", mode: raidId ? "raid" : "ranked", ...(raidId ? { raidId } : {}) } });
  assert.equal(issued.status, 201, JSON.stringify(issued.body));
  const run = issued.body.run as GameRunConfig;
  assert.equal(run.objective, "coins_solved");
  assert.equal(run.rules?.format, "rapid-fire-v2");
  assert.equal((await api(`/api/coindle/rapid/${run.runId}/start`, { method: "POST" })).status, 200);
  for (let i = 0; i < solves; i++) {
    if (i === 0) for (const coin of live.filter((c) => c.ticker !== answerOf(run.runId)).slice(0, wrongFirst)) await api(`/api/coindle/rapid/${run.runId}/guess`, { method: "POST", body: { ticker: coin.ticker } });
    const reply = await api(`/api/coindle/rapid/${run.runId}/guess`, { method: "POST", body: { ticker: answerOf(run.runId) } });
    assert.equal(reply.body.correct, true);
  }
  for (let i = 0; i < skips; i++) assert.equal((await api(`/api/coindle/rapid/${run.runId}/skip`, { method: "POST" })).status, 200);
  const early = { gameId: run.gameId, gameVersion: run.gameVersion, runId: run.runId, mode: run.mode, raidId: run.raidId, seed: run.seed, objective: run.objective,
    primaryMetric: solves, secondaryMetrics: { guesses: solves + wrongFirst, skips }, result: "completed", startedAt: run.startedAt, finishedAt: new Date().toISOString() };
  assert.equal((await api(`/api/runs/${run.runId}/complete`, { method: "POST", auth: player, body: early })).body.error.code, "UNVERIFIED_RESULT", "window still open");
  const state = (await api(`/api/coindle/rapid/${run.runId}/finish`, { method: "POST" })).body;
  assert.equal(state.ended, true);
  const forged = await api(`/api/runs/${run.runId}/complete`, { method: "POST", auth: player, body: { ...early, primaryMetric: solves + 5 } });
  assert.equal(forged.status, 400);
  const accepted = await api(`/api/runs/${run.runId}/complete`, { method: "POST", auth: player, body: early });
  assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
  assert.equal((await api(`/api/coindle/rapid/${run.runId}/guess`, { method: "POST", body: { ticker: "BTC" } })).body.error.code, "RUN_CONSUMED");
  return run;
}

test("Coindle Passport Play ranks coins solved, then fewer guesses", async () => {
  const original = store.getGame("coindle")!;
  store.saveGame({ ...original, manifest: { ...original.manifest, version: "1.1.0" } });
  await play("rf-alice", 3, 2);
  await play("rf-bob", 3, 0, undefined, 1);
  await play("rf-dave", 3, 0);
  await play("rf-carol", 2, 0);
  const board = await api("/api/leaderboards/coindle");
  assert.equal(board.body.objective, "coins_solved");
  assert.deepEqual(board.body.entries.map((e: any) => [e.primaryMetric, e.secondaryMetrics.guesses, e.secondaryMetrics.skips]), [[3, 3, 0], [3, 3, 1], [3, 5, 0], [2, 2, 0]]);
  const prior = store.getGame("coindle")!;
  store.saveGame({ ...prior, manifest: { ...prior.manifest, version: "1.1.1" } });
  try {
    await play("rf-polish", 4, 0);
    const combined = await api("/api/leaderboards/coindle");
    assert.equal(combined.body.entries.length, 5, "presentation release retains old standings");
    assert.equal(combined.body.entries[0].primaryMetric, 4);
  } finally { store.saveGame(original); }
  assert.equal((await api("/api/coindle/rapid/00000000-0000-0000-0000-000000000000/start", { method: "POST" })).status, 404);
});

test("Coindle Community Raid totals coins solved by every run in the window and requires Rapid Fire rules", async () => {
  const now = Date.now();
  const input = { name: "Coin rush", gameId: "coindle", communityId: "coin-rwa", objective: "coins_solved",
    startsAt: new Date(now - 1000).toISOString(), endsAt: new Date(now + 3_600_000).toISOString(), maxAttempts: 3,
    reward: { type: "none" }, feeSplitBps: { prize: 0, community: 0, treasury: 10_000 } };
  const bare = await api("/api/admin/raids", { method: "POST", auth: "admin", body: input });
  assert.equal(bare.body.raid.rules.format, "rapid-fire-v2", "Coindle raids default to the reviewed Rapid Fire rules");
  const wrong = await api("/api/admin/raids", { method: "POST", auth: "admin", body: { ...input, rules: { format: "daily" } } });
  assert.ok(wrong.body.raid.readiness.blockers.some((b: string) => b.includes("Rapid Fire")));
  const created = await api("/api/admin/raids", { method: "POST", auth: "admin", body: { ...input, rules: RAPID_RAID_RULES } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const raidId = created.body.raid.id;
  if (created.body.raid.status !== "open") assert.equal((await api(`/api/admin/raids/${raidId}/open`, { method: "POST", auth: "admin" })).status, 200);
  const first = await play("raid-a", 2, 0, raidId);
  const second = await play("raid-a", 1, 0, raidId);
  assert.notEqual(first.seed, second.seed, "Coindle attempts do not share predictable seeds");
  await play("raid-a", 0, 0, raidId);
  const fourth = await api("/api/runs", { method: "POST", auth: "raid-a", body: { gameId: "coindle", mode: "raid", raidId } });
  assert.equal(fourth.body.error.code, "ATTEMPT_LIMIT");
  await play("raid-b", 4, 1, raidId);
  const raid = await api(`/api/raids/${raidId}`);
  assert.deepEqual(raid.body.communityTotal, { coinsSolved: 7, runs: 4, participants: 2 });
  assert.equal(raid.body.leaderboard[0].primaryMetric, 4);
  assert.equal(raid.body.leaderboard[1].primaryMetric, 2, "only the best attempt ranks");
  assert.equal(raid.body.leaderboard.length, 2);
  assert.equal(JSON.stringify(raid.body).includes("raidPoolId"), false);
  const tooMany = await api("/api/admin/raids", { method: "POST", auth: "admin", body: { ...input, maxAttempts: 4 } });
  assert.equal(tooMany.body.raid.readiness.ready, false);
  assert.equal((await api(`/api/admin/raids/${tooMany.body.raid.id}/open`, { method: "POST", auth: "admin" })).status, 409);
});

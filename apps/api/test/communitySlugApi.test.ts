import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import type { GameRecord, Raid } from "../../../packages/sdk/src/index.ts";
import { gameCommunityId } from "../../../packages/sdk/src/platform.ts";
import { createArcadeServer } from "../src/server.ts";
import { ArcadeStore } from "../src/store.ts";

test("browser-to-API check: communityId computed by web helper matches what API validates and stores for raids", async () => {
  const store = new ArcadeStore(":memory:", false);
  const server = createArcadeServer({ store, authSettings: { localDemoMode: true }, staticRoot: "nonexistent" });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  try {
    // Also cover a cabinet with a verified community asset (takes precedence over communityConcept).
    const base = store.getGame("emonad-cabinet")!;
    store.saveGame({
      ...base,
      manifest: { ...base.manifest, id: "verified-community-game" },
      community: { id: "verified-community", name: "Verified Community", type: "erc20", chainId: 10143, address: `0x${"1".repeat(40)}` },
      communityConcept: { name: "Ignored Concept Name", type: "concept", verification: "unverified" },
    });

    const gamesRes = await fetch(`${origin}/api/admin/games`, {
      headers: { authorization: "Bearer local-demo:admin" },
    });
    assert.equal(gamesRes.status, 200);
    const { games } = (await gamesRes.json()) as { games: GameRecord[] };
    const raidGames = games.filter((g) => g.status === "published" && g.manifest.supportedModes.includes("raid"));
    assert.ok(raidGames.length >= 5, "expected launch cabinets plus verified-community fixture");

    const startsAt = new Date(Date.now() - 60_000).toISOString();
    const endsAt = new Date(Date.now() + 600_000).toISOString();

    for (const game of raidGames) {
      const clientCommunityId = gameCommunityId(game) ?? "";
      assert.ok(clientCommunityId.length > 0, `expected non-empty communityId for ${game.manifest.id}`);
      const objective = game.manifest.adapterId === "two-places-v2" ? "score" : game.manifest.supportedObjectives[0];

      const createRes = await fetch(`${origin}/api/admin/raids`, {
        method: "POST",
        headers: { authorization: "Bearer local-demo:admin", "content-type": "application/json" },
        body: JSON.stringify({
          name: `Slug check ${game.manifest.id}`,
          gameId: game.manifest.id,
          communityId: clientCommunityId,
          objective,
          startsAt,
          endsAt,
          maxAttempts: 3,
          reward: { type: "none" },
        }),
      });
      const created = (await createRes.json()) as { raid: Raid & { readiness?: { ready: boolean; blockers: string[] } } };
      assert.equal(createRes.status, 201, `${game.manifest.id}: ${JSON.stringify(created)}`);
      assert.equal(created.raid.communityId, clientCommunityId, `${game.manifest.id}: stored communityId matches client`);
      assert.equal(created.raid.status, "open", `${game.manifest.id}: API accepted client communityId without blockers (${JSON.stringify(created.raid.readiness?.blockers)})`);
      assert.equal(store.getRaid(created.raid.id)?.communityId, clientCommunityId);

      // Negative control: a mismatched communityId must be blocked by the API.
      const badRes = await fetch(`${origin}/api/admin/raids`, {
        method: "POST",
        headers: { authorization: "Bearer local-demo:admin", "content-type": "application/json" },
        body: JSON.stringify({
          name: `Mismatch check ${game.manifest.id}`,
          gameId: game.manifest.id,
          communityId: `${clientCommunityId}-mismatch`,
          objective,
          startsAt,
          endsAt,
          maxAttempts: 3,
          reward: { type: "none" },
        }),
      });
      const bad = (await badRes.json()) as { raid: Raid & { readiness?: { ready: boolean; blockers: string[] } } };
      assert.equal(badRes.status, 201);
      assert.equal(bad.raid.status, "draft", `${game.manifest.id}: mismatched communityId must not open`);
      assert.ok(
        bad.raid.readiness?.blockers.some((b) => /community/i.test(b)),
        `${game.manifest.id}: expected community mismatch blocker, got ${JSON.stringify(bad.raid.readiness?.blockers)}`,
      );
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    store.close();
  }
});

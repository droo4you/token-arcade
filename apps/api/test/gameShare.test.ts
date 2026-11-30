import test from "node:test";
import assert from "node:assert/strict";
import type { GameRecord } from "../../../packages/sdk/src/index.ts";
import { gameShareHtml, shareGameId } from "../src/gameShare.ts";

const shell = '<html><head><meta name="description" content="Arcade homepage"><title>Token Arcade</title><script src="/bundle.js"></script></head><body><div id="root"></div></body></html>';
const game = (overrides: object = {}) => ({
  status: "published", manifest: { id: "coindle", name: 'Coin "<&>’', supportedModes: ["free"] }, ...overrides
}) as GameRecord;

test("each released cabinet uses its existing game and play route for metadata", () => {
  for (const id of ["coindle", "emonad-cabinet", "skip-to-10k", "skrumpey-slide", "two-places"]) {
    assert.equal(shareGameId(`/play/${id}`), id);
    assert.equal(shareGameId(`/games/${id}`), id);
    const html = gameShareHtml(shell, game({ manifest: { id, name: "Arcade Cabinet", supportedModes: ["free"] } }));
    assert.match(html, new RegExp(`property="og:url" content="https://token-arcade.onrender.com/play/${id}"`));
    assert.match(html, new RegExp(`property="og:image" content="https://token-arcade.onrender.com/share/${id}\\.jpg"`));
    assert.ok(html.endsWith('<body><div id="root"></div></body></html>'));
    assert.match(html, /<script src="\/bundle.js"><\/script>/);
  }
});

test("homepage, internal fixtures, unknown or unpublished games and ranked-only games are not packaged", () => {
  for (const path of ["/", "/play/arcade-warmup", "/play/constructor", "/play/phantom-phase", "/play/coindle/extra", "/play/coindle/"]) assert.equal(shareGameId(path), undefined);
  assert.equal(gameShareHtml(shell, game({ status: "draft" })), shell);
  assert.equal(gameShareHtml(shell, game({ manifest: { id: "coindle", name: "Coindle", supportedModes: ["ranked"] } })), shell);
  assert.equal(gameShareHtml(shell, undefined), shell);
});

test("manifest names are escaped in the title and browser-preview metadata", () => {
  const html = gameShareHtml(shell, game());
  assert.match(html, /<title>Coin &quot;&lt;&amp;&gt;’ \| Token Arcade<\/title>/);
  assert.match(html, /property="og:title" content="Coin &quot;&lt;&amp;&gt;’"/);
});

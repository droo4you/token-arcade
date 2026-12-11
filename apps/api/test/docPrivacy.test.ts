import assert from "node:assert/strict";
import { test } from "node:test";
import { formatHits, hitsInText, scanDocs } from "../../../scripts/check-doc-privacy.ts";

test("committed docs have no home-directory paths or private LAN addresses", () => {
  const hits = scanDocs();
  assert.deepEqual(hits, [], formatHits(hits));
});

test("the docs privacy check flags the path and LAN-address shapes previously committed", () => {
  const windowsProfile = String.raw`Economy worktree: C:\Users\example\.codex\worktrees\7f34`;
  const windowsSlash = "Live preview: C:/Users/example/Projects/arcade";
  const lan192 = "LAN preview at http://192.168.0.22:8796/skrumpey-slide/v/1.0.0/";
  const lan10 = "Phone preview at http://10.1.2.3:8798/preview/";
  const lan172 = "Phone preview at http://172.16.5.4:8798/preview/";
  const samples = [
    ["docs/RESUME.md", windowsProfile, "windows-user-profile"],
    ["docs/RESUME.md", windowsSlash, "windows-user-profile"],
    ["docs/RESUME.md", lan192, "private-192-168"],
    ["docs/SKRUMPEY_FLOW_REVIEW.md", lan10, "private-10"],
    ["docs/SKRUMPEY_FLOW_REVIEW.md", lan172, "private-172"],
  ] as const;

  for (const [file, text, id] of samples) {
    const hits = hitsInText(file, text);
    assert.equal(hits.length, 1, formatHits(hits));
    assert.equal(hits[0]?.id, id);
    assert.match(hits[0]?.fix ?? "", /<local-checkout>|<your-lan-ip>/);
  }

  assert.deepEqual(hitsInText("docs/RESUME.md", "Live preview: <local-checkout>, ports 5173/8787/8788."), []);
  assert.deepEqual(hitsInText("docs/SKRUMPEY_FLOW_REVIEW.md", "http://<your-lan-ip>:8798/preview/"), []);
  assert.deepEqual(hitsInText("docs/STATUS.md", "Node.js 10.12 is not a private address."), []);
});

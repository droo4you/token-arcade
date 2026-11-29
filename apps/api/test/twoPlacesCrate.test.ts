import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

function game(version: string) {
  const context = createContext({ Math });
  const source = ["world.js", "levels.js", "levels2.js"].map(file => readFileSync(new URL(`../../../cartridges/two-places/releases/${version}/src/${file}`, import.meta.url), "utf8")).join("\n;\n");
  runInContext(source + ";globalThis.game = {World, LEVELS, overlaps};", context);
  return (context as any).game;
}

function dropOnRC(version: string) {
  const { World, LEVELS, overlaps } = game(version);
  const world = new World(LEVELS[18]);
  let previous = new Set<string>();
  function step(keys: string[] = []) {
    const current = new Set(keys), held: Record<string, boolean> = {}, pressed: Record<string, boolean> = {};
    for (const key of ["left", "right", "up", "down", "jump", "run", "act", "swap", "call", "ability"]) {
      held[key] = current.has(key); pressed[key] = current.has(key) && !previous.has(key);
    }
    previous = current; world.update({ held, pressed });
    assert.equal(world.state, "play");
  }
  function until(condition: () => boolean, keys: string[]) {
    let frames = 0;
    while (!condition()) { assert.ok(frames++ < 300, "input sequence reaches its target"); step(keys); }
  }
  const tap = (...keys: string[]) => { step(keys); step(); };
  until(() => world.droober.x >= 98, ["right"]);
  for (let i = 0; i < 8; i++) step();
  tap("act"); assert.ok(world.droober.carry, "pick up the real level 19 crate");
  tap("swap"); until(() => world.rc.x >= world.droober.x + world.droober.w + 1, ["right"]);
  for (let i = 0; i < 8; i++) step();
  tap("swap"); tap("down", "act");
  assert.ok(overlaps(world.rc, world.crates[0]), "ordinary input can drop the crate over RC");
  tap("swap");
  return { world, step, overlaps };
}

test("Two Places 1.1.1 lets RC escape a dropped crate; immutable 1.1.0 reproduces the trap", () => {
  for (const version of ["1.1.0", "1.1.1"]) {
    const { world, step, overlaps } = dropOnRC(version), start = world.rc.x;
    for (let i = 0; i < 60; i++) step(["right"]);
    if (version === "1.1.0") assert.equal(world.rc.x, start);
    else { assert.ok(world.rc.x > start + 30); assert.equal(overlaps(world.rc, world.crates[0]), false); }
  }
});

test("RC escape does not bypass tiles, other solids or a crate approached from outside", () => {
  const { world, overlaps } = dropOnRC("1.1.1"), rc = world.rc, crate = world.crates[0];
  assert.equal(world.collide(rc, rc.x + 1, rc.y, 0), false, "existing overlap is escapable");
  const wall = world.makeBody("block", rc.x + rc.w, rc.y, 16, 16);
  world.blocks.push(wall);
  assert.equal(world.stepBody(rc, 1, 0), false, "another solid still blocks the escape direction");
  world.blocks.pop();
  assert.equal(world.stepBody(rc, 0, 1), false, "floor tiles still block movement");
  rc.x = crate.x - rc.w;
  assert.equal(overlaps(rc, crate), false);
  assert.equal(world.stepBody(rc, 1, 0), false, "RC cannot enter a crate from outside");
  const body = world.makeBody("droober", crate.x, crate.y, 12, 11);
  assert.equal(world.stepBody(body, 1, 0), false, "other body collision behavior stays unchanged");
});

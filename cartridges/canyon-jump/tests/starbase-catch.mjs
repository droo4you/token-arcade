import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S0 = require('../src/sim.js');
const L = require('../src/levels.js');
const SC = L.get('starbase-catch');
const SB = L.get('starbase');
const S = S0.forLevel(SC);

function fly(seed, pilot = S.bot, maxT = 240) {
  const s = S.newRun(seed, SC.air), ev = [];
  while (!s.over && s.tick < maxT * 120) { S.step(s, pilot(s)); ev.push(...s.events); s.events.length = 0; }
  return { s, ev, sc: S.score(s) };
}
/* A sky state parked just short of the descending booster, with the nozzle at yB. */
function parked(x, y, yB, extra = {}) {
  const s = S.newRun(3, SC.air); const R = SC.air.rocket;
  Object.assign(s, { phase: 'sky', z: S.C.ROAD_LEN + R.z - 3, x, y, m: 90, gam: 0, vx: 0, launchT: 0, rkTick: 1, rkY: yB, rkVy: 0, rkSurge: true }, extra);
  return s;
}

test('starbase-catch is registered as level 4, valid, white car, and does not replace Starbase', () => {
  assert.equal(L.LEVELS[3].id, 'starbase-catch'); assert.equal(L.LEVELS[2].id, 'starbase');
  assert.deepEqual(L.validate(SC), []); assert.equal(L.get('starbase-catch'), SC);
  assert.equal(L.DEFAULT, 'snake-river');
  assert.equal(SC.car.paint, L.get('snake-river').car.paint, 'car stays white');
  assert.ok(SC.air.rocket.descent && !SC.air.rocket.guide);
  assert.ok(SB.air.rocket.guide && !SB.air.rocket.descent, 'Starbase launch config is untouched');
  assert.equal(SC.sim.CANYON_W, SB.sim.CANYON_W);
});

test('starbase-catch runs are deterministic (same seed + inputs = same run)', () => {
  const a = fly(21), b = fly(21);
  assert.deepEqual(a.sc, b.sc); assert.equal(a.s.tick, b.s.tick); assert.equal(a.s.rkTick, b.s.rkTick); assert.equal(a.s.rkCaught, b.s.rkCaught);
});

test('guided descent: landing burn lights on the final straight, crosses the flight line, then catches', () => {
  const D = SC.air.rocket.descent, R = SC.air.rocket;
  const r = fly(21), burn = r.ev.find(e => e.e === 'burn'), caught = r.ev.find(e => e.e === 'caught');
  assert.ok(burn, 'landing burn starts'); assert.ok(caught, 'Mechazilla catches the booster');
  const s = S.newRun(21, SC.air); while (s.rkTick == null) S.step(s, S.bot(s));
  assert.equal(s.phase, 'road', 'burn starts before the ramp');
  assert.ok(s.z >= S.C.ROAD_LEN - D.startBefore - 2 && s.z < S.C.ROAD_LEN - D.startBefore + 3);
  assert.equal(fly(21).s.rkTick, r.s.rkTick, 'deterministic ignition tick');
  for (const [name, pitch] of [['normal', 0], ['steep', 1]]) {
    const q = S.newRun(5, SC.air); let at = null;
    while (!q.over && q.tick < 120 * 80) {
      const i = S.bot(q); if (q.phase === 'sky' && q.t - q.launchT < 4) i.pitch = pitch; S.step(q, i); q.events.length = 0;
      const k = S.rocketAt(q); if (!at && q.phase === 'sky' && q.z >= k.z - 1) at = { y: q.y, yB: k.yB, yT: k.yT, caught: k.caught };
    }
    assert.ok(at, name + ' reached the booster');
    // On arrival the booster has come down into the jump (not still at 600 m). It may still be crossing the line or already settling into the chopsticks under you.
    assert.ok(at.yB < 250 && at.yT > D.catchY - 1, `${name}: car ${at.y.toFixed(0)} vs booster ${at.yB.toFixed(0)}..${at.yT.toFixed(0)}`);
  }
  assert.equal(r.s.rkY, D.catchY); assert.equal(S.rocketAt(r.s).caught, true); assert.equal(S.rocketAt(r.s).plume, 0);
});

test('Catch Boost: dropped beside the booster on approach; grabbing it gives seconds of thrust', () => {
  const R = SC.air.rocket, U = R.surge;
  const s = parked(-30, 120, 80, { z: S.C.ROAD_LEN + R.z - U.spawnAt + 1, rkSurge: false, rkTick: 1, rkY: 120 });
  S.step(s, {});
  const ch = s.skyPickups.filter(p => p.type === 'surge'); assert.equal(ch.length, 1);
  assert.ok(Math.abs(ch[0].x - R.x) > R.r + 4 && Math.abs(ch[0].x - R.x) < R.r + 14, 'on the open-side pass, outside the body');
  const g = parked(ch[0].x, ch[0].y, 80, { z: ch[0].z - 1, skyPickups: [Object.assign({}, ch[0])], m: 80, rkSurge: true });
  let got = false; for (let i = 0; i < 12; i++) { S.step(g, {}); if (g.events.some(e => e.e === 'surge')) got = true; g.events.length = 0; }
  assert.ok(got && g.surgeT > 0);
  const h = parked(ch[0].x, ch[0].y, 80, { z: ch[0].z - 1, skyPickups: [], m: 80, rkSurge: true });
  for (let i = 0; i < 240; i++) { S.step(g, {}); S.step(h, {}); }
  assert.ok(g.m > h.m + 20, `thrust ${g.m.toFixed(1)} vs ${h.m.toFixed(1)}`);
});

test('rewardMaxY caps sky rings and AIR cans even when the car is at the ceiling', () => {
  const cap = SC.air.rewardMaxY; assert.ok(cap > 80 && cap < SC.air.ceil);
  const s = S.newRun(7, SC.air);
  Object.assign(s, { phase: 'sky', z: S.C.ROAD_LEN + 200, x: 0, y: 650, m: 100, gam: 0, vx: 0, launchT: 0, rkTick: 1, rkY: 200, rkVy: 0, rkSurge: true });
  while (!s.over && s.z < S.C.ROAD_LEN + S.C.CANYON_W - 80) {
    s.y = 650; s.gam = 0; s.m = 100; S.step(s, { pitch: 0 }); s.events.length = 0;
  }
  const rewards = s.rings.concat(s.skyPickups.filter(p => p.type === 'air' || p.type === 'orb'));
  assert.ok(rewards.length > 8, 'spawned rewards ' + rewards.length);
  assert.ok(rewards.every(p => p.y <= cap), 'a reward spawned above the cap: ' + Math.max(...rewards.map(p => p.y)));
});

test('weaving ring routes: 4–6 authored arcs, ~18–26 rings, an AIR tank on each, all under the cap', () => {
  const routes = SC.air.routes; assert.ok(routes && routes.length >= 4 && routes.length <= 6, '4-6 routes');
  const cap = SC.air.rewardMaxY;
  const s = S.newRun(7, SC.air);
  Object.assign(s, { phase: 'sky', z: S.C.ROAD_LEN + 200, x: 0, y: 120, m: 100, gam: 0, vx: 0, launchT: 0, rkTick: 1, rkY: 200, rkVy: 0, rkSurge: true });
  while (!s.over && s.z < S.C.ROAD_LEN + S.C.CANYON_W - 80) { s.y = 120; s.gam = 0; s.m = 100; S.step(s, { pitch: 0 }); s.events.length = 0; }
  const rings = s.rings.filter(r => r.route), cans = s.skyPickups.filter(p => p.route && p.type === 'air');
  assert.ok(rings.length >= 18 && rings.length <= 26, `route rings ${rings.length}`);
  assert.equal(cans.length, routes.length, 'one AIR tank per route');
  assert.ok(rings.concat(cans).every(p => p.y <= cap), 'a route reward spawned above the cap');
  const ids = new Set(rings.map(r => r.route));
  assert.equal(ids.size, routes.length, 'every route placed at least one ring');
  for (const rt of routes) {
    const arc = rings.filter(r => r.route === rt.id).sort((a, b) => a.z - b.z);
    assert.ok(arc.length >= 3 && arc.length <= 5, rt.id + ' ring count');
    const xs = arc.map(r => r.x), ys = arc.map(r => r.y);
    assert.ok(Math.max(...xs) - Math.min(...xs) > 6, rt.id + ' weaves in X');
    assert.ok(Math.max(...ys) - Math.min(...ys) > 6, rt.id + ' climbs or dips in Y');
    // not a straight/flat line: mid point breaks the chord
    if (arc.length >= 3) {
      const a = arc[0], b = arc[arc.length - 1], mid = arc[Math.floor(arc.length / 2)];
      const t = (mid.z - a.z) / Math.max(1e-6, b.z - a.z);
      const lx = a.x + (b.x - a.x) * t, ly = a.y + (b.y - a.y) * t;
      assert.ok(Math.hypot(mid.x - lx, mid.y - ly) > 3, rt.id + ' is a curve, not a straight cluster');
    }
  }
});

test('flying into the booster body or Mechazilla ends the run', () => {
  const R = SC.air.rocket;
  const s = parked(0, 40, 8); for (let i = 0; i < 30 && !s.over; i++) S.step(s, {});
  assert.equal(s.reason, 'air'); assert.ok(s.events.some(e => e.e === 'crash' && e.what === 'rocket'));
  const t = parked(R.tower.x, 30, 8); for (let i = 0; i < 30 && !t.over; i++) S.step(t, {});
  assert.ok(t.events.some(e => e.e === 'crash' && e.what === 'tower'));
  const ok = parked(-30, 40, 8); for (let i = 0; i < 30 && !ok.over; i++) S.step(ok, {});
  assert.equal(ok.over, false, 'wide of the booster is clear');
});

test('landing-burn plume pushes the car outward and down; its edge lifts a skimmer', () => {
  const R = SC.air.rocket, yB = 120, y = yB - 40, rp = S.plumeR(R, 40);
  // Freeze the guided descent so the nozzle stays put for the 24-tick shove (0.2 s of movement would slide the cone).
  const held = Object.assign({}, SC.air, { rocket: Object.assign({}, R, { descent: null, guide: null, acc: 0, vy0: 0, base: yB }) });
  const freeze = s => { s.cfg = held; s.rkTick = s.tick - 120; s.rkY = yB; s.z = S.C.ROAD_LEN + R.z; s.m = 70; };
  const inP = parked(-rp * 0.25, y, yB), ref = parked(-rp * 0.25, y, yB); freeze(inP); freeze(ref);
  ref.cfg = Object.assign({}, SC.air, { rocket: null }); ref.z = inP.z; ref.m = 70;
  for (let i = 0; i < 16; i++) { S.step(inP, {}); S.step(ref, {}); }
  assert.ok(inP.events.some(e => e.e === 'plume'));
  assert.ok(inP.x < ref.x - 0.5, 'shoved outward (left)'); assert.ok(inP.y < ref.y - 1, 'pushed down'); assert.ok(inP.m < ref.m, 'bleeds airspeed');
  const sk = parked(-(rp + R.plume.edge * 0.3), y, yB), ref2 = parked(-(rp + R.plume.edge * 0.3), y, yB); freeze(sk); freeze(ref2);
  ref2.cfg = Object.assign({}, SC.air, { rocket: null }); ref2.z = sk.z; ref2.m = 70; S.step(sk, {}); S.step(ref2, {});
  assert.ok(sk.y > ref2.y, 'edge lift'); assert.ok(sk.events.some(e => e.e === 'skim'));
});

test('a careful pilot clears it; flying straight at the booster does not; distance stays king', () => {
  let best = null, clear = 0, grabs = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const r = fly(seed);
    if (r.s.reason === 'landed') { clear++; assert.ok(r.sc.tricks < r.sc.distance, 'seed ' + seed); }
    if (r.s.reason === 'landed' && (!best || r.sc.distance > best.sc.distance)) best = r;
    if (r.ev.some(e => e.e === 'surge')) grabs++;
  }
  assert.ok(clear >= 45 && clear <= 60, `bot clear rate ${clear}/100 (target 45-60%)`);
  assert.ok(grabs >= 10 && grabs <= 30, `Catch Boost grabs ${grabs}/100 (target ~10-25%)`);
  assert.ok(best, 'bot lands at least one run'); assert.ok(best.sc.pastRim > 0);
  assert.ok(best.sc.tricks < best.sc.distance, 'tricks never outscore distance');
  const straight = s => {
    const i = S.bot(s), k = s.cfg.rocket && S.rocketAt(s);
    if (s.phase === 'sky' && k && k.z - s.z < 700 && k.z - s.z > -20) {
      i.steer = Math.max(-1, Math.min(1, -s.x));
      i.pitch = Math.max(-1, Math.min(1, ((k.yB + 25) - s.y) * 0.12));
    }
    return i;
  };
  const r = fly(1, straight); assert.equal(r.s.reason, 'air'); assert.ok(r.ev.some(e => e.e === 'crash' && e.what === 'rocket'));
});

/* Level 4: Starbase Catch (Boca Chica, Texas). Same coastal runway and 3.4 km Gulf jump as Starbase, but at dusk:
   a Super Heavy booster is already on its way back, descending on a landing burn into Mechazilla's chopsticks
   on an offshore pad in the jump. The sim road is straight; the winding road, floodlights, chopsticks and catch
   flash are render-only. Guided descent (air.rocket.descent) is a fixed tick clock plus a steering term, same
   idea as Starbase's guided launch, so the booster drops through the flight line and settles into the arms as
   you arrive. A Catch Boost pickup (air.rocket.surge) hangs on the open side. Five weaving ring routes with
   an AIR tank on each arc cross the jump. Sky rings and AIR cans never spawn above air.rewardMaxY, so camping
   the 700 m ceiling doesn't feed pickups. */
(function (root) {
  'use strict';
  const LEVEL = {
    id: 'starbase-catch',
    name: 'Starbase Catch',
    tagline: 'Boca Chica · Mechazilla catch at dusk',
    sim: { ROAD_LEN: 2600, CANYON_W: 3400, CANYON_DEPTH: 40, CLEAR_V: 95, RAMP_LEN: 60, RAMP_H: 12, LANE_W: 3.4 },
    wall: [[0, 0], [3, 0.6], [10, 5], [24, 12], [40, 18]],
    time: {
      // Golden-blue twilight, distinct from Starbase's orange sunset: sun just under the horizon, indigo zenith,
      // warm gold horizon, cooler fog; tower floodlights (render) carry the warmth on the pad.
      sun: { elevation: -2, azimuth: -78, color: '#ffd090', intensity: 1.7, disk: 0.032, glow: '#ff9a6a', glowStrength: 0.78 },
      sky: { zenith: '#05081c', mid: '#1a2468', horizon: '#ffc08a', below: '#0c1028', haze: 0.5, stars: 0.72 },
      hemi: { sky: '#6878c8', ground: '#2a2438', intensity: 0.78 },
      fill: { color: '#7a88d8', intensity: 0.62, elevation: 16, azimuth: 158 },
      fog: { color: '#1c2248', near: 420, far: 5000 },
      exposure: 1.02,
      envIntensity: 0.88,
      clouds: { top: '#f0c8a0', bottom: '#4a4868' },
      space: { y0: 180, y1: 560 },
    },
    palette: {
      sand: '#c8b090', sandDark: '#8a7358', sandLight: '#e8d4b4',
      asphalt: '#24242a', asphaltLight: '#34343c', laneLine: '#f4f0e0', edgeLine: '#ffffff',
      rumble: ['#ffffff', '#3a6ad8'], shoulder: '#b09470',
      mesa: ['#b89a78', '#9a8064', '#d0b494', '#8a7058'],
      rock: '#7a6c60', cactus: '#6a8a64', scrub: '#7a8a58', pole: '#3a3a44', wire: '#141414',
      reflector: '#ffb03b',
    },
    terrain: {
      size: 9000,
      flatHalfWidth: 30,
      dunes: { amp: 4, scale: 0.006, detailAmp: 0.9, detailScale: 0.05 },
      mesas: { count: 14, minDist: 600, maxDist: 4200, height: [12, 40], radius: [60, 180], seed: 44 },
      scatter: { cactus: 40, rock: 260, scrub: 1500, spread: 300, minX: 10, seed: 29 },
      poles: { side: -1, spacing: 50, offset: 12, height: 9 },
      reflectors: { spacing: 26, offset: 7.4 },
      signs: [
        { at: 900, text: 'CATCH TOWER 1.7 KM' },
        { at: 1600, text: 'MECHAZILLA 1 KM' },
        { at: 2250, text: 'GAP 3.4 KM' },
        { at: 2480, text: 'GO FOR CATCH' },
      ],
    },
    bend: { amp: [26, 12], wave: [460, 980], phase: [0.4, 1.7], fadeIn: [0, 220], fadeOut: [1650, 2150] },
    canyon: {
      strata: ['#d8c4a0', '#c0a880', '#a89070', '#8a7860', '#5a5a60', '#3a4450'],
      wallJitter: 4,
      ledges: 2,
      columns: 0,
      buttes: 0,
      mist: { density: 0.25 },
      river: { color: '#1a3a58', width: 3200 },
      plaque: { text: 'STARBASE CATCH', sub: 'MECHAZILLA · SUPER HEAVY', side: 1, zOff: -30 },
    },
    obstacles: { cactus: 'sagebrush', rock: 'sandstone', tumbleweed: 'tumbleweed', cone: 'cone' },
    skyObjects: { bird: 'crow', plane: 'jet', satellite: 'sat', balloon: 'balloon', heli: 'heli', condor: 'condor' },
    air: {
      ceil: 700,
      rewardMaxY: 280, // rings / AIR cans / orbs never spawn above this, even if you camp the ceiling
      density: { base: 1, max: 2, rampChunks: 7, extraP: 0.25 },
      bands: [{ type: 'bird', top: 60 }, { type: 'heli', top: 260 }, { type: 'plane', top: 540 }],
      bird: { r: 1.4 }, heli: { r: 4, dx: 12, dy: 1.2, rate: 0.22 }, plane: { r: 3.4 }, balloon: { r: 4.2 },
      satellite: { r: 2.8, chance: 0.25, minY: 560 },
      updraft: { chance: 0.15, r: 30, w: 18, top: 200, maxGain: 20, pastRim: 160, condorP: 0 },
      thin: { y: 120, span: 400, k: 7, vFloor: 50 },
      recover: { v: 38, engage: -0.24, until: -0.14, blend: true, rate: 1.6, maxDrop: 0.35, stallFree: 28 },
      lipGrace: { depth: 4, reach: 6, keep: 0.8 },
      // Weaving ring routes (from / span are meters past the lip). 22 rings + 5 AIR tanks, all under rewardMaxY.
      // A gap around the booster (z ≈ ROAD_LEN+1100) is left clear so the Catch Boost / chopsticks stay readable.
      routes: [
        { id: 'lip-climb', from: 160, span: 340, rings: 4, x0: 10, x1: -16, y0: 52, y1: 115, swellX: -14, swellY: 20, air: 'apex' },
        { id: 'mid-dip', from: 540, span: 400, rings: 5, x0: -14, x1: 16, y0: 120, y1: 108, swellX: 18, swellY: -24, air: 'apex' },
        { id: 'pre-stack', from: 820, span: 180, rings: 3, x0: 4, x1: -22, y0: 110, y1: 124, swellX: -8, swellY: 8, air: 'end' },
        { id: 'post-catch', from: 1340, span: 400, rings: 5, x0: 14, x1: -16, y0: 90, y1: 100, swellX: -20, swellY: 32, air: 'apex' },
        { id: 'far-climb', from: 1880, span: 380, rings: 5, x0: -12, x1: 18, y0: 95, y1: 160, swellX: 16, swellY: 18, air: 'end' },
      ],
      gust: { vx: 5, rate: 0.5, from: 0.2, to: 0.8 },
      // Super Heavy booster over an offshore pad 1.1 km past the lip, on the flight line; Mechazilla 26 m to the right.
      // Descent lights 700 m before the ramp, then steers down through your line and commits to the chopsticks as you arrive.
      rocket: { x: 0, z: 1100, r: 4.5, h: 71, base: 8, delay: 0.2, acc: 10, vy0: 0,
        descent: { startBefore: 700, startY: 560, catchY: 8, slowT: 2, a0: 6, aMax: 28, vMax: 85, vUp: 6,
          cross: 18, commit: 220, catchTol: 4, catchV: 16, catchAhead: 160, roadY: 50 },
        // Catch Boost: one glowing grid-fin shard on the open (left) side as you close in; 2.5 s of +14 m/s², 120 pts.
        surge: { spawnAt: 180, gap: 9.2, dy: -14, dz: -10, dur: 2.5, acc: 14, pts: 120, pick: 8.5, zPick: 6 },
        tower: { x: 26, dz: 0, r: 5, h: 146, armY: 58 },
        // Landing burn: shorter, tighter retro-plume under the engines (still shoves you out and down; edge still lifts).
        plume: { len: 110, r0: 5.5, spread: 0.14, push: 12, sink: 16, drag: 7, edge: 8, lift: 8 } },
    },
    pickups: { orb: '#ffcf3f', air: '#4ff0ff', pad: '#ff4fd8' },
    car: { paint: '#f7f8fa', fill: '#33353a' },
  };
  (root.CJLevelDefs = root.CJLevelDefs || {})[LEVEL.id] = LEVEL;
  if (typeof module === 'object' && module.exports) module.exports = LEVEL;
})(typeof globalThis !== 'undefined' ? globalThis : this);

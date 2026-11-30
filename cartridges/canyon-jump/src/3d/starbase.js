/* Starbase (level 3) render-only pieces: the winding-road bend, the launch site (orbital launch mount, tower with
   chopsticks, Starship stack), the exhaust plume, the starfield fade with altitude and a far-off red Roadster.
   Everything here reads sim state (CJSim.rocketAt) and never feeds back into it. Sim coords map to three.js as
   (x, y, z) -> (x, y, -z). */
import * as THREE from '../../vendor/three/three.module.min.js';
import { clamp, smooth, canvasTex } from './util.js';

/* ---------- road bend (render-only) ----------
   The sim road is straight. Drawn, every vertex at sim z is shifted sideways by B(z): a sum of sines faded in after the
   start line and out well before the ramp, so the launch reads straight. The car, camera and HUD projection add the same
   B(z), so the car stays glued to its lane and nothing about steering or scoring changes. */
export function makeBend(level) {
  const b = level.bend; if (!b) return null;
  const n = b.amp.length, TAU = Math.PI * 2;
  const fade = z => smooth(b.fadeIn[0], b.fadeIn[1], z) * (1 - smooth(b.fadeOut[0], b.fadeOut[1], z));
  const raw = z => { let v = 0; for (let i = 0; i < n; i++) v += b.amp[i] * Math.sin(TAU * z / b.wave[i] + b.phase[i]); return v; };
  const B = z => fade(z) * raw(z);
  const slope = z => (B(z + 1) - B(z - 1)) / 2;
  const f = x => (+x).toFixed(4);
  const sm = (a, c, x) => `smoothstep(${f(a)}, ${f(c)}, ${x})`;
  let sum = '0.0'; for (let i = 0; i < n; i++) sum += ` + ${f(b.amp[i])} * sin(${f(TAU / b.wave[i])} * z + ${f(b.phase[i])})`;
  const glsl = `float cjBend(float z) { return ${sm(b.fadeIn[0], b.fadeIn[1], 'z')} * (1.0 - ${sm(b.fadeOut[0], b.fadeOut[1], 'z')}) * (${sum}); }\n`;
  return { B, slope, glsl };
}
const PROJECT = '#include <project_vertex>', WORLDPOS = '#include <worldpos_vertex>';
const projBent = `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 cjW = modelMatrix * mvPosition; cjW.x += cjBend(-cjW.z);
mvPosition = viewMatrix * cjW;
gl_Position = projectionMatrix * mvPosition;`;
/* Patch one built-in material so its vertices bend (chains any existing onBeforeCompile and keeps program keys unique). */
export function bendMaterial(m, bend) {
  if (!m || m.userData.cjBent || m.isShaderMaterial || m.isRawShaderMaterial) return;
  m.userData.cjBent = true;
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  const baseKey = prevKey && prevKey !== THREE.Material.prototype.customProgramCacheKey ? prevKey.call(m) : (prev ? prev.toString() : '');
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r);
    sh.vertexShader = bend.glsl + sh.vertexShader.replace(PROJECT, projBent)
      .replace(WORLDPOS, WORLDPOS + '\n#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0\n worldPosition.x += cjBend(-worldPosition.z);\n#endif');
  };
  m.customProgramCacheKey = () => baseKey + '|cjBend';
  m.needsUpdate = true;
}
/* Bend a whole scene: every built-in material, a bent depth material for every shadow caster, and the particle shader. */
export function bendScene(scene, bend, extraShaders = [], skip = null) {
  const skipSet = new Set(); if (skip) skip.traverse(o => skipSet.add(o)); // the car is placed on the bend directly
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); bendMaterial(depth, bend);
  scene.traverse(o => {
    if (skipSet.has(o)) return;
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) bendMaterial(m, bend);
    if (o.castShadow && (o.isMesh || o.isInstancedMesh)) o.customDepthMaterial = depth;
  });
  for (const m of extraShaders) { // ShaderMaterials written as modelViewMatrix * vec4(position, 1.0)
    m.vertexShader = bend.glsl + m.vertexShader.replace('vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);', 'vec4 cjW = modelMatrix * vec4(position, 1.0); cjW.x += cjBend(-cjW.z); vec4 mvPosition = viewMatrix * cjW;');
    m.needsUpdate = true;
  }
  return depth;
}

/* ---------- launch site ---------- */
const steel = () => new THREE.MeshStandardMaterial({ color: '#c9cdd4', metalness: 0.85, roughness: 0.32, envMapIntensity: 1.3 });
function stack(R) {
  const g = new THREE.Group(), st = steel(), dark = new THREE.MeshStandardMaterial({ color: '#2a2c30', metalness: 0.4, roughness: 0.6 });
  const r = R.r, hB = R.h * 0.59, hS = R.h - hB;
  // Super Heavy booster: steel barrel with a soot band low down, ring stiffeners, grid fins up top
  const boost = new THREE.Mesh(new THREE.CylinderGeometry(r, r, hB, 32, 1), st); boost.position.y = hB / 2; g.add(boost);
  const soot = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.005, r * 1.01, hB * 0.22, 32, 1, true), dark); soot.position.y = hB * 0.11; g.add(soot);
  for (let k = 1; k < 9; k++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.004, 0.08, 4, 32), st); ring.rotation.x = Math.PI / 2; ring.position.y = k * hB / 9; g.add(ring); }
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4, fin = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, 0.3), dark); fin.position.set(Math.cos(a) * (r + 1.5), hB - 3, Math.sin(a) * (r + 1.5)); fin.rotation.y = -a + Math.PI / 2; g.add(fin); }
  // Starship: barrel, ogive nose, forward + aft flaps
  const ship = new THREE.Mesh(new THREE.CylinderGeometry(r, r, hS * 0.7, 32, 1), st); ship.position.y = hB + hS * 0.35; g.add(ship);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), st); nose.scale.y = (hS * 0.3) / r; nose.position.y = hB + hS * 0.7; g.add(nose);
  for (const [y, w, h] of [[hB + hS * 0.12, 4.2, 9], [hB + hS * 0.78, 2.6, 6]]) for (const sx of [-1, 1]) { const flap = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.35), dark); flap.position.set(sx * (r + w / 2 - 0.3), y, 0); g.add(flap); }
  // engine bells (seen from below during the climb)
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.0, 1.6, 12, 1, true), dark); for (let k = 0; k < 13; k++) { const a = k / 13 * Math.PI * 2, rr = k < 3 ? 1.1 : r * 0.7; const m = bell.clone(); m.position.set(Math.cos(a) * rr, -0.8, Math.sin(a) * rr); g.add(m); }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
function tower(R, mountY) {
  const g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: '#3a3c42', metalness: 0.6, roughness: 0.55 }), T = R.tower;
  const H = T.h, w = T.r * 2;
  // lattice look: 4 corner legs + cross braces every 9 m
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, H, 0.9), dark); leg.position.set(sx * (w / 2 - 0.45), H / 2, sz * (w / 2 - 0.45)); g.add(leg); }
  for (let y = 4; y < H; y += 9) for (const [rx, ry, len] of [[0, 0, w], [0, Math.PI / 2, w]]) { const br = new THREE.Mesh(new THREE.BoxGeometry(len, 0.4, 0.4), dark); br.position.y = y; br.rotation.y = ry; for (const sz of [-1, 1]) { const b2 = br.clone(); if (ry) b2.position.x = sz * (w / 2 - 0.45); else b2.position.z = sz * (w / 2 - 0.45); g.add(b2); } }
  // chopsticks reaching toward the stack + the quick-disconnect arm
  for (const dz of [-3, 3]) { const arm = new THREE.Mesh(new THREE.BoxGeometry(T.x - R.r - 1, 1.6, 1.2), dark); arm.position.set(-(T.x - R.r - 1) / 2, H * 0.62, dz); g.add(arm); }
  const qd = new THREE.Mesh(new THREE.BoxGeometry(T.x - R.r - 0.5, 1.2, 1.2), dark); qd.position.set(-(T.x - R.r - 0.5) / 2, H * 0.78, 0); g.add(qd);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3030').multiplyScalar(3) })); lamp.position.y = H + 0.8; g.add(lamp);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.set(T.x, mountY, 0);
  return g;
}
function mount(R, depth) {
  const g = new THREE.Group(), conc = new THREE.MeshStandardMaterial({ color: '#8a8780', roughness: 0.9 }), st = steel();
  const top = R.base, floor = -depth - 2, h = top - floor;
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, leg = new THREE.Mesh(new THREE.BoxGeometry(2.4, h, 2.4), conc); leg.position.set(Math.cos(a) * (R.r + 5), floor + h / 2, Math.sin(a) * (R.r + 5)); g.add(leg); }
  const table = new THREE.Mesh(new THREE.TorusGeometry(R.r + 4, 1.6, 8, 32), st); table.rotation.x = Math.PI / 2; table.position.y = top - 1; g.add(table);
  // the island the site sits on (beach-coloured pad over the shallows) and the tower's footing
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(70, 80, 4, 40), new THREE.MeshStandardMaterial({ color: '#cdb48c', roughness: 1 })); pad.position.y = -depth + 1; g.add(pad);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(60, 1, 60), conc); deck.position.y = -depth + 3.5; g.add(deck);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(R.tower.r * 2 + 2, h, R.tower.r * 2 + 2), conc); foot.position.set(R.tower.x, floor + h / 2, 0); g.add(foot);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
function roadster() {
  const g = new THREE.Group(), red = new THREE.MeshStandardMaterial({ color: '#c8102e', metalness: 0.5, roughness: 0.3, emissive: '#400008', emissiveIntensity: 0.6 }), blk = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.6 }), wht = new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.5, emissive: '#555', emissiveIntensity: 0.4 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.55, 4.2), red); body.position.y = 0.55; g.add(body);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.25, 1.4), red); hood.position.set(0, 0.85, -1.2); g.add(hood);
  for (const [x, z] of [[-0.95, 1.3], [0.95, 1.3], [-0.95, -1.3], [0.95, -1.3]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 14), blk); w.rotation.z = Math.PI / 2; w.position.set(x, 0.36, z); g.add(w); }
  // Starman: suit, helmet, arm on the door
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.35), wht); torso.position.set(-0.4, 1.2, 0.3); g.add(torso);
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), wht); helm.position.set(-0.4, 1.72, 0.3); g.add(helm);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.14), wht); arm.position.set(-0.85, 1.05, 0.3); g.add(arm);
  return g;
}
export function buildStarbase(level, S, scene) {
  const C = S.C, R = level.air.rocket, T = level.time.space || { y0: 160, y1: 520 };
  const site = new THREE.Group(); site.position.set(R.x, 0, -(C.ROAD_LEN + R.z)); scene.add(site);
  site.add(mount(R, C.CANYON_DEPTH)); site.add(tower(R, R.base));
  const ship = stack(R); site.add(ship);
  // plume: an outer glowing cone (additive, soft vertical fade) + a hot core, both scaled to the sim's plume each frame
  const fadeTex = canvasTex(8, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const cone = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true); cone.translate(0, -0.5, 0); // top at y=0, hangs down
  const outerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff8a3a').multiplyScalar(1.4), alphaMap: fadeTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff0c0').multiplyScalar(3), alphaMap: fadeTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const PL = R.plume.len, pc = new THREE.CylinderGeometry(R.plume.r0, R.plume.r0 + R.plume.spread * PL, PL, 32, 8, true); pc.translate(0, -PL / 2, 0); // exactly the sim's cone at full length
  const outer = new THREE.Mesh(pc, outerMat), core = new THREE.Mesh(cone, coreMat); outer.renderOrder = core.renderOrder = 6; outer.frustumCulled = core.frustumCulled = false;
  site.add(outer, core);
  const star = roadster(); star.scale.setScalar(12); scene.add(star);
  let rk = null;
  return {
    update(s, t, fx, camY, sky, fog, L) {
      rk = S.rocketAt(s);
      ship.position.set(0, rk.yB, 0);
      const lit = rk.lit && rk.plume > 0, flick = 0.9 + Math.sin(t * 37) * 0.05 + Math.sin(t * 61) * 0.05;
      outer.visible = core.visible = lit;
      if (lit) {
        const len = rk.plume; outer.position.set(0, rk.yB, 0); outer.scale.set(1, len / PL, 1); // early on the cone is shorter (y only)
        core.position.set(0, rk.yB, 0); core.scale.set(R.plume.r0 * 0.55 * flick, Math.min(len, 45) * flick, R.plume.r0 * 0.55 * flick);
        outerMat.opacity = 0.55; coreMat.opacity = 0.9;
        // billowing exhaust clouds at the pad and along the plume (quality-gated)
        if (fx && L.fx > 0.2) {
          const base = -C.CANYON_DEPTH + 4, nearPad = rk.yB - base < len;
          if (nearPad && Math.random() < 0.9 * L.fx) for (let k = 0; k < 2; k++) { const a = Math.random() * 6.283; fx.emit({ x: R.x + Math.cos(a) * 20, y: base + Math.random() * 6, z: -(C.ROAD_LEN + R.z) + Math.sin(a) * 20, vx: Math.cos(a) * 22, vy: 3 + Math.random() * 4, vz: Math.sin(a) * 22, jitter: 6, jitterY: 3, life: 3.2, s0: 8, s1: 26, color: '#e8dcd0', alpha: 0.35, drag: 0.6, grav: -0.5 }); }
          if (Math.random() < 0.7 * L.fx) fx.emit({ x: R.x, y: rk.yB - 2, z: -(C.ROAD_LEN + R.z), vy: -40, jitter: 2, life: 0.6, s0: 3, s1: 9, color: '#ffc080', hdr: 2.5, alpha: 0.6, drag: 0.4 });
        }
      }
      // starfield + deep-blue zenith fade in with altitude
      const k = smooth(T.y0, T.y1, camY);
      sky.material.uniforms.night.value = k * 0.9; sky.material.uniforms.starAmt.value = (level.time.sky.stars || 0) + k * 1.4;
      fog.near = Math.max(fog.near, level.time.fog.near * (1 + k * 6)); fog.far = Math.max(fog.far, level.time.fog.far * (1 + k * 4));
      // the Roadster: far ahead and high, drifting with the car (so it hangs in the sky like a landmark) and slowly tumbling
      star.visible = s.phase === 'sky' || s.over;
      star.position.set(-140, Math.max(260, (s.y || 0) + 200), -((s.z || 0) + 1100)); star.rotation.set(0.35, t * 0.12, Math.sin(t * 0.2) * 0.3);
    },
  };
}

/* ---------- Starbase Catch (level 4): descending Super Heavy + Mechazilla ----------
   Separate builder so the launch-site visuals (stack, static arms, Roadster) stay untouched.
   Chopsticks, floodlights, landing-burn plume and the catch flash are render-only. */
function boosterOnly(R) {
  const g = new THREE.Group(), st = steel(), dark = new THREE.MeshStandardMaterial({ color: '#2a2c30', metalness: 0.4, roughness: 0.6 });
  const r = R.r, h = R.h;
  const boost = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32, 1), st); boost.position.y = h / 2; g.add(boost);
  const soot = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.006, r * 1.012, h * 0.28, 32, 1, true), dark); soot.position.y = h * 0.14; g.add(soot);
  for (let k = 1; k < 10; k++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.004, 0.08, 4, 32), st); ring.rotation.x = Math.PI / 2; ring.position.y = k * h / 10; g.add(ring); }
  const fins = [];
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4, fin = new THREE.Mesh(new THREE.BoxGeometry(3.6, 4.2, 0.32), dark);
    fin.position.set(Math.cos(a) * (r + 1.7), h - 4, Math.sin(a) * (r + 1.7)); fin.rotation.y = -a + Math.PI / 2; g.add(fin); fins.push({ mesh: fin, a });
  }
  const inter = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.98, r, 1.4, 32, 1), dark); inter.position.y = h - 0.4; g.add(inter);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.05, 1.8, 12, 1, true), dark);
  for (let k = 0; k < 13; k++) { const a = k / 13 * Math.PI * 2, rr = k < 3 ? 1.15 : r * 0.68; const m = bell.clone(); m.position.set(Math.cos(a) * rr, -0.85, Math.sin(a) * rr); g.add(m); }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData.fins = fins;
  return g;
}
function mechazilla(R, mountY) {
  const g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: '#3a3c42', metalness: 0.6, roughness: 0.55 }), T = R.tower;
  const H = T.h, w = T.r * 2, armY = T.armY != null ? T.armY : Math.max(40, (R.descent?.catchY || R.base) + R.h * 0.72);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(1.1, H, 1.1), dark); leg.position.set(sx * (w / 2 - 0.5), H / 2, sz * (w / 2 - 0.5)); g.add(leg); }
  for (let y = 4; y < H; y += 8) for (const ry of [0, Math.PI / 2]) { const br = new THREE.Mesh(new THREE.BoxGeometry(w, 0.45, 0.45), dark); br.rotation.y = ry;
    for (const sz of [-1, 1]) { const b2 = br.clone(); if (ry) b2.position.set(sz * (w / 2 - 0.5), y, 0); else b2.position.set(0, y, sz * (w / 2 - 0.5)); g.add(b2); } }
  // chopsticks: two tong arms pivoted at the tower, reaching toward the booster (local -X). Open = splayed, closed = clamped.
  const reach = T.x - 0.8, arms = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(-w / 2 + 0.4, armY, side * 2.2);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(reach, 2.2, 1.5), dark); beam.position.x = -reach / 2; pivot.add(beam);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(4.2, 5.5, 2.4), new THREE.MeshStandardMaterial({ color: '#5a616c', metalness: 0.55, roughness: 0.5 }));
    pad.position.set(-reach + 1.2, 0, 0); pivot.add(pad);
    // inner contact strip so the clamp reads clearly when closed
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.2, 2.6), new THREE.MeshStandardMaterial({ color: '#d8c878', metalness: 0.4, roughness: 0.4, emissive: '#a08040', emissiveIntensity: 0.35 }));
    lip.position.set(-reach + 2.8, 0, -side * 0.4); pivot.add(lip);
    g.add(pivot); arms.push(pivot);
  }
  // floodlights: warm lamps at the crown and mid-tower, plus additive cones down the pad
  const lamps = [];
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe8b0').multiplyScalar(4.0) });
  for (const [x, z, y] of [[-w / 2, -w / 2, H - 2], [w / 2, -w / 2, H - 2], [-w / 2, w / 2, H - 2], [w / 2, w / 2, H - 2], [0, 0, H + 0.6]]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 6), lampMat); lamp.position.set(x, y, z); g.add(lamp); lamps.push(lamp);
  }
  const fade = canvasTex(8, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const coneMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe2a0').multiplyScalar(0.5), map: fade, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
  const cones = [];
  for (const [x, z] of [[-w / 2, -w / 2], [w / 2, -w / 2], [-w / 2, w / 2], [w / 2, w / 2]]) {
    const cg = new THREE.ConeGeometry(20, 48, 16, 1, true); cg.translate(0, -24, 0);
    const cone = new THREE.Mesh(cg, coneMat.clone()); cone.position.set(x, H - 2, z); cone.rotation.x = 0.25 * Math.sign(z || 1); cone.userData.sky = false; g.add(cone); cones.push(cone);
    const up = new THREE.ConeGeometry(22, 56, 16, 1, true); up.translate(0, 28, 0);
    const skyC = new THREE.Mesh(up, coneMat.clone()); skyC.position.set(x, H - 2, z); skyC.rotation.x = -0.15 * Math.sign(z || 1); skyC.userData.sky = true; g.add(skyC); cones.push(skyC);
  }
  const flood = new THREE.PointLight('#ffe2b0', 7, 150, 1.6); flood.position.set(0, H - 2, 0); g.add(flood);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 2, 2.4, w + 2), dark); cap.position.y = H + 1.2; g.add(cap);
  g.traverse(o => { if (o.isMesh && o.material && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.set(T.x, mountY, T.dz || 0);
  return { group: g, arms, cones, armY };
}
export function buildStarbaseCatch(level, S, scene) {
  const C = S.C, R = level.air.rocket, T = level.time.space || { y0: 180, y1: 560 };
  const site = new THREE.Group(); site.position.set(R.x, 0, -(C.ROAD_LEN + R.z)); scene.add(site);
  site.add(mount(R, C.CANYON_DEPTH));
  const mz = mechazilla(R, 0); site.add(mz.group);
  const ship = boosterOnly(R); site.add(ship);
  const fadeTex = canvasTex(8, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.22, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const outerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb060').multiplyScalar(1.7), map: fadeTex, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
  const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#e8f4ff').multiplyScalar(3.0), transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
  const PL = R.plume.len, pc = new THREE.CylinderGeometry(R.plume.r0, R.plume.r0 + R.plume.spread * PL, PL, 32, 8, true); pc.translate(0, -PL / 2, 0);
  const outer = new THREE.Mesh(pc, outerMat), core = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true), coreMat); core.geometry.translate(0, -0.5, 0);
  site.add(outer, core);
  // Catch shockwave: expanding additive ring + a brief light flash at the chopsticks
  const shockMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff3c0').multiplyScalar(2.2), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
  const shock = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48), shockMat); shock.rotation.x = -Math.PI / 2; shock.visible = false; site.add(shock);
  const flash = new THREE.PointLight('#fff4c8', 0, 220, 1.6); flash.position.set(0, (R.descent?.catchY || R.base) + R.h * 0.5, 0); site.add(flash);
  const burnLight = new THREE.PointLight('#ffc888', 0, 340, 1.3); site.add(burnLight);
  let catchT = null, wasCaught = false;
  const OPEN = 0.62; // radians of splay when the arms are open
  return {
    site,
    update(s, t, fx, camY, sky, fog, L) {
      const rk = S.rocketAt(s);
      ship.position.y = rk.yB;
      // grid fins cant a little while descending, flatten once caught
      const cant = rk.caught ? 0 : (rk.lit ? 0.28 : 0.12);
      for (const f of ship.userData.fins) f.mesh.rotation.z = cant;
      const close = rk.caught ? 1 : (rk.lit ? clamp(1 - (rk.yB - (R.descent?.catchY || R.base)) / 90, 0, 1) : 0);
      const ang = OPEN * (1 - close * close * (3 - 2 * close));
      mz.arms[0].rotation.y = -ang; mz.arms[1].rotation.y = ang;
      // floodlight cones breathe slightly; sky-wash cones stay much dimmer so they never white-out the frame
      for (const c of mz.cones) {
        const base = c.userData.sky ? 0.045 : 0.10;
        c.material.opacity = base + Math.sin(t * 2.1 + c.position.x) * (c.userData.sky ? 0.01 : 0.02);
      }
      const lit = rk.lit && rk.plume > 0, flick = 0.9 + Math.sin(t * 37) * 0.05 + Math.sin(t * 61) * 0.05;
      outer.visible = core.visible = lit;
      burnLight.position.set(0, rk.yB + 2, 0); burnLight.intensity = lit ? 11 * flick : 0;
      if (lit) {
        const len = rk.plume; outer.position.set(0, rk.yB, 0); outer.scale.set(1, len / PL, 1);
        core.position.set(0, rk.yB, 0); core.scale.set(R.plume.r0 * 0.5 * flick, Math.min(len, 36) * flick, R.plume.r0 * 0.5 * flick);
        outerMat.opacity = 0.62; coreMat.opacity = 0.95;
        if (fx && L.fx > 0.2 && Math.random() < 0.75 * L.fx) fx.emit({ x: R.x, y: rk.yB - 2, z: -(C.ROAD_LEN + R.z), vy: -36, jitter: 2, life: 0.5, s0: 2.5, s1: 8, color: '#ffe8c0', hdr: 2.8, alpha: 0.65, drag: 0.4 });
      }
      if (rk.caught && !wasCaught) {
        wasCaught = true; catchT = t;
        shock.position.set(0, (R.descent?.catchY || R.base) + 2, 0); shock.visible = true;
        if (fx) for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2; fx.emit({ x: R.x + Math.cos(a) * 8, y: (R.descent?.catchY || R.base) + 6, z: -(C.ROAD_LEN + R.z) + Math.sin(a) * 8, vx: Math.cos(a) * 28, vy: 4, vz: Math.sin(a) * 28, jitter: 4, life: 0.9, s0: 3, s1: 10, color: '#fff4c8', hdr: 2.4, alpha: 0.7, drag: 0.8 }); }
      }
      if (catchT != null) {
        const u = Math.min(1, Math.max(0, (t - catchT) / 0.9)), rad = 6 + u * 70;
        shock.scale.set(rad, rad, 1); shockMat.opacity = (1 - u) * 0.7; flash.intensity = (1 - u) * 18;
        if (u >= 1) { shock.visible = false; flash.intensity = 0; catchT = null; }
      }
      // Stars come in early (already rich on the runway / jump), independent of the camera's space tilt.
      const k = smooth(30, 200, camY);
      const u = sky.material.uniforms;
      u.night.value = 0.5 + k * 0.45; u.starAmt.value = (level.time.sky.stars || 0) + 0.3 + k * 0.85;
      if (u.starRich) { u.starRich.value = 1; u.starTime.value = t; u.horizonGlow.value = 0.52; }
      fog.near = Math.max(fog.near, level.time.fog.near * (1 + k * 3)); fog.far = Math.max(fog.far, level.time.fog.far * (1 + k * 2.2));
    },
  };
}

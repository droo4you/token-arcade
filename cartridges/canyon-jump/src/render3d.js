/* Canyon Jump 3D renderer (three.js / WebGL). A pure view of sim state: main.js keeps the sim, input,
   HUD, audio and arcade bridge, and calls CJRender3D.render() once per frame with the same state the
   2D renderer used. Loaded as an ES module; publishes window.CJRender3D = { ready | failed }.
   Quality: a ladder of levels (LEVELS below) picked by an adaptive governor that watches real frame times and steps
   down (render scale -> bloom -> shadows -> MSAA/post -> clouds/particles -> draw distance) under ~50 fps, and back
   up when there is sustained headroom. The drawing buffer is always capped (pixel ratio <= 1.5 and ~2.1 MP), so a
   Retina / 4K window never renders 6+ MP. Render-only: the sim never sees any of this.
   ?q=1 pins the top level, ?q=0 the old mid-phone look (no shadows / post, 1x); ?ql=N pins level N; ?debug=1 shows
   an FPS / level overlay (drawn by main.js from CJRender3D.stats). If WebGL2, a shader or the context fails, or the
   lowest level still can't hold ~20 fps, CJRender3D flips to { failed } and main.js falls back to the 2D renderer. */
import * as THREE from '../vendor/three/three.module.min.js';
import { EffectComposer } from '../vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from '../vendor/three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from '../vendor/three/addons/postprocessing/OutputPass.js';
import { buildWorld, terrainHeight } from './3d/world.js';
import { buildCar } from './3d/car.js';
import * as P from './3d/props.js';
import { createParticles, createClouds, createStreaks } from './3d/fx.js';
import { clamp, damp, lerp, smooth, rng } from './3d/util.js';
import { makeBend, bendScene, buildStarbase, buildStarbaseCatch } from './3d/starbase.js';

const S = window.CJSim, C = S.C, LV = window.CJLevels;
const params = new URLSearchParams(location.search);

function fail(why) {
  window.CJRender3D = { failed: true, why }; console.warn('[canyon-jump] 3D renderer unavailable, using 2D:', why);
  const c = document.getElementById('gl'); if (c && c.style) c.style.display = 'none';
}

/* Quality ladder, cheapest first. px = drawing-buffer pixel budget, pr = max pixel ratio, msaa = samples (post only),
   post = composer (grade/vignette + MSAA), shadow = sun shadow map size (0 = blob only), clouds/fx = fraction of cloud
   puffs / particle emission, dist = roadside scenery draw distance (m). */
export const LEVELS = [
  { name: 'L0 min', px: 0.5e6, pr: 1, msaa: 0, bloom: 0, post: 0, shadow: 0, clouds: 0.3, fx: 0.4, dist: 800 },
  { name: 'L1 low', px: 0.9e6, pr: 1, msaa: 0, bloom: 0, post: 0, shadow: 0, clouds: 0.45, fx: 0.5, dist: 1100 },
  { name: 'L2 mid', px: 1.0e6, pr: 1.5, msaa: 4, bloom: 0, post: 1, shadow: 1024, clouds: 0.6, fx: 0.8, dist: 1400 },
  { name: 'L3 high-', px: 1.0e6, pr: 1.5, msaa: 4, bloom: 1, post: 1, shadow: 2048, clouds: 0.75, fx: 1, dist: 1700 },
  { name: 'L4 high', px: 1.45e6, pr: 1.5, msaa: 4, bloom: 1, post: 1, shadow: 2048, clouds: 0.85, fx: 1, dist: 1700 },
  { name: 'L5 full', px: 2.1e6, pr: 1.5, msaa: 4, bloom: 1, post: 1, shadow: 2048, clouds: 1, fx: 1, dist: 1700 },
];
const TOP = LEVELS.length - 1;
/* Starting level from GPU / device hints (the governor corrects it within a few seconds either way). */
function startLevel(renderer) {
  let gpu = '';
  try { const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch (e) { /* hidden */ }
  const g = gpu.toLowerCase(), touch = (navigator.maxTouchPoints || 0) > 0 && Math.min(screen.width, screen.height) < 900;
  let lv = 3, why = 'default';
  if (/swiftshader|llvmpipe|software|softpipe|microsoft basic/.test(g)) { lv = 0; why = 'software GL'; }
  else if (touch) { lv = 3; why = 'phone/tablet'; }
  else if (/nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|amd radeon\(tm\) rx|arc a/.test(g)) { lv = TOP; why = 'discrete GPU'; }
  else if (/apple m\d|apple gpu|apple/.test(g)) { lv = 4; why = 'Apple GPU'; }
  else if (/intel|iris|uhd|hd graphics|mali|adreno|powervr|radeon/.test(g)) { lv = 2; why = 'integrated GPU'; }
  return { lv, why, gpu };
}

function init() {
  const canvas = document.getElementById('gl');
  if (!canvas) return fail('no #gl canvas');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false, failIfMajorPerformanceCaveat: params.get('ql') == null && params.get('q') == null });
  } catch (e) { return fail(String(e && e.message || e)); }
  if (!renderer.capabilities.isWebGL2) return fail('WebGL2 required');
  // Half-float render targets (bloom / MSAA composer) need a renderable float format; without one, post is skipped.
  const floatRT = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  let dead = null; // set when the context is lost or a shader fails: main.js then draws the 2D world
  renderer.debug.onShaderError = (gl, program, vs, fs) => { dead = 'shader compile/link failed'; try { console.error('[canyon-jump] shader error', gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)); } catch (e) { /* ignore */ } };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); dead = 'WebGL context lost'; }, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;

  const level = window.CJLevel || LV.get(LV.DEFAULT); // chosen by src/level-select.js (Free Play) — the arcade page stays on the default
  renderer.toneMappingExposure = level.time.exposure;
  const world = buildWorld(level, S, renderer);
  const { scene, sun, sky } = world;
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.25, 6000);
  const car = buildCar(level, { renderer }); scene.add(car.group);
  const fx = createParticles(1100); scene.add(fx.points);

  /* ---------- dynamic objects: obstacles, pickups, sky traffic (instanced pools) ---------- */
  // Road obstacles read at distance: they take ~45% less haze than the scenery and get a soft warm rim on the silhouette.
  const readable = (m, extra) => { m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1.0, 0.86, 0.7) * pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.5) * 0.32;' + (extra || ''))
      .replace('#include <fog_fragment>', '#ifdef USE_FOG\n float fogFactor = smoothstep(fogNear, fogFar, vFogDepth) * 0.55;\n gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);\n#endif'); }; m.customProgramCacheKey = () => 'cj-readable-' + (extra ? 'x' : ''); return m; };
  const vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const vcFlat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
  const vcFlatT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
  const glowMat = (hex, k) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.6, emissive: hex, emissiveIntensity: k, envMapIntensity: 1.3 });
  const coneMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  readable(coneMat, '\n totalEmissiveRadiance += vec3(step(0.8, vColor.b)) * 0.6;');
  const pool = (geo, mat, max, shadow = true) => { const m = new THREE.InstancedMesh(geo, mat, max); m.count = 0; m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
  const skin = level.obstacles, pal = level.palette;
  const OB = {
    cactus: pool(P.SKINS[skin.cactus](pal.cactus, 3, 0.95), readable(vc), 96),
    rock: pool(P.SKINS[skin.rock](pal.rock, 5, 1.25), readable(vcFlat), 96),
    tumbleweed: pool(P.SKINS[skin.tumbleweed](9), readable(vcFlatT), 96),
    cone: pool(P.SKINS[skin.cone](), coneMat, 96),
  };
  const PK = {
    orb: pool(P.coin(), glowMat(level.pickups.orb, 1.6), 256),
    air: pool(P.airCan(), glowMat(level.pickups.air, 1.8), 64),
  };
  // Starbase Booster Chunk: a jagged white-hot shard (distinct from the round orb and the AIR can)
  if (level.air?.rocket?.chunks) { const g = new THREE.IcosahedronGeometry(1.15, 0); g.scale(1.5, 0.7, 1); PK.booster = pool(g, glowMat('#ff7a1a', 2.6), 8); }
  if (level.air?.rocket?.surge) { const g = new THREE.BoxGeometry(0.45, 2.8, 2.2); PK.surge = pool(g, glowMat('#9fffd0', 3.6), 4); }
  const padTex = P.padTexture();
  const padMat = new THREE.MeshBasicMaterial({ map: padTex, color: new THREE.Color(level.pickups.pad).multiplyScalar(2.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, fog: true });
  const padGeo = new THREE.PlaneGeometry(2.9, 7.5); padGeo.rotateX(-Math.PI / 2);
  PK.pad = pool(padGeo, padMat, 48, false); PK.pad.receiveShadow = false; PK.pad.renderOrder = 2;
  // Sky traffic: bird bodies + separately flapping wings; jets with emissive nav lights; gold-foil satellites; rings.
  const birdMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
  const navMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.25, envMapIntensity: 1.2 });
  navMat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float nav = step(0.95, max(vColor.r, vColor.g)) * step(vColor.b, 0.05) + step(0.99, min(min(vColor.r, vColor.g), vColor.b));\n totalEmissiveRadiance += vColor.rgb * nav * 6.0;'); };
  const satMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.7, envMapIntensity: 1.6, flatShading: true });
  const balloonMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, flatShading: true, emissive: '#ffffff', emissiveIntensity: 0.06 });
  const BALLOON_DRAW = level.air?.balloon?.drawR || 6;
  const ringGeo = P.ring(C.RING_R);
  const ringMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.5, emissive: '#ffb22e', emissiveIntensity: 1.6 });
  const riskyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.5, color: '#ff9ef0', emissive: '#ff4fd8', emissiveIntensity: 2.0 });
  const SK = { bird: pool(P.SKINS[level.skyObjects.bird](), birdMat, 64), wingR: pool(P.wing(1), birdMat, 64), wingL: pool(P.wing(-1), birdMat, 64),
    plane: pool(P.SKINS[level.skyObjects.plane](), navMat, 32), satellite: pool(P.SKINS[level.skyObjects.satellite](), satMat, 32),
    balloon0: pool(P.SKINS[level.skyObjects.balloon](0), balloonMat, 24), balloon1: pool(P.SKINS[level.skyObjects.balloon](1), balloonMat, 24),
    balloon2: pool(P.SKINS[level.skyObjects.balloon](2), balloonMat, 24), balloon3: pool(P.SKINS[level.skyObjects.balloon](3), balloonMat, 24),
    ring: pool(ringGeo, ringMat, 64, false), ringRisky: pool(ringGeo, riskyMat, 64, false) };
  // Level 2+ traffic: tour helicopters (4 liveries + a spinning rotor pool) and gliding condors. Only built when the level uses them.
  const usesAir = t => (level.air?.bands || []).some(b => b.type === t) || (t === 'condor' && level.air?.updraft);
  if (usesAir('heli')) { for (let h = 0; h < 4; h++) SK['heli' + h] = pool(P.heli(h), navMat, 16); SK.rotor = pool(P.heliRotor(), birdMat, 64, false); }
  if (usesAir('condor')) SK.condor = pool(P.condor(), birdMat, 64);
  // Updraft columns: tall open cylinders with a scrolling dusty shimmer (additive, no depth write) + rising dust motes.
  let draftMesh = null, draftTex = null, shimmer = null, shimTex = null;
  if (level.air?.updraft) {
    draftTex = canvasTexLocal(64, 256, (g, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x += 2) { const v = (0.5 + 0.5 * Math.sin(y * 0.11 + Math.sin(x * 0.2) * 3)) * Math.sin(Math.PI * y / h); g.fillStyle = `rgba(255,255,255,${(v * v * 0.9).toFixed(3)})`; g.fillRect(x, y, 2, 1); } });
    draftTex.wrapS = draftTex.wrapT = THREE.RepeatWrapping; draftTex.repeat.set(3, 2);
    const cg = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true); cg.translate(0, 0.5, 0);
    draftMesh = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd6a0').multiplyScalar(0.045), alphaMap: draftTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true }), 24);
    draftMesh.count = 0; draftMesh.frustumCulled = false; draftMesh.renderOrder = 4; scene.add(draftMesh);
    shimTex = draftTex.clone(); shimTex.needsUpdate = true; shimTex.repeat.set(5, 3);
    shimmer = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb070').multiplyScalar(0.11), alphaMap: shimTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true }), 24);
    shimmer.count = 0; shimmer.frustumCulled = false; shimmer.renderOrder = 5; scene.add(shimmer);
  }
  function canvasTexLocal(w, h, draw) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); return t; }
  const rr = rng(77);
  const FAR = C.ROAD_LEN + C.CANYON_W;
  const clouds = createClouds({ count: 120, z0: C.ROAD_LEN - 300, z1: FAR + 14000, yMin: 40, yMax: 240, xSpan: 650, top: level.time.clouds?.top || '#ffd9cf', bottom: level.time.clouds?.bottom || '#a0709f', rand: rr });
  scene.add(clouds.mesh);
  // Twin Falls gorge mist / spray: soft billboards low in the canyon (quality-scaled with clouds).
  const mistDen = level.canyon?.mist?.density ?? 0;
  const mist = mistDen > 0 ? createClouds({
    count: Math.round(16 * mistDen), seed: 41, size: 0.4,
    z0: C.ROAD_LEN + 120, z1: C.ROAD_LEN + C.CANYON_W - 120,
    yMin: -C.CANYON_DEPTH + 3, yMax: -C.CANYON_DEPTH + 22,
    xSpan: 500, top: '#e8f4f8', bottom: '#8ab4bc', rand: rng(41),
  }) : null;
  if (mist) { mist.mesh.renderOrder = 3; mist.material.uniforms.fade.value = 0.55; scene.add(mist.mesh); }
  const streaks = createStreaks(170, rr); scene.add(streaks.mesh);
  // glow halos for pickups (additive sprites): keep the "glow" readable in the no-bloom tier too
  const haloTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();
  const haloMat = c => new THREE.MeshBasicMaterial({ map: haloTex, color: new THREE.Color(c).multiplyScalar(0.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
  const haloGeo = new THREE.PlaneGeometry(1.9, 1.9);
  const HALO = { orb: pool(haloGeo, haloMat(level.pickups.orb), 256, false), air: pool(haloGeo, haloMat(level.pickups.air), 64, false) };
  HALO.orb.renderOrder = HALO.air.renderOrder = 3;
  if (PK.booster) { HALO.booster = pool(haloGeo, haloMat('#ff8a2a'), 8, false); HALO.booster.renderOrder = 3; }
  if (PK.surge) { HALO.surge = pool(haloGeo, haloMat('#b8ffe0'), 4, false); HALO.surge.renderOrder = 3; }
  // Catch Boost beacon: a big cyan-gold fly-through gate + glow pillar + approach chevrons (one pickup, so a group not a pool).
  let surgeBeacon = null;
  if (level.air?.rocket?.surge) {
    surgeBeacon = new THREE.Group();
    const addMat = (hex, k, op) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
    const gate = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.38, 12, 40), addMat('#7dffbf', 2.4, 0.95));
    gate.rotation.x = Math.PI / 2; surgeBeacon.add(gate);
    const gateGold = new THREE.Mesh(new THREE.TorusGeometry(9.4, 0.16, 8, 40), addMat('#ffe28a', 2.0, 0.8));
    gateGold.rotation.x = Math.PI / 2; surgeBeacon.add(gateGold);
    const core = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 10), addMat('#e8fff6', 3.0, 0.95)); surgeBeacon.add(core);
    const pillarTex = canvasTexLocal(8, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 26, 10, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color('#7dffbf').multiplyScalar(1.6), map: pillarTex, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true }));
    pillar.position.y = 2; surgeBeacon.add(pillar);
    // Chevrons on the approach side (local +Z = toward the player) so the gate reads as something to fly through.
    const chevMat = addMat('#ffe28a', 1.8, 0.9);
    for (const [cz, s] of [[7, 1], [13, 0.82], [18.5, 0.68]]) {
      const ch = new THREE.Group();
      const arm = new THREE.BoxGeometry(3.6, 0.28, 0.28);
      const a = new THREE.Mesh(arm, chevMat), b = new THREE.Mesh(arm, chevMat);
      a.rotation.z = 0.55; b.rotation.z = -0.55; a.position.x = -1.2; b.position.x = 1.2;
      ch.add(a, b); ch.position.z = cz; ch.scale.setScalar(s); surgeBeacon.add(ch);
    }
    surgeBeacon.visible = false; surgeBeacon.traverse(o => { if (o.isMesh) o.renderOrder = 6; });
    scene.add(surgeBeacon);
  }
  // Level 3 (Starbase): launch site + plume + starfield, and the render-only winding road (every built-in material bends).
  const site = level.air?.rocket ? (level.air.rocket.descent ? buildStarbaseCatch(level, S, scene) : buildStarbase(level, S, scene)) : null;
  const bend = makeBend(level), bx = z => bend ? bend.B(z) : 0;
  if (bend) bendScene(scene, bend, [fx.material], car.group);

  const o3 = new THREE.Object3D();
  function put(mesh, x, y, z, ry = 0, rx = 0, rz = 0, s = 1) { o3.position.set(x, y, -z); o3.rotation.set(rx, ry, rz); o3.scale.setScalar(s); o3.updateMatrix(); mesh.setMatrixAt(mesh.count++, o3.matrix); }
  function putBill(mesh, x, y, z, s = 1) { o3.position.set(x, y, -z); o3.quaternion.copy(camera.quaternion); o3.scale.setScalar(s); o3.updateMatrix(); mesh.setMatrixAt(mesh.count++, o3.matrix); o3.rotation.set(0, 0, 0); }

  function updateDynamic(s, t) {
    for (const k in OB) OB[k].count = 0; for (const k in PK) PK[k].count = 0; for (const k in SK) SK[k].count = 0; HALO.orb.count = HALO.air.count = 0; if (HALO.booster) HALO.booster.count = 0; if (HALO.surge) HALO.surge.count = 0;
    const z0 = s.z - 30, z1 = s.z + 700;
    for (const o of s.obstacles) {
      if (o.z < z0) continue; if (o.z > z1) break;
      const m = OB[o.type]; if (!m || m.count >= m.instanceMatrix.count) continue;
      const x = S.obstacleX(o, s.t), ph = o.phase;
      if (o.type === 'tumbleweed') put(m, x, 0.8 + Math.abs(Math.sin(s.t * 3 + ph)) * 0.35, o.z, ph, -s.t * 4 - ph, Math.sin(s.t * 1.7 + ph) * 0.4);
      else if (o.type === 'cactus') put(m, x, 0, o.z, ph, o.hit ? -0.5 : 0, 0, 1);
      else if (o.type === 'rock') put(m, x, 0, o.z, ph);
      else put(m, x, 0, o.z, ph, o.hit ? -1.2 : 0);
    }
    const bob = Math.sin(t * 3) * 0.12;
    for (const p of s.pickups) {
      if (p.z < z0) continue; if (p.z > z1) break; if (p.taken) continue;
      const x = S.laneX(p.lane);
      if (p.type === 'pad') put(PK.pad, x, 0.035, p.z);
      else if (p.type === 'air') { put(PK.air, x, 1.45 + bob, p.z, t * 2.2, 0, 0, 1.45); putBill(HALO.air, x, 1.5 + bob, p.z, 1.7); }
      else { put(PK.orb, x, 1.2 + bob, p.z, t * 3 + p.z * 0.1, 0, 0, 1.15); putBill(HALO.orb, x, 1.2 + bob, p.z, 1.1); }
    }
    for (const p of s.skyPickups) {
      if (p.taken || p.z < z0 || p.z > z1) continue;
      if (p.type === 'air') { put(PK.air, p.x, p.y, p.z, t * 2.2, 0, 0, 1.6); putBill(HALO.air, p.x, p.y, p.z, 2); }
      else if (p.type === 'booster') { if (PK.booster) { put(PK.booster, p.x, p.y + Math.sin(t * 4 + p.z) * 0.3, p.z, t * 3.1, t * 2.3, 0.4, 1.3); putBill(HALO.booster, p.x, p.y, p.z, 4.2); } }
      else if (p.type === 'surge') { if (PK.surge) { const pulse = 1.15 + Math.sin(t * 5 + p.z) * 0.12; put(PK.surge, p.x, p.y + Math.sin(t * 4 + p.z) * 0.2, p.z, 0.3, t * 1.8, Math.sin(t * 2) * 0.2, pulse); putBill(HALO.surge, p.x, p.y, p.z, 14 + Math.sin(t * 5) * 1.2); } }
      else { put(PK.orb, p.x, p.y, p.z, t * 3, 0, 0, 1.6); putBill(HALO.orb, p.x, p.y, p.z, 1.6); }
    }
    if (surgeBeacon) {
      const sg = s.skyPickups.find(p => p.type === 'surge' && !p.taken);
      if (sg) {
        const pulse = 1 + Math.sin(t * 5.2) * 0.07;
        surgeBeacon.visible = true;
        surgeBeacon.position.set(sg.x + bx(sg.z), sg.y, -sg.z);
        surgeBeacon.scale.setScalar(pulse);
        surgeBeacon.rotation.y = Math.sin(t * 0.9) * 0.1;
      } else surgeBeacon.visible = false;
    }
    for (const o of s.sky) {
      if (o.z < z0 || o.z > z1 || o.hit) continue;
      const p = S.skyObjPos(o, s.t);
      if (o.type === 'balloon') { const m = SK['balloon' + ((o.hue || 0) % 4)]; if (m.count < m.instanceMatrix.count) put(m, p.x, p.y, o.z, s.t * 0.05 + o.phase, 0, Math.sin(s.t * 0.4 + o.phase) * 0.04, BALLOON_DRAW); continue; }
      if (o.type === 'heli') { const m = SK['heli' + ((o.hue || 0) % 4)]; if (!m || m.count >= m.instanceMatrix.count) continue;
        const cv = Math.cos(s.t * o.rate + o.phase), lean = -cv * 0.16, yaw = -Math.PI / 2 * clamp(cv * 3, -1, 1) * 0.8;
        put(m, p.x, p.y, o.z, yaw, 0.06, lean, 1); put(SK.rotor, p.x, p.y + 1.7, o.z, s.t * 28 + o.phase, 0, lean * 0.5, 1); continue; }
      if (o.type === 'condor') { const m = SK.condor; if (!m || m.count >= m.instanceMatrix.count) continue;
        const a = s.t * o.rate + o.phase; put(m, p.x, p.y, o.z, Math.PI - Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.35, 1.25); continue; }
      const m = SK[o.type]; if (!m) continue;
      if (o.type === 'bird') { // body bobs with the downstroke; wings flap around the shoulders
        const ph = s.t * 7 + o.phase, flap = Math.sin(ph) * 0.75 + 0.15, bank = Math.cos(s.t * 1.3 + o.phase) * 0.25, k = 1.25;
        put(m, p.x, p.y - Math.sin(ph) * 0.08, o.z, Math.PI, 0, bank, k);
        o3.position.set(p.x, p.y - Math.sin(ph) * 0.08, -o.z); o3.rotation.set(0, Math.PI, bank); o3.scale.setScalar(k); o3.updateMatrix();
        const body = o3.matrix.clone();
        for (const [w, sgn] of [[SK.wingR, 1], [SK.wingL, -1]]) { o3.position.set(sgn * 0.22, 0.05, 0); o3.rotation.set(0, 0, sgn * flap); o3.scale.setScalar(1); o3.updateMatrix(); w.setMatrixAt(w.count++, body.clone().multiply(o3.matrix)); }
      } else if (o.type === 'plane') {
        put(m, p.x, p.y, o.z, Math.PI, 0, Math.sin(s.t * 0.35 + o.phase) * 0.18, 1);
        if (o.z - s.z < 420 && o.z - s.z > -10 && Math.random() < 0.9) for (const ex of [-1.05, 1.05]) fx.emit({ x: p.x - ex, y: p.y + 0.35, z: -(o.z + 3.4), vz: -14, jitter: 0.4, life: 1.6, s0: 0.5, s1: 2.6, color: '#fff6f0', alpha: 0.28, drag: 0.3 });
      } else put(m, p.x, p.y, o.z, s.t * 0.25 + o.phase, 0.35, Math.sin(s.t * 0.2 + o.phase) * 0.2, 1.1);
    }
    for (const g of s.rings) {
      if (g.taken || g.z < z0 || g.z > z1) continue;
      const m = g.risky ? SK.ringRisky : SK.ring, pulse = 1 + Math.sin(t * 5 + g.z) * 0.04;
      put(m, g.x, g.y, g.z, 0, 0, t * 0.8 + g.z, pulse);
    }
    if (draftMesh) { draftMesh.count = 0;
      shimmer.count = 0;
      for (const d of s.drafts || []) { if (d.z < z0 - 40 || d.z > z1 + 300 || draftMesh.count >= 24) continue; const spent = d.gain >= (d.max || 1e9) ? 0.35 : 1;
        o3.position.set(d.x, d.bottom, -d.z); o3.rotation.set(0, t * 0.25 + d.z, 0); o3.scale.set(d.r * 0.6 * spent, d.top - d.bottom, d.r * 0.6 * spent); o3.updateMatrix(); draftMesh.setMatrixAt(draftMesh.count++, o3.matrix);
        // Gorge thermals also get an inner heat-shimmer core (brighter, faster scroll) so they read from far away.
        if (d.gorge && shimmer.count < 24) { o3.rotation.set(0, -t * 0.6 + d.z, 0); o3.scale.set(d.r * 0.32 * spent, d.top - d.bottom, d.r * 0.32 * spent); o3.updateMatrix(); shimmer.setMatrixAt(shimmer.count++, o3.matrix); } }
      draftMesh.instanceMatrix.needsUpdate = true; shimmer.instanceMatrix.needsUpdate = true; draftTex.offset.y = -t * 0.35; shimTex.offset.y = -t * 1.1; }
    for (const g of [OB, PK, SK, HALO]) for (const k in g) g[k].instanceMatrix.needsUpdate = true;
    padTex.offset.y = -t * 1.6;
  }

  /* ---------- post-processing ---------- */
  const GradeShader = {
    uniforms: { tDiffuse: { value: null }, vignette: { value: 0.42 }, boost: { value: 0 }, flash: { value: 0 }, time: { value: 0 }, aspect: { value: 1.7 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse; uniform float vignette, boost, time, aspect; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time) * 43758.5453); }
      void main() {
        vec2 d = vUv - 0.5; float r = length(d * vec2(aspect, 1.0)) / aspect * 1.6;
        float ca = boost * 0.004 * r;                          // chromatic split on boost, edges only
        vec3 c = vec3(texture2D(tDiffuse, vUv - d * ca).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + d * ca).b);
        c *= mix(1.0, smoothstep(1.25, 0.25, r), vignette);    // vignette
        c += (h(vUv * 911.0) - 0.5) * 0.012;                   // fine grain (breaks banding in the sky)
        gl_FragColor = vec4(c, 1.0);
      }`,
  };
  let composer = null, bloom = null, grade = null, tier = -1, prNow = 1;
  function buildComposer(w, h, pr, L) {
    const rt = new THREE.WebGLRenderTarget(Math.round(w * pr), Math.round(h * pr), { type: THREE.HalfFloatType, samples: L.msaa });
    composer = new EffectComposer(renderer, rt); composer.setPixelRatio(pr); composer.setSize(w, h);
    composer.addPass(new RenderPass(scene, camera));
    bloom = L.bloom ? new UnrealBloomPass(new THREE.Vector2(w, h), 0.55, 0.55, 1.0) : null; if (bloom) composer.addPass(bloom);
    grade = new ShaderPass(GradeShader); composer.addPass(grade);
    composer.addPass(new OutputPass());
  }
  function disposeComposer() {
    if (!composer) return;
    composer.renderTarget1.dispose(); composer.renderTarget2.dispose();
    for (const p of composer.passes) p.dispose?.();
    composer = null; bloom = null; grade = null;
  }
  const cloudTotal = clouds.mesh.geometry.instanceCount;
  const mistTotal = mist ? mist.mesh.geometry.instanceCount : 0;
  let shadowOn = null, shadowSize = 0;
  function applyLevel(lv, w, h) {
    const L = LEVELS[lv], prevTier = tier; tier = lv;
    // Drawing-buffer cap: pixel ratio <= L.pr and total pixels <= L.px, whatever the window size or devicePixelRatio.
    const pr = Math.max(0.35, Math.min(window.devicePixelRatio || 1, L.pr, Math.sqrt(L.px / Math.max(1, w * h))));
    prNow = pr; renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
    const sh = L.shadow > 0;
    if (sh !== shadowOn) { // toggling shadows recompiles the lit materials: only do it when it actually changes
      shadowOn = sh; sun.castShadow = sh; renderer.shadowMap.enabled = sh;
      scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.needsUpdate = true; }); });
    }
    if (sh && L.shadow !== shadowSize) { shadowSize = L.shadow; sun.shadow.mapSize.set(L.shadow, L.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    disposeComposer();
    if (L.post && floatRT) buildComposer(w, h, pr, L);
    clouds.mesh.geometry.instanceCount = Math.max(1, Math.round(cloudTotal * L.clouds));
    if (mist) mist.mesh.geometry.instanceCount = Math.max(0, Math.round(mistTotal * L.clouds));
    world.setDrawDistance(L.dist);
    stats.level = L.name; stats.pr = pr; stats.buf = `${renderer.domElement.width}x${renderer.domElement.height}`; stats.mpx = renderer.domElement.width * renderer.domElement.height / 1e6;
    if (prevTier !== lv) stats.log.push(`${(performance.now() / 1000).toFixed(1)}s ${prevTier < 0 ? 'start' : prevTier > lv ? 'down' : 'up'} -> ${L.name} (${stats.buf})`);
    if (stats.log.length > 8) stats.log.shift();
  }

  /* ---------- adaptive quality governor (render-only) ----------
     Frame times come from the render loop's own clock. After a level change it waits 1.2 s (shader compiles, resized
     targets), then judges 1.5 s windows by a trimmed mean (slowest 5% of frames dropped, so one hitch isn't a verdict).
     < 50 fps: step down (two steps under 32 fps), and that level becomes the ceiling. >= 58 fps for 8 s straight: step
     up one, never above the ceiling. Two steps in a row that buy nothing (e.g. a 30 Hz low-power cap or a CPU-bound
     machine) are undone and the governor stops. Still under 20 fps at the bottom for two windows: 2D fallback. */
  const sl = startLevel(renderer);
  const qp = params.get('q'), qlp = params.get('ql');
  const fixedLv = qlp != null && qlp !== '' && isFinite(+qlp) ? clamp(Math.round(+qlp), 0, TOP) : qp != null ? (+qp ? TOP : 1) : null;
  const qsp = params.get('qs'); // testing: governed, but start at level N
  if (qsp != null && isFinite(+qsp)) { sl.lv = clamp(Math.round(+qsp), 0, TOP); sl.why = '?qs'; }
  const gov = { lv: fixedLv ?? sl.lv, fixed: fixedLv != null, ceil: TOP, settle: 1.2, buf: [], acc: 0, good: 0, long: 0, noGain: 0, lastFps: 0, lastDir: 0, slowBottom: 0, stopped: false, fps: 0 };
  function govern(ms) {
    if (gov.fixed || ms <= 0) return;
    // A lone long frame (tab switch, shader compile) is not a sample; three in a row means the machine really is that slow.
    if (ms > 250) { if (++gov.long < 3) return; ms = Math.min(ms, 1000); } else gov.long = 0;
    if (gov.settle > 0) { gov.settle -= ms / 1000; return; }
    gov.buf.push(ms); gov.acc += ms; if (gov.acc < 1500) return;
    const sorted = gov.buf.slice().sort((x, y) => x - y), keep = sorted.slice(0, Math.max(1, Math.floor(sorted.length * 0.95)));
    const fps = 1000 / (keep.reduce((x, y) => x + y, 0) / keep.length); gov.fps = fps; gov.buf.length = 0; gov.acc = 0;
    if (gov.lastDir < 0) { // did the last step down help?
      if (fps < gov.lastFps * 1.06) gov.noGain++; else gov.noGain = 0;
      if (gov.noGain >= 2 && !gov.stopped && fps >= 25) { gov.stopped = true; set(Math.min(gov.ceil, gov.lv + 2), 0); stats.log.push('no gain from lower levels: holding'); return; }
    }
    gov.lastDir = 0; gov.lastFps = fps;
    if (gov.lv === 0 && fps < 20) { if (++gov.slowBottom >= 2) dead = `under 20 fps at the lowest 3D level (${fps.toFixed(0)} fps)`; } else gov.slowBottom = 0;
    if (gov.stopped) return;
    if (fps < 50 && gov.lv > 0) { gov.ceil = Math.min(gov.ceil, gov.lv - 1); set(Math.max(0, gov.lv - (fps < 32 ? 2 : 1)), -1); gov.good = 0; }
    else if (fps >= 58) { gov.good += 1.5; if (gov.good >= 8 && gov.lv < gov.ceil) { set(gov.lv + 1, 1); gov.good = 0; } }
    else gov.good = 0;
  }
  function set(lv, dir) { gov.lv = lv; gov.lastDir = dir; gov.settle = 1.2; gov.buf.length = 0; gov.acc = 0; }

  /* ---------- camera ---------- */
  const cam = { x: 0, y: 2.4, offZ: -7, fov: 60, lookY: 1, init: false, frozenZ: null, lastPhase: '' };
  const tmpV = new THREE.Vector3();
  function updateCamera(s, view, G, dt, W, H) {
    const title = G.screen === 'title', sky = s.phase === 'sky' || (s.over && (s.reason === 'landed' || s.reason === 'air' || s.reason === 'botched') && s.phase !== 'road');
    const spd = s.phase === 'road' ? s.v : s.m;
    const spdK = clamp((spd - 36) / 74, 0, 1);
    let tx, ty, tz, lx, ly, lz, fov;
    const runUp = s.phase === 'road' ? smooth(C.ROAD_LEN - 170, C.ROAD_LEN - 30, s.z) : 0;
    if (title) {
      const a = 0.55 + Math.sin(G.t * 0.18) * 0.75, R = 7.4;
      tx = s.x + Math.sin(a) * R; ty = 1.55; tz = s.z - Math.cos(a) * R; lx = s.x; ly = 0.75; lz = s.z + 0.6; fov = 46;
    } else if (s.phase === 'fall') {
      tx = s.x; ty = s.y + 16; tz = s.z - 20; lx = s.x; ly = s.y; lz = s.z + 6; fov = 62;
    } else if (sky) {
      // Chase along the flight path: the camera swings with the climb/dive angle so the ground rushes up in a dive and
      // the sky opens up in a climb; it rides higher and looks further down the higher you are, and gets kicked back on boosts.
      const since = s.t - (s.launchT || 0), hold = 1 - smooth(0.3, 1.6, since), g = (s.gam || 0) * 0.65;
      const alt = clamp(S.agl(s) / 90, 0, 1), dive = clamp(-(s.gam || 0) / 0.8, 0, 1), skK = clamp((s.m - 60) / 110, 0, 1);
      const dist = 9.2 + skK * 2.2 + (G.camKick || 0) * 3.2 + hold * 5 + dive * 1.5, h = 2.4 + alt * 2.2 + hold * 2.5;
      tx = s.x * 0.85; ty = s.y - Math.sin(g) * dist + h * Math.cos(g); tz = s.z - Math.cos(g) * dist;
      lx = s.x; ly = s.y + Math.sin(s.gam || 0) * 22 + 0.4 - alt * 3.5 - hold * 1.5; lz = s.z + Math.cos(s.gam || 0) * 22;
      fov = 61 + skK * 9 + dive * 10 + (G.trickKick || 0) * -4 - (G.stabFx || 0) * 4;
      // Starbase: way up high the chase cam lifts its gaze so the starfield fills the top of the frame.
      // Starbase: within ~800 m of a lit stack the gaze is pulled toward it (render only), so liftoff stays on screen even
      // in a steep climb; this also cancels the starfield tilt until you are past it.
      let rkW = 0;
      if (level.air?.rocket && s.rkTick != null) { const k = S.rocketAt(s), ahead = k.z - s.z, descent = !!level.air.rocket.descent, far = descent ? 2000 : 800;
        rkW = (1 - smooth(500, far, ahead)) * smooth(descent ? -140 : -40, descent ? 40 : 80, ahead);
        if (rkW > 0) { const mid = descent ? (k.caught ? k.yB + k.h * 0.55 : clamp(k.yB + 30, k.yB, k.yT)) : clamp(k.yB + 50, k.yB, k.yT);
          const dx = k.x - s.x, dy = mid - s.y, dz = descent ? ahead : Math.max(30, ahead), n = Math.hypot(dx, dy, Math.max(20, Math.abs(dz))), w = rkW * (descent ? 0.7 : 0.55);
          lx += (s.x + dx / n * 22 - lx) * w; ly += (s.y + dy / n * 22 - ly) * w; lz += (s.z + dz / n * 22 - lz) * w; } }
      if (level.time.space) { const k = smooth(level.time.space.y0, level.time.space.y1, s.y || 0) * (1 - rkW); ly += k * 16; fov += k * 6; }
      // Gorge levels: over the gap, tilt the look point down a little and widen so the canyon below stays in frame
      // (fades in after the launch and out near the far rim; the car stays centered, so control reads the same).
      if (level.air?.gorge && !s.over) { const k = smooth(C.ROAD_LEN + 40, C.ROAD_LEN + 200, s.z) * (1 - smooth(C.ROAD_LEN + C.CANYON_W - 250, C.ROAD_LEN + C.CANYON_W, s.z)) * (1 - hold);
        ty += k * 1.6; ly -= k * (5 + alt * 4); fov += k * 5; }
    } else {
      // Straightaway chase: back and up far enough that rows of obstacles read well ahead (phase 3: ~+45% distance,
      // ~2x height, look point 21 m down the road, tilted down so the road ahead fills more of the screen), the car still big enough to read its lane. Blends into the run-up/ramp cam.
      tx = s.x * 0.55; ty = (s.y || 0) + 4.5 + runUp * 2.2 + spdK * 0.3; tz = s.z - 9.4 - spdK * 1.3 - runUp * 3; lx = s.x * 0.75; ly = (s.y || 0) + 0.1; lz = s.z + 21 - runUp * 3; fov = 55 + spdK * 9;
      if (level.air?.rocket?.descent && s.rkTick != null) { const k = S.rocketAt(s), ahead = k.z - s.z; if (ahead > 200 && ahead < 2200) { const w = (1 - smooth(1600, 2200, ahead)) * smooth(200, 500, ahead); ly += 14 * w; lz += 8 * w; } }
    }
    fov += (G.fovKick || 0) * 10 + (G.boostT || 0) * 4;
    ty -= (G.camDip || 0) * 1.2;
    const snap = !cam.init || Math.abs(cam.z - tz) > 60 || title !== cam.wasTitle;
    const sy0 = s.y || 0; // vertical offsets are tracked relative to the car so fast climbs / dives never outrun the camera
    if (snap) { cam.x = tx; cam.offY = ty - sy0; cam.offZ = tz - s.z; cam.fov = fov; cam.lx = lx; cam.lyo = ly - sy0; cam.lz = lz - s.z; cam.init = true; }
    cam.wasTitle = title;
    const ended = s.over && (s.reason === 'road' || s.reason === 'air' || s.reason === 'botched');
    cam.x = damp(cam.x, tx, title ? 3 : 5.5, dt); cam.offY = damp(cam.offY ?? (ty - sy0), ty - sy0, 4.5, dt); cam.y = sy0 + cam.offY;
    cam.offZ = damp(cam.offZ, tz - s.z, 6, dt);
    cam.lx = damp(cam.lx, lx, 8, dt); cam.lyo = damp(cam.lyo ?? (ly - sy0), ly - sy0, 6, dt); cam.ly = sy0 + cam.lyo; cam.lz = damp(cam.lz, lz - s.z, 6, dt);
    cam.fov = damp(cam.fov, fov, 5, dt);
    if (ended) { if (cam.frozenZ == null) { cam.frozenZ = s.z + cam.offZ; cam.frozenY = cam.y; } cam.y = cam.frozenY; } else cam.frozenZ = null;
    cam.z = cam.frozenZ ?? (s.z + cam.offZ);
    const buffet = sky && !s.over ? clamp((s.m - 70) / 100, 0, 1) * 0.05 * (1 + clamp(-(s.gam || 0), 0, 1) * 2) * (1 - (G.stabFx || 0)) : 0; // wind buffet at speed (thrusters settle it)
    const sh = (G.shake || 0) * 0.008 + buffet;
    camera.position.set(cam.x + bx(cam.z) + (Math.random() - 0.5) * sh, cam.y + (Math.random() - 0.5) * sh, -cam.z);
    tmpV.set(cam.lx + bx(s.z + cam.lz), cam.ly, -(s.z + cam.lz)); camera.lookAt(tmpV);
    if (sky) camera.rotateZ(-(s.bank || 0) * 0.07);
    // portrait: keep ~62° of horizontal view so all three lanes stay on screen
    const aspect = W / H, minH = 62 * Math.PI / 180, vFromH = 2 * Math.atan(Math.tan(minH / 2) / aspect) * 180 / Math.PI;
    camera.fov = Math.max(cam.fov, Math.min(100, vFromH)); camera.aspect = aspect; camera.updateProjectionMatrix();
  }

  /* ---------- per-frame ---------- */
  let carPrev = null; const carVel = { x: 0, y: 0, z: 0 };
  let lastT = null, cssW = 0, cssH = 0, emitAcc = 0, prevPhase = '';
  const proj = new THREE.Vector3();
  const stats = { frames: 0, cpuMs: 0, calls: 0, tris: 0, tier: 1, level: '', pr: 1, buf: '', mpx: 0, fps: 0, frameMs: 0, log: [], start: sl, fixed: gov.fixed, floatRT };
  let lastWall = 0, emaMs = 16.7;
  /* ---------- shader pre-warm (render-only) ----------
     three.js compiles a program the first time a material is drawn. Mid-run that showed up as hitches: the speed streaks
     (first drawn at launch), a shadow-depth variant for the rim props (first in the shadow frustum ~50 m before the
     ramp), pickup / fx materials. warm() makes every object visible and un-culled, compiles the scene, and renders one
     frame with a scene-wide shadow camera into a 1x1 target, so every colour and depth program exists before the run.
     It reruns whenever the lighting setup changes (shadows toggled), which the governor only allows outside a run. */
  const plainDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); // textured opaque casters share the plain shadow program (no runtime 'uv' depth compile)
  let warmKey = null; const warmRT = new THREE.WebGLRenderTarget(1, 1);
  function warm() {
    let n = 0; scene.traverse(o => { if (o.material) n++; });
    const key = String(shadowOn) + '|' + tier + '|' + n; if (warmKey === key) return; warmKey = key;
    const t0 = performance.now(), saved = [];
    scene.traverse(o => { saved.push([o, o.visible, o.frustumCulled, o.isInstancedMesh ? o.count : -1]); o.visible = true; o.frustumCulled = false; if (o.castShadow && o.material && !Array.isArray(o.material) && o.material.map && !(o.material.alphaTest > 0) && !o.customDepthMaterial) o.customDepthMaterial = plainDepth; if (o.isInstancedMesh && o.count === 0) o.count = 1; });
    const sc = sun.shadow.camera, box = [sc.left, sc.right, sc.top, sc.bottom, sc.far];
    try {
      renderer.compile(scene, camera);
      sc.left = sc.bottom = -4000; sc.right = sc.top = 4000; sc.far = 8000; sc.updateProjectionMatrix();
      const prev = renderer.getRenderTarget(); renderer.setRenderTarget(warmRT); renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); renderer.setRenderTarget(prev);
      if (composer) composer.render(0); // post passes (bloom mips, grade, output)
    } catch (e) { console.warn('[canyon-jump] warm-up failed', e); }
    [sc.left, sc.right, sc.top, sc.bottom, sc.far] = box; sc.updateProjectionMatrix();
    for (const [o, v, f, c] of saved) { o.visible = v; o.frustumCulled = f; if (c >= 0) o.count = c; }
    stats.warmMs = Math.round(performance.now() - t0); stats.programs = renderer.info.programs.length;
    stats.log.push(`warm-up ${stats.warmMs} ms, ${stats.programs} programs`);
  }
  function render(s, view, G, W, H) {
    if (dead) { api.ready = false; fail(dead); return null; }
    const t0 = performance.now(); renderer.info.reset();
    // Quality is frozen during a run: the governor only judges on the title / results screens, the first 10 s of the
    // road, and after the run ends (a tier change mid-run re-allocates targets and can recompile shaders: a hitch).
    const inRun = G.screen === 'play' && !s.over, govOpen = !inRun || (s.phase === 'road' && (s.t || 0) < 10);
    if (lastWall) { const ms = t0 - lastWall; if (govOpen) govern(ms); else { gov.buf.length = 0; gov.acc = 0; } emaMs += (Math.min(ms, 1000) - emaMs) * 0.05; } lastWall = t0;
    stats.frameMs = emaMs; stats.fps = 1000 / emaMs; stats.gov = gov.fps ? Math.round(gov.fps) : null;
    const t = G.t, dt = lastT == null ? 1 / 60 : clamp(t - lastT, 0, 0.1); lastT = t;
    const cw = canvas.clientWidth || W, ch = canvas.clientHeight || H;
    // A pending tier change that would toggle shadows (a full lit-material recompile) waits until the run is over.
    const shadowFlip = (LEVELS[gov.lv].shadow > 0) !== (LEVELS[Math.max(0, tier)].shadow > 0) && tier >= 0;
    if (cw !== cssW || ch !== cssH || (gov.lv !== tier && !(inRun && shadowFlip))) { cssW = cw; cssH = ch; applyLevel(inRun && shadowFlip ? tier : gov.lv, cw, ch); }
    if (!inRun) warm();
    const L = LEVELS[tier], q = L.post ? 1 : 0; G.q = tier >= 2 ? 1 : 0; api.post = !!composer;
    // car
    const onGround = s.phase === 'road' || (s.over && s.reason === 'road') || (s.over && s.reason === 'landed');
    car.group.position.set(s.x + bx(s.z), (s.y || 0) + (onGround ? (view.bob || 0) : 0), -s.z);
    if (bend) car.group.rotation.y = -Math.atan(bend.slope(s.z)); // heading follows the drawn road
    // Flight-path pitch, plus trick spin on the right axis: rolls spin around the line (z), flips tumble end-over-end (x).
    let pitch = s.phase === 'sky' ? clamp((s.gam || 0) + (s.pIn || 0) * 0.07, -1.1, 0.9) : s.phase === 'fall' ? -0.5 : (s.phase === 'road' && s.z > C.ROAD_LEN - C.RAMP_LEN ? 0.13 : 0);
    let rollVis = (s.bank || 0) * 0.14;
    const spinning = (s.trick > 0 || s.stabT > 0) && s.rot;
    if (spinning && s.trickKind === 'flip') pitch += s.rot; // front/back flip: tumble around pitch
    // Chase cam looks forward (along -Z). Three.js +roll (CCW about +Z) reads counterclockwise from behind —
    // negate so ROLL→ (trickDir +1, drifts right) barrels clockwise and ROLL← counterclockwise.
    else if (spinning && s.trickKind === 'roll') rollVis = -s.rot;
    else rollVis = (view.roll || 0) * 0.6;
    car.update({ spin: view.spin || 0, bank: s.bank || 0, roll: rollVis, pitch, boost: Math.max(G.boostT || 0, 0), glow: G.boostT || 0 });
    // Helix follows the impulse direction (sim +x = right), not the negated mesh spin.
    if ((s.phase === 'sky' || s.phase === 'fall') && spinning && s.trickKind === 'roll') {
      const a = Math.abs(s.rot), R = 1.3, side = s.trickDir || 1;
      car.group.position.x += Math.sin(a) * R * side; car.group.position.y += (1 - Math.cos(a)) * R * 0.55;
    }
    // Measured car velocity (world units / render second): includes slow-mo and hit-stop, so gas jets stay attached.
    { const P0 = car.group.position; if (carPrev && dt > 0) { carVel.x = clamp((P0.x - carPrev.x) / dt, -200, 200); carVel.y = clamp((P0.y - carPrev.y) / dt, -200, 200); carVel.z = clamp((P0.z - carPrev.z) / dt, -260, 260); } carPrev = { x: P0.x, y: P0.y, z: P0.z }; }
    const blob = car.group.children[1]; // contact shadow sticks to the ground under the car
    const gy = s.z > C.ROAD_LEN && s.z < C.ROAD_LEN + C.CANYON_W ? -C.CANYON_DEPTH : 0;
    blob.position.y = gy - (s.y || 0) + 0.03; blob.material.opacity = 0.75 * clamp(1 - ((s.y || 0) - gy) / 14, 0, 1);
    // sun + shadow camera follow the car
    sun.target.position.set(s.x + bx(s.z), s.y || 0, -s.z - 10); sun.position.copy(sun.target.position).addScaledVector(world.sunDir, 140);
    sky.position.copy(camera.position);
    updateCamera(s, view, G, dt, W, H);
    if (api.debugCam) { const d = api.debugCam; camera.position.set(s.x + d.p[0], (s.y || 0) + d.p[1], -(s.z + d.p[2])); camera.lookAt(s.x + d.l[0], (s.y || 0) + d.l[1], -(s.z + d.l[2])); if (d.fov) { camera.fov = d.fov; camera.updateProjectionMatrix(); } }
    sky.position.copy(camera.position);
    updateDynamic(s, t); world.update(t, -camera.position.z);
    // dust: rear-wheel spray on the road, faster = more
    if (s.phase === 'road' && !s.over && G.screen !== 'end') {
      emitAcc += dt * (6 + s.v * 0.5) * L.fx;
      while (emitAcc > 1) { emitAcc -= 1; const sx = Math.random() < 0.5 ? -0.85 : 0.85;
        fx.emit({ x: s.x + sx, y: 0.1, z: -(s.z - 1.3), vx: sx * 1.4 + (s.bank || 0) * -4, vy: 0.5, vz: 1 + s.v * 0.08, jitter: 1.4, jitterY: 0.8, life: 0.7, s0: 0.2, s1: 1.1, color: pal.sandLight, alpha: 0.2, drag: 1.6, grav: -0.15 }); }
      if (G.boostT > 0.05) fx.emit({ x: s.x + (Math.random() - 0.5) * 1.5, y: 0.7, z: -(s.z - 2.2), vz: 6, jitter: 0.6, life: 0.35, s0: 0.25, s1: 0.05, color: level.pickups.air, hdr: 3, alpha: 0.9, drag: 0.5 }, 2);
    }
    // Twin Falls mist spray: soft rising puffs near the river when the cam is over / looking into the gorge (quality-gated).
    if (mistDen > 0 && L.fx > 0.2 && s.z > C.ROAD_LEN - 80 && s.z < C.ROAD_LEN + C.CANYON_W + 120) {
      const nearRiver = s.phase === 'fall' || (s.phase === 'sky' && (s.y || 0) < 40) || s.z > C.ROAD_LEN + C.CANYON_W * 0.35;
      if (nearRiver && Math.random() < dt * 4 * L.fx * mistDen) {
        const mx = (Math.random() - 0.5) * 90, mz = C.ROAD_LEN + 40 + Math.random() * (C.CANYON_W - 80);
        fx.emit({ x: mx, y: -C.CANYON_DEPTH + 2 + Math.random() * 10, z: -mz, vx: (Math.random() - 0.5) * 1.2, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.5) * 1.2,
          jitter: 2, jitterY: 1.5, life: 2.4, s0: 1.2, s1: 4.5, color: '#d0e8f0', alpha: 0.14, drag: 0.35, grav: -0.4 }, 1 + (Math.random() < 0.35 ? 1 : 0));
      }
    }
    // Updraft dust: warm motes spiralling up the columns ahead (quality-gated).
    if (s.drafts && s.drafts.length && L.fx > 0.2) for (const d of s.drafts) {
      if (d.z < s.z - 20 || d.z > s.z + 500 || Math.random() > dt * (d.gorge ? 26 : 10) * L.fx) continue;
      const a = Math.random() * 6.283, rr = d.r * 0.7 * Math.sqrt(Math.random()), yy = d.gorge && Math.random() < 0.5 ? d.bottom + 4 + Math.random() * 30 : Math.max(d.bottom + 5, (s.y || 0) + (Math.random() - 0.5) * 80);
      fx.emit({ x: d.x + Math.cos(a) * rr, y: yy, z: -(d.z + Math.sin(a) * rr), vx: -Math.sin(a) * 3, vy: 10 + Math.random() * 8, vz: Math.cos(a) * 3, jitter: 2, jitterY: 3, life: 2.2, s0: 0.8, s1: 2.6, color: '#ffd8a8', alpha: 0.22, drag: 0.2, grav: -0.2 }, 2);
    }
    // STABILIZE: white cold-gas jets from the car's four corners and both sides while the thrusters burn.
    if (s.phase === 'sky' && s.stabT > 0 && !s.over) thrusters(s, dt * L.fx);
    // Wind streaks stream past at airspeed (sky) or at high road speed; clouds and fog open up with altitude.
    const spdNow = s.phase === 'road' ? s.v : s.m, inSky = s.phase === 'sky' && !s.over;
    streaks.material.uniforms.travel.value += dt * spdNow * 0.9;
    streaks.material.uniforms.len.value = 1 + spdNow * 0.03;
    const amtT = inSky ? clamp((spdNow - 60) / 100, 0, 1) * 0.22 + (G.boostT || 0) * 0.3 + clamp(-(s.gam || 0), 0, 1) * 0.15 : 0;
    streaks.material.uniforms.amt.value = damp(streaks.material.uniforms.amt.value, amtT * (q ? 1 : 0.7), 6, dt);
    streaks.mesh.visible = streaks.material.uniforms.amt.value > 0.01;
    const alt = s.phase === 'sky' ? clamp(s.y / 200, 0, 1) : 0;
    scene.fog.near = level.time.fog.near * (1 + alt * 1.5); scene.fog.far = level.time.fog.far * (1 + alt * 1.2);
    if (site) site.update(s, t, fx, camera.position.y, sky, scene.fog, L);
    fx.update(dt);
    fx.material.uniforms.scale.value = (ch * prNow) / (2 * Math.tan(camera.fov * Math.PI / 360));
    prevPhase = s.phase;
    // render
    try { if (composer) {
      grade.uniforms.time.value = t % 100; grade.uniforms.boost.value = clamp((G.boostT || 0) + (G.fovKick || 0) * 0.5, 0, 1.5); grade.uniforms.aspect.value = cw / ch;
      if (bloom) bloom.strength = 0.5 + (G.boostT || 0) * 0.35 + (G.machT || 0) * 0.6;
      composer.render(dt);
    } else renderer.render(scene, camera); } catch (e) { dead = 'render error: ' + (e && e.message || e); console.error(e); }
    if (renderer.getContext().isContextLost()) dead = 'WebGL context lost';
    // projection for the 2D HUD / particles / warnings
    const k0 = (H / 2) / Math.tan(camera.fov * Math.PI / 360);
    const p = (x, y, z) => {
      proj.set(x + bx(z), y, -z).applyMatrix4(camera.matrixWorldInverse); const depth = -proj.z; if (depth < 0.5) return null;
      proj.applyMatrix4(camera.projectionMatrix); return { x: (proj.x + 1) / 2 * W, y: (1 - proj.y) / 2 * H, k: k0 / depth, dz: depth };
    };
    const cs = p(s.x, (s.y || 0) + 0.7, s.z); if (cs) view.carScreen = { x: cs.x, y: cs.y, k: cs.k * 1.6 };
    const hz = p(camera.position.x, camera.position.y, s.z + 3000);
    stats.frames++; stats.cpuMs += performance.now() - t0; stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles; stats.tier = tier; stats.particles = fx.count;
    return { p, hy: hz ? hz.y : H * 0.44, W, H };
  }
  const JETS = [[-1.0, 0.25, 1.9, -1, 0], [1.0, 0.25, 1.9, 1, 0], [-1.0, 0.25, -1.9, -1, 0], [1.0, 0.25, -1.9, 1, 0], [-1.05, 0.55, 0, -1, 0.6], [1.05, 0.55, 0, 1, 0.6], [-0.7, -0.15, 1.2, -0.4, -1], [0.7, -0.15, -1.2, 0.4, -1]];
  function thrusters(s, k) {
    const x = car.group.position.x, y = car.group.position.y, z = car.group.position.z, r = s.rot || 0, cr = Math.cos(r), sr = Math.sin(r);
    for (const [jx, jy, jz, dx, dy] of JETS) {
      if (Math.random() > 0.75 * k * 60) continue; // ~45 puffs/s per jet at 60 fps
      const ox = jx * cr - jy * sr, oy = jx * sr + jy * cr, vx = dx * cr - dy * sr, vy = dx * sr + dy * cr;
      fx.emit({ x: x + ox, y: y + 0.45 + oy, z: z - jz, vx: carVel.x + vx * 11, vy: carVel.y + vy * 11, vz: carVel.z * 0.96, jitter: 1.6, jitterY: 0.8, life: 0.26, s0: 0.14, s1: 0.75, color: '#ffffff', hdr: 1.5, alpha: 0.8, drag: 0.6 }, 2);
    }
  }
  function event(ev, s) {
    const x = s.x, y = s.y || 0, z = -s.z;
    if (ev.e === 'pad') fx.emit({ x, y: 0.2, z, jitter: 9, jitterY: 2, life: 0.5, s0: 0.5, s1: 0.1, color: level.pickups.pad, hdr: 3, drag: 3 }, 30);
    else if (ev.e === 'orb') fx.emit({ x, y: y + 1.2, z: z - 1, jitter: 6, jitterY: 3, life: 0.45, s0: 0.3, s1: 0.05, color: level.pickups.orb, hdr: 3, drag: 3 }, 14);
    else if (ev.e === 'air') fx.emit({ x, y: y + 1.2, z: z - 1, jitter: 7, jitterY: 4, life: 0.55, s0: 0.35, s1: 0.05, color: level.pickups.air, hdr: 3, drag: 3 }, 20);
    else if (ev.e === 'crash') { fx.emit({ x, y: y + 0.8, z, jitter: 14, jitterY: 8, life: 0.7, s0: 0.25, s1: 0.05, color: '#ffd23f', hdr: 4, drag: 1, grav: 12 }, 50); fx.emit({ x, y: y + 0.3, z, jitter: 6, jitterY: 3, life: 1.6, s0: 1.2, s1: 4, color: pal.sandLight, alpha: 0.5, drag: 1.2 }, 30); }
    else if (ev.e === 'launch') fx.emit({ x, y: y, z, jitter: 10, jitterY: 3, life: 1.2, s0: 0.8, s1: 3.5, color: pal.sandLight, alpha: 0.45, drag: 1.5 }, 40);
    else if (ev.e === 'land') for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; fx.emit({ x: x + Math.cos(a), y: 0.3, z: z + Math.sin(a), vx: Math.cos(a) * 12, vz: Math.sin(a) * 12, vy: 1.2, jitter: 2, life: 1.3, s0: 1, s1: 4, color: pal.sandLight, alpha: 0.5, drag: 1.6 }); }
    else if (ev.e === 'stab') { const { x: cx, y: cy, z: cz } = car.group.position;
      for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; fx.emit({ x: cx + Math.cos(a) * 1.1, y: cy + 0.5 + Math.sin(a) * 0.5, z: cz, vx: carVel.x + Math.cos(a) * 10, vy: carVel.y + Math.sin(a) * 6, vz: carVel.z * 0.95, jitter: 2, life: 0.4, s0: 0.25, s1: 1.2, color: '#ffffff', hdr: 1.6, alpha: 0.75, drag: 0.8 }); } }
    else if (ev.e === 'boost' || ev.e === 'mach' || ev.e === 'surge') fx.emit({ x, y: y + 0.6, z: z + 2.2, vz: ev.e === 'surge' ? 14 : 10, jitter: ev.e === 'surge' ? 8 : 5, jitterY: ev.e === 'surge' ? 5 : 3, life: ev.e === 'surge' ? 0.85 : 0.6, s0: ev.e === 'surge' ? 1.2 : 0.5, s1: ev.e === 'surge' ? 0.2 : 0.1, color: ev.e === 'mach' ? '#ffffff' : ev.e === 'surge' ? '#7dffbf' : level.pickups.air, hdr: ev.e === 'surge' ? 4 : 3, drag: 2 }, ev.e === 'mach' ? 60 : ev.e === 'surge' ? 70 : 26);
    else if (ev.e === 'caught' && s.cfg?.rocket) { const R = s.cfg.rocket, zx = R.x, zy = (R.descent?.catchY || R.base) + 6, zz = -(C.ROAD_LEN + R.z); for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; fx.emit({ x: zx + Math.cos(a) * 6, y: zy, z: zz + Math.sin(a) * 6, vx: Math.cos(a) * 22, vy: 6, vz: Math.sin(a) * 22, jitter: 4, life: 1.0, s0: 2.2, s1: 8, color: '#fff3c0', hdr: 2.6, alpha: 0.7, drag: 0.9 }); } }
  }
  const api = { ready: true, post: false, levels: LEVELS, gov, render, event, stats, level, renderer, scene, camera, car, debugCam: null, reset() { fx.clear(); cam.init = false; carPrev = null; } };
  window.CJRender3D = api;
}

if (params.get('r') === '2d') fail('forced by ?r=2d'); else try { init(); } catch (e) { console.error(e); fail(String(e && e.message || e)); }

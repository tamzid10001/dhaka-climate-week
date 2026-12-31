import * as THREE from 'three';
import { clamp, damp, lerp, track } from './util.js';
import { createSky, sampleAtmosphere } from './sky.js';
import { createTerrain, riverX } from './terrain.js';
import { createWater } from './water.js';
import { createFlora } from './flora.js';
import { createFauna } from './fauna.js';
import { createSoundscape } from './audio.js';
import { airUniforms } from './air.js';

/*
 * The Sundarbans, behind the whole page. Scrolling is a journey down one tidal river from morning to
 * night: the camera glides south between the mangroves while the sky turns from the reference's
 * luminous day to golden hour and a starlit night. The copy sits on the world as plain type. River mist
 * on the land keeps the scene in a range the ink can read against, and the sun goes down in one short
 * stretch at the [data-nightfall] section, where the page switches from mangrove ink to moonlight.
 */

const root = document.documentElement;
const canvas = document.querySelector('[data-world]');
const soundButton = document.querySelector('[data-sound]');
const params = new URLSearchParams(location.search);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
// `?world-tier=0|1|2` pins the quality and keeps the world running on any device, for debugging.
const forcedTier = Math.round(+params.get('world-tier'));
const forced = params.has('world-tier') && Number.isInteger(forcedTier);

function pickTier() {
  if (forced) return clamp(forcedTier, 0, 2);
  const coarse = matchMedia('(pointer: coarse)').matches;
  const small = Math.min(innerWidth, innerHeight) < 700;
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 8;
  if (coarse || small || cores <= 4 || memory <= 4) return 0;
  return cores >= 8 && memory >= 8 ? 2 : 1;
}

/** SwiftShader, llvmpipe and Windows' Basic Render Driver draw WebGL on the CPU; those visitors get the static design. */
function softwareRenderer(gl) {
  let name = String(gl.getParameter(gl.RENDERER));
  if (/^webkit/i.test(name)) {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    if (info) name = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  }
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

function start() {
  if (!canvas) return;
  const tier = pickTier();
  const Q = [
    { dpr: 1, minDpr: 0.7, reflect: false, density: 0.42, clouds: 2, octaves: 4, aa: false },
    { dpr: 1.25, minDpr: 0.75, reflect: true, density: 0.7, clouds: 3, octaves: 4, aa: true },
    { dpr: 1.5, minDpr: 0.8, reflect: true, density: 1, clouds: 3, octaves: 5, aa: true },
  ][tier];

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, powerPreference: 'high-performance', stencil: false });
  } catch {
    return;
  }
  if (!forced && softwareRenderer(renderer.getContext())) {
    renderer.dispose();
    return;
  }
  // The world will run: switch the page to its layout over the sky now, so the static design is never seen
  // waiting, and build the forest on the next frame so this state paints first. The canvas itself fades in
  // on its first frame (world-ready).
  root.classList.add('has-world');
  requestAnimationFrame(() => {
    try {
      build(renderer, tier, Q);
    } catch (error) {
      // Hand the page back to the static design rather than leave it on an empty sky.
      root.classList.remove('has-world', 'world-ready');
      renderer.dispose();
      console.error('Sundarbans world failed to build', error);
    }
  });
}

function build(renderer, tier, Q) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // A neutral filmic curve: sunlit leaves and the glitter on the water roll off instead of clipping, while
  // the palette's mid-tones stay where they were tuned. The sky draws its own gradient outside the curve.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  let dpr = Math.min(window.devicePixelRatio || 1, Q.dpr);
  renderer.setPixelRatio(dpr);

  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(0xe2ecf8, 0.0021);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.3, 2600);
  camera.layers.enable(1);

  const hemi = new THREE.HemisphereLight(0xe3edf9, 0x5d553a, 1.08);
  const sun = new THREE.DirectionalLight(0xfff3df, 1.5);
  scene.add(hemi, sun, sun.target);

  /*
   * Sun shadows from one map that travels with the boat: the forest ahead casts onto the mud, the
   * animals and itself. The map is sized to the stretch the camera looks across; beyond it the haze has
   * already taken most of the contrast. Phones (tier 0) go without.
   */
  const shadows = tier > 0;
  const SHADOW_HALF = tier === 2 ? 150 : 110;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  if (shadows) {
    const size = tier === 2 ? 2048 : 1024;
    sun.castShadow = true;
    sun.shadow.mapSize.set(size, size);
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 540;
    sun.shadow.camera.left = -SHADOW_HALF;
    sun.shadow.camera.right = SHADOW_HALF;
    sun.shadow.camera.top = SHADOW_HALF;
    sun.shadow.camera.bottom = -SHADOW_HALF;
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.6;
    sun.shadow.radius = tier === 2 ? 2.5 : 1.5;
    sun.shadow.camera.updateProjectionMatrix();
  }

  const sky = createSky({ layers: Q.clouds, octaves: Q.octaves });
  const water = createWater({ reflect: Q.reflect, halfFloat: renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float') });
  // `?world-a2c=1` turns on alpha-to-coverage for the leaves. Off by default: the hard cut is clean on every
  // driver, while coverage dithering left bright pixels along leaf edges on some.
  const flora = createFlora({ density: Q.density, tier, smooth: params.get('world-a2c') === '1' });
  scene.add(sky.mesh, createTerrain(), water.mesh, flora.group);

  const sound = createSoundscape({ hrtf: tier > 0 });
  const fauna = createFauna({
    hosts: flora.hosts,
    tier,
    emit(name, data) {
      if (data && data.ripple) water.addRipple(data.position.x, data.position.z, data.ripple, time);
      sound.event(name, data);
    },
  });
  scene.add(fauna.group);

  /*
   * Time of day by scroll. Day holds through the first half, golden hour arrives with the speakers and
   * team, and the sun sets in one short stretch centred on the nightfall line (the point where the
   * [data-nightfall] section reaches the lower part of the screen). A dusk sky runs from navy overhead to a
   * glowing horizon, which no single ink can read against, so it passes in half a screen of scrolling
   * instead of lingering behind a whole section, and full night has fallen by the time the section's heading
   * reaches the top. The sunset is measured in screen heights (`vh`, one viewport as a share of the scroll),
   * so a long phone page sets as briskly as a short desktop one.
   */
  const nightfallSection = document.querySelector('[data-nightfall]');
  const todFor = (n, vh) => [
    [0, 0],
    [Math.min(0.42, n * 0.5), 0],
    [n - 0.12, 0.4],
    [n - 0.25 * vh, 0.52],
    [n + 0.25 * vh, 0.84],
    [Math.min(1, n + 0.6 * vh), 1],
  ];
  let nightfall = 0.84;
  let TOD = todFor(nightfall, 0.064);

  let maxScroll = 1;
  const measure = () => {
    maxScroll = Math.max(1, root.scrollHeight - innerHeight);
    if (nightfallSection) {
      const top = nightfallSection.getBoundingClientRect().top + scrollY;
      nightfall = clamp((top - innerHeight * 0.6) / maxScroll, 0.3, 0.9);
      TOD = todFor(nightfall, innerHeight / maxScroll);
    }
  };
  const forcedP = params.has('world-p') && Number.isFinite(+params.get('world-p')) ? clamp(+params.get('world-p')) : null;
  let pTarget = 0;
  let p = forcedP ?? clamp(scrollY / Math.max(1, root.scrollHeight - innerHeight));
  const pointer = new THREE.Vector2();
  const pointerTarget = new THREE.Vector2();
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return;
      pointerTarget.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5);
    },
    { passive: true }
  );

  const DEPTH = 1000;
  const OFFSET = [[0, -24], [60, -16], [118, 24], [190, 8], [272, -24], [350, -4], [430, 12], [560, 26], [640, 4], [705, -20], [838, -26], [1000, -8]];
  const HEIGHT = [[0, 4.4], [80, 6], [160, 9], [272, 6], [380, 11], [480, 8], [560, 5.5], [705, 5], [838, 4], [1000, 3.2]];
  const LOOK = [[0, 0], [70, 22], [118, 50], [200, 0], [272, -34], [350, 0], [430, 20], [560, 34], [640, 0], [705, -22], [838, -32], [1000, -6]];
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const debugCam = params.get('world-cam')?.split(',').map(Number);

  function placeCamera(progress, t) {
    const still = reducedMotion.matches;
    const d = still ? 0 : progress * DEPTH;
    const z = -d;
    const bob = still ? 0 : Math.sin(t * 0.45) * 0.14 + Math.sin(t * 0.21) * 0.08;
    camPos.set(riverX(z) + track(OFFSET, d), track(HEIGHT, d) + bob, z);
    const lz = z - 62;
    lookTarget.set(riverX(lz) + track(LOOK, d), track(HEIGHT, d) * 0.42, lz);
    if (debugCam && debugCam.length === 6) {
      camPos.set(debugCam[0], debugCam[1], debugCam[2]);
      lookTarget.set(debugCam[3], debugCam[4], debugCam[5]);
    }
    camera.position.copy(camPos);
    forward.subVectors(lookTarget, camPos).normalize();
    right.crossVectors(forward, THREE.Object3D.DEFAULT_UP).normalize();
    camera.position.addScaledVector(right, pointer.x * 0.9).addScaledVector(THREE.Object3D.DEFAULT_UP, -pointer.y * 0.45);
    camLook.copy(lookTarget).addScaledVector(right, pointer.x * 2.5);
    camera.lookAt(camLook);
  }

  function resize() {
    const w = innerWidth;
    const h = innerHeight;
    camera.aspect = w / h;
    camera.fov = w / h < 0.6 ? 70 : w / h < 0.85 ? 62 : w / h < 1.2 ? 52 : 45;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    water.setSize(w * dpr, h * dpr);
    measure();
  }
  resize();
  window.addEventListener('resize', resize);
  new ResizeObserver(measure).observe(document.body);

  let time = 0;
  let last = performance.now();
  let raf = 0;
  let frame = 0;
  let ready = false;
  let lost = false;
  let retired = false;
  let nightInk = false;
  // Share of the air's colour laid over land and water. By day it lifts the darkest mangrove crowns to where
  // mangrove ink still holds 4.5:1 over body copy; at night less is needed, as the forest is already dark.
  const MIST = { hero: 0.32, page: 0.58, night: 0.8 };
  // The hero keeps its forest vivid only on wide screens. As the frame narrows, the right bank moves in under
  // the text column, so the hero's mist rises to the page level by the time the screen is square.
  const heroMist = () => lerp(MIST.page, MIST.hero, clamp((camera.aspect - 1) / 0.5));
  const mistColor = new THREE.Color();
  const mistTarget = new THREE.Color();
  let mistAmount = heroMist();
  const stats = { tier, dpr, fps: 60 };
  window.__sundarbans = stats;
  if (params.has('world-debug')) Object.assign(stats, { scene, camera, fauna, renderer, sound, water, flora, sun });

  function setDpr(value) {
    dpr = value;
    stats.dpr = dpr;
    renderer.setPixelRatio(dpr);
    resize();
  }

  /** Hand the page back to the static design, fading the world out before releasing the GPU. */
  function retire() {
    retired = true;
    stats.retired = true;
    stop();
    root.classList.remove('has-world', 'world-night', 'world-ready');
    if (soundButton && soundButton.getAttribute('aria-pressed') !== 'true') soundButton.hidden = true;
    setTimeout(() => renderer.forceContextLoss(), 1800);
  }

  /*
   * Adaptive quality, timed in wall-clock milliseconds so a struggling device reacts as quickly as a capable
   * one: step resolution down while frames run long, then drop the water's mirror pass, and if even that
   * cannot hold ~18fps, retire the world rather than drag the whole page down with it. Resolution climbs
   * back with sustained headroom. A lone long gap after smooth frames is a pause (a throttled iframe, a
   * debugger), not a slow frame.
   */
  let avg = 16;
  let prevMs = 16;
  let warm = 0;
  let slowFor = 0;
  let fastFor = 0;
  let crawlFor = 0;
  // The level that last proved too much, and when: the governor does not climb back to it for a minute,
  // so a device that holds 60 Hz only one step down is not pushed into 30 Hz every few seconds.
  const failed = { dpr: Infinity, reach: Infinity, at: -Infinity };
  const canRaise = (kind, next, now) => now - failed.at > 60000 || next < failed[kind] - 1e-3;
  function govern(ms) {
    const now = performance.now();
    // A lone long gap after smooth frames is a pause or a hitch (a tab in the background, a debugger, the
    // first draw of a new program), not a slow device.
    const paused = ms > 250 && prevMs < 60;
    prevMs = ms;
    if (paused) return;
    const span = Math.min(ms, 1000);
    avg = lerp(avg, Math.min(ms, 120), 1 - Math.exp(-span / 400));
    stats.fps = Math.round(1000 / avg);
    warm += span;
    if (warm < 2000) return;
    slowFor = avg > 24 ? slowFor + span : 0;
    // Under vsync a steady 60 Hz is headroom too.
    fastFor = avg < 17.5 ? fastFor + span : 0;
    crawlFor = avg > 55 ? crawlFor + span : 0;
    if (slowFor > 1200 && (dpr > Q.minDpr || flora.reach > 0.5 || water.reflect)) {
      // Resolution first, then how far the forest draws, and only then the mirror.
      failed.at = now;
      if (dpr > Q.minDpr) {
        failed.dpr = dpr;
        setDpr(Math.max(Q.minDpr, dpr - 0.15));
      } else if (flora.reach > 0.5) {
        failed.reach = flora.reach;
        flora.setReach(flora.reach - 0.25);
      } else water.dropReflection();
      slowFor = 0;
      crawlFor = 0;
    } else if (crawlFor > 3000 && !forced) {
      retire();
    } else if (fastFor > 5000) {
      const dprCap = Math.min(window.devicePixelRatio || 1, Q.dpr);
      if (flora.reach < 1 && canRaise('reach', flora.reach + 0.25, now)) flora.setReach(flora.reach + 0.25);
      else if (dpr < dprCap && canRaise('dpr', Math.min(dprCap, dpr + 0.1), now)) setDpr(Math.min(dprCap, dpr + 0.1));
      fastFor = 0;
    }
  }

  function tick(now) {
    raf = requestAnimationFrame(tick);
    // The simulation steps at most 50 ms; the governor needs the frame time as it really was.
    const frameMs = now - last;
    const dt = clamp(frameMs / 1000, 0, 0.05);
    last = now;
    const still = reducedMotion.matches;
    if (!still) time += dt;
    frame++;
    // Quality decisions come first: a resolution step resizes the canvas, which clears it, so it must be
    // followed by this frame's passes rather than presented empty.
    govern(frameMs);
    if (retired) return;

    pTarget = forcedP ?? clamp(scrollY / maxScroll);
    p = damp(p, pTarget, 3, dt);
    pointer.x = damp(pointer.x, still ? 0 : pointerTarget.x, 3.5, dt);
    pointer.y = damp(pointer.y, still ? 0 : pointerTarget.y, 3.5, dt);
    placeCamera(p, time);
    camera.updateMatrixWorld();

    const tod = track(TOD, p);
    // The page's ink follows the light: mangrove ink over the day, moonlight from the middle of the sunset.
    const dusk = p > nightfall + (nightInk ? -0.004 : 0.004);
    if (dusk !== nightInk) {
      nightInk = dusk;
      root.classList.toggle('world-night', dusk);
    }
    const atm = sampleAtmosphere(tod);
    const yaw = Math.atan2(forward.x, -forward.z);
    sky.update(atm, { time, camera, yaw, pointer });
    fog.color.copy(atm.fog);
    fog.density = atm.fogDensity;
    renderer.setClearColor(atm.fog);
    hemi.color.copy(atm.hemiSky);
    hemi.groundColor.copy(atm.hemiGround);
    hemi.intensity = atm.hemi;
    sun.color.copy(atm.light);
    sun.intensity = atm.lightI;
    const az = yaw + atm.sunAz;
    // The light (and its shadow map) is aimed at the river ahead, where the camera is looking.
    focus.set(camera.position.x + forward.x * SHADOW_HALF * 0.45, 0, camera.position.z + forward.z * SHADOW_HALF * 0.45);
    sun.position.set(Math.sin(az) * Math.cos(atm.lightEl), Math.sin(atm.lightEl), -Math.cos(az) * Math.cos(atm.lightEl)).multiplyScalar(260).add(focus);
    sun.target.position.copy(focus);
    sun.target.updateMatrixWorld();

    water.update(atm, time, fog);
    flora.update(time, 0.75 + Math.sin(time * 0.13) * 0.35, camera.position);
    fauna.update(dt * (still ? 0 : 1), time, { camera, night: atm.night, tod });
    sound.update({ camera, forward, tod, night: atm.night, progress: p, speed: Math.abs(pTarget - p) });

    // Lighter in the hero, where the title stands in open sky, and settled once the programme begins.
    const settle = clamp(scrollY / innerHeight);
    mistAmount = damp(mistAmount, lerp(heroMist(), MIST.page, settle) * lerp(1, MIST.night, atm.night), 2.5, dt);
    // The page's amount is the air's average: near surfaces keep a little more of their colour, the far forest
    // gives up a little more, and a low bank of mist drifts over the water between them (see air.js).
    airUniforms.uAir.value.set(mistAmount * 0.92, Math.min(0.95, mistAmount * 1.05), 1, time);
    // Under the dark day ink the mist sits halfway between the fog and the horizon haze, the brightest air in the
    // frame, so it lifts the forest most per step. Once the ink turns to moonlight it drifts toward the upper sky
    // instead, deepening the land rather than lifting it toward a sunset glow behind light type.
    mistTarget.copy(atm.fog).lerp(nightInk ? atm.upper : atm.horizon, 0.5);
    mistColor.lerp(mistTarget, ready ? 1 - Math.exp(-4 * dt) : 1);
    airUniforms.uAirColor.value.copy(mistColor);

    // The shadow map is drawn by the main pass, whose camera sees every layer; the mirror reuses last
    // frame's map. On the first frame there is none yet, so the mirror draws it once itself.
    renderer.shadowMap.needsUpdate = shadows && frame === 1;
    if (water.reflect && (tier === 2 || frame % 2 === 0 || water.dirty)) {
      // The mirror reflects the forest itself; the air is laid over the water's surface afterwards.
      airUniforms.uAir.value.z = 0;
      water.renderReflection(renderer, scene, camera);
      airUniforms.uAir.value.z = 1;
    }
    renderer.shadowMap.needsUpdate = shadows;
    renderer.render(scene, camera);

    if (!ready) {
      ready = true;
      root.classList.add('has-world', 'world-ready');
    }
  }

  function run() {
    if (raf || lost || retired) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }
  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
  }
  // Avoid drawing two live 3D scenes together, or playing forest sounds over the film.
  function syncPlayback() {
    const quiet = document.hidden || document.getElementById('journey-film')?.open;
    if (quiet || root.classList.contains('journey-active')) stop();
    else run();
    if (quiet) sound.suspend();
    else sound.resume();
  }
  document.addEventListener('visibilitychange', syncPlayback);
  document.addEventListener('journeychange', syncPlayback);
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    nightInk = false;
    stop();
    root.classList.remove('has-world', 'world-night', 'world-ready');
  });
  // three.js rebuilds its GPU resources on restore, and the first frame back fades the world in again.
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    ready = false;
    warm = 0;
    syncPlayback();
  });
  syncPlayback();

  if (soundButton) {
    const label = soundButton.querySelector('[data-sound-label]');
    const sync = (on) => {
      soundButton.setAttribute('aria-pressed', String(on));
      soundButton.setAttribute('aria-label', on ? 'Mute the sounds of the Sundarbans' : 'Play the sounds of the Sundarbans');
      if (label) label.textContent = on ? 'Sound on' : 'Sound off';
    };
    sync(false);
    soundButton.hidden = false;
    soundButton.addEventListener('click', async () => {
      const on = await sound.toggle();
      sync(on);
    });
  }
}

start();

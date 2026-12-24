/* Game shell: renderer, bicycle physics, HUD, screens and input. Levels plug into this. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const canvas = $('game'), wrap = document.querySelector('.canvas-wrap');
const mini = $('minimap'), mctx = mini.getContext('2d');
const { store, audio } = HH;

/* ───────── Level text ───────── */
const INFO = {
  1: { name: 'Rose Run', icon: '🌹', item: 'Roses', items: 'roses', tag: 'LEVEL 01',
    blurb: 'Collect five roses and deliver them to the Flower Market before sunset.',
    brief: 'Hop on your cycle, collect roses from five gardens around town, dodge the autos and buses, and deliver them to the flower market before sunset.',
    success: ['Hosur’s flower hero!', 'Five roses delivered. The flower market is ready for business!'], fail: 'The sun has set!',
    credit: '' },
  2: { name: 'Mango Mission', icon: '🥭', item: 'Mango baskets', items: 'baskets', tag: 'LEVEL 02',
    blurb: 'Collect five mango baskets and deliver them safely through Hosur.',
    brief: 'Start at Hosur Railway Station, collect five baskets of mangoes, avoid traffic and deliver them to the market zone before time runs out. The mango sellers are Waiting.',
    success: ['Mango Mission Completed!', ''], fail: 'Time’s up!' }
};

/* ───────── Renderer ───────── */
let renderer = null;
try {
  if (window.THREE) renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) { renderer = null; }
const camera = new THREE.PerspectiveCamera(70, 1.6, 0.2, 600);
camera.rotation.order = 'YXZ';
const bikeScene = new THREE.Scene();
const bikeCam = new THREE.PerspectiveCamera(62, 1.6, 0.05, 10);
const bikeHemi = new THREE.HemisphereLight(0xffffff, 0x665a48, 0.8);
const bikeSun = new THREE.DirectionalLight(0xfff0d0, 0.65);
bikeSun.position.set(-1, 2, 1);
bikeScene.add(bikeHemi, bikeSun);
let bike = null;
if (renderer) {
  renderer.autoClear = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  HH.kit.setAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  bike = HH.buildBike(bikeScene);
}

/* ───────── Graphics quality ───────── */
const coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;
const quality = { shadows: true, range: 390, ratio: 1 };
let frameSum = 0, frameCount = 0;
function applyQuality() {
  if (!renderer) return;
  const mode = store.data.settings.quality, dpr = window.devicePixelRatio || 1;
  if (mode === 'high') Object.assign(quality, { shadows: true, range: 420, ratio: Math.min(dpr, 1.75) });
  else if (mode === 'low') Object.assign(quality, { shadows: false, range: 300, ratio: Math.min(dpr, 1) });
  else Object.assign(quality, { shadows: !coarse, range: coarse ? 320 : 390, ratio: Math.min(dpr, coarse ? 1.5 : 1.75) });
  renderer.setPixelRatio(quality.ratio);
  frameSum = frameCount = 0;
  resize();
}
// In automatic mode, trade sharpness and shadows for frame rate when a device struggles
function adapt(dt) {
  if (store.data.settings.quality !== 'auto' || !running || dt <= 0 || dt >= 0.05 * 4) return;
  frameSum += dt; frameCount++;
  if (frameCount < 90) return;
  const avg = frameSum / frameCount; frameSum = frameCount = 0;
  if (avg > 1 / 36) {
    if (quality.ratio > 0.8) quality.ratio = Math.max(0.75, quality.ratio - 0.25);
    else { quality.shadows = false; quality.range = 280; }
    renderer.setPixelRatio(quality.ratio); resize();
  }
}

/* ───────── State ───────── */
const MAX_SPEED = 13, REVERSE_SPEED = 3;
const keys = new Set();
const built = {};
let level = null, levelId = store.data.selected;
let running = false, paused = false, ended = false;
let score = 0, items = 0, elapsed = 0, collisions = 0;
let last = 0, clock = 0, shake = 0, hitCool = 0, throttle = 0, toastTimer = 0, noticeTimer = 0;
const player = { x: 0, z: 0, yaw: 0, speed: 0, steer: 0, pedal: 0, knockX: 0, knockZ: 0 };
const env = { player, camera, bikeSun, bikeHemi, audio, quality };

function loadLevel(id) {
  levelId = id;
  const info = INFO[id];
  document.querySelector('.level-tag').firstChild.textContent = info.tag;
  document.querySelector('.level-tag b').textContent = `${info.icon} ${info.name.toUpperCase()}`;
  $('itemLabel').textContent = info.item.toUpperCase();
  $('timeLabel').textContent = id === 1 ? 'DAYLIGHT' : 'TIME LEFT';
  $('footLevel').textContent = info.tag;
  $('mapCredit').textContent = id === 2 ? HH.roads.attribution : '';
  $('mapCredit').classList.toggle('hidden', id !== 2);
  if (!renderer) return;
  if (!built[id]) built[id] = HH.levels[id](env);          // built once, then reused
  level = built[id];
  camera.near = level.camera.near; camera.far = level.camera.far; camera.updateProjectionMatrix();
  resetRide();
}
function resetRide() {
  Object.assign(player, { speed: 0, steer: 0, pedal: 0, knockX: 0, knockZ: 0 }, level.spawn);
  score = 0; items = 0; elapsed = 0; collisions = 0; shake = 0; hitCool = 0; throttle = 0; ended = false;
  level.reset(); bike.setCargo(level.cargo, 0); keys.clear();
  updateHud();
}

/* ───────── HUD ───────── */
const hudCache = {};
function put(id, value) { if (hudCache[id] !== value) { hudCache[id] = value; $(id).textContent = value; } }
function updateHud() {
  if (!level) return;
  const h = level.hud();
  put('mission', h.mission); put('missionDetail', h.detail); put('daylight', h.time);
  put('roseCount', `${INFO[levelId].icon} ${items} / ${level.total}`);
  put('score', String(score).padStart(4, '0'));
}
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.style.opacity = 1;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.style.opacity = 0, 2400);
}
function discover(l) {
  if (!store.discover(l.id)) return;
  $('noticeHead').textContent = `${l.icon} Landmark Discovered!`;
  $('noticeName').textContent = l.name;
  $('noticeTamil').textContent = l.tamil;
  $('noticeInfo').textContent = l.info;
  $('notice').classList.add('show'); audio.chime();
  clearTimeout(noticeTimer); noticeTimer = setTimeout(() => $('notice').classList.remove('show'), 7000);
}

/* ───────── What levels can ask the shell to do ───────── */
const game = {
  toast, discover,
  collect(points) {
    items++; score += points; audio.chime();
    store.addItem(level.cargo === 'rose' ? 'roses' : 'mangoes');
    bike.setCargo(level.cargo, items);
  },
  crash(major, message) {
    if (hitCool > 0) return;
    hitCool = 1.2; collisions++;
    const s = HH.mangoMission.scoring;
    score = Math.max(0, score - (levelId === 2 && major ? s.major : s.minor));
    shake = major ? 0.7 : 0.4; audio.thud(); toast(message);
    wrap.classList.add('hit'); setTimeout(() => wrap.classList.remove('hit'), 250);
  },
  finish(success, bonus) { score += bonus; finish(success); }
};

function fmtTime(s) { if (s == null) return '—'; const m = Math.floor(s / 60); return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`; }
function finish(success) {
  if (ended) return;
  ended = true; running = false; keys.clear(); wrap.classList.remove('playing');
  $('notice').classList.remove('show');
  updateHud();
  const info = INFO[levelId], name = store.displayName();
  const r = store.recordResult(levelId, { success, score, time: elapsed });      // saved before anything is shown
  if (success) audio.fanfare();
  $('endEmoji').textContent = success ? (levelId === 2 ? '🎉' : '🏆') : '🌇';
  $('endEyebrow').textContent = success ? 'MISSION COMPLETE' : 'MISSION NOT COMPLETE';
  $('endTitle').textContent = success ? info.success[0] : info.fail;
  $('endText').textContent = success
    ? (levelId === 2 ? `Amazing ride, ${name}! You’ve successfully delivered fresh mangoes across Hosur!` : info.success[1])
    : `You collected ${items} of ${level.total} ${info.items}, ${name}. Try another ride and beat your score.`;
  const rows = [['Final score', String(score).padStart(4, '0') + (r.newBest && score > 0 ? '  ★ new best' : '')],
    ['Completion time', success ? fmtTime(elapsed) + (r.newTime ? '  ★ fastest' : '') : '—'],
    [info.item, `${items} / ${level.total}`], ['Collisions', String(collisions)],
    ['Personal best', `${r.best}${r.bestTime != null ? ' · ' + fmtTime(r.bestTime) : ''}`]];
  const list = $('endStats'); list.textContent = '';
  rows.forEach(([k, v]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k; dd.textContent = v; list.append(dt, dd);
  });
  $('nextBtn').classList.toggle('hidden', !(levelId === 1 && store.isUnlocked(2)));
  $('endScreen').classList.remove('hidden');
  if (r.unlockedNew) HH.ui.celebrate();
}

/* ───────── Starting, pausing, leaving ───────── */
function briefing(id) {
  if (!store.isUnlocked(id)) return;
  store.select(id);
  running = false; paused = false; wrap.classList.remove('playing');
  loadLevel(id);
  const info = INFO[id], l = store.data.levels[id];
  $('startEmoji').textContent = info.icon; $('startTitle').textContent = info.name; $('startText').textContent = info.brief;
  $('startEyebrow').textContent = `VANAKKAM, ${store.displayName().toUpperCase()}`;
  $('startBest').textContent = l.plays || l.bestScore ? `Personal best ${l.bestScore}${l.bestTime != null ? ' · ' + fmtTime(l.bestTime) : ''}` : '';
  $('startScreen').classList.remove('hidden'); $('endScreen').classList.add('hidden');
  if (!renderer) { $('startText').textContent = 'This browser could not start 3D graphics (WebGL).'; $('startBtn').disabled = true; }
}
function start() {
  if (!level) return;
  audio.init(); resetRide();
  wrap.classList.add('playing');
  $('startScreen').classList.add('hidden'); $('endScreen').classList.add('hidden');
  running = true; paused = false; audio.bell();
  if (document.activeElement) document.activeElement.blur();
  toast(levelId === 1 ? 'Pedal off! Follow the arrow to your first roses 🌹' : 'Follow the arrow to your first mango basket 🥭');
}
function pause() { if (running) { running = false; paused = true; keys.clear(); } }
function resume() {
  if (!paused) return;
  paused = false; running = true; keys.clear();
}
function quit() { running = false; paused = false; wrap.classList.remove('playing'); $('notice').classList.remove('show'); }

/* ───────── Physics ───────── */
const down = (...k) => k.some(x => keys.has(x));
function update(dt) {
  elapsed += dt;
  hitCool = Math.max(0, hitCool - dt);
  const fwd = down('ArrowUp', 'w'), back = down('ArrowDown', 's');
  const turn = (down('ArrowLeft', 'a') ? 1 : 0) - (down('ArrowRight', 'd') ? 1 : 0);
  const top = level.onRoad(player.x, player.z) ? MAX_SPEED : MAX_SPEED * 0.72;
  throttle += ((fwd ? 1 : 0) - throttle) * Math.min(1, dt * 6);       // legs take a moment to get going
  if (fwd) player.speed += 7.4 * throttle * dt;
  if (back) player.speed -= (player.speed > 0 ? 17 : 4) * dt;
  if (!fwd && !back) player.speed -= Math.sign(player.speed) * Math.min(Math.abs(player.speed), 2.6 * dt);
  if (player.speed > top) player.speed = Math.max(top, player.speed - 9 * dt);
  player.speed = Math.max(-REVERSE_SPEED, player.speed);

  player.steer += (turn - player.steer) * Math.min(1, dt * 8);
  const grip = Math.min(1, 0.45 + Math.abs(player.speed) / 7) * (1 - Math.max(0, player.speed - 7) * 0.035);
  player.yaw += player.steer * 2.1 * grip * (player.speed < -0.2 ? -1 : 1) * dt;
  player.pedal += Math.abs(player.speed) * dt * 0.95;

  player.x += (-Math.sin(player.yaw) * player.speed + player.knockX) * dt;
  player.z += (-Math.cos(player.yaw) * player.speed + player.knockZ) * dt;
  const decay = Math.exp(-6 * dt); player.knockX *= decay; player.knockZ *= decay;
  level.clamp(player);

  const bump = level.collide(player, 0.8, game);
  if (bump && Math.abs(player.speed) > 3) {
    if (levelId === 1 && Math.abs(player.speed) > 8) { shake = 0.3; audio.thud(); }
    player.speed *= Math.exp(-5 * dt);
  }
  level.step(dt, game);
}

/* ───────── Drawing ───────── */
function updateGuide() {
  const g = $('guide'), t = running && level.guide();
  g.style.display = t ? 'flex' : 'none';
  if (!t) return;
  const dx = t.aim.x - player.x, dz = t.aim.z - player.z;
  const rel = Math.atan2(-dx, -dz) - player.yaw;               // positive = to the left
  $('arrow').style.transform = `rotate(${-rel}rad)`;
  put('guideText', `${t.name} · ${Math.round(t.dist)} m`);
  put('location', `${t.place} · ${Math.round(Math.abs(player.speed) * 2.4)} km/h`);
}
function resize() {
  if (!renderer) return;
  const w = wrap.clientWidth, h = wrap.clientHeight || Math.round(w * 0.625);
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  const aspect = w / h;
  camera.aspect = bikeCam.aspect = aspect;
  camera.fov = aspect >= 1.2 ? 68 : Math.min(88, 68 + (1.2 - aspect) * 34);
  bikeCam.fov = aspect >= 1.2 ? 62 : 70;
  bike.group.scale.x = Math.min(1, Math.max(0.62, aspect / 1.15));
  camera.updateProjectionMatrix(); bikeCam.updateProjectionMatrix();
}
function render(dt) {
  clock += dt;
  shake = Math.max(0, shake - dt * 1.4);
  const moving = Math.min(1, Math.abs(player.speed) / 6);
  const bob = Math.sin(player.pedal * 2) * 0.035 * moving, sway = Math.sin(player.pedal) * 0.012 * moving;
  const jx = (Math.random() - 0.5) * shake * 0.35, jy = (Math.random() - 0.5) * shake * 0.35;
  const lean = player.steer * moving * 0.07;
  camera.position.set(player.x + jx, 2.15 + bob + jy, player.z);
  camera.rotation.set(-0.13, player.yaw, lean + sway);
  level.animate(dt, clock);
  bike.animate(dt, player, bob, sway, lean, shake);
  renderer.clear();
  renderer.render(level.scene, camera);
  renderer.clearDepth();
  renderer.render(bikeScene, bikeCam);
}
function loop(now) {
  const raw = (now - last) / 1000 || 0, dt = Math.min(raw, 0.05); last = now;
  if (level) {
    // nothing to redraw while a full-screen menu covers the game
    if (!HH.ui.isOpen()) {
      if (running) { update(dt); updateHud(); }
      render(dt); updateGuide(); level.drawMinimap(mctx, mini.width, running);
      adapt(raw);
    }
    audio.update(dt, running);
  }
  requestAnimationFrame(loop);
}

/* ───────── Input ───────── */
const keyName = e => e.key.length === 1 ? e.key.toLowerCase() : e.key;
window.addEventListener('keydown', e => {
  if (e.key === 'Escape') { HH.ui.escape(); return; }
  // never steal keys from the name box or menu buttons
  if (HH.ui.isOpen() || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = keyName(e);
  if (running && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(k)) e.preventDefault();
  if (running && !e.repeat && (k === 'b' || k === ' ')) audio.bell();
  if (!e.repeat && k === 'm') HH.ui.setSound(!store.data.settings.sound);
  keys.add(k);
});
window.addEventListener('keyup', e => keys.delete(keyName(e)));
window.addEventListener('blur', () => keys.clear());
document.querySelectorAll('[data-dir]').forEach(btn => {
  const k = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }[btn.dataset.dir];
  const on = e => { e.preventDefault(); keys.add(k); btn.classList.add('pressed'); };
  const off = e => { e.preventDefault(); keys.delete(k); btn.classList.remove('pressed'); };
  btn.addEventListener('pointerdown', on);
  ['pointerup', 'pointerleave', 'pointercancel', 'lostpointercapture'].forEach(n => btn.addEventListener(n, off));
  btn.addEventListener('contextmenu', e => e.preventDefault());
});
$('startBtn').addEventListener('click', start);
$('againBtn').addEventListener('click', start);
$('nextBtn').addEventListener('click', () => briefing(2));
$('levelsBtn').addEventListener('click', () => HH.ui.levels());
$('muteBtn').addEventListener('click', e => { HH.ui.setSound(!store.data.settings.sound); e.currentTarget.blur(); });
$('bellBtn').addEventListener('click', e => { audio.init(); audio.bell(); e.currentTarget.blur(); });
window.addEventListener('pointerdown', () => audio.init(), { once: true });
document.addEventListener('visibilitychange', () => { keys.clear(); last = performance.now(); });
if (window.ResizeObserver) new ResizeObserver(resize).observe(wrap);
window.addEventListener('resize', resize);

HH.game = { briefing, pause, resume, quit, applyQuality, resize,
  get paused() { return paused; }, get running() { return running; }, get levelId() { return levelId; }, INFO, fmtTime };
// hooks used by the automated tests
HH.test = { player, keys, get level() { return level; }, get state() { return { running, score, items, collisions, elapsed }; },
  step: dt => { if (running) { update(dt); updateHud(); } }, draw: () => { render(0.016); updateGuide(); level.drawMinimap(mctx, mini.width, running); } };

HH.ui.init();
applyQuality();
loadLevel(store.data.selected);
briefing(store.data.selected);
HH.ui.welcome();
requestAnimationFrame(loop);
})();

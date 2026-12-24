/* Level 2: Mango Mission. Rules, traffic, navigation and mini-map. */
HH.levels = HH.levels || {};
HH.levels[2] = function buildMangoMission(env) {
'use strict';
const { mat, box, cyl, ball, makeMarker, makeSky, makeVehicle, makePerson } = HH.kit;
const { geo, mangoMission: cfg } = HH;
const S = cfg.scoring, TOTAL = cfg.points.length;
const map = geo.build(HH.roads);
const MAJOR = map.edges.map((e, i) => (e.kind !== 'street' ? i : -1)).filter(i => i >= 0);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe8f2, 90, 330);
const hemi = new THREE.HemisphereLight(0xfff8ec, 0x8a8456, 0.62);
const sun = new THREE.DirectionalLight(0xffe6b8, 0.62);
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 10, far: 250 });
sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.6;
scene.add(hemi, sun, sun.target);
const { sky, skyUniforms, sunBall, clouds, cloudMat } = makeSky(scene);
const puffs = HH.kit.mergeByMaterial(clouds);             // the clouds move as one, so draw them as one
clouds.clear(); puffs.forEach(p => clouds.add(p.mesh));
const town = HH.buildTown(scene, map);
const { stalls, delivery, sites } = town;

const birds = new THREE.Group(); scene.add(birds);
for (let i = 0; i < 9; i++) {
  const b = new THREE.Group(); birds.add(b);
  [-1, 1].forEach(s => box(b, 1.1, 0.05, 0.3, 0x2b2f33, s * 0.55, 0, 0));
}

const markers = stalls.map(s => makeMarker(scene, s.x, s.z, 0xffb014));
const goal = makeMarker(scene, delivery.x, delivery.z, 0x2fbf71);
const icons = stalls.map(s => {                 // a big floating mango over each point
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 12), new THREE.MeshLambertMaterial({ color: 0xffb014, emissive: 0x5a3000 }));
  m.scale.set(0.85, 1.15, 0.8); m.rotation.z = -0.35; g.add(m);
  const leaf = ball(g, 0.3, 0x3f9a50, 0.45, 0.85, 0); leaf.scale.set(1.4, 0.3, 0.7);
  g.position.set(s.x, 3, s.z); scene.add(g); return g;
});
const flyers = [];                              // mangoes that hop into the basket
for (let i = 0; i < 6; i++) { const m = ball(scene, 0.28, 0xffb014, 0, -10, 0); m.visible = false; flyers.push(m); }
let flyT = 1, flyFrom = null;

/* ───────── Traffic (keeps left) ───────── */
function makeTwoWheeler(color) {                // nose points to +x
  const g = new THREE.Group();
  [-0.65, 0.65].forEach(x => { const w = cyl(g, 0.33, 0.33, 0.16, 0x222a28, x, 0.33, 0, 12); w.rotation.x = Math.PI / 2; });
  box(g, 1.1, 0.35, 0.3, color, 0, 0.65, 0);
  box(g, 0.1, 0.6, 0.6, 0x222a28, 0.6, 0.9, 0);
  box(g, 0.36, 0.7, 0.4, 0x3d4d66, -0.1, 1.2, 0);
  ball(g, 0.2, 0xc98a62, -0.02, 1.72, 0); ball(g, 0.22, color, -0.05, 1.8, 0);
  return g;
}
const TYPES = {
  auto: { len: 2.8, wid: 1.6, speed: 7.5 }, car: { len: 3.6, wid: 1.8, speed: 9 },
  bus: { len: 8.6, wid: 2.7, speed: 7 }, moto: { len: 1.9, wid: 0.8, speed: 9.5 }
};
const fleet = [...Array(6).fill(['auto', 0xf2c230]), ...[0xd85e4e, 0x5a8fb5, 0xe8e6df, 0x956ca8, 0x3f7f8c].map(c => ['car', c]),
  ...[0xc4453b, 0x3e8e5a, 0x2f6fa3].map(c => ['bus', c]), ...[0x222a28, 0xc9302c, 0x2f6fa3, 0x444c55, 0x7c5aa6, 0x2f9463].map(c => ['moto', c])];
const cars = fleet.map(([type, color]) => {
  const mesh = type === 'moto' ? makeTwoWheeler(color) : makeVehicle(type, type === 'auto' && Math.random() < 0.3 ? 0x2f9463 : color);
  const body = new THREE.Group();
  HH.kit.mergeByMaterial(mesh).forEach(part => { part.mesh.castShadow = true; body.add(part.mesh); });
  scene.add(body);
  return { type, mesh: body, ...TYPES[type], v: 0, x: 0, z: 0, hx: 1, hz: 0, from: 0, to: 1, edge: 0, t: 0, cool: 0, hit: 0, grace: 0, stuck: 0 };
});
const other = (e, n) => (e.a === n ? e.b : e.a);
function laneTarget(c) {
  const a = map.nodes[c.from], b = map.nodes[c.to], e = map.edges[c.edge];
  const ux = (b.x - a.x) / e.len, uz = (b.z - a.z) / e.len, off = e.oneway ? e.width / 6 : e.width / 4;
  return { x: a.x + ux * c.t + uz * off, z: a.z + uz * c.t - ux * off, ux, uz };    // (uz, -ux) is the rider's left
}
// Put a vehicle somewhere out of sight around the player (vehicles are reused, never re-created)
function spawn(c, near, minD, maxD) {
  for (let tries = 0; tries < 60; tries++) {
    const i = MAJOR[Math.floor(Math.random() * MAJOR.length)], e = map.edges[i];
    if (c.type === 'bus' && e.kind === 'local') continue;
    const flip = !e.oneway && Math.random() < 0.5;
    c.edge = i; c.from = flip ? e.a : e.b; c.to = flip ? e.b : e.a; c.t = Math.random() * e.len;
    const p = laneTarget(c), d = Math.hypot(p.x - near.x, p.z - near.z);
    if (tries < 50 && (d < minD || d > maxD || cars.some(o => o !== c && Math.hypot(o.x - p.x, o.z - p.z) < 14))) continue;
    c.x = p.x; c.z = p.z; c.hx = p.ux; c.hz = p.uz; c.v = c.speed * 0.6; c.hit = 0; c.stuck = 0;
    return;
  }
}
// Next road at a junction: avoid U-turns and very sharp turns unless there is no other way
function nextEdge(c) {
  const node = c.to, here = map.nodes[node], prev = map.nodes[c.from];
  const inx = here.x - prev.x, inz = here.z - prev.z, inl = Math.hypot(inx, inz) || 1;
  const options = here.edges.filter(i => i !== c.edge && !(map.edges[i].oneway && map.edges[i].a !== node)).map(i => {
    const o = map.nodes[other(map.edges[i], node)];
    return { i, cos: ((o.x - here.x) * inx + (o.z - here.z) * inz) / (map.edges[i].len * inl || 1) };
  });
  const big = o => map.edges[o.i].kind !== 'street' && (c.type !== 'bus' || map.edges[o.i].kind !== 'local');
  let good = options.filter(o => o.cos > -0.4 && big(o));
  if (!good.length) good = options.filter(o => o.cos > -0.4);
  if (!good.length) good = options;
  if (!good.length && map.edges[c.edge].oneway) { spawn(c, env.player, 130, 250); return; }
  const i = good.length ? good[Math.floor(Math.random() * good.length)].i : c.edge;   // dead end: turn back
  c.t = 0; c.edge = i; c.from = node; c.to = other(map.edges[i], node);
}
function drive(c, dt, game) {
  const p = env.player;
  let want = c.speed;
  const len = map.edges[c.edge].len;
  const slowNode = (n, d) => d < 16 && map.nodes[n].edges.length >= 3;
  if (slowNode(c.to, len - c.t) || slowNode(c.from, c.t)) want *= 0.5;
  const ahead = (x, z) => { const dx = x - c.x, dz = z - c.z; return { along: dx * c.hx + dz * c.hz, across: dx * c.hz - dz * c.hx }; };
  if (c.stuck < 4) for (const o of cars) {                // queue behind other traffic
    if (o === c || c.hx * o.hx + c.hz * o.hz < 0.3) continue;
    const r = ahead(o.x, o.z);
    if (r.along > 0 && r.along < (c.len + o.len) / 2 + 6 && Math.abs(r.across) < 2) want = Math.min(want, r.along < (c.len + o.len) / 2 + 2 ? 0 : o.v * 0.9);
  }
  const me = ahead(p.x, p.z);
  if (me.along > 0 && me.along < c.len / 2 + 9 && Math.abs(me.across) < c.wid / 2 + 0.9) {   // brake for the cyclist
    want = 0;
    if (c.cool === 0) { c.cool = 4; env.audio.horn(); }
  }
  c.cool = Math.max(0, c.cool - dt);
  c.grace = Math.max(0, c.grace - dt);
  c.hit = Math.max(0, c.hit - dt);
  if (c.hit > 0) want = 0;
  c.stuck = c.v < 0.5 ? c.stuck + dt : 0;
  if (c.stuck > 6) c.stuck = 0;
  c.v += Math.max(-14 * dt, Math.min(4 * dt, want - c.v));
  c.t += c.v * dt;
  if (c.t >= map.edges[c.edge].len) {
    // at a dead end far from the rider, reuse the vehicle elsewhere instead of turning round in the road
    if (map.nodes[c.to].edges.length === 1 && Math.hypot(c.x - p.x, c.z - p.z) > 70) spawn(c, p, 130, 250);
    else nextEdge(c);
  }
  // ease toward the lane so corners are smooth rather than snapping
  const g = laneTarget(c), k = Math.min(1, dt * 5);
  c.x += g.ux * c.v * dt; c.z += g.uz * c.v * dt;
  c.x += (g.x - c.x) * k; c.z += (g.z - c.z) * k;
  c.hx += (g.ux - c.hx) * k; c.hz += (g.uz - c.hz) * k;
  const h = Math.hypot(c.hx, c.hz);
  if (h < 0.05) { c.hx = g.ux; c.hz = g.uz; } else { c.hx /= h; c.hz /= h; }
  if (Math.hypot(c.x - p.x, c.z - p.z) > 280) spawn(c, p, 130, 250);

  // collision with the bicycle
  const dx = p.x - c.x, dz = p.z - c.z, along = dx * c.hx + dz * c.hz, across = dx * c.hz - dz * c.hx, R = 0.7;
  if (Math.abs(along) < c.len / 2 + R && Math.abs(across) < c.wid / 2 + R) {
    const side = across >= 0 ? 1 : -1;
    const closing = Math.hypot(-Math.sin(p.yaw) * p.speed - c.hx * c.v, -Math.cos(p.yaw) * p.speed - c.hz * c.v);
    const push = c.wid / 2 + R + 0.05 - side * across;
    p.x += c.hz * side * push; p.z += -c.hx * side * push;
    p.knockX = c.hz * side * 8 + c.hx * c.v * 0.6; p.knockZ = -c.hx * side * 8 + c.hz * c.v * 0.6;
    p.speed *= 0.25; c.hit = 1.2;
    const major = closing >= 11 || (c.type === 'bus' && closing >= 6);
    // one penalty per encounter: the same vehicle cannot charge again while it is getting clear
    const fresh = c.grace <= 0; c.grace = 3;
    if (fresh && closing > 1.5) game.crash(major, major ? `Big bump! −${S.major}` : `Careful! Traffic −${S.minor}`);
  }
}

/* ───────── Rules ───────── */
let timeLeft = cfg.timeLimit, taken = stalls.map(() => false), count = 0, wasBumping = false, route = null, routeAge = 9;

// spawn on the left side of the road outside the railway station, facing the first point
const startSite = town.site(cfg.startAt);
const spawnPoint = (() => {
  const r = map.route(startSite.road, stalls[0]);
  const p = map.along(r.pts, 4), q = map.along(r.pts, 14);
  const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1;
  return { x: p.x + dz / l * 2.6, z: p.z - dx / l * 2.6, yaw: Math.atan2(-dx, -dz) };
})();

function target() {
  if (count === TOTAL) return delivery;
  const p = env.player; let best = null, bd = 1e9;
  const to = map.router(p);
  stalls.forEach((s, i) => {
    if (taken[i]) return;
    // nearest by road, so the arrow never picks a point that is only close through buildings
    const d = to(s).len;
    if (d < bd) { bd = d; best = s; }
  });
  return best;
}
let aimAt = null;
function refreshRoute() {
  const p = env.player;
  aimAt = target();
  route = aimAt ? map.route(p, aimAt) : null;
  routeAge = 0;
}

return {
  id: 2, scene, camera: { near: 0.4, far: 620 }, spawn: spawnPoint, total: TOTAL, cargo: 'mango', map, town,
  reset() {
    timeLeft = cfg.timeLimit; taken = stalls.map(() => false); count = 0; wasBumping = false; route = null; routeAge = 9; flyT = 1;
    markers.forEach(m => m.group.visible = true); icons.forEach(i => i.visible = true); goal.group.visible = false;
    cars.forEach(c => { c.x = c.z = 1e6; });
    cars.forEach(c => spawn(c, spawnPoint, 35, 220));
  },
  onRoad: (x, z) => map.clearance(x, z) < 1.5 || town.paths.some(q => geo.segPoint(x, z, q.a, q.b).d < 3.5),
  clamp(p) {
    const B = map.bounds;
    p.x = Math.max(B.x0 - 110, Math.min(B.x1 + 110, p.x)); p.z = Math.max(B.z0 - 110, Math.min(B.z1 + 110, p.z));
  },
  collide(player, R, game) {
    const speed = Math.abs(player.speed), bump = town.collide(player, R);
    if (bump && !wasBumping && speed >= 5 && game) {
      const major = speed >= 10.5;
      game.crash(major, major ? `Big bump! −${S.major}` : `Bumped into something −${S.minor}`);
    }
    wasBumping = bump;
    return bump;
  },
  step(dt, game) {
    const p = env.player;
    routeAge += dt;
    cars.forEach(c => drive(c, dt, game));
    stalls.forEach((s, i) => {
      if (taken[i] || Math.hypot(p.x - s.x, p.z - s.z) >= 5) return;
      taken[i] = true; markers[i].group.visible = icons[i].visible = false;
      count++; flyT = 0; flyFrom = { x: s.cart.x, z: s.cart.z }; routeAge = 9;
      game.collect(S.basket);
      if (count === TOTAL) { goal.group.visible = true; game.toast('All 5 baskets! Deliver to the market zone 🏁'); }
      else game.toast(`${s.name}: basket ${count}/${TOTAL} 🥭`);
    });
    for (const l of sites) if (Math.hypot(p.x - l.x, p.z - l.z) < l.radius + 30) game.discover(l);
    timeLeft -= dt;
    if (count === TOTAL && Math.hypot(p.x - delivery.x, p.z - delivery.z) < 6) {
      game.finish(true, S.delivery + Math.max(0, Math.floor(timeLeft)) * S.perSecondLeft); return;
    }
    if (timeLeft <= 0) { timeLeft = 0; game.finish(false, 0); }
  },
  hud() {
    const t = Math.ceil(timeLeft);
    return {
      mission: count === TOTAL ? 'Deliver to Market Zone' : `Collect ${TOTAL - count} basket${TOTAL - count === 1 ? '' : 's'}`,
      detail: count === TOTAL ? 'All baskets loaded! Follow the arrow to the green beam at the Flower Market.' : 'Visit the 5 mango points (orange beams), then deliver to the market zone.',
      time: `⏱ ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
    };
  },
  guide() {
    const p = env.player;
    if (routeAge > 0.35 || !route) refreshRoute();
    if (!aimAt) return null;
    const straight = Math.hypot(aimAt.x - p.x, aimAt.z - p.z), off = Math.hypot(route.snap.x - p.x, route.snap.z - p.z);
    let aim = aimAt;
    if (straight > 16) aim = off > 9 ? route.snap : map.lookahead([{ x: p.x, z: p.z }, ...route.pts]);
    let place = null;
    for (const l of sites) if (Math.hypot(p.x - l.x, p.z - l.z) < l.radius + 30) { place = l.name; break; }
    if (!place) { const n = map.nearest(p.x, p.z); place = n.d < 14 ? map.edges[n.edge].name || 'Hosur' : 'Hosur'; }
    return { name: aimAt.name, dist: straight > 16 ? route.len + off : straight, aim, place };
  },
  animate(dt, clock) {
    const p = env.player, k = 1 - timeLeft / cfg.timeLimit;
    // warm afternoon turning to evening
    const t = Math.max(0, (k - 0.35) / 0.65);
    skyUniforms.top.value.setHex(0x5fa8e0).lerp(new THREE.Color(0x5d6fa8), t);
    skyUniforms.bottom.value.setHex(0xe4f0ea).lerp(new THREE.Color(0xffb070), t);
    scene.fog.color.copy(skyUniforms.bottom.value);
    sun.color.setHex(0xffe6b8).lerp(new THREE.Color(0xff9448), t);
    env.bikeSun.color.copy(sun.color);
    sun.intensity = 0.62 - t * 0.14; hemi.intensity = 0.62 - t * 0.18; env.bikeHemi.intensity = 0.8 - t * 0.2;
    town.lampMat.emissive.setHex(t > 0.75 ? 0xffd880 : 0x000000);
    // the shadow box travels with the rider
    sun.position.set(p.x - 60 - t * 40, 100 - t * 55, p.z + 45); sun.target.position.set(p.x, 0, p.z);
    sun.castShadow = env.quality.shadows;
    sky.position.copy(env.camera.position);
    clouds.position.set(env.camera.position.x, 0, env.camera.position.z);
    sunBall.position.set(env.camera.position.x - 330, 180 - k * 130, env.camera.position.z - 190);
    cloudMat.emissive.setHex(0x777777).lerp(new THREE.Color(0xff9448), t * 0.3);
    town.cull(p.x, p.z, p.yaw, env.quality.range);
    birds.position.set(p.x, 0, p.z);
    birds.children.forEach((b, i) => {
      const a = clock * 0.16 + i * 0.7, r = 70 + i * 9;
      b.position.set(Math.cos(a) * r, 34 + i * 2.5 + Math.sin(clock + i) * 2, Math.sin(a) * r);
      b.rotation.y = -a; b.children.forEach((w, s) => w.rotation.z = (s ? -1 : 1) * Math.sin(clock * 7 + i) * 0.5);
    });
    icons.forEach((g, i) => { g.position.y = 3.2 + Math.sin(clock * 2.5 + i) * 0.3; g.rotation.y = clock * 1.3; markers[i].ring.scale.setScalar(1 + Math.sin(clock * 3 + i) * 0.07); });
    goal.ring.scale.setScalar(1.4 + Math.sin(clock * 4) * 0.1);
    town.ripples.forEach(r => r.m.position.x = r.x + Math.sin(clock * 0.5 + r.phase) * 2);
    cars.forEach(c => { c.mesh.position.set(c.x, 0, c.z); c.mesh.rotation.y = Math.atan2(-c.hz, c.hx); });
    // collection animation: mangoes arc from the cart to the bike
    if (flyT < 1) flyT = Math.min(1, flyT + dt * 1.5);
    flyers.forEach((m, i) => {
      const f = Math.max(0, Math.min(1, flyT * 1.5 - i * 0.09));
      m.visible = f > 0 && f < 1 && !!flyFrom;
      if (m.visible) {
        const fx = p.x - Math.sin(p.yaw) * 2.4, fz = p.z - Math.cos(p.yaw) * 2.4;
        m.position.set(flyFrom.x + (fx - flyFrom.x) * f, 1.4 - f * 0.4 + Math.sin(f * Math.PI) * 3, flyFrom.z + (fz - flyFrom.z) * f);
      }
    });
  },
  drawMinimap(ctx, size, running) {
    const p = env.player, k = size / 240;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, size, size);
    ctx.save(); ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2 - 3, 0, 7); ctx.clip();
    ctx.fillStyle = '#b7d69b'; ctx.fillRect(0, 0, size, size);
    ctx.translate(size / 2, size / 2); ctx.rotate(p.yaw); ctx.scale(k, k); ctx.translate(-p.x, -p.z);
    const line = (pts, w, color) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q.x, q.z) : ctx.moveTo(q.x, q.z)); ctx.stroke(); };
    const dot = (x, z, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, z, r, 0, 7); ctx.fill(); };
    const lake = town.site('lake'); dot(lake.x, lake.z, lake.radius * 0.8, '#80c3c2');
    const view = 240;
    map.lines.forEach(l => { if (l.x1 > p.x - view && l.x0 < p.x + view && l.z1 > p.z - view && l.z0 < p.z + view) line(l.pts, l.width, l.kind === 'street' ? '#8d948f' : '#5f6662'); });
    if (running && route) line(route.pts, 4.5, '#2f7de1');
    cars.forEach(c => dot(c.x, c.z, 2.6, '#f2c230'));
    stalls.forEach((s, i) => { if (!taken[i]) { dot(s.x, s.z, 9, '#fff'); dot(s.x, s.z, 7, '#ff9d0a'); } });
    dot(delivery.x, delivery.z, 10, '#fff'); dot(delivery.x, delivery.z, 8, count === TOTAL ? '#1f9d55' : '#8c6239');
    sites.forEach(l => { ctx.save(); ctx.translate(l.x, l.z); ctx.rotate(-p.yaw); ctx.font = '17px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(l.icon, 0, 0); ctx.restore(); });
    ctx.restore();
    ctx.save(); ctx.translate(size / 2, size / 2);
    if (running && aimAt) {
      const dx = aimAt.x - p.x, dz = aimAt.z - p.z;
      if (Math.hypot(dx, dz) * k > size / 2 - 12) {
        const a = Math.atan2(dz, dx) + p.yaw, r = size / 2 - 10;
        dot(Math.cos(a) * r, Math.sin(a) * r, 7, count === TOTAL ? '#1f9d55' : '#ff9d0a');
      }
    }
    ctx.fillStyle = '#17372e'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 9); ctx.lineTo(0, 4); ctx.lineTo(-8, 9); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#17372e'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2 - 3, 0, 7); ctx.stroke();
  },
  // for tests
  debug: { cars, stalls, delivery, get timeLeft() { return timeLeft; }, set timeLeft(v) { timeLeft = v; }, get taken() { return taken; }, get route() { return route; } }
};
};

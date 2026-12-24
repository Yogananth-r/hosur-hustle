/* Level 2 scenery: a town generated from the road data, with landmarks at their mapped positions.
   Scenery is grouped into square chunks so distant parts can be switched off. */
window.HH = window.HH || {};
HH.buildTown = function (scene, map) {
'use strict';
const { mat, boxGeo, box, cyl, ball, canvasTexture, sign, facadeTexture, makePerson, makeVehicle, flowerBasket, petals } = HH.kit;
const { nodes, edges, lines } = map;
const geo = HH.geo;

let seed = 20260;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = a => a[Math.floor(rnd() * a.length)];

/* ───────── Landmark sites ───────── */
const SIZE = { temple: 55, busstand: 28, station: 22, lake: 40, market: 14, postoffice: 9, sandhai: 14, court: 12, park: 30 };
const sites = HH.landmarks.map(l => {
  const p = geo.project(l.lat, l.lon), full = SIZE[l.type];
  // Keep the mapped position; if roads run close by, build the model smaller so they stay clear
  const room = () => { const n = map.nearest(p.x, p.z); return n.d - map.edges[n.edge].width / 2 - 1.5; };
  const least = Math.min(full, Math.max(6, full * 0.3));
  // only when a road runs right through the spot, nudge the model just off it
  for (let i = 0; i < 6 && room() < least; i++) {
    const n = map.nearest(p.x, p.z); let dx = p.x - n.x, dz = p.z - n.z; const d = Math.hypot(dx, dz);
    if (d < 0.5) { dx = 1; dz = 0; }
    const push = least - room() + 0.5; p.x += dx / (d || 1) * push; p.z += dz / (d || 1) * push;
  }
  const radius = Math.max(least, Math.min(full, room()));
  const road = map.nearest(p.x, p.z);
  const toRoad = { x: (road.x - p.x) / road.d, z: (road.z - p.z) / road.d };
  const q = geo.project(l.lat, l.lon);
  return { ...l, x: p.x, z: p.z, radius, scale: radius / full, road, toRoad, face: Math.atan2(toRoad.x, toRoad.z), shifted: Math.hypot(p.x - q.x, p.z - q.z) };
});
const site = id => sites.find(s => s.id === id);
// paved approach from each landmark to its road
const paths = sites.map(s => ({ a: { x: s.x + s.toRoad.x * s.radius * 0.8, z: s.z + s.toRoad.z * s.radius * 0.8 }, b: { x: s.road.x, z: s.road.z } }));

/* ───────── Mango collection points and delivery zone ───────── */
const stalls = HH.mangoMission.points.map(cfg => {
  const p = geo.project(cfg.lat, cfg.lon), n = map.nearest(p.x, p.z, e => e.kind !== 'highway' && e.len > 6), e = edges[n.edge];
  const a = nodes[e.a], b = nodes[e.b];
  const ux = (b.x - a.x) / e.len, uz = (b.z - a.z) / e.len;
  // keep off the very end of a segment so the stall is never inside a junction
  const t = Math.max(Math.min(10, e.len / 2), Math.min(n.t * e.len, e.len - Math.min(10, e.len / 2)));
  const cx = a.x + ux * t, cz = a.z + uz * t;
  let side = 1;
  const at = (s, off) => ({ x: cx - uz * s * off, z: cz + ux * s * off });
  if (map.clearance(at(1, e.width / 2 + 5).x, at(1, e.width / 2 + 5).z) < 2) side = -1;
  const ring = at(side, e.width / 2 - 1), cart = at(side, e.width / 2 + 4.5);
  return { ...cfg, x: ring.x, z: ring.z, cart, yaw: Math.atan2(ring.x - cart.x, ring.z - cart.z) };
});
const dest = site(HH.mangoMission.deliverAt);
// the delivery ring sits on the near edge of the road in front of the market, so it is always reachable
const kerb = edges[dest.road.edge].width / 2 - 1.5;
const delivery = { x: dest.road.x - dest.toRoad.x * kerb, z: dest.road.z - dest.toRoad.z * kerb, name: 'Market Delivery Zone' };

/* ───────── Colliders (rotated rectangles in a grid) ───────── */
const CELL = 24, hash = new Map();
function solid(x, z, w, d, yaw = 0) {
  const c = { x, z, hw: w / 2, hd: d / 2, cos: Math.cos(yaw), sin: Math.sin(yaw) };
  const r = Math.hypot(c.hw, c.hd) + 1.5;
  for (let gx = Math.floor((x - r) / CELL); gx <= Math.floor((x + r) / CELL); gx++)
    for (let gz = Math.floor((z - r) / CELL); gz <= Math.floor((z + r) / CELL); gz++) {
      const k = gx + ',' + gz; if (!hash.has(k)) hash.set(k, []); hash.get(k).push(c);
    }
}
function collide(player, R) {
  let bump = false;
  for (const c of hash.get(Math.floor(player.x / CELL) + ',' + Math.floor(player.z / CELL)) || []) {
    const dx = player.x - c.x, dz = player.z - c.z;
    const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;       // into the box's frame
    const qx = Math.max(-c.hw, Math.min(c.hw, lx)), qz = Math.max(-c.hd, Math.min(c.hd, lz));
    let ox = lx - qx, oz = lz - qz; const d = Math.hypot(ox, oz);
    if (d >= R) continue;
    bump = true;
    let nx, nz;
    if (d > 0.001) { nx = qx + ox / d * R; nz = qz + oz / d * R; }
    else if (c.hw - Math.abs(lx) < c.hd - Math.abs(lz)) { nx = Math.sign(lx || 1) * (c.hw + R); nz = lz; }
    else { nx = lx; nz = Math.sign(lz || 1) * (c.hd + R); }
    player.x = c.x + nx * c.cos + nz * c.sin; player.z = c.z - nx * c.sin + nz * c.cos;
  }
  return bump;
}

/* ───────── Ground and roads ───────── */
const groundTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#93b866'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = ['#86ad5c', '#9fc270', '#7ea356', '#abc277', '#b9a878'][i % 5];
    g.globalAlpha = 0.7; g.fillRect((i * 97) % w, (i * 53 + (i >> 3) * 11) % h, 2 + i % 4, 2 + i % 5);
  }
});
groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(300, 300);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600), new THREE.MeshLambertMaterial({ map: groundTex }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

function strip(list, a, b, halfW, y, shift = 0) {       // flat quad along a→b, facing up
  const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, px = -dz / l, pz = dx / l;
  const q = (p, s) => [p.x + px * (shift + s), y, p.z + pz * (shift + s)];
  const A = q(a, -halfW), B = q(a, halfW), C = q(b, halfW), D = q(b, -halfW);
  list.push(...A, ...B, ...C, ...A, ...C, ...D);
}
function disc(list, p, r, y) {
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2, b = (i + 1) / 10 * Math.PI * 2;
    list.push(p.x, y, p.z, p.x + Math.cos(b) * r, y, p.z + Math.sin(b) * r, p.x + Math.cos(a) * r, y, p.z + Math.sin(a) * r);
  }
}
const surfaces = [];
function addMesh(list, color) { surfaces.push({ list, color }); }
const walk = [], asphalt = [], paintW = [], paintY = [], paving = [];
paths.forEach(p => { strip(paving, p.a, p.b, 2.2, 0.015); });
const big = i => edges[i].kind !== 'street';
const junctions = nodes.filter(n => n.edges.filter(big).length >= 3);
const jgrid = new Map();
junctions.forEach(j => { const k = Math.floor(j.x / 40) + ',' + Math.floor(j.z / 40); if (!jgrid.has(k)) jgrid.set(k, []); jgrid.get(k).push(j); });
function nearJunction(p, r) {
  const gx = Math.floor(p.x / 40), gz = Math.floor(p.z / 40);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
    if ((jgrid.get((gx + i) + ',' + (gz + j)) || []).some(n => Math.hypot(n.x - p.x, n.z - p.z) < r)) return true;
  return false;
}
edges.forEach(e => {
  const a = nodes[e.a], b = nodes[e.b], h = e.width / 2, street = e.kind === 'street';
  strip(walk, a, b, h + (street ? 0.9 : 2.2), street ? 0.022 : 0.026); strip(asphalt, a, b, h, street ? 0.055 : 0.065);
});
// lane markings follow each whole road, so curves made of short pieces are still marked
lines.forEach(l => {
  if (l.kind === 'street') return;
  let carry = 0;
  for (let i = 1; i < l.pts.length; i++) {
    const a = l.pts[i - 1], b = l.pts[i], len = Math.hypot(b.x - a.x, b.z - a.z); if (!len) continue;
    const at = d => ({ x: a.x + (b.x - a.x) * d / len, z: a.z + (b.z - a.z) * d / len });
    for (let d = -carry; d < len; d += 7) {
      const p = at(Math.max(0, d)), q = at(Math.max(0, Math.min(len, d + 3.2)));
      if (d + 3.2 <= 0 || nearJunction(p, 9) || nearJunction(q, 9)) continue;
      strip(l.width >= 14 ? paintY : paintW, p, q, 0.13, 0.085);
    }
    carry = (carry + len) % 7;
    if (l.width >= 8 && len > 3 && !nearJunction(at(len / 2), len / 2 + 7)) [-1, 1].forEach(s => strip(paintW, a, b, 0.1, 0.085, s * (l.width / 2 - 0.6)));
  }
});
nodes.forEach(n => {                       // round off joints and junctions
  const w = Math.max(...n.edges.map(i => edges[i].width)) / 2, side = n.edges.some(big) ? 2.2 : 0.9;
  disc(walk, n, w + side, 0.019); disc(asphalt, n, w, 0.05);
});
junctions.forEach(j => j.edges.filter(big).forEach(i => {           // zebra crossings
  const e = edges[i], o = nodes[e.a] === j ? nodes[e.b] : nodes[e.a];
  if (e.len < 18) return;
  const ux = (o.x - j.x) / e.len, uz = (o.z - j.z) / e.len, d0 = 9;
  for (let k = -e.width / 2 + 1; k <= e.width / 2 - 1; k += 1.5) {
    const s = { x: j.x + ux * d0 - uz * k, z: j.z + uz * d0 + ux * k };
    strip(paintW, s, { x: s.x + ux * 2.6, z: s.z + uz * 2.6 }, 0.35, 0.09);
  }
}));
addMesh(paving, 0xc8b79a); addMesh(walk, 0xc9bea0); addMesh(asphalt, 0x55595d); addMesh(paintW, 0xf1ecd8); addMesh(paintY, 0xf0bd3c);

/* ───────── Keep-out test for scattered scenery ───────── */
function open(x, z, r) {
  if (map.clearance(x, z) < r) return false;
  if (sites.some(s => Math.hypot(x - s.x, z - s.z) < s.radius + r)) return false;
  if (paths.some(p => geo.segPoint(x, z, p.a, p.b).d < 3.5 + r)) return false;
  return !stalls.some(s => Math.hypot(x - s.cart.x, z - s.cart.z) < 9 + r || Math.hypot(x - s.x, z - s.z) < 8 + r);
}

/* ───────── Chunked instancing ───────── */
const CHUNK = 160, chunks = new Map();
function chunkAt(x, z) {
  const gx = Math.floor(x / CHUNK), gz = Math.floor(z / CHUNK), k = gx + ',' + gz;
  if (!chunks.has(k)) chunks.set(k, { cx: (gx + 0.5) * CHUNK, cz: (gz + 0.5) * CHUNK, group: new THREE.Group(), lists: new Map() });
  return chunks.get(k);
}
const kinds = new Map();
function kind(name, geometry, material, cast = true) { kinds.set(name, { geometry, material, cast }); }
const dummy = new THREE.Object3D();
function put(name, x, y, z, sx = 1, sy = 1, sz = 1, yaw = 0, color = 0xffffff, tilt = 0) {
  const c = chunkAt(x, z);
  if (!c.lists.has(name)) c.lists.set(name, []);
  dummy.position.set(x, y, z); dummy.rotation.set(0, yaw, tilt, 'YXZ'); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
  c.lists.get(name).push({ m: dummy.matrix.clone(), color });
}
const white = () => new THREE.MeshLambertMaterial({ color: 0xffffff });
const walls = ['#f0d19a', '#e4b68c', '#bcd3c2', '#f2d3c0', '#c9d8e6', '#f4ead2'];
walls.forEach((w, i) => {
  const face = new THREE.MeshLambertMaterial({ map: facadeTexture(w) }), top = new THREE.MeshLambertMaterial({ color: w });
  kind('house' + i, boxGeo, [face, face, top, top, face, face]);
});
kind('slab', boxGeo, white());
kind('tank', new THREE.CylinderGeometry(0.8, 0.8, 1.2, 10), white(), false);
const roofGeo = new THREE.ConeGeometry(0.72, 1, 4); roofGeo.rotateY(Math.PI / 4);
kind('tiles', roofGeo, white());
kind('trunk', new THREE.CylinderGeometry(0.25, 0.38, 3, 6), white());
kind('crown', new THREE.IcosahedronGeometry(2.3, 1), white());
kind('tuft', new THREE.IcosahedronGeometry(1.4, 0), white());
kind('ptrunk', new THREE.CylinderGeometry(0.16, 0.3, 7, 6), white());
const frondGeo = new THREE.ConeGeometry(0.55, 3.6, 4); frondGeo.rotateZ(-Math.PI / 2); frondGeo.translate(1.7, 0, 0); frondGeo.scale(1, 0.18, 1);
kind('frond', frondGeo, white());
kind('bush', new THREE.IcosahedronGeometry(0.9, 0), white(), false);
kind('pole', new THREE.CylinderGeometry(0.12, 0.16, 6, 6), white(), false);
const lampMat = new THREE.MeshLambertMaterial({ color: 0xfff3c4, emissive: 0x000000 });
kind('lamp', boxGeo, lampMat, false);
kind('dash', boxGeo, white(), false);

function tree(x, z, s, palm) {
  if (palm) {
    put('ptrunk', x, 3.5 * s, z, s, s, s, 0, 0x8a6a45);
    for (let k = 0; k < 7; k++) put('frond', x, 7 * s, z, s, s, s, k / 7 * Math.PI * 2, k % 2 ? 0x3f8a50 : 0x559945, -0.3);
  } else {
    put('trunk', x, 1.5 * s, z, s, s, s, 0, 0x7a5a3c);
    put('crown', x, 4.2 * s, z, s, s * 0.85, s, rnd() * 6, pick([0x3f8a50, 0x5b9958, 0x367b4c, 0x6fa84f]));
    put('tuft', x - 1.1 * s, 5.3 * s, z + 0.5, s, s, s, 0, pick([0x6fa84f, 0x7db35c]));
  }
  solid(x, z, 0.8, 0.8);
}

/* ───────── Buildings and shops along the roads ───────── */
const SHOPS = [['TEA SHOP', 'தேநீர் கடை'], ['FRUIT STALL', 'பழக்கடை'], ['VEGETABLE SHOP', 'காய்கறி கடை'], ['FLOWER STALL', 'பூக்கடை'],
  ['BAKERY', 'பேக்கரி'], ['MEDICALS', 'மருந்தகம்'], ['CYCLE REPAIR', 'சைக்கிள் கடை'], ['PROVISIONS', 'மளிகைக் கடை']];
const signGeo = new THREE.PlaneGeometry(1, 0.3125);
const signMats = SHOPS.map((s, i) => new THREE.MeshBasicMaterial({ map: HH.kit.signTexture(s[0], s[1], ['#173d32', '#1f4e79', '#7a2f22'][i % 3], '#fff6da') }));
const statics = new THREE.Group();            // one-off models, merged once everything is placed
const placed = [], taken = new Map();
function room(x, z, w) {                     // no other building too close
  const gx = Math.floor(x / 20), gz = Math.floor(z / 20);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
    if ((taken.get((gx + i) + ',' + (gz + j)) || []).some(p => Math.hypot(p.x - x, p.z - z) < (p.w + w) / 2 + 1)) return false;
  return true;
}
let shopNo = 0;
function walkLine(l, start, gap, fn) {       // call fn at intervals along a road
  let next = start, run = 0;
  for (let i = 1; i < l.pts.length; i++) {
    const a = l.pts[i - 1], b = l.pts[i], len = Math.hypot(b.x - a.x, b.z - a.z); if (!len) continue;
    const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
    while (next <= run + len) { const d = next - run; fn(a.x + ux * d, a.z + uz * d, ux, uz); next += gap(); }
    run += len;
  }
}
// bigger roads first, so they get the shop fronts
const order = lines.slice().sort((a, b) => b.width - a.width);
order.forEach(l => {
  const street = l.kind === 'street';
  [-1, 1].forEach(side => {
    walkLine(l, 4 + rnd() * 6, () => (street ? 10 : 11) + rnd() * 5, (ax, az, ux, uz) => {
      const w = (street ? 6 : 7) + rnd() * 4, depth = (street ? 5 : 6) + rnd() * 3, floors = rnd() < (street ? 0.22 : 0.4) ? 2 : 1, h = floors * 3.4 + rnd();
      const off = l.width / 2 + (street ? 1.8 : 4.2) + depth / 2 + rnd() * 2;
      const nx = -uz * side, nz = ux * side;                // outward from the road
      const x = ax + nx * off, z = az + nz * off;
      const yaw = Math.atan2(-nx, -nz);                     // front (+z) faces the road
      if (rnd() < (street ? 0.2 : 0.12)) { if (open(x, z, 2.5)) tree(x, z, 0.7 + rnd() * 0.5, rnd() < 0.4); return; }
      // the whole footprint must clear every road, not just this one
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1]].every(([i, j]) => map.clearance(x + i * w / 2 * c + j * depth / 2 * s, z - i * w / 2 * s + j * depth / 2 * c) > 1);
      if (!corners || !open(x, z, 1) || !room(x, z, w)) return;
      placed.push({ x, z, w });
      const key = Math.floor(x / 20) + ',' + Math.floor(z / 20); if (!taken.has(key)) taken.set(key, []); taken.get(key).push({ x, z, w });
      const style = Math.floor(rnd() * walls.length), roof = pick([0xb76c4e, 0x8c5549, 0xa85f4d, 0x3f6b57, 0x4f6d8c]);
      put('house' + style, x, h / 2, z, w, h, depth, yaw);
      if (rnd() < 0.35 && floors === 1) put('tiles', x, h + 1.1, z, w * 1.05, 2.2, depth * 1.05, yaw, 0xb45f45);
      else {
        put('slab', x, h + 0.2, z, w + 0.6, 0.45, depth + 0.6, yaw, roof);
        if (rnd() < 0.6) put('tank', x + Math.cos(yaw) * w / 4, h + 1, z - Math.sin(yaw) * w / 4, 1, 1, 1, 0, 0x2f3c44);
      }
      solid(x, z, w, depth, yaw);
      const front = depth / 2;
      if (rnd() < (street ? 0.12 : 0.55)) {
        const i = shopNo++ % SHOPS.length;
        put('slab', x + Math.sin(yaw) * (front + 0.7), 2.55, z + Math.cos(yaw) * (front + 0.7), w * 0.95, 0.14, 1.5, yaw, roof);
        const m = new THREE.Mesh(signGeo, signMats[i]);
        m.position.set(x + Math.sin(yaw) * (front + 0.09), 3.3, z + Math.cos(yaw) * (front + 0.09));
        m.rotation.y = yaw; m.scale.setScalar(Math.min(w * 0.85, 6)); statics.add(m);
      }
    });
    // streetlights on the bigger roads
    if (!street) walkLine(l, side > 0 ? 8 : 24, () => 34, (ax, az, ux, uz) => {
      const off = l.width / 2 + 1.5, x = ax - uz * side * off, z = az + ux * side * off;
      if (map.clearance(x, z) < 1 || stalls.some(s => Math.hypot(x - s.x, z - s.z) < 8)) return;
      put('pole', x, 3, z, 1, 1, 1, 0, 0x56636a);
      const inx = uz * side, inz = -ux * side;             // toward the road
      put('dash', x + inx * 0.7, 5.95, z + inz * 0.7, 0.12, 0.12, 1.5, Math.atan2(inx, inz), 0x56636a);
      put('lamp', x + inx * 1.4, 5.85, z + inz * 1.4, 0.5, 0.22, 0.7, Math.atan2(inx, inz));
      solid(x, z, 0.4, 0.4);
    });
  });
});
// open country: trees and shrubs
const B = map.bounds;
for (let n = 0; n < 5200; n++) {
  const x = B.x0 - 120 + rnd() * (B.x1 - B.x0 + 240), z = B.z0 - 120 + rnd() * (B.z1 - B.z0 + 240);
  const bush = n % 3 === 0;
  if (!open(x, z, bush ? 3 : 4) || placed.some(p => Math.hypot(p.x - x, p.z - z) < p.w)) continue;
  if (bush) put('bush', x, 0.5, z, 1, 0.7 + rnd() * 0.5, 1, rnd() * 6, pick([0x4f8a44, 0x6a9a48, 0x3f7a40]));
  else tree(x, z, 0.75 + rnd() * 0.7, rnd() < 0.2);
}
// a few people by the roadside
for (let i = 0; i < 46; i++) {
  const e = pick(edges), a = nodes[e.a], b = nodes[e.b], t = rnd(), s = rnd() < 0.5 ? -1 : 1;
  const ux = (b.x - a.x) / e.len, uz = (b.z - a.z) / e.len, off = e.width / 2 + 2.8;
  const x = a.x + (b.x - a.x) * t - uz * s * off, z = a.z + (b.z - a.z) * t + ux * s * off;
  if (!open(x, z, 1) || placed.some(p => Math.hypot(p.x - x, p.z - z) < p.w * 0.7)) continue;
  const who = makePerson(pick([0x2f6fa3, 0xb5546a, 0x3f8b68, 0xd88a2e, 0x7c5aa6, 0xf0f0e6]));
  who.position.set(x, 0, z); who.rotation.y = Math.atan2(uz * s, -ux * s); statics.add(who);
  solid(x, z, 0.7, 0.7);
}

/* ───────── Landmarks ───────── */
const ripples = [];
function group(s) { const g = new THREE.Group(); g.position.set(s.x, 0, s.z); g.rotation.y = s.face; g.scale.setScalar(s.scale); statics.add(g); return g; }
function solidLocal(s, lx, lz, w, d) {
  const c = Math.cos(s.face), n = Math.sin(s.face);
  lx *= s.scale; lz *= s.scale;
  solid(s.x + lx * c + lz * n, s.z - lx * n + lz * c, w * s.scale, d * s.scale, s.face);
}
function nameBoard(s, g, x, y, z, w, bg) {
  sign(g, s.name.toUpperCase(), s.tamil, x, y, z, w, 0, bg, '#fff6da');
  if (y < 5) [-w * 0.42, w * 0.42].forEach(dx => box(g, 0.22, y, 0.22, 0x6b4b36, x + dx, y / 2, z));
}

(function temple() {                       // gopuram and shrine on a rocky hill
  const s = site('temple'), g = group(s);
  const rock = [0x9b8c74, 0xa89880, 0x8d8069];
  [[46, 36, 7], [34, 27, 6], [24, 19, 5]].reduce((y, [rb, rt, h], i) => { cyl(g, rt, rb, h, rock[i], 0, y + h / 2, 0, 11 + i); return y + h; }, 0);
  for (let i = 0; i < 60; i++) {
    const a = i * 2.4, r = 24 + (i * 7) % 24, y = Math.max(0.6, (46 - r) * 0.7);
    if (Math.abs(Math.sin(a)) < 0.12 && Math.cos(a) > 0) continue;
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(2 + i % 4, 0), mat(i % 5 ? rock[i % 3] : 0x5b8a48));
    b.position.set(Math.sin(a) * r, y, Math.cos(a) * r); g.add(b);
  }
  for (let i = 0; i < 36; i++) box(g, 6, 0.5, 1.1, i % 2 ? 0xd9ccae : 0xcbbd9d, 0, 18 - i * 0.5, 19 + i * 0.85);
  const top = 18;
  box(g, 20, 4, 14, 0xf0dcae, 0, top + 2, -4);
  for (let x = -9; x <= 9; x += 1.5) box(g, 0.75, 4.02, 14.05, 0xb8493a, x, top + 2, -4);
  box(g, 14, 5, 6, 0xf0dcae, 0, top + 2.5, 10);
  box(g, 3, 3.8, 0.3, 0x7a3b2b, 0, top + 1.9, 13.1);
  [0xd17d43, 0xe2a14f, 0x4f8c8a, 0xd17d43, 0xb5546a, 0xe2a14f].forEach((c, i) => {
    const w = 12 - i * 1.5, y = top + 5 + i * 1.7;
    box(g, w, 1.4, 5 - i * 0.5, c, 0, y + 0.7, 10);
    box(g, w + 0.7, 0.3, 5.5 - i * 0.5, 0xf5e6bd, 0, y + 1.55, 10);
    for (let k = -w / 2 + 0.7; k < w / 2 - 0.3; k += 1.4) box(g, 0.55, 0.8, 0.3, 0xf5e6bd, k, y + 0.6, 12.55 - i * 0.25);
  });
  for (let i = -1; i <= 1; i++) { cyl(g, 0.02, 0.4, 1.3, 0xf0b93a, i * 1.3, top + 16, 10, 8); ball(g, 0.28, 0xf0b93a, i * 1.3, top + 15.6, 10); }
  nameBoard(s, g, 9, 3, 52, 9, '#7a2f22');
  solidLocal(s, 0, 0, 74, 74); solidLocal(s, 0, 44, 7, 16); solidLocal(s, 9, 52, 9, 0.6);
})();

(function busStand() {
  const s = site('busstand'), g = group(s);
  box(g, 46, 0.08, 36, 0xb3ad9d, 0, 0.04, 0);
  [-10, 4].forEach(z => {
    for (let x = -18; x <= 18; x += 9) { cyl(g, 0.2, 0.2, 4, 0x555f66, x, 2, z); solidLocal(s, x, z, 0.5, 0.5); }
    box(g, 40, 0.3, 5, 0xd8743c, 0, 4.2, z);
    box(g, 30, 0.5, 0.8, 0x8c5549, 0, 0.7, z - 1.4); solidLocal(s, 0, z - 1.4, 30, 0.8);
  });
  box(g, 40, 7, 4, 0xf0dcae, 0, 3.5, -16); solidLocal(s, 0, -16, 40, 4);
  for (let x = -18; x <= 18; x += 4) box(g, 2.4, 1.6, 0.2, 0x6f9fb0, x, 4.8, -13.9);
  [-12, 0, 12].forEach((x, i) => {
    const bus = makeVehicle('bus', [0x3e8e5a, 0xc4453b, 0x2f6fa3][i]);
    bus.position.set(x, 0, -3); bus.rotation.y = -Math.PI / 2; g.add(bus); solidLocal(s, x, -3, 3, 9);
  });
  nameBoard(s, g, 0, 6.2, 7, 14, '#1f4e79');
})();

(function station() {
  const s = site('station'), g = group(s);
  box(g, 30, 6, 7, 0xe8c9a0, 0, 3, -4); solidLocal(s, 0, -4, 30, 7);
  box(g, 32, 0.6, 9, 0x9c4d3c, 0, 6.3, -4);
  for (let x = -12; x <= 12; x += 4.8) box(g, 2, 2.8, 0.2, 0x55696d, x, 2.2, -0.4);
  box(g, 34, 0.9, 5, 0xbdb6a4, 0, 0.45, -12); solidLocal(s, 0, -12, 34, 5);
  for (let x = -15; x <= 15; x += 7.5) cyl(g, 0.15, 0.15, 4, 0x555f66, x, 2.4, -12);
  box(g, 34, 0.25, 5.5, 0x3f8b68, 0, 4.5, -12);
  for (let x = -40; x <= 40; x += 2) box(g, 0.5, 0.12, 2.8, 0x5a4634, x, 0.08, -17);
  [-0.75, 0.75].forEach(dz => box(g, 82, 0.2, 0.18, 0x8a9094, 0, 0.22, -17 + dz));
  nameBoard(s, g, 0, 8.2, -0.6, 14, '#7a2f22');
  sign(g, 'ஓசூர்', 'HOSUR', -13, 3.2, 3.5, 6, 0, '#f5c518', '#111111');
  box(g, 0.2, 2.4, 0.2, 0x555f66, -13, 1.2, 3.4); solidLocal(s, -13, 3.5, 6, 0.6);
})();

(function lake() {
  const s = site('lake'), k = s.scale;
  const water = new THREE.Mesh(new THREE.CircleGeometry(31 * k, 40), new THREE.MeshPhongMaterial({ color: 0x3f98ab, shininess: 120, specular: 0x99cccc }));
  water.rotation.x = -Math.PI / 2; water.position.set(s.x, 0.07, s.z); scene.add(water);
  const lane = new THREE.Mesh(new THREE.RingGeometry(31 * k, 37 * k, 48), mat(0xc8b79a));
  lane.rotation.x = -Math.PI / 2; lane.position.set(s.x, 0.05, s.z); scene.add(lane);
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4, r = ((i * 13) % 27) * k;
    const m = box(scene, 3, 0.02, 0.14, 0xd5f0ee, s.x + Math.cos(a) * r, 0.1, s.z + Math.sin(a) * r);
    ripples.push({ m, x: m.position.x, phase: i });
  }
  for (let i = 0; i < 22; i++) {
    const a = i / 22 * Math.PI * 2, x = s.x + Math.cos(a) * 39 * k, z = s.z + Math.sin(a) * 39 * k;
    if (map.clearance(x, z) > 3 && paths.every(p => geo.segPoint(x, z, p.a, p.b).d > 5)) tree(x, z, 0.8 + rnd() * 0.4, i % 3 === 0);
  }
  const g = group(s); nameBoard(s, g, 6, 2.8, 39, 9, '#1d5a63');
  solidLocal(s, 6, 39, 9, 0.6);
  solid(s.x, s.z, 44 * k, 44 * k); solid(s.x, s.z, 44 * k, 44 * k, Math.PI / 4);
})();

(function market() {
  const s = site('market'), g = group(s);
  [-7, 7].forEach(x => { box(g, 1, 6, 1, 0xc76d4c, x, 3, 10); solidLocal(s, x, 10, 1, 1); });
  sign(g, 'FLOWER MARKET', 'பூ சந்தை', 0, 6.8, 10, 13, 0, '#b8364f', '#fff6da');
  [-9, 9].forEach((dx, side) => {
    for (let i = 0; i < 2; i++) {
      const z = -6 + i * 7;
      [-2, 2].forEach(a => [-2, 2].forEach(b => cyl(g, 0.1, 0.1, 3, 0x6b4b36, dx + a, 1.5, z + b, 6)));
      for (let k = 0; k < 6; k++) box(g, 0.84, 0.18, 4.8, k % 2 ? 0xfff2d6 : (side ? 0x3f8b68 : 0xd8574a), dx - 2.1 + k * 0.84, 3.15, z);
      box(g, 3.6, 0.9, 3.4, 0x8c6239, dx, 0.45, z);
      flowerBasket(g, dx, 1.2, z - 0.8, petals[(i + side) % 5]); flowerBasket(g, dx, 1.2, z + 0.8, petals[(i + side + 2) % 5]);
      solidLocal(s, dx, z, 4.2, 4.2);
    }
  });
})();

(function postOffice() {
  const s = site('postoffice'), g = group(s);
  box(g, 14, 6, 8, 0xf4ead2, 0, 3, -2); solidLocal(s, 0, -2, 14, 8);
  box(g, 14.6, 0.5, 8.6, 0xb8362a, 0, 6.2, -2);
  box(g, 2.4, 3.2, 0.2, 0x7a3b2b, 0, 1.6, 2.1);
  sign(g, 'POST OFFICE', 'அஞ்சல் நிலையம்', 0, 4.8, 2.1, 7, 0, '#a82a20', '#ffffff');
  cyl(g, 0.45, 0.45, 1.4, 0xc4271d, 4.5, 0.7, 3.6, 14); ball(g, 0.46, 0xc4271d, 4.5, 1.4, 3.6, 12);
  box(g, 0.5, 0.08, 0.05, 0x111111, 4.5, 1.1, 4.06); solidLocal(s, 4.5, 3.6, 0.9, 0.9);
})();

(function uzhavarSandhai() {             // public farmers' market: rows of covered stalls
  const s = site('sandhai'), g = group(s);
  [-5, 4].forEach(z => {
    [-10, 0, 10].forEach(x => cyl(g, 0.15, 0.15, 3.4, 0x6b4b36, x, 1.7, z, 6));
    box(g, 22, 0.25, 5, 0x3f8b68, 0, 3.5, z); box(g, 20, 0.8, 2, 0x8c6239, 0, 0.5, z);
    for (let x = -9; x <= 9; x += 1.2) ball(g, 0.4, [0xd8362a, 0x5b9958, 0xf6a81c, 0x8a4f9e][Math.abs(Math.round(x)) % 4], x, 1.15, z);
    solidLocal(s, 0, z, 22, 2.4);
  });
  sign(g, 'UZHAVAR SANDHAI', 'உழவர் சந்தை', 0, 5, 7, 11, 0, '#1d6b3a', '#ffffff');
})();

(function court() {
  const s = site('court'), g = group(s);
  box(g, 18, 8, 8, 0xc9705a, 0, 4, -3); box(g, 19, 0.6, 9, 0xf4ead2, 0, 8.3, -3); solidLocal(s, 0, -3, 18, 8);
  for (let x = -7.5; x <= 7.5; x += 3) cyl(g, 0.35, 0.35, 6, 0xf4ead2, x, 3, 2, 10);
  box(g, 18, 0.7, 3, 0xf4ead2, 0, 6.3, 1.8);
  sign(g, 'DISTRICT COURT', 'மாவட்ட நீதிமன்றம்', 0, 7.3, 3.4, 9, 0, '#7a2f22', '#ffffff');
})();

(function park() {
  const s = site('park'), k = s.scale;
  const lawn = new THREE.Mesh(new THREE.CircleGeometry(28 * k, 32), mat(0x6fae55));
  lawn.rotation.x = -Math.PI / 2; lawn.position.set(s.x, 0.03, s.z); scene.add(lawn);
  for (let i = 0; i < 18; i++) {
    const r = (10 + (i * 7) % 18) * k, x = s.x + Math.cos(i * 2.4) * r, z = s.z + Math.sin(i * 2.4) * r;
    if (map.clearance(x, z) > 2) tree(x, z, 0.6 + rnd() * 0.4, i % 4 === 0);
  }
  const g = group(s); nameBoard(s, g, 0, 2.8, 26, 9, '#1d6b3a');
})();

// distance board: the dam is outside the playable area, so it is only signposted
(function damBoard() {
  const s = site('busstand'), e = edges[s.road.edge], x = s.road.x + s.toRoad.z * 14 - s.toRoad.x * (e.width / 2 + 3), z = s.road.z - s.toRoad.x * 14 - s.toRoad.z * (e.width / 2 + 3);
  if (map.clearance(x, z) < 1.5) return;
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = s.face + Math.PI; statics.add(g);
  sign(g, 'KELAVARAPALLI DAM', 'கெலவரப்பள்ளி அணை · 6 km in a straight line', 0, 3.4, 0, 7, 0, '#1d6b3a', '#ffffff');
  [-2.6, 2.6].forEach(dx => box(g, 0.2, 3, 0.2, 0x777f84, dx, 1.5, 0));
  solid(x, z, 7, 0.5, s.face);
})();

/* ───────── Mango stalls and delivery zone ───────── */
const mangoGeo = new THREE.SphereGeometry(0.24, 8, 6);
function heap(g, x, y, z, n) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(mangoGeo, mat([0xf6a81c, 0xffc62e, 0xf08a16, 0x9bb83a][i % 4]));
    m.position.set(x + Math.cos(i * 2.4) * 0.5 * Math.sqrt(i / n), y + 0.3 * (1 - i / n), z + Math.sin(i * 2.4) * 0.5 * Math.sqrt(i / n));
    m.scale.set(1, 1.3, 0.9); m.rotation.z = i; g.add(m);
  }
}
stalls.forEach((st, i) => {
  const g = new THREE.Group(); g.position.set(st.cart.x, 0, st.cart.z); g.rotation.y = st.yaw; statics.add(g);
  box(g, 3.6, 0.3, 1.8, 0x9a6a3c, 0, 1, 0);
  [-1.5, 1.5].forEach(x => [-0.95, 0.95].forEach(z => { const w = cyl(g, 0.5, 0.5, 0.14, 0x333a38, x, 0.5, z, 14); w.rotation.x = Math.PI / 2; }));
  [-1.1, 0, 1.1].forEach(x => heap(g, x, 1.3, 0, 16));
  cyl(g, 0.07, 0.07, 3.2, 0x6b4b36, -1.7, 2.3, -0.6, 8);
  cyl(g, 0.1, 2.4, 0.8, i % 2 ? 0x2f8f62 : 0xe0663a, -1.2, 3.9, -0.3, 10);
  sign(g, st.name.toUpperCase(), 'மாம்பழம்', 0, 5.4, -0.4, 6.5, 0, '#8a5a12', '#fff6da');
  [-2.4, 2.4].forEach(x => box(g, 0.16, 4.6, 0.16, 0x6b4b36, x, 2.3, -0.45));
  const who = makePerson([0x2f6fa3, 0xb5546a, 0x3f8b68, 0xd88a2e, 0x7c5aa6][i % 5]); who.position.set(2.8, 0, -0.6); g.add(who);
  solid(st.cart.x, st.cart.z, 5.6, 2.4, st.yaw);
});
(function deliveryTable() {
  const s = dest, g = group(s), z = s.radius - 3;
  [-4.5, 4.5].forEach(x => { box(g, 2.6, 0.8, 1.6, 0x8c6239, x, 0.4, z); heap(g, x, 0.9, z, 22); solidLocal(s, x, z, 2.6, 1.6); });
})();

/* ───────── Finish: turn the instance lists into meshes ───────── */
const tint = new THREE.Color();
chunks.forEach(c => {
  c.lists.forEach((list, name) => {
    const k = kinds.get(name), m = new THREE.InstancedMesh(k.geometry, k.material, list.length);
    list.forEach((it, i) => { m.setMatrixAt(i, it.m); m.setColorAt(i, tint.setHex(it.color)); });
    // instances are spread across the chunk, so visibility is decided per chunk instead
    m.frustumCulled = false; m.castShadow = k.cast; m.receiveShadow = !k.cast || name.startsWith('house');
    c.group.add(m);
  });
  c.lists.clear(); scene.add(c.group);
});
surfaces.forEach(({ list, color }) => {
  const bins = new Map(), material = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
  for (let i = 0; i < list.length; i += 9) {
    const c = chunkAt(list[i], list[i + 2]);
    if (!bins.has(c)) bins.set(c, []);
    const bin = bins.get(c); for (let k = 0; k < 9; k++) bin.push(list[i + k]);
  }
  bins.forEach((tris, c) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
    const n = new Float32Array(tris.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    const m = new THREE.Mesh(g, material); m.receiveShadow = true; c.group.add(m);
  });
});
HH.kit.mergeByMaterial(statics, CHUNK).forEach(({ mesh, x, z }) => { mesh.castShadow = true; chunkAt(x, z).group.add(mesh); if (!chunkAt(x, z).group.parent) scene.add(chunkAt(x, z).group); });
const chunkList = [...chunks.values()];
// Hide chunks that are lost in the fog or entirely behind the rider
function cull(x, z, yaw, range) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  for (const c of chunkList) {
    const dx = c.cx - x, dz = c.cz - z, d = Math.hypot(dx, dz);
    c.group.visible = d < range && (d < CHUNK * 1.2 || (dx * fx + dz * fz) / d > -0.1);
  }
}

return { sites, site, stalls, delivery, collide, cull, lampMat, ripples, open, paths, buildingCount: placed.length };
};

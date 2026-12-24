/* Level 1: Rose Run. World and rules moved unchanged from the original game.js. */
HH.levels = HH.levels || {};
HH.levels[1] = function buildRoseRun(env) {
'use strict';
const { mat, boxGeo, box, cyl, ball, rod, canvasTexture, sign, flowerBasket, petals, makeRose, makePerson, facadeTexture, makeVehicle, makeMarker, makeSky } = HH.kit;
const { bikeSun, bikeHemi } = env;

const TOTAL = 5;
const DAY_SECONDS = 180;              // real seconds from start to sunset
const LIMIT_X = 134, LIMIT_Z = 88;
const ROAD_H = { z: 3, w: 13 };
const ROADS_V = [{ x: -97, w: 11 }, { x: 47, w: 11 }];
const START = { x: -99.6, z: 66, yaw: 0 };   // left lane, heading north

const PLACES = [
  { x: -80, z: 36,  name: "Rose Garden" },
  { x: -24, z: -40, name: 'Malai Kovil Flower Stall' },
  { x: 18,  z: 40,  name: 'Flower Farm' },
  { x: 68,  z: -32, name: 'Dam Road Nursery' },
  { x: 90, z: 30,  name: 'Rose Farms' }
];
const MARKET = { x: 108, z: 56, name: 'Flower Market' };
const LANDMARKS = [
  { x: -99, z: 60, name: 'Starting point · Hosur Town' },
  { x: -51, z: -18, name: 'Hosur Bus Stand' },
  { x: 8, z: -62, name: 'Chandira Choodeswarar Temple' },
  { x: 103, z: -62, name: 'Kelavarapalli Dam' },
  MARKET, ...PLACES
];

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe8f2, 60, 240);
const hemi = new THREE.HemisphereLight(0xffffff, 0x7d8a5a, 0.62);
const sun = new THREE.DirectionalLight(0xfff0d0, 0.55);
sun.position.set(-60, 90, 40);
scene.add(hemi, sun);
const { sky, skyUniforms, sunBall, cloudMat } = makeSky(scene);
/* ───────── Colliders ───────── */
const boxes = [], circles = [];
const solidBox = (x, z, w, d) => boxes.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
const solidCircle = (x, z, r) => circles.push({ x, z, r });

/* ───────── Ground, roads, hills ───────── */
const grassTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#9cc46f'; g.fillRect(0, 0, w, h);
  const cols = ['#8fb862', '#a8cd7a', '#86ae5b', '#b2d384'];
  for (let i = 0; i < 1800; i++) { g.fillStyle = cols[i % 4]; g.fillRect((i * 97) % w, (i * 53 + (i >> 3) * 11) % h, 3, 5); }
});
grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping; grassTex.repeat.set(90, 90);
function flat(w, d, x, z, y, material) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m); return m;
}
flat(900, 900, 0, 0, 0, new THREE.MeshLambertMaterial({ map: grassTex }));

const asphalt = mat(0x5d6265), kerb = mat(0xd5cdb0), paint = mat(0xf4efd6), dirt = mat(0xc9a878);
flat(300, ROAD_H.w + 3, 0, ROAD_H.z, 0.015, kerb);
ROADS_V.forEach(r => flat(r.w + 3, 200, r.x, 0, 0.02, kerb));
flat(300, ROAD_H.w, 0, ROAD_H.z, 0.03, asphalt);
ROADS_V.forEach(r => flat(r.w, 200, r.x, 0, 0.035, asphalt));
const nearV = (x, pad) => ROADS_V.some(r => Math.abs(x - r.x) < r.w / 2 + pad);
for (let x = -146; x < 148; x += 7) if (!nearV(x, 2)) flat(3.4, 0.25, x, ROAD_H.z, 0.045, paint);
ROADS_V.forEach(r => {
  for (let z = -96; z < 98; z += 7) if (Math.abs(z - ROAD_H.z) > ROAD_H.w / 2 + 2) flat(0.25, 3.4, r.x, z, 0.045, paint);
  // zebra crossings
  [-1, 1].forEach(s => { for (let i = -4; i <= 4; i++) flat(0.6, 2.4, r.x + i * 1.15, ROAD_H.z + s * (ROAD_H.w / 2 + 2.2), 0.05, paint); });
});
// dirt tracks from the roads to each pickup, market and temple
const trackFrom = (x, z) => flat(4, Math.abs(z - ROAD_H.z) - ROAD_H.w / 2, x, (z + ROAD_H.z + Math.sign(z - ROAD_H.z) * ROAD_H.w / 2) / 2, 0.01, dirt);
PLACES.forEach(p => trackFrom(p.x, p.z));
trackFrom(MARKET.x, MARKET.z); trackFrom(8, -40);

// distant hills (kept beyond the play area)
for (let i = 0; i < 34; i++) {
  const a = i / 34 * Math.PI * 2, r = 215 + (i * 37) % 60, h = 22 + (i * 29) % 34;
  const hill = new THREE.Mesh(new THREE.ConeGeometry(40 + (i * 13) % 25, h, 7), mat([0x7d9c6c, 0x8ba878, 0x6f9168][i % 3]));
  hill.position.set(Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r * 0.82); scene.add(hill);
}


/* ───────── Buildings ───────── */
const facades = {};
function building(x, z, w, h, d, wall, roof, label, faceZ) {
  facades[wall] = facades[wall] || new THREE.MeshLambertMaterial({ map: facadeTexture(wall) });
  const sides = [facades[wall], facades[wall], mat(roof), mat(roof), facades[wall], facades[wall]];
  const body = new THREE.Mesh(boxGeo, sides);
  body.scale.set(w, h, d); body.position.set(x, h / 2, z); scene.add(body);
  box(scene, w + 0.7, 0.45, d + 0.7, roof, x, h + 0.2, z);
  cyl(scene, 0.8, 0.8, 1.2, 0x2f3c44, x + w / 4, h + 1, z);   // rooftop water tank
  if (label) {
    const face = z + faceZ * d / 2;
    const awning = box(scene, w * 0.95, 0.18, 1.6, roof, x, 2.9, face + faceZ * 0.7);
    awning.rotation.x = faceZ * 0.18;
    sign(scene, label[0], label[1], x, 4.1, face + faceZ * 0.05, Math.min(w * 0.9, 7.5), faceZ > 0 ? 0 : Math.PI);
  }
  solidBox(x, z, w, d);
}
// north side of the main road (faces +z)
building(-118, -12, 11, 7, 9, '#e8b77c', '#a85f4d', ['TEA KADAI', 'டீ கடை'], 1);
building(-81, -13, 12, 8, 9, '#f0d19a', '#b45f4d', ['HOSUR STORES', 'ஓசூர்'], 1);
building(-16, -13, 10, 9, 9, '#e4b68c', '#8c5549', ['BAKERY', 'பேக்கரி'], 1);
building(-5, -13, 10, 6, 9, '#bcd3c2', '#3f6b57', ['MEDICALS', 'மருந்தகம்'], 1);
building(17, -13, 13, 10, 9, '#f2e2b8', '#b76c4e', ['SILK HOUSE'], 1);
building(31, -13, 11, 7, 9, '#d9ae82', '#8c5549', ['XEROX · MOBILES'], 1);
building(84, -13, 13, 8, 9, '#c9d8e6', '#4f6d8c', ['CANTEEN'], 1);
building(120, -13, 12, 6, 9, '#eccb91', '#b76c4e', ['SWEETS'], 1);
// south side (faces -z)
building(-118, 19, 11, 8, 9, '#f2d3c0', '#9c4d3c', ['TIFFIN CENTRE'], -1);
building(-64, 19, 14, 9, 9, '#e9c58b', '#b76c4e', ['MARKET ROAD', 'சந்தை சாலை'], -1);
building(-45, 19, 11, 6, 9, '#bcd3c2', '#3f6b57', ['AUTO WORKS'], -1);
building(-27, 19, 12, 7, 9, '#f0d19a', '#a85f4d', ['CYCLE SHOP'], -1);
building(3, 19, 10, 8, 9, '#d9ae82', '#8c5549', ['MEALS HOTEL'], -1);
building(33, 19, 11, 7, 9, '#c9d8e6', '#4f6d8c', ['BANK'], -1);
building(72, 19, 14, 9, 9, '#f2e2b8', '#b45f4d', ['FLOWERS', 'பூக்கள்'], -1);
// houses along the side streets
[[-118, 40], [-118, 58], [-118, -34], [-118, -56], [-80, -36], [-80, -56], [-80, 64],
 [31, 42], [31, 62], [31, -34], [31, -56], [63, 44], [63, 64], [-44, 48], [-26, 62]].forEach(([x, z], i) =>
  building(x, z, 10, 4.5 + i % 3, 9, ['#f0d19a', '#e4b68c', '#bcd3c2', '#f2d3c0', '#c9d8e6'][i % 5],
    ['#b76c4e', '#8c5549', '#a85f4d'][i % 3]));

/* ───────── Bus stand ───────── */
(function busStand() {
  const x = -51, z = -20;
  flat(26, 14, x, z + 2, 0.04, mat(0xb9b4a4));
  for (let i = -2; i <= 2; i++) { cyl(scene, 0.18, 0.18, 4, 0x555f66, x + i * 5.5, 2, z); solidCircle(x + i * 5.5, z, 0.25); }
  box(scene, 26, 0.3, 6, 0xd8743c, x, 4.2, z);
  sign(scene, 'HOSUR BUS STAND', 'ஓசூர் பேருந்து நிலையம்', x, 5.6, z + 2.9, 10, 0, '#1f4e79', '#ffffff');
  box(scene, 20, 0.5, 0.8, 0x8c5549, x, 0.7, z - 1.5);
  solidBox(x, z - 1.5, 20, 0.8);
  const bus = makeVehicle('bus', 0x3e8e5a); bus.position.set(x - 7, 0, z - 6.5); bus.rotation.y = -Math.PI / 2; scene.add(bus);
  solidBox(x - 7, z - 6.5, 9, 3);
})();

/* ───────── Temple on a stepped hill ───────── */
(function temple() {
  const x = 8, z = -64;
  [[34, 0.7], [29, 0.7], [24, 0.7]].forEach(([s, h], i) => box(scene, s, h, s * 0.8, [0xa99a82, 0xb8a98e, 0xc7b89b][i], x, i * 0.7 + 0.35, z));
  for (let i = 0; i < 7; i++) box(scene, 7, 0.3 * (7 - i), 1, 0xd9ccae, x, 0.15 * (7 - i), z + 13.8 + i);
  const base = 2.1;
  box(scene, 14, 5, 6, 0xf0dcae, x, base + 2.5, z + 5);
  box(scene, 2.8, 3.8, 0.3, 0x7a3b2b, x, base + 1.9, z + 8.1);
  const tiers = [0xd17d43, 0xe2a14f, 0x4f8c8a, 0xd17d43, 0xb5546a, 0xe2a14f];
  tiers.forEach((c, i) => {
    const w = 12 - i * 1.5, y = base + 5 + i * 1.7;
    box(scene, w, 1.4, 5 - i * 0.5, c, x, y + 0.7, z + 5);
    box(scene, w + 0.7, 0.3, 5.5 - i * 0.5, 0xf5e6bd, x, y + 1.55, z + 5);
    for (let k = -w / 2 + 0.7; k < w / 2 - 0.3; k += 1.4) box(scene, 0.55, 0.8, 0.3, 0xf5e6bd, x + k, y + 0.6, z + 7.55 - i * 0.25);
  });
  for (let i = -1; i <= 1; i++) { cyl(scene, 0.02, 0.4, 1.3, 0xf0b93a, x + i * 1.3, base + 16, z + 5, 8); ball(scene, 0.28, 0xf0b93a, x + i * 1.3, base + 15.6, z + 5); }
  box(scene, 14, 4, 12, 0xf0dcae, x, base + 2, z - 4);
  for (let i = -6.5; i <= 6.5; i += 1.3) box(scene, 0.65, 4.02, 12.05, 0xb8493a, x + i, base + 2, z - 4);
  sign(scene, 'CHANDIRA CHOODESWARAR', 'சந்திர சூடேஸ்வரர் கோவில்', x + 9, 3, z + 20, 8, 0, '#7a2f22', '#ffe9b0');
  box(scene, 0.25, 2, 0.25, 0x6b4b36, x + 9, 1, z + 20); solidCircle(x + 9, z + 20, 0.5);
  solidBox(x, z, 34, 28); solidBox(x, z + 16, 7, 6);
})();

/* ───────── Kelavarapalli Dam ───────── */
const waterMat = new THREE.MeshLambertMaterial({ color: 0x4fa9b8, transparent: true, opacity: 0.92 });
const ripples = [];
(function dam() {
  flat(66, 28, 105, -78, 0.06, waterMat);
  for (let i = 0; i < 18; i++) ripples.push(flat(4, 0.18, 76 + (i * 23) % 58, -90 + (i * 7) % 24, 0.09, mat(0xd5f0ee)));
  box(scene, 66, 3.2, 3, 0xb9aa8a, 105, 1.6, -63);
  for (let x = 76; x <= 136; x += 7.5) {
    box(scene, 1.6, 4.6, 3.8, 0xa39477, x, 2.3, -63);
    box(scene, 1.2, 1.8, 0.2, 0x55696d, x + 3.75, 1.2, -61.4);
  }
  for (let x = 73; x <= 137; x += 2) box(scene, 0.18, 0.9, 0.18, 0x6d7a70, x, 3.65, -61.7);
  box(scene, 65, 0.15, 0.2, 0x6d7a70, 105, 4.15, -61.7);
  sign(scene, 'KELAVARAPALLI DAM', 'கெலவரப்பள்ளி அணை', 100, 6.6, -61.5, 12, 0, '#1d5a63', '#ffffff');
  box(scene, 0.3, 2.4, 0.3, 0x55696d, 96, 4.2, -61.8); box(scene, 0.3, 2.4, 0.3, 0x55696d, 104, 4.2, -61.8);
  solidBox(105, -76, 68, 30);
})();

(function market() {
  const { x, z } = MARKET;
  // archway facing the track from the main road
  [-5, 5].forEach(dx => { box(scene, 1, 6, 1, 0xc76d4c, x + dx, 3, z - 7); solidBox(x + dx, z - 7, 1, 1); });
  sign(scene, 'FLOWER MARKET', 'பூ சந்தை', x, 6.6, z - 7, 11, Math.PI, '#b8364f', '#fff6da');
  sign(scene, 'FLOWER MARKET', 'பூ சந்தை', x, 6.6, z - 6.8, 11, 0, '#b8364f', '#fff6da');
  [-11, 11].forEach((dx, s) => {
    for (let i = 0; i < 3; i++) {
      const sx = x + dx, sz = z - 4 + i * 6;
      [-2, 2].forEach(a => [-2, 2].forEach(b => cyl(scene, 0.1, 0.1, 3, 0x6b4b36, sx + a, 1.5, sz + b, 6)));
      for (let k = 0; k < 6; k++) box(scene, 0.84, 0.18, 4.8, k % 2 ? 0xfff2d6 : (s ? 0x3f8b68 : 0xd8574a), sx - 2.1 + k * 0.84, 3.15, sz);
      box(scene, 3.6, 0.9, 3.4, 0x8c6239, sx, 0.45, sz);
      flowerBasket(scene, sx, 1.2, sz - 0.8, petals[(i + s) % 5]);
      flowerBasket(scene, sx, 1.2, sz + 0.8, petals[(i + s + 2) % 5]);
      solidBox(sx, sz, 4.2, 4.2);
    }
  });
})();

/* ───────── Rose gardens (pickups) ───────── */
const pickups = [];
PLACES.forEach((p, i) => {
  const side = Math.sign(p.z - ROAD_H.z);      // garden sits beyond the pickup ring
  // rose bushes around the far side
  for (let k = 0; k < 26; k++) {
    const col = k % 13 - 6, row = Math.floor(k / 13);
    const bx = p.x + col * 1.25, bz = p.z + side * (4.6 + row * 1.5);
    ball(scene, 0.55, 0x3c7d43, bx, 0.45, bz);
    ball(scene, 0.16, 0xd92b50, bx + 0.2, 0.98, bz, 6);
    ball(scene, 0.14, 0xee5a75, bx - 0.3, 0.8, bz - side * 0.3, 6);
  }
  solidBox(p.x, p.z + side * 5.35, 16, 2.6);
  sign(scene, p.name.toUpperCase(), 'ரோஜா தோட்டம்', p.x, 3.4, p.z + side * 7.6, 8, side > 0 ? Math.PI : 0, '#8d1f3a', '#fff1dc');
  [-3.4, 3.4].forEach(dx => box(scene, 0.22, 3, 0.22, 0x6b4b36, p.x + dx, 1.5, p.z + side * 7.6));
  // flower seller
  const who = makePerson([0x2f6fa3, 0xb5546a, 0x3f8b68, 0xd88a2e, 0x7c5aa6][i]);
  who.position.set(p.x + 5.5, 0, p.z + side * 2.5); who.lookAt(p.x, 0, p.z - side * 6); scene.add(who);
  flowerBasket(scene, p.x + 4.3, 0.35, p.z + side * 2.5, 0xe0405f);
  solidCircle(p.x + 5.5, p.z + side * 2.5, 0.6); solidCircle(p.x + 4.3, p.z + side * 2.5, 0.8);
  // floating rose, ground ring and light beam
  const rose = makeRose(1.9); rose.position.set(p.x, 2.4, p.z); scene.add(rose);
  const marker = makeMarker(scene, p.x, p.z, 0xff4d73);
  pickups.push({ ...p, rose, marker, taken: false });
});
const marketMarker = makeMarker(scene, MARKET.x, MARKET.z, 0xffd23f);
/* ───────── Trees, lamps, cows ───────── */
function roadish(x, z, pad) { return Math.abs(z - ROAD_H.z) < ROAD_H.w / 2 + pad || nearV(x, pad); }
function blocked(x, z, r) {
  return boxes.some(b => x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) ||
    [...PLACES, MARKET].some(p => Math.hypot(x - p.x, z - p.z) < 14) ||
    // keep the dirt tracks clear
    [...PLACES, MARKET, { x: 8, z: -40 }].some(p => Math.abs(x - p.x) < 4 && (z - ROAD_H.z) * (p.z - ROAD_H.z) > 0 && Math.abs(z - ROAD_H.z) < Math.abs(p.z - ROAD_H.z));
}
(function trees() {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const spots = [];
  for (let n = 0; n < 1500 && spots.length < 230; n++) {
    const inside = n % 3 !== 0;
    const x = inside ? rnd() * 268 - 134 : rnd() * 340 - 170;
    const z = inside ? rnd() * 176 - 88 : (rnd() > 0.5 ? 1 : -1) * (91 + rnd() * 35);
    if (roadish(x, z, 4) || blocked(x, z, 3)) continue;
    if (spots.some(s => Math.hypot(s.x - x, s.z - z) < 5)) continue;
    spots.push({ x, z, s: 0.75 + rnd() * 0.7, palm: rnd() < 0.22 });
    if (inside) solidCircle(x, z, 0.5);
  }
  const d = new THREE.Object3D(), col = new THREE.Color();
  function instanced(geo, list, place, colors) {
    const m = new THREE.InstancedMesh(geo, colors ? new THREE.MeshLambertMaterial({ color: 0xffffff }) : mat(0x7a5a3c), list.length);
    list.forEach((t, i) => { d.position.set(0, 0, 0); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); place(t, i); d.updateMatrix(); m.setMatrixAt(i, d.matrix); if (colors) m.setColorAt(i, col.setHex(colors[i % colors.length])); });
    scene.add(m);
  }
  const leafy = spots.filter(t => !t.palm), palms = spots.filter(t => t.palm);
  instanced(new THREE.CylinderGeometry(0.25, 0.38, 3, 6), leafy, t => { d.position.set(t.x, 1.5 * t.s, t.z); d.scale.setScalar(t.s); });
  instanced(new THREE.IcosahedronGeometry(2.3, 1), leafy, t => { d.position.set(t.x, 4.2 * t.s, t.z); d.scale.set(t.s, t.s * 0.85, t.s); }, [0x3f8a50, 0x5b9958, 0x367b4c, 0x6fa84f]);
  instanced(new THREE.IcosahedronGeometry(1.4, 0), leafy, t => { d.position.set(t.x - 1.1 * t.s, 5.3 * t.s, t.z + 0.5); d.scale.setScalar(t.s); }, [0x6fa84f, 0x7db35c]);
  instanced(new THREE.CylinderGeometry(0.16, 0.3, 7, 6), palms, t => { d.position.set(t.x, 3.5 * t.s, t.z); d.scale.setScalar(t.s); });
  const fronds = []; palms.forEach(t => { for (let k = 0; k < 7; k++) fronds.push({ ...t, a: k / 7 * Math.PI * 2 }); });
  const frondGeo = new THREE.ConeGeometry(0.55, 3.6, 4); frondGeo.rotateZ(-Math.PI / 2); frondGeo.translate(1.7, 0, 0); frondGeo.scale(1, 0.18, 1);
  instanced(frondGeo, fronds, t => { d.position.set(t.x, 7 * t.s, t.z); d.rotation.set(0, t.a, -0.3, 'YXZ'); d.scale.setScalar(t.s); }, [0x3f8a50, 0x55994a]);
})();

const lampMat = new THREE.MeshLambertMaterial({ color: 0xfff3c4, emissive: 0x000000 });
for (let x = -138; x <= 138; x += 26) {
  if (nearV(x, 4)) continue;
  [-1, 1].forEach(s => {
    const z = ROAD_H.z + s * (ROAD_H.w / 2 + 1.1);
    cyl(scene, 0.12, 0.16, 6, 0x56636a, x, 3, z, 8);
    box(scene, 0.12, 0.12, 1.6, 0x56636a, x, 5.95, z - s * 0.7);
    box(scene, 0.5, 0.22, 0.7, 0, x, 5.85, z - s * 1.4, lampMat);
    solidCircle(x, z, 0.3);
  });
}
function makeCow(x, z, a, color) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = a; scene.add(g);
  box(g, 1, 0.9, 1.9, color, 0, 1.15, 0);
  box(g, 0.6, 0.6, 0.7, color, 0, 1.55, 1.2);
  box(g, 0.5, 0.3, 0.2, 0xd9a58f, 0, 1.4, 1.62);
  [-0.22, 0.22].forEach(dx => cyl(g, 0.02, 0.08, 0.4, 0xe8a044, dx, 2.02, 1.15, 6));
  [-0.35, 0.35].forEach(dx => [-0.7, 0.7].forEach(dz => box(g, 0.22, 0.75, 0.22, color, dx, 0.37, dz)));
  ball(g, 0.3, color, 0, 1.68, 0.45);
  solidCircle(x, z, 1.1);
}
makeCow(-70, 46, 0.7, 0xf2ede0); makeCow(-64, 51, -2, 0xb98a62); makeCow(79, -46, 2.3, 0xf2ede0); makeCow(52, 30, 1.2, 0x8d6a4e);

// India drives on the left
const cars = [];
function addCar(type, color, axis, lane, pos, speed) {
  const mesh = makeVehicle(type, color); scene.add(mesh);
  mesh.rotation.y = axis === 'x' ? (speed > 0 ? 0 : Math.PI) : (speed > 0 ? -Math.PI / 2 : Math.PI / 2);
  const len = type === 'bus' ? 8.6 : type === 'auto' ? 2.8 : 3.6;
  const wid = type === 'bus' ? 2.7 : type === 'auto' ? 1.6 : 1.8;
  cars.push({ mesh, axis, lane, pos, home: pos, speed, len, wid, cool: 0 });
}
const eastLane = ROAD_H.z - 3.2, westLane = ROAD_H.z + 3.2;
addCar('auto', 0xf2c230, 'x', eastLane, -70, 8);
addCar('car', 0xd85e4e, 'x', eastLane, 10, 9);
addCar('bus', 0xc4453b, 'x', eastLane, 90, 7);
addCar('car', 0x5a8fb5, 'x', westLane, 60, -10);
addCar('auto', 0xf2c230, 'x', westLane, -20, -8);
addCar('car', 0x956ca8, 'x', westLane, -120, -9);
addCar('auto', 0x2f9463, 'z', -97 - 2.7, -50, -7);
addCar('car', 0xe8e6df, 'z', -97 + 2.7, -30, 8);
addCar('car', 0x3f7f8c, 'z', 47 - 2.7, 40, -9);
addCar('auto', 0xf2c230, 'z', 47 + 2.7, -60, 7);


/* ───────── Rules ───────── */
let daylight = 100, roses = 0;
const DAY = [new THREE.Color(0x6db7e8), new THREE.Color(0xd4ecf4)];
const GOLD = [new THREE.Color(0x6f86bd), new THREE.Color(0xffc37a)];
const DUSK = [new THREE.Color(0x1d2450), new THREE.Color(0xd9705a)];
const sunDay = new THREE.Color(0xfff0d0), sunLow = new THREE.Color(0xff8a45);
function setTimeOfDay() {
  const k = 1 - daylight / 100;                     // 0 = morning, 1 = sunset
  const [a, b, t] = k < 0.65 ? [DAY, GOLD, Math.max(0, (k - 0.3) / 0.35)] : [GOLD, DUSK, (k - 0.65) / 0.35];
  skyUniforms.top.value.lerpColors(a[0], b[0], t);
  skyUniforms.bottom.value.lerpColors(a[1], b[1], t);
  scene.fog.color.copy(skyUniforms.bottom.value);
  const low = Math.max(0, (k - 0.35) / 0.65);
  [sun, bikeSun].forEach(l => l.color.lerpColors(sunDay, sunLow, low));
  sun.intensity = 0.55 - low * 0.15; hemi.intensity = 0.62 - low * 0.22; bikeHemi.intensity = 0.8 - low * 0.3;
  sunBall.position.set(-330 + k * 40, 190 - k * 165, -200);
  sunBall.material.color.setHex(0xfff2b0).lerp(sunLow, low);
  cloudMat.emissive.setHex(0x777777).lerp(sunLow, low * 0.35).multiplyScalar(1 - low * 0.35);
  lampMat.emissive.setHex(k > 0.6 ? 0xffd880 : 0x000000);
}

function target() {
  if (roses === TOTAL) return MARKET;
  const p = env.player; let best = null, bd = 1e9;
  pickups.forEach(q => { const d = Math.hypot(q.x - p.x, q.z - p.z); if (!q.taken && d < bd) { bd = d; best = q; } });
  return best;
}

return {
  id: 1, scene, camera: { near: 0.2, far: 600 }, spawn: START, total: TOTAL, hornOn: true,
  cargo: 'rose',
  reset() {
    daylight = 100; roses = 0;
    pickups.forEach(p => { p.taken = false; p.rose.visible = p.marker.group.visible = true; });
    cars.forEach(c => { c.pos = c.home; c.cool = 0; });
    marketMarker.group.visible = false;
  },
  onRoad: (x, z) => roadish(x, z, 1.5),
  clamp(p) { p.x = Math.max(-LIMIT_X, Math.min(LIMIT_X, p.x)); p.z = Math.max(-LIMIT_Z, Math.min(LIMIT_Z, p.z)); },
  collide(player, R) {
  let bump = false;
  boxes.forEach(b => {
    const cx = Math.max(b.x0, Math.min(player.x, b.x1)), cz = Math.max(b.z0, Math.min(player.z, b.z1));
    const dx = player.x - cx, dz = player.z - cz, d = Math.hypot(dx, dz);
    if (d >= R) return;
    bump = true;
    if (d > 0.001) { player.x = cx + dx / d * R; player.z = cz + dz / d * R; }
    else {
      const e = [[player.x - b.x0, b.x0 - R, 'x'], [b.x1 - player.x, b.x1 + R, 'x'], [player.z - b.z0, b.z0 - R, 'z'], [b.z1 - player.z, b.z1 + R, 'z']].sort((a, c) => a[0] - c[0])[0];
      player[e[2]] = e[1];
    }
  });
  circles.forEach(c => {
    const dx = player.x - c.x, dz = player.z - c.z, d = Math.hypot(dx, dz), min = c.r + R;
    if (d < min && d > 0.001) { bump = true; player.x = c.x + dx / d * min; player.z = c.z + dz / d * min; }
  });
    return bump;
  },
  step(dt, game) {
    const player = env.player, R = 0.8;
  // traffic
  cars.forEach(c => {
    const wrapAt = c.axis === 'x' ? 152 : 102;
    c.pos += c.speed * dt;
    if (c.pos > wrapAt) c.pos = -wrapAt; if (c.pos < -wrapAt) c.pos = wrapAt;
    const cx = c.axis === 'x' ? c.pos : c.lane, cz = c.axis === 'x' ? c.lane : c.pos;
    const along = c.axis === 'x' ? player.x - cx : player.z - cz;
    const across = c.axis === 'x' ? player.z - cz : player.x - cx;
    c.cool = Math.max(0, c.cool - dt);
    const ahead = along * Math.sign(c.speed);
    if (ahead > c.len / 2 && ahead < c.len / 2 + 9 && Math.abs(across) < c.wid / 2 + 0.6 && c.cool === 0) {
      c.cool = 3; env.audio.horn();
    }
    if (Math.abs(along) < c.len / 2 + R && Math.abs(across) < c.wid / 2 + R) {
      const side = across >= 0 ? 1 : -1, push = c.wid / 2 + R + 0.05;
      if (c.axis === 'x') { player.z = cz + side * push; player.knockX = c.speed * 0.8; player.knockZ = side * 9; }
      else { player.x = cx + side * push; player.knockZ = c.speed * 0.8; player.knockX = side * 9; }
      player.speed *= 0.25;
      game.crash(false, 'Careful! Traffic ahead 🚗  −25');
    }
  });

    pickups.forEach(p => {
      if (!p.taken && Math.hypot(player.x - p.x, player.z - p.z) < 3.4) {
        p.taken = true; p.rose.visible = p.marker.group.visible = false;
        roses++; game.collect(100);
        if (roses === TOTAL) { marketMarker.group.visible = true; game.toast('All 5 roses! Ride to the Flower Market 🏁'); }
        else game.toast(`Rose from ${p.name}! ${roses}/${TOTAL} 🌹`);
      }
    });
    daylight -= dt * 100 / DAY_SECONDS;
    if (roses === TOTAL && Math.hypot(player.x - MARKET.x, player.z - MARKET.z) < 4) {
      game.finish(true, 500 + Math.max(0, Math.round(daylight)) * 5); return;
    }
    if (daylight <= 0) { daylight = 0; game.finish(false, 0); }
  },
  hud: () => ({
    mission: roses === TOTAL ? 'Deliver to Flower Market' : `Collect ${TOTAL - roses} ${roses ? 'more ' : ''}rose${TOTAL - roses === 1 ? '' : 's'}`,
    detail: roses === TOTAL ? 'All roses collected! Follow the yellow beam to the Flower Market.' : 'Visit the 5 rose gardens (pink beams), then deliver to the Flower Market.',
    time: `${daylight > 30 ? '☀️' : '🌇'} ${Math.max(0, Math.ceil(daylight))}%`
  }),
  guide() {
    const t = target(), p = env.player; if (!t) return null;
    let near = LANDMARKS[0], nd = 1e9;
    LANDMARKS.forEach(l => { const d = Math.hypot(l.x - p.x, l.z - p.z); if (d < nd) { nd = d; near = l; } });
    return { name: t.name, dist: Math.hypot(t.x - p.x, t.z - p.z), aim: t, place: nd < 25 ? near.name : 'On the road · Hosur' };
  },
  animate(dt, clock) {
    setTimeOfDay();
    sky.position.copy(env.camera.position);
    pickups.forEach((p, i) => {
      p.rose.position.y = 2.3 + Math.sin(clock * 2.5 + i) * 0.25; p.rose.rotation.y = clock * 1.4;
      p.marker.ring.scale.setScalar(1 + Math.sin(clock * 3 + i) * 0.07);
    });
    marketMarker.ring.scale.setScalar(1 + Math.sin(clock * 4) * 0.08);
    cars.forEach(c => c.mesh.position.set(c.axis === 'x' ? c.pos : c.lane, 0, c.axis === 'x' ? c.lane : c.pos));
    ripples.forEach((r, i) => r.position.x = 76 + ((i * 23 + clock * 1.6) % 58));
  },
  drawMinimap(mctx, S, running) {
    const player = env.player, k = S / 120, t = running && target();
  mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.clearRect(0, 0, S, S);
  mctx.save(); mctx.beginPath(); mctx.arc(S / 2, S / 2, S / 2 - 3, 0, 7); mctx.clip();
  mctx.fillStyle = '#b7d69b'; mctx.fillRect(0, 0, S, S);
  mctx.translate(S / 2, S / 2); mctx.rotate(player.yaw); mctx.scale(k, k); mctx.translate(-player.x, -player.z);
  mctx.fillStyle = '#80c3c2'; mctx.fillRect(72, -92, 66, 28);
  mctx.fillStyle = '#6f7672'; mctx.fillRect(-170, ROAD_H.z - ROAD_H.w / 2, 340, ROAD_H.w);
  ROADS_V.forEach(r => mctx.fillRect(r.x - r.w / 2, -110, r.w, 220));
  const dot = (x, z, r, c) => { mctx.fillStyle = c; mctx.beginPath(); mctx.arc(x, z, r, 0, 7); mctx.fill(); };
  cars.forEach(c => dot(c.axis === 'x' ? c.pos : c.lane, c.axis === 'x' ? c.lane : c.pos, 2.2, '#f2c230'));
  pickups.forEach(p => { if (!p.taken) { dot(p.x, p.z, 4.6, '#fff'); dot(p.x, p.z, 3.4, '#d92b50'); } });
  dot(MARKET.x, MARKET.z, 5.5, '#fff'); dot(MARKET.x, MARKET.z, 4, roses === TOTAL ? '#f0a500' : '#8c6239');
  mctx.restore();
  mctx.save(); mctx.translate(S / 2, S / 2);
  if (t) {   // edge pointer when the target is off the map
    const dx = t.x - player.x, dz = t.z - player.z;
    if (Math.hypot(dx, dz) > 54) {
      const a = Math.atan2(dz, dx) + player.yaw, r = S / 2 - 10;
      mctx.fillStyle = roses === TOTAL ? '#f0a500' : '#d92b50';
      mctx.beginPath(); mctx.arc(Math.cos(a) * r, Math.sin(a) * r, 7, 0, 7); mctx.fill();
    }
  }
  mctx.fillStyle = '#17372e'; mctx.strokeStyle = '#fff'; mctx.lineWidth = 3;
  mctx.beginPath(); mctx.moveTo(0, -11); mctx.lineTo(8, 9); mctx.lineTo(0, 4); mctx.lineTo(-8, 9); mctx.closePath(); mctx.stroke(); mctx.fill();
  mctx.restore();
  mctx.strokeStyle = '#17372e'; mctx.lineWidth = 4; mctx.beginPath(); mctx.arc(S / 2, S / 2, S / 2 - 3, 0, 7); mctx.stroke();
}

};
};

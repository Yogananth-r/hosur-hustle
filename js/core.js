/* Shared 3D building blocks used by every level. */
window.HH = window.HH || {};
HH.kit = (() => {
'use strict';
let anisotropy = 4;
/* ───────── Helpers ───────── */
const matCache = new Map();
function mat(color, extra) {
  if (extra) return new THREE.MeshLambertMaterial({ color, ...extra });
  if (!matCache.has(color)) matCache.set(color, new THREE.MeshLambertMaterial({ color }));
  return matCache.get(color);
}
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
function box(parent, w, h, d, color, x, y, z, material) {
  const m = new THREE.Mesh(boxGeo, material || mat(color));
  m.scale.set(w, h, d); m.position.set(x, y, z); parent.add(m); return m;
}
function cyl(parent, rt, rb, h, color, x, y, z, seg = 12, material) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material || mat(color));
  m.position.set(x, y, z); parent.add(m); return m;
}
function ball(parent, r, color, x, y, z, seg = 8) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg), mat(color));
  m.position.set(x, y, z); parent.add(m); return m;
}
// Rod between two points
function rod(parent, a, b, r, color, material) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), material || mat(color));
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.sub(va).normalize());
  parent.add(m); return m;
}
function canvasTexture(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = anisotropy;
  return t;
}
function signTexture(line1, line2, bg, fg) {
  return canvasTexture(512, 160, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const fit = (text, size, y) => {
      do { g.font = `900 ${size}px Nunito, "Noto Sans Tamil", sans-serif`; size -= 2; }
      while (g.measureText(text).width > w - 44 && size > 14);
      g.fillText(text, w / 2, y);
    };
    if (line2) { fit(line1, 62, 60); fit(line2, 40, 118); } else fit(line1, 70, h / 2);
  });
}
// Signboard readable from the front; faceY turns it to face a road
function sign(parent, line1, line2, x, y, z, w, faceY = 0, bg = '#173d32', fg = '#fff6da') {
  const h = w * 0.3125;
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = faceY; parent.add(g);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: signTexture(line1, line2, bg, fg) }));
  m.position.z = 0.08; g.add(m);
  box(g, w + 0.2, h + 0.2, 0.12, 0x4d3a2a, 0, 0, 0);
  return g;
}

const petals = [0xe0405f, 0xf4a62a, 0xf7d84a, 0xc9427f, 0xffffff];
function flowerBasket(parent, x, y, z, color) {
  cyl(parent, 0.75, 0.55, 0.55, 0xa8763e, x, y, z, 10);
  for (let i = 0; i < 12; i++) ball(parent, 0.22, color, x + Math.cos(i * 2.4) * 0.45 * (i / 12), y + 0.38 - i * 0.008, z + Math.sin(i * 2.4) * 0.55 * (i / 12), 6);
}
const roseHeadGeo = new THREE.IcosahedronGeometry(0.2, 0);
function makeRose(scale) {
  const g = new THREE.Group();
  cyl(g, 0.04, 0.04, 1.1, 0x2f7a3f, 0, -0.55, 0, 6);
  [[0, 0, 0, 1.5], [0.18, 0.05, 0, 1], [-0.15, 0.02, 0.1, 1], [0, 0.04, -0.17, 1], [0, 0.2, 0, 1]].forEach(([x, y, z, s], i) => {
    const m = new THREE.Mesh(roseHeadGeo, new THREE.MeshLambertMaterial({ color: i % 2 ? 0xe8385a : 0xc9183f, emissive: 0x4a0712 }));
    m.position.set(x, y, z); m.scale.setScalar(s); g.add(m);
  });
  const leaf = ball(g, 0.18, 0x3f9a50, 0.22, -0.5, 0); leaf.scale.set(1.4, 0.35, 0.8);
  g.scale.setScalar(scale); return g;
}
function makePerson(shirt) {
  const g = new THREE.Group();
  box(g, 0.5, 0.8, 0.35, 0x40515a, 0, 0.4, 0);
  box(g, 0.75, 0.8, 0.45, shirt, 0, 1.2, 0);
  ball(g, 0.28, 0xc98a62, 0, 1.88, 0, 10);
  ball(g, 0.29, 0x241a14, 0, 1.97, -0.05, 10);
  [-0.48, 0.48].forEach(x => box(g, 0.18, 0.75, 0.2, 0xc98a62, x, 1.18, 0));
  return g;
}
function facadeTexture(wall) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = wall; g.fillRect(0, 0, w, h);
    for (let row = 0; row < 2; row++) for (let col = 0; col < 3; col++) {
      const x = 22 + col * 78, y = 28 + row * 112;
      g.fillStyle = '#6b4b36'; g.fillRect(x - 4, y - 4, 60, row ? 100 : 66);
      g.fillStyle = row && col === 1 ? '#3f6b57' : '#8fc3d1'; g.fillRect(x, y, 52, row ? 92 : 58);
      g.fillStyle = '#ffffff55'; g.fillRect(x + 4, y + 4, 14, 50);
      g.fillStyle = '#6b4b36'; g.fillRect(x + 24, y, 4, row ? 92 : 58);
    }
    g.fillStyle = '#00000022'; g.fillRect(0, h - 10, w, 10);
  });
}
/* ───────── Traffic ───────── */
function makeVehicle(type, color) {
  const g = new THREE.Group();   // nose points to +x
  const wheel = (x, z, r) => { const w = cyl(g, r, r, 0.3, 0x222a28, x, r, z, 12); w.rotation.x = Math.PI / 2; };
  if (type === 'auto') {
    box(g, 2.4, 0.9, 1.5, color, -0.1, 0.85, 0);
    box(g, 0.7, 0.55, 1, color, 1.35, 0.8, 0);
    box(g, 1.9, 0.14, 1.6, 0x222a28, -0.2, 2.15, 0);
    [-0.7, 0.7].forEach(z => { box(g, 0.1, 0.9, 0.1, 0x222a28, 0.7, 1.7, z); box(g, 0.6, 0.9, 0.08, 0x222a28, -0.8, 1.7, z); });
    box(g, 0.08, 0.55, 1.3, 0xb8dce0, 0.75, 1.62, 0);
    wheel(1.4, 0, 0.36); wheel(-0.85, 0.75, 0.36); wheel(-0.85, -0.75, 0.36);
  } else if (type === 'bus') {
    box(g, 8.6, 2.5, 2.7, color, 0, 1.85, 0);
    box(g, 8.7, 0.9, 2.74, 0xb8dce0, 0, 2.3, 0);
    for (let x = -4; x <= 4; x += 1.35) box(g, 0.18, 0.92, 2.78, color, x, 2.3, 0);
    box(g, 8.65, 0.25, 2.76, 0xf4e3b0, 0, 1.3, 0);
    [-2.8, 2.8].forEach(x => [-1.3, 1.3].forEach(z => wheel(x, z, 0.55)));
  } else {
    box(g, 3.6, 0.8, 1.8, color, 0, 0.8, 0);
    box(g, 2, 0.75, 1.65, 0xb8dce0, -0.3, 1.55, 0);
    box(g, 1.8, 0.14, 1.75, color, -0.35, 1.98, 0);
    [-1.2, 1.2].forEach(x => [-0.85, 0.85].forEach(z => wheel(x, z, 0.38)));
  }
  const nose = type === 'bus' ? 4.32 : type === 'auto' ? 1.72 : 1.82;
  [-0.4, 0.4].forEach(z => { box(g, 0.08, 0.2, 0.3, 0, nose, type === 'bus' ? 1.1 : 0.9, z, mat(0xfff1b0)); box(g, 0.08, 0.2, 0.3, 0, type === 'bus' ? -4.32 : type === 'auto' ? -1.33 : -1.82, 0.9, z * 1.4, mat(0xc9302c)); });
  return g;
}
function makeMarker(scene, x, z, color) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.16, 8, 40), new THREE.MeshBasicMaterial({ color }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.2; g.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 40, 24, 1, true), new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  beam.position.y = 20; g.add(beam);
  return { group: g, ring };
}
// Combine meshes that share a material into one, so a detailed model costs only a few draw calls.
// Returns [{ mesh, x, z }]; cellSize keeps far-apart parts separate so they can still be culled.
const paintMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
function mergeByMaterial(root, cellSize = Infinity) {
  root.updateMatrixWorld(true);
  const bins = new Map(), centre = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material)) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    centre.setFromMatrixPosition(o.matrixWorld);
    const x = cellSize === Infinity ? 0 : Math.floor(centre.x / cellSize), z = cellSize === Infinity ? 0 : Math.floor(centre.z / cellSize);
    // plain solid colours are painted into the vertices, so they can all share one material
    let material = o.material;
    if (material.isMeshLambertMaterial && !material.map && !material.transparent && !material.emissive.getHex() && material.side === THREE.FrontSide) {
      const count = g.attributes.position.count, rgb = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) material.color.toArray(rgb, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      material = paintMaterial;
    }
    const key = material.uuid + ':' + x + ':' + z;
    if (!bins.has(key)) bins.set(key, { material, parts: [], x: centre.x, z: centre.z });
    bins.get(key).parts.push(g);
  });
  return [...bins.values()].map(({ material, parts, x, z }) => {
    const merged = new THREE.BufferGeometry();
    ['position', 'normal', 'uv', 'color'].forEach(name => {
      if (!parts.every(p => p.attributes[name])) return;
      const size = parts[0].attributes[name].itemSize;
      const data = new Float32Array(parts.reduce((n, p) => n + p.attributes[name].count * size, 0));
      let at = 0; parts.forEach(p => { data.set(p.attributes[name].array, at); at += p.attributes[name].array.length; });
      merged.setAttribute(name, new THREE.BufferAttribute(data, size));
    });
    parts.forEach(p => p.dispose());
    return { mesh: new THREE.Mesh(merged, material), x, z };
  });
}
function makeSky(scene) {
const skyUniforms = { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 24, 16), new THREE.ShaderMaterial({
  uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying float h; void main(){ gl_FragColor = vec4(mix(bottom, top, smoothstep(0.0, 0.45, h)), 1.0); }'
}));
scene.add(sky);
const sunBall = new THREE.Mesh(new THREE.SphereGeometry(14, 20, 16), new THREE.MeshBasicMaterial({ color: 0xfff2b0, fog: false }));
scene.add(sunBall);
const clouds = new THREE.Group(); scene.add(clouds);
const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x777777, fog: false });
for (let i = 0; i < 14; i++) {
  const c = new THREE.Group(), a = i / 14 * Math.PI * 2;
  for (let j = 0; j < 4; j++) {
    const p = new THREE.Mesh(new THREE.IcosahedronGeometry(7 + (i + j) % 3 * 2, 1), cloudMat);
    p.position.set(j * 9 - 14, (j % 2) * 3, (j % 3) * 2); p.scale.y = 0.55; c.add(p);
  }
  c.position.set(Math.cos(a) * 300, 75 + (i * 17) % 45, Math.sin(a) * 300);
  c.lookAt(0, c.position.y, 0); clouds.add(c);
}

return { sky, skyUniforms, sunBall, clouds, cloudMat };
}
return { mat, boxGeo, box, cyl, ball, rod, canvasTexture, signTexture, sign, flowerBasket, petals, makeRose, makePerson, facadeTexture, makeVehicle, makeMarker, makeSky, mergeByMaterial,
  setAnisotropy: v => { anisotropy = v; } };
})();

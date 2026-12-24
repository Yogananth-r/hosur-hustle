/* First-person bicycle cockpit, shared by all levels. Drawn over the world so it never clips into it. */
window.HH = window.HH || {};
HH.buildBike = function (bikeScene) {
'use strict';
const { mat, box, cyl, ball, rod, makeRose } = HH.kit;
const cargo = { rose: [], mango: [] };
let basketGroup, needle, wobble = 0, wobbleV = 0;
const bike = new THREE.Group(); bikeScene.add(bike);
const steerGroup = new THREE.Group(); bike.add(steerGroup);
const basketRoses = [];
let wheelSpin;
(function cockpit() {
  const frame = 0xe98c3c, chrome = 0xdfe6e8, black = 0x1d2523, skin = 0xc9895f, shirt = 0x2e7655;
  const steel = new THREE.MeshPhongMaterial({ color: chrome, shininess: 90, specular: 0x999999 });
  const enamel = new THREE.MeshPhongMaterial({ color: frame, shininess: 70, specular: 0x665544 });
  // handlebar, swept back toward the rider
  const bar = [[-0.46, -0.43, -0.66], [-0.34, -0.43, -0.76], [-0.17, -0.45, -0.85], [0, -0.45, -0.87], [0.17, -0.45, -0.85], [0.34, -0.43, -0.76], [0.46, -0.43, -0.66]];
  const curve = new THREE.CatmullRomCurve3(bar.map(p => new THREE.Vector3(...p)));
  steerGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.018, 10), steel));
  [-1, 1].forEach(s => {
    rod(steerGroup, [s * 0.36, -0.43, -0.75], [s * 0.49, -0.43, -0.63], 0.03, black);      // grip
    rod(steerGroup, [s * 0.30, -0.44, -0.80], [s * 0.45, -0.47, -0.73], 0.008, 0, steel);  // brake lever
    rod(steerGroup, [s * 0.30, -0.44, -0.78], [s * 0.30, -0.44, -0.82], 0.024, black);
    const cable = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.30, -0.44, -0.80), new THREE.Vector3(s * 0.15, -0.43, -0.93), new THREE.Vector3(s * 0.03, -0.62, -1.0)]);
    steerGroup.add(new THREE.Mesh(new THREE.TubeGeometry(cable, 16, 0.005, 5), mat(black)));
    // hands and arms
    const hand = ball(steerGroup, 0.05, skin, s * 0.415, -0.412, -0.695, 14); hand.scale.set(1.15, 0.8, 1);
    hand.rotation.y = s * 0.75;
    for (let f = 0; f < 4; f++) {
      const t = f / 3, fx = s * (0.375 + 0.075 * t), fz = -0.755 + 0.07 * t;
      rod(steerGroup, [fx, -0.395, fz + 0.02], [fx + s * 0.005, -0.44, fz - 0.025], 0.013, skin);
    }
    rod(steerGroup, [s * 0.38, -0.44, -0.66], [s * 0.34, -0.45, -0.73], 0.016, skin);      // thumb
    rod(bike, [s * 0.43, -0.43, -0.67], [s * 0.52, -0.56, -0.46], 0.045, skin);
    rod(bike, [s * 0.515, -0.555, -0.47], [s * 0.66, -0.74, -0.22], 0.066, shirt);
  });
  // stem and head tube
  rod(steerGroup, [0, -0.45, -0.87], [0, -0.60, -0.94], 0.024, 0, steel);
  rod(steerGroup, [0, -0.55, -0.92], [0, -0.68, -1.02], 0.034, 0, enamel);
  rod(bike, [0, -0.68, -0.97], [0, -0.82, -0.35], 0.03, 0, enamel);                          // top tube
  // bell and headlamp
  const bell = ball(steerGroup, 0.036, chrome, -0.22, -0.405, -0.83, 16); bell.material = steel; bell.scale.y = 0.7;
  const lamp = cyl(steerGroup, 0.045, 0.03, 0.06, black, 0, -0.53, -0.98); lamp.rotation.x = Math.PI / 2;
  // wheel
  const wheel = new THREE.Group(); wheel.position.set(0, -0.86, -1.4); steerGroup.add(wheel);
  wheelSpin = new THREE.Group(); wheel.add(wheelSpin);
  const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.055, 12, 48), mat(black)); tyre.rotation.y = Math.PI / 2; wheelSpin.add(tyre);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.012, 8, 48), steel); rim.rotation.y = Math.PI / 2; wheelSpin.add(rim);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; rod(wheelSpin, [i % 2 ? 0.03 : -0.03, 0, 0], [0, Math.cos(a) * 0.33, Math.sin(a) * 0.33], 0.003, 0, steel); }
  for (let i = 0; i < 22; i++) {                              // tread blocks make the spin visible
    const a = i / 22 * Math.PI * 2, tread = box(wheelSpin, 0.085, 0.022, 0.04, 0x6b7572, 0, Math.cos(a) * 0.422, Math.sin(a) * 0.422);
    tread.rotation.x = a;
  }
  box(wheelSpin, 0.03, 0.08, 0.04, 0xf2c230, 0, 0.29, 0);       // spoke reflector
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.03, 6, 20, Math.PI * 0.3), enamel);
  guard.rotation.set(0, -Math.PI / 2, 0); guard.rotateZ(Math.PI * 0.08); wheel.add(guard);
  // forks
  [-0.065, 0.065].forEach(x => { rod(steerGroup, [x * 0.5, -0.66, -1.01], [x, -0.68, -1.1], 0.014, 0, enamel); rod(steerGroup, [x, -0.68, -1.1], [x, -0.86, -1.4], 0.014, 0, enamel); });
  // wire basket for the roses, hung on the right of the bar
  const basket = new THREE.Group(); basket.position.set(0.23, -0.53, -0.91); steerGroup.add(basket); basketGroup = basket;
  const wire = 0x8a5a2e;
  const c = [[-0.09, -0.06], [0.09, -0.06], [0.09, 0.06], [-0.09, 0.06]];
  c.forEach(([x, z], i) => {
    const [nx, nz] = c[(i + 1) % 4];
    [0.08, 0.035, -0.01].forEach(y => rod(basket, [x, y, z], [nx, y, nz], 0.006, wire));
    for (let k = 0; k < 4; k++) { const px = x + (nx - x) * k / 4, pz = z + (nz - z) * k / 4; rod(basket, [px, -0.07, pz], [px, 0.08, pz], 0.004, wire); }
  });
  box(basket, 0.18, 0.01, 0.12, wire, 0, -0.07, 0);
  for (let i = 0; i < 5; i++) {
    const r = makeRose(0.16);
    r.position.set([-0.055, 0.05, 0, -0.03, 0.045][i], [0.14, 0.135, 0.17, 0.11, 0.105][i], [-0.02, -0.025, 0.005, 0.035, 0.03][i]);
    r.rotation.z = -r.position.x * 3; r.visible = false; basket.add(r); cargo.rose.push(r);
    // one heap of mangoes per collected basket
    const heap = new THREE.Group(); heap.visible = false; basket.add(heap); cargo.mango.push(heap);
    [[0, 0], [0.032, 0.012], [-0.028, 0.02]].forEach(([dx, dz], k) => {
      const m = ball(heap, 0.027, [0xf6a81c, 0xffc62e, 0x9bb83a][(i + k) % 3],
        [-0.045, 0.045, -0.04, 0.04, 0][i] + dx * 0.6, [-0.03, -0.028, 0.012, 0.015, 0.052][i] + k * 0.006 + 0.05,
        [-0.025, -0.02, 0.025, 0.02, 0][i] + dz * 0.5, 10);
      m.scale.set(1, 1.25, 0.9); m.rotation.z = (k - 1) * 0.5;
    });
  }
  // grip rings and a small dial on the stem
  [-1, 1].forEach(s => [0.39, 0.46].forEach(x => rod(steerGroup, [s * x, -0.43, -0.75 + (x - 0.36) * 0.92], [s * (x + 0.008), -0.43, -0.75 + (x - 0.352) * 0.92], 0.033, 0xe98c3c)));
  const dial = cyl(steerGroup, 0.042, 0.042, 0.025, black, 0, -0.428, -0.87, 20); dial.rotation.x = 0.55;
  const face = cyl(steerGroup, 0.034, 0.034, 0.004, 0xf6f2e0, 0, -0.414, -0.861, 20); face.rotation.x = 0.55;
  needle = box(steerGroup, 0.004, 0.004, 0.028, 0xd8362a, 0, -0.41, -0.859);
})();

function setCargo(kind, count) {
  Object.keys(cargo).forEach(k => cargo[k].forEach((m, i) => m.visible = k === kind && i < count));
  wobbleV += 1.6;                       // the basket jolts when something lands in it
}
// Pose the bicycle for this frame
function animate(dt, player, bob, sway, lean, shake) {
  steerGroup.position.set(0, -0.6, -0.95);
  steerGroup.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0.93, 0.37), player.steer * 0.32);
  steerGroup.position.sub(new THREE.Vector3(0, -0.6, -0.95).applyQuaternion(steerGroup.quaternion));
  bike.rotation.z = -lean * 0.45 + sway * 1.5;
  bike.position.y = 0.13 - bob * 0.25;
  wheelSpin.rotation.x -= player.speed / 0.6 * dt;
  // damped spring for the basket
  wobbleV += (-wobble * 120 - wobbleV * 9 + bob * 40 + shake * 30 * (Math.random() - 0.5)) * dt;
  wobble += wobbleV * dt;
  basketGroup.rotation.z = Math.max(-0.2, Math.min(0.2, wobble * 0.6));
  basketGroup.position.y = -0.53 + Math.max(-0.02, Math.min(0.02, wobble * 0.08));
  const a = -1.9 + Math.min(1, Math.abs(player.speed) / 14) * 3.8;
  needle.position.set(Math.sin(a) * 0.014, -0.41, -0.859 - Math.cos(a) * 0.012);
  needle.rotation.y = -a;
}
return { group: bike, animate, setCargo };
};

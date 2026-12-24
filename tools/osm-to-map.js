
'use strict';
const fs = require('fs'), path = require('path');

// Playable region: covers all the landmarks used by the game
const BBOX = { s: 12.7150, w: 77.8140, n: 12.7480, e: 77.8450 };
const KIND = { motorway: 'highway', trunk: 'highway', primary: 'main', secondary: 'main', tertiary: 'local', unclassified: 'local', residential: 'street' };
const input = process.argv[2], output = process.argv[3] || path.join(__dirname, '..', 'data', 'hosur-roads.js');
if (!input) { console.error('Usage: node tools/osm-to-map.js hosur-osm.json [output-file]'); process.exit(1); }

const json = JSON.parse(fs.readFileSync(input, 'utf8'));
const inside = p => p.lat >= BBOX.s && p.lat <= BBOX.n && p.lon >= BBOX.w && p.lon <= BBOX.e;
const key = p => p.lat.toFixed(6) + ',' + p.lon.toFixed(6);

// 1. collect road pieces inside the box (a way that leaves the box is split)
let pieces = [];
for (const el of json.elements || []) {
  const h = el.tags && el.tags.highway;
  const kind = h && KIND[h.replace(/_link$/, '')];
  if (el.type !== 'way' || !kind || !el.geometry) continue;
  // only public reference numbers and road names are kept: no businesses or points of interest
  const name = el.tags.ref === 'NH44' || el.tags.ref === 'NH 44' ? 'National Highway 44' : (el.tags['name:en'] || el.tags.name || '');
  // one-way direction: 1 = as drawn, -1 = against (roundabouts are one-way as drawn)
  const ow = el.tags.oneway === '-1' ? -1 : (el.tags.oneway === 'yes' || el.tags.junction === 'roundabout' ? 1 : 0);
  let run = [];
  for (const p of el.geometry.concat(null)) {
    if (p && inside(p)) run.push(p);
    else { if (run.length > 1) pieces.push({ name: kind === 'street' ? '' : name, kind, oneway: ow !== 0, pts: ow === -1 ? run.slice().reverse() : run }); run = []; }
  }
}
if (!pieces.length) { console.error('No roads found inside the playable box. Was the export made with "out geom"?'); process.exit(1); }

// 2. keep only the largest connected network, so every target is reachable
const parent = new Map();
const find = k => { while (parent.get(k) !== k) { parent.set(k, parent.get(parent.get(k))); k = parent.get(k); } return k; };
pieces.forEach(w => w.pts.forEach(p => { const k = key(p); if (!parent.has(k)) parent.set(k, k); }));
pieces.forEach(w => w.pts.forEach(p => parent.set(find(key(p)), find(key(w.pts[0])))));
const size = new Map();
parent.forEach((_, k) => { const r = find(k); size.set(r, (size.get(r) || 0) + 1); });
const main = [...size].sort((a, b) => b[1] - a[1])[0][0];
const before = pieces.length;
pieces = pieces.filter(w => find(key(w.pts[0])) === main);

// 3. simplify, never removing a junction
const uses = new Map();
pieces.forEach(w => w.pts.forEach(p => uses.set(key(p), (uses.get(key(p)) || 0) + 1)));
const M = 111000;
function off(p, a, b) {
  const x = (p.lon - a.lon) * M, y = (p.lat - a.lat) * M, dx = (b.lon - a.lon) * M, dy = (b.lat - a.lat) * M;
  const l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, (x * dx + y * dy) / l)) : 0;
  return Math.hypot(x - dx * t, y - dy * t);
}
function simplify(pts) {            // Douglas-Peucker, 4 m tolerance
  if (pts.length < 3) return pts;
  let far = 0, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) { const d = off(pts[i], pts[0], pts[pts.length - 1]); if (d > far) { far = d; idx = i; } }
  return far > 4 ? simplify(pts.slice(0, idx + 1)).concat(simplify(pts.slice(idx)).slice(1)) : [pts[0], pts[pts.length - 1]];
}
const ways = pieces.map(w => {
  let out = [], start = 0;
  for (let i = 1; i < w.pts.length; i++) {
    if (i === w.pts.length - 1 || uses.get(key(w.pts[i])) > 1) { out = out.concat(simplify(w.pts.slice(start, i + 1)).slice(out.length ? 1 : 0)); start = i; }
  }
  return { name: w.name, kind: w.kind, ...(w.oneway ? { oneway: 1 } : {}), pts: out.map(p => [+p.lat.toFixed(6), +p.lon.toFixed(6)]) };
});

fs.writeFileSync(output, `/* Road network generated from OpenStreetMap by tools/osm-to-map.js.
   © OpenStreetMap contributors. Data licensed under the Open Database License (ODbL):
   https://www.openstreetmap.org/copyright */
window.HH = window.HH || {};
HH.roads = ${JSON.stringify({
  source: 'openstreetmap', exported: (json.osm3s && json.osm3s.timestamp_osm_base) || null,
  attribution: '', ways })};
`);
console.log(`Wrote ${ways.length} road pieces (${before - pieces.length} unconnected pieces dropped) to ${output}`);

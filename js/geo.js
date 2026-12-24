/* Map projection, road graph and route finding. */
window.HH = window.HH || {};
HH.geo = (() => {
'use strict';
const ORIGIN = { lat: 12.7305, lon: 77.8272 };
const SCALE = 0.5;                                  // 1 game metre = 2 real metres
const M_LAT = 110574, M_LON = 111320 * Math.cos(ORIGIN.lat * Math.PI / 180);
const WIDTH = { highway: 14, main: 11, local: 8, street: 6 };
const ONEWAY_WIDTH = { highway: 9, main: 8, local: 7, street: 6 };
// x grows to the east, z grows to the south (north is -z)
const project = (lat, lon) => ({ x: (lon - ORIGIN.lon) * M_LON * SCALE, z: -(lat - ORIGIN.lat) * M_LAT * SCALE });

function segPoint(px, pz, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / l2)) : 0;
  const x = a.x + dx * t, z = a.z + dz * t;
  return { x, z, t, d: Math.hypot(px - x, pz - z) };
}

function build(data) {
  const nodes = [], edges = [], index = new Map(), lines = [];
  const node = ([lat, lon]) => {
    const key = lat.toFixed(6) + ',' + lon.toFixed(6);
    if (!index.has(key)) { index.set(key, nodes.length); nodes.push({ ...project(lat, lon), edges: [] }); }
    return index.get(key);
  };
  data.ways.forEach(w => {
    const ids = w.pts.map(node).filter((id, i, a) => i === 0 || id !== a[i - 1]);
    const width = (w.oneway ? ONEWAY_WIDTH : WIDTH)[w.kind] || 8;
    const pts = ids.map(i => nodes[i]);
    lines.push({ name: w.name, kind: w.kind, width, pts,
      x0: Math.min(...pts.map(p => p.x)), x1: Math.max(...pts.map(p => p.x)), z0: Math.min(...pts.map(p => p.z)), z1: Math.max(...pts.map(p => p.z)) });
    for (let i = 1; i < ids.length; i++) {
      const a = ids[i - 1], b = ids[i];
      const e = { a, b, len: Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z), width, name: w.name, kind: w.kind, oneway: !!w.oneway };
      nodes[a].edges.push(edges.length); nodes[b].edges.push(edges.length); edges.push(e);
    }
  });

  // spatial grid so "which road is near me" stays cheap on large maps
  const CELL = 60, grid = new Map();
  edges.forEach((e, i) => {
    const a = nodes[e.a], b = nodes[e.b];
    for (let gx = Math.floor((Math.min(a.x, b.x) - 30) / CELL); gx <= Math.floor((Math.max(a.x, b.x) + 30) / CELL); gx++)
      for (let gz = Math.floor((Math.min(a.z, b.z) - 30) / CELL); gz <= Math.floor((Math.max(a.z, b.z) + 30) / CELL); gz++) {
        const k = gx + ',' + gz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i);
      }
  });
  // distance from a point to the nearest road EDGE (negative = on the asphalt); only valid within 30 m
  function clearance(x, z) {
    let best = 99;
    for (const i of grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) || []) {
      const e = edges[i], d = segPoint(x, z, nodes[e.a], nodes[e.b]).d - e.width / 2;
      if (d < best) best = d;
    }
    return best;
  }
  // closest road point: search outward ring by ring through the grid
  function nearest(x, z, accept) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let best = null;
    const test = i => {
      const e = edges[i]; if (accept && !accept(e)) return;
      const p = segPoint(x, z, nodes[e.a], nodes[e.b]);
      if (!best || p.d < best.d) { best = p; best.edge = i; }
    };
    for (let r = 0; r <= 8; r++) {
      for (let gx = cx - r; gx <= cx + r; gx++) for (let gz = cz - r; gz <= cz + r; gz++)
        if (Math.max(Math.abs(gx - cx), Math.abs(gz - cz)) === r) (grid.get(gx + ',' + gz) || []).forEach(test);
      if (best && best.d <= r * CELL) return best;
    }
    edges.forEach((e, i) => test(i));      // far off the map
    return best;
  }
  // One Dijkstra from the rider answers "how far, and which way" for every target.
  // Side streets cost a little extra so that guidance prefers the bigger roads.
  const cost = e => e.len * (e.kind === 'street' ? 1.2 : 1);
  // every road within a few metres of a point (roads can cross or run side by side without a shared junction)
  function around(x, z) {
    const n = nearest(x, z), found = [], seen = new Set();
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gz = cz - 1; gz <= cz + 1; gz++)
      for (const i of grid.get(gx + ',' + gz) || []) {
        if (seen.has(i)) continue; seen.add(i);
        const p = segPoint(x, z, nodes[edges[i].a], nodes[edges[i].b]);
        if (p.d <= n.d + 9) { p.edge = i; found.push(p); }
      }
    return found.length ? found : [n];
  }
  function router(from) {
    const starts = around(from.x, from.z);
    const dist = new Float64Array(nodes.length).fill(Infinity), prev = new Int32Array(nodes.length).fill(-1), done = new Uint8Array(nodes.length);
    const root = new Map();                       // node -> the road point the path began at
    const heap = [];
    const push = (d, n) => { heap.push([d, n]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= d) break; [heap[i], heap[p]] = [heap[p], heap[i]]; i = p; } };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } }
      return top;
    };
    starts.forEach(s => [edges[s.edge].a, edges[s.edge].b].forEach(n => {
      const d = Math.hypot(nodes[n].x - s.x, nodes[n].z - s.z) + s.d * 2;
      if (d < dist[n]) { dist[n] = d; root.set(n, s); push(d, n); }
    }));
    while (heap.length) {
      const [, n] = pop(); if (done[n]) continue; done[n] = 1;
      for (const i of nodes[n].edges) {
        const e = edges[i], m = e.a === n ? e.b : e.a, d = dist[n] + cost(e);
        if (d < dist[m]) { dist[m] = d; prev[m] = n; push(d, m); }
      }
    }
    return function to(target) {
      const t = target.edge != null && target.d != null ? target : nearest(target.x, target.z);
      const te = edges[t.edge];
      const direct = starts.find(s => s.edge === t.edge);
      let pts;
      if (direct) pts = [direct, t];
      else {
        const via = n => dist[n] + Math.hypot(nodes[n].x - t.x, nodes[n].z - t.z);
        let n = via(te.a) <= via(te.b) ? te.a : te.b, first = n;
        pts = [t];
        for (; n >= 0; n = prev[n]) { pts.push(nodes[n]); first = n; }
        pts.push(root.get(first) || starts[0]); pts.reverse();
      }
      let len = 0;
      for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      return { pts, len, snap: pts[0] };
    };
  }
  // the point to steer for: further ahead on straights, short of the corner at turns
  function lookahead(pts, max = 30, min = 7) {
    let run = 0, base = null;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.z - a.z); if (l < 0.5) continue;
      const h = Math.atan2(b.z - a.z, b.x - a.x);
      if (base === null) base = h;
      if (run >= min && Math.abs(Math.atan2(Math.sin(h - base), Math.cos(h - base))) > 0.6) return a;
      if (run + l >= max) return { x: a.x + (b.x - a.x) * (max - run) / l, z: a.z + (b.z - a.z) * (max - run) / l };
      run += l;
    }
    return pts[pts.length - 1];
  }
  const route = (from, to) => router(from)(to);
  // point a given distance along a route
  function along(pts, dist) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.z - a.z);
      if (dist <= l && l) return { x: a.x + (b.x - a.x) * dist / l, z: a.z + (b.z - a.z) * dist / l };
      dist -= l;
    }
    return pts[pts.length - 1];
  }
  const bounds = nodes.reduce((b, n) => ({ x0: Math.min(b.x0, n.x), x1: Math.max(b.x1, n.x), z0: Math.min(b.z0, n.z), z1: Math.max(b.z1, n.z) }), { x0: 0, x1: 0, z0: 0, z1: 0 });
  return { nodes, edges, lines, clearance, nearest, route, router, along, lookahead, bounds };
}
return { ORIGIN, SCALE, project, segPoint, build };
})();

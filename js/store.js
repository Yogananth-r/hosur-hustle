/* Player profile, saved progress and settings. Versioned localStorage with safe fallbacks. */
window.HH = window.HH || {};
HH.store = (() => {
'use strict';
const KEY = 'hosurHustle.save', VERSION = 1;
const LEGACY_BEST = 'hosurHustleBest', LEGACY_MUTE = 'hosurHustleMute';
const DEFAULT_NAME = 'Hosurian', NAME_MAX = 20;

let available = true, readOnly = false;
try { localStorage.setItem('hh.probe', '1'); localStorage.removeItem('hh.probe'); }
catch (e) { available = false; }
const read = k => { try { return available ? localStorage.getItem(k) : null; } catch (e) { return null; } };
const write = (k, v) => { try { if (available) localStorage.setItem(k, v); } catch (e) { available = false; } };
const remove = k => { try { if (available) localStorage.removeItem(k); } catch (e) { /* ignore */ } };

const emptyLevel = () => ({ completed: false, bestScore: 0, bestTime: null, plays: 0 });
const defaults = () => ({
  version: VERSION,
  profile: { name: '', welcomed: false },
  levels: { 1: emptyLevel(), 2: emptyLevel() },
  unlocked: [1],
  selected: 1,
  totals: { roses: 0, mangoes: 0 },
  discovered: [],
  settings: { sound: true, ambient: true, quality: 'auto' },
  lastPlayed: null
});

const cleanName = s => Array.from(String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim()).slice(0, NAME_MAX).join('').trim();
const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : d);
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

// Rebuild from untrusted input, field by field
function sanitize(raw) {
  const d = defaults(), r = obj(raw);
  d.profile.name = cleanName(obj(r.profile).name);
  d.profile.welcomed = obj(r.profile).welcomed === true;
  [1, 2].forEach(id => {
    const l = obj(obj(r.levels)[id]);
    d.levels[id] = { completed: l.completed === true, bestScore: num(l.bestScore), bestTime: num(l.bestTime, null) || null, plays: num(l.plays) };
  });
  if (d.levels[1].completed || (Array.isArray(r.unlocked) && r.unlocked.includes(2))) d.unlocked = [1, 2];
  d.selected = r.selected === 2 && d.unlocked.includes(2) ? 2 : 1;
  d.totals = { roses: num(obj(r.totals).roses), mangoes: num(obj(r.totals).mangoes) };
  d.discovered = Array.isArray(r.discovered) ? [...new Set(r.discovered.filter(x => typeof x === 'string'))].slice(0, 100) : [];
  const s = obj(r.settings);
  d.settings = { sound: s.sound !== false, ambient: s.ambient !== false, quality: ['auto', 'high', 'low'].includes(s.quality) ? s.quality : 'auto' };
  d.lastPlayed = typeof r.lastPlayed === 'string' ? r.lastPlayed : null;
  return d;
}

// Records can only improve, even if two tabs are open
function mergeRecords(into, from) {
  [1, 2].forEach(id => {
    const a = into.levels[id], b = from.levels[id];
    a.completed = a.completed || b.completed;
    a.bestScore = Math.max(a.bestScore, b.bestScore);
    a.plays = Math.max(a.plays, b.plays);
    if (b.bestTime != null && (a.bestTime == null || b.bestTime < a.bestTime)) a.bestTime = b.bestTime;
  });
  into.unlocked = [...new Set([...into.unlocked, ...from.unlocked])].sort();
  into.discovered = [...new Set([...into.discovered, ...from.discovered])];
  into.totals.roses = Math.max(into.totals.roses, from.totals.roses);
  into.totals.mangoes = Math.max(into.totals.mangoes, from.totals.mangoes);
}

function parseStored() {
  const text = read(KEY);
  if (text == null) return null;
  try {
    const raw = JSON.parse(text);
    if (!raw || typeof raw !== 'object') throw new Error('not an object');
    if (raw.version > VERSION) readOnly = true;       // written by a newer game: never overwrite it
    return sanitize(raw);
  } catch (e) { write(KEY + '.corrupt', text); return null; }
}

// Bring across what the first version of the game stored (old keys are left in place)
function migrateLegacy(d) {
  const best = Number(read(LEGACY_BEST));
  if (isFinite(best) && best > 0) {
    d.levels[1].bestScore = Math.max(d.levels[1].bestScore, best);
    // A run that did not deliver could score at most 500 (five roses), so more than that proves completion
    if (best > 500) { d.levels[1].completed = true; d.unlocked = [1, 2]; }
  }
  if (read(LEGACY_MUTE) === '1') d.settings.sound = false;
  return d;
}

let data = parseStored() || migrateLegacy(defaults());

function save() {
  if (readOnly) return;
  const other = parseStored();
  if (other) mergeRecords(data, other);
  write(KEY, JSON.stringify(data));
}

return {
  NAME_MAX, DEFAULT_NAME,
  get data() { return data; },
  get available() { return available && !readOnly; },
  save,
  displayName: () => data.profile.name || DEFAULT_NAME,
  setName(name) { data.profile.name = cleanName(name); data.profile.welcomed = true; save(); },
  isUnlocked: id => data.unlocked.includes(id),
  select(id) { if (data.unlocked.includes(id)) { data.selected = id; save(); } },
  addItem(kind) { data.totals[kind]++; save(); },
  discover(id) { if (data.discovered.includes(id)) return false; data.discovered.push(id); save(); return true; },
  // Call once when a run ends. Completion is only recorded when success is true.
  recordResult(id, { success, score, time }) {
    const l = data.levels[id];
    const out = { newBest: score > l.bestScore, newTime: false, firstCompletion: success && !l.completed, unlockedNew: false };
    l.plays++;
    l.bestScore = Math.max(l.bestScore, score);
    if (success) {
      l.completed = true;
      if (l.bestTime == null || time < l.bestTime) { out.newTime = true; l.bestTime = Math.round(time * 10) / 10; }
      if (id === 1 && !data.unlocked.includes(2)) { data.unlocked.push(2); out.unlockedNew = true; }
    }
    data.lastPlayed = new Date().toISOString();
    save();
    out.best = l.bestScore; out.bestTime = l.bestTime;
    return out;
  },
  reset() {
    const settings = data.settings;
    [KEY, KEY + '.corrupt', LEGACY_BEST, LEGACY_MUTE].forEach(remove);
    data = defaults(); data.settings = settings; readOnly = false;
    write(KEY, JSON.stringify(data));
  }
};
})();

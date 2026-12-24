/* Full-screen menus: welcome, level select, settings, landmarks, reset confirmation, celebration. */
window.HH = window.HH || {};
HH.ui = (() => {
'use strict';
const $ = id => document.getElementById(id);
const { store, audio } = HH;
const FUTURE = [['🚌', 'Level 3: Hosur Traffic Rush'], ['🌊', 'Level 4: Kelavarapalli Dam Adventure'], ['🏭', 'Level 5: Factory Delivery Challenge']];
let screen = null;

// Small DOM builder. All text goes through textContent, so names are never parsed as HTML.
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function button(label, cls, onClick) { const b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', onClick); return b; }
function open(name, ...children) {
  screen = name;
  HH.game.pause();
  const panel = el('div', `panel panel-${name}`);
  panel.append(...children.filter(Boolean));
  const menu = $('menu'); menu.textContent = ''; menu.append(panel);
  menu.classList.remove('hidden'); menu.scrollTop = 0;
  const focus = panel.querySelector('input,[data-focus]'); if (focus && !matchMedia('(pointer:coarse)').matches) focus.focus();
}
function close() {
  screen = null; $('menu').classList.add('hidden'); $('menu').textContent = '';
  requestAnimationFrame(HH.game.resize);
}

/* ───────── Welcome ───────── */
function welcome() {
  const saved = store.data.profile;
  const note = store.available ? null : el('p', 'note', 'This browser is not letting the game save, so progress will last only until you close the page.');
  if (saved.welcomed) {
    const go = button('Let’s Ride!', 'primary', () => levels());
    go.dataset.focus = '1';
    open('welcome', el('div', 'hero', '🚴'), el('h2', null, `Vanakkam, ${store.displayName()}!`),
      el('p', null, saved.name ? 'Ready for another adventure?' : 'Let’s explore Hosur!'), go,
      button('Change my name', 'link', () => settings()), note);
    return;
  }
  const form = el('form', 'name-form');
  const label = el('label', null, 'What should we call you, fellow explorer?'); label.htmlFor = 'nameInput';
  const input = el('input'); Object.assign(input, { id: 'nameInput', type: 'text', maxLength: store.NAME_MAX, placeholder: 'Your name (optional)', autocomplete: 'nickname' });
  const ride = el('button', 'primary', 'Let’s Ride!'); ride.type = 'submit';
  const enter = name => {
    store.setName(name);
    open('welcome', el('div', 'hero', '🚴'), el('h2', null, `Vanakkam, ${store.displayName()}!`),
      el('p', null, name.trim() ? 'Ready for your first adventure?' : 'Let’s explore Hosur!'),
      button('Choose a level →', 'primary', () => levels()));
  };
  form.addEventListener('submit', e => { e.preventDefault(); audio.init(); enter(input.value); });
  form.append(label, input, ride, button('Continue as Hosurian', 'secondary', () => { audio.init(); enter(''); }));
  open('welcome', el('div', 'hero', '🚴'), el('h2', null, 'Vanakkam! Welcome to Hosur Hustle!'),
    el('p', null, 'Explore Hosur. Discover its landmarks. Complete exciting adventures.'), form, note);
}

/* ───────── Level selection ───────── */
function levels() {
  const grid = el('div', 'cards'), data = store.data, info = HH.game.INFO;
  const done = [1, 2].filter(id => data.levels[id].completed).length;
  [1, 2].forEach(id => {
    const l = data.levels[id], unlocked = store.isUnlocked(id), i = info[id];
    const card = el('article', `card ${unlocked ? '' : 'locked'} ${l.completed ? 'done' : ''}`);
    card.append(el('div', 'card-icon', unlocked ? i.icon : '🔒'), el('small', null, `LEVEL ${id}`), el('h3', null, i.name), el('p', null, i.blurb),
      el('span', 'badge', l.completed ? '✓ Completed' : unlocked ? (id === 2 ? 'Unlocked' : 'Available') : 'Locked'),
      el('div', 'record', l.plays || l.bestScore ? `Best ${l.bestScore}${l.bestTime != null ? ' · ' + HH.game.fmtTime(l.bestTime) : ''}` : unlocked ? 'No record yet' : 'Complete Rose Run to unlock'));
    const b = button(!unlocked ? 'Locked' : l.completed ? `Replay Level ${id}` : `Play Level ${id}`, 'primary', () => { close(); HH.game.briefing(id); });
    b.disabled = !unlocked;
    if (unlocked && id === data.selected) b.dataset.focus = '1';
    card.append(b); grid.append(card);
  });
  FUTURE.forEach(([icon, title]) => {
    const card = el('article', 'card soon');
    card.append(el('div', 'card-icon', icon), el('h3', null, title), el('span', 'badge', 'Coming Soon'));
    grid.append(card);
  });
  const progress = el('div', 'progress'); const bar = el('i'); bar.style.width = `${done * 50}%`; progress.append(bar);
  const tools = el('div', 'row');
  if (HH.game.paused || HH.game.running) tools.append(button('▶ Resume ride', 'primary', () => { close(); HH.game.resume(); }));
  tools.append(button(`🛕 Landmarks ${data.discovered.length}/${HH.landmarks.length}`, 'secondary', landmarks), button('⚙️ Settings', 'secondary', settings));
  open('levels', el('h2', null, `Vanakkam, ${store.displayName()}!`),
    el('p', null, `${done} of 2 adventures completed · 🌹 ${data.totals.roses} roses · 🥭 ${data.totals.mangoes} baskets collected`), progress, grid, tools);
}

/* ───────── Landmarks and town map ───────── */
function townMap() {
  const map = HH.geo.build(HH.roads), c = el('canvas', 'town-map'); c.width = 640; c.height = 480;
  c.setAttribute('aria-label', 'Map of the playable part of Hosur, north at the top');
  const g = c.getContext('2d'), B = map.bounds;
  const places = HH.landmarks.map(l => ({ ...l, ...HH.geo.project(l.lat, l.lon) }));
  const x0 = Math.min(B.x0, ...places.map(p => p.x)), x1 = Math.max(B.x1, ...places.map(p => p.x));
  const z0 = Math.min(B.z0, ...places.map(p => p.z)), z1 = Math.max(B.z1, ...places.map(p => p.z));
  const k = Math.min(580 / (x1 - x0), 420 / (z1 - z0));
  const X = x => 320 + (x - (x0 + x1) / 2) * k, Z = z => 240 + (z - (z0 + z1) / 2) * k;
  g.fillStyle = '#dcead0'; g.fillRect(0, 0, 640, 480);
  g.strokeStyle = '#7b837e'; g.lineCap = g.lineJoin = 'round';
  map.lines.forEach(l => { g.lineWidth = l.kind === 'street' ? 0.8 : l.width / 3; g.beginPath(); l.pts.forEach((p, i) => i ? g.lineTo(X(p.x), Z(p.z)) : g.moveTo(X(p.x), Z(p.z))); g.stroke(); });
  g.textAlign = 'center'; g.textBaseline = 'middle';
  places.forEach(p => {
    const found = store.data.discovered.includes(p.id);
    g.font = '22px sans-serif'; g.fillStyle = '#000'; g.fillText(found ? p.icon : '❔', X(p.x), Z(p.z));
    if (found) { g.font = '800 13px Nunito, sans-serif'; g.fillStyle = '#17372e'; g.fillText(p.name, Math.max(80, Math.min(560, X(p.x))), Z(p.z) + 21); }
  });
  g.font = '900 16px Nunito, sans-serif'; g.fillStyle = '#17372e'; g.fillText('N ↑', 610, 24);
  return c;
}
function landmarks() {
  const list = el('ul', 'landmarks');
  HH.landmarks.forEach(l => {
    const found = store.data.discovered.includes(l.id), li = el('li', found ? '' : 'unknown');
    li.append(el('b', null, found ? `${l.icon} ${l.name}` : '❔ Not discovered yet'));
    if (found) li.append(el('span', 'tamil', l.tamil), el('span', null, l.info));
    list.append(li);
  });
  open('landmarks', el('h2', null, 'Hosur Explorer'),
    el('p', null, `${store.data.discovered.length} of ${HH.landmarks.length} landmarks discovered. Ride past them in Mango Mission.`),
    townMap(), list, el('p', 'note', HH.roads.attribution), button('← Back', 'secondary', levels));
}

/* ───────── Settings and reset ───────── */
function choice(label, value, options, onChange) {
  const row = el('label', 'setting'), sel = el('select');
  options.forEach(([v, t]) => { const o = el('option', null, t); o.value = v; sel.append(o); });
  sel.value = value; sel.addEventListener('change', () => onChange(sel.value));
  row.append(el('span', null, label), sel); return row;
}
function settings() {
  const s = store.data.settings;
  const input = el('input'); Object.assign(input, { type: 'text', maxLength: store.NAME_MAX, value: store.data.profile.name, placeholder: store.DEFAULT_NAME });
  const form = el('form', 'name-form'), save = el('button', 'secondary', 'Save name'); save.type = 'submit';
  const label = el('label', null, 'Your name'); label.append(input);
  form.append(label, save);
  form.addEventListener('submit', e => { e.preventDefault(); store.setName(input.value); input.value = store.data.profile.name; save.textContent = 'Saved ✓'; });
  open('settings', el('h2', null, 'Settings'), form,
    choice('Sound', s.sound ? 'on' : 'off', [['on', 'On'], ['off', 'Off']], v => setSound(v === 'on')),
    choice('Town ambience', s.ambient ? 'on' : 'off', [['on', 'On'], ['off', 'Off']], v => { s.ambient = v === 'on'; audio.setAmbient(s.ambient); store.save(); }),
    choice('Graphics', s.quality, [['auto', 'Automatic'], ['high', 'High'], ['low', 'Low (faster)']], v => { s.quality = v; store.save(); HH.game.applyQuality(); }),
    button('🔄 Reset My Adventure', 'danger', confirmReset),
    button('← Back', 'secondary', levels));
}
function confirmReset() {
  const cancel = button('Keep my progress', 'primary', settings); cancel.dataset.focus = '1';
  open('confirm', el('h2', null, 'Reset your adventure?'),
    el('p', null, 'This permanently deletes your name, completed and unlocked levels, best scores and times, collected items and discovered landmarks. Only Level 1 will be unlocked afterwards.'),
    el('p', 'note', 'To play a level again without losing anything, use Replay on the level screen.'),
    cancel, button('Yes, delete everything', 'danger', () => { HH.game.quit(); store.reset(); HH.game.briefing(1); welcome(); }));
}

/* ───────── Level 2 unlocked ───────── */
function celebrate() {
  const confetti = el('div', 'confetti');
  for (let i = 0; i < 70; i++) {
    const p = el('i');
    p.style.cssText = `left:${(i * 37) % 100}%;background:${['#e0405f', '#f4a62a', '#f7d84a', '#2e7655', '#4aa3d8'][i % 5]};animation-delay:${(i % 14) * 0.12}s;animation-duration:${2.2 + (i % 7) * 0.25}s`;
    confetti.append(p);
  }
  const next = button('Play Level 2', 'primary', () => { close(); HH.game.briefing(2); }); next.dataset.focus = '1';
  open('celebrate', confetti, el('div', 'hero pop', '🎉'), el('h2', null, `Congratulations, ${store.displayName()}!`),
    el('p', null, 'You’ve completed Rose Run!'), el('p', 'unlock', '🥭 New Adventure Unlocked: Mango Mission!'),
    next, button('Replay Level 1', 'secondary', () => { close(); HH.game.briefing(1); }),
    button('Back to Level Selection', 'link', levels));
}

function setSound(on) {
  store.data.settings.sound = on; store.save(); audio.setSound(on);
  $('muteBtn').textContent = on ? '🔊' : '🔇';
}
function escape() {
  if (!screen) { levels(); return; }
  if (screen === 'welcome' && !store.data.profile.welcomed) return;
  if (screen === 'confirm') { settings(); return; }
  close(); HH.game.resume();
}
function init() {
  const s = store.data.settings;
  audio.setAmbient(s.ambient); audio.setSound(s.sound);
  $('muteBtn').textContent = s.sound ? '🔊' : '🔇';
}
return { init, welcome, levels, settings, landmarks, celebrate, escape, setSound, isOpen: () => screen !== null };
})();

// Hearthwood Hamlet — bootstrap: the DOM shell (HUD, build menu, roster,
// event log) around the canvas, the game loop, and the ?shot= staging hook
// the screenshots are taken from.

import { createGame, stepGame, skipToNextDay, seasonOf, answerMerchant, scoreGame } from './sim.js';
import { createUi, tileFromEvent, handleMapClick, handleMapHover, togglePlacing, handleKey } from './input.js';
import { drawGame } from './render.js';
import { stageShot } from './shots.js';
import { BUILDINGS, BUILD_ORDER, JOBS, SEASON_ZH, SHOT_SEED } from './config.js';
import { setJob } from './colonist.js';
import { housingCap, storageCap } from './world.js';
import { setMuted, isMuted, playClick, playPlace, playBuildDone, playNewDay, playBad } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? SHOT_SEED) || SHOT_SEED;
const shotKind = params.get('shot');

const game = createGame(seed);
const ui = createUi();

const canvas = document.getElementById('map');
const ctx = canvas.getContext('2d');

const el = (id) => document.getElementById(id);
const hud = {
  day: el('hud-day'),
  season: el('hud-season'),
  wood: el('res-wood'),
  stone: el('res-stone'),
  food: el('res-food'),
  firewood: el('res-firewood'),
  pop: el('res-pop'),
  speed: el('hud-speed'),
  today: el('hud-today'),
};

// ---- HUD ----

function resourceChip(value, cap) {
  return cap != null ? `${Math.floor(value)} / ${cap}` : `${Math.floor(value)}`;
}

function updateHud() {
  const r = game.world.resources;
  hud.day.textContent = `Day ${game.day}`;
  hud.season.textContent = `${SEASON_ZH[seasonOf(game.day)]} ${seasonOf(game.day)} · Year 1`;
  hud.wood.textContent = resourceChip(r.wood, storageCap(game.world));
  hud.stone.textContent = resourceChip(r.stone, storageCap(game.world));
  hud.food.textContent = resourceChip(r.food, storageCap(game.world));
  hud.firewood.textContent = resourceChip(r.firewood, storageCap(game.world));
  hud.pop.textContent = `${game.colonists.length} / ${housingCap(game.world)}`;
  hud.speed.textContent = game.paused ? 'Paused' : `${game.speed}x`;
  const produced = Object.entries(game.todayProduced ?? {})
    .map(([k, v]) => `+${Math.floor(v)} ${k}`)
    .join('  ');
  hud.today.textContent = produced ? `Yesterday: ${produced}` : 'Settle in, then put your people to work.';
  document.title = `Hearthwood Hamlet — Day ${game.day}`;
}

// ---- Build menu (floats over the map) ----

const buildMenu = el('build-menu');
const buildGrid = el('build-grid');

function costText(cost) {
  return Object.entries(cost)
    .map(([res, n]) => `${n} ${res}`)
    .join(' + ');
}

function renderBuildMenu() {
  buildGrid.innerHTML = '';
  for (const id of BUILD_ORDER) {
    const def = BUILDINGS[id];
    const card = document.createElement('button');
    card.className = 'build-card' + (ui.placing === id ? ' placing' : '');
    card.style.borderTopColor = def.color;
    const affordable = Object.entries(def.cost).every(
      ([res, n]) => (game.world.resources[res] ?? 0) >= n,
    );
    card.disabled = !affordable;
    card.innerHTML =
      `<span class="build-name">${def.zh} ${def.name}</span>` +
      `<span class="build-cost">${costText(def.cost)}</span>` +
      `<span class="build-desc">${def.desc}</span>`;
    card.addEventListener('click', () => {
      if (togglePlacing(game, ui, id)) playClick();
      renderBuildMenu();
      renderHint();
    });
    buildGrid.appendChild(card);
  }
  buildMenu.classList.toggle('open', ui.buildMenuOpen);
}

const hint = el('map-hint');
function renderHint() {
  if (ui.placing) {
    const def = BUILDINGS[ui.placing];
    hint.textContent = `Placing ${def.name} — click a tile. Right-click or Esc to cancel.`;
    hint.classList.add('show');
  } else if (ui.selectedColonist != null) {
    const c = game.colonists.find((cc) => cc.id === ui.selectedColonist);
    hint.textContent = c ? `${c.name} — ${JOBS[c.job].label}. Pick a job in the roster.` : '';
    hint.classList.toggle('show', !!c);
  } else {
    hint.textContent = 'Click a colonist or a building. Press B for the build menu.';
    hint.classList.remove('show');
  }
}

// ---- Roster ----

const roster = el('roster');
let rosterKey = '';

function renderRoster() {
  const key = game.colonists.map((c) => `${c.id}:${c.job}:${c.activity}`).join('|');
  if (key === rosterKey) return;
  rosterKey = key;
  roster.innerHTML = '';
  for (const c of game.colonists) {
    const row = document.createElement('div');
    row.className = 'roster-row' + (ui.selectedColonist === c.id ? ' selected' : '');
    row.innerHTML =
      `<span class="roster-dot" style="background:${c.tunic}"></span>` +
      `<span class="roster-name">${c.name}</span>` +
      `<span class="roster-activity">${c.activity}</span>`;
    const select = document.createElement('select');
    for (const [jobId, jobDef] of Object.entries(JOBS)) {
      const opt = document.createElement('option');
      opt.value = jobId;
      opt.textContent = jobDef.label;
      if (c.job === jobId) opt.selected = true;
      select.appendChild(opt);
    }
    select.addEventListener('change', () => {
      setJob(game.world, c, select.value);
      playClick();
      renderRoster();
      renderHint();
    });
    select.addEventListener('click', (e) => e.stopPropagation());
    row.appendChild(select);
    row.addEventListener('click', () => {
      ui.selectedColonist = c.id;
      ui.selectedBuilding = null;
      renderRoster();
      renderHint();
    });
    roster.appendChild(row);
  }
}

// ---- Event log ----

const logList = el('log');
let logKey = '';

function renderLog() {
  const key = game.world.log.length + '|' + (game.world.log[0] ?? '');
  if (key === logKey) return;
  logKey = key;
  logList.innerHTML = '';
  for (const line of game.world.log.slice(0, 12)) {
    const li = document.createElement('li');
    li.textContent = line;
    logList.appendChild(li);
  }
}

// ---- Merchant ----

const merchantBox = el('merchant');
function renderMerchant() {
  const m = game.merchant;
  if (!m) {
    merchantBox.classList.remove('show');
    merchantBox.innerHTML = '';
    return;
  }
  merchantBox.classList.add('show');
  merchantBox.innerHTML =
    `<strong>A merchant passes through</strong><br>` +
    `Offers <b>18 food</b> for <b>12 wood</b>. ` +
    `Leaves in ${m.daysLeft} day${m.daysLeft === 1 ? '' : 's'}.<br>`;
  const yes = document.createElement('button');
  yes.textContent = 'Trade';
  yes.addEventListener('click', () => {
    answerMerchant(game, true);
    playPlace();
    renderMerchant();
    renderLog();
  });
  const no = document.createElement('button');
  no.textContent = 'Decline';
  no.addEventListener('click', () => {
    answerMerchant(game, false);
    playClick();
    renderMerchant();
    renderLog();
  });
  merchantBox.appendChild(yes);
  merchantBox.appendChild(no);
}

// ---- End overlay ----

const overlay = el('end-overlay');
function renderEnd() {
  if (!game.over && !game.won) {
    overlay.classList.remove('show');
    return;
  }
  overlay.classList.add('show');
  el('end-title').textContent = game.over ? 'Hearthwood falls silent' : 'One full year!';
  el('end-text').textContent = game.over
    ? `The last colonist left on day ${game.day}. The hamlet stands empty.`
    : `Your hamlet survived all four seasons. Final score: ${scoreGame(game)}.`;
  el('end-score').textContent = `Score ${scoreGame(game)} · ${game.colonists.length} colonists · ${game.world.buildings.length} buildings`;
}

// ---- Controls ----

el('btn-pause').addEventListener('click', () => {
  game.paused = !game.paused;
  playClick();
  updateHud();
});
el('btn-speed1').addEventListener('click', () => { game.speed = 1; game.paused = false; playClick(); updateHud(); });
el('btn-speed3').addEventListener('click', () => { game.speed = 3; game.paused = false; playClick(); updateHud(); });
el('btn-nextday').addEventListener('click', () => {
  const before = game.day;
  skipToNextDay(game);
  if (game.day !== before) playNewDay();
  updateHud();
});
el('btn-build').addEventListener('click', () => {
  ui.buildMenuOpen = !ui.buildMenuOpen;
  if (!ui.buildMenuOpen) ui.placing = null;
  playClick();
  renderBuildMenu();
  renderHint();
});
el('btn-mute').addEventListener('click', (e) => {
  setMuted(!isMuted());
  e.target.textContent = isMuted() ? 'Sound: off' : 'Sound: on';
});
el('btn-restart').addEventListener('click', () => location.reload());

canvas.addEventListener('click', (e) => {
  const t = tileFromEvent(canvas, e);
  const result = handleMapClick(game, ui, t.x, t.y, () => {
    renderBuildMenu();
    renderHint();
    renderRoster();
  });
  if (result.placed) playBuildDone();
  else if (result.why) playBad();
  else playClick();
});
canvas.addEventListener('mousemove', (e) => {
  const t = tileFromEvent(canvas, e);
  handleMapHover(game, ui, t.x, t.y);
});
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  ui.placing = null;
  renderBuildMenu();
  renderHint();
});
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT')) return;
  if (handleKey(game, ui, e.key, { skipDay: () => skipToNextDay(game) })) {
    e.preventDefault();
    renderBuildMenu();
    renderHint();
    updateHud();
  }
});

// ---- Main loop ----

let last = performance.now();
let lastDay = game.day;
let frames = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  stepGame(game, dt);
  if (game.day !== lastDay) {
    lastDay = game.day;
    playNewDay();
  }
  drawGame(ctx, game, ui);
  updateHud();
  renderRoster();
  renderLog();
  renderMerchant();
  renderEnd();
  frames++;
  requestAnimationFrame(frame);
}

// ---- Start ----

let shotInfo = null;
if (shotKind) {
  shotInfo = stageShot(game, ui, shotKind);
  document.body.classList.add('shot');
  const tag = el('shot-tag');
  if (tag && shotInfo) {
    tag.textContent = `shot: ${shotInfo.kind} — ${shotInfo.note}`;
    tag.classList.add('show');
  }
}

renderBuildMenu();
renderHint();
updateHud();
requestAnimationFrame(frame);

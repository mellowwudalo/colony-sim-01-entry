// Colonists: named people with a job, a home and a place on the map.
// A colonist walks where their work is, works there while the day runs,
// and walks home at dusk. Movement is simple waypoint walking at a fixed
// speed; the simulation, not the renderer, owns positions.

import { TILE, MAP_W, MAP_H, COLONIST_NAMES, JOBS } from './config.js';
import { pick } from './rng.js';

const TUNIC_COLORS = [
  '#c65b4e', '#4e7dc6', '#5da85d', '#c9a227',
  '#8f6fc6', '#4ea8a8', '#d07f3e', '#7d9b4e',
];

let nextId = 1;

// Start the id counter over for a new game, so two games from the same
// seed deal the same colonists, the same colours and the same ids.
export function resetColonistIds() {
  nextId = 1;
}

export function createColonist(name, x, y, job = 'hauler') {
  return {
    id: nextId++,
    name,
    // Tile position, kept as floats so walking is smooth.
    x,
    y,
    // Where the colonist is heading, in tile coordinates, or null.
    targetX: null,
    targetY: null,
    job,
    // 0..1: how far through today's work shift the colonist is.
    workDone: 0,
    // What the colonist is doing right now, for the renderer and the log.
    activity: 'idle',
    // Days in a row with no food (starvation counter).
    hungryDays: 0,
    // Days in a row freezing in winter without firewood.
    coldDays: 0,
    speed: 3.2,
    tunic: TUNIC_COLORS[(nextId - 1) % TUNIC_COLORS.length],
    // Walk-cycle phase, advanced while moving.
    walkPhase: 0,
    // Which building (by id) employs this colonist, or null.
    workplace: null,
  };
}

export function createStartingColonists(world, rng) {
  const names = [...COLONIST_NAMES];
  const jobs = ['lumberjack', 'lumberjack', 'farmer', 'farmer', 'miner', 'builder', 'hauler', 'hauler'];
  const colonists = [];
  for (let i = 0; i < 8; i++) {
    const name = names.splice(Math.floor(rng() * names.length), 1)[0];
    const c = createColonist(
      name,
      world.plaza.x + (i % 4) - 1.5,
      world.plaza.y + Math.floor(i / 4) - 0.5,
      jobs[i],
    );
    colonists.push(c);
  }
  return colonists;
}

export function createNewcomer(world, rng, usedNames) {
  const pool = COLONIST_NAMES.filter((n) => !usedNames.has(n));
  const name = pool.length > 0 ? pick(rng, pool) : `Traveller ${Math.floor(rng() * 90) + 10}`;
  const c = createColonist(name, 0.5, Math.floor(rng() * MAP_H), 'hauler');
  c.activity = 'arriving';
  return c;
}

// The tile a colonist reports to for their job: their workplace, or the
// plaza when they have no workplace yet.
export function workTile(world, colonist) {
  if (colonist.workplace != null) {
    const b = world.buildings.find((bb) => bb.id === colonist.workplace);
    if (b) return { x: b.x, y: b.y };
  }
  return { x: world.plaza.x, y: world.plaza.y };
}

export function setJob(world, colonist, job) {
  const def = JOBS[job];
  if (!def) return false;
  // Leave the old workplace's roster first.
  if (colonist.workplace != null) {
    const old = world.buildings.find((b) => b.id === colonist.workplace);
    if (old) old.workers = old.workers.filter((id) => id !== colonist.id);
    colonist.workplace = null;
  }
  colonist.job = job;
  colonist.workDone = 0;
  return true;
}

// Assign a colonist to a finished building of their job's type. Returns
// false when the building is full or of the wrong type.
export function assignToBuilding(world, colonist, building, workerCap) {
  const def = JOBS[colonist.job];
  if (!def || !def.building) return false;
  if (building.type !== def.building) return false;
  if (building.progress < 1) return false;
  if (building.workers.length >= workerCap) return false;
  if (colonist.workplace != null) {
    const old = world.buildings.find((b) => b.id === colonist.workplace);
    if (old) old.workers = old.workers.filter((id) => id !== colonist.id);
  }
  building.workers.push(colonist.id);
  colonist.workplace = building.id;
  return true;
}

export function moveToward(colonist, tx, ty, dt) {
  const dx = tx - colonist.x;
  const dy = ty - colonist.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.05) {
    colonist.x = tx;
    colonist.y = ty;
    return true;
  }
  const step = Math.min(dist, colonist.speed * dt);
  colonist.x += (dx / dist) * step;
  colonist.y += (dy / dist) * step;
  colonist.walkPhase += dt * 9;
  return false;
}

// One simulation step for a single colonist. `phase` is 'work' while the
// sun is up and 'home' after dusk; `workSeconds` is how long the work
// phase has run today, so production accrues evenly across the day.
export function stepColonist(world, colonist, dt, phase) {
  if (phase === 'work') {
    // Builders walk to the nearest unfinished building; everyone else
    // reports to their workplace (or the plaza when they have none).
    let wt = workTile(world, colonist);
    if (colonist.job === 'builder') {
      let nearest = null;
      let nearestDist = Infinity;
      for (const b of world.buildings) {
        if (b.progress >= 1) continue;
        const d = Math.hypot(b.x + 0.5 - colonist.x, b.y + 0.5 - colonist.y);
        if (d < nearestDist) {
          nearest = b;
          nearestDist = d;
        }
      }
      if (nearest) wt = { x: nearest.x, y: nearest.y };
    }
    const arrived = moveToward(colonist, wt.x + 0.5, wt.y + 0.5, dt);
    if (arrived) {
      // A colonist whose job needs a building but who has no workplace
      // waits idle in the plaza — they do not produce, and they say so.
      const def = JOBS[colonist.job];
      if (def && def.building && colonist.workplace == null) {
        colonist.activity = 'idle';
      } else {
        colonist.activity = colonist.job === 'hauler' ? 'hauling' : 'working';
        colonist.workDone = Math.min(1, colonist.workDone + dt / 8);
      }
    } else {
      colonist.activity = 'walking';
    }
  } else {
    // Dusk: walk home to the plaza (the camp) and rest.
    const arrived = moveToward(colonist, world.plaza.x + 0.5, world.plaza.y + 0.5, dt);
    colonist.activity = arrived ? 'resting' : 'walking';
    if (arrived) colonist.workDone = 0;
  }
}

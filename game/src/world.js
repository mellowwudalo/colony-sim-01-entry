// The settlement's map: terrain, plots, buildings and the resource stock.
// Nothing here knows about the screen; it only holds state and answers
// questions about it (is this tile buildable, what does this building hold).

import { MAP_W, MAP_H, BUILDINGS, BASE_STORAGE, STOREHOUSE_BONUS } from './config.js';
import { makeRng } from './rng.js';

// Terrain kinds. A plot is one tile; buildings sit on plots.
export const TERRAIN = {
  GRASS: 'grass',
  FOREST: 'forest',
  ROCK: 'rock',
  MEADOW: 'meadow',
  POND: 'pond',
  PATH: 'path',
};

export function createWorld(seed) {
  const rng = makeRng(seed);
  const tiles = [];
  for (let y = 0; y < MAP_H; y++) {
    const row = [];
    for (let x = 0; x < MAP_W; x++) {
      row.push(TERRAIN.GRASS);
    }
    tiles.push(row);
  }

  // Scatter forest in the west and north, rock in the east, meadow in the
  // south — three resource belts the player must settle between.
  const scatter = (kind, count, x0, x1, y0, y1) => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard++ < count * 40) {
      const x = x0 + Math.floor(rng() * (x1 - x0));
      const y = y0 + Math.floor(rng() * (y1 - y0));
      if (tiles[y][x] === TERRAIN.GRASS) {
        tiles[y][x] = kind;
        placed++;
      }
    }
  };
  scatter(TERRAIN.FOREST, 46, 0, 9, 0, MAP_H);
  scatter(TERRAIN.FOREST, 14, 9, 18, 0, 5);
  scatter(TERRAIN.ROCK, 18, 18, MAP_W, 2, 14);
  scatter(TERRAIN.MEADOW, 34, 4, 22, 11, MAP_H);

  // One pond in the south-east, 2x2, for the map to have water.
  tiles[14][21] = TERRAIN.POND;
  tiles[14][22] = TERRAIN.POND;
  tiles[15][21] = TERRAIN.POND;
  tiles[15][22] = TERRAIN.POND;

  // The hamlet's dirt square in the middle: where the first buildings go.
  const plaza = { x: 11, y: 8 };
  for (let y = 7; y <= 9; y++) {
    for (let x = 10; x <= 13; x++) {
      if (tiles[y][x] !== TERRAIN.POND) tiles[y][x] = TERRAIN.PATH;
    }
  }

  return {
    seed,
    tiles,
    plaza,
    // buildings: { id, type, x, y, progress (0..1, 1 = finished), workers: [colonistId] }
    buildings: [],
    nextBuildingId: 1,
    resources: { wood: 30, stone: 12, food: 60, firewood: 10 },
    log: [],
  };
}

export function terrainAt(world, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return null;
  return world.tiles[y][x];
}

export function buildingAt(world, x, y) {
  return world.buildings.find((b) => b.x === x && b.y === y) ?? null;
}

// A building of this type needs matching terrain within 2 tiles.
export function nearbyTerrain(world, x, y, kind, radius = 2) {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (terrainAt(world, x + dx, y + dy) === kind) return true;
    }
  }
  return false;
}

export function canPlace(world, type, x, y) {
  const def = BUILDINGS[type];
  if (!def) return { ok: false, why: 'unknown building' };
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return { ok: false, why: 'outside the map' };
  const t = terrainAt(world, x, y);
  if (t === TERRAIN.POND) return { ok: false, why: 'too wet to build on' };
  if (buildingAt(world, x, y)) return { ok: false, why: 'a building already stands here' };
  if (def.needs === 'forest' && !nearbyTerrain(world, x, y, TERRAIN.FOREST)) {
    return { ok: false, why: 'needs forest nearby' };
  }
  if (def.needs === 'meadow' && !nearbyTerrain(world, x, y, TERRAIN.MEADOW)) {
    return { ok: false, why: 'needs meadow nearby' };
  }
  if (def.needs === 'rock' && !nearbyTerrain(world, x, y, TERRAIN.ROCK)) {
    return { ok: false, why: 'needs rock nearby' };
  }
  for (const [res, amount] of Object.entries(def.cost)) {
    if ((world.resources[res] ?? 0) < amount) {
      return { ok: false, why: `needs ${amount} ${res}` };
    }
  }
  return { ok: true };
}

export function placeBuilding(world, type, x, y) {
  const check = canPlace(world, type, x, y);
  if (!check.ok) return check;
  const def = BUILDINGS[type];
  for (const [res, amount] of Object.entries(def.cost)) {
    world.resources[res] -= amount;
  }
  const building = {
    id: world.nextBuildingId++,
    type,
    x,
    y,
    progress: 0,
    workers: [],
  };
  world.buildings.push(building);
  return { ok: true, building };
}

export function storageCap(world) {
  const stores = world.buildings.filter(
    (b) => b.type === 'storehouse' && b.progress >= 1,
  ).length;
  return BASE_STORAGE + stores * STOREHOUSE_BONUS;
}

export function housingCap(world) {
  const houses = world.buildings.filter(
    (b) => b.type === 'house' && b.progress >= 1,
  ).length;
  // The starting camp shelters 8; every finished house adds 4 beds.
  return 8 + houses * 4;
}

export function addResource(world, res, amount) {
  const cap = storageCap(world);
  world.resources[res] = Math.max(0, Math.min(cap, (world.resources[res] ?? 0) + amount));
}

export function logEvent(world, text) {
  world.log.unshift(text);
  if (world.log.length > 40) world.log.length = 40;
}

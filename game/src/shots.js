// Screenshot staging: ?shot=colony|harvest|winter builds one frozen,
// repeatable scene from the game's own simulation. Nothing is hand-placed:
// buildings are placed through the real placement rules, days pass through
// the real day tick, and colonists walk to their jobs. Staging only chooses
// the seed, the buildings to raise, and the moment to stop the clock.

import { DAY_SECONDS, BUILDINGS } from './config.js';
import { canPlace, placeBuilding } from './world.js';
import { stepGame, seasonOf } from './sim.js';
import { MAP_W, MAP_H } from './config.js';

// Run whole days through the real simulation.
function runDays(game, days) {
  for (let i = 0; i < days; i++) {
    stepGame(game, DAY_SECONDS);
  }
}

// Run part of a day so the sun is where the shot wants it.
function runPartDay(game, seconds) {
  stepGame(game, seconds);
}

// Find the first tile where this building type can legally go, scanning
// in a fixed order so the result is the same for the same seed.
function findPlot(game, type) {
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (canPlace(game.world, type, x, y).ok) return { x, y };
    }
  }
  return null;
}

// Raise a building if the rules allow it; returns true when it stands.
function raise(game, type) {
  const plot = findPlot(game, type);
  if (!plot) return false;
  const placed = placeBuilding(game.world, type, plot.x, plot.y);
  return placed.ok;
}

// Keep running days until the settlement can afford this building, then
// raise it. Caps the wait so staging always ends.
function raiseWhenAffordable(game, type, maxWaitDays = 12) {
  for (let i = 0; i < maxWaitDays; i++) {
    if (raise(game, type)) return true;
    runDays(game, 1);
  }
  return raise(game, type);
}

function finishConstruction(game) {
  // Builders need days on site; run days until every building is done.
  for (let i = 0; i < 10; i++) {
    if (game.world.buildings.every((b) => b.progress >= 1)) return;
    runDays(game, 1);
  }
}

function openBuildMenuForShot(game, ui, placingType) {
  ui.buildMenuOpen = true;
  ui.placing = placingType;
  ui.hoverTile = { x: 12, y: 10 };
  const check = canPlace(game.world, placingType, 12, 10);
  ui.placingOk = check.ok;
  ui.placingWhy = check.ok ? '' : check.why;
}

export function stageShot(game, ui, kind) {
  // A fresh, deterministic game: same seed, same shots, every run.
  // Staging runs the simulation, so it starts unpaused and freezes at
  // the end; the screenshot is then one still frame.
  game.paused = false;

  if (kind === 'colony') {
    // Day 6, spring morning: a lumber camp and a farm stand, a house is
    // going up, the build menu is open over the map, and a lumberjack is
    // at work where the player can see them.
    raise(game, 'lumber');
    raise(game, 'farm');
    runDays(game, 5);
    finishConstruction(game);
    raise(game, 'house');
    runPartDay(game, DAY_SECONDS * 0.45);
    const lumberjack = game.colonists.find((c) => c.job === 'lumberjack');
    if (lumberjack) ui.selectedColonist = lumberjack.id;
    openBuildMenuForShot(game, ui, 'house');
    game.paused = true;
    return { kind, note: `day ${game.day}, ${seasonOf(game.day)}, build menu open` };
  }

  if (kind === 'harvest') {
    // Autumn, day 24: the hamlet has grown — quarry, workshop and
    // storehouse join the lumber camp and farms, and the fields are full
    // for the harvest.
    raise(game, 'lumber');
    raise(game, 'farm');
    runDays(game, 5);
    finishConstruction(game);
    raiseWhenAffordable(game, 'house');
    raiseWhenAffordable(game, 'farm');
    raiseWhenAffordable(game, 'quarry');
    raiseWhenAffordable(game, 'workshop');
    raiseWhenAffordable(game, 'storehouse');
    finishConstruction(game);
    // Run on to the autumn harvest.
    while (game.day < 24 && !game.over) runDays(game, 1);
    runPartDay(game, DAY_SECONDS * 0.5);
    const farmer = game.colonists.find((c) => c.job === 'farmer');
    if (farmer) ui.selectedColonist = farmer.id;
    game.paused = true;
    return { kind, note: `day ${game.day}, ${seasonOf(game.day)}, hamlet grown` };
  }

  if (kind === 'winter') {
    // Winter, day 33, dusk: snow on the roofs, the light low, firewood
    // short, and the log full of the season's warnings.
    raise(game, 'lumber');
    raise(game, 'farm');
    runDays(game, 5);
    finishConstruction(game);
    raiseWhenAffordable(game, 'house');
    raiseWhenAffordable(game, 'quarry');
    raiseWhenAffordable(game, 'workshop');
    finishConstruction(game);
    while (game.day < 32 && !game.over) runDays(game, 1);
    runPartDay(game, DAY_SECONDS * 0.85);
    const miner = game.colonists.find((c) => c.job === 'miner');
    if (miner) ui.selectedColonist = miner.id;
    game.paused = true;
    return { kind, note: `day ${game.day}, ${seasonOf(game.day)}, dusk in the snow` };
  }

  game.paused = true;
  return { kind, note: 'unknown shot, staged as menu' };
}

// Input: mouse clicks on the map (select a colonist or a building, place
// a building from the build menu) and the keyboard shortcuts. The UI state
// lives in one object the renderer reads, so the canvas and the DOM panels
// never disagree about what is selected.

import { TILE } from './config.js';
import { canPlace, placeBuilding, buildingAt, logEvent } from './world.js';
import { assignToBuilding } from './colonist.js';
import { BUILDINGS } from './config.js';

// Everything the renderer and the panels need to know about the player's
// current interaction.
export function createUi() {
  return {
    placing: null, // building type being placed, or null
    placingOk: false,
    placingWhy: '',
    hoverTile: null,
    selectedColonist: null,
    selectedBuilding: null,
    buildMenuOpen: false,
  };
}

export function tileFromEvent(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((event.clientX - rect.left) / rect.width) * canvas.width / TILE);
  const y = Math.floor(((event.clientY - rect.top) / rect.height) * canvas.height / TILE);
  return { x, y };
}

function nearestColonist(game, x, y) {
  let best = null;
  let bestDist = 0.9;
  for (const c of game.colonists) {
    const d = Math.hypot(c.x - (x + 0.5), c.y - (y + 0.5));
    if (d < bestDist) {
      best = c;
      bestDist = d;
    }
  }
  return best;
}

export function handleMapClick(game, ui, x, y, onUpdate) {
  // Placing a building: the click is a placement attempt.
  if (ui.placing) {
    const check = canPlace(game.world, ui.placing, x, y);
    if (check.ok) {
      const placed = placeBuilding(game.world, ui.placing, x, y);
      logEvent(game.world, `Day ${game.day}: a ${BUILDINGS[ui.placing].name} rises on the map.`);
      ui.placing = null;
      ui.placingOk = false;
      ui.placingWhy = '';
      if (onUpdate) onUpdate();
      return { placed: placed.building };
    }
    ui.placingWhy = check.why;
    if (onUpdate) onUpdate();
    return { placed: null, why: check.why };
  }

  // Otherwise the click selects: a colonist first, then a building.
  const colonist = nearestColonist(game, x, y);
  if (colonist) {
    ui.selectedColonist = colonist.id;
    ui.selectedBuilding = null;
    if (onUpdate) onUpdate();
    return { selectedColonist: colonist };
  }
  const building = buildingAt(game.world, x, y);
  if (building) {
    ui.selectedBuilding = building.id;
    ui.selectedColonist = null;
    if (onUpdate) onUpdate();
    return { selectedBuilding: building };
  }
  ui.selectedColonist = null;
  ui.selectedBuilding = null;
  if (onUpdate) onUpdate();
  return {};
}

// Clicking a building in the build menu starts placement; clicking it
// again cancels. Returns whether placement is now active.
export function togglePlacing(game, ui, type) {
  if (ui.placing === type) {
    ui.placing = null;
    ui.placingOk = false;
    ui.placingWhy = '';
    return false;
  }
  ui.placing = type;
  ui.buildMenuOpen = true;
  return true;
}

// While placing, keep the ghost's validity up to date under the mouse.
export function handleMapHover(game, ui, x, y) {
  ui.hoverTile = { x, y };
  if (ui.placing) {
    const check = canPlace(game.world, ui.placing, x, y);
    ui.placingOk = check.ok;
    ui.placingWhy = check.ok ? '' : check.why;
  }
}

// Assign the selected colonist to the selected building (when their job
// matches it). Used by the roster panel's "Send to work" button.
export function sendSelectedToWork(game, ui) {
  const colonist = game.colonists.find((c) => c.id === ui.selectedColonist);
  const building = game.world.buildings.find((b) => b.id === ui.selectedBuilding);
  if (!colonist || !building) return false;
  return assignToBuilding(game.world, colonist, building, BUILDINGS[building.type].workers);
}

export function handleKey(game, ui, key, actions) {
  if (key === ' ') {
    game.paused = !game.paused;
    return true;
  }
  if (key === '1') { game.speed = 1; game.paused = false; return true; }
  if (key === '2') { game.speed = 3; game.paused = false; return true; }
  if (key.toLowerCase() === 'n') {
    if (actions.skipDay) actions.skipDay();
    return true;
  }
  if (key.toLowerCase() === 'b') {
    ui.buildMenuOpen = !ui.buildMenuOpen;
    if (!ui.buildMenuOpen) {
      ui.placing = null;
    }
    return true;
  }
  if (key === 'Escape') {
    ui.placing = null;
    ui.selectedColonist = null;
    ui.selectedBuilding = null;
    return true;
  }
  return false;
}

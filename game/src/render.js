// Canvas rendering: the top-down map, its buildings and its people.
// Everything is drawn with plain canvas shapes — no images, no fonts
// loaded from anywhere — so the game has nothing to fetch.

import { TILE, MAP_W, MAP_H, BUILDINGS, SEASON_ZH, DAYS_PER_SEASON, DAY_SECONDS } from './config.js';
import { tileJitter } from './rng.js';
import { terrainAt, buildingAt } from './world.js';
import { seasonOf, dayPhase } from './sim.js';

const TILE_COLORS = {
  grass: ['#7fae5a', '#77a654', '#84b25f'],
  forest: ['#5d8a44', '#568040', '#63904a'],
  rock: ['#9a9a92', '#93938b', '#a2a29a'],
  meadow: ['#a8b45e', '#a2ae58', '#aeba64'],
  pond: ['#5b8fc4', '#5488bd', '#6298cc'],
  path: ['#b59a6a', '#af9464', '#bb9f70'],
};

export function drawGame(ctx, game, ui) {
  const { world } = game;
  const season = seasonOf(game.day);
  drawTiles(ctx, world, season);
  drawBuildings(ctx, world, game, ui, season);
  drawColonists(ctx, game, ui);
  drawPlacementGhost(ctx, game, ui);
  drawDaylight(ctx, game, season);
  if (season === 'Winter') drawSnow(ctx, game);
}

function drawTiles(ctx, world, season) {
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const t = world.tiles[y][x];
      const j = tileJitter(x, y);
      const shades = TILE_COLORS[t];
      ctx.fillStyle = shades[Math.floor(j * shades.length)];
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
      drawTileDecor(ctx, t, x, y, j, season);
    }
  }
}

function drawTileDecor(ctx, t, x, y, j, season) {
  const px = x * TILE;
  const py = y * TILE;
  if (t === 'forest') {
    // Two little pines per forest tile.
    for (let i = 0; i < 2; i++) {
      const ox = px + 8 + i * 18 + j * 4;
      const oy = py + 12 + (i % 2) * 12;
      ctx.fillStyle = season === 'Winter' ? '#3f6b34' : '#2f5d2a';
      ctx.beginPath();
      ctx.moveTo(ox, oy - 11);
      ctx.lineTo(ox - 8, oy + 6);
      ctx.lineTo(ox + 8, oy + 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(ox - 1.5, oy + 6, 3, 5);
      if (season === 'Winter') {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.moveTo(ox, oy - 11);
        ctx.lineTo(ox - 4, oy - 3);
        ctx.lineTo(ox + 4, oy - 3);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (t === 'rock') {
    ctx.fillStyle = '#6f6f78';
    ctx.beginPath();
    ctx.ellipse(px + 12 + j * 12, py + 20, 9, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#85858f';
    ctx.beginPath();
    ctx.ellipse(px + 24, py + 14, 6, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (t === 'meadow') {
    // Wildflowers: three dots.
    const colors = ['#e8e06a', '#e89a6a', '#d86a9a'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = colors[(i + Math.floor(j * 3)) % 3];
      ctx.beginPath();
      ctx.arc(px + 8 + i * 11, py + 12 + ((i * 7 + Math.floor(j * 9)) % 18), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (t === 'pond') {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(px + 12 + j * 10, py + 14, 9, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(px + 22, py + 26, 7, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (t === 'grass') {
    // A few grass blades.
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.beginPath();
    ctx.moveTo(px + 8 + j * 20, py + 10);
    ctx.lineTo(px + 10 + j * 20, py + 16);
    ctx.moveTo(px + 26, py + 24 + j * 8);
    ctx.lineTo(px + 28, py + 30 + j * 8);
    ctx.stroke();
  }
  // Winter dusts every tile with a little snow.
  if (season === 'Winter' && t !== 'pond') {
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(px, py, TILE, TILE);
  }
}

function drawBuildings(ctx, world, game, ui, season) {
  for (const b of world.buildings) {
    const def = BUILDINGS[b.type];
    const px = b.x * TILE;
    const py = b.y * TILE;
    const cx = px + TILE / 2;
    const cy = py + TILE / 2;
    // Plot outline.
    ctx.fillStyle = '#3d2f1d';
    ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.fillStyle = '#cbb37e';
    ctx.fillRect(px + 4, py + 4, TILE - 8, TILE - 8);
    if (b.progress < 1) {
      // Under construction: scaffolding and a progress bar.
      ctx.strokeStyle = '#8a6b3d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px + 8, py + 30);
      ctx.lineTo(px + 20, py + 10);
      ctx.lineTo(px + 32, py + 30);
      ctx.stroke();
      ctx.fillStyle = '#333';
      ctx.fillRect(px + 6, py + 32, TILE - 12, 5);
      ctx.fillStyle = '#e8c85a';
      ctx.fillRect(px + 6, py + 32, (TILE - 12) * b.progress, 5);
      continue;
    }
    drawBuildingShape(ctx, b.type, cx, cy, season);
    // Workers' count badge.
    if (b.workers.length > 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.arc(px + TILE - 8, py + 8, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(b.workers.length), px + TILE - 8, py + 8.5);
    }
    // Selected building gets a ring.
    if (ui.selectedBuilding === b.id) {
      ctx.strokeStyle = '#ffd94a';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(px + 1, py + 1, TILE - 2, TILE - 2);
    }
    void def;
  }
}

function drawBuildingShape(ctx, type, cx, cy, season) {
  if (type === 'house') {
    // A cottage: warm walls, a red roof, a door, a chimney.
    ctx.fillStyle = '#e8d9b0';
    ctx.fillRect(cx - 12, cy - 4, 24, 14);
    ctx.fillStyle = '#a8584a';
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy - 4);
    ctx.lineTo(cx, cy - 16);
    ctx.lineTo(cx + 14, cy - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(cx - 3, cy + 1, 6, 9);
    ctx.fillStyle = '#8a8a8a';
    ctx.fillRect(cx + 8, cy - 14, 4, 8);
    ctx.fillStyle = '#ffd94a';
    ctx.fillRect(cx - 9, cy - 1, 4, 4);
  } else if (type === 'lumber') {
    // Log pile and a sawbuck.
    ctx.fillStyle = '#8a6b3d';
    ctx.beginPath();
    ctx.arc(cx - 6, cy + 6, 5, 0, Math.PI * 2);
    ctx.arc(cx + 5, cy + 6, 5, 0, Math.PI * 2);
    ctx.arc(cx, cy - 1, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d9b380';
    ctx.beginPath();
    ctx.arc(cx - 6, cy + 6, 3.4, 0, Math.PI * 2);
    ctx.arc(cx + 5, cy + 6, 3.4, 0, Math.PI * 2);
    ctx.arc(cx, cy - 1, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5d4a2f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy - 12);
    ctx.lineTo(cx + 12, cy - 12);
    ctx.stroke();
  } else if (type === 'farm') {
    // Furrowed field with crop rows.
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(cx - 13, cy - 10, 26, 22);
    ctx.strokeStyle = '#5d4426';
    ctx.lineWidth = 1.5;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(cx - 13, cy + i * 7);
      ctx.lineTo(cx + 13, cy + i * 7);
      ctx.stroke();
    }
    const crop = season === 'Winter' ? '#c9c9c9' : season === 'Autumn' ? '#d8a83e' : '#5da85d';
    ctx.fillStyle = crop;
    for (let i = 0; i < 9; i++) {
      const gx = cx - 11 + (i % 3) * 11;
      const gy = cy - 7 + Math.floor(i / 3) * 7;
      ctx.beginPath();
      ctx.arc(gx, gy, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === 'quarry') {
    // Cut stone blocks and a pick.
    ctx.fillStyle = '#b9b9c0';
    ctx.fillRect(cx - 12, cy - 2, 10, 10);
    ctx.fillRect(cx - 1, cy - 8, 10, 10);
    ctx.fillStyle = '#8f8f98';
    ctx.fillRect(cx - 12, cy + 8, 12, 5);
    ctx.fillRect(cx + 2, cy + 2, 10, 6);
    ctx.strokeStyle = '#5d4a2f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy - 14);
    ctx.lineTo(cx + 8, cy - 14);
    ctx.stroke();
  } else if (type === 'workshop') {
    // A workbench with an anvil and a saw.
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(cx - 13, cy - 2, 26, 6);
    ctx.fillStyle = '#5d4426';
    ctx.fillRect(cx - 11, cy + 4, 3, 8);
    ctx.fillRect(cx + 8, cy + 4, 3, 8);
    ctx.fillStyle = '#3d3d46';
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 12);
    ctx.lineTo(cx + 8, cy - 12);
    ctx.lineTo(cx + 5, cy - 6);
    ctx.lineTo(cx - 5, cy - 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c9c9c9';
    ctx.fillRect(cx - 2, cy - 16, 4, 4);
  } else if (type === 'storehouse') {
    // A big crate with a roof.
    ctx.fillStyle = '#6e5a3a';
    ctx.fillRect(cx - 12, cy - 6, 24, 18);
    ctx.strokeStyle = '#4a3a22';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 12, cy - 6, 24, 18);
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy - 6);
    ctx.lineTo(cx + 12, cy + 12);
    ctx.moveTo(cx + 12, cy - 6);
    ctx.lineTo(cx - 12, cy + 12);
    ctx.stroke();
    ctx.fillStyle = '#8a6b3d';
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy - 6);
    ctx.lineTo(cx, cy - 16);
    ctx.lineTo(cx + 14, cy - 6);
    ctx.closePath();
    ctx.fill();
  }
}

function drawColonists(ctx, game, ui) {
  for (const c of game.colonists) {
    const px = c.x * TILE;
    const py = c.y * TILE;
    const bob = c.activity === 'walking' ? Math.sin(c.walkPhase) * 2 : 0;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(px, py + 10, 7, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: a tunic circle with a head.
    ctx.fillStyle = c.tunic;
    ctx.beginPath();
    ctx.arc(px, py + 4 - bob, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8c9a0';
    ctx.beginPath();
    ctx.arc(px, py - 5 - bob, 5, 0, Math.PI * 2);
    ctx.fill();
    // A work tool in hand while working.
    if (c.activity === 'working') {
      const swing = Math.sin(c.walkPhase * 1.4) * 0.5;
      ctx.strokeStyle = '#5d4a2f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px + 7, py + 2 - bob);
      ctx.lineTo(px + 12, py - 6 - bob + swing * 6);
      ctx.stroke();
      if (c.job === 'lumberjack' || c.job === 'miner') {
        ctx.fillStyle = '#b9b9c0';
        ctx.fillRect(px + 10, py - 10 - bob + swing * 6, 4, 4);
      }
    }
    // Hunger / cold markers.
    if (c.hungryDays > 0 || c.coldDays > 0) {
      ctx.fillStyle = c.hungryDays > 0 ? '#e84a3a' : '#5b8fc4';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(c.hungryDays > 0 ? '!' : '*', px, py - 12 - bob);
    }
    // Name label.
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.strokeText(c.name, px, py - 12 - bob);
    ctx.fillStyle = '#fff';
    ctx.fillText(c.name, px, py - 12 - bob);
    // Job label under the name when selected.
    if (ui.selectedColonist === c.id) {
      ctx.strokeStyle = '#ffd94a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py + 1, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = '10px sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.strokeText(c.job, px, py + 26);
      ctx.fillStyle = '#ffd94a';
      ctx.fillText(c.job, px, py + 26);
    }
  }
}

function drawPlacementGhost(ctx, game, ui) {
  if (!ui.placing || ui.hoverTile == null) return;
  const { x, y } = ui.hoverTile;
  const ok = ui.placingOk;
  ctx.fillStyle = ok ? 'rgba(93,168,93,0.45)' : 'rgba(232,74,58,0.45)';
  ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
  ctx.strokeStyle = ok ? '#5da85d' : '#e84a3a';
  ctx.lineWidth = 2;
  ctx.strokeRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
  if (ui.placingWhy) {
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    const label = ui.placingWhy;
    const tx = Math.min(x * TILE, MAP_W * TILE - ctx.measureText(label).width - 8);
    ctx.strokeText(label, tx, y * TILE + TILE + 4);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, tx, y * TILE + TILE + 4);
  }
}

function drawDaylight(ctx, game, season) {
  // Dusk darkens the map; night (the last slice of the day) darkens more.
  const t = game.dayTime / DAY_SECONDS;
  let alpha = 0;
  if (t > 0.8) alpha = (t - 0.8) / 0.2 * 0.28;
  if (alpha > 0) {
    ctx.fillStyle = `rgba(20,24,64,${alpha.toFixed(3)})`;
    ctx.fillRect(0, 0, MAP_W * TILE, MAP_H * TILE);
  }
  void season;
}

function drawSnow(ctx, game) {
  // A few drifting flakes, placed by the day number so they sit still in
  // a frozen screenshot.
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 40; i++) {
    const fx = ((i * 137 + game.day * 53) % (MAP_W * TILE));
    const fy = ((i * 89 + game.day * 29) % (MAP_H * TILE));
    ctx.fillRect(fx, fy, 2, 2);
  }
}

export { SEASON_ZH, DAYS_PER_SEASON };

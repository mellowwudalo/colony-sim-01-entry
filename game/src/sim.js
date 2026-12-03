// The simulation: days, seasons, production, hunger, cold, events.
// One in-game day is a work phase (colonists walk to their jobs and work)
// followed by a short dusk (everyone walks home), and at midnight the day
// settles: production lands, food and firewood are eaten, and the log is
// written. Nothing here touches the DOM or the canvas.

import {
  DAY_SECONDS, DAYS_PER_SEASON, SEASONS, YEAR_DAYS,
  FOOD_PER_COLONIST, WINTER_FOOD_PER_COLONIST,
  FIREWOOD_PER_COLONIST_WINTER, NEWCOMER_EVERY_DAYS, NEWCOMER_MIN_FOOD,
  STARVE_DAYS_TO_LEAVE, BUILDINGS, JOBS,
} from './config.js';
import { createWorld, addResource, logEvent, housingCap, buildingAt } from './world.js';
import {
  createStartingColonists, createNewcomer, stepColonist, setJob,
  assignToBuilding, resetColonistIds,
} from './colonist.js';
import { makeRng, pick } from './rng.js';

export function createGame(seed) {
  resetColonistIds();
  const world = createWorld(seed);
  const rng = makeRng(seed * 31 + 17);
  const colonists = createStartingColonists(world, rng);
  return {
    world,
    rng,
    colonists,
    day: 1,
    // Seconds into the current day, 0..DAY_SECONDS.
    dayTime: 0,
    speed: 1, // 0 = paused, 1, 3
    paused: false,
    over: false,
    won: false,
    score: 0,
    // Today so far, for the HUD's "today" line.
    todayProduced: {},
    // The merchant's current offer, or null.
    merchant: null,
    // Days since the last newcomer arrived.
    daysSinceNewcomer: 0,
    // Random-event cooldown, in days.
    eventCooldown: 3,
    // True while the end-of-day settlement is being applied.
    settling: false,
  };
}

export function seasonOf(day) {
  const index = Math.floor((day - 1) / DAYS_PER_SEASON) % SEASONS.length;
  return SEASONS[index];
}

export function isWinter(day) {
  return seasonOf(day) === 'Winter';
}

// The work phase runs for the first 80% of the day; the rest is dusk.
export function dayPhase(game) {
  return game.dayTime < DAY_SECONDS * 0.8 ? 'work' : 'home';
}

function seasonFactor(game, job) {
  // Farmers grow nothing in winter; everyone works half as well when
  // freezing (handled by the cold flag, not here).
  if (job === 'farmer' && isWinter(game.day)) return 0;
  if (job === 'farmer' && seasonOf(game.day) === 'Summer') return 1.25;
  return 1;
}

// Auto-assign: a colonist with a job but no workplace takes the first
// finished building of their type with a free slot.
export function autoAssign(game, colonist) {
  const def = JOBS[colonist.job];
  if (!def || !def.building) return;
  if (colonist.workplace != null) return;
  for (const b of game.world.buildings) {
    if (b.type === def.building && b.progress >= 1) {
      if (assignToBuilding(game.world, colonist, b, BUILDINGS[b.type].workers)) return;
    }
  }
}

// Settle one finished day: production, consumption, arrivals, events.
function settleDay(game) {
  const { world } = game;
  const winter = isWinter(game.day);
  const produced = {};

  for (const c of game.colonists) {
    autoAssign(game, c);
    const def = JOBS[c.job];
    if (!def || !def.produces) continue;
    // No workplace, no output: a farmer without a farm grows nothing,
    // however hard they stand in the plaza.
    if (def.building && c.workplace == null) continue;
    // A colonist only produces if they actually worked today.
    if (c.workDone < 0.5) continue;
    const factor = seasonFactor(game, c.job) * (c.coldDays > 0 ? 0.5 : 1);
    if (factor <= 0) continue;
    if (def.consumes) {
      let ok = true;
      for (const [res, amount] of Object.entries(def.consumes)) {
        if ((world.resources[res] ?? 0) < amount) ok = false;
      }
      if (!ok) continue;
      for (const [res, amount] of Object.entries(def.consumes)) {
        world.resources[res] -= amount;
      }
    }
    for (const [res, amount] of Object.entries(def.produces)) {
      const gained = Math.round(amount * factor * 10) / 10;
      addResource(world, res, gained);
      produced[res] = (produced[res] ?? 0) + gained;
    }
  }
  game.todayProduced = produced;

  // Builders finish construction: each builder on site adds progress.
  const builders = game.colonists.filter((c) => c.job === 'builder');
  for (const b of world.buildings) {
    if (b.progress >= 1) continue;
    const onSite = builders.filter((c) => {
      const dx = Math.abs(c.x - (b.x + 0.5));
      const dy = Math.abs(c.y - (b.y + 0.5));
      return dx < 1.5 && dy < 1.5 && c.workDone >= 0.5;
    }).length;
    if (onSite > 0) {
      b.progress = Math.min(1, b.progress + 0.34 * onSite);
      if (b.progress >= 1) {
        logEvent(world, `Day ${game.day}: the ${BUILDINGS[b.type].name} is finished.`);
      }
    }
  }

  // Eating: the food stretches to as many colonists as it feeds, and who
  // eats rotates by day so the same people are not always the hungry ones.
  // The unfed go hungry; of those, at most one a day gives up and leaves,
  // so a bad winter is a crisis the player can still answer, not a cliff.
  const pop = game.colonists.length;
  const perCapita = winter ? WINTER_FOOD_PER_COLONIST : FOOD_PER_COLONIST;
  const foodHave = world.resources.food;
  const fedCount = Math.min(pop, Math.floor(foodHave / perCapita));
  world.resources.food = Math.max(0, Math.round((foodHave - fedCount * perCapita) * 10) / 10);
  const start = pop > 0 ? (game.day - 1) % pop : 0;
  const fed = new Set();
  for (let i = 0; i < fedCount; i++) fed.add((start + i) % pop);
  let anyoneHungry = false;
  game.colonists.forEach((c, idx) => {
    if (fed.has(idx)) c.hungryDays = 0;
    else {
      c.hungryDays++;
      anyoneHungry = true;
    }
  });
  if (anyoneHungry) {
    logEvent(world, `Day ${game.day}: not enough food — some of the hamlet goes hungry.`);
  }

  if (winter) {
    const woodNeed = pop * FIREWOOD_PER_COLONIST_WINTER;
    if (world.resources.firewood >= woodNeed) {
      world.resources.firewood -= woodNeed;
      for (const c of game.colonists) c.coldDays = 0;
    } else {
      world.resources.firewood = 0;
      for (const c of game.colonists) c.coldDays++;
      logEvent(world, `Day ${game.day}: no firewood — the cold bites.`);
    }
  } else {
    for (const c of game.colonists) c.coldDays = 0;
  }

  // Starvation: a colonist who went hungry too long walks away — at most
  // one a day, the hungriest first.
  const starving = game.colonists
    .filter((c) => c.hungryDays >= STARVE_DAYS_TO_LEAVE)
    .sort((a, b) => b.hungryDays - a.hungryDays);
  const leaving = starving.slice(0, 1);
  for (const c of leaving) {
    logEvent(world, `Day ${game.day}: ${c.name} leaves the hamlet, hungry and unheard.`);
    if (c.workplace != null) {
      const b = world.buildings.find((bb) => bb.id === c.workplace);
      if (b) b.workers = b.workers.filter((id) => id !== c.id);
    }
  }
  game.colonists = game.colonists.filter((c) => !leaving.includes(c));
  if (game.colonists.length === 0) {
    game.over = true;
    logEvent(world, `The hamlet stands empty. Hearthwood is silent.`);
  }

  // A newcomer walks in when there is a bed and food to spare.
  game.daysSinceNewcomer++;
  if (
    !game.over
    && game.daysSinceNewcomer >= NEWCOMER_EVERY_DAYS
    && game.colonists.length < housingCap(world)
    && world.resources.food >= NEWCOMER_MIN_FOOD
  ) {
    const used = new Set(game.colonists.map((c) => c.name));
    const newcomer = createNewcomer(world, game.rng, used);
    newcomer.x = 0.5;
    newcomer.y = 8.5;
    game.colonists.push(newcomer);
    game.daysSinceNewcomer = 0;
    logEvent(world, `Day ${game.day}: a traveller, ${newcomer.name}, joins the hamlet.`);
  }

  // Small random events, never two days running.
  game.eventCooldown--;
  if (game.eventCooldown <= 0 && !game.over) {
    game.eventCooldown = 2 + Math.floor(game.rng() * 3);
    rollEvent(game);
  }

  // Season change notice.
  if (game.day % DAYS_PER_SEASON === 0 && !game.over) {
    const next = seasonOf(game.day + 1);
    logEvent(world, `Day ${game.day}: ${next} comes to Hearthwood.`);
    if (next === 'Winter') {
      logEvent(world, `Winter: farms sleep, and every colonist burns firewood to stay warm.`);
    }
  }

  // Survived a full year.
  if (game.day >= YEAR_DAYS && !game.over) {
    game.won = true;
    game.score = scoreGame(game);
    logEvent(world, `Day ${game.day}: one full year! Hearthwood endures. Score ${game.score}.`);
  }
}

function rollEvent(game) {
  const { world, rng } = game;
  const roll = rng();
  if (roll < 0.3) {
    // A travelling merchant offers food for wood.
    game.merchant = { wood: 12, food: 18, daysLeft: 2 };
    logEvent(world, `Day ${game.day}: a merchant offers 18 food for 12 wood. See the log to answer.`);
  } else if (roll < 0.5) {
    const gained = 6 + Math.floor(rng() * 6);
    addResource(world, 'food', gained);
    logEvent(world, `Day ${game.day}: a good haul from the berry bushes (+${gained} food).`);
  } else if (roll < 0.65) {
    const lost = Math.min(6, world.resources.wood);
    world.resources.wood -= lost;
    logEvent(world, `Day ${game.day}: a storm snaps branches and scatters the woodpile (−${lost} wood).`);
  } else if (roll < 0.8) {
    const gained = 4 + Math.floor(rng() * 5);
    addResource(world, 'wood', gained);
    logEvent(world, `Day ${game.day}: a fallen oak yields good timber (+${gained} wood).`);
  } else {
    const gained = 3 + Math.floor(rng() * 4);
    addResource(world, 'stone', gained);
    logEvent(world, `Day ${game.day}: a frost crack opens a new stone seam (+${gained} stone).`);
  }
}

export function answerMerchant(game, accept) {
  const { world } = game;
  if (!game.merchant) return;
  if (accept && world.resources.wood >= game.merchant.wood) {
    world.resources.wood -= game.merchant.wood;
    addResource(world, 'food', game.merchant.food);
    logEvent(world, `The merchant leaves happy: −${game.merchant.wood} wood, +${game.merchant.food} food.`);
  } else if (accept) {
    logEvent(world, `Not enough wood for the merchant's price — the deal falls through.`);
  } else {
    logEvent(world, `The merchant shrugs and walks on.`);
  }
  game.merchant = null;
}

export function scoreGame(game) {
  const { world } = game;
  return (
    game.day * 10
    + game.colonists.length * 25
    + world.buildings.filter((b) => b.progress >= 1).length * 15
    + Math.floor(world.resources.wood + world.resources.food + world.resources.stone)
  );
}

// Advance the simulation by dt real seconds.
export function stepGame(game, dt) {
  if (game.over || game.paused || game.speed === 0) return;
  const scaled = dt * game.speed;
  const phase = dayPhase(game);
  for (const c of game.colonists) {
    autoAssign(game, c);
    stepColonist(game.world, c, scaled, phase);
  }
  game.dayTime += scaled;
  if (game.dayTime >= DAY_SECONDS) {
    game.dayTime = 0;
    settleDay(game);
    if (!game.over) game.day++;
    if (game.merchant) {
      game.merchant.daysLeft--;
      if (game.merchant.daysLeft <= 0) {
        logEvent(game.world, `The merchant gives up waiting and leaves.`);
        game.merchant = null;
      }
    }
  }
}

// Jump straight to the start of the next day (the "Next Day" button).
export function skipToNextDay(game) {
  if (game.over) return;
  const remaining = DAY_SECONDS - game.dayTime;
  stepGame(game, remaining / Math.max(game.speed, 1));
}

export function reassignColonist(game, colonist, job) {
  return setJob(game.world, colonist, job);
}

export { buildingAt };

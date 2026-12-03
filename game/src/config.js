// Hearthwood Hamlet — configuration: map size, seasons, buildings, jobs.
// Every number the simulation and the renderer share lives here, so a
// balance change is one edit, not a hunt through the code.

export const TILE = 40;
export const MAP_W = 26;
export const MAP_H = 18;

// The canvas draws the map at this size; the page scales it with CSS.
export const CANVAS_W = MAP_W * TILE; // 1040
export const CANVAS_H = MAP_H * TILE; // 720

export const DAYS_PER_SEASON = 10;
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const SEASON_ZH = { Spring: '春', Summer: '夏', Autumn: '秋', Winter: '冬' };
export const YEAR_DAYS = 40;

// One in-game day lasts this many real seconds at 1x speed.
export const DAY_SECONDS = 12;

// A colonist eats this much food a day (1.25 in winter) and, in winter,
// burns this much firewood a day to stay warm.
export const FOOD_PER_COLONIST = 1;
export const WINTER_FOOD_PER_COLONIST = 1.25;
export const FIREWOOD_PER_COLONIST_WINTER = 1;

// Storage caps: the settlement can only hold so much of each resource
// until a storehouse is built.
export const BASE_STORAGE = 120;
export const STOREHOUSE_BONUS = 150;

// A traveller joins when there is a free bed and food to spare, at most
// this often.
export const NEWCOMER_EVERY_DAYS = 6;
export const NEWCOMER_MIN_FOOD = 25;

// After this many days with no food at all, a colonist gives up and leaves.
export const STARVE_DAYS_TO_LEAVE = 2;

// Building definitions. cost is paid on placement, workers is how many
// colonists one building can employ, and footprint is in tiles (1x1 here;
// every building occupies a single plot so placement stays simple).
export const BUILDINGS = {
  lumber: {
    id: 'lumber', name: 'Lumber Camp', zh: '伐木场',
    cost: { wood: 10 },
    workers: 2, needs: 'forest',
    desc: 'Lumberjacks fell trees. Needs forest nearby.',
    color: '#8a6b3d',
  },
  farm: {
    id: 'farm', name: 'Farm', zh: '农田',
    cost: { wood: 8 },
    workers: 2, needs: 'meadow',
    desc: 'Farmers grow food. Nothing grows in winter.',
    color: '#c9a227',
  },
  quarry: {
    id: 'quarry', name: 'Quarry', zh: '采石场',
    cost: { wood: 15, stone: 5 },
    workers: 2, needs: 'rock',
    desc: 'Miners cut stone. Needs rock nearby.',
    color: '#7d7d8c',
  },
  house: {
    id: 'house', name: 'House', zh: '民居',
    cost: { wood: 12, stone: 4 },
    workers: 0, needs: null,
    desc: 'A roof for 4 colonists. No bed, no newcomer.',
    color: '#a8584a',
  },
  workshop: {
    id: 'workshop', name: 'Workshop', zh: '工坊',
    cost: { wood: 20, stone: 10 },
    workers: 2, needs: null,
    desc: 'Crafters turn 3 wood into 4 firewood a day.',
    color: '#5a6e8f',
  },
  storehouse: {
    id: 'storehouse', name: 'Storehouse', zh: '仓库',
    cost: { wood: 10, stone: 5 },
    workers: 0, needs: null,
    desc: '+150 storage for every resource.',
    color: '#6e5a3a',
  },
};

export const BUILD_ORDER = ['lumber', 'farm', 'quarry', 'house', 'workshop', 'storehouse'];

// Jobs a colonist can hold. Each job names the building it works at and
// what one worker produces per day (before season and morale effects).
export const JOBS = {
  lumberjack: { label: 'Lumberjack', building: 'lumber', produces: { wood: 4 } },
  farmer: { label: 'Farmer', building: 'farm', produces: { food: 5 } },
  miner: { label: 'Miner', building: 'quarry', produces: { stone: 3 } },
  crafter: { label: 'Crafter', building: 'workshop', produces: { firewood: 4 }, consumes: { wood: 3 } },
  builder: { label: 'Builder', building: null, produces: {} },
  hauler: { label: 'Hauler', building: null, produces: {} },
};

// Names for the starting colonists and for newcomers who walk in later.
export const COLONIST_NAMES = [
  'Mara', 'Tomas', 'Ilya', 'Sef', 'Brin', 'Koda', 'Wren', 'Asha',
  'Nils', 'Petra', 'Odo', 'Liv', 'Bram', 'Tessa', 'Rurik', 'Sable',
  'Ember', 'Finn', 'Greta', 'Hollis', 'Ivo', 'Juniper', 'Kasper', 'Lena',
];

export const SHOT_SEED = 7;

// Every tuning number and colour in one place. The world is a fixed 2600x1800 clearing;
// the camera follows the player, so no rule below depends on the screen size.

export const WORLD = { width: 2600, height: 1800 };
export const VIEW = { width: 1280, height: 800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day: 60 s of daylight, 15 s of dusk, 40 s of night, 5 s of dawn. */
export const DAY_SECONDS = 120;
export const PHASE = { day: 0.0, dusk: 0.5, night: 0.625, dawn: 0.9583 };
export const DAYS_TO_SURVIVE = 5;

export const PLAYER = {
  radius: 16,
  speed: 250,
  health: 100,
  hunger: 100,
  hungerDrain: 0.62, // hunger points per second
  starveDamage: 3, // health per second at 0 hunger
  fireRegen: 2, // health per second inside a campfire's light
  axeDamage: 34,
  axeRange: 78,
  axeArc: 1.1, // radians either side of the swing direction
  swingTime: 0.32,
  invulnerable: 1.0,
  gatherRange: 100,
  gatherTime: 0.45,
};

export const WOLF = {
  radius: 15,
  speed: 195,
  speedPerDay: 12,
  health: 100,
  biteDamage: 10,
  biteRange: 42,
  biteCooldown: 1.1,
  senseRange: 700,
  /** Wolves will not step inside a lit campfire's glow. */
  fireKeepOut: 150,
};

export const FIRE = { lightRadius: 170, rainLightRadius: 135 };
export const WALL = { radius: 26, health: 60 };
export const TRAP = { radius: 24, damage: 45 };

export const RECIPES = [
  { id: 'fire', name: 'Campfire', cost: { wood: 5, stone: 3 }, key: '1', note: 'Light keeps wolves at bay. Heals nearby.' },
  { id: 'wall', name: 'Wooden Wall', cost: { wood: 4 }, key: '2', note: 'Blocks wolves. They chew through it.' },
  { id: 'trap', name: 'Spike Trap', cost: { wood: 3, stone: 2 }, key: '3', note: 'Wounds the first wolf that steps on it.' },
  { id: 'cook-berry', name: 'Cook Berries', cost: { berry: 3 }, key: '4', note: 'Needs a campfire nearby. +45 hunger.' },
  { id: 'cook-meat', name: 'Cook Meat', cost: { meat: 1 }, key: '5', note: 'Needs a campfire nearby. +55 hunger.' },
];

export const FOOD = { berry: 18, cooked: 45, cookedMeat: 55 };

export const PALETTE = {
  grass: '#4a7c3a',
  grassDark: '#3d6b31',
  grassLight: '#5d9148',
  dirt: '#8a6b45',
  dirtDark: '#77592f',
  water: '#3f7d9e',
  tree: '#2f5d2a',
  treeLight: '#4a8a3d',
  trunk: '#6b4a2b',
  rock: '#8d8d94',
  rockDark: '#6e6e75',
  berryBush: '#2e5d33',
  berry: '#e5484d',
  player: '#e8b34b',
  cloak: '#7a4a2b',
  wolf: '#5a5f6b',
  wolfDark: '#43474f',
  fireCore: '#ffd23f',
  fireMid: '#ff8c1a',
  fireEdge: '#e5484d',
  panel: '#2b2118',
  panelEdge: '#c89b5a',
  text: '#f5ecd7',
  muted: '#cbb98f',
  health: '#e5484d',
  hunger: '#ff9f1c',
  night: '#0b1026',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'emberfall.best-day';

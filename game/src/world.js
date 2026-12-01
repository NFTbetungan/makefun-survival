// The world: one clearing, its trees, rocks and berry bushes, the day-night clock, the weather
// and everything that lives in it. The loop owns the input; this file owns the rules.
import { DAY_SECONDS, DAYS_TO_SURVIVE, FIRE, FOOD, PHASE, PLAYER, TRAP, WALL, WOLF, WORLD } from './config.js';
import { pick } from './random.js';
import { applyPlayer } from './player.js';
import { updateWolves } from './enemies.js';

export const EVENT_NONE = 0;
export const EVENT_HURT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_CRAFT = 4;
export const EVENT_DENIED = 8;
export const EVENT_WOLF_DIE = 16;
export const EVENT_OVER = 32;
export const EVENT_WIN = 64;
export const EVENT_DAWN = 128;
export const EVENT_NIGHT = 256;
export const EVENT_GROWL = 512;
export const EVENT_EAT = 1024;
export const EVENT_HIT = 2048;

const NODE_COUNTS = { tree: 46, rock: 26, bush: 24 };
const NODE_YIELD = { tree: { item: 'wood', n: 2 }, rock: { item: 'stone', n: 2 }, bush: { item: 'berry', n: 3 } };
const NODE_HITS = { tree: 3, rock: 3, bush: 2 };

/** Where the clock is in the day: name and how dark the world is (0 = noon, 1 = midnight). */
export function phaseAt(time) {
  const t = time / DAY_SECONDS;
  if (t < PHASE.day + 0.5) return { name: 'day', darkness: 0 };
  if (t < PHASE.dusk + 0.125) {
    const k = (t - 0.5) / 0.125;
    return { name: 'dusk', darkness: 0.55 * k };
  }
  if (t < PHASE.dawn) return { name: 'night', darkness: 0.85 };
  const k = (t - PHASE.dawn) / (1 - PHASE.dawn);
  return { name: 'dawn', darkness: 0.85 * (1 - k) };
}

/** True while the sun is up enough to gather safely. */
export function isDaytime(state) {
  return phaseAt(state.time).name === 'day' || phaseAt(state.time).name === 'dawn';
}

export function createWorld(random) {
  const state = {
    day: 1,
    time: 0,
    over: false,
    won: false,
    cause: '',
    player: null,
    inv: null,
    nodes: [],
    structures: [],
    wolves: [],
    particles: [],
    floats: [],
    decor: [],
    pond: null,
    raining: false,
    rainTimer: 0,
    rainNext: 0,
    message: '',
    messageT: 0,
    stats: { gathered: 0, crafted: 0, kills: 0, nights: 0 },
    phaseName: 'day',
    nightSpawned: false,
    growled: false,
  };

  function scatterNodes() {
    state.nodes = [];
    for (const [kind, count] of Object.entries(NODE_COUNTS)) {
      for (let i = 0; i < count; i += 1) {
        let x = 0;
        let y = 0;
        for (let tries = 0; tries < 20; tries += 1) {
          x = 80 + random() * (WORLD.width - 160);
          y = 80 + random() * (WORLD.height - 160);
          const clearOfSpawn = Math.hypot(x - WORLD.width / 2, y - WORLD.height / 2) > 180;
          const clearOfNodes = state.nodes.every((n) => Math.hypot(n.x - x, n.y - y) > 90);
          if (clearOfSpawn && clearOfNodes) break;
        }
        state.nodes.push({ kind, x, y, hits: NODE_HITS[kind], maxHits: NODE_HITS[kind] });
      }
    }
  }

  function scatterDecor() {
    state.decor = [];
    for (let i = 0; i < 260; i += 1) {
      state.decor.push({
        x: random() * WORLD.width,
        y: random() * WORLD.height,
        kind: pick(random, ['tuft', 'tuft', 'tuft', 'flower', 'mushroom', 'pebble']),
        s: 0.7 + random() * 0.7,
      });
    }
    state.pond = { x: 420 + random() * 500, y: 300 + random() * 300, rx: 150, ry: 95 };
  }

  function reset() {
    state.day = 1;
    state.time = 0;
    state.over = false;
    state.won = false;
    state.cause = '';
    state.player = {
      x: WORLD.width / 2, y: WORLD.height / 2, facing: -Math.PI / 2,
      health: PLAYER.health, hunger: PLAYER.hunger,
      swingT: 0, swingAngle: 0, invuln: 0, gatherNode: null, gatherT: 0, walkPhase: 0, moving: false,
    };
    state.inv = { wood: 0, stone: 0, berry: 0, meat: 0, cooked: 0, cookedMeat: 0 };
    state.structures = [];
    state.wolves = [];
    state.particles = [];
    state.floats = [];
    state.raining = false;
    state.rainTimer = 0;
    state.rainNext = 45 + random() * 60;
    state.message = '';
    state.messageT = 0;
    state.stats = { gathered: 0, crafted: 0, kills: 0, nights: 0 };
    state.phaseName = 'day';
    state.nightSpawned = false;
    state.growled = false;
    scatterNodes();
    scatterDecor();
  }

  function say(text, seconds = 3) {
    state.message = text;
    state.messageT = seconds;
  }

  function addFloat(x, y, text, color = '#f5ecd7') {
    state.floats.push({ x, y, text, life: 1.4, color });
  }

  function spawnWolves(count) {
    const p = state.player;
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const dist = 550 + random() * 250;
      const x = Math.min(WORLD.width - 60, Math.max(60, p.x + Math.cos(angle) * dist));
      const y = Math.min(WORLD.height - 60, Math.max(60, p.y + Math.sin(angle) * dist));
      state.wolves.push({ x, y, hp: WOLF.health, biteT: 0, chewT: 0, speed: WOLF.speed + WOLF.speedPerDay * (state.day - 1), wanderA: random() * Math.PI * 2, phase: random() * 10 });
    }
  }

  function advanceClock(dt) {
    const before = phaseAt(state.time).name;
    state.time += dt;
    if (state.time >= DAY_SECONDS) {
      state.time -= DAY_SECONDS;
      state.day += 1;
      state.nightSpawned = false;
      state.growled = false;
      // Dawn: the clearing regrows what was gathered.
      for (const node of state.nodes) node.hits = node.maxHits;
      if (state.day >= DAYS_TO_SURVIVE) {
        state.won = true;
        state.over = true;
        return EVENT_WIN | EVENT_DAWN;
      }
      say(`Day ${state.day} — the sun rises. ${DAYS_TO_SURVIVE - state.day} dawns to go.`, 4);
      return EVENT_DAWN;
    }
    const after = phaseAt(state.time).name;
    state.phaseName = after;
    if (before !== after) {
      if (after === 'night' && !state.nightSpawned) {
        state.nightSpawned = true;
        state.stats.nights += 1;
        spawnWolves(1 + state.day);
        say(`Night ${state.day} — something howls in the dark.`, 4);
        return EVENT_NIGHT | EVENT_GROWL;
      }
      if (after === 'dusk') say('Dusk — finish gathering, light a fire.', 3);
    }
    return EVENT_NONE;
  }

  function updateWeather(dt) {
    if (state.day < 2) return;
    if (state.raining) {
      state.rainTimer -= dt;
      if (state.rainTimer <= 0) {
        state.raining = false;
        state.rainNext = 40 + random() * 70;
      }
    } else {
      state.rainNext -= dt;
      if (state.rainNext <= 0) {
        state.raining = true;
        state.rainTimer = 20 + random() * 15;
        say('Rain — the fire burns lower.', 3);
      }
    }
  }

  function updateFires(dt) {
    for (const s of state.structures) {
      if (s.kind !== 'fire') continue;
      s.flame += dt * 6;
      if (random() < dt * 6) {
        state.particles.push({
          kind: 'ember', x: s.x + (random() - 0.5) * 14, y: s.y - 6,
          vx: (random() - 0.5) * 12, vy: -28 - random() * 22, life: 0.9 + random() * 0.6,
        });
      }
    }
  }

  function updateParticles(dt) {
    for (const pt of state.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);
    for (const f of state.floats) {
      f.y -= 26 * dt;
      f.life -= dt;
    }
    state.floats = state.floats.filter((f) => f.life > 0);
    if (state.messageT > 0) state.messageT -= dt;
  }

  function updateNeeds(dt) {
    const p = state.player;
    p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * dt);
    if (p.hunger <= 0) p.health -= PLAYER.starveDamage * dt;
    // A lit campfire warms and steadies whoever stands in its light.
    const nearFire = state.structures.some(
      (s) => s.kind === 'fire' && Math.hypot(s.x - p.x, s.y - p.y) < FIRE.lightRadius,
    );
    if (nearFire && p.hunger > 0 && p.health < PLAYER.health) p.health = Math.min(PLAYER.health, p.health + PLAYER.fireRegen * dt);
    if (p.invuln > 0) p.invuln -= dt;
  }

  /**
   * One fixed step of the game. `cmd` is the player's intent this step: a move vector, an
   * optional gather press, an optional axe swing angle, an eat press, or a recipe number to
   * craft. Returns the events that happened, as EVENT_* flags.
   */
  function step(dt, cmd) {
    if (state.over) return EVENT_NONE;
    let events = advanceClock(dt);
    if (state.over) return events;
    updateWeather(dt);
    updateFires(dt);
    events |= applyPlayer(state, dt, cmd, { say, addFloat });
    events |= updateWolves(state, dt, { say, addFloat });
    updateNeeds(dt);
    updateParticles(dt);
    const p = state.player;
    if (p.health <= 0) {
      p.health = 0;
      state.over = true;
      state.cause = p.hunger <= 0 ? 'hunger' : 'wolves';
      return events | EVENT_OVER;
    }
    return events;
  }

  reset();
  return { state, reset, step, say, addFloat, spawnWolves, phaseAt: () => phaseAt(state.time) };
}

export { NODE_YIELD, FOOD };

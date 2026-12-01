// The screenshot scenes behind ?shot=day|night|craft|win. Each one sets the world up with the
// game's own pieces — real nodes, a real campfire, real wolves, a real inventory — so the frame
// is what a short game really looks like, and the same seed always gives the same frame.
import { DAY_SECONDS } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

/** The nearest node of a kind to a point, so the staged player stands beside real resources. */
function nearestKind(state, kind, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const node of state.nodes) {
    if (node.kind !== kind) continue;
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

function placePlayerNear(state, node, dx, dy) {
  state.player.x = node.x + dx;
  state.player.y = node.y + dy;
  state.player.facing = Math.atan2(node.y - state.player.y, node.x - state.player.x);
}

function buildFire(state, x, y) {
  state.structures.push({ kind: 'fire', x, y, lit: true, flame: 1.2 });
}

function placeWolf(state, x, y) {
  state.wolves.push({ x, y, hp: 100, biteT: 0, chewT: 0, speed: 195, wanderA: 0, phase: 1.5 });
}

/**
 * Set `world` to the named scene and return the screen to draw over it and whether the craft
 * panel is open. Any other name is the day scene.
 */
export function stageShot(name, world) {
  const { state } = world;
  world.reset();
  const cx = 1300;
  const cy = 900;
  const tree = nearestKind(state, 'tree', cx, cy);
  const rock = nearestKind(state, 'rock', cx, cy);
  const bush = nearestKind(state, 'bush', cx, cy);

  if (name === 'night') {
    state.day = 2;
    state.time = DAY_SECONDS * 0.8; // deep night
    state.phaseName = 'night';
    placePlayerNear(state, tree, 60, 40);
    buildFire(state, state.player.x + 110, state.player.y - 50);
    state.structures.push({ kind: 'wall', x: state.player.x - 100, y: state.player.y + 80, hp: 60 });
    state.structures.push({ kind: 'trap', x: state.player.x + 40, y: state.player.y + 140, armed: true });
    placeWolf(state, state.player.x + 260, state.player.y - 110);
    placeWolf(state, state.player.x + 300, state.player.y + 130);
    placeWolf(state, state.player.x - 280, state.player.y - 150);
    state.wolves[0].hp = 55; // wounded: shows a red health bar above the nearest wolf
    state.inv = { wood: 4, stone: 2, berry: 5, meat: 2, cooked: 1, cookedMeat: 0 };
    state.player.health = 64;
    state.player.hunger = 41;
    state.stats = { gathered: 21, crafted: 3, kills: 1, nights: 1 };
    state.message = 'Night 2 — hold the fire.';
    state.messageT = 10;
    return { screen: SCREEN_PLAY, craftOpen: false, best: 2 };
  }

  if (name === 'craft') {
    state.day = 2;
    state.time = DAY_SECONDS * 0.56; // dusk
    state.phaseName = 'dusk';
    placePlayerNear(state, bush, 70, 30);
    buildFire(state, state.player.x + 140, state.player.y - 40);
    state.structures.push({ kind: 'wall', x: state.player.x - 110, y: state.player.y + 90, hp: 60 });
    state.structures.push({ kind: 'trap', x: state.player.x + 90, y: state.player.y + 130, armed: true });
    placeWolf(state, state.player.x - 300, state.player.y - 140);
    state.inv = { wood: 6, stone: 4, berry: 9, meat: 2, cooked: 0, cookedMeat: 0 };
    state.player.health = 88;
    state.player.hunger = 63;
    state.stats = { gathered: 18, crafted: 1, kills: 0, nights: 1 };
    state.message = 'Dusk — cook while the fire burns.';
    state.messageT = 10;
    return { screen: SCREEN_PLAY, craftOpen: true, best: 2 };
  }

  if (name === 'win') {
    state.day = 5;
    state.time = DAY_SECONDS * 0.995; // first light of the fifth dawn, nearly full morning
    state.phaseName = 'dawn';
    placePlayerNear(state, tree, 60, 40);
    buildFire(state, state.player.x + 110, state.player.y - 50);
    state.structures.push({ kind: 'wall', x: state.player.x - 100, y: state.player.y + 80, hp: 45 });
    state.structures.push({ kind: 'trap', x: state.player.x + 70, y: state.player.y + 130, armed: true });
    state.inv = { wood: 3, stone: 1, berry: 2, meat: 0, cooked: 2, cookedMeat: 1 };
    state.player.health = 71;
    state.player.hunger = 58;
    state.stats = { gathered: 64, crafted: 9, kills: 4, nights: 4 };
    state.over = true;
    state.won = true;
    return { screen: SCREEN_WIN, craftOpen: false, best: 5 };
  }

  // The cover: a bright morning, the survivor beside a tree with a campfire already built,
  // a wall raised, the inventory full of the morning's gathering, and a wolf watching from
  // the treeline at the edge of the frame.
  state.day = 1;
  state.time = DAY_SECONDS * 0.17;
  state.phaseName = 'day';
  placePlayerNear(state, tree, 70, 50);
  buildFire(state, state.player.x + 110, state.player.y - 50);
  state.structures.push({ kind: 'wall', x: state.player.x - 100, y: state.player.y + 80, hp: 60 });
  state.structures.push({ kind: 'trap', x: state.player.x + 60, y: state.player.y + 120, armed: true });
  placeWolf(state, state.player.x + 280, state.player.y - 120);
  if (rock) rock.hits = 2; // a half-worked rock: something gathered
  if (bush) bush.hits = 1; // a half-picked bush
  state.inv = { wood: 8, stone: 5, berry: 6, meat: 0, cooked: 1, cookedMeat: 0 };
  state.player.health = 92;
  state.player.hunger = 78;
  state.stats = { gathered: 11, crafted: 2, kills: 0, nights: 0 };
  state.message = 'Day 1 — gather by daylight, build before dark.';
  state.messageT = 10;
  return { screen: SCREEN_PLAY, craftOpen: false, best: 1 };
}

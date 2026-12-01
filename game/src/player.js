// The survivor: walking, gathering, swinging the axe and eating. Gathering takes a moment
// of standing still beside a tree, a rock or a berry bush; the axe is for wolves.
import { FOOD, PLAYER, WORLD } from './config.js';
import { EVENT_DENIED, EVENT_EAT, EVENT_HIT, EVENT_PICKUP } from './world.js';
import { NODE_YIELD } from './world.js';

const ITEM_NAMES = { wood: 'wood', stone: 'stone', berry: 'berries', meat: 'meat', cooked: 'a cooked meal', cookedMeat: 'roast meat' };

/** The closest gatherable node within reach, or null. */
export function nearestNode(state) {
  const p = state.player;
  let best = null;
  let bestD = PLAYER.gatherRange;
  for (const node of state.nodes) {
    if (node.hits <= 0) continue;
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

/** What the context hint should say right now. */
export function hintFor(state, craftOpen) {
  if (craftOpen) return 'Click a recipe or press 1-5 to craft. C closes.';
  const node = nearestNode(state);
  if (node) return `E — gather ${ITEM_NAMES[NODE_YIELD[node.kind].item]} (${node.kind})`;
  return 'WASD / arrows — move · E — gather · Click — swing axe · Q — eat · C — craft';
}

/**
 * Move, gather, swing and eat for one step. `cmd` carries the move vector, a gather press, an
 * axe swing angle (or null), an eat press and a craft request. Returns EVENT_* flags.
 */
export function applyPlayer(state, dt, cmd, fx) {
  const p = state.player;
  let events = 0;

  // Walking. Gathering roots the player until the chop lands.
  const gathering = p.gatherNode !== null;
  if (!gathering && (cmd.mx !== 0 || cmd.my !== 0)) {
    p.x += cmd.mx * PLAYER.speed * dt;
    p.y += cmd.my * PLAYER.speed * dt;
    p.facing = Math.atan2(cmd.my, cmd.mx);
    p.walkPhase += dt * 10;
    p.moving = true;
  } else {
    p.moving = false;
  }
  p.x = Math.min(WORLD.width - 20, Math.max(20, p.x));
  p.y = Math.min(WORLD.height - 20, Math.max(20, p.y));

  // Gathering: a press starts it, standing still finishes it.
  if (cmd.gather && !gathering) {
    const node = nearestNode(state);
    if (node) {
      p.gatherNode = node;
      p.gatherT = PLAYER.gatherTime;
      p.facing = Math.atan2(node.y - p.y, node.x - p.x);
    }
  }
  if (p.gatherNode) {
    const node = p.gatherNode;
    p.gatherT -= dt;
    if (p.gatherT <= 0) {
      const y = NODE_YIELD[node.kind];
      state.inv[y.item] = (state.inv[y.item] ?? 0) + y.n;
      node.hits -= 1;
      state.stats.gathered += y.n;
      fx.addFloat(node.x, node.y - 24, `+${y.n} ${ITEM_NAMES[y.item]}`, '#ffd23f');
      p.gatherNode = null;
      events |= EVENT_PICKUP;
    }
    if (Math.hypot(node.x - p.x, node.y - p.y) > PLAYER.gatherRange + 20 || node.hits <= 0) p.gatherNode = null;
  }

  // The axe: one swing, one arc, wolves caught in it take damage and are knocked back.
  if (p.swingT > 0) p.swingT -= dt;
  if (cmd.attackAngle !== null && cmd.attackAngle !== undefined && p.swingT <= 0) {
    p.swingT = PLAYER.swingTime;
    p.swingAngle = cmd.attackAngle;
    p.facing = cmd.attackAngle;
    let hitAny = false;
    for (const wolf of state.wolves) {
      const dx = wolf.x - p.x;
      const dy = wolf.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > PLAYER.axeRange + 15) continue;
      let diff = Math.atan2(dy, dx) - cmd.attackAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > PLAYER.axeArc) continue;
      wolf.hp -= PLAYER.axeDamage;
      wolf.x += (dx / (d || 1)) * 26;
      wolf.y += (dy / (d || 1)) * 26;
      fx.addFloat(wolf.x, wolf.y - 24, `-${PLAYER.axeDamage}`, '#ff6b5e');
      hitAny = true;
    }
    if (hitAny) events |= EVENT_HIT;
  }

  // Eating: the best meal on hand first.
  if (cmd.eat) {
    const inv = state.inv;
    const meal = inv.cookedMeat > 0 ? ['cookedMeat', FOOD.cookedMeat]
      : inv.cooked > 0 ? ['cooked', FOOD.cooked]
      : inv.berry > 0 ? ['berry', FOOD.berry] : null;
    if (meal) {
      inv[meal[0]] -= 1;
      p.hunger = Math.min(PLAYER.hunger, p.hunger + meal[1]);
      if (meal[0] === 'cooked' || meal[0] === 'cookedMeat') p.health = Math.min(PLAYER.health, p.health + 10);
      fx.addFloat(p.x, p.y - 30, `+${meal[1]} hunger`, '#ffb347');
      events |= EVENT_EAT;
    } else {
      fx.say('Nothing to eat — gather berries first.', 2);
      events |= EVENT_DENIED;
    }
  }

  return events;
}

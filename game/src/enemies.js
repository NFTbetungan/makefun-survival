// The wolves: they hunt at night, circle a lit campfire instead of crossing its glow, chew
// through wooden walls, and die to the axe — leaving meat worth cooking.
import { FIRE, TRAP, WALL, WOLF, WORLD } from './config.js';
import { EVENT_HURT, EVENT_WOLF_DIE } from './world.js';

/** Steer `from` toward `to`, but never step inside a lit campfire's keep-out circle. */
function steerAroundFires(x, y, tx, ty, state, stepLen) {
  let dx = tx - x;
  let dy = ty - y;
  const d = Math.hypot(dx, dy) || 1;
  dx /= d;
  dy /= d;
  const keepOut = state.raining ? FIRE.rainLightRadius : FIRE.lightRadius;
  for (const s of state.structures) {
    if (s.kind !== 'fire') continue;
    const nx = x + dx * stepLen;
    const ny = y + dy * stepLen;
    if (Math.hypot(nx - s.x, ny - s.y) < WOLF.fireKeepOut && Math.hypot(x - s.x, y - s.y) >= WOLF.fireKeepOut) {
      // Walk the rim instead: turn 90 degrees and keep moving.
      const side = (x - s.x) * dy - (y - s.y) * dx > 0 ? 1 : -1;
      return { x: -dy * side, y: dx * side };
    }
    if (Math.hypot(x - s.x, y - s.y) < keepOut) {
      // Already too close (a fire was built on top of the wolf): back straight out.
      const ox = x - s.x;
      const oy = y - s.y;
      const od = Math.hypot(ox, oy) || 1;
      return { x: ox / od, y: oy / od };
    }
  }
  return { x: dx, y: dy };
}

/** Push a wolf out of walls, and let it chew a wall it is pressed against. */
function collideWalls(wolf, state, dt) {
  for (const s of state.structures) {
    if (s.kind !== 'wall') continue;
    const dx = wolf.x - s.x;
    const dy = wolf.y - s.y;
    const d = Math.hypot(dx, dy);
    const min = WALL.radius + WOLF.radius;
    if (d < min && d > 0.01) {
      wolf.x = s.x + (dx / d) * min;
      wolf.y = s.y + (dy / d) * min;
      wolf.chewT += dt;
      if (wolf.chewT > 1.2) {
        wolf.chewT = 0;
        s.hp -= 15;
        if (s.hp <= 0) {
          state.structures = state.structures.filter((o) => o !== s);
        }
      }
    }
  }
}

/** One step for every wolf. Returns EVENT_* flags. */
export function updateWolves(state, dt, fx) {
  const p = state.player;
  let events = 0;
  const night = state.phaseName === 'night' || state.phaseName === 'dusk';

  for (const wolf of [...state.wolves]) {
    wolf.phase += dt;
    wolf.biteT -= dt;
    const distP = Math.hypot(p.x - wolf.x, p.y - wolf.y);

    // Dawn sends the pack back to the treeline.
    if (!night) {
      const away = Math.atan2(wolf.y - p.y, wolf.x - p.x);
      wolf.x += Math.cos(away) * wolf.speed * 0.7 * dt;
      wolf.y += Math.sin(away) * wolf.speed * 0.7 * dt;
      if (distP > 900) state.wolves = state.wolves.filter((w) => w !== wolf);
      continue;
    }

    // A trap springs under the first wolf to step on it.
    for (const s of [...state.structures]) {
      if (s.kind === 'trap' && s.armed && Math.hypot(wolf.x - s.x, wolf.y - s.y) < TRAP.radius) {
        s.armed = false;
        wolf.hp -= TRAP.damage;
        fx.addFloat(wolf.x, wolf.y - 24, `-${TRAP.damage} trap!`, '#ffb347');
      }
    }

    // Hunt the player, circling campfire light.
    const stepLen = wolf.speed * dt;
    const dir = steerAroundFires(wolf.x, wolf.y, p.x, p.y, state, stepLen);
    wolf.x += dir.x * stepLen;
    wolf.y += dir.y * stepLen;
    wolf.x = Math.min(WORLD.width - 20, Math.max(20, wolf.x));
    wolf.y = Math.min(WORLD.height - 20, Math.max(20, wolf.y));
    collideWalls(wolf, state, dt);

    // Bite when close enough, and only when the player can still be hurt.
    if (distP < WOLF.biteRange + WOLF.radius && wolf.biteT <= 0 && p.invuln <= 0) {
      p.health -= WOLF.biteDamage;
      p.invuln = 1.0;
      wolf.biteT = WOLF.biteCooldown;
      fx.addFloat(p.x, p.y - 30, `-${WOLF.biteDamage}`, '#ff6b5e');
      events |= EVENT_HURT;
    }

    if (wolf.hp <= 0) {
      state.wolves = state.wolves.filter((w) => w !== wolf);
      state.inv.meat = (state.inv.meat ?? 0) + 1;
      state.stats.kills += 1;
      fx.addFloat(wolf.x, wolf.y - 20, '+1 meat', '#ffb347');
      events |= EVENT_WOLF_DIE;
    }
  }
  return events;
}

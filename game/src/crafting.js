// Crafting: the recipes, what they cost, and what they do. Every recipe spends one resource
// to save another — wood and stone become safety, berries and meat become food — and cooking
// only works beside a lit campfire, so the fire is worth defending.
import { FIRE, RECIPES } from './config.js';

/** The recipes in menu order, with their number keys. */
export function listRecipes() {
  return RECIPES;
}

/** True when the player owns everything `recipe` costs. */
export function canAfford(recipe, inv) {
  return Object.entries(recipe.cost).every(([item, n]) => (inv[item] ?? 0) >= n);
}

/** True when a cooking recipe has a lit campfire close enough to the player. */
export function nearFire(recipe, state) {
  if (!recipe.id.startsWith('cook')) return true;
  return state.structures.some(
    (s) => s.kind === 'fire' && Math.hypot(s.x - state.player.x, s.y - state.player.y) < FIRE.lightRadius + 60,
  );
}

/** Take the cost out of the inventory. */
export function pay(recipe, inv) {
  for (const [item, n] of Object.entries(recipe.cost)) inv[item] -= n;
}

/**
 * Build `recipe` for the player: structures go in the ground in front of the player, cooking
 * adds food to the inventory. Returns a short message for the toast line, or null when the
 * recipe cannot be built here.
 */
export function craft(recipe, state) {
  const p = state.player;
  if (!canAfford(recipe, state.inv)) return null;
  if (!nearFire(recipe, state)) return 'Cooking needs a campfire nearby.';
  const angle = p.facing;
  const px = p.x + Math.cos(angle) * 64;
  const py = p.y + Math.sin(angle) * 64;
  if (recipe.id === 'fire') {
    pay(recipe, state.inv);
    state.structures.push({ kind: 'fire', x: px, y: py, lit: true, flame: 0 });
    return 'Campfire built — its light keeps the wolves back.';
  }
  if (recipe.id === 'wall') {
    pay(recipe, state.inv);
    state.structures.push({ kind: 'wall', x: px, y: py, hp: 60 });
    return 'Wooden wall raised.';
  }
  if (recipe.id === 'trap') {
    pay(recipe, state.inv);
    state.structures.push({ kind: 'trap', x: px, y: py, armed: true });
    return 'Spike trap set.';
  }
  if (recipe.id === 'cook-berry') {
    pay(recipe, state.inv);
    state.inv.cooked = (state.inv.cooked ?? 0) + 1;
    return 'Berries cooked — a warm meal.';
  }
  if (recipe.id === 'cook-meat') {
    pay(recipe, state.inv);
    state.inv.cookedMeat = (state.inv.cookedMeat ?? 0) + 1;
    return 'Meat roasted over the fire.';
  }
  return null;
}

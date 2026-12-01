// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, play, paused, game over and win.
//
// ?seed=N fixes the clearing. ?shot=day|night|craft|win (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP, WORLD } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CRAFT, EVENT_DAWN, EVENT_DENIED, EVENT_EAT, EVENT_GROWL, EVENT_HIT, EVENT_HURT, EVENT_NIGHT, EVENT_OVER, EVENT_PICKUP, EVENT_WIN, EVENT_WOLF_DIE } from './world.js';
import { ACTION_CONFIRM, ACTION_CRAFT, ACTION_EAT, ACTION_GATHER, ACTION_PAUSE, createInput, recipeKeyFromActions } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';
import { hintFor } from './player.js';
import { canAfford, craft, listRecipes, nearFire } from './crafting.js';
import { createAudio } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261130;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '1', 10) || 1;
  } catch {
    return 1;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

/** The camera the renderer uses, so a click can be turned into a world position. */
function cameraFor(state) {
  const { width, height } = renderer.viewSize();
  const p = state.player;
  return {
    x: Math.min(WORLD.width - width, Math.max(0, p.x - width / 2)),
    y: Math.min(WORLD.height - height, Math.max(0, p.y - height / 2)),
  };
}

function runShot(name) {
  const scene = stageShot(name, world);
  const ui = { screen: scene.screen, craftOpen: scene.craftOpen, best: scene.best, hint: hintFor(world.state, scene.craftOpen) };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let craftOpen = false;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function playEvents(events) {
    if (events & EVENT_HURT) audio.hurt();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_DENIED) audio.denied();
    if (events & EVENT_WOLF_DIE) audio.hit();
    if (events & EVENT_DAWN) audio.dawn();
    if (events & EVENT_GROWL) audio.growl();
    if (events & EVENT_NIGHT) audio.setNight(true);
    if (events & EVENT_DAWN) audio.setNight(false);
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    craftOpen = false;
    pendingCmd = { gather: false, eat: false };
    pendingAttack = null;
    screen = SCREEN_PLAY;
    announce('Playing. Gather by day, survive the night.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.day > best) {
      best = world.state.day;
      saveBest(best);
    }
    if (won) audio.win();
    else audio.lose();
    announce(won ? 'You survived to dawn of day five.' : 'Game over.');
  }

  function tryCraft(index) {
    const recipe = listRecipes()[index];
    if (!recipe) return;
    if (!canAfford(recipe, world.state.inv)) {
      world.say(`Not enough for ${recipe.name}.`, 2);
      audio.denied();
      return;
    }
    if (!nearFire(recipe, world.state)) {
      world.say('Cooking needs a campfire nearby.', 2);
      audio.denied();
      return;
    }
    const message = craft(recipe, world.state);
    if (message) {
      world.state.stats.crafted += 1;
      world.say(message, 3);
      audio.craft();
      if (recipe.id === 'fire') audio.fire();
    }
  }

  let pendingAttack = null;
  let pendingCmd = { gather: false, eat: false };

  function handleClick(click) {
    if (!click) return;
    audio.unlock();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) {
      startGame();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    // A click on a craft row crafts it; anywhere else swings the axe that way.
    if (craftOpen) {
      for (const row of renderer.panelRects) {
        if (click.x >= row.x && click.x <= row.x + row.w && click.y >= row.y && click.y <= row.y + row.h) {
          tryCraft(listRecipes().indexOf(row.recipe));
          return;
        }
      }
    }
    const cam = cameraFor(world.state);
    const p = world.state.player;
    const wx = click.x + cam.x;
    const wy = click.y + cam.y;
    pendingAttack = Math.atan2(wy - p.y, wx - p.x);
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (click) handleClick(click);
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
      else if (screen === SCREEN_PLAY) {
        const mouse = input.mouse();
        const cam = cameraFor(world.state);
        const p = world.state.player;
        pendingAttack = Math.atan2(mouse.y + cam.y - p.y, mouse.x + cam.x - p.x);
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_CRAFT) craftOpen = !craftOpen;
    const recipeKey = recipeKeyFromActions(actions);
    if (recipeKey > 0 && craftOpen) tryCraft(recipeKey - 1);
    if (actions & ACTION_EAT || actions & ACTION_GATHER) {
      pendingCmd = {
        gather: Boolean(actions & ACTION_GATHER),
        eat: Boolean(actions & ACTION_EAT),
      };
    }
  }

  function step() {
    const move = input.moveVector();
    const cmd = {
      mx: move.x, my: move.y,
      gather: pendingCmd.gather, eat: pendingCmd.eat,
      attackAngle: pendingAttack,
    };
    pendingCmd = { gather: false, eat: false };
    pendingAttack = null;
    const events = world.step(STEP, cmd);
    playEvents(events);
    if (events & EVENT_OVER) endGame(Boolean(events & EVENT_WIN));
    else if (events & EVENT_HURT) announce('A wolf bit you.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) break;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, {
      screen,
      craftOpen,
      best,
      hint: hintFor(world.state, craftOpen),
    });
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberfall. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

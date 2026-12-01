// Painting: the clearing, its trees and fires, the wolves, the survivor, the night light, and
// the HUD in the same hand-drawn style as the world. Everything is canvas shapes — no images.
import { DAY_SECONDS, DAYS_TO_SURVIVE, FIRE, FONT, PALETTE, RECIPES, VIEW, WALL, WORLD } from './config.js';
import { phaseAt } from './world.js';
import { canAfford, nearFire } from './crafting.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const INV_ITEMS = [
  { key: 'wood', label: 'Wood' },
  { key: 'stone', label: 'Stone' },
  { key: 'berry', label: 'Berries' },
  { key: 'meat', label: 'Meat' },
  { key: 'cooked', label: 'Meal' },
  { key: 'cookedMeat', label: 'Roast' },
];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let cw = VIEW.width;
  let ch = VIEW.height;
  let dpr = 1;
  // The night veil lives on its own canvas: the dark is painted there and the light holes are
  // punched out of it, so cutting a hole never erases the world underneath.
  const lightCanvas = document.createElement('canvas');
  const lightCtx = lightCanvas.getContext('2d');
  /** The craft panel's clickable rows, refreshed every frame it is open. */
  const panelRects = [];

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cw = window.innerWidth;
    ch = window.innerHeight;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lightCanvas.width = Math.round(cw * dpr);
    lightCanvas.height = Math.round(ch * dpr);
    lightCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function camera(state) {
    const p = state.player;
    return {
      x: Math.min(WORLD.width - cw, Math.max(0, p.x - cw / 2)),
      y: Math.min(WORLD.height - ch, Math.max(0, p.y - ch / 2)),
    };
  }

  // ---- small drawing helpers ----

  function circle(x, y, r, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function text(str, x, y, size, color, align = 'left', weight = '700') {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function roundPanel(x, y, w, h, r = 10) {
    ctx.fillStyle = 'rgba(43,33,24,0.88)';
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.stroke();
  }

  function drawHeart(x, y, s, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.9);
    ctx.bezierCurveTo(x - s * 1.3, y, x - s * 0.6, y - s, x, y - s * 0.25);
    ctx.bezierCurveTo(x + s * 0.6, y - s, x + s * 1.3, y, x, y + s * 0.9);
    ctx.fill();
  }

  function drawItemIcon(kind, x, y, s) {
    if (kind === 'wood') {
      ctx.fillStyle = '#8a5a2b';
      ctx.fillRect(x - s, y - s * 0.5, s * 2, s);
      circle(x - s, y, s * 0.5, '#c89b5a');
      circle(x + s, y, s * 0.5, '#c89b5a');
    } else if (kind === 'stone') {
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.moveTo(x - s, y + s * 0.6);
      ctx.lineTo(x - s * 0.4, y - s * 0.7);
      ctx.lineTo(x + s * 0.7, y - s * 0.4);
      ctx.lineTo(x + s, y + s * 0.6);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'berry') {
      circle(x - s * 0.45, y, s * 0.55, PALETTE.berry);
      circle(x + s * 0.45, y - s * 0.2, s * 0.55, '#c62f36');
      circle(x, y + s * 0.45, s * 0.5, '#e5484d');
    } else if (kind === 'meat') {
      circle(x - s * 0.3, y, s * 0.7, '#d97b7b');
      ctx.strokeStyle = '#f5ecd7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + s * 0.4, y + s * 0.2);
      ctx.lineTo(x + s, y + s * 0.7);
      ctx.moveTo(x + s * 0.4, y + s * 0.2);
      ctx.lineTo(x + s * 0.9, y - s * 0.1);
      ctx.stroke();
    } else {
      // cooked meal / roast: a wooden bowl with something warm in it
      ctx.fillStyle = '#8a5a2b';
      ctx.beginPath();
      ctx.arc(x, y + s * 0.2, s * 0.9, 0, Math.PI);
      ctx.fill();
      circle(x - s * 0.3, y - s * 0.2, s * 0.45, kind === 'cookedMeat' ? '#a55a2a' : '#e8b34b');
      circle(x + s * 0.3, y - s * 0.25, s * 0.4, '#c97e2e');
    }
  }

  // ---- the world ----

  function drawGround(state, cam) {
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, cw, ch);
    // Mown patches and dirt, so the clearing does not read as flat green.
    for (let i = 0; i < 40; i += 1) {
      const gx = ((i * 397) % WORLD.width) - cam.x;
      const gy = ((i * 211) % WORLD.height) - cam.y;
      if (gx < -80 || gy < -80 || gx > cw + 80 || gy > ch + 80) continue;
      circle(gx, gy, 60 + (i % 5) * 18, i % 2 ? 'rgba(61,107,49,0.28)' : 'rgba(93,145,72,0.25)');
    }
    const pond = state.pond;
    ctx.fillStyle = PALETTE.water;
    ctx.beginPath();
    ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.ellipse(pond.x - cam.x - 30, pond.y - cam.y - 20, pond.rx * 0.55, pond.ry * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const d of state.decor) {
      const x = d.x - cam.x;
      const y = d.y - cam.y;
      if (x < -20 || y < -20 || x > cw + 20 || y > ch + 20) continue;
      if (d.kind === 'tuft') {
        ctx.strokeStyle = PALETTE.grassLight;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 5 * d.s, y);
        ctx.lineTo(x - 6 * d.s, y - 9 * d.s);
        ctx.moveTo(x, y);
        ctx.lineTo(x, y - 11 * d.s);
        ctx.moveTo(x + 5 * d.s, y);
        ctx.lineTo(x + 6 * d.s, y - 9 * d.s);
        ctx.stroke();
      } else if (d.kind === 'flower') {
        circle(x, y, 4 * d.s, '#e8b34b');
        circle(x, y, 2 * d.s, '#fff3c4');
      } else if (d.kind === 'mushroom') {
        ctx.fillStyle = '#e8e0d0';
        ctx.fillRect(x - 2, y - 4, 4, 6);
        circle(x, y - 4, 5 * d.s, '#c65a4a');
      } else {
        circle(x, y, 3 * d.s, 'rgba(0,0,0,0.18)');
      }
    }
  }

  function drawTree(x, y, node) {
    const s = node.hits > 0 ? 1 : 0.55;
    ctx.fillStyle = PALETTE.trunk;
    ctx.fillRect(x - 5, y - 14, 10, 18);
    circle(x, y - 26, 22 * s, PALETTE.tree);
    circle(x - 14, y - 14, 15 * s, PALETTE.treeLight);
    circle(x + 14, y - 16, 15 * s, PALETTE.tree);
    if (node.hits <= 0) {
      ctx.strokeStyle = 'rgba(245,236,215,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 8, y - 20);
      ctx.lineTo(x + 8, y - 30);
      ctx.stroke();
    }
  }

  function drawRock(x, y, node) {
    const s = node.hits > 0 ? 1 : 0.6;
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath();
    ctx.moveTo(x - 20 * s, y + 6);
    ctx.lineTo(x - 12 * s, y - 14 * s);
    ctx.lineTo(x + 10 * s, y - 16 * s);
    ctx.lineTo(x + 20 * s, y + 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.rockDark;
    ctx.beginPath();
    ctx.moveTo(x - 8 * s, y + 6);
    ctx.lineTo(x + 4 * s, y - 12 * s);
    ctx.lineTo(x + 20 * s, y + 6);
    ctx.closePath();
    ctx.fill();
  }

  function drawBush(x, y, node) {
    circle(x - 10, y - 4, 13, PALETTE.berryBush);
    circle(x + 10, y - 6, 13, '#356b3a');
    circle(x, y - 12, 14, PALETTE.berryBush);
    if (node.hits > 0) {
      circle(x - 12, y - 12, 3.5, PALETTE.berry);
      circle(x + 8, y - 14, 3.5, PALETTE.berry);
      circle(x + 2, y - 4, 3.5, '#ff7a7a');
    }
  }

  function drawFire(x, y, s) {
    // Warm glow even in daylight, so the campfire reads as a light source.
    const glow = ctx.createRadialGradient(x, y - 6, 4, x, y - 6, 90);
    glow.addColorStop(0, 'rgba(255,160,40,0.18)');
    glow.addColorStop(1, 'rgba(255,160,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y - 6, 90, 0, Math.PI * 2);
    ctx.fill();
    const flick = Math.sin(s.flame * 2.2) * 3;
    ctx.fillStyle = '#6e6e75';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      circle(x + Math.cos(a) * 16, y + Math.sin(a) * 8, 5, '#8d8d94');
    }
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 12, y - 2);
    ctx.lineTo(x + 12, y + 4);
    ctx.moveTo(x + 12, y - 2);
    ctx.lineTo(x - 12, y + 4);
    ctx.stroke();
    const h = 26 + flick;
    ctx.fillStyle = PALETTE.fireEdge;
    ctx.beginPath();
    ctx.moveTo(x - 11, y);
    ctx.quadraticCurveTo(x - 6, y - h, x, y - h - 8);
    ctx.quadraticCurveTo(x + 6, y - h, x + 11, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fireMid;
    ctx.beginPath();
    ctx.moveTo(x - 7, y);
    ctx.quadraticCurveTo(x - 4, y - h * 0.7, x, y - h * 0.7 - 5);
    ctx.quadraticCurveTo(x + 4, y - h * 0.7, x + 7, y);
    ctx.closePath();
    ctx.fill();
    circle(x, y - 4, 4, PALETTE.fireCore);
  }

  function drawWall(x, y, s) {
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(x - 26, y - 30, 52, 34);
    ctx.fillStyle = '#6b4a2b';
    for (let i = 0; i < 3; i += 1) ctx.fillRect(x - 26, y - 30 + i * 12, 52, 3);
    ctx.fillStyle = '#a5713a';
    ctx.beginPath();
    ctx.moveTo(x - 26, y - 30);
    ctx.lineTo(x - 18, y - 42);
    ctx.lineTo(x - 10, y - 30);
    ctx.moveTo(x - 6, y - 30);
    ctx.lineTo(x + 2, y - 42);
    ctx.lineTo(x + 10, y - 30);
    ctx.moveTo(x + 14, y - 30);
    ctx.lineTo(x + 22, y - 42);
    ctx.lineTo(x + 26, y - 30);
    ctx.fill();
    if (s.hp < 40) {
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 14, y - 28);
      ctx.lineTo(x + 4, y - 4);
      ctx.stroke();
    }
  }

  function drawTrap(x, y, s) {
    ctx.fillStyle = '#5d4a2f';
    ctx.beginPath();
    ctx.ellipse(x, y, 22, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    if (s.armed) {
      ctx.fillStyle = '#d8cfc0';
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x + i * 10 - 4, y + 4);
        ctx.lineTo(x + i * 10, y - 12);
        ctx.lineTo(x + i * 10 + 4, y + 4);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawPlayer(state, cam) {
    const p = state.player;
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const bob = p.moving ? Math.sin(p.walkPhase) * 2 : 0;
    const blink = p.invuln > 0 && Math.floor(p.invuln * 12) % 2 === 0;
    if (blink) ctx.globalAlpha = 0.45;
    // A soft gold halo, so the survivor reads at a glance in a still frame.
    const glow = ctx.createRadialGradient(x, y, 4, x, y, 40);
    glow.addColorStop(0, 'rgba(255,210,63,0.20)');
    glow.addColorStop(1, 'rgba(255,210,63,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 40, 0, Math.PI * 2);
    ctx.fill();
    // Shadow, cloak, hood, face, and the axe over one shoulder.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.cloak;
    ctx.beginPath();
    ctx.moveTo(x, y - 20 + bob);
    ctx.quadraticCurveTo(x - 15, y + 12, x - 11, y + 14);
    ctx.lineTo(x + 11, y + 14);
    ctx.quadraticCurveTo(x + 15, y + 12, x, y - 20 + bob);
    ctx.fill();
    circle(x, y - 16 + bob, 9, '#c98d4b');
    ctx.fillStyle = '#f0c98f';
    ctx.beginPath();
    ctx.arc(x, y - 15 + bob, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b2118';
    circle(x - 2.5, y - 16 + bob, 1.2, '#2b2118');
    circle(x + 2.5, y - 16 + bob, 1.2, '#2b2118');
    // The axe, raised while swinging.
    const swing = p.swingT > 0 ? (1 - p.swingT / 0.32) * Math.PI * 0.9 : 0;
    const ax = x + Math.cos(p.swingAngle) * 18;
    const ay = y + Math.sin(p.swingAngle) * 18 - 6;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(p.swingAngle + swing);
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(12, 0);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.moveTo(12, -6);
    ctx.lineTo(20, 0);
    ctx.lineTo(12, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // The gather chop, a small arc over the node being worked.
    if (p.gatherNode) {
      const g = p.gatherNode;
      const k = 1 - p.gatherT / 0.45;
      ctx.strokeStyle = 'rgba(255,210,63,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(g.x - cam.x, g.y - cam.y - 20, 14, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2);
      ctx.stroke();
    }
    // The swing arc, so a hit reads instantly.
    if (p.swingT > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, 52, p.swingAngle - 1.1, p.swingAngle + 1.1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawWolf(wolf, cam) {
    const x = wolf.x - cam.x;
    const y = wolf.y - cam.y;
    const run = Math.sin(wolf.phase * 9) * 3;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 16, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.wolf;
    ctx.beginPath();
    ctx.ellipse(x, y, 20, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    const hx = x + 20;
    ctx.beginPath();
    ctx.moveTo(hx - 6, y - 8);
    ctx.lineTo(hx + 8, y - 4);
    ctx.lineTo(hx - 6, y + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath();
    ctx.moveTo(hx - 4, y - 8);
    ctx.lineTo(hx - 1, y - 16);
    ctx.lineTo(hx + 2, y - 8);
    ctx.closePath();
    ctx.fill();
    // Glowing eyes, so the threat reads even at the edge of the firelight.
    ctx.fillStyle = 'rgba(255,77,77,0.35)';
    circle(hx + 2, y - 5, 5, 'rgba(255,77,77,0.35)');
    circle(hx + 6, y - 5, 2.2, '#ff5a4d');
    circle(hx + 0, y - 5, 2.2, '#ff5a4d');
    ctx.strokeStyle = PALETTE.wolfDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 18, y - 2);
    ctx.quadraticCurveTo(x - 28, y - 6 + run, x - 26, y - 12 + run);
    ctx.stroke();
    // Legs, mid-stride.
    ctx.strokeStyle = PALETTE.wolfDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 10, y + 8);
    ctx.lineTo(x - 10 + run * 0.5, y + 14);
    ctx.moveTo(x + 10, y + 8);
    ctx.lineTo(x + 10 - run * 0.5, y + 14);
    ctx.stroke();
    // Health pips above a wounded wolf.
    if (wolf.hp < 100) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(x - 16, y - 26, 32, 5);
      ctx.fillStyle = PALETTE.health;
      ctx.fillRect(x - 16, y - 26, 32 * (wolf.hp / 100), 5);
    }
  }

  function drawFloats(state, cam) {
    for (const f of state.floats) {
      ctx.globalAlpha = Math.min(1, f.life);
      text(f.text, f.x - cam.x, f.y - cam.y, 15, f.color, 'center');
    }
    ctx.globalAlpha = 1;
  }

  function drawRain(state, cam) {
    if (!state.raining) return;
    ctx.strokeStyle = 'rgba(180,200,230,0.5)';
    ctx.lineWidth = 1.5;
    const t = performance.now() / 16;
    ctx.beginPath();
    for (let i = 0; i < 70; i += 1) {
      const rx = ((i * 173 + t * 9) % (cw + 40)) - 20;
      const ry = ((i * 97 + t * 22) % (ch + 40)) - 20;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + 14);
    }
    ctx.stroke();
  }

  /** The night itself: a dark veil with holes of warm light around the player and each fire. */
  function drawLighting(state, cam) {
    const { darkness } = phaseAt(state.time);
    if (darkness <= 0.01) return;
    const p = state.player;
    lightCtx.clearRect(0, 0, cw, ch);
    lightCtx.globalCompositeOperation = 'source-over';
    lightCtx.fillStyle = `rgba(11,16,38,${(darkness * 0.8).toFixed(3)})`;
    lightCtx.fillRect(0, 0, cw, ch);
    lightCtx.globalCompositeOperation = 'destination-out';
    const holes = [{ x: p.x - cam.x, y: p.y - cam.y, r: 130 }];
    for (const s of state.structures) {
      if (s.kind !== 'fire') continue;
      holes.push({ x: s.x - cam.x, y: s.y - cam.y, r: state.raining ? FIRE.rainLightRadius : FIRE.lightRadius });
    }
    for (const h of holes) {
      const g = lightCtx.createRadialGradient(h.x, h.y, 10, h.x, h.y, h.r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.75)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = g;
      lightCtx.beginPath();
      lightCtx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      lightCtx.fill();
    }
    ctx.drawImage(lightCanvas, 0, 0, cw, ch);
    // Fireflies, only after dark.
    if (darkness > 0.4) {
      const t = performance.now() / 1000;
      for (let i = 0; i < 14; i += 1) {
        const fx = ((i * 311 + Math.sin(t * 0.7 + i) * 60) % cw + cw) % cw;
        const fy = ((i * 173 + Math.cos(t * 0.5 + i * 2) * 40) % ch + ch) % ch;
        ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 2 + i * 1.7);
        circle(fx, fy, 2.2, '#d8ff7a');
      }
      ctx.globalAlpha = 1;
    }
  }

  // ---- the HUD, in the same wood-and-parchment style as the world ----

  function drawBar(x, y, w, h, frac, color, label, icon) {
    roundPanel(x - 4, y - 4, w + 8, h + 8, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(0, w * frac), h);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x, y, w, 3);
    if (icon === 'heart') drawHeart(x - 16, y + h / 2 + 3, 8, PALETTE.health);
    else if (icon === 'berry') drawItemIcon('berry', x - 16, y + h / 2, 8);
    text(label, x + w + 10, y + h - 2, 14, PALETTE.text);
  }

  function drawHud(state, ui) {
    const p = state.player;
    const phase = phaseAt(state.time);
    // Top-left: health, hunger, day and the clock.
    drawBar(36, 26, 220, 18, p.health / 100, PALETTE.health, `Health ${Math.ceil(p.health)}`, 'heart');
    drawBar(36, 58, 220, 18, p.hunger / 100, PALETTE.hunger, `Hunger ${Math.ceil(p.hunger)}`, 'berry');
    roundPanel(16, 92, 240, 44, 10);
    const isNight = phase.name === 'night';
    circle(40, 114, 11, isNight ? '#d8d8e8' : '#ffd23f');
    if (isNight) {
      circle(45, 110, 9, 'rgba(43,33,24,0.9)');
    }
    text(`Day ${state.day} / ${DAYS_TO_SURVIVE}`, 60, 110, 16, PALETTE.text);
    text(phase.name[0].toUpperCase() + phase.name.slice(1), 60, 128, 12, PALETTE.muted);
    // The day's progress as a small arc around the sun/moon.
    ctx.strokeStyle = PALETTE.muted;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(40, 114, 17, -Math.PI / 2, -Math.PI / 2 + (state.time / DAY_SECONDS) * Math.PI * 2);
    ctx.stroke();
    if (state.raining) text('Rain — fires burn lower', 270, 122, 13, '#b9c8e8');

    // Top-right: the inventory, six slots with counts.
    const slotW = 64;
    const totalW = INV_ITEMS.length * slotW + 8;
    const ix = cw - totalW - 16;
    roundPanel(ix, 16, totalW, 64, 10);
    INV_ITEMS.forEach((item, i) => {
      const x = ix + 8 + i * slotW + slotW / 2;
      drawItemIcon(item.key, x, 42, 11);
      text(String(state.inv[item.key] ?? 0), x, 70, 14, PALETTE.text, 'center');
    });

    // Bottom: what to do next, and the last message.
    if (state.messageT > 0 && state.message) {
      text(state.message, cw / 2, ch - 64, 16, PALETTE.text, 'center');
    }
    text(ui.hint, cw / 2, ch - 28, 14, PALETTE.muted, 'center');
  }

  function drawCraftPanel(state) {
    panelRects.length = 0;
    const w = 340;
    const x = cw - w - 16;
    let y = 96;
    const rowH = 62;
    const h = 40 + RECIPES.length * rowH + 8;
    roundPanel(x, y, w, h, 12);
    text('CRAFT — spend to survive', x + 16, y + 26, 15, PALETTE.text);
    y += 40;
    RECIPES.forEach((recipe, i) => {
      const afford = canAfford(recipe, state.inv);
      const near = nearFire(recipe, state);
      const ok = afford && near;
      ctx.fillStyle = ok ? 'rgba(200,155,90,0.16)' : 'rgba(0,0,0,0.25)';
      ctx.fillRect(x + 8, y, w - 16, rowH - 6);
      text(`${recipe.key}. ${recipe.name}`, x + 16, y + 20, 15, ok ? PALETTE.text : PALETTE.muted);
      const cost = Object.entries(recipe.cost).map(([k, n]) => `${n} ${k}`).join(' + ');
      text(cost, x + w - 16, y + 20, 13, afford ? '#ffd23f' : '#c65a4a', 'right');
      text(recipe.note, x + 16, y + 42, 11, PALETTE.muted);
      if (!near && recipe.id.startsWith('cook')) text('needs a campfire', x + w - 16, y + 42, 11, '#c65a4a', 'right');
      panelRects.push({ recipe, x: x + 8, y, w: w - 16, h: rowH - 6 });
      y += rowH;
    });
    text('Click a recipe or press its number. C closes.', x + 16, y + 6, 11, PALETTE.muted);
  }

  // ---- screens ----

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(10,14,10,0.55)';
    ctx.fillRect(0, 0, cw, ch);
    const cx = cw / 2;
    text('EMBERFALL', cx, 190, 64, '#ffd23f', 'center');
    text('Survive until dawn of day five', cx, 226, 20, PALETTE.text, 'center');
    const lines = [
      'Gather wood, stone and berries by day. Build a campfire before dark.',
      'At night the wolves come — the firelight holds them back.',
      'Eat to keep your hunger up. Cook at the fire. Survive 5 dawns.',
      '',
      'WASD / arrows — move      E — gather      Click / Space — swing axe',
      'Q — eat      C — craft (fire, wall, trap, cooked meals)      P — pause',
    ];
    lines.forEach((line, i) => text(line, cx, 290 + i * 28, 16, i < 3 ? PALETTE.text : PALETTE.muted, 'center'));
    text(best > 1 ? `Best run: reached day ${best}` : 'Click or press Space to begin', cx, 500, 18, '#ffd23f', 'center');
  }

  function drawEnd(state, won) {
    ctx.fillStyle = won ? 'rgba(20,30,12,0.45)' : 'rgba(20,8,8,0.62)';
    ctx.fillRect(0, 0, cw, ch);
    const cx = cw / 2;
    if (won) {
      text('DAWN OF DAY FIVE', cx, 220, 44, '#ffd23f', 'center');
      text('You survived the emberfall. The clearing is yours.', cx, 262, 19, PALETTE.text, 'center');
    } else {
      text('THE EMBER FADES', cx, 220, 44, '#ff6b5e', 'center');
      text(state.cause === 'hunger' ? 'Hunger took you before the wolves could.' : 'The wolves took you in the dark.', cx, 262, 19, PALETTE.text, 'center');
    }
    const s = state.stats;
    text(`Reached day ${state.day}  ·  Gathered ${s.gathered}  ·  Crafted ${s.crafted}  ·  Wolves slain ${s.kills}`, cx, 320, 16, PALETTE.text, 'center');
    text('Click or press Space to try again', cx, 380, 17, '#ffd23f', 'center');
  }

  /** Paint one frame. `ui` carries the screen, the craft panel state and the hint line. */
  function draw(state, ui) {
    ctx.clearRect(0, 0, cw, ch);
    const cam = camera(state);
    drawGround(state, cam);
    // Everything that stands on the ground, painted back to front.
    const drawables = [];
    for (const node of state.nodes) drawables.push({ y: node.y, fn: () => {
      const x = node.x - cam.x; const y = node.y - cam.y;
      if (node.kind === 'tree') drawTree(x, y, node);
      else if (node.kind === 'rock') drawRock(x, y, node);
      else drawBush(x, y, node);
    } });
    for (const s of state.structures) drawables.push({ y: s.y, fn: () => {
      const x = s.x - cam.x; const y = s.y - cam.y;
      if (s.kind === 'fire') drawFire(x, y, s);
      else if (s.kind === 'wall') drawWall(x, y, s);
      else drawTrap(x, y, s);
    } });
    for (const wolf of state.wolves) drawables.push({ y: wolf.y, fn: () => drawWolf(wolf, cam) });
    drawables.push({ y: state.player.y, fn: () => drawPlayer(state, cam) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.fn();
    // Embers rising from the fires.
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life);
      circle(pt.x - cam.x, pt.y - cam.y, 2, '#ffb347');
    }
    ctx.globalAlpha = 1;
    drawFloats(state, cam);
    drawRain(state, cam);
    drawLighting(state, cam);
    if (ui.screen === SCREEN_PLAY || ui.screen === SCREEN_PAUSED) {
      drawHud(state, ui);
      if (ui.craftOpen) drawCraftPanel(state);
      if (ui.screen === SCREEN_PAUSED) {
        ctx.fillStyle = 'rgba(10,14,10,0.6)';
        ctx.fillRect(0, 0, cw, ch);
        text('PAUSED', cw / 2, ch / 2 - 10, 40, PALETTE.text, 'center');
        text('P or Esc to continue', cw / 2, ch / 2 + 26, 16, PALETTE.muted, 'center');
      }
    } else if (ui.screen === SCREEN_TITLE) {
      drawTitle(state, ui.best);
    } else if (ui.screen === SCREEN_OVER) {
      drawEnd(state, false);
    } else if (ui.screen === SCREEN_WIN) {
      drawEnd(state, true);
    }
  }

  return { draw, panelRects, viewSize: () => ({ width: cw, height: ch }) };
}

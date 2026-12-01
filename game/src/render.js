// Everything the player sees: the valley by day and by night, the survivor, the wolves,
// campfire light punched through the dark, rain, the HUD (health, hunger, inventory,
// day clock, minimap) and the title / pause / game-over screens. Canvas 2D only,
// every shape drawn in code — no image files.
import { CLOCK, CRAFT, PLAYER, VIEW, WOLF, WORLD } from './config.js';
import { scoreOf } from './world.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT = '"Segoe UI", system-ui, sans-serif';
const TAU = Math.PI * 2;

/** Camera top-left for a state: follows the player, clamped to the valley. */
export function cameraOf(state) {
  const p = state.player;
  return {
    x: Math.min(Math.max(p.x - VIEW.width / 2, 0), WORLD.width - VIEW.width),
    y: Math.min(Math.max(p.y - VIEW.height / 2, 0), WORLD.height - VIEW.height),
  };
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');
  const darkCanvas = document.createElement('canvas');
  darkCanvas.width = VIEW.width;
  darkCanvas.height = VIEW.height;
  const darkCtx = darkCanvas.getContext('2d');
  const starRandom = createRandom(99);
  const stars = Array.from({ length: 110 }, () => ({
    x: starRandom.range(0, VIEW.width),
    y: starRandom.range(0, VIEW.height),
    r: starRandom.range(0.6, 1.8),
  }));
  let frame = 0;

  function drawGround(state, cam) {
    ctx.fillStyle = '#5d8a4a';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Mown patches of slightly different grass, fixed by each tuft's seed.
    for (const d of state.decor) {
      const x = d.x - cam.x;
      const y = d.y - cam.y;
      if (x < -30 || y < -30 || x > VIEW.width + 30 || y > VIEW.height + 30) continue;
      if (d.kind === 0) {
        ctx.strokeStyle = 'rgba(46,84,36,0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = -1; i <= 1; i += 1) {
          ctx.moveTo(x + i * 3, y);
          ctx.lineTo(x + i * 3 + Math.sin(d.seed + i) * 3, y - 7 - (i === 0 ? 2 : 0));
        }
        ctx.stroke();
      } else if (d.kind === 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ffd94d';
        ctx.beginPath();
        ctx.arc(x, y, 1.1, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(70,104,52,0.35)';
        ctx.beginPath();
        ctx.ellipse(x, y, 16, 7, d.seed, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawPond(state, cam) {
    const pond = state.pond;
    const x = pond.x - cam.x;
    const y = pond.y - cam.y;
    ctx.fillStyle = '#c2b280';
    ctx.beginPath();
    ctx.ellipse(x, y, pond.rx + 10, pond.ry + 10, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#4a7fa5';
    ctx.beginPath();
    ctx.ellipse(x, y, pond.rx, pond.ry, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      const wob = Math.sin(frame * 0.03 + i * 2.1) * 8;
      ctx.beginPath();
      ctx.ellipse(x + wob, y - 20 + i * 22, 46 - i * 8, 7, 0, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  }

  function shadow(x, y, rx, ry) {
    ctx.fillStyle = 'rgba(20,30,16,0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();
  }

  function drawTree(tree, cam) {
    const x = tree.x - cam.x;
    const y = tree.y - cam.y;
    if (x < -70 || y < -90 || x > VIEW.width + 70 || y > VIEW.height + 70) return;
    if (!tree.active) {
      shadow(x, y + 4, 12, 5);
      ctx.fillStyle = '#8a6a44';
      ctx.fillRect(x - 7, y - 3, 14, 8);
      ctx.fillStyle = '#a8845c';
      ctx.beginPath();
      ctx.ellipse(x, y - 3, 7, 3, 0, 0, TAU);
      ctx.fill();
      return;
    }
    const s = tree.size;
    const sway = Math.sin(frame * 0.02 + tree.sway) * 1.6;
    shadow(x, y + 6, 24 * s, 8 * s);
    ctx.fillStyle = '#6e4f30';
    ctx.fillRect(x - 4 * s, y - 14 * s, 8 * s, 18 * s);
    const greens = ['#2f6b2f', '#3a7d38', '#478f42'];
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.arc(x + sway * (i + 1) * 0.5, y - 22 * s - i * 10 * s, (24 - i * 4) * s, 0, TAU);
      ctx.fill();
    }
    if (tree.hits < 3) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('●'.repeat(tree.hits), x, y - 58 * s);
    }
  }

  function drawRock(rock, cam) {
    const x = rock.x - cam.x;
    const y = rock.y - cam.y;
    if (x < -50 || y < -50 || x > VIEW.width + 50 || y > VIEW.height + 50) return;
    if (!rock.active) {
      ctx.fillStyle = '#8d949c';
      ctx.beginPath();
      ctx.ellipse(x, y + 3, 9, 4, 0, 0, TAU);
      ctx.fill();
      return;
    }
    const s = rock.size;
    shadow(x, y + 6, 18 * s, 6 * s);
    ctx.fillStyle = '#9aa1a9';
    ctx.beginPath();
    ctx.moveTo(x - 16 * s, y + 6 * s);
    ctx.lineTo(x - 9 * s, y - 10 * s);
    ctx.lineTo(x + 3 * s, y - 15 * s);
    ctx.lineTo(x + 15 * s, y - 5 * s);
    ctx.lineTo(x + 16 * s, y + 6 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7c848e';
    ctx.beginPath();
    ctx.moveTo(x + 3 * s, y - 15 * s);
    ctx.lineTo(x + 15 * s, y - 5 * s);
    ctx.lineTo(x + 16 * s, y + 6 * s);
    ctx.lineTo(x + 4 * s, y + 6 * s);
    ctx.closePath();
    ctx.fill();
    if (rock.hits < 3) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('●'.repeat(rock.hits), x, y - 22 * s);
    }
  }

  function drawBush(bush, cam) {
    const x = bush.x - cam.x;
    const y = bush.y - cam.y;
    if (x < -40 || y < -40 || x > VIEW.width + 40 || y > VIEW.height + 40) return;
    const s = bush.size;
    shadow(x, y + 5, 16 * s, 6 * s);
    ctx.fillStyle = '#3f7d3a';
    ctx.beginPath();
    ctx.arc(x, y - 4 * s, 14 * s, 0, TAU);
    ctx.arc(x - 9 * s, y, 10 * s, 0, TAU);
    ctx.arc(x + 9 * s, y, 10 * s, 0, TAU);
    ctx.fill();
    if (bush.berries) {
      ctx.fillStyle = '#e5484d';
      const spots = [[-6, -8], [4, -11], [8, -2], [-2, -3], [-9, -1]];
      for (const [dx, dy] of spots) {
        ctx.beginPath();
        ctx.arc(x + dx * s, y + dy * s, 2.6 * s, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawCampfire(fire, cam) {
    const x = fire.x - cam.x;
    const y = fire.y - cam.y;
    shadow(x, y + 5, 20, 7);
    ctx.strokeStyle = '#5d4326';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 13, y + 4);
    ctx.lineTo(x + 11, y - 2);
    ctx.moveTo(x + 13, y + 4);
    ctx.lineTo(x - 11, y - 2);
    ctx.stroke();
    ctx.fillStyle = '#8d949c';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * TAU + fire.seed;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 17, y + Math.sin(a) * 8, 3.4, 0, TAU);
      ctx.fill();
    }
    const flick = 1 + Math.sin(frame * 0.35 + fire.seed) * 0.12 + Math.sin(frame * 0.9) * 0.05;
    const flame = (r, color, dy) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y - dy, r * 0.62 * flick, r * flick, 0, 0, TAU);
      ctx.fill();
    };
    flame(19, '#e85d1f', 10);
    flame(13.5, '#f59e2c', 12);
    flame(7.5, '#ffd94d', 15);
    // Smoke puffs drifting up.
    ctx.fillStyle = 'rgba(210,210,210,0.35)';
    for (let i = 0; i < 3; i += 1) {
      const t = ((frame * 0.008 + i / 3 + fire.seed) % 1);
      ctx.beginPath();
      ctx.arc(x + Math.sin(t * 9 + fire.seed) * 5, y - 22 - t * 34, 3 + t * 6, 0, TAU);
      ctx.fill();
    }
  }

  function drawWolf(wolf, cam) {
    const x = wolf.x - cam.x;
    const y = wolf.y - cam.y;
    if (x < -50 || y < -50 || x > VIEW.width + 50 || y > VIEW.height + 50) return;
    shadow(x, y + 8, 17, 6);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(wolf.facing);
    const legSwing = Math.sin(wolf.walkPhase) * 4;
    ctx.strokeStyle = '#4c5157';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(8, 5); ctx.lineTo(10 + legSwing, 11);
    ctx.moveTo(8, -5); ctx.lineTo(10 - legSwing, -11);
    ctx.moveTo(-9, 5); ctx.lineTo(-11 - legSwing, 11);
    ctx.moveTo(-9, -5); ctx.lineTo(-11 + legSwing, -11);
    ctx.stroke();
    ctx.fillStyle = wolf.hurtFlash > 0 ? '#c9ced4' : '#6b7178';
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 8.5, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(-26, -3 + Math.sin(wolf.walkPhase * 0.6) * 2);
    ctx.lineTo(-17, 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7d838b';
    ctx.beginPath();
    ctx.arc(15, 0, 7.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#5d6268';
    ctx.beginPath();
    ctx.moveTo(11, -6); ctx.lineTo(14, -12); ctx.lineTo(17, -6);
    ctx.moveTo(11, 6); ctx.lineTo(14, 12); ctx.lineTo(17, 6);
    ctx.fill();
    ctx.fillStyle = '#3c4046';
    ctx.beginPath();
    ctx.ellipse(21, 0, 4, 2.6, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    drawWolfEyes(wolf, cam);
    if (wolf.hp < WOLF.health) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x - 14, y - 22, 28, 4);
      ctx.fillStyle = '#e5484d';
      ctx.fillRect(x - 14, y - 22, 28 * (wolf.hp / WOLF.health), 4);
    }
  }

  /** Wolf eyes, drawn again after the darkness so the threat reads in the night. */
  function drawWolfEyes(wolf, cam) {
    const x = wolf.x - cam.x;
    const y = wolf.y - cam.y;
    if (x < -50 || y < -50 || x > VIEW.width + 50 || y > VIEW.height + 50) return;
    const ex = x + Math.cos(wolf.facing) * 15;
    const ey = y + Math.sin(wolf.facing) * 15;
    const px = -Math.sin(wolf.facing) * 3.2;
    const py = Math.cos(wolf.facing) * 3.2;
    ctx.fillStyle = 'rgba(255,223,94,0.35)';
    ctx.beginPath();
    ctx.arc(ex, ey, 6.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffdf5e';
    ctx.beginPath();
    ctx.arc(ex - px, ey - py, 1.9, 0, TAU);
    ctx.arc(ex + px, ey + py, 1.9, 0, TAU);
    ctx.fill();
  }

  function drawPlayer(state, cam) {
    const p = state.player;
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    shadow(x, y + 12, 14, 5);
    const bob = p.moving ? Math.sin(p.walkPhase) * 1.6 : 0;
    // Legs.
    ctx.strokeStyle = '#4a3b2c';
    ctx.lineWidth = 4;
    const legSwing = p.moving ? Math.sin(p.walkPhase) * 5 : 0;
    ctx.beginPath();
    ctx.moveTo(x - 3, y + 4 + bob * 0.3); ctx.lineTo(x - 3 + legSwing, y + 12);
    ctx.moveTo(x + 3, y + 4 + bob * 0.3); ctx.lineTo(x + 3 - legSwing, y + 12);
    ctx.stroke();
    // Body: a green-hooded survivor.
    ctx.fillStyle = p.hurtTimer > 0 ? '#d66' : '#38618c';
    ctx.beginPath();
    ctx.ellipse(x, y + bob * 0.4, 9.5, 11, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f2c79b';
    ctx.beginPath();
    ctx.arc(x, y - 10 + bob * 0.4, 6.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#2e5d33';
    ctx.beginPath();
    ctx.arc(x, y - 12 + bob * 0.4, 6.8, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    // Tool arm swings toward the facing direction.
    const swingAngle = p.facing + (p.swingAnim > 0 ? (1 - p.swingAnim) * 1.9 - 0.95 : 0.5);
    const handX = x + Math.cos(swingAngle) * 13;
    const handY = y + bob * 0.4 + Math.sin(swingAngle) * 13;
    ctx.strokeStyle = '#38618c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y + bob * 0.4);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    if (state.hasAxe) {
      ctx.strokeStyle = '#8a6a44';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.lineTo(handX + Math.cos(swingAngle) * 10, handY + Math.sin(swingAngle) * 10);
      ctx.stroke();
      ctx.fillStyle = '#aab2ba';
      ctx.beginPath();
      ctx.arc(handX + Math.cos(swingAngle) * 12, handY + Math.sin(swingAngle) * 12, 4.5, 0, TAU);
      ctx.fill();
    }
    if (p.swingAnim > 0.55) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, PLAYER.reach * 0.8, p.facing - 0.7, p.facing + 0.7);
      ctx.stroke();
    }
  }

  function drawFloaters(state, cam) {
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    for (const f of state.floaters) {
      ctx.globalAlpha = Math.min(1, f.life);
      ctx.fillStyle = f.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 3;
      const x = f.x - cam.x;
      const y = f.y - cam.y;
      ctx.strokeText(f.text, x, y);
      ctx.fillText(f.text, x, y);
    }
    ctx.globalAlpha = 1;
  }

  function drawDarkness(state, cam) {
    if (state.darkness <= 0.01) return;
    darkCtx.clearRect(0, 0, VIEW.width, VIEW.height);
    darkCtx.fillStyle = `rgba(6,8,34,${0.84 * state.darkness})`;
    darkCtx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Stars show through the night sky.
    darkCtx.globalCompositeOperation = 'destination-out';
    darkCtx.fillStyle = 'rgba(0,0,0,0.5)';
    for (const s of stars) {
      darkCtx.beginPath();
      darkCtx.arc(s.x, s.y, s.r, 0, TAU);
      darkCtx.fill();
    }
    const punch = (x, y, r, strength) => {
      const grad = darkCtx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(0,0,0,${strength})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      darkCtx.fillStyle = grad;
      darkCtx.beginPath();
      darkCtx.arc(x, y, r, 0, TAU);
      darkCtx.fill();
    };
    for (const fire of state.campfires) {
      punch(fire.x - cam.x, fire.y - cam.y, CRAFT.fireRadius * 1.25, 0.96);
    }
    punch(state.player.x - cam.x, state.player.y - cam.y, 105, 0.55);
    darkCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(darkCanvas, 0, 0);
    // Warm glow over each fire.
    ctx.globalCompositeOperation = 'lighter';
    for (const fire of state.campfires) {
      const x = fire.x - cam.x;
      const y = fire.y - cam.y;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, CRAFT.fireRadius);
      grad.addColorStop(0, 'rgba(255,150,50,0.20)');
      grad.addColorStop(1, 'rgba(255,150,50,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, CRAFT.fireRadius, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawRain(state) {
    if (!state.raining) return;
    ctx.strokeStyle = 'rgba(180,205,235,0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 90; i += 1) {
      const x = ((i * 173 + frame * 9) % (VIEW.width + 40)) - 20;
      const y = ((i * 311 + frame * 17) % (VIEW.height + 30)) - 15;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4, y + 13);
    }
    ctx.stroke();
  }

  function bar(x, y, w, h, frac, color, label) {
    ctx.fillStyle = 'rgba(12,16,10,0.72)';
    ctx.beginPath();
    ctx.roundRect(x - 3, y - 3, w + 6, h + 6, 6);
    ctx.fill();
    ctx.fillStyle = '#2c332a';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(0, w * Math.min(1, frac)), h);
    ctx.fillStyle = '#fff';
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + h - 3);
  }

  function drawItemIcon(kind, x, y) {
    if (kind === 'wood') {
      ctx.fillStyle = '#a8845c';
      ctx.beginPath();
      ctx.ellipse(x, y, 11, 5.5, -0.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#c9a26b';
      ctx.beginPath();
      ctx.ellipse(x - 8, y + 3, 4, 3.4, -0.4, 0, TAU);
      ctx.fill();
    } else if (kind === 'stone') {
      ctx.fillStyle = '#9aa1a9';
      ctx.beginPath();
      ctx.moveTo(x - 9, y + 5);
      ctx.lineTo(x - 4, y - 6);
      ctx.lineTo(x + 5, y - 7);
      ctx.lineTo(x + 9, y + 5);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'berry') {
      ctx.fillStyle = '#e5484d';
      ctx.beginPath();
      ctx.arc(x - 4, y + 2, 4.6, 0, TAU);
      ctx.arc(x + 4, y + 2, 4.6, 0, TAU);
      ctx.arc(x, y - 3, 4.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#3f7d3a';
      ctx.beginPath();
      ctx.ellipse(x + 2, y - 8, 4, 2, 0.5, 0, TAU);
      ctx.fill();
    } else if (kind === 'axe') {
      ctx.strokeStyle = '#8a6a44';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(x - 7, y + 8);
      ctx.lineTo(x + 6, y - 6);
      ctx.stroke();
      ctx.fillStyle = '#aab2ba';
      ctx.beginPath();
      ctx.arc(x + 7, y - 7, 5, 0, TAU);
      ctx.fill();
    } else if (kind === 'fire') {
      ctx.fillStyle = '#f59e2c';
      ctx.beginPath();
      ctx.ellipse(x, y, 6, 9, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.ellipse(x, y + 2, 3.4, 5, 0, 0, TAU);
      ctx.fill();
    }
  }

  function drawInventory(state) {
    const inv = state.inventory;
    const slots = [
      { kind: 'wood', label: 'Wood', count: inv.wood },
      { kind: 'stone', label: 'Stone', count: inv.stone },
      { kind: 'berry', label: 'Berry', count: inv.berry, hint: 'Q eat' },
      { kind: 'fire', label: 'Campfire', count: null, hint: inv.wood >= CRAFT.campfire.wood && inv.stone >= CRAFT.campfire.stone ? 'C build!' : 'C: 5W 3S' },
      { kind: 'axe', label: state.hasAxe ? 'Axe ✓' : 'Axe', count: null, hint: state.hasAxe ? 'crafted' : 'X: 3W 2S' },
    ];
    const slotW = 102;
    const slotH = 56;
    const totalW = slots.length * slotW + (slots.length - 1) * 8;
    const startX = (VIEW.width - totalW) / 2;
    const y = VIEW.height - slotH - 14;
    slots.forEach((slot, i) => {
      const x = startX + i * (slotW + 8);
      const ready = (slot.kind === 'fire' && inv.wood >= CRAFT.campfire.wood && inv.stone >= CRAFT.campfire.stone) ||
        (slot.kind === 'axe' && !state.hasAxe && inv.wood >= CRAFT.axe.wood && inv.stone >= CRAFT.axe.stone);
      ctx.fillStyle = ready ? 'rgba(84,62,20,0.88)' : 'rgba(14,18,12,0.78)';
      ctx.strokeStyle = ready ? '#ffc46b' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = ready ? 2 : 1;
      ctx.beginPath();
      ctx.roundRect(x, y, slotW, slotH, 8);
      ctx.fill();
      ctx.stroke();
      drawItemIcon(slot.kind, x + 19, y + 20);
      ctx.fillStyle = '#fff';
      ctx.font = `bold 12.5px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(slot.count === null ? slot.label : `${slot.label} ×${slot.count}`, x + 34, y + 25);
      if (slot.hint) {
        ctx.fillStyle = ready ? '#ffd479' : 'rgba(255,255,255,0.65)';
        ctx.font = `11px ${FONT}`;
        ctx.fillText(slot.hint, x + 8, y + slotH - 7);
      }
    });
  }

  function drawMinimap(state) {
    const w = 168;
    const h = 112;
    const x = VIEW.width - w - 14;
    const y = 14;
    ctx.fillStyle = 'rgba(20,32,18,0.8)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.stroke();
    const sx = w / WORLD.width;
    const sy = h / WORLD.height;
    ctx.fillStyle = '#4a7fa5';
    ctx.beginPath();
    ctx.ellipse(x + state.pond.x * sx, y + state.pond.y * sy, state.pond.rx * sx, state.pond.ry * sy, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffb347';
    for (const fire of state.campfires) {
      ctx.beginPath();
      ctx.arc(x + fire.x * sx, y + fire.y * sy, 3, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#ff5a4d';
    for (const wolf of state.wolves) {
      ctx.beginPath();
      ctx.arc(x + wolf.x * sx, y + wolf.y * sy, 2.6, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x + state.player.x * sx, y + state.player.y * sy, 3.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    const cam = cameraOf(state);
    ctx.strokeRect(x + cam.x * sx, y + cam.y * sy, VIEW.width * sx, VIEW.height * sy);
  }

  function drawClock(state) {
    const cx = VIEW.width / 2;
    const y = 34;
    ctx.fillStyle = 'rgba(12,16,10,0.72)';
    ctx.beginPath();
    ctx.roundRect(cx - 118, 10, 236, 48, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `bold 17px ${FONT}`;
    ctx.textAlign = 'center';
    const label = state.isNight ? `Night ${state.day}` : `Day ${state.day}`;
    ctx.fillText(label, cx, y + 2);
    // Sun/moon travelling across a small arc.
    const arcY = y + 16;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, arcY + 6, 62, Math.PI, TAU);
    ctx.stroke();
    const t = state.isNight
      ? (state.phase - CLOCK.dayFraction) / (1 - CLOCK.dayFraction)
      : state.phase / CLOCK.dayFraction;
    const angle = Math.PI + t * Math.PI;
    const px = cx + Math.cos(angle) * 62;
    const py = arcY + 6 + Math.sin(angle) * 62 * 0.42;
    if (state.isNight) {
      ctx.fillStyle = '#e8ecf4';
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(12,16,10,0.9)';
      ctx.beginPath();
      ctx.arc(px + 3, py - 2, 5, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.arc(px, py, 6.5, 0, TAU);
      ctx.fill();
    }
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(state.isNight ? 'wolves hunt — stay by the fire' : 'gather before dark', cx, arcY + 26);
  }

  function drawHud(state, best) {
    const p = state.player;
    bar(16, 16, 210, 16, p.health / PLAYER.maxHealth, p.health > 30 ? '#e5484d' : '#ff7a3c', `♥ Health ${Math.ceil(p.health)}`);
    bar(16, 42, 210, 16, p.hunger / PLAYER.maxHunger, '#f59e2c', `Hunger ${Math.ceil(p.hunger)}`);
    ctx.fillStyle = 'rgba(12,16,10,0.72)';
    ctx.beginPath();
    ctx.roundRect(16, 68, 216, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`Score ${scoreOf(state)}   Best ${Math.max(best, scoreOf(state))}`, 26, 86);
    drawClock(state);
    drawMinimap(state);
    drawInventory(state);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('WASD move · Space/click chop & fight · Q eat · C campfire · X axe · P pause', VIEW.width - 14, VIEW.height - 84);
    if (p.hurtTimer > 0.45) {
      ctx.fillStyle = 'rgba(200,30,20,0.18)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    if (p.hunger <= 0) {
      ctx.fillStyle = '#ffb3a0';
      ctx.font = `bold 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('Starving! Eat a berry (Q)', VIEW.width / 2, 96);
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(10,14,8,0.86)';
    ctx.strokeStyle = 'rgba(255,196,107,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.stroke();
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(8,12,6,0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(VIEW.width / 2 - 330, 120, 660, 430);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffc46b';
    ctx.font = `bold 54px ${FONT}`;
    ctx.fillText('EMBERFALL WILDS', VIEW.width / 2, 200);
    ctx.fillStyle = '#e8f0e2';
    ctx.font = `17px ${FONT}`;
    const lines = [
      'Stranded in a wild valley. Gather by day — survive by night.',
      '',
      'Move: WASD / arrow keys      Aim: mouse',
      'Chop, mine & fight: hold Space or mouse button',
      'Eat a berry: Q      Build campfire: C  (5 wood + 3 stone)',
      'Craft stone axe: X  (3 wood + 2 stone)      Pause: P',
      '',
      'Wolves hunt after dark. Firelight keeps them back and heals you.',
      'Hunger never stops. Eat, or starve.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 246 + i * 26));
    ctx.fillStyle = '#ffd479';
    ctx.font = `bold 21px ${FONT}`;
    ctx.fillText('Press Space or click to begin', VIEW.width / 2, 510);
    if (best > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = `15px ${FONT}`;
      ctx.fillText(`Best score: ${best}`, VIEW.width / 2, 538);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,12,6,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(VIEW.width / 2 - 200, 270, 400, 160);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = `bold 34px ${FONT}`;
    ctx.fillText('Paused', VIEW.width / 2, 340);
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('Press P or Space to keep surviving', VIEW.width / 2, 380);
  }

  function drawGameOver(state, best) {
    ctx.fillStyle = 'rgba(20,6,4,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(VIEW.width / 2 - 290, 170, 580, 360);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff8a7a';
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText('THE WILDS CLAIM YOU', VIEW.width / 2, 240);
    ctx.fillStyle = '#e8f0e2';
    ctx.font = `19px ${FONT}`;
    const minutes = Math.floor(state.time / 60);
    const seconds = Math.floor(state.time % 60);
    const rows = [
      `Survived ${state.day} day${state.day === 1 ? '' : 's'}  (${minutes}:${String(seconds).padStart(2, '0')})`,
      `Gathered ${state.stats.gathered} things · built ${state.stats.built} · wolves driven off ${state.stats.kills}`,
      `Score ${scoreOf(state)}`,
      `Best ${Math.max(best, scoreOf(state))}`,
    ];
    rows.forEach((row, i) => ctx.fillText(row, VIEW.width / 2, 296 + i * 34));
    ctx.fillStyle = '#ffd479';
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('Press Space or click to try again', VIEW.width / 2, 486);
  }

  function draw(state, screen, best) {
    frame += 1;
    const cam = cameraOf(state);
    drawGround(state, cam);
    drawPond(state, cam);
    // Everything standing on the ground, drawn back-to-front.
    const standing = [];
    for (const t of state.trees) standing.push({ y: t.y, draw: () => drawTree(t, cam) });
    for (const r of state.rocks) standing.push({ y: r.y, draw: () => drawRock(r, cam) });
    for (const b of state.bushes) standing.push({ y: b.y, draw: () => drawBush(b, cam) });
    for (const f of state.campfires) standing.push({ y: f.y, draw: () => drawCampfire(f, cam) });
    for (const w of state.wolves) standing.push({ y: w.y, draw: () => drawWolf(w, cam) });
    standing.push({ y: state.player.y, draw: () => drawPlayer(state, cam) });
    standing.sort((a, b) => a.y - b.y);
    for (const item of standing) item.draw();
    drawFloaters(state, cam);
    drawDarkness(state, cam);
    // After dark the wolves stay readable as dim shapes with shining eyes,
    // so the threat is visible before it reaches the firelight.
    if (state.darkness > 0.25) {
      ctx.globalAlpha = 0.82;
      for (const wolf of state.wolves) drawWolf(wolf, cam);
      ctx.globalAlpha = 1;
      for (const wolf of state.wolves) drawWolfEyes(wolf, cam);
    }
    drawRain(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state, best);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawGameOver(state, best);
  }

  return { draw };
}

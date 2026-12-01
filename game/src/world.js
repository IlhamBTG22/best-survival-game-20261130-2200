// The valley and everything in it: world generation, the day-night clock, gathering,
// crafting, hunger and health, and the wolves that come at night. Pure simulation —
// no drawing, no sound, no DOM — stepped in fixed slices by main.js and by the
// screenshot scenes in shots.js.
import { CLOCK, CRAFT, FOOD, GATHER, PLAYER, SCORE, WOLF, WORLD } from './config.js';

export const EVENT_GATHER = 1;
export const EVENT_EAT = 2;
export const EVENT_CRAFT = 4;
export const EVENT_HURT = 8;
export const EVENT_WOLF_DOWN = 16;
export const EVENT_NIGHT = 32;
export const EVENT_DAWN = 64;
export const EVENT_OVER = 128;
export const EVENT_SWING = 256;

const TAU = Math.PI * 2;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/** The score a state is worth: time survived, days seen, wolves driven off, things gathered. */
export function scoreOf(state) {
  return (
    Math.floor(state.time) +
    (state.day - 1) * SCORE.perDay +
    state.stats.kills * SCORE.perWolf +
    state.stats.gathered * SCORE.perGather
  );
}

/** How dark it is (0 = full day, 1 = deep night) for a position inside the day-night cycle. */
export function darknessAt(phase) {
  const dayEnd = CLOCK.dayFraction;
  const twilight = CLOCK.twilightSeconds / CLOCK.cycleSeconds;
  if (phase < dayEnd - twilight) return 0;
  if (phase < dayEnd) return (phase - (dayEnd - twilight)) / twilight;
  if (phase < 1 - twilight) return 1;
  return 1 - (phase - (1 - twilight)) / twilight;
}

export function createWorld(random) {
  const state = {
    time: 0,
    day: 1,
    phase: 0.12,
    darkness: 0,
    isNight: false,
    raining: false,
    player: null,
    inventory: { wood: 0, stone: 0, berry: 0 },
    hasAxe: false,
    campfires: [],
    trees: [],
    rocks: [],
    bushes: [],
    wolves: [],
    floaters: [],
    pond: null,
    decor: [],
    stats: { gathered: 0, kills: 0, built: 0 },
    dead: false,
  };

  function scatter(count, minGap, avoidCentre) {
    const placed = [];
    let guard = 0;
    while (placed.length < count && guard < count * 40) {
      guard += 1;
      const x = random.range(50, WORLD.width - 50);
      const y = random.range(50, WORLD.height - 50);
      if (avoidCentre && dist2(x, y, WORLD.width / 2, WORLD.height / 2) < 190 * 190) continue;
      if (state.pond && insidePond(x, y, 26)) continue;
      let ok = true;
      for (const p of placed) {
        if (dist2(x, y, p.x, p.y) < minGap * minGap) { ok = false; break; }
      }
      if (ok) placed.push({ x, y });
    }
    return placed;
  }

  function insidePond(x, y, pad) {
    const p = state.pond;
    const dx = (x - p.x) / (p.rx + pad);
    const dy = (y - p.y) / (p.ry + pad);
    return dx * dx + dy * dy < 1;
  }

  function generate() {
    state.pond = { x: WORLD.width * 0.78, y: WORLD.height * 0.3, rx: 210, ry: 130 };
    state.trees = scatter(95, 64, true).map((p) => ({
      x: p.x, y: p.y, r: 16, hits: GATHER.treeHits, active: true, respawn: 0,
      sway: random.range(0, TAU), size: random.range(0.85, 1.25),
    }));
    state.rocks = scatter(48, 70, true).map((p) => ({
      x: p.x, y: p.y, r: 15, hits: GATHER.rockHits, active: true, respawn: 0,
      size: random.range(0.8, 1.3), seed: random.range(0, TAU),
    }));
    state.bushes = scatter(38, 60, false).map((p) => ({
      x: p.x, y: p.y, r: 13, berries: true, regrow: 0, size: random.range(0.85, 1.2),
    }));
    state.decor = [];
    for (let i = 0; i < 260; i += 1) {
      state.decor.push({
        x: random.range(10, WORLD.width - 10),
        y: random.range(10, WORLD.height - 10),
        kind: random.int(0, 2),
        seed: random.range(0, TAU),
      });
    }
  }

  function reset() {
    state.time = 0;
    state.day = 1;
    state.phase = 0.12;
    state.darkness = 0;
    state.isNight = false;
    state.raining = false;
    state.player = {
      x: WORLD.width / 2, y: WORLD.height / 2,
      facing: -Math.PI / 2,
      health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
      swingTimer: 0, swingAnim: 0, hurtTimer: 0, walkPhase: 0, moving: false,
    };
    state.inventory = { wood: 0, stone: 0, berry: 0 };
    state.hasAxe = false;
    state.campfires = [];
    state.wolves = [];
    state.floaters = [];
    state.stats = { gathered: 0, kills: 0, built: 0 };
    state.dead = false;
    generate();
  }

  function addFloater(x, y, text, color) {
    state.floaters.push({ x, y, text, color, life: 1.1 });
    if (state.floaters.length > 24) state.floaters.shift();
  }

  function insideFireLight(x, y) {
    for (const fire of state.campfires) {
      if (dist2(x, y, fire.x, fire.y) < CRAFT.fireRadius * CRAFT.fireRadius) return true;
    }
    return false;
  }

  function spawnWolves() {
    const count = Math.min(WOLF.maxCount, WOLF.baseCount + (state.day - 1) * WOLF.perDay);
    for (let i = 0; i < count; i += 1) {
      const edge = random.int(0, 3);
      let x = 30;
      let y = 30;
      if (edge === 0) { x = random.range(0, WORLD.width); y = 24; }
      if (edge === 1) { x = random.range(0, WORLD.width); y = WORLD.height - 24; }
      if (edge === 2) { x = 24; y = random.range(0, WORLD.height); }
      if (edge === 3) { x = WORLD.width - 24; y = random.range(0, WORLD.height); }
      state.wolves.push({
        x, y, hp: WOLF.health, biteTimer: random.range(0.2, 0.7),
        knockX: 0, knockY: 0, fleeing: false, walkPhase: random.range(0, TAU),
        facing: 0, hurtFlash: 0,
      });
    }
  }

  function swing(input) {
    const p = state.player;
    let events = EVENT_SWING;
    p.swingAnim = 1;
    // A wolf in reach takes the hit first; otherwise the nearest gather node.
    let bestWolf = null;
    let bestD = Infinity;
    for (const wolf of state.wolves) {
      if (wolf.fleeing) continue;
      const d = dist2(p.x, p.y, wolf.x, wolf.y);
      if (d < bestD) { bestD = d; bestWolf = wolf; }
    }
    if (bestWolf && bestD < (PLAYER.reach + WOLF.radius) ** 2) {
      bestWolf.hp -= state.hasAxe ? 2 : 1;
      bestWolf.hurtFlash = 0.25;
      const angle = Math.atan2(bestWolf.y - p.y, bestWolf.x - p.x);
      bestWolf.knockX += Math.cos(angle) * 260;
      bestWolf.knockY += Math.sin(angle) * 260;
      if (bestWolf.hp <= 0) {
        state.wolves.splice(state.wolves.indexOf(bestWolf), 1);
        state.stats.kills += 1;
        addFloater(bestWolf.x, bestWolf.y - 18, 'wolf down!', '#ffd479');
        events |= EVENT_WOLF_DOWN;
      }
      return events;
    }
    let node = null;
    let kind = '';
    bestD = Infinity;
    const consider = (list, name, isReady) => {
      for (const item of list) {
        if (!isReady(item)) continue;
        const d = dist2(p.x, p.y, item.x, item.y);
        if (d < (PLAYER.reach + item.r) ** 2 && d < bestD) { bestD = d; node = item; kind = name; }
      }
    };
    consider(state.trees, 'tree', (t) => t.active);
    consider(state.rocks, 'rock', (r) => r.active);
    consider(state.bushes, 'bush', (b) => b.berries);
    if (!node) return events;
    if (kind === 'bush') {
      node.berries = false;
      node.regrow = GATHER.bushRegrowSeconds;
      const gained = random.int(1, 2);
      state.inventory.berry += gained;
      state.stats.gathered += gained;
      addFloater(node.x, node.y - 16, `+${gained} berry`, '#ff9db0');
      return events | EVENT_GATHER;
    }
    node.hits -= 1;
    if (node.hits > 0) return events | EVENT_GATHER;
    node.active = false;
    node.respawn = GATHER.nodeRespawnSeconds;
    if (kind === 'tree') {
      const gained = random.int(2, 3);
      state.inventory.wood += gained;
      state.stats.gathered += gained;
      addFloater(node.x, node.y - 26, `+${gained} wood`, '#e8c07a');
    } else {
      const gained = 2;
      state.inventory.stone += gained;
      state.stats.gathered += gained;
      addFloater(node.x, node.y - 22, `+${gained} stone`, '#cfd6dd');
    }
    return events | EVENT_GATHER;
  }

  function step(dt, input) {
    if (state.dead) return 0;
    let events = 0;
    const p = state.player;
    state.time += dt;

    // The clock: phase runs 0..1 over one cycle; night begins at dayFraction.
    const before = state.phase;
    state.phase = (state.phase + dt / CLOCK.cycleSeconds) % 1;
    if (state.phase < before) {
      state.day += 1;
      state.raining = random.next() < 0.25;
      events |= EVENT_DAWN;
      for (const wolf of state.wolves) wolf.fleeing = true;
    }
    const wasNight = state.isNight;
    state.isNight = state.phase >= CLOCK.dayFraction;
    if (state.isNight && !wasNight) {
      spawnWolves();
      events |= EVENT_NIGHT;
    }
    state.darkness = darknessAt(state.phase);

    // Movement, with the pond and solid nodes pushing the player out.
    const mx = clamp(input.moveX || 0, -1, 1);
    const my = clamp(input.moveY || 0, -1, 1);
    const len = Math.hypot(mx, my);
    p.moving = len > 0.05;
    if (p.moving) {
      p.x += (mx / Math.max(1, len)) * PLAYER.speed * dt;
      p.y += (my / Math.max(1, len)) * PLAYER.speed * dt;
      p.walkPhase += dt * 9;
      if (input.aimX === null || input.aimX === undefined) p.facing = Math.atan2(my, mx);
    }
    if (input.aimX !== null && input.aimX !== undefined) {
      p.facing = Math.atan2(input.aimY - p.y, input.aimX - p.x);
    }
    p.x = clamp(p.x, PLAYER.radius, WORLD.width - PLAYER.radius);
    p.y = clamp(p.y, PLAYER.radius, WORLD.height - PLAYER.radius);
    if (insidePond(p.x, p.y, -PLAYER.radius * 0.4)) {
      const pond = state.pond;
      const angle = Math.atan2((p.y - pond.y) / pond.ry, (p.x - pond.x) / pond.rx);
      p.x = pond.x + Math.cos(angle) * (pond.rx + PLAYER.radius * 0.4);
      p.y = pond.y + Math.sin(angle) * (pond.ry + PLAYER.radius * 0.4);
    }
    for (const list of [state.trees, state.rocks]) {
      for (const item of list) {
        if (!item.active) continue;
        const min = PLAYER.radius + item.r * 0.55;
        const d2 = dist2(p.x, p.y, item.x, item.y);
        if (d2 > 0 && d2 < min * min) {
          const d = Math.sqrt(d2);
          p.x = item.x + ((p.x - item.x) / d) * min;
          p.y = item.y + ((p.y - item.y) / d) * min;
        }
      }
    }

    // Swinging (gather or fight), eating and crafting.
    p.swingTimer = Math.max(0, p.swingTimer - dt);
    p.swingAnim = Math.max(0, p.swingAnim - dt * 3.2);
    p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    if (input.action && p.swingTimer <= 0) {
      p.swingTimer = PLAYER.swingSeconds * (state.hasAxe ? CRAFT.axeGatherFactor : 1);
      events |= swing(input);
    }
    if (input.eat && state.inventory.berry > 0 && p.hunger < PLAYER.maxHunger) {
      state.inventory.berry -= 1;
      p.hunger = clamp(p.hunger + FOOD.berryHunger, 0, PLAYER.maxHunger);
      p.health = clamp(p.health + FOOD.berryHealth, 0, PLAYER.maxHealth);
      addFloater(p.x, p.y - 26, 'yum', '#ffb3c2');
      events |= EVENT_EAT;
    }
    if (input.buildFire && state.inventory.wood >= CRAFT.campfire.wood && state.inventory.stone >= CRAFT.campfire.stone) {
      state.inventory.wood -= CRAFT.campfire.wood;
      state.inventory.stone -= CRAFT.campfire.stone;
      state.campfires.push({
        x: clamp(p.x + Math.cos(p.facing) * 34, 30, WORLD.width - 30),
        y: clamp(p.y + Math.sin(p.facing) * 34, 30, WORLD.height - 30),
        seed: random.range(0, TAU),
      });
      state.stats.built += 1;
      addFloater(p.x, p.y - 30, 'campfire built', '#ffc46b');
      events |= EVENT_CRAFT;
    }
    if (input.craftAxe && !state.hasAxe && state.inventory.wood >= CRAFT.axe.wood && state.inventory.stone >= CRAFT.axe.stone) {
      state.inventory.wood -= CRAFT.axe.wood;
      state.inventory.stone -= CRAFT.axe.stone;
      state.hasAxe = true;
      state.stats.built += 1;
      addFloater(p.x, p.y - 30, 'stone axe!', '#ffe9a8');
      events |= EVENT_CRAFT;
    }

    // Hunger, starvation, recovery, and the comfort of a campfire.
    const byFire = insideFireLight(p.x, p.y);
    const drain = (PLAYER.maxHunger / PLAYER.hungerSeconds) * (byFire ? CRAFT.fireHungerFactor : 1) * (state.raining ? 1.1 : 1);
    p.hunger = clamp(p.hunger - drain * dt, 0, PLAYER.maxHunger);
    if (p.hunger <= 0) p.health -= PLAYER.starveRate * dt;
    else if (p.hunger > PLAYER.maxHunger * 0.5) p.health += PLAYER.regenRate * dt;
    if (byFire) p.health += CRAFT.fireHealRate * dt;
    p.health = clamp(p.health, 0, PLAYER.maxHealth);

    // Wolves: hunt the player, keep out of campfire light, flee at dawn.
    for (let i = state.wolves.length - 1; i >= 0; i -= 1) {
      const wolf = state.wolves[i];
      wolf.hurtFlash = Math.max(0, wolf.hurtFlash - dt);
      wolf.biteTimer = Math.max(0, wolf.biteTimer - dt);
      wolf.walkPhase += dt * 10;
      let tx = p.x;
      let ty = p.y;
      if (wolf.fleeing) {
        tx = wolf.x + (wolf.x - p.x);
        ty = wolf.y + (wolf.y - p.y);
        if (wolf.x < -40 || wolf.y < -40 || wolf.x > WORLD.width + 40 || wolf.y > WORLD.height + 40) {
          state.wolves.splice(i, 1);
          continue;
        }
      } else if (insideFireLight(wolf.x, wolf.y)) {
        // Back out of the light, then circle at its edge.
        let nearest = null;
        let nd = Infinity;
        for (const fire of state.campfires) {
          const d = dist2(wolf.x, wolf.y, fire.x, fire.y);
          if (d < nd) { nd = d; nearest = fire; }
        }
        const away = Math.atan2(wolf.y - nearest.y, wolf.x - nearest.x) + 0.6;
        tx = nearest.x + Math.cos(away) * (CRAFT.fireRadius + 26);
        ty = nearest.y + Math.sin(away) * (CRAFT.fireRadius + 26);
      }
      const dx = tx - wolf.x;
      const dy = ty - wolf.y;
      const d = Math.hypot(dx, dy) || 1;
      wolf.facing = Math.atan2(dy, dx);
      const speed = WOLF.speed * (wolf.fleeing ? 1.25 : 1) * (state.raining ? 0.92 : 1);
      wolf.x += (dx / d) * speed * dt + wolf.knockX * dt;
      wolf.y += (dy / d) * speed * dt + wolf.knockY * dt;
      wolf.knockX *= Math.pow(0.001, dt);
      wolf.knockY *= Math.pow(0.001, dt);
      if (!wolf.fleeing && wolf.biteTimer <= 0 && p.hurtTimer <= 0 &&
          dist2(wolf.x, wolf.y, p.x, p.y) < (WOLF.biteRange + PLAYER.radius) ** 2) {
        wolf.biteTimer = WOLF.biteSeconds;
        p.hurtTimer = PLAYER.hurtSeconds;
        p.health = clamp(p.health - WOLF.biteDamage, 0, PLAYER.maxHealth);
        addFloater(p.x, p.y - 28, `-${WOLF.biteDamage}`, '#ff8a7a');
        events |= EVENT_HURT;
      }
    }

    // Nodes come back; bushes regrow.
    for (const list of [state.trees, state.rocks]) {
      for (const item of list) {
        if (item.active) continue;
        item.respawn -= dt;
        if (item.respawn <= 0) {
          item.active = true;
          item.hits = list === state.trees ? GATHER.treeHits : GATHER.rockHits;
          const spot = scatter(1, 0, false)[0];
          if (spot) { item.x = spot.x; item.y = spot.y; }
        }
      }
    }
    for (const bush of state.bushes) {
      if (bush.berries) continue;
      bush.regrow -= dt;
      if (bush.regrow <= 0) bush.berries = true;
    }

    for (let i = state.floaters.length - 1; i >= 0; i -= 1) {
      const f = state.floaters[i];
      f.life -= dt;
      f.y -= dt * 22;
      if (f.life <= 0) state.floaters.splice(i, 1);
    }

    if (p.health <= 0) {
      state.dead = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}

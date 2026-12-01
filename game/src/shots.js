// The screenshot scenes behind ?shot=cover|gather|night|over. Each one plays the real
// rules forward from a fresh world, steered by a simple autopilot that gathers, eats,
// builds a campfire, crafts an axe and fights or flees wolves — so every frame is what
// a real run looks like, and the same seed always gives the same frame.
import { CLOCK, CRAFT, PLAYER, STEP } from './config.js';
import { EVENT_GATHER, EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const EMPTY = { moveX: 0, moveY: 0, aimX: null, aimY: null, action: false, eat: false, buildFire: false, craftAxe: false };

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function nearest(state, list, ready) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const item of list) {
    if (!ready(item)) continue;
    const d = dist(p.x, p.y, item.x, item.y);
    if (d < bestD) { bestD = d; best = item; }
  }
  return best;
}

function toward(state, target, stopAt) {
  const p = state.player;
  const d = dist(p.x, p.y, target.x, target.y);
  if (d <= stopAt) return { moveX: 0, moveY: 0 };
  return { moveX: (target.x - p.x) / d, moveY: (target.y - p.y) / d };
}

/** One step of autopilot input: survive first, then gather toward the next craft. */
function autopilot(state) {
  const p = state.player;
  const inv = state.inventory;
  const input = { ...EMPTY };
  const fire = state.campfires[0] || null;

  if (p.hunger < 40 && inv.berry > 0) input.eat = true;

  // A wolf close by: fight it if healthy or cornered by the fire, else run for the light.
  const wolf = nearest(state, state.wolves, (w) => !w.fleeing);
  if (wolf && dist(p.x, p.y, wolf.x, wolf.y) < 150) {
    input.aimX = wolf.x;
    input.aimY = wolf.y;
    if (fire && dist(p.x, p.y, fire.x, fire.y) > CRAFT.fireRadius * 0.8) {
      Object.assign(input, toward(state, fire, 20));
    } else {
      input.action = true;
      Object.assign(input, toward(state, wolf, PLAYER.reach + 8));
    }
    return input;
  }

  if (!fire && inv.wood >= CRAFT.campfire.wood && inv.stone >= CRAFT.campfire.stone) {
    input.buildFire = true;
    return input;
  }
  if (fire && !state.hasAxe && inv.wood >= CRAFT.axe.wood && inv.stone >= CRAFT.axe.stone) {
    input.craftAxe = true;
    return input;
  }

  // At night, stay in the firelight.
  if (state.isNight && fire) {
    Object.assign(input, toward(state, fire, 40));
    return input;
  }

  // Gather whatever the next craft is short of (berries when the pack is empty).
  let target = null;
  if (!fire && inv.wood < CRAFT.campfire.wood) target = nearest(state, state.trees, (t) => t.active);
  else if (!fire && inv.stone < CRAFT.campfire.stone) target = nearest(state, state.rocks, (r) => r.active);
  else if (!state.hasAxe && inv.wood < CRAFT.axe.wood) target = nearest(state, state.trees, (t) => t.active);
  else if (!state.hasAxe && inv.stone < CRAFT.axe.stone) target = nearest(state, state.rocks, (r) => r.active);
  else if (inv.berry < 2) target = nearest(state, state.bushes, (b) => b.berries);
  else target = nearest(state, state.trees, (t) => t.active);
  if (!target) return input;
  input.aimX = target.x;
  input.aimY = target.y;
  const reach = PLAYER.reach + target.r - 8;
  if (dist(p.x, p.y, target.x, target.y) <= reach) input.action = true;
  else Object.assign(input, toward(state, target, reach - 4));
  return input;
}

function runSteps(world, seconds, inputFn, stopWhen) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, inputFn(world.state));
    if (events & EVENT_OVER) return events;
    if (stopWhen && stopWhen(world.state, events)) return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * score to show. Any unknown name stages the cover scene.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;

  if (name === 'gather') {
    // Play until a tree comes down, then freeze a beat later: floater up, arm mid-swing.
    let woodBefore = 0;
    runSteps(world, 90, autopilot, (s, events) => {
      const gained = (events & EVENT_GATHER) && s.inventory.wood > woodBefore;
      woodBefore = s.inventory.wood;
      return gained;
    });
    runSteps(world, 0.12, autopilot);
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'night') {
    // A full day of gathering and building, then into the first night until the
    // wolves reach the edge of the firelight.
    runSteps(world, CLOCK.cycleSeconds * CLOCK.dayFraction + 40, autopilot, (s) =>
      s.isNight && s.wolves.length >= 2 && s.campfires.length > 0 &&
      s.wolves.some((w) =>
        dist(w.x, w.y, s.campfires[0].x, s.campfires[0].y) < CRAFT.fireRadius + 70 &&
        dist(w.x, w.y, s.player.x, s.player.y) < 320));
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'over') {
    // Gather for a while, then stand still and let the night finish the run.
    runSteps(world, 42, autopilot);
    runSteps(world, 420, () => EMPTY, (s) => s.dead);
    return { screen: state.dead ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  }

  // Cover: a bright day scene — campfire built, pack filling up, survivor by the fire.
  runSteps(world, 95, autopilot, (s) =>
    s.campfires.length > 0 && !s.isNight &&
    dist(s.player.x, s.player.y, s.campfires[0].x, s.campfires[0].y) < 150 &&
    s.inventory.wood + s.inventory.stone + s.inventory.berry >= 4);
  return { screen: SCREEN_PLAY, best: 0 };
}

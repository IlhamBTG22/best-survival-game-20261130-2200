// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), sounds answer the
// simulation's events, and the renderer paints what is there. Screens: title,
// play, paused, game over.
//
// ?seed=N fixes the valley. ?shot=cover|gather|night|over (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_CRAFT, EVENT_DAWN, EVENT_EAT, EVENT_GATHER, EVENT_HURT,
  EVENT_NIGHT, EVENT_OVER, EVENT_SWING, EVENT_WOLF_DOWN, scoreOf,
} from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { cameraOf, createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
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
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and the big moments.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Day 1. Gather wood, stone and berries before dark.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const score = scoreOf(world.state);
    if (score > best) {
      best = score;
      saveBest(best);
    }
    audio.gameOver();
    announce(`Game over. Survived ${world.state.day} days. Score ${score}. Best ${best}.`);
  }

  function playEvents(events) {
    if (events & EVENT_GATHER) { audio.chop(); audio.pickup(); }
    else if (events & EVENT_SWING) audio.swing();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_HURT) audio.hurt();
    if (events & EVENT_WOLF_DOWN) audio.wolfDown();
    if (events & EVENT_NIGHT) { audio.nightfall(); announce(`Night ${world.state.day}. Wolves are coming.`); }
    if (events & EVENT_DAWN) { audio.dawn(); announce(`Day ${world.state.day}. You survived the night.`); }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { moveX: 0, moveY: 0, aimX: null, aimY: null, action: false, eat: false, buildFire: false, craftAxe: false });
      return;
    }
    const raw = input.read();
    const cam = cameraOf(world.state);
    const worldInput = {
      ...raw,
      aimX: raw.aimX === null ? null : raw.aimX + cam.x,
      aimY: raw.aimY === null ? null : raw.aimY + cam.y,
    };
    const events = world.step(STEP, worldInput);
    playEvents(events);
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the night fall unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberfall Wilds. Press Space or click to begin.');
  requestAnimationFrame(frame);
}

window.__wildsDebug = () => {
  const s = world.state;
  return {
    day: s.day, night: s.isNight, health: Math.round(s.player.health),
    hunger: Math.round(s.player.hunger), inv: { ...s.inventory },
    fires: s.campfires.length, wolves: s.wolves.length, dead: s.dead,
    score: scoreOf(s),
  };
};

if (shot) runShot(shot);
else runGame();

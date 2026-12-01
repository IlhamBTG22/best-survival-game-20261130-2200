// Keyboard and mouse, translated into the plain input shape world.step understands:
// a movement vector, an aim point in canvas coordinates, a held action, and one-shot
// presses (eat, build, craft, pause, confirm). The renderer owns the camera, so main.js
// converts the aim point from canvas to world coordinates before stepping.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  let mouseDown = false;
  let mouseX = null;
  let mouseY = null;
  let pending = { eat: false, buildFire: false, craftAxe: false };
  let actions = 0;

  function onKeyDown(event) {
    if (event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyQ') pending.eat = true;
    if (event.code === 'KeyC') pending.buildFire = true;
    if (event.code === 'KeyX') pending.craftAxe = true;
  }
  function onKeyUp(event) {
    held.delete(event.code);
  }
  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  }
  function onMouseDown(event) {
    onMouseMove(event);
    mouseDown = true;
    actions |= ACTION_CONFIRM;
  }
  function onMouseUp() {
    mouseDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    /** The current input for one simulation step; one-shot presses are consumed. */
    read() {
      let moveX = 0;
      let moveY = 0;
      for (const code of held) {
        const dir = MOVE_KEYS[code];
        if (dir) { moveX += dir[0]; moveY += dir[1]; }
      }
      const input = {
        moveX,
        moveY,
        aimX: mouseX,
        aimY: mouseY,
        action: mouseDown || held.has('Space'),
        eat: pending.eat,
        buildFire: pending.buildFire,
        craftAxe: pending.craftAxe,
      };
      pending = { eat: false, buildFire: false, craftAxe: false };
      return input;
    },
    /** Screen-level actions (confirm / pause) pressed since the last call. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

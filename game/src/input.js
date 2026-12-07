// Keyboard and mouse input for Teak Garden Cup.
// One file, one job: turn raw DOM events into the game's action flags.

export const ACTION_PASS = 1 << 0;
export const ACTION_SHOOT = 1 << 1;
export const ACTION_SWITCH = 1 << 2;
export const ACTION_CONFIRM = 1 << 3;
export const ACTION_RESTART = 1 << 4;
export const ACTION_PAUSE = 1 << 5;

/** Keys that move the controlled player; both WASD and arrows work. */
const MOVE_KEYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

/**
 * Listen on the window and the canvas. `takeActions` drains one-shot actions
 * (pass, shoot, switch, confirm, restart) so holding a key never repeats them;
 * `moveVector` and `sprint` are held state, read every frame.
 */
export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let mouse = { x: 0, y: 0, inside: false };

  function press(code) {
    if (code === 'Space') actions |= ACTION_PASS;
    else if (code === 'KeyK' || code === 'ShiftLeft' || code === 'ShiftRight') {
      // Shift is sprint (held), K is shoot (one-shot); both are handled here
      // so the two never get confused with each other.
      if (code === 'KeyK') actions |= ACTION_SHOOT;
    } else if (code === 'Tab' || code === 'KeyQ') actions |= ACTION_SWITCH;
    else if (code === 'Enter') actions |= ACTION_CONFIRM;
    else if (code === 'KeyR') actions |= ACTION_RESTART;
    else if (code === 'KeyP' || code === 'Escape') actions |= ACTION_PAUSE;
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Tab') event.preventDefault();
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (!event.repeat) press(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse = {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
      inside: true,
    };
  });
  canvas.addEventListener('mouseleave', () => {
    mouse.inside = false;
  });
  // A click is an aimed shot towards the cursor: the ball goes where you point.
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    mouse = {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
      inside: true,
    };
    actions |= ACTION_SHOOT;
  });

  return {
    /** Normalised movement direction from the held keys, or {x:0,y:0}. */
    moveVector() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const dir = MOVE_KEYS[code];
        if (dir) {
          x += dir[0];
          y += dir[1];
        }
      }
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    sprint() {
      return held.has('ShiftLeft') || held.has('ShiftRight');
    },
    mousePosition() {
      return mouse;
    },
    /** Drain and return the one-shot actions pressed since the last call. */
    takeActions() {
      const out = actions;
      actions = 0;
      return out;
    },
    /** Put drained actions back, so a peek never swallows a key press. */
    replayActions(bits) {
      actions |= bits;
    },
  };
}

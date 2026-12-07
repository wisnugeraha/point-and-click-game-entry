// Pointer and keyboard input for a point-and-click game. Clicks are queued as logical
// playfield coordinates (1280x720) and taken once by the loop, so a click between two frames
// is never lost and never counted twice. Hover positions are read live every frame.
//
// The caller supplies `toLogical(clientX, clientY)`, which the renderer owns, because only
// the renderer knows how the 1280x720 field is scaled onto the window.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(target, toLogical) {
  let actions = 0;
  const clicks = [];
  let hover = { x: -1, y: -1, inside: false };

  function logicalFromEvent(event) {
    const rect = target.getBoundingClientRect();
    return toLogical(event.clientX - rect.left, event.clientY - rect.top);
  }

  window.addEventListener('keydown', (event) => {
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });

  target.addEventListener('pointermove', (event) => {
    const point = logicalFromEvent(event);
    hover = { x: point.x, y: point.y, inside: true };
  });
  target.addEventListener('pointerleave', () => {
    hover = { x: -1, y: -1, inside: false };
  });
  target.addEventListener('pointerdown', (event) => {
    clicks.push(logicalFromEvent(event));
  });
  // A click is also a confirm on the title and end screens.
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The pointer's current logical position, or inside:false when it has left the canvas. */
    hover() {
      return hover;
    },
    /** The clicks since the last call, as {x, y} in logical coordinates. */
    takeClicks() {
      const taken = clicks.splice(0, clicks.length);
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

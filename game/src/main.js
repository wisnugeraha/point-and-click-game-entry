// Boot and the one loop: clicks are read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is there.
// The game moves between five screens: title, play, paused, win and lose.
//
// ?seed=N fixes the gulls and waves. ?shot=start|play|detail|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. ?shot=title stages the title screen.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_GULL, EVENT_LIGHT, EVENT_LOSE, EVENT_OIL, EVENT_PICKUP, EVENT_UNLOCK, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_LOSE, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot, stageTitle } from './shots.js';
import { createAudio } from './audio.js';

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
  const scene = name === 'title' ? stageTitle(world) : stageShot(name, world);
  let painted = 0;
  function paint() {
    // A fixed time, so the same seed always paints the same frame.
    renderer.draw(world.state, scene.screen, scene.best, 12.5);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (cx, cy) => renderer.toLogical(cx, cy));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Light the lamp before the storm makes landfall.');
  }

  function endGame(outcome) {
    screen = outcome === 'win' ? SCREEN_WIN : SCREEN_LOSE;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(outcome === 'win'
      ? `The light is lit. Score ${world.state.score}. Best ${best}.`
      : `The storm came first. Score ${world.state.score}. Best ${best}.`);
  }

  function handleClicks() {
    for (const point of input.takeClicks()) {
      audio.unlock();
      if (screen !== SCREEN_PLAY) continue;
      // The inventory strip first: a click on a slot selects (or deselects) that item.
      const slot = renderer.slotAt(point.x, point.y);
      if (slot !== null) {
        const item = world.state.inventory[slot];
        if (item) {
          world.selectItem(item.id);
          audio.click();
        }
        continue;
      }
      const events = world.click(point.x, point.y);
      if (events & EVENT_PICKUP) audio.pickup();
      else if (events & EVENT_UNLOCK) audio.unlockDoor();
      else if (events & EVENT_OIL) audio.pour();
      else if (events & EVENT_GULL) audio.gull();
      else if (events & EVENT_LIGHT) audio.win();
      else if (events) audio.click();
      if (events & EVENT_WIN) endGame('win');
      else if (events & EVENT_LOSE) {
        audio.lose();
        endGame('lose');
      }
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_WIN || screen === SCREEN_LOSE)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    const events = world.step(STEP, screen === SCREEN_PLAY);
    if (events & EVENT_LOSE) {
      audio.lose();
      endGame('lose');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClicks();
    // Hover follows the pointer every frame, so hotspots light up as you move.
    const hover = input.hover();
    if (hover.inside) {
      const spot = world.hoverAt(hover.x, hover.y);
      world.state.hover = spot ? spot.id : null;
      canvas.style.cursor = spot ? 'pointer' : 'default';
    } else {
      world.state.hover = null;
      canvas.style.cursor = 'default';
    }
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, now / 1000);
  }

  // Leaving the tab pauses a running game rather than letting the dusk run out unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('The Clockwork Lighthouse. Click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

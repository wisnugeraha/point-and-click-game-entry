// The game's rules and state, with no drawing and no browser in it: three scenes, hotspots,
// the inventory, the puzzle chain, the dusk timer, score, win and lose. click() takes logical
// playfield coordinates (1280x720) and returns what happened as bit flags, so the caller can
// react (and play sounds) without the world knowing about screens or audio.
//
// The puzzle chain (every step is a click, every click is logged):
//   1. Cottage: lift the doormat -> Brass Key.   2. Cottage: open the desk drawer -> Matches.
//   3. Cottage: take the Oil Can from the shelf.
//   4. Cliff: use the Brass Key on the lighthouse door -> the Lamp Room opens.
//   5. Lamp Room: use the Oil Can on the Great Lamp -> the lamp is filled.
//   6. Lamp Room: use the Matches on the Great Lamp -> the lamp is lit. You win.
// Wrong uses answer with a hint instead of failing you; the only way to lose is letting the
// dusk timer run out before the lamp is lit.

import { DUSK_SECONDS, SCORE } from './config.js';

export const EVENT_PICKUP = 1;
export const EVENT_UNLOCK = 2;
export const EVENT_OIL = 4;
export const EVENT_LIGHT = 8;
export const EVENT_WIN = 16;
export const EVENT_LOSE = 32;
export const EVENT_MOVE = 64;
export const EVENT_GULL = 128;

/** Inventory items Wren carries from the start, so the strip is never empty. */
export const STARTER_ITEMS = [
  { id: 'lantern', name: 'Hand Lantern', short: 'Hand Lantern' },
  { id: 'notebook', name: "Keeper's Notebook", short: 'Notebook' },
];

export const ITEM_DEFS = {
  lantern: { id: 'lantern', name: 'Hand Lantern', short: 'Hand Lantern' },
  notebook: { id: 'notebook', name: "Keeper's Notebook", short: 'Notebook' },
  key: { id: 'key', name: 'Brass Key', short: 'Brass Key' },
  oil: { id: 'oil', name: 'Oil Can', short: 'Oil Can' },
  matches: { id: 'matches', name: 'Matches', short: 'Matches' },
};

/**
 * Hotspots per scene. x/y/w/h are logical playfield coordinates inside the scene band
 * (y 52..540). `name` is the label shown on hover; `hint` is what Wren says when the
 * hotspot is clicked with nothing (or the wrong thing) selected.
 */
export const HOTSPOTS = {
  cliff: [
    { id: 'lighthouse-door', name: 'Lighthouse Door', x: 930, y: 400, w: 84, h: 128 },
    { id: 'cottage-door', name: 'Cottage Door', x: 212, y: 442, w: 84, h: 96 },
    { id: 'notice-board', name: 'Notice Board', x: 420, y: 420, w: 104, h: 118 },
    { id: 'gulls', name: 'Gulls', x: 600, y: 130, w: 170, h: 90 },
    { id: 'rowboat', name: 'Rowboat', x: 20, y: 472, w: 140, h: 62 },
    { id: 'wren', name: 'Wren', x: 596, y: 396, w: 96, h: 142 },
  ],
  cottage: [
    { id: 'door-out', name: 'Door Outside', x: 44, y: 176, w: 112, h: 306 },
    { id: 'shelf', name: 'Shelf', x: 176, y: 176, w: 150, h: 88 },
    { id: 'doormat', name: 'Doormat', x: 470, y: 478, w: 170, h: 52 },
    { id: 'drawer', name: 'Desk Drawer', x: 756, y: 396, w: 128, h: 64 },
    { id: 'stove', name: 'Stove & Kettle', x: 1076, y: 372, w: 148, h: 130 },
    { id: 'wren', name: 'Wren', x: 520, y: 380, w: 96, h: 142 },
  ],
  lamp: [
    { id: 'lamp', name: 'The Great Lamp', x: 548, y: 118, w: 184, h: 306 },
    { id: 'lens', name: 'Fresnel Lens', x: 742, y: 176, w: 122, h: 148 },
    { id: 'logbook', name: 'Logbook', x: 176, y: 376, w: 138, h: 122 },
    { id: 'window', name: 'Storm Window', x: 948, y: 126, w: 204, h: 186 },
    { id: 'stairs', name: 'Stairs Down', x: 56, y: 396, w: 146, h: 126 },
    { id: 'wren', name: 'Wren', x: 400, y: 380, w: 96, h: 142 },
  ],
};

const MAX_LOG = 4;

function inside(hotspot, x, y) {
  return x >= hotspot.x && x < hotspot.x + hotspot.w && y >= hotspot.y && y < hotspot.y + hotspot.h;
}

export function createWorld(random) {
  const state = {
    scene: 'cliff',
    inventory: STARTER_ITEMS.map((item) => ({ ...item })),
    selected: null,
    flags: {
      keyTaken: false,
      oilTaken: false,
      matchesTaken: false,
      doorUnlocked: false,
      lampOiled: false,
      lampLit: false,
      logRead: false,
    },
    dialogue: { speaker: 'Wren', text: '' },
    log: [],
    dusk: DUSK_SECONDS,
    moves: 0,
    score: 0,
    outcome: null, // 'win' | 'lose'
    hover: null,
    // Seeded decoration: gull positions and wave phase, so a seed paints the same scene.
    gulls: [
      { x: 620 + random() * 60, y: 150 + random() * 30 },
      { x: 690 + random() * 50, y: 170 + random() * 30 },
      { x: 640 + random() * 80, y: 200 + random() * 20 },
    ],
    wavePhase: random() * Math.PI * 2,
  };

  function say(speaker, text) {
    state.dialogue = { speaker, text };
  }

  function note(text) {
    state.log.unshift(text);
    if (state.log.length > MAX_LOG) state.log.length = MAX_LOG;
  }

  function addItem(id) {
    if (!state.inventory.some((item) => item.id === id)) {
      state.inventory.push({ ...ITEM_DEFS[id] });
    }
  }

  function removeItem(id) {
    state.inventory = state.inventory.filter((item) => item.id !== id);
    if (state.selected === id) state.selected = null;
  }

  function reset() {
    state.scene = 'cliff';
    state.inventory = STARTER_ITEMS.map((item) => ({ ...item }));
    state.selected = null;
    state.flags = {
      keyTaken: false,
      oilTaken: false,
      matchesTaken: false,
      doorUnlocked: false,
      lampOiled: false,
      lampLit: false,
      logRead: false,
    };
    state.log = [];
    state.dusk = DUSK_SECONDS;
    state.moves = 0;
    state.score = 0;
    state.outcome = null;
    state.hover = null;
    say('Wren', 'The lamp is dark, and three ships wait out there. Light it before the storm makes landfall.');
    note('Arrived at the cliff path.');
  }

  function win() {
    state.outcome = 'win';
    state.score += SCORE.light + Math.floor(state.dusk);
    say('Wren', 'Light pours over the sea — three ships turn for home. The storm can come now; the coast is lit.');
    note('The great lamp is lit!');
  }

  function lose() {
    if (state.outcome) return EVENT_LOSE;
    state.outcome = 'lose';
    say('Wren', 'The storm made landfall in the dark. Somewhere out there, three ships are still waiting.');
    note('The storm made landfall.');
    return EVENT_LOSE;
  }

  /** One fixed step: the dusk timer only runs while the game is being played. */
  function step(dt, playing) {
    if (!playing || state.outcome) return 0;
    state.dusk -= dt;
    if (state.dusk <= 0) {
      state.dusk = 0;
      return lose();
    }
    return 0;
  }

  function hotspotAt(x, y) {
    for (const hotspot of HOTSPOTS[state.scene]) {
      if (inside(hotspot, x, y)) return hotspot;
    }
    return null;
  }

  /** The hotspot the pointer is over, for the hover highlight (null when over nothing). */
  function hoverAt(x, y) {
    return hotspotAt(x, y);
  }

  function useSelectedOn(hotspot) {
    return state.selected;
  }

  /**
   * A click at logical coordinates. Returns event flags. Clicking an inventory slot is
   * handled by the caller (selectItem), not here.
   */
  function click(x, y) {
    if (state.outcome) return 0;
    const hotspot = hotspotAt(x, y);
    if (!hotspot) return 0;
    state.moves += 1;
    let events = EVENT_MOVE;
    const sel = useSelectedOn(hotspot);
    const f = state.flags;

    switch (hotspot.id) {
      case 'wren': {
        say('Wren', state.scene === 'lamp'
          ? 'Steady hands. Oil, then a match — that is all a lamp ever asks.'
          : state.scene === 'cottage'
            ? 'Oil in the cottage, matches in the desk, the key under the mat. The old keeper wrote it all down.'
            : 'First the cottage — the old keeper left everything I need in there.');
        break;
      }
      case 'lighthouse-door': {
        if (f.doorUnlocked) {
          state.scene = 'lamp';
          state.selected = null;
          say('Wren', 'Up the winding stair — the lamp room smells of cold brass and old oil.');
          note('Entered the lamp room.');
        } else if (sel === 'key') {
          f.doorUnlocked = true;
          state.score += SCORE.unlock;
          events |= EVENT_UNLOCK;
          say('Wren', 'The brass key turns with a clockwork click. The lighthouse door swings open.');
          note('Unlocked the lighthouse door.');
        } else {
          say('Wren', 'Locked tight, and the keyhole is shaped like a little brass gear. The key must be in the cottage.');
        }
        break;
      }
      case 'cottage-door': {
        state.scene = 'cottage';
        state.selected = null;
        say('Wren', 'Warmth, dust, and the smell of lamp oil. The old keeper kept this place tidy.');
        note('Entered the cottage.');
        break;
      }
      case 'notice-board': {
        say('Notice', 'KEEPER’S NOTE — Lamp oil on the shelf. Matches in the desk drawer. The door key sleeps under the mat. — E.');
        note('Read the notice board.');
        break;
      }
      case 'gulls': {
        events |= EVENT_GULL;
        say('Wren', 'The gulls are heading inland. That is never a good sign — the storm is close.');
        note('The gulls cry and wheel inland.');
        break;
      }
      case 'rowboat': {
        say('Wren', 'Old Eli’s rowboat, tarred and patient. No time for the sea today — the lamp comes first.');
        break;
      }
      case 'door-out': {
        state.scene = 'cliff';
        state.selected = null;
        say('Wren', 'Back out into the salt wind. The lighthouse stands dark against the dusk.');
        note('Stepped back outside.');
        break;
      }
      case 'doormat': {
        if (!f.keyTaken) {
          f.keyTaken = true;
          addItem('key');
          state.score += SCORE.pickup;
          events |= EVENT_PICKUP;
          say('Wren', 'Under the mat — a brass key, green at the edges, shaped like a little gear. This opens the lighthouse.');
          note('Picked up the Brass Key.');
        } else {
          say('Wren', 'Just a mat now, worn thin where the old keeper wiped his boots.');
        }
        break;
      }
      case 'drawer': {
        if (!f.matchesTaken) {
          f.matchesTaken = true;
          addItem('matches');
          state.score += SCORE.pickup;
          events |= EVENT_PICKUP;
          say('Wren', 'Matches, dry as bone, in a tin labelled “FOR THE LAMP — E.” One strike is all it takes.');
          note('Picked up the Matches.');
        } else {
          say('Wren', 'Empty now, except for a pencil stub and a button.');
        }
        break;
      }
      case 'shelf': {
        if (!f.oilTaken) {
          f.oilTaken = true;
          addItem('oil');
          state.score += SCORE.pickup;
          events |= EVENT_PICKUP;
          say('Wren', 'A full can of lamp oil, heavy and sloshing. The lamp will drink this gladly.');
          note('Picked up the Oil Can.');
        } else {
          say('Wren', 'Jars of wicks, a spare chimney glass, and a tin of tea. All in their places.');
        }
        break;
      }
      case 'stove': {
        say('Wren', 'The kettle is cold. Tea can wait — the ships cannot.');
        break;
      }
      case 'lamp': {
        if (f.lampLit) {
          say('Wren', 'It burns steady and bright. Let the storm do its worst.');
        } else if (!f.lampOiled) {
          if (sel === 'oil') {
            f.lampOiled = true;
            removeItem('oil');
            state.score += SCORE.oil;
            events |= EVENT_OIL;
            say('Wren', 'Oil glugs into the reservoir until it brims. Now — a flame.');
            note('Filled the lamp with oil.');
          } else {
            say('Wren', 'The great lamp, dark and dry as a bone. It needs oil first — the can is on the cottage shelf.');
          }
        } else if (sel === 'matches') {
          f.lampLit = true;
          removeItem('matches');
          events |= EVENT_LIGHT | EVENT_WIN;
          win();
        } else {
          say('Wren', 'The lamp is full of oil and waiting. It needs a flame — the matches from the desk drawer.');
        }
        break;
      }
      case 'lens': {
        say('Wren', 'The Fresnel lens, a hundred prisms of glass, clean as a whistle. Whatever light we make, it will throw for miles.');
        break;
      }
      case 'logbook': {
        f.logRead = true;
        say('Logbook', '“Wind rising. Lamp dark since Tuesday. Whoever reads this: oil, then a match, then turn the wick high. The ships are counting on you. — E.”');
        note('Read the old keeper’s logbook.');
        break;
      }
      case 'window': {
        say('Wren', 'Black cloud piled on black cloud, and the sea gone grey-green. The storm is an hour away, at most.');
        break;
      }
      case 'stairs': {
        state.scene = 'cliff';
        state.selected = null;
        say('Wren', 'Down the winding stair, back to the salt wind.');
        note('Left the lamp room.');
        break;
      }
      default: {
        say('Wren', 'Nothing there but dust and draughts.');
        break;
      }
    }
    return events;
  }

  /** Click on an inventory slot: select the item, or deselect it if it was selected. */
  function selectItem(id) {
    if (state.outcome) return;
    if (!state.inventory.some((item) => item.id === id)) return;
    state.selected = state.selected === id ? null : id;
    if (state.selected === 'lantern') say('Wren', 'My hand lantern — small, warm, and mine. It has walked a hundred cliffs with me.');
    else if (state.selected === 'notebook') say('Wren', 'My notebook: “Light the lamp before the storm. Oil, then a match.” I wrote that myself, this morning.');
    else if (state.selected) say('Wren', `Holding the ${ITEM_DEFS[state.selected].name}. Now — where does it belong?`);
  }

  reset();
  return { state, reset, step, click, hoverAt, selectItem };
}

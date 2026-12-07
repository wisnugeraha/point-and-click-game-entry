// The screenshot scenes behind ?shot=start|play|detail|end. Each one sets the real world to
// a real state a player can reach — no fake pixels — then the renderer paints it, so the frame
// is what the game really looks like at that moment. The same seed always gives the same frame.
//
//   start  — the cliff path at dusk: Wren, the dark lighthouse, the notice board, the gulls,
//            and the inventory holding the two things Wren arrived with.
//   play   — inside the cottage, key and oil already found, the desk drawer in sight.
//   detail — the lamp room close-up: the lamp filled with oil, matches in hand, storm outside.
//   end    — the lamp lit: the beam turning over the sea, the win panel up.

import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

function setDialogue(state, speaker, text) {
  state.dialogue = { speaker, text };
}

/** Set `world` to the named scene and return the screen to draw over it. */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  if (name === 'play') {
    state.scene = 'cottage';
    state.flags.keyTaken = true;
    state.flags.oilTaken = true;
    state.inventory.push({ id: 'key', name: 'Brass Key' }, { id: 'oil', name: 'Oil Can' });
    state.score = 20;
    state.moves = 4;
    state.dusk = 187;
    state.hover = 'drawer';
    setDialogue(state, 'Wren', 'The desk drawer — the notice said the matches sleep in there. One strike is all it takes.');
    state.log = ['Picked up the Oil Can.', 'Picked up the Brass Key.', 'Entered the cottage.'];
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'detail') {
    state.scene = 'lamp';
    state.flags.doorUnlocked = true;
    state.flags.keyTaken = true;
    state.flags.oilTaken = true;
    state.flags.matchesTaken = true;
    state.flags.lampOiled = true;
    state.inventory.push({ id: 'key', name: 'Brass Key' }, { id: 'matches', name: 'Matches' });
    state.selected = 'matches';
    state.score = 70;
    state.moves = 9;
    state.dusk = 96;
    state.hover = 'lamp';
    setDialogue(state, 'Wren', 'The lamp is full of oil and waiting. It needs a flame — the matches from the desk drawer.');
    state.log = ['Filled the lamp with oil.', 'Unlocked the lighthouse door.', 'Entered the lamp room.'];
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    state.scene = 'lamp';
    state.flags.doorUnlocked = true;
    state.flags.keyTaken = true;
    state.flags.oilTaken = true;
    state.flags.matchesTaken = true;
    state.flags.lampOiled = true;
    state.flags.lampLit = true;
    state.outcome = 'win';
    state.inventory.push({ id: 'key', name: 'Brass Key' });
    state.score = 130 + 96;
    state.moves = 11;
    state.dusk = 96;
    setDialogue(state, 'Wren', 'Light pours over the sea — three ships turn for home. The storm can come now; the coast is lit.');
    state.log = ['The great lamp is lit!', 'Filled the lamp with oil.', 'Unlocked the lighthouse door.'];
    return { screen: SCREEN_WIN, best: state.score };
  }
  // start (and any unknown name): the opening frame, mid-scene, mid-dialogue.
  state.hover = 'lighthouse-door';
  state.dusk = 240;
  setDialogue(state, 'Wren', 'The lamp is dark, and three ships wait out there. Light it before the storm makes landfall.');
  state.log = ['Arrived at the cliff path.'];
  return { screen: SCREEN_PLAY, best: 0 };
}

/** The title screen, staged for a cover that shows the game at rest. (Unused by shots.json.) */
export function stageTitle(world) {
  world.reset();
  return { screen: SCREEN_TITLE, best: 0 };
}

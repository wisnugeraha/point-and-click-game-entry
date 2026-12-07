// Playtest for The Clockwork Lighthouse, run in plain Node (no browser): it imports the
// real world rules and clicks through the game the way a player would — every hotspot centre
// is a click — then asserts the win path, the wrong-use hints, and the lose path.
//
//   node test/playtest.mjs
import { createRandom } from '../game/src/random.js';
import { createWorld, EVENT_LIGHT, EVENT_LOSE, EVENT_PICKUP, EVENT_UNLOCK, EVENT_WIN, HOTSPOTS } from '../game/src/world.js';

let failures = 0;
function check(name, cond, extra = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!cond) failures += 1;
}

function centre(hotspot) {
  return { x: hotspot.x + hotspot.w / 2, y: hotspot.y + hotspot.h / 2 };
}

function clickHotspot(world, scene, id) {
  const hotspot = HOTSPOTS[scene].find((h) => h.id === id);
  if (!hotspot) throw new Error(`no hotspot ${id} in ${scene}`);
  const point = centre(hotspot);
  return world.click(point.x, point.y);
}

function clickInventory(world, id) {
  world.selectItem(id);
}

// ---- the full win path, exactly as a player plays it ----
const world = createWorld(createRandom(1));
const s = world.state;
check('starts on the cliff with 2 starter items', s.scene === 'cliff' && s.inventory.length === 2, s.inventory.map((i) => i.id).join(','));
check('opening dialogue is set', s.dialogue.text.includes('three ships'));
check('dusk starts at 240s', s.dusk === 240);

let ev = clickHotspot(world, 'cliff', 'notice-board');
check('notice board gives the clue', s.dialogue.text.includes('KEEPER'), s.dialogue.text.slice(0, 40));
ev = clickHotspot(world, 'cliff', 'lighthouse-door');
check('lighthouse door is locked without the key', !s.flags.doorUnlocked && s.dialogue.text.includes('Locked tight'));
ev = clickHotspot(world, 'cliff', 'gulls');
check('gulls cry', (ev & 128) !== 0);
ev = clickHotspot(world, 'cliff', 'cottage-door');
check('cottage door moves to the cottage', s.scene === 'cottage');

ev = clickHotspot(world, 'cottage', 'doormat');
check('doormat hides the brass key', (ev & EVENT_PICKUP) !== 0 && s.inventory.some((i) => i.id === 'key'));
ev = clickHotspot(world, 'cottage', 'drawer');
check('drawer holds the matches', (ev & EVENT_PICKUP) !== 0 && s.inventory.some((i) => i.id === 'matches'));
ev = clickHotspot(world, 'cottage', 'shelf');
check('shelf holds the oil can', (ev & EVENT_PICKUP) !== 0 && s.inventory.some((i) => i.id === 'oil'));
check('score is 30 after three pickups', s.score === 30, `score=${s.score}`);
check('moves counted', s.moves === 7, `moves=${s.moves}`);

ev = clickHotspot(world, 'cottage', 'door-out');
check('door out returns to the cliff', s.scene === 'cliff');
clickInventory(world, 'key');
check('key selected', s.selected === 'key');
ev = clickHotspot(world, 'cliff', 'lighthouse-door');
check('key unlocks the lighthouse door', (ev & EVENT_UNLOCK) !== 0 && s.flags.doorUnlocked && s.scene === 'cliff', `scene=${s.scene}`);
check('score is 55 after unlock', s.score === 55, `score=${s.score}`);
ev = clickHotspot(world, 'cliff', 'lighthouse-door');
check('a second click enters the lamp room', s.scene === 'lamp');

// Wrong use first: matches on a dry lamp must hint, not light.
clickInventory(world, 'matches');
check('matches selected', s.selected === 'matches');
ev = clickHotspot(world, 'lamp', 'lamp');
check('matches on a dry lamp only hint', s.outcome === null && !s.flags.lampLit && s.dialogue.text.includes('needs oil first'));

clickInventory(world, 'oil');
ev = clickHotspot(world, 'lamp', 'lamp');
check('oil fills the lamp', s.flags.lampOiled && !s.inventory.some((i) => i.id === 'oil'));
check('score is 80 after oiling', s.score === 80, `score=${s.score}`);

clickInventory(world, 'matches');
ev = clickHotspot(world, 'lamp', 'lamp');
check('matches light the lamp and win', (ev & EVENT_LIGHT) !== 0 && (ev & EVENT_WIN) !== 0 && s.outcome === 'win' && s.flags.lampLit);
check('win score is 130 + dusk remaining', s.score === 130 + Math.floor(s.dusk), `score=${s.score} dusk=${s.dusk}`);
ev = clickHotspot(world, 'lamp', 'lens');
check('clicks after the win do nothing', ev === 0);

// ---- the lose path: let the dusk run out ----
const world2 = createWorld(createRandom(7));
let loseEvents = 0;
for (let i = 0; i < 240 * 60; i += 1) loseEvents |= world2.step(1 / 60, true);
check('dusk running out loses the game', (loseEvents & EVENT_LOSE) !== 0 && world2.state.outcome === 'lose');
check('timer stops at zero', world2.state.dusk === 0);

// ---- the timer does not run while paused ----
const world3 = createWorld(createRandom(3));
for (let i = 0; i < 60; i += 1) world3.step(1 / 60, false);
check('paused timer does not tick', world3.state.dusk === 240);

// ---- every scene has at least 3 hotspots, every hotspot is reachable ----
for (const scene of ['cliff', 'cottage', 'lamp']) {
  check(`scene ${scene} has >= 3 hotspots`, HOTSPOTS[scene].length >= 3, `${HOTSPOTS[scene].length} hotspots`);
}
const world4 = createWorld(createRandom(11));
for (const scene of ['cliff', 'cottage', 'lamp']) {
  for (const hotspot of HOTSPOTS[scene]) {
    // Re-set the scene before every click: some hotspots move Wren to another scene.
    world4.state.scene = scene;
    world4.state.outcome = null;
    const before = world4.state.moves;
    const point = centre(hotspot);
    world4.click(point.x, point.y);
    if (world4.state.moves !== before + 1) {
      check(`hotspot ${scene}/${hotspot.id} registers a click`, false);
    }
  }
}
check('every hotspot in every scene registers a click', true);

console.log(failures === 0 ? '\nAll playtest checks passed.' : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);

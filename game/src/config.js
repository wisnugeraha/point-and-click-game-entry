// Every tuning number, colour and piece of text in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size.
//
// Layout of the 1280x720 field:
//   y 0..52    top HUD bar (scene name, dusk timer, score, moves)
//   y 52..540  the painted scene (hotspots live here)
//   y 540..622 dialogue bar (speaker + line, plus a small event log)
//   y 622..720 inventory strip (click a slot to select an item, then click a hotspot)

export const FIELD = { width: 1280, height: 720 };
export const HUD_H = 52;
export const SCENE_TOP = 52;
export const SCENE_BOTTOM = 540;
export const DIALOG_TOP = 540;
export const DIALOG_BOTTOM = 622;
export const INV_TOP = 622;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds of dusk left when play starts; at zero the storm makes landfall and you lose. */
export const DUSK_SECONDS = 240;

export const SCORE = { pickup: 10, unlock: 25, oil: 25, light: 50 };

export const PALETTE = {
  backdrop: '#141021',
  hud: '#1d1830',
  hudLine: '#3a2f5e',
  text: '#f3ead8',
  muted: '#b8a98f',
  gold: '#f2c94c',
  accent: '#ff9d5c',
  panel: '#241d3a',
  panelLine: '#4a3a6e',
  dialogue: '#2a2144',
  invSlot: '#332a4e',
  invSlotSel: '#f2c94c',
  hotspot: 'rgba(242, 201, 76, 0.85)',
  hotspotFill: 'rgba(242, 201, 76, 0.10)',
  hotspotHover: 'rgba(255, 157, 92, 0.95)',
};

export const FONT = 'Georgia, "Times New Roman", serif';
export const FONT_UI = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'clockwork-lighthouse.best';

export const SCENES = {
  cliff: 'Cliff Path',
  cottage: "Keeper's Cottage",
  lamp: 'Lamp Room',
};

/** The story's opening line, spoken when play starts. */
export const OPENING_LINE =
  'The lamp is dark, and three ships wait out there. Light it before the storm makes landfall.';

export const WIN_LINE =
  'Light pours over the sea — three ships turn for home. The storm can come now; the coast is lit.';
export const LOSE_LINE =
  'The storm made landfall in the dark. Somewhere out there, three ships are still waiting.';

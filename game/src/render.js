// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Every scene is painted from scratch with canvas gradients and shapes — no images,
// no network. Text that holds a number is rebuilt only when the number changes, so a frame
// allocates almost nothing.

import {
  BEST_KEY, DIALOG_BOTTOM, DIALOG_TOP, FIELD, FONT, FONT_UI, HUD_H, INV_TOP, PALETTE, SCENE_BOTTOM, SCENES,
} from './config.js';
import { HOTSPOTS } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_LOSE = 'lose';

/** Inventory slots: six at most, laid out left to right along the strip. */
const SLOT = { x: 24, y: 630, w: 78, h: 80, gap: 12 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function fmtTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, cssW: 1280, cssH: 720 };
  const scoreLabel = cachedLabel('Score ');
  const movesLabel = cachedLabel('Moves ');
  const bestLabel = cachedLabel('Best ');
  const finalLabel = cachedLabel('Score ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;
    canvas.width = Math.round(cssW * ratio);
    canvas.height = Math.round(cssH * ratio);
    view.scale = Math.min(cssW / FIELD.width, cssH / FIELD.height);
    view.x = (cssW - FIELD.width * view.scale) / 2;
    view.y = (cssH - FIELD.height * view.scale) / 2;
    view.cssW = cssW;
    view.cssH = cssH;
    view.ratio = ratio;
  }

  const fonts = new Map();
  function font(size, serif) {
    const key = `${size}|${serif ? 's' : 'u'}`;
    if (!fonts.has(key)) fonts.set(key, `${serif ? 'italic ' : ''}${size}px ${serif ? FONT : FONT_UI}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, serif = false) {
    context.font = font(size, serif);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function wrap(value, maxWidth, size, serif) {
    context.font = font(size, serif);
    const words = String(value).split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const trial = line ? `${line} ${word}` : word;
      if (context.measureText(trial).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else line = trial;
    }
    if (line) lines.push(line);
    return lines;
  }

  function rr(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function ellipse(x, y, rx, ry) {
    context.beginPath();
    context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  }

  // ---- the character: Wren, the new keeper, in a teal coat and a rust-orange scarf ----
  function drawWren(x, feetY, s, t) {
    const bob = Math.sin(t * 1.6) * 1.5;
    context.save();
    context.translate(x, feetY + bob);
    context.scale(s, s);
    // shadow
    context.fillStyle = 'rgba(0,0,0,0.35)';
    ellipse(0, 0, 30, 7);
    // boots
    context.fillStyle = '#3a2a1c';
    context.fillRect(-14, -16, 12, 16);
    context.fillRect(2, -16, 12, 16);
    // coat
    context.fillStyle = '#2e6b6b';
    context.beginPath();
    context.moveTo(-22, -16);
    context.lineTo(-16, -78);
    context.lineTo(16, -78);
    context.lineTo(22, -16);
    context.closePath();
    context.fill();
    context.fillStyle = '#255757';
    context.fillRect(-22, -30, 44, 6);
    // arm
    context.fillStyle = '#2e6b6b';
    context.fillRect(14, -74, 9, 44);
    // scarf, fluttering
    context.fillStyle = '#c65a2e';
    context.fillRect(-13, -84, 26, 10);
    const flutter = Math.sin(t * 3) * 4;
    context.beginPath();
    context.moveTo(10, -82);
    context.lineTo(30, -78 + flutter);
    context.lineTo(28, -68 + flutter);
    context.lineTo(8, -74);
    context.closePath();
    context.fill();
    // head
    context.fillStyle = '#e8b98d';
    context.beginPath();
    context.arc(0, -96, 13, 0, Math.PI * 2);
    context.fill();
    // hair + wide-brim hat
    context.fillStyle = '#4a3220';
    context.beginPath();
    context.arc(0, -100, 13, Math.PI, 0);
    context.fill();
    context.fillStyle = '#31435c';
    ellipse(0, -104, 24, 6);
    context.fillRect(-11, -122, 22, 18);
    context.fillStyle = '#f2c94c';
    context.fillRect(-11, -108, 22, 4);
    context.restore();
  }

  // ---- hotspot markers: dashed corners that breathe, brighter on hover, with a label ----
  function drawHotspots(state, t) {
    const spots = HOTSPOTS[state.scene];
    for (const spot of spots) {
      const hovered = state.hover === spot.id;
      const pulse = 0.55 + 0.3 * Math.sin(t * 2.4 + spot.x);
      context.save();
      context.strokeStyle = hovered ? PALETTE.hotspotHover : PALETTE.hotspot;
      context.globalAlpha = hovered ? 1 : pulse;
      context.lineWidth = hovered ? 3 : 2;
      context.setLineDash([8, 6]);
      rr(spot.x, spot.y, spot.w, spot.h, 10);
      context.stroke();
      context.setLineDash([]);
      if (hovered) {
        context.globalAlpha = 0.16;
        context.fillStyle = PALETTE.gold;
        rr(spot.x, spot.y, spot.w, spot.h, 10);
        context.fill();
      }
      context.restore();
      if (hovered) {
        context.font = font(15, false);
        const label = spot.name;
        const w = context.measureText(label).width + 20;
        const lx = Math.min(Math.max(spot.x + spot.w / 2 - w / 2, 8), FIELD.width - w - 8);
        const ly = Math.max(spot.y - 30, HUD_H + 4);
        context.fillStyle = 'rgba(20, 16, 33, 0.92)';
        rr(lx, ly, w, 26, 8);
        context.fill();
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 1;
        rr(lx, ly, w, 26, 8);
        context.stroke();
        text(label, lx + w / 2, ly + 18, 15, PALETTE.gold, 'center');
      }
    }
  }

  // ---- scene 1: the cliff path at dusk ----
  function drawCliff(state, t) {
    // sky
    const sky = context.createLinearGradient(0, HUD_H, 0, 320);
    sky.addColorStop(0, '#241a4e');
    sky.addColorStop(0.55, '#7a3a63');
    sky.addColorStop(1, '#ff9d5c');
    context.fillStyle = sky;
    context.fillRect(0, HUD_H, FIELD.width, 320 - HUD_H);
    // low sun
    const sun = context.createRadialGradient(1010, 268, 6, 1010, 268, 90);
    sun.addColorStop(0, 'rgba(255, 214, 140, 0.95)');
    sun.addColorStop(0.4, 'rgba(255, 157, 92, 0.5)');
    sun.addColorStop(1, 'rgba(255, 157, 92, 0)');
    context.fillStyle = sun;
    context.fillRect(900, 160, 220, 220);
    context.fillStyle = '#ffe6a8';
    context.beginPath();
    context.arc(1010, 268, 26, 0, Math.PI * 2);
    context.fill();
    // sea
    const sea = context.createLinearGradient(0, 300, 0, 430);
    sea.addColorStop(0, '#c96a4e');
    sea.addColorStop(0.25, '#5e4a6e');
    sea.addColorStop(1, '#2c3a5e');
    context.fillStyle = sea;
    context.fillRect(0, 300, FIELD.width, 130);
    // ships waiting offshore
    context.fillStyle = '#1d1830';
    for (const [sx, s] of [[210, 1], [520, 0.8], [830, 0.9]]) {
      const bobY = Math.sin(t * 0.8 + sx) * 2;
      context.fillRect(sx, 296 + bobY, 64 * s, 8);
      context.fillRect(sx + 28 * s, 272 + bobY, 4, 26);
      context.beginPath();
      context.moveTo(sx + 32 * s, 272 + bobY);
      context.lineTo(sx + 52 * s, 292 + bobY);
      context.lineTo(sx + 32 * s, 292 + bobY);
      context.closePath();
      context.fill();
    }
    // waves
    context.strokeStyle = 'rgba(243, 234, 216, 0.35)';
    context.lineWidth = 2;
    for (let row = 0; row < 4; row += 1) {
      const y = 322 + row * 26;
      context.beginPath();
      for (let x = 0; x <= FIELD.width; x += 16) {
        const yy = y + Math.sin(x * 0.02 + t * 1.4 + row * 1.7 + state.wavePhase) * 4;
        if (x === 0) context.moveTo(x, yy);
        else context.lineTo(x, yy);
      }
      context.stroke();
    }
    // cliffs
    context.fillStyle = '#3a2a3e';
    context.beginPath();
    context.moveTo(0, 430);
    context.lineTo(180, 408);
    context.lineTo(420, 436);
    context.lineTo(640, 414);
    context.lineTo(880, 438);
    context.lineTo(1100, 412);
    context.lineTo(1280, 430);
    context.lineTo(1280, SCENE_BOTTOM);
    context.lineTo(0, SCENE_BOTTOM);
    context.closePath();
    context.fill();
    context.fillStyle = '#4a3648';
    context.beginPath();
    context.moveTo(0, 470);
    context.lineTo(240, 452);
    context.lineTo(520, 478);
    context.lineTo(820, 456);
    context.lineTo(1280, 474);
    context.lineTo(1280, SCENE_BOTTOM);
    context.lineTo(0, SCENE_BOTTOM);
    context.closePath();
    context.fill();
    // dirt path
    context.fillStyle = '#6b5136';
    context.beginPath();
    context.moveTo(560, SCENE_BOTTOM);
    context.lineTo(720, SCENE_BOTTOM);
    context.lineTo(690, 452);
    context.lineTo(590, 452);
    context.closePath();
    context.fill();
    // cottage (left)
    context.fillStyle = '#5e4632';
    context.fillRect(130, 380, 240, 160);
    context.fillStyle = '#7a5a40';
    context.fillRect(130, 380, 240, 10);
    context.fillStyle = '#3a2a3e';
    context.beginPath();
    context.moveTo(110, 384);
    context.lineTo(250, 316);
    context.lineTo(390, 384);
    context.closePath();
    context.fill();
    context.fillStyle = '#2a1f1a';
    context.fillRect(118, 380, 12, 160);
    context.fillRect(358, 380, 12, 160);
    // warm window
    context.fillStyle = '#ffd98a';
    context.fillRect(160, 420, 52, 52);
    context.strokeStyle = '#3a2a1c';
    context.lineWidth = 4;
    context.strokeRect(160, 420, 52, 52);
    context.beginPath();
    context.moveTo(186, 420);
    context.lineTo(186, 472);
    context.moveTo(160, 446);
    context.lineTo(212, 446);
    context.stroke();
    // cottage door (hotspot)
    context.fillStyle = '#4a3220';
    context.fillRect(212, 442, 84, 98);
    context.strokeStyle = '#2a1f1a';
    context.lineWidth = 3;
    context.strokeRect(212, 442, 84, 98);
    context.fillStyle = '#f2c94c';
    context.beginPath();
    context.arc(282, 492, 5, 0, Math.PI * 2);
    context.fill();
    // notice board
    context.fillStyle = '#4a3220';
    context.fillRect(462, 470, 10, 70);
    context.fillStyle = '#8a6a44';
    context.fillRect(420, 420, 104, 56);
    context.strokeStyle = '#4a3220';
    context.lineWidth = 3;
    context.strokeRect(420, 420, 104, 56);
    context.fillStyle = '#f3ead8';
    context.fillRect(432, 432, 80, 6);
    context.fillRect(432, 444, 60, 6);
    context.fillRect(432, 456, 70, 6);
    // rowboat
    context.fillStyle = '#5e3a28';
    context.beginPath();
    context.moveTo(20, 500);
    context.lineTo(160, 500);
    context.lineTo(140, 530);
    context.lineTo(40, 530);
    context.closePath();
    context.fill();
    context.fillStyle = '#7a4a34';
    context.fillRect(60, 496, 60, 6);
    // lighthouse (right)
    const lx = 930;
    context.fillStyle = '#e8ddc8';
    context.beginPath();
    context.moveTo(lx, SCENE_BOTTOM);
    context.lineTo(lx + 14, 168);
    context.lineTo(lx + 102, 168);
    context.lineTo(lx + 116, SCENE_BOTTOM);
    context.closePath();
    context.fill();
    context.fillStyle = '#b5506a';
    context.beginPath();
    context.moveTo(lx + 4, 452);
    context.lineTo(lx + 8, 380);
    context.lineTo(lx + 108, 380);
    context.lineTo(lx + 112, 452);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(lx + 9, 300);
    context.lineTo(lx + 12, 236);
    context.lineTo(lx + 104, 236);
    context.lineTo(lx + 107, 300);
    context.closePath();
    context.fill();
    // gallery + lamp room
    context.fillStyle = '#2a2438';
    context.fillRect(lx + 2, 152, 112, 18);
    context.fillStyle = '#3a3348';
    context.fillRect(lx + 18, 108, 80, 46);
    context.fillStyle = state.flags.lampLit ? '#ffe9a0' : '#4a4458';
    context.fillRect(lx + 26, 116, 64, 30);
    context.strokeStyle = '#2a2438';
    context.lineWidth = 3;
    context.strokeRect(lx + 26, 116, 64, 30);
    context.fillStyle = '#b5506a';
    context.beginPath();
    context.moveTo(lx + 14, 110);
    context.lineTo(lx + 58, 82);
    context.lineTo(lx + 102, 110);
    context.closePath();
    context.fill();
    // lighthouse door (hotspot)
    context.fillStyle = '#2e4a4a';
    context.fillRect(930, 400, 84, 128);
    context.strokeStyle = '#1d2a2a';
    context.lineWidth = 3;
    context.strokeRect(930, 400, 84, 128);
    context.fillStyle = '#f2c94c';
    context.beginPath();
    context.arc(1000, 466, 5, 0, Math.PI * 2);
    context.fill();
    if (state.flags.doorUnlocked) {
      context.fillStyle = 'rgba(255, 217, 138, 0.5)';
      context.fillRect(936, 406, 72, 116);
    }
    // gulls
    context.strokeStyle = '#1d1830';
    context.lineWidth = 2.5;
    for (const gull of state.gulls) {
      const gy = gull.y + Math.sin(t * 1.8 + gull.x) * 6;
      const flap = Math.sin(t * 6 + gull.x) * 6;
      context.beginPath();
      context.moveTo(gull.x - 12, gy);
      context.quadraticCurveTo(gull.x - 4, gy - 6 - flap, gull.x, gy);
      context.quadraticCurveTo(gull.x + 4, gy - 6 - flap, gull.x + 12, gy);
      context.stroke();
    }
    drawWren(644, 538, 1, t);
  }

  // ---- scene 2: the keeper's cottage ----
  function drawCottage(state, t) {
    // walls + floor
    const wall = context.createLinearGradient(0, HUD_H, 0, 430);
    wall.addColorStop(0, '#4a3226');
    wall.addColorStop(1, '#33241a');
    context.fillStyle = wall;
    context.fillRect(0, HUD_H, FIELD.width, 430 - HUD_H);
    context.fillStyle = '#6b4a2f';
    context.fillRect(0, 430, FIELD.width, SCENE_BOTTOM - 430);
    context.strokeStyle = 'rgba(0,0,0,0.25)';
    context.lineWidth = 2;
    for (let y = 452; y < SCENE_BOTTOM; y += 22) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(FIELD.width, y);
      context.stroke();
    }
    // rug
    context.fillStyle = '#7a3a4a';
    ellipse(560, 500, 190, 30);
    context.fill();
    context.strokeStyle = '#f2c94c';
    context.lineWidth = 3;
    ellipse(560, 500, 160, 22);
    context.stroke();
    // window with the dusk outside
    context.fillStyle = '#2a1f1a';
    context.fillRect(946, 116, 188, 168);
    const wsky = context.createLinearGradient(0, 126, 0, 274);
    wsky.addColorStop(0, '#7a3a63');
    wsky.addColorStop(1, '#ff9d5c');
    context.fillStyle = wsky;
    context.fillRect(956, 126, 168, 148);
    context.fillStyle = '#2c3a5e';
    context.fillRect(956, 216, 168, 58);
    context.fillStyle = '#1d1830';
    context.fillRect(1000, 236, 60, 8);
    context.fillRect(1024, 216, 4, 22);
    context.strokeStyle = '#2a1f1a';
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(1040, 126);
    context.lineTo(1040, 274);
    context.moveTo(956, 200);
    context.lineTo(1124, 200);
    context.stroke();
    // curtains
    context.fillStyle = '#8a2f3e';
    context.fillRect(930, 110, 26, 180);
    context.fillRect(1124, 110, 26, 180);
    // door outside (left)
    context.fillStyle = '#4a3220';
    context.fillRect(44, 176, 112, 306);
    context.strokeStyle = '#2a1f1a';
    context.lineWidth = 4;
    context.strokeRect(44, 176, 112, 306);
    context.strokeRect(58, 192, 84, 120);
    context.strokeRect(58, 330, 84, 120);
    context.fillStyle = '#f2c94c';
    context.beginPath();
    context.arc(140, 330, 6, 0, Math.PI * 2);
    context.fill();
    // shelf with jars + oil can
    context.fillStyle = '#5e4632';
    context.fillRect(176, 256, 150, 10);
    context.fillRect(176, 176, 150, 10);
    context.fillStyle = '#7a6a5a';
    context.fillRect(196, 218, 26, 38);
    context.fillRect(232, 222, 22, 34);
    context.fillStyle = '#8a7a5a';
    context.fillRect(268, 214, 30, 42);
    if (!state.flags.oilTaken) {
      // oil can on the shelf
      context.fillStyle = '#b8a05a';
      context.beginPath();
      context.moveTo(286, 176);
      context.lineTo(316, 176);
      context.lineTo(316, 146);
      context.lineTo(300, 138);
      context.lineTo(286, 146);
      context.closePath();
      context.fill();
      context.fillStyle = '#8a7a3a';
      context.fillRect(300, 138, 22, 6);
    }
    // desk + drawer
    context.fillStyle = '#5e4632';
    context.fillRect(700, 380, 380, 16);
    context.fillRect(716, 396, 16, 130);
    context.fillRect(1048, 396, 16, 130);
    context.fillStyle = '#6b4a2f';
    context.fillRect(756, 396, 128, 64);
    context.strokeStyle = '#2a1f1a';
    context.lineWidth = 3;
    context.strokeRect(756, 396, 128, 64);
    context.fillStyle = '#f2c94c';
    context.beginPath();
    context.arc(820, 428, 5, 0, Math.PI * 2);
    context.fill();
    if (!state.flags.matchesTaken) {
      // tin of matches on the desk
      context.fillStyle = '#b5506a';
      context.fillRect(920, 356, 44, 24);
      context.fillStyle = '#f3ead8';
      context.fillRect(926, 362, 32, 4);
    }
    // inkwell + papers
    context.fillStyle = '#f3ead8';
    context.fillRect(980, 364, 56, 14);
    context.fillRect(990, 352, 40, 12);
    context.fillStyle = '#1d1830';
    context.fillRect(1060, 360, 14, 18);
    // stove + kettle
    context.fillStyle = '#2a2438';
    context.fillRect(1076, 396, 148, 106);
    context.fillStyle = '#1d1830';
    context.fillRect(1140, 330, 20, 70);
    context.fillStyle = '#f2c94c';
    context.fillRect(1100, 420, 100, 10);
    context.fillStyle = '#3a3348';
    context.beginPath();
    context.moveTo(1108, 396);
    context.lineTo(1124, 368);
    context.lineTo(1168, 368);
    context.lineTo(1184, 396);
    context.closePath();
    context.fill();
    context.strokeStyle = '#3a3348';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(1184, 380);
    context.quadraticCurveTo(1204, 376, 1200, 396);
    context.stroke();
    // doormat (+ the key's glint until it is taken)
    context.fillStyle = '#8a6a44';
    context.fillRect(470, 478, 170, 52);
    context.strokeStyle = '#5e4632';
    context.lineWidth = 3;
    context.strokeRect(470, 478, 170, 52);
    context.strokeStyle = '#a8875a';
    context.beginPath();
    context.moveTo(486, 494);
    context.lineTo(624, 494);
    context.moveTo(486, 512);
    context.lineTo(624, 512);
    context.stroke();
    if (!state.flags.keyTaken) {
      const glint = 0.5 + 0.5 * Math.sin(t * 3);
      context.fillStyle = `rgba(242, 201, 76, ${0.4 + glint * 0.5})`;
      context.beginPath();
      context.arc(632, 482, 6, 0, Math.PI * 2);
      context.fill();
    }
    drawWren(568, 522, 1, t);
  }

  // ---- scene 3: the lamp room ----
  function drawLamp(state, t) {
    // curved walls
    const wall = context.createLinearGradient(0, HUD_H, 0, SCENE_BOTTOM);
    wall.addColorStop(0, '#2c2448');
    wall.addColorStop(1, '#1d1830');
    context.fillStyle = wall;
    context.fillRect(0, HUD_H, FIELD.width, SCENE_BOTTOM - HUD_H);
    context.strokeStyle = 'rgba(242, 201, 76, 0.18)';
    context.lineWidth = 3;
    for (const wx of [220, 460, 820, 1060]) {
      context.beginPath();
      context.moveTo(wx, HUD_H);
      context.quadraticCurveTo(wx - 30, 300, wx, SCENE_BOTTOM);
      context.stroke();
    }
    // floor
    context.fillStyle = '#4a3226';
    context.fillRect(0, 430, FIELD.width, SCENE_BOTTOM - 430);
    context.strokeStyle = 'rgba(0,0,0,0.3)';
    context.lineWidth = 2;
    for (let y = 452; y < SCENE_BOTTOM; y += 22) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(FIELD.width, y);
      context.stroke();
    }
    // storm window (right)
    context.fillStyle = '#141021';
    context.fillRect(948, 126, 204, 186);
    const storm = context.createLinearGradient(0, 136, 0, 302);
    storm.addColorStop(0, '#3a3a5e');
    storm.addColorStop(1, '#1d2a3a');
    context.fillStyle = storm;
    context.fillRect(958, 136, 184, 166);
    context.fillStyle = '#4a4a6e';
    for (const [cx, cy, cr] of [[990, 170, 34], [1040, 156, 42], [1100, 176, 30]]) {
      context.beginPath();
      context.arc(cx, cy, cr, 0, Math.PI * 2);
      context.fill();
    }
    // rain
    context.strokeStyle = 'rgba(200, 210, 230, 0.5)';
    context.lineWidth = 2;
    for (let i = 0; i < 10; i += 1) {
      const rx = 966 + ((i * 37 + t * 60) % 170);
      const ry = 140 + ((i * 53 + t * 140) % 150);
      context.beginPath();
      context.moveTo(rx, ry);
      context.lineTo(rx - 5, ry + 14);
      context.stroke();
    }
    context.strokeStyle = '#141021';
    context.lineWidth = 6;
    context.strokeRect(948, 126, 204, 186);
    context.beginPath();
    context.moveTo(1050, 126);
    context.lineTo(1050, 312);
    context.moveTo(948, 219);
    context.lineTo(1152, 219);
    context.stroke();
    // stairs down (left)
    context.fillStyle = '#33241a';
    for (let i = 0; i < 4; i += 1) {
      context.fillRect(56 + i * 34, 462 - i * 22, 146 - i * 34, 22);
    }
    context.fillStyle = '#5e4632';
    context.fillRect(56, 484, 146, 10);
    // logbook lectern
    context.fillStyle = '#5e4632';
    context.beginPath();
    context.moveTo(176, 498);
    context.lineTo(314, 498);
    context.lineTo(292, 400);
    context.lineTo(198, 400);
    context.closePath();
    context.fill();
    context.fillStyle = '#f3ead8';
    context.beginPath();
    context.moveTo(196, 398);
    context.lineTo(245, 378);
    context.lineTo(294, 398);
    context.lineTo(245, 416);
    context.closePath();
    context.fill();
    context.strokeStyle = '#8a7a5a';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(245, 378);
    context.lineTo(245, 416);
    context.stroke();
    context.fillStyle = '#4a3226';
    context.fillRect(232, 498, 26, 30);
    // spare Fresnel lens leaning on the wall
    context.save();
    context.translate(803, 250);
    context.rotate(0.08);
    context.strokeStyle = '#b8a05a';
    context.lineWidth = 6;
    context.beginPath();
    context.arc(0, 0, 62, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = 'rgba(180, 200, 230, 0.5)';
    context.lineWidth = 2;
    for (const r of [48, 34, 20]) {
      context.beginPath();
      context.arc(0, 0, r, 0, Math.PI * 2);
      context.stroke();
    }
    context.restore();
    // ---- the great lamp (centre) ----
    const lit = state.flags.lampLit;
    if (lit) {
      const glow = context.createRadialGradient(640, 260, 20, 640, 260, 420);
      glow.addColorStop(0, 'rgba(255, 233, 160, 0.55)');
      glow.addColorStop(0.5, 'rgba(255, 200, 90, 0.18)');
      glow.addColorStop(1, 'rgba(255, 200, 90, 0)');
      context.fillStyle = glow;
      context.fillRect(200, HUD_H, 880, SCENE_BOTTOM - HUD_H);
      // rotating beams
      context.save();
      context.translate(640, 260);
      context.rotate(t * 0.5);
      context.fillStyle = 'rgba(255, 233, 160, 0.28)';
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(620, -70);
      context.lineTo(620, 70);
      context.closePath();
      context.fill();
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(-620, -70);
      context.lineTo(-620, 70);
      context.closePath();
      context.fill();
      context.restore();
    }
    // pedestal + reservoir
    context.fillStyle = '#8a6a34';
    context.fillRect(596, 396, 88, 28);
    context.fillStyle = '#b8a05a';
    context.fillRect(584, 330, 112, 66);
    context.strokeStyle = '#6b4a1e';
    context.lineWidth = 3;
    context.strokeRect(584, 330, 112, 66);
    if (state.flags.lampOiled || lit) {
      context.fillStyle = lit ? '#ffd76a' : '#c98a2e';
      context.fillRect(592, 352, 96, 36);
    }
    // glass chimney + lens
    context.fillStyle = lit ? 'rgba(255, 233, 160, 0.95)' : 'rgba(200, 210, 230, 0.25)';
    context.fillRect(606, 190, 68, 140);
    context.strokeStyle = '#b8a05a';
    context.lineWidth = 4;
    context.strokeRect(606, 190, 68, 140);
    context.strokeStyle = lit ? 'rgba(255, 220, 120, 0.9)' : 'rgba(180, 200, 230, 0.45)';
    context.lineWidth = 2;
    for (const r of [86, 66, 46]) {
      context.beginPath();
      context.arc(640, 260, r, 0, Math.PI * 2);
      context.stroke();
    }
    // brass rings + cap
    context.fillStyle = '#b8a05a';
    context.fillRect(588, 176, 104, 16);
    context.beginPath();
    context.moveTo(596, 176);
    context.lineTo(640, 140);
    context.lineTo(684, 176);
    context.closePath();
    context.fill();
    context.fillStyle = '#6b4a1e';
    context.fillRect(634, 118, 12, 24);
    // flame
    if (lit) {
      const flick = Math.sin(t * 9) * 4;
      context.fillStyle = '#ff9d2e';
      context.beginPath();
      context.moveTo(640, 196);
      context.quadraticCurveTo(624 + flick, 232, 640, 246);
      context.quadraticCurveTo(656 - flick, 232, 640, 196);
      context.fill();
      context.fillStyle = '#ffe9a0';
      context.beginPath();
      context.moveTo(640, 214);
      context.quadraticCurveTo(632, 236, 640, 242);
      context.quadraticCurveTo(648, 236, 640, 214);
      context.fill();
    }
    drawWren(448, 522, 1, t);
  }

  // ---- HUD, dialogue bar, inventory ----
  function drawHud(state, screen) {
    context.fillStyle = PALETTE.hud;
    context.fillRect(0, 0, FIELD.width, HUD_H);
    context.fillStyle = PALETTE.hudLine;
    context.fillRect(0, HUD_H - 2, FIELD.width, 2);
    context.textBaseline = 'alphabetic';
    text(SCENES[state.scene], 24, 34, 22, PALETTE.text, 'left', true);
    const dusk = state.dusk;
    const duskColor = dusk <= 60 ? '#ff7a5c' : PALETTE.gold;
    text(`☀ Dusk ${fmtTime(dusk)}`, FIELD.width / 2, 34, 22, duskColor, 'center');
    text(scoreLabel(state.score), FIELD.width - 220, 34, 22, PALETTE.text, 'right');
    text(movesLabel(state.moves), FIELD.width - 24, 34, 22, PALETTE.muted, 'right');
    if (screen === SCREEN_TITLE) return;
  }

  function drawDialogue(state) {
    context.fillStyle = PALETTE.dialogue;
    context.fillRect(0, DIALOG_TOP, FIELD.width, DIALOG_BOTTOM - DIALOG_TOP);
    context.fillStyle = PALETTE.panelLine;
    context.fillRect(0, DIALOG_TOP, FIELD.width, 2);
    context.fillRect(0, DIALOG_BOTTOM - 2, FIELD.width, 2);
    const { speaker, text: line } = state.dialogue;
    text(`${speaker}:`, 24, DIALOG_TOP + 26, 18, PALETTE.gold, 'left', true);
    const lines = wrap(line, 820, 19, true);
    lines.slice(0, 2).forEach((value, index) => {
      text(value, 24, DIALOG_TOP + 50 + index * 22, 19, PALETTE.text, 'left', true);
    });
    // the event log, small, on the right
    context.textBaseline = 'alphabetic';
    text('LOG', FIELD.width - 24, DIALOG_TOP + 20, 12, PALETTE.muted, 'right');
    state.log.slice(0, 3).forEach((entry, index) => {
      text(`· ${entry}`, FIELD.width - 24, DIALOG_TOP + 38 + index * 16, 13, PALETTE.muted, 'right');
    });
  }

  function drawItemIcon(id, cx, cy, s) {
    context.save();
    context.translate(cx, cy);
    context.scale(s, s);
    context.lineWidth = 2.5;
    if (id === 'lantern') {
      context.strokeStyle = '#8a6a34';
      context.beginPath();
      context.arc(0, -12, 9, Math.PI, 0);
      context.stroke();
      context.fillStyle = '#b8a05a';
      rr(-13, -12, 26, 30, 5);
      context.fill();
      context.fillStyle = '#ffe9a0';
      context.beginPath();
      context.arc(0, 3, 6, 0, Math.PI * 2);
      context.fill();
    } else if (id === 'notebook') {
      context.fillStyle = '#7a3a4a';
      rr(-13, -16, 26, 32, 3);
      context.fill();
      context.fillStyle = '#f3ead8';
      context.fillRect(-9, -12, 18, 24);
      context.strokeStyle = '#8a7a5a';
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(-5, -6);
      context.lineTo(5, -6);
      context.moveTo(-5, 0);
      context.lineTo(5, 0);
      context.moveTo(-5, 6);
      context.lineTo(2, 6);
      context.stroke();
    } else if (id === 'key') {
      context.strokeStyle = '#f2c94c';
      context.lineWidth = 4;
      context.beginPath();
      context.arc(-8, 0, 8, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(18, 0);
      context.moveTo(12, 0);
      context.lineTo(12, 7);
      context.moveTo(17, 0);
      context.lineTo(17, 7);
      context.stroke();
    } else if (id === 'oil') {
      context.fillStyle = '#b8a05a';
      context.beginPath();
      context.moveTo(-12, -10);
      context.lineTo(10, -10);
      context.lineTo(12, 14);
      context.lineTo(-12, 14);
      context.closePath();
      context.fill();
      context.strokeStyle = '#8a7a3a';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(10, -6);
      context.lineTo(20, -14);
      context.stroke();
      context.fillStyle = '#c98a2e';
      context.fillRect(-8, -2, 16, 4);
    } else if (id === 'matches') {
      context.fillStyle = '#b5506a';
      rr(-13, -8, 26, 18, 2);
      context.fill();
      context.fillStyle = '#f3ead8';
      context.fillRect(-9, -4, 18, 4);
      context.strokeStyle = '#e8c98d';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(-6, -14);
      context.lineTo(-2, -8);
      context.moveTo(4, -14);
      context.lineTo(8, -8);
      context.stroke();
      context.fillStyle = '#c65a2e';
      context.beginPath();
      context.arc(-6, -14, 2.5, 0, Math.PI * 2);
      context.arc(4, -14, 2.5, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawInventory(state) {
    context.fillStyle = PALETTE.hud;
    context.fillRect(0, INV_TOP, FIELD.width, FIELD.height - INV_TOP);
    context.fillStyle = PALETTE.hudLine;
    context.fillRect(0, INV_TOP, FIELD.width, 2);
    text('INVENTORY', 24, INV_TOP + 22, 12, PALETTE.muted, 'left');
    text(state.selected ? 'Click a hotspot to use it — or click the item again to put it away.' : 'Click an item to pick it up, then click a hotspot to use it.', FIELD.width - 24, INV_TOP + 22, 13, PALETTE.muted, 'right');
    state.inventory.forEach((item, index) => {
      const x = SLOT.x + index * (SLOT.w + SLOT.gap);
      const y = SLOT.y;
      const selected = state.selected === item.id;
      context.fillStyle = PALETTE.invSlot;
      rr(x, y, SLOT.w, SLOT.h, 10);
      context.fill();
      context.strokeStyle = selected ? PALETTE.invSlotSel : PALETTE.panelLine;
      context.lineWidth = selected ? 3 : 1.5;
      rr(x, y, SLOT.w, SLOT.h, 10);
      context.stroke();
      drawItemIcon(item.id, x + SLOT.w / 2, y + 32, 1);
      context.font = font(12, false);
      context.fillStyle = selected ? PALETTE.gold : PALETTE.text;
      context.textAlign = 'center';
      context.textBaseline = 'alphabetic';
      context.fillText(item.short ?? item.name, x + SLOT.w / 2, y + SLOT.h - 10);
    });
  }

  function drawPanel(title, lines, prompt, best) {
    const width = 640;
    const height = 150 + lines.length * 32 + 64;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(20, 16, 33, 0.82)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    rr(x, y, width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.panelLine;
    context.lineWidth = 2;
    rr(x, y, width, height, 16);
    context.stroke();
    text(title, FIELD.width / 2, y + 66, 42, PALETTE.gold, 'center', true);
    lines.forEach((line, index) => {
      text(line, FIELD.width / 2, y + 112 + index * 32, 20, PALETTE.text, 'center', true);
    });
    if (best !== undefined) text(bestLabel(best), FIELD.width / 2, y + 112 + lines.length * 32, 18, PALETTE.muted, 'center');
    text(prompt, FIELD.width / 2, y + height - 34, 20, PALETTE.gold, 'center');
  }

  /** Paint one frame: the scene, the HUD, the dialogue bar and the inventory, then a panel. */
  function draw(state, screen, best, time) {
    const t = time;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.ratio * view.scale, 0, 0, view.ratio * view.scale, view.ratio * view.x, view.ratio * view.y);
    if (state.scene === 'cliff') drawCliff(state, t);
    else if (state.scene === 'cottage') drawCottage(state, t);
    else drawLamp(state, t);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHotspots(state, t);
    drawHud(state, screen);
    drawDialogue(state);
    drawInventory(state);
    if (screen === SCREEN_TITLE) {
      drawPanel(
        'The Clockwork Lighthouse',
        ['The great lamp is dark. Three ships wait offshore.', 'Find oil, a flame, and the key — light the lamp', 'before the storm makes landfall.'],
        'Click to begin',
        best,
      );
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The dusk waits for you.'], 'Press P or click to carry on', undefined);
    } else if (screen === SCREEN_WIN) {
      drawPanel(
        'The Light Is Lit',
        ['Three ships turn for home beneath the beam.', finalLabel(state.score)],
        'Click to play again',
        best,
      );
    } else if (screen === SCREEN_LOSE) {
      drawPanel(
        'The Storm Came First',
        ['Night fell with the lamp still dark.', finalLabel(state.score)],
        'Click to try again',
        best,
      );
    }
  }

  /** CSS pixels inside the canvas -> logical playfield coordinates. */
  function toLogical(cx, cy) {
    return { x: (cx - view.x) / view.scale, y: (cy - view.y) / view.scale };
  }

  /** The inventory item at logical coordinates, or null. */
  function slotAt(x, y) {
    if (y < SLOT.y || y > SLOT.y + SLOT.h) return null;
    for (let index = 0; index < 6; index += 1) {
      const sx = SLOT.x + index * (SLOT.w + SLOT.gap);
      if (x >= sx && x < sx + SLOT.w) return index;
    }
    return null;
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toLogical, slotAt };
}

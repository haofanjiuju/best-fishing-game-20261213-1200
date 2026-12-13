// hud.js — interface painting for The Last Light on Stillwater.
// Top bar (clock, spots, coins, creel, goal), context prompts, the tension
// meter, the catch card, the tackle shop + logbook, help and the day's end.
// Everything is drawn on the game canvas; clickable regions are registered
// into game.buttons each frame for the input handler in main.js.

import {
  SPOTS, SPECIES, RARITY_NAMES, RARITY_COLORS, SHOP_ITEMS, DAY_GOAL_COINS,
  formatClock, phaseAtHour, creelCapacity, creelValue, nextTierPrice,
  speciesDiscovered, ROD_TIERS, LINE_TIERS,
} from './logic.js';
import { VIEW_W, VIEW_H, drawFish, withAlpha } from './art.js';

export const INK = '#f7f1e3';
export const INK_DIM = '#cfd8dc';
export const PANEL = 'rgba(16,28,38,0.82)';
export const PANEL_EDGE = 'rgba(247,225,180,0.35)';
export const GOLD = '#ffc857';

export function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawPanel(ctx, x, y, w, h, r = 16) {
  ctx.save();
  ctx.shadowColor = 'rgba(8,14,22,0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 5;
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.restore();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

export function drawButton(ctx, game, id, x, y, w, h, label, opts = {}) {
  const hover = game.mouse.x >= x && game.mouse.x <= x + w
    && game.mouse.y >= y && game.mouse.y <= y + h;
  const disabled = opts.disabled;
  roundRectPath(ctx, x, y, w, h, 10);
  ctx.fillStyle = disabled ? 'rgba(90,104,114,0.55)'
    : opts.primary ? (hover ? '#ffd98a' : GOLD)
    : hover ? 'rgba(247,225,180,0.32)' : 'rgba(247,225,180,0.14)';
  ctx.fill();
  ctx.strokeStyle = opts.primary ? 'rgba(122,84,20,0.7)' : PANEL_EDGE;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = disabled ? '#9fb0b8' : opts.primary ? '#4a3410' : INK;
  ctx.font = `600 ${opts.fontSize || 16}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  if (!disabled) game.buttons.push({ id, x, y, w, h });
  return hover;
}

function text(ctx, str, x, y, size, color = INK, align = 'left', weight = 600) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

// ------------------------------------------------------------------ top bar
export function drawTopHud(ctx, game) {
  const { state, hour } = game;
  const phase = phaseAtHour(hour);
  drawPanel(ctx, 14, 12, 1252, 64, 16);

  // Title + day.
  text(ctx, 'THE LAST LIGHT ON STILLWATER', 32, 33, 19, GOLD, 'left', 800);
  text(ctx, `Day ${state.day} · goal: earn ${DAY_GOAL_COINS}c before dusk`, 32, 57, 13.5, INK_DIM);

  // Clock with a sun-arc dial.
  const cx = 430;
  text(ctx, formatClock(hour), cx, 31, 24, INK, 'center', 800);
  text(ctx, `${phase.name} · ${game.weather.name}`, cx, 58, 13.5, INK_DIM, 'center');
  ctx.save();
  ctx.strokeStyle = 'rgba(247,225,180,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx + 74, 52, 24, Math.PI, 0);
  ctx.stroke();
  const dayT = Math.min(1, Math.max(0, (hour - 5.5) / 15));
  const sx = cx + 74 - Math.cos(dayT * Math.PI) * 24;
  const sy = 52 - Math.sin(dayT * Math.PI) * 24;
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(sx, sy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Spot tabs: where you fish changes what you catch.
  SPOTS.forEach((spot, i) => {
    const x = 560 + i * 138;
    const active = game.spot === spot.id;
    roundRectPath(ctx, x, 22, 130, 44, 11);
    ctx.fillStyle = active ? 'rgba(255,200,87,0.9)' : 'rgba(247,225,180,0.13)';
    ctx.fill();
    ctx.strokeStyle = PANEL_EDGE;
    ctx.stroke();
    text(ctx, spot.name, x + 65, 38, 15.5, active ? '#4a3410' : INK, 'center', 700);
    text(ctx, `press ${spot.key}`, x + 65, 56, 11.5, active ? '#7a5a20' : INK_DIM, 'center');
    game.buttons.push({ id: `spot:${spot.id}`, x, y: 22, w: 130, h: 44 });
  });

  // Coins, creel, catches: the day counted at a glance.
  const rx = 990;
  drawCoinIcon(ctx, rx, 33);
  text(ctx, `${state.coins}c`, rx + 18, 33, 21, GOLD, 'left', 800);
  text(ctx, `creel ${state.creel.length}/${creelCapacity(state)} · ${creelValue(state)}c`, rx + 2, 59, 13.5, INK_DIM);
  text(ctx, `caught today: ${game.dayCatches.length}`, rx + 150, 33, 16, INK, 'left', 700);
  const dayValue = game.dayCatches.reduce((s, c) => s + c.value, 0);
  text(ctx, `day's worth ${dayValue}c`, rx + 150, 59, 13.5, dayValue >= DAY_GOAL_COINS ? '#7fd08c' : INK_DIM);

  drawButton(ctx, game, 'shop', 1152, 88, 114, 38, 'Shop · B');
  drawButton(ctx, game, 'log', 1152, 132, 114, 38, 'Log · L');
  drawButton(ctx, game, 'help', 1152, 176, 114, 38, 'Help · H');
  drawButton(ctx, game, 'sound', 1152, 220, 114, 38, game.audio.muted ? 'Sound off' : 'Sound on');
}

export function drawCoinIcon(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(x, y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#8a6410';
  ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('c', x, y + 1);
  ctx.restore();
}

// ------------------------------------------------------------- bottom prompt
export function drawPrompt(ctx, game) {
  const msg = game.prompt;
  if (!msg) return;
  ctx.font = '600 17px "Segoe UI", system-ui, sans-serif';
  const w = Math.min(860, ctx.measureText(msg).width + 44);
  const x = (VIEW_W - w) / 2;
  const y = VIEW_H - 58;
  drawPanel(ctx, x, y, w, 44, 22);
  text(ctx, msg, VIEW_W / 2, y + 23, 17, INK, 'center');
}

export function drawGearStrip(ctx, game) {
  const { state } = game;
  const rod = ROD_TIERS[state.gear.rod].name;
  const line = LINE_TIERS[state.gear.line].name;
  drawPanel(ctx, 14, VIEW_H - 58, 318, 44, 14);
  text(ctx, `${rod} · ${line}`, 30, VIEW_H - 43, 14.5, INK);
  text(ctx, `bait ×${state.bait}${state.gear.lantern ? ' · lantern lit' : ''} · log ${speciesDiscovered(state)}/${SPECIES.length}`,
    30, VIEW_H - 24, 13, INK_DIM);
}

// -------------------------------------------------------------- tension meter
export function drawTensionMeter(ctx, game) {
  const f = game.fight;
  if (!f) return;
  const snapAt = LINE_TIERS[game.state.gear.line].snapAt;
  const x = 330;
  const y = VIEW_H - 128;
  const w = 620;
  const h = 30;
  drawPanel(ctx, x - 18, y - 44, w + 36, 104, 16);
  text(ctx, 'LINE TENSION', x, y - 24, 14, INK_DIM, 'left', 800);
  const zoneLabel = f.tension < 18 ? 'SLACK — hook may slip'
    : f.tension < 72 ? 'IN THE GREEN — reel!'
    : f.tension < snapAt ? 'DANGER — ease off!' : 'SNAPPING!';
  const zoneColor = f.tension < 18 ? '#57b6e8' : f.tension < 72 ? '#7fd08c' : '#ff7a5c';
  text(ctx, zoneLabel, x + w, y - 24, 15, zoneColor, 'right', 800);

  const maxScale = 150;
  const px = (v) => x + (Math.min(maxScale, v) / maxScale) * w;
  const zones = [
    [0, 18, '#3d6e8c'], [18, 72, '#4a9e5c'], [72, snapAt, '#d97b2f'], [snapAt, maxScale, '#c0392b'],
  ];
  for (const [lo, hi, color] of zones) {
    ctx.fillStyle = color;
    ctx.fillRect(px(lo), y, px(hi) - px(lo), h);
  }
  roundRectPath(ctx, x, y, w, h, 8);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Needle.
  const nx = px(f.tension);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(nx, y - 8);
  ctx.lineTo(nx - 8, y - 20);
  ctx.lineTo(nx + 8, y - 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(nx - 2, y - 4, 4, h + 8);
  text(ctx, 'snap', px(snapAt), y + h + 14, 11.5, '#ff9a86', 'center', 700);

  // Distance to the dock and the fish's remaining strength.
  const distW = 300;
  text(ctx, `line out ${f.distance.toFixed(1)} m`, x, y + h + 15, 13.5, INK_DIM);
  roundRectPath(ctx, x + 128, y + h + 8, distW, 12, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fill();
  roundRectPath(ctx, x + 128, y + h + 8, distW * Math.max(0, 1 - f.distance / 20), 12, 6);
  ctx.fillStyle = '#57b6e8';
  ctx.fill();
  const staminaT = Math.max(0, f.staminaLeft / f.stamina);
  text(ctx, f.staminaLeft <= 0 ? 'fish is spent — bring it in!' : `fish strength ${Math.round(staminaT * 100)}%`,
    x + w, y + h + 15, 13.5, staminaT < 0.25 ? '#7fd08c' : INK_DIM, 'right');
}

export function drawSurgeBanner(ctx, game) {
  const f = game.fight;
  if (!f) return;
  let msg = null;
  let color = '#ff7a5c';
  if (f.surging > 0) msg = 'IT RUNS!  Let it take line — do not reel against the surge';
  else if (f.telegraph > 0) { msg = 'SURGE INCOMING — ease off the reel…'; color = GOLD; }
  if (!msg) return;
  ctx.font = '800 21px "Segoe UI", system-ui, sans-serif';
  const w = ctx.measureText(msg).width + 52;
  const x = (VIEW_W - w) / 2;
  roundRectPath(ctx, x, 96, w, 46, 23);
  ctx.fillStyle = 'rgba(60,24,14,0.85)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, msg, VIEW_W / 2, 120, 21, color, 'center', 800);
}

// ----------------------------------------------------------------- catch card
export function drawCatchCard(ctx, game) {
  const c = game.lastCatch;
  if (!c) return;
  const species = SPECIES.find((s) => s.id === c.speciesId);
  const x = 350;
  const y = 118;
  const w = 580;
  const h = 452;
  ctx.fillStyle = 'rgba(10,18,28,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawPanel(ctx, x, y, w, h, 22);
  const rarityColor = RARITY_COLORS[c.rarity];
  roundRectPath(ctx, x, y, w, 8, 4);
  ctx.fillStyle = rarityColor;
  ctx.fill();

  if (c.isNew) {
    roundRectPath(ctx, x + w - 178, y + 22, 152, 34, 17);
    ctx.fillStyle = GOLD;
    ctx.fill();
    text(ctx, 'NEW SPECIES!', x + w - 102, y + 40, 15, '#4a3410', 'center', 800);
  }
  text(ctx, c.trophy ? 'A TROPHY CATCH' : 'CAUGHT!', x + 34, y + 40, 17, GOLD, 'left', 800);
  text(ctx, species.name, x + 34, y + 76, 38, INK, 'left', 800);
  const stars = '★'.repeat(c.rarity + 1) + '☆'.repeat(4 - c.rarity);
  text(ctx, `${stars}  ${RARITY_NAMES[c.rarity]}`, x + 34, y + 108, 17, rarityColor, 'left', 700);

  // The fish itself, large, over a ripple pool.
  ctx.save();
  ctx.fillStyle = 'rgba(87,182,232,0.14)';
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + 218, 238, 66, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,220,250,0.35)';
  ctx.lineWidth = 2;
  for (const r of [150, 196, 238]) {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + 218, r, r * 0.28, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  const size = 134 + Math.min(64, c.weightKg * 11);
  drawFish(ctx, species, x + w / 2, y + 214, size, { t: game.t, bend: Math.sin(game.t * 3) * 0.12 });

  const stats = [
    [`${c.weightKg.toFixed(2)} kg`, 'weight'],
    [`${c.lengthCm} cm`, 'length'],
    [`${c.value} coins`, 'market value'],
    [`#${game.dayCatches.length} today`, 'in the creel'],
  ];
  stats.forEach(([value, label], i) => {
    const sx = x + 44 + i * 132;
    text(ctx, value, sx + 56, y + 316, 22, i === 2 ? GOLD : INK, 'center', 800);
    text(ctx, label, sx + 56, y + 340, 13, INK_DIM, 'center');
  });
  text(ctx, species.blurb, x + w / 2, y + 372, 15.5, INK_DIM, 'center', 500);
  drawButton(ctx, game, 'keep', x + w / 2 - 130, y + h - 62, 260, 44, 'Back to the water  ⏎', { primary: true, fontSize: 17 });
}

// ------------------------------------------------------------- shop + logbook
export function drawShopLog(ctx, game) {
  const { state } = game;
  ctx.fillStyle = 'rgba(10,18,28,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const dayValue = game.dayCatches.reduce((s, c) => s + c.value, 0);
  text(ctx, "Maren's Tackle Shop  ·  Logbook", VIEW_W / 2, 116, 30, INK, 'center', 800);
  text(ctx, `coins ${state.coins}c   ·   creel ${state.creel.length}/${creelCapacity(state)} worth ${creelValue(state)}c`
    + `   ·   day's worth ${dayValue}c of ${DAY_GOAL_COINS}c goal   ·   species ${speciesDiscovered(state)}/${SPECIES.length}`,
  VIEW_W / 2, 146, 16.5, GOLD, 'center', 700);

  // Left: the shop.
  const sx = 56;
  const sy = 172;
  const sw = 560;
  drawPanel(ctx, sx, sy, sw, 472, 18);
  text(ctx, 'TACKLE', sx + 26, sy + 30, 16, GOLD, 'left', 800);
  drawButton(ctx, game, 'sell', sx + sw - 236, sy + 12, 212, 38,
    state.creel.length ? `Sell creel · +${creelValue(state)}c` : 'Creel is empty',
    { primary: state.creel.length > 0, disabled: state.creel.length === 0, fontSize: 15.5 });
  SHOP_ITEMS.forEach((item, i) => {
    const y = sy + 66 + i * 66;
    const price = nextTierPrice(state, item);
    const ownedLabel = item.kind === 'tier'
      ? item.tiers[state.gear[item.id]].name
      : item.kind === 'once' ? (state.gear[item.id] ? 'Owned' : 'Not owned')
      : `you carry ×${state.bait}`;
    const nextLabel = price === null ? 'best owned'
      : item.kind === 'tier' ? item.tiers[state.gear[item.id] + 1].name
      : item.name;
    text(ctx, item.name, sx + 26, y + 14, 17.5, INK, 'left', 750);
    text(ctx, `${ownedLabel}${price !== null && item.kind === 'tier' ? `  →  ${nextLabel}` : ''}`,
      sx + 26, y + 36, 13.5, INK_DIM);
    text(ctx, item.blurb, sx + 26, y + 54, 12.5, withAlpha('#cfd8dc', 0.75));
    if (price !== null) {
      drawButton(ctx, game, `buy:${item.id}`, sx + sw - 140, y + 4, 116, 40,
        `Buy · ${price}c`, { disabled: state.coins < price, fontSize: 15.5 });
    } else {
      text(ctx, '✓ owned', sx + sw - 82, y + 24, 15, '#7fd08c', 'center', 700);
    }
  });

  // Right: the logbook grid, discovered in colour, the rest as silhouettes.
  const lx = 648;
  const ly = 172;
  const lw = 576;
  drawPanel(ctx, lx, ly, lw, 472, 18);
  text(ctx, `LOGBOOK — ${speciesDiscovered(state)} of ${SPECIES.length} species`, lx + 26, ly + 30, 16, GOLD, 'left', 800);
  SPECIES.forEach((sp, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const cx = lx + 20 + col * 138;
    const cy = ly + 52 + row * 104;
    const entry = state.log[sp.id];
    roundRectPath(ctx, cx, cy, 128, 94, 12);
    ctx.fillStyle = entry ? 'rgba(87,182,232,0.13)' : 'rgba(255,255,255,0.045)';
    ctx.fill();
    ctx.strokeStyle = entry ? withAlpha(RARITY_COLORS[sp.rarity], 0.65) : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    drawFish(ctx, sp, cx + 64, cy + 34, 62, { silhouette: !entry, alpha: entry ? 1 : 0.55, t: game.t });
    if (entry) {
      text(ctx, sp.name, cx + 64, cy + 68, 12.5, INK, 'center', 700);
      text(ctx, `×${entry.count} · best ${entry.bestKg.toFixed(2)}kg`, cx + 64, cy + 84, 11.5, INK_DIM, 'center');
    } else {
      text(ctx, '???', cx + 64, cy + 70, 14, INK_DIM, 'center', 700);
      text(ctx, RARITY_NAMES[sp.rarity], cx + 64, cy + 86, 11, withAlpha(RARITY_COLORS[sp.rarity], 0.8), 'center');
    }
  });

  drawButton(ctx, game, 'close-overlay', VIEW_W / 2 - 110, 656, 220, 42, 'Back to fishing  Esc', { primary: true });
}

// ---------------------------------------------------------------------- help
export function drawHelp(ctx, game) {
  ctx.fillStyle = 'rgba(10,18,28,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = 290;
  const y = 104;
  const w = 700;
  drawPanel(ctx, x, y, w, 512, 20);
  text(ctx, 'How to fish Stillwater', x + w / 2, y + 42, 30, INK, 'center', 800);
  const lines = [
    ['Aim', 'Move the mouse over the water. Rising rings mark feeding fish.'],
    ['Cast', 'Hold mouse / Space to charge power, release to cast. Land in a ring!'],
    ['Wait', 'Watch the shadow circle your bobber. Nibbles are not the bite.'],
    ['Hook', 'When the bobber plunges and “!” flashes, press fast to set the hook.'],
    ['Reel', 'Hold to reel, release to ease off. Keep tension in the green.'],
    ['Surges', 'The fish telegraphs, then runs. Never reel against a surge —'],
    ['', 'sustained red tension snaps the line; long slack shakes the hook.'],
    ['Spots', '1 Willow Dock · 2 Reed Shallows · 3 Deep Channel.'],
    ['Day', 'Dawn to dusk. Species follow spot, hour and weather.'],
    ['Shop', 'B sells your creel and buys gear that changes the cast.'],
    ['Goal', `Earn ${DAY_GOAL_COINS}c in a day and fill the logbook (${SPECIES.length} species).`],
    ['Keys', 'L log · H help · M mute · P pause · Esc close'],
  ];
  lines.forEach(([key, line], i) => {
    const ly = y + 92 + i * 32;
    if (key) text(ctx, key, x + 56, ly, 16.5, GOLD, 'left', 800);
    text(ctx, line, x + 150, ly, 16.5, INK);
  });
  drawButton(ctx, game, 'close-overlay', x + w / 2 - 110, y + 512 - 58, 220, 42, 'Back to fishing  Esc', { primary: true });
}

// --------------------------------------------------------------------- title
export function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(10,18,28,0.38)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = 340;
  const y = 150;
  const w = 600;
  drawPanel(ctx, x, y, w, 380, 24);
  text(ctx, 'THE LAST LIGHT', x + w / 2, y + 72, 52, INK, 'center', 800);
  text(ctx, 'ON STILLWATER', x + w / 2, y + 124, 52, GOLD, 'center', 800);
  text(ctx, 'One lake, one day, sixteen species.', x + w / 2, y + 172, 19, INK_DIM, 'center', 500);
  text(ctx, 'Cast into the rising rings, read the bite,', x + w / 2, y + 208, 17, INK, 'center', 500);
  text(ctx, 'and never reel against the surge.', x + w / 2, y + 234, 17, INK, 'center', 500);
  text(ctx, `Earn ${DAY_GOAL_COINS} coins before dusk · fill the logbook`, x + w / 2, y + 272, 15.5, GOLD, 'center', 700);
  const pulse = 0.75 + Math.sin(game.t * 3.2) * 0.25;
  ctx.save();
  ctx.globalAlpha = pulse;
  drawButton(ctx, game, 'begin', x + w / 2 - 150, y + 300, 300, 52, 'Begin the day  ⏎', { primary: true, fontSize: 19 });
  ctx.restore();
}

// ------------------------------------------------------------------ day's end
export function drawDayEnd(ctx, game) {
  const s = game.daySummary;
  if (!s) return;
  ctx.fillStyle = 'rgba(10,18,28,0.5)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = 360;
  const y = 104;
  const w = 560;
  drawPanel(ctx, x, y, w, 500, 22);
  text(ctx, `Day ${game.state.day} — the light is gone`, x + w / 2, y + 46, 29, INK, 'center', 800);
  // Grade medallion.
  ctx.save();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(x + w / 2, y + 138, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = 4;
  ctx.stroke();
  text(ctx, s.grade, x + w / 2, y + 140, 58, '#4a3410', 'center', 800);
  ctx.restore();
  const rows = [
    ['Fish caught', `${s.count}`],
    ['Species today', `${s.speciesCount} of ${SPECIES.length}`],
    ["The day was worth", `${s.value} coins`],
    ['Goal', s.goalMet ? `${DAY_GOAL_COINS}c — met!` : `${DAY_GOAL_COINS}c — ${DAY_GOAL_COINS - s.value}c short`],
    ['Best fish', s.best ? `${s.best.name} · ${s.best.weightKg.toFixed(2)}kg · ${s.best.value}c` : '—'],
    ['Logbook', `${speciesDiscovered(game.state)} of ${SPECIES.length} species`],
    ['Coins in pocket', `${game.state.coins}c (creel sold)`],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 228 + i * 34;
    text(ctx, label, x + 70, ry, 17, INK_DIM);
    text(ctx, value, x + w - 70, ry, 17, INK, 'right', 750);
  });
  drawButton(ctx, game, 'next-day', x + w / 2 - 140, y + 500 - 64, 280, 48,
    `Start day ${game.state.day + 1}  ⏎`, { primary: true, fontSize: 18 });
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10,18,28,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'PAUSED', VIEW_W / 2, VIEW_H / 2 - 16, 44, INK, 'center', 800);
  text(ctx, 'Press P to return to the water', VIEW_W / 2, VIEW_H / 2 + 28, 18, INK_DIM, 'center');
}

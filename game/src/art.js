// art.js — every painted thing in The Last Light on Stillwater.
// Layered canvas scenery (sky, sun path, ridges, pine shore, living water),
// the dock and angler, reeds and lilies, and a parametric fish painter that
// gives each of the sixteen species its own silhouette, colours and markings.
// All art is drawn from code at run time; the game ships no image files.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const HORIZON_Y = 312;

// ------------------------------------------------------------- colour helpers
export function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mixHex(a, b, t) {
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function withAlpha(hex, alpha) {
  if (hex.startsWith('rgb')) return hex.replace('rgb', 'rgba').replace(')', `,${alpha})`);
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

// ------------------------------------------------------- the day's light arc
// Keyframes across the fishing day; paletteAt interpolates between them so
// dawn melts into morning and golden hour into dusk without a visible cut.
const LIGHT_KEYS = [
  { hour: 5.5, skyTop: '#33477e', skyMid: '#b4658a', skyLow: '#f2a56b', sun: '#ffd9a0',
    ridgeFar: '#5a5f8e', ridgeNear: '#3d4a6e', shore: '#2c3a4a', waterTop: '#7a6a8e',
    waterDeep: '#2e3a5e', glitter: '#ffc98a', cloud: '#f7c8a8', ambient: 0.55 },
  { hour: 8, skyTop: '#5f9fd8', skyMid: '#a8d0ea', skyLow: '#fdeecb', sun: '#fff3c4',
    ridgeFar: '#7d97b5', ridgeNear: '#55708c', shore: '#3c5a4a', waterTop: '#6fa8c4',
    waterDeep: '#2e5a74', glitter: '#fff0bc', cloud: '#ffffff', ambient: 0.85 },
  { hour: 12.5, skyTop: '#3f8fd2', skyMid: '#8fc8ec', skyLow: '#e8f6fb', sun: '#fffbe8',
    ridgeFar: '#86a8c4', ridgeNear: '#5d7f9c', shore: '#40624e', waterTop: '#5f9ec0',
    waterDeep: '#26536e', glitter: '#ffffff', cloud: '#ffffff', ambient: 1 },
  { hour: 16, skyTop: '#5a93cc', skyMid: '#b3d2e8', skyLow: '#ffe9c4', sun: '#ffedb8',
    ridgeFar: '#7d94b0', ridgeNear: '#546e88', shore: '#3c5a48', waterTop: '#6398b4',
    waterDeep: '#2c546e', glitter: '#ffe9b0', cloud: '#fff6e8', ambient: 0.92 },
  { hour: 18.6, skyTop: '#4a4a8c', skyMid: '#c46a7d', skyLow: '#ffb36b', sun: '#ffd166',
    ridgeFar: '#6a5a86', ridgeNear: '#463e66', shore: '#2e3c42', waterTop: '#8a6a7d',
    waterDeep: '#33355e', glitter: '#ffb36b', cloud: '#f9b48a', ambient: 0.68 },
  { hour: 20.5, skyTop: '#1d2447', skyMid: '#4a3a6e', skyLow: '#c46a6a', sun: '#f2a56b',
    ridgeFar: '#3a3660', ridgeNear: '#2a2c4a', shore: '#1e2c30', waterTop: '#4a4470',
    waterDeep: '#1c2242', glitter: '#f2a56b', cloud: '#8a6a8e', ambient: 0.42 },
];

export function paletteAt(hour) {
  let a = LIGHT_KEYS[0];
  let b = LIGHT_KEYS[LIGHT_KEYS.length - 1];
  for (let i = 0; i < LIGHT_KEYS.length - 1; i++) {
    if (hour >= LIGHT_KEYS[i].hour && hour <= LIGHT_KEYS[i + 1].hour) {
      a = LIGHT_KEYS[i];
      b = LIGHT_KEYS[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, b.hour - a.hour);
  const t = Math.min(1, Math.max(0, (hour - a.hour) / span));
  const out = { hour };
  for (const key of Object.keys(a)) {
    if (key === 'hour') continue;
    out[key] = typeof a[key] === 'number'
      ? a[key] + (b[key] - a[key]) * t
      : mixHex(a[key], b[key], t);
  }
  // The sun rides an arc: rises left of the ridge, sets into the channel.
  const dayT = Math.min(1, Math.max(0, (hour - 5.5) / 15));
  out.sunX = 240 + dayT * 820;
  out.sunY = HORIZON_Y - 26 - Math.sin(dayT * Math.PI) * 215;
  out.dayT = dayT;
  return out;
}

// ------------------------------------------------------------------ the sky
export function drawSky(ctx, pal, t, weatherId) {
  const g = ctx.createLinearGradient(0, 0, 0, HORIZON_Y + 4);
  g.addColorStop(0, pal.skyTop);
  g.addColorStop(0.55, pal.skyMid);
  g.addColorStop(1, pal.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, HORIZON_Y + 4);

  // Stars fade in as the light goes.
  if (pal.ambient < 0.75) {
    ctx.save();
    for (let i = 0; i < 90; i++) {
      const x = (i * 173.3) % VIEW_W;
      const y = (i * 97.7) % 210;
      const tw = 0.5 + 0.5 * Math.sin(t * 1.7 + i * 2.3);
      ctx.globalAlpha = (0.75 - pal.ambient) * 1.6 * tw;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.restore();
  }

  // Sun disc with a soft halo; the halo carries the mood of the hour.
  const halo = ctx.createRadialGradient(pal.sunX, pal.sunY, 4, pal.sunX, pal.sunY, 190);
  halo.addColorStop(0, withAlpha('#ffffff', 0.55 * pal.ambient + 0.2));
  halo.addColorStop(0.25, withAlpha(pal.sun.startsWith('#') ? pal.sun : '#ffd9a0', 0.35));
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(pal.sunX - 200, pal.sunY - 200, 400, 400);
  ctx.beginPath();
  ctx.arc(pal.sunX, pal.sunY, 30, 0, Math.PI * 2);
  ctx.fillStyle = pal.sun;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(pal.sunX, pal.sunY, 34, 0, Math.PI * 2);
  ctx.strokeStyle = withAlpha('#ffffff', 0.35);
  ctx.lineWidth = 3;
  ctx.stroke();

  drawClouds(ctx, pal, t, weatherId);
  drawBirds(ctx, pal, t);
}

function drawClouds(ctx, pal, t, weatherId) {
  const grey = weatherId === 'drizzle' || weatherId === 'mist';
  ctx.save();
  for (let i = 0; i < 7; i++) {
    const speed = 4 + i * 1.3;
    const x = ((i * 263 + t * speed) % (VIEW_W + 340)) - 170;
    const y = 42 + (i % 4) * 38 + Math.sin(i * 7.1) * 10;
    const s = 0.7 + (i % 3) * 0.35;
    ctx.globalAlpha = grey ? 0.44 : 0.26 + pal.ambient * 0.26;
    ctx.fillStyle = grey ? mixHex('#8a97a8', '#5d6a7d', 1 - pal.ambient) : pal.cloud;
    for (const [dx, dy, r] of [[0, 0, 40], [40, 7, 30], [-42, 9, 27], [13, -15, 29], [-17, -11, 24], [26, -6, 22]]) {
      ctx.beginPath();
      ctx.ellipse(x + dx * s, y + dy * s, r * s * 1.45, r * s * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawBirds(ctx, pal, t) {
  if (pal.ambient < 0.5) return;
  ctx.save();
  ctx.strokeStyle = withAlpha('#26324a', 0.65 * pal.ambient);
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const x = ((i * 331 + t * (13 + i * 3)) % (VIEW_W + 160)) - 80;
    const y = 86 + i * 26 + Math.sin(t * 0.9 + i * 2.1) * 9;
    const flap = Math.sin(t * 7 + i * 1.7) * 5;
    ctx.beginPath();
    ctx.moveTo(x - 11, y + flap);
    ctx.quadraticCurveTo(x - 4, y - 4, x, y);
    ctx.quadraticCurveTo(x + 4, y - 4, x + 11, y + flap);
    ctx.stroke();
  }
  ctx.restore();
}

// ------------------------------------------------------------- ridges & shore
function ridgePath(ctx, baseY, amp, seed, jag) {
  ctx.beginPath();
  ctx.moveTo(-20, HORIZON_Y + 2);
  for (let x = -20; x <= VIEW_W + 20; x += 16) {
    const n = Math.sin(x * 0.004 + seed) * 0.55
      + Math.sin(x * 0.011 + seed * 2.7) * 0.3
      + Math.sin(x * 0.033 + seed * 5.1) * jag;
    ctx.lineTo(x, baseY - amp * (0.55 + n * 0.45));
  }
  ctx.lineTo(VIEW_W + 20, HORIZON_Y + 2);
  ctx.closePath();
}

export function drawRidges(ctx, pal, t) {
  ctx.fillStyle = pal.ridgeFar;
  ridgePath(ctx, HORIZON_Y - 46, 128, 1.7, 0.16);
  ctx.fill();
  // Snow light on the far ridge at bright hours.
  if (pal.ambient > 0.7) {
    ctx.save();
    ctx.globalAlpha = (pal.ambient - 0.7) * 1.4;
    ctx.fillStyle = '#ffffff';
    ridgePath(ctx, HORIZON_Y - 118, 52, 1.7, 0.16);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = pal.ridgeNear;
  ridgePath(ctx, HORIZON_Y - 8, 84, 4.9, 0.22);
  ctx.fill();
  drawPineShore(ctx, pal, t);
}

function drawPineShore(ctx, pal, t) {
  ctx.fillStyle = pal.shore;
  ctx.beginPath();
  ctx.moveTo(-20, HORIZON_Y + 2);
  for (let x = -20; x <= VIEW_W + 20; x += 20) {
    ctx.lineTo(x, HORIZON_Y - 14 - Math.sin(x * 0.006 + 2.2) * 10 - Math.sin(x * 0.021) * 4);
  }
  ctx.lineTo(VIEW_W + 20, HORIZON_Y + 2);
  ctx.closePath();
  ctx.fill();
  // Individual pines along the far shore, denser toward the edges.
  for (let i = 0; i < 64; i++) {
    const x = (i * 79.7) % VIEW_W;
    const edge = Math.abs(x - VIEW_W / 2) / (VIEW_W / 2);
    if (edge < 0.25 && i % 3 === 0) continue; // keep the sun path open
    const h = 26 + ((i * 37) % 30) + edge * 16;
    const baseY = HORIZON_Y - 8 - Math.sin(x * 0.006 + 2.2) * 10;
    drawPine(ctx, x, baseY, h, pal.shore);
  }
}

export function drawPine(ctx, x, baseY, h, color) {
  ctx.fillStyle = color;
  const w = h * 0.34;
  for (let tier = 0; tier < 3; tier++) {
    const ty = baseY - h * (0.32 + tier * 0.26);
    const tw = w * (1 - tier * 0.26);
    ctx.beginPath();
    ctx.moveTo(x - tw / 2, ty);
    ctx.lineTo(x, ty - h * 0.42);
    ctx.lineTo(x + tw / 2, ty);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillRect(x - 2, baseY - h * 0.34, 4, h * 0.34);
}

// ------------------------------------------------------------------ the water
export function drawWater(ctx, pal, t, weatherId, spotId) {
  const g = ctx.createLinearGradient(0, HORIZON_Y, 0, VIEW_H);
  g.addColorStop(0, pal.waterTop);
  g.addColorStop(0.35, mixHex(pal.waterTop.startsWith('#') ? pal.waterTop : '#5f8aa8', '#2e5a74', 0.45));
  g.addColorStop(1, pal.waterDeep);
  ctx.fillStyle = g;
  ctx.fillRect(0, HORIZON_Y, VIEW_W, VIEW_H - HORIZON_Y);

  // Reflected ridge, wobbling in horizontal slices.
  ctx.save();
  ctx.fillStyle = pal.ridgeNear;
  for (let y = 0; y < 58; y += 7) {
    ctx.globalAlpha = 0.1 * (1 - y / 70);
    for (let seg = 0; seg < 7; seg++) {
      const wob = Math.sin(t * 1.3 + y * 0.35 + seg * 1.7) * (4 + y * 0.14);
      const segX = seg * 196 + ((y * 37 + seg * 61) % 70) + wob;
      ctx.fillRect(segX, HORIZON_Y + 3 + y, 120 + ((seg * 53 + y) % 60), 3.2);
    }
  }
  ctx.restore();

  // Sun glitter path: short bright dashes under the sun, denser near horizon.
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 190; i++) {
    const hash = (n) => {
      const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    const row = hash(i);
    const y = HORIZON_Y + 6 + Math.pow(row, 1.6) * 330;
    const spread = 30 + (y - HORIZON_Y) * 0.62;
    const drift = Math.sin(t * (1.1 + row) + i * 2.39) * 14;
    const x = pal.sunX + (hash(i + 500) - 0.5) * 2 * spread + drift;
    const len = 6 + row * 26 + Math.sin(t * 2.2 + i) * 4;
    ctx.globalAlpha = (0.16 + 0.5 * (1 - row)) * (0.45 + pal.ambient * 0.55);
    ctx.strokeStyle = pal.glitter;
    ctx.lineWidth = 1.6 + row * 2.2;
    ctx.beginPath();
    ctx.moveTo(x - len / 2, y);
    ctx.lineTo(x + len / 2, y);
    ctx.stroke();
  }
  ctx.restore();

  // Wind lanes: long soft streaks drifting across the whole lake.
  ctx.save();
  ctx.lineCap = 'round';
  const wind = weatherId === 'breeze' ? 2.1 : weatherId === 'drizzle' ? 1.4 : 1;
  for (let i = 0; i < 46; i++) {
    const y = HORIZON_Y + 16 + ((i * 89.3) % 370);
    const x = ((i * 271.7 + t * (9 + (i % 5) * 4) * wind) % (VIEW_W + 260)) - 130;
    const len = 34 + (i % 6) * 17;
    ctx.globalAlpha = 0.05 + 0.07 * ((i * 31) % 10) / 10;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2 + (y - HORIZON_Y) / 130;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len / 2, y + Math.sin(t * 2 + i) * 2.4, x + len, y);
    ctx.stroke();
  }
  ctx.restore();

  if (spotId === 'reeds') drawLilyPads(ctx, pal, t);
  if (weatherId === 'drizzle') drawRain(ctx, t);
  if (weatherId === 'mist') drawMist(ctx, pal, t);
}

function drawLilyPads(ctx, pal, t) {
  const pads = [[470, 560, 34], [560, 610, 26], [1010, 585, 38], [1120, 645, 28], [700, 655, 30], [905, 520, 22]];
  for (let i = 0; i < pads.length; i++) {
    const [x, y, r] = pads[i];
    const bob = Math.sin(t * 1.2 + i * 1.9) * 2;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.fillStyle = mixHex('#3f7d4a', '#1e3a2a', 1 - pal.ambient);
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.36, 0, 0.35, Math.PI * 2 - 0.35);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = withAlpha('#bfe3b8', 0.35);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.72, r * 0.24, 0, 0.4, Math.PI * 2 - 0.4);
    ctx.stroke();
    if (i % 2 === 0) {
      ctx.fillStyle = '#f2a8c0';
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * 6, -4 + Math.sin(a) * 3, 6, 3.6, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(0, -4, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawRain(ctx, t) {
  ctx.save();
  ctx.strokeStyle = 'rgba(220,238,250,0.4)';
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 110; i++) {
    const x = ((i * 131.7 + t * 190) % (VIEW_W + 80)) - 40;
    const y = ((i * 83.3 + t * 520) % (VIEW_H + 40)) - 20;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 5, y + 15);
    ctx.stroke();
  }
  // Rain rings stippling the surface.
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  for (let i = 0; i < 26; i++) {
    const x = (i * 197.9) % VIEW_W;
    const y = HORIZON_Y + 30 + ((i * 67.7) % 340);
    const r = 3 + ((t * 22 + i * 7) % 11);
    ctx.globalAlpha = Math.max(0, 0.5 - r * 0.04);
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.7, r * 0.55, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMist(ctx, pal, t) {
  ctx.save();
  for (let band = 0; band < 4; band++) {
    const y = HORIZON_Y - 26 + band * 42;
    const drift = Math.sin(t * 0.14 + band * 1.8) * 60;
    const g = ctx.createLinearGradient(0, y - 26, 0, y + 26);
    g.addColorStop(0, 'rgba(240,246,250,0)');
    g.addColorStop(0.5, `rgba(240,246,250,${0.24 - band * 0.035})`);
    g.addColorStop(1, 'rgba(240,246,250,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-80 + drift, y - 26, VIEW_W + 160, 52);
  }
  ctx.restore();
}

// ---------------------------------------------------------- reeds & shoreline
export function drawReedBank(ctx, pal, t, side, density) {
  // Foreground reeds frame the scene; they sway with the same wind as the water.
  ctx.save();
  const baseX = side === 'left' ? 0 : VIEW_W;
  const dir = side === 'left' ? 1 : -1;
  for (let i = 0; i < density; i++) {
    const x = baseX + dir * ((i * 47.3) % 150);
    const h = 120 + ((i * 61.7) % 150);
    const sway = Math.sin(t * 1.15 + i * 1.37) * (5 + h * 0.03);
    const lean = dir * (6 + (i % 5) * 4);
    ctx.strokeStyle = mixHex('#4a7d4e', '#22382a', 1 - pal.ambient);
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, VIEW_H + 6);
    ctx.quadraticCurveTo(x + lean * 0.4, VIEW_H - h * 0.6, x + lean + sway, VIEW_H - h);
    ctx.stroke();
    if (i % 3 === 0) {
      // Cattail head.
      const hx = x + lean + sway;
      const hy = VIEW_H - h;
      ctx.strokeStyle = mixHex('#7a5230', '#3a2a1a', 1 - pal.ambient);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(hx, hy + 26);
      ctx.lineTo(hx + sway * 0.14, hy - 6);
      ctx.stroke();
    }
    if (i % 2 === 0) {
      // A long leaf blade.
      ctx.strokeStyle = mixHex('#5d9159', '#2a4630', 1 - pal.ambient);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x + dir * 8, VIEW_H + 4);
      ctx.quadraticCurveTo(
        x + dir * 34 + sway, VIEW_H - h * 0.55,
        x + dir * (52 + (i % 4) * 12) + sway * 1.6, VIEW_H - h * 0.72,
      );
      ctx.stroke();
    }
  }
  ctx.restore();
}

// --------------------------------------------------------------- dock & angler
// The angler stands at the end of a plank dock, lower left. The rod is drawn
// separately by the game because it bends with cast and fight state.
export const ANGLER = { x: 238, feetY: 588, handX: 282, handY: 492 };

export function drawDock(ctx, pal, t) {
  ctx.save();
  const plankTop = mixHex('#8a6a4a', '#4a3826', 1 - pal.ambient);
  const plankSide = mixHex('#6e5236', '#38281a', 1 - pal.ambient);
  // Deck in shallow perspective, running from the left edge to the angler.
  ctx.fillStyle = plankTop;
  ctx.beginPath();
  ctx.moveTo(-10, 636);
  ctx.lineTo(330, 596);
  ctx.lineTo(356, 626);
  ctx.lineTo(-10, 700);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = plankSide;
  ctx.beginPath();
  ctx.moveTo(-10, 700);
  ctx.lineTo(356, 626);
  ctx.lineTo(356, 648);
  ctx.lineTo(-10, 720);
  ctx.closePath();
  ctx.fill();
  // Plank seams and grain.
  ctx.strokeStyle = withAlpha('#2e2014', 0.5);
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const x = i * 42 - 6;
    ctx.beginPath();
    ctx.moveTo(x, 640 - i * 4.6);
    ctx.lineTo(x + 26, 702 - i * 8.4);
    ctx.stroke();
  }
  ctx.strokeStyle = withAlpha('#ffffff', 0.13);
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.moveTo(-6, 648 + i * 8);
    ctx.lineTo(344, 604 + i * 4);
    ctx.stroke();
  }
  // Posts going into the water, with ripple collars.
  for (const [px, py] of [[66, 668], [196, 642], [330, 624]]) {
    ctx.fillStyle = plankSide;
    ctx.fillRect(px - 8, py - 16, 16, 74);
    ctx.fillStyle = plankTop;
    ctx.fillRect(px - 8, py - 16, 16, 7);
    ctx.strokeStyle = withAlpha('#ffffff', 0.3);
    ctx.lineWidth = 1.8;
    const rr = 16 + Math.sin(t * 1.6 + px) * 3;
    ctx.beginPath();
    ctx.ellipse(px, py + 52, rr * 1.6, rr * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // A lantern on the dock post, lit as the light fails.
  const lit = pal.ambient < 0.8;
  ctx.fillStyle = '#3a3f4a';
  ctx.fillRect(316, 540, 7, 62);
  ctx.fillRect(306, 528, 27, 34);
  ctx.fillStyle = lit ? '#ffd98a' : '#c8d4dc';
  ctx.fillRect(311, 534, 17, 22);
  if (lit) {
    const glow = ctx.createRadialGradient(319, 545, 4, 319, 545, 92);
    glow.addColorStop(0, 'rgba(255,205,120,0.5)');
    glow.addColorStop(1, 'rgba(255,205,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(227, 453, 184, 184);
  }
  ctx.restore();
}

export function drawAngler(ctx, pal, t, pose) {
  // pose: { lean, armAngle, bob } — lean tips the body into the fight.
  const { x, feetY } = ANGLER;
  const bob = pose.bob ?? Math.sin(t * 1.4) * 1.6;
  const lean = pose.lean ?? 0;
  ctx.save();
  ctx.translate(x, feetY + bob);
  ctx.rotate(lean);
  const coat = mixHex('#b8563c', '#6e3424', 1 - pal.ambient);
  const coatDark = mixHex('#96422c', '#55281a', 1 - pal.ambient);
  const skin = mixHex('#eebd94', '#b98a62', 1 - pal.ambient);
  const trousers = mixHex('#3f5468', '#26333f', 1 - pal.ambient);

  // Soft shadow on the planks.
  ctx.fillStyle = 'rgba(20,16,10,0.32)';
  ctx.beginPath();
  ctx.ellipse(4, 4, 46, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs and boots.
  ctx.fillStyle = trousers;
  ctx.beginPath();
  ctx.moveTo(-14, -66);
  ctx.lineTo(-2, -66);
  ctx.lineTo(-4, -8);
  ctx.lineTo(-16, -8);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(4, -66);
  ctx.lineTo(17, -64);
  ctx.lineTo(24, -8);
  ctx.lineTo(11, -8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#33302c';
  ctx.fillRect(-19, -10, 22, 10);
  ctx.fillRect(9, -10, 24, 10);

  // Coat with a belt and a swinging hem.
  const hem = Math.sin(t * 1.8) * 3;
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(-19, -128);
  ctx.quadraticCurveTo(0, -138, 20, -128);
  ctx.lineTo(24 + hem, -58);
  ctx.quadraticCurveTo(0, -50, -23 + hem, -58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = coatDark;
  ctx.fillRect(-20, -88, 42, 9);
  ctx.fillStyle = '#e8c87a';
  ctx.fillRect(2, -87, 9, 7);
  // Scarf tails.
  ctx.fillStyle = mixHex('#e8b84b', '#a87f2e', 1 - pal.ambient);
  ctx.beginPath();
  ctx.moveTo(-8, -126);
  ctx.quadraticCurveTo(-30 - hem * 2, -112, -34 - hem * 3, -92 + hem);
  ctx.lineTo(-22, -88);
  ctx.quadraticCurveTo(-16, -106, -2, -118);
  ctx.closePath();
  ctx.fill();

  // Head, hair, wide-brim hat.
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(3, -142, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = mixHex('#4a3423', '#2c1e12', 1 - pal.ambient);
  ctx.beginPath();
  ctx.arc(-4, -138, 11, Math.PI * 0.5, Math.PI * 1.55);
  ctx.fill();
  ctx.fillRect(-15, -140, 7, 26); // hair down the back
  const hat = mixHex('#d8b878', '#96783f', 1 - pal.ambient);
  ctx.fillStyle = hat;
  ctx.beginPath();
  ctx.ellipse(3, -152, 27, 6.5, -0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(2, -158, 15, 10, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = coatDark;
  ctx.fillRect(-13, -156, 30, 4.5);

  // Arms reaching to the rod grip; the far arm sits behind the coat.
  const handX = ANGLER.handX - x;
  const handY = ANGLER.handY - feetY;
  ctx.strokeStyle = coatDark;
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(10, -120);
  ctx.quadraticCurveTo(30, -108, handX - 12, handY + 12);
  ctx.stroke();
  ctx.strokeStyle = coat;
  ctx.beginPath();
  ctx.moveTo(14, -122);
  ctx.quadraticCurveTo(34, -114, handX, handY);
  ctx.stroke();
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(handX, handY, 6.5, 0, Math.PI * 2);
  ctx.arc(handX - 13, handY + 13, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------------ the fish
// Parametric fish: body depth and length, tail fork, markings and colours all
// come from the species table, so a minnow and Old Mother read differently at
// a glance. bend curls the body mid-fight; flip faces it left.
export function fishBodyPath(ctx, species, size, bend) {
  const len = size * species.shape.len;
  const deep = size * species.shape.deep;
  const curl = bend * deep * 0.9;
  ctx.beginPath();
  ctx.moveTo(len * 0.5, 0); // nose
  ctx.quadraticCurveTo(len * 0.28, -deep * 0.95 + curl * 0.2, -len * 0.12, -deep * 0.72 + curl * 0.6);
  ctx.quadraticCurveTo(-len * 0.34, -deep * 0.42 + curl, -len * 0.5, curl); // to tail base
  ctx.quadraticCurveTo(-len * 0.34, deep * 0.42 + curl, -len * 0.12, deep * 0.72 + curl * 0.6);
  ctx.quadraticCurveTo(len * 0.28, deep * 0.95 + curl * 0.2, len * 0.5, 0);
  ctx.closePath();
  return { len, deep, curl };
}

export function drawFish(ctx, species, x, y, size, opts = {}) {
  const { flip = false, bend = 0, alpha = 1, silhouette = false, t = 0, wiggle = 0 } = opts;
  const c = species.colors;
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.globalAlpha = alpha;
  const sway = Math.sin(t * 6 + wiggle) * 0.06 + bend * 0.35;
  ctx.rotate(sway * 0.4);

  const len = size * species.shape.len;
  const deep = size * species.shape.deep;
  const curl = bend * deep * 0.9;
  const body = silhouette ? '#1c2c3e' : c.body;
  const belly = silhouette ? '#1c2c3e' : c.belly;
  const fin = silhouette ? '#16242f' : c.fin;

  // Tail fin, forked by species, sweeping with the bend.
  const tailLen = len * (0.15 + species.shape.tail * 0.17);
  const tailSpread = deep * (0.4 + species.shape.tail * 0.44);
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.46, curl);
  ctx.quadraticCurveTo(-len * 0.46 - tailLen * 0.7, curl - tailSpread * 0.7, -len * 0.46 - tailLen, curl - tailSpread);
  ctx.quadraticCurveTo(-len * 0.46 - tailLen * 0.45, curl, -len * 0.46 - tailLen, curl + tailSpread);
  ctx.quadraticCurveTo(-len * 0.46 - tailLen * 0.7, curl + tailSpread * 0.7, -len * 0.46, curl);
  ctx.closePath();
  ctx.fill();

  // Dorsal fin.
  ctx.beginPath();
  ctx.moveTo(len * 0.16, -deep * 0.82 + curl * 0.25);
  ctx.quadraticCurveTo(-len * 0.05, -deep * 1.22 + curl * 0.5, -len * 0.3, -deep * 0.55 + curl * 0.8);
  ctx.quadraticCurveTo(-len * 0.05, -deep * 0.78 + curl * 0.55, len * 0.16, -deep * 0.82 + curl * 0.25);
  ctx.closePath();
  ctx.globalAlpha = alpha * 0.9;
  ctx.fill();
  ctx.globalAlpha = alpha;

  // Body with a belly gradient.
  const grad = ctx.createLinearGradient(0, -deep, 0, deep);
  grad.addColorStop(0, body);
  grad.addColorStop(0.55, body);
  grad.addColorStop(1, belly);
  fishBodyPath(ctx, species, size, bend);
  ctx.fillStyle = grad;
  ctx.fill();

  if (!silhouette) {
    ctx.save();
    fishBodyPath(ctx, species, size, bend);
    ctx.clip();
    drawFishMarkings(ctx, species, len, deep, curl);
    // Scale sheen: a soft highlight along the back.
    const sheen = ctx.createLinearGradient(0, -deep, 0, deep * 0.2);
    sheen.addColorStop(0, 'rgba(255,255,255,0.4)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(-len * 0.6, -deep, len * 1.2, deep * 1.2);
    ctx.restore();
  }

  // Pectoral fin, gill curve, eye, mouth.
  ctx.fillStyle = fin;
  ctx.globalAlpha = alpha * 0.92;
  ctx.beginPath();
  ctx.moveTo(len * 0.18, deep * 0.18);
  ctx.quadraticCurveTo(len * 0.02, deep * 0.85, -len * 0.14, deep * 0.72);
  ctx.quadraticCurveTo(len * 0.02, deep * 0.34, len * 0.18, deep * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = alpha;
  if (!silhouette) {
    ctx.strokeStyle = withAlpha(c.mark, 0.55);
    ctx.lineWidth = Math.max(1.4, size * 0.02);
    ctx.beginPath();
    ctx.arc(len * 0.24, curl * 0.15, deep * 0.62, -1.05, 1.05);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(len * 0.36, -deep * 0.28, Math.max(2.2, size * 0.042), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c2430';
    ctx.beginPath();
    ctx.arc(len * 0.375, -deep * 0.28, Math.max(1.3, size * 0.025), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = withAlpha(c.mark, 0.7);
    ctx.lineWidth = Math.max(1.4, size * 0.022);
    ctx.beginPath();
    ctx.arc(len * 0.47, deep * 0.1, size * 0.05, 0.4, 2.2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFishMarkings(ctx, species, len, deep, curl) {
  const mark = species.colors.mark;
  ctx.fillStyle = withAlpha(mark, 0.75);
  ctx.strokeStyle = withAlpha(mark, 0.75);
  if (species.pattern === 'bands') {
    for (let i = 0; i < 5; i++) {
      const x = len * (0.28 - i * 0.17);
      ctx.save();
      ctx.translate(x, curl * (0.3 + i * 0.14));
      ctx.rotate(0.16);
      ctx.fillRect(-len * 0.028, -deep, len * 0.056, deep * 2);
      ctx.restore();
    }
  } else if (species.pattern === 'stripe') {
    ctx.fillRect(-len * 0.52, -deep * 0.16 + curl * 0.55, len * 1.05, deep * 0.3);
  } else if (species.pattern === 'spots' || species.pattern === 'stars') {
    const n = species.pattern === 'stars' ? 26 : 20;
    for (let i = 0; i < n; i++) {
      const x = -len * 0.44 + ((i * 0.618) % 1) * len * 0.88;
      const y = Math.sin(i * 12.9898) * deep * 0.62 + curl * 0.5;
      const r = deep * (0.07 + ((i * 37) % 10) / 90);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      if (species.pattern === 'stars' && i % 3 === 0) {
        ctx.fillRect(x - r * 2.2, y - 1, r * 4.4, 2);
        ctx.fillRect(x - 1, y - r * 2.2, 2, r * 4.4);
      }
    }
  } else if (species.pattern === 'patches') {
    for (let i = 0; i < 6; i++) {
      const x = -len * 0.4 + ((i * 0.37) % 1) * len * 0.8;
      const y = Math.sin(i * 7.3) * deep * 0.45 + curl * 0.5;
      ctx.beginPath();
      ctx.ellipse(x, y, len * 0.09, deep * 0.34, i * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ------------------------------------------------------------- small effects
export function drawRipple(ctx, x, y, radius, alpha, squash = 0.32) {
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius * squash, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawDragonflies(ctx, pal, t) {
  if (pal.ambient < 0.55) return;
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const x = 560 + i * 230 + Math.sin(t * 0.7 + i * 2.4) * 90;
    const y = 430 + i * 46 + Math.cos(t * 1.9 + i * 1.6) * 26;
    const wing = Math.sin(t * 42 + i) * 0.5;
    ctx.strokeStyle = withAlpha('#1e5a6e', 0.95);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 9, y + 2);
    ctx.lineTo(x + 8, y - 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(220,245,255,0.34)';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(x + 1, y - 3 + wing * s * 1.6, 9.5, 2.6, s * (0.45 + wing * 0.3), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawFireflies(ctx, pal, t) {
  if (pal.ambient > 0.72) return;
  ctx.save();
  for (let i = 0; i < 26; i++) {
    const x = (i * 173.9 + Math.sin(t * 0.6 + i * 2.1) * 34) % VIEW_W;
    const y = 380 + ((i * 61.3) % 280) + Math.cos(t * 0.8 + i) * 16;
    const glow = Math.max(0, Math.sin(t * 1.6 + i * 2.7));
    ctx.globalAlpha = glow * (0.85 - pal.ambient) * 1.5;
    ctx.fillStyle = '#ffe98a';
    ctx.beginPath();
    ctx.arc(x, y, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha *= 0.3;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

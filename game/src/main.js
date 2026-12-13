// main.js — The Last Light on Stillwater, a complete day of lake fishing.
// State machine: title -> aim -> charge -> cast -> wait (read the shadow) ->
// bite window -> tension fight -> catch card, with a tackle shop, a logbook,
// three spots, six light phases, weather, and a dusk summary. Pure rules live
// in logic.js, painting in art.js/hud.js, synthesized sound in audio.js.
// URL parameters: ?seed=N fixes the lake; ?shot=cover|reel|catch|shop poses
// a deterministic frame for screenshots.

import {
  SPECIES, SPOTS, makeRng, phaseAtHour, weatherForHour, rollCatch,
  biteDelaySeconds, hookWindowSeconds, castLanding, startFight, stepFight,
  speciesById, newAnglerState, recordCatch, sellCreel, buyItem,
  creelCapacity, summariseDay, DAY_START_HOUR, DAY_END_HOUR,
} from './logic.js';
import {
  VIEW_W, VIEW_H, HORIZON_Y, ANGLER, paletteAt, drawSky, drawRidges,
  drawWater, drawReedBank, drawDock, drawAngler, drawFish, drawRipple,
  drawDragonflies, drawFireflies, withAlpha,
} from './art.js';
import {
  drawTopHud, drawPrompt, drawGearStrip, drawTensionMeter, drawSurgeBanner,
  drawCatchCard, drawShopLog, drawHelp, drawTitle, drawDayEnd, drawPaused,
  drawPanel, INK, GOLD,
} from './hud.js';
import { LakeAudio } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);
const shot = params.get('shot');

const canvas = document.getElementById('lake');
const ctx = canvas.getContext('2d');

const game = {
  seed, shot, rng: makeRng(seed),
  t: 0, hour: 6.4, weather: weatherForHour(seed, 6.4),
  spot: 'dock', mode: 'title', overlay: null, paused: false,
  state: newAnglerState(), dayCatches: [],
  mouse: { x: 820, y: 470 }, buttons: [], prompt: '',
  audio: new LakeAudio(),
  aim: 0.62, power: 0, powerDir: 1,
  castAnim: null, bobber: null, bobberDip: 0,
  waitElapsed: 0, biteAt: 0, nibbles: 0, pendingCatch: null, hookTimer: 0,
  fight: null, fightCatch: null, fightSpecies: null, leapPhase: 0,
  lastCatch: null, daySummary: null,
  shadows: [], interested: null, hotspots: [],
  ripples: [], particles: [], floaters: [],
  message: null, messageUntil: 0,
  mouseDown: false, spaceDown: false, reelClickAt: 0, surgeWarned: false,
  bestDayValue: loadBestDay(),
};
window.__stillwater = game;

function loadBestDay() {
  try { return Number(localStorage.getItem('stillwater-best-day')) || 0; } catch { return 0; }
}
function saveBestDay(value) {
  try { localStorage.setItem('stillwater-best-day', String(value)); } catch { /* private mode */ }
}

// ------------------------------------------------------------ water geometry
// A cast landing of 0..1 maps across and "into" the lake: farther casts sit
// higher on screen, nearer the horizon, and reach deeper species.
function landingToXY(landing) {
  return { x: 430 + landing * 740, y: 650 - landing * 254 };
}
function aimFromMouse() {
  return Math.min(0.98, Math.max(0.05, (game.mouse.x - 430) / 740));
}
function rodTip() {
  const hand = { x: ANGLER.handX, y: ANGLER.handY };
  let angle = -0.74 + game.aim * 0.16;
  let bend = 0;
  if (game.mode === 'charging') angle -= game.power * 0.6;
  if (game.mode === 'casting' && game.castAnim) {
    const k = game.castAnim.t / game.castAnim.dur;
    angle = -1.34 + Math.min(1, k * 1.6) * 0.95;
  }
  if (game.mode === 'waiting' || game.mode === 'bite') angle = -0.6;
  if (game.mode === 'reeling' && game.fight) {
    angle = -0.88;
    bend = Math.min(1, game.fight.tension / 130);
  }
  const len = 252;
  const tip = {
    x: hand.x + Math.cos(angle) * len + bend * 46,
    y: hand.y + Math.sin(angle) * len + bend * 88,
  };
  return { hand, tip, bend, angle };
}

// ------------------------------------------------------------------ ambience
function spawnShadow() {
  const species = game.rng.pick(SPECIES.filter((s) => s.rarity <= 2));
  const dir = game.rng.chance(0.5) ? 1 : -1;
  return {
    species, x: game.rng.range(420, 1220), y: game.rng.range(428, 648),
    vx: dir * game.rng.range(9, 26), size: 38 + species.shape.len * 34,
    phase: game.rng.range(0, 9),
  };
}
function spawnHotspot() {
  return { at: game.rng.range(0.24, 0.96), age: game.rng.range(0, 4), life: game.rng.range(10, 17) };
}
for (let i = 0; i < 5; i++) game.shadows.push(spawnShadow());
game.hotspots = [spawnHotspot(), spawnHotspot()];

function addRipple(x, y, maxR = 46, strength = 0.5) {
  game.ripples.push({ x, y, r: 6, maxR, strength });
}
function splashParticles(x, y, count, power = 1) {
  for (let i = 0; i < count; i++) {
    const a = game.rng.range(-Math.PI * 0.85, -Math.PI * 0.15);
    const v = game.rng.range(60, 230) * power;
    game.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: game.rng.range(0.35, 0.8), age: 0, size: game.rng.range(1.6, 3.6),
      color: 'rgba(225,244,255,0.9)',
    });
  }
}
function sparkleParticles(x, y, count, color = '#ffd98a') {
  for (let i = 0; i < count; i++) {
    game.particles.push({
      x: x + game.rng.range(-70, 70), y: y + game.rng.range(-40, 30),
      vx: game.rng.range(-16, 16), vy: game.rng.range(-52, -18),
      life: game.rng.range(0.7, 1.5), age: 0, size: game.rng.range(1.8, 3.4), color,
    });
  }
}
function showMessage(text, seconds = 2.6) {
  game.message = text;
  game.messageUntil = game.t + seconds;
}
function addFloater(x, y, text, color = GOLD) {
  game.floaters.push({ x, y, text, color, age: 0 });
}

// --------------------------------------------------------------- flow control
function setSpot(spotId) {
  if (game.spot === spotId) return;
  game.spot = spotId;
  const spot = SPOTS.find((s) => s.id === spotId);
  showMessage(`${spot.name} — ${spot.blurb}`, 3.2);
  game.audio.uiClick();
  if (game.mode === 'waiting' || game.mode === 'bite') endCast('You reel in and move along the shore.');
}

function beginCharge() {
  if (game.state.creel.length >= creelCapacity(game.state)) {
    showMessage('Your creel is full — sell at the shop (B) before casting again.', 3);
    return;
  }
  game.mode = 'charging';
  game.power = 0;
  game.powerDir = 1;
}

function releaseCast() {
  const hotspots = game.hotspots.map((h) => h.at);
  const { landing, quality } = castLanding(game.aim, game.power, game.state.gear.rod, hotspots);
  const target = landingToXY(landing);
  const { tip } = rodTip();
  game.castAnim = { t: 0, dur: 0.68, from: tip, to: target, landing, quality };
  game.mode = 'casting';
  game.audio.castWhoosh(game.power);
}

function landCast() {
  const { landing, quality, to } = game.castAnim;
  game.bobber = { x: to.x, y: to.y, landing, quality };
  game.castAnim = null;
  game.mode = 'waiting';
  game.waitElapsed = 0;
  game.nibbles = 0;
  const baitTier = game.state.bait > 0 ? 1 : 0;
  if (baitTier) game.state.bait -= 1;
  const ctxRoll = {
    spot: game.spot, phase: phaseAtHour(game.hour).id, weather: game.weather.id,
    baitTier, lureTier: game.state.gear.lure, castQuality: quality,
    lantern: game.state.gear.lantern,
  };
  game.pendingCatch = rollCatch(game.rng, ctxRoll);
  game.biteAt = biteDelaySeconds(game.rng, ctxRoll);
  const species = speciesById(game.pendingCatch.speciesId);
  game.interested = {
    species, x: to.x + game.rng.pick([-1, 1]) * game.rng.range(150, 230),
    y: to.y + game.rng.range(26, 54), size: 46 + species.shape.len * 38,
    phase: game.rng.range(0, 9),
  };
  splashParticles(to.x, to.y, quality > 0.85 ? 26 : 16, 0.8);
  addRipple(to.x, to.y, quality > 0.85 ? 74 : 52, 0.65);
  game.audio.splash(false);
  if (quality > 0.85) {
    showMessage('Right in the rising ring! Something has noticed…', 2.4);
    addFloater(to.x, to.y - 34, 'sweet cast!', '#7fd08c');
  }
}

function endCast(message) {
  game.mode = 'idle';
  game.bobber = null;
  game.pendingCatch = null;
  game.interested = null;
  game.fight = null;
  if (message) showMessage(message, 2.8);
}

function startBite() {
  game.mode = 'bite';
  game.hookTimer = hookWindowSeconds(game.interested.species);
  game.bobberDip = 1;
  splashParticles(game.bobber.x, game.bobber.y, 22, 0.9);
  addRipple(game.bobber.x, game.bobber.y, 84, 0.8);
  game.audio.biteAlert();
}

function setHook() {
  const species = game.interested.species;
  game.fightCatch = game.pendingCatch;
  game.fightSpecies = species;
  const distance = 6 + game.bobber.landing * 11;
  game.fight = startFight(species, game.pendingCatch.weightKg, distance);
  game.mode = 'reeling';
  game.leapPhase = 0;
  game.surgeWarned = false;
  splashParticles(game.bobber.x, game.bobber.y, 34, 1.2);
  game.audio.hookSet();
  showMessage(species.rarity >= 3 ? 'Something rare is on! Read its surges…' : 'Hooked! Hold to reel, ease off for surges.', 2.6);
}

function landFish() {
  const caught = game.fightCatch;
  const { isNew } = recordCatch(game.state, caught);
  game.dayCatches.push(caught);
  game.lastCatch = { ...caught, isNew };
  game.mode = 'caught';
  game.fight = null;
  game.bobber = null;
  game.interested = null;
  game.pendingCatch = null;
  game.audio.catchFanfare(caught.rarity);
  sparkleParticles(640, 300, caught.rarity >= 3 ? 60 : 30);
}

function loseFish(status) {
  if (status === 'snapped') {
    game.audio.lineSnap();
    endCast('The line snapped! Ease off before the red — or buy stronger line.');
  } else {
    endCast('The hook slipped on slack line. Keep gentle tension on.');
  }
}

function endDay() {
  sellCreel(game.state);
  game.daySummary = summariseDay(game.dayCatches);
  if (game.daySummary.value > game.bestDayValue) {
    game.bestDayValue = game.daySummary.value;
    saveBestDay(game.bestDayValue);
  }
  game.mode = 'dayend';
  game.overlay = null;
  game.audio.dayEndChime();
}

function nextDay() {
  game.state.day += 1;
  game.hour = DAY_START_HOUR + 0.4;
  game.dayCatches = [];
  game.daySummary = null;
  game.mode = 'idle';
  game.weather = weatherForHour(game.seed + game.state.day * 131, game.hour);
  showMessage(`Day ${game.state.day} on Stillwater. The lake is awake.`, 3);
}

// -------------------------------------------------------------------- update
function update(dt) {
  game.t += dt;
  const clockRunning = !game.overlay && !game.paused
    && ['idle', 'charging', 'casting', 'waiting', 'bite', 'reeling', 'caught'].includes(game.mode);
  if (clockRunning) {
    game.hour += dt * (15 / 720); // a full day in about twelve minutes
    game.weather = weatherForHour(game.seed + game.state.day * 131, game.hour);
    if (game.hour >= DAY_END_HOUR && (game.mode === 'idle' || game.mode === 'caught')) endDay();
  }
  if (game.paused || game.overlay) return;

  // Ambient life.
  for (const s of game.shadows) {
    s.x += s.vx * dt;
    s.y += Math.sin(game.t * 0.8 + s.phase) * 4 * dt;
    if (s.x > 1260) s.vx = -Math.abs(s.vx);
    if (s.x < 380) s.vx = Math.abs(s.vx);
  }
  for (const h of game.hotspots) {
    h.age += dt;
    if (h.age > h.life) Object.assign(h, spawnHotspot(), { age: 0 });
    if (game.rng.chance(dt * 0.24)) {
      const p = landingToXY(h.at);
      addRipple(p.x, p.y, 40, 0.4);
    }
  }
  for (const r of game.ripples) r.r += dt * 42;
  game.ripples = game.ripples.filter((r) => r.r < r.maxR);
  for (const p of game.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 520 * dt;
  }
  game.particles = game.particles.filter((p) => p.age < p.life);
  for (const f of game.floaters) { f.age += dt; f.y -= dt * 30; }
  game.floaters = game.floaters.filter((f) => f.age < 1.8);
  game.bobberDip = Math.max(0, game.bobberDip - dt * 2.2);
  if (game.rng.chance(dt * 0.05) && paletteAt(game.hour).ambient > 0.6) game.audio.birdChirp();

  if (game.mode === 'idle') {
    game.aim = aimFromMouse();
  } else if (game.mode === 'charging') {
    game.aim = aimFromMouse();
    game.power += game.powerDir * dt * 1.15;
    if (game.power >= 1) { game.power = 1; game.powerDir = -1; }
    if (game.power <= 0) { game.power = 0; game.powerDir = 1; }
  } else if (game.mode === 'casting') {
    game.castAnim.t += dt;
    if (game.castAnim.t >= game.castAnim.dur) landCast();
  } else if (game.mode === 'waiting') {
    game.waitElapsed += dt;
    // The interested shadow closes in and circles the bobber.
    const s = game.interested;
    if (s && game.bobber) {
      const orbit = game.waitElapsed * 0.9 + s.phase;
      const radius = Math.max(34, 150 - game.waitElapsed * 26);
      const tx = game.bobber.x + Math.cos(orbit) * radius;
      const ty = game.bobber.y + 30 + Math.sin(orbit) * 20;
      s.x += (tx - s.x) * Math.min(1, dt * 1.6);
      s.y += (ty - s.y) * Math.min(1, dt * 1.6);
    }
    const nibbleAt = [0.42, 0.72][game.nibbles];
    if (nibbleAt && game.waitElapsed >= game.biteAt * nibbleAt) {
      game.nibbles += 1;
      game.bobberDip = 0.55;
      addRipple(game.bobber.x, game.bobber.y, 40, 0.45);
      game.audio.nibble();
    }
    if (game.waitElapsed >= game.biteAt) startBite();
  } else if (game.mode === 'bite') {
    game.hookTimer -= dt;
    game.bobberDip = 1;
    if (game.hookTimer <= 0) {
      endCast('It felt the hook and was gone. Press the instant it plunges.');
    }
  } else if (game.mode === 'reeling') {
    const holding = game.mouseDown || game.spaceDown;
    const wasTelegraph = game.fight.telegraph > 0;
    stepFight(game.fight, holding, dt, game.state.gear);
    if (game.fight.telegraph > 0 && !wasTelegraph) game.audio.surgeWarning();
    if (holding && game.t - game.reelClickAt > 0.09) {
      game.reelClickAt = game.t;
      game.audio.reelClick();
    }
    game.leapPhase += dt;
    const fp = fightFishPos();
    if (game.fight.surging > 0 && game.rng.chance(dt * 22)) {
      splashParticles(fp.x, fp.surfaceY, 5, 0.9);
      addRipple(fp.x, fp.surfaceY, 56, 0.5);
    }
    if (game.fight.status === 'landed') landFish();
    else if (game.fight.status !== 'fighting') loseFish(game.fight.status);
  }
}

function fightFishPos() {
  const f = game.fight;
  const x = Math.min(1160, 352 + f.distance * 40);
  const surfaceY = 648 - (f.distance / 20) * 190;
  // The fish leaps during surges and rolls at the surface between them.
  const leapCycle = (game.leapPhase % 2.6) / 2.6;
  const leaping = f.surging > 0 || leapCycle < 0.22;
  const leapK = f.surging > 0
    ? Math.sin(Math.min(1, (0.85 - f.surging) / 0.85) * Math.PI)
    : Math.sin((leapCycle / 0.22) * Math.PI);
  return {
    x, surfaceY,
    y: leaping ? surfaceY - leapK * 74 : surfaceY + 40,
    leaping, leapK,
    bend: leaping ? Math.sin(leapK * Math.PI) * 0.9 : 0.25,
  };
}

function promptForMode() {
  switch (game.mode) {
    case 'idle': return game.state.creel.length >= creelCapacity(game.state)
      ? 'Creel full — press B to sell, then cast again'
      : 'Aim with the mouse · hold to charge your cast · land in a rising ring';
    case 'charging': return 'Release to cast — farther reaches deeper, rarer fish';
    case 'casting': return '…';
    case 'waiting': return game.nibbles > 0
      ? 'A nibble… wait. Press only when the bobber plunges!'
      : 'Watch the shadow circle. Something is deciding…';
    case 'bite': return 'NOW! Press mouse / Space to set the hook!';
    case 'reeling': return 'Hold to reel · release to ease off · never reel against a surge';
    case 'caught': return 'A fine fish. Enter to keep fishing.';
    default: return '';
  }
}

// --------------------------------------------------------------------- draw
function draw() {
  game.buttons = [];
  const pal = paletteAt(game.hour);
  drawSky(ctx, pal, game.t, game.weather.id);
  drawRidges(ctx, pal, game.t);
  drawWater(ctx, pal, game.t, game.weather.id, game.spot);

  // Rising rings: where fish are feeding.
  for (const h of game.hotspots) {
    const p = landingToXY(h.at);
    for (let i = 0; i < 3; i++) {
      const r = 14 + ((game.t * 26 + i * 17 + h.at * 90) % 48);
      drawRipple(ctx, p.x, p.y, r, Math.max(0, 0.5 - r * 0.008));
    }
    ctx.save();
    ctx.fillStyle = 'rgba(255,217,138,0.9)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Underwater shadows, then the one that wants your bait.
  for (const s of game.shadows) {
    drawFish(ctx, s.species, s.x, s.y, s.size, {
      flip: s.vx < 0, silhouette: true, alpha: 0.34, t: game.t, wiggle: s.phase,
      bend: Math.sin(game.t * 2.4 + s.phase) * 0.3,
    });
  }
  if (game.interested && (game.mode === 'waiting' || game.mode === 'bite')) {
    const s = game.interested;
    drawFish(ctx, s.species, s.x, s.y, s.size, {
      flip: game.bobber && s.x > game.bobber.x, silhouette: true, alpha: 0.62,
      t: game.t, wiggle: s.phase, bend: Math.sin(game.t * 3.4 + s.phase) * 0.45,
    });
  }

  // Aim marker.
  if (game.mode === 'idle' || game.mode === 'charging') {
    const p = landingToXY(game.aim);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,217,138,0.85)';
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 40, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,217,138,0.9)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawDock(ctx, pal, game.t);
  const lean = game.mode === 'reeling' && game.fight
    ? -0.05 - Math.min(0.1, game.fight.tension / 900)
    : game.mode === 'charging' ? -game.power * 0.06 : 0;
  drawAngler(ctx, pal, game.t, { lean });
  drawRodAndLine(pal);

  for (const r of game.ripples) {
    drawRipple(ctx, r.x, r.y, r.r, r.strength * (1 - r.r / r.maxR));
  }
  ctx.save();
  for (const p of game.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  drawReedBank(ctx, pal, game.t, 'right', game.spot === 'reeds' ? 30 : 18);
  drawReedBank(ctx, pal, game.t, 'left', 7);
  drawDragonflies(ctx, pal, game.t);
  drawFireflies(ctx, pal, game.t);

  // Vignette to seat the scene.
  const vg = ctx.createRadialGradient(640, 360, 420, 640, 360, 860);
  vg.addColorStop(0, 'rgba(8,14,24,0)');
  vg.addColorStop(1, 'rgba(8,14,24,0.30)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Floaters and the message banner.
  ctx.save();
  ctx.textAlign = 'center';
  for (const f of game.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.age / 1.8);
    ctx.font = '800 21px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
  if (game.message && game.t < game.messageUntil && !game.overlay) {
    ctx.font = '700 19px "Segoe UI", system-ui, sans-serif';
    const w = Math.min(980, ctx.measureText(game.message).width + 48);
    drawPanel(ctx, (VIEW_W - w) / 2, 90, w, 44, 22);
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(game.message, VIEW_W / 2, 113);
  }

  game.prompt = promptForMode();
  if (game.mode !== 'title' && game.mode !== 'dayend') {
    drawTopHud(ctx, game);
    drawGearStrip(ctx, game);
    if (!game.overlay && game.mode !== 'caught') drawPrompt(ctx, game);
  }
  if (game.mode === 'charging') drawPowerMeter();
  if (game.mode === 'reeling') {
    drawSurgeBanner(ctx, game);
    drawTensionMeter(ctx, game);
  }
  if (game.mode === 'caught') drawCatchCard(ctx, game);
  if (game.overlay === 'shop' || game.overlay === 'log') drawShopLog(ctx, game);
  if (game.overlay === 'help') drawHelp(ctx, game);
  if (game.mode === 'title') drawTitle(ctx, game);
  if (game.mode === 'dayend') drawDayEnd(ctx, game);
  if (game.paused) drawPaused(ctx);
}

function drawPowerMeter() {
  const x = 490;
  const y = VIEW_H - 116;
  const w = 300;
  drawPanel(ctx, x - 16, y - 34, w + 32, 74, 14);
  ctx.fillStyle = INK;
  ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('CAST POWER', x, y - 16);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x, y, w, 20);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#7fd08c');
  grad.addColorStop(0.7, '#ffc857');
  grad.addColorStop(1, '#ff7a5c');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w * game.power, 20);
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.strokeRect(x, y, w, 20);
}

function drawRodAndLine(pal) {
  const { hand, tip, bend } = rodTip();
  // Rod: a tapered curve from grip to tip, bending toward the fish.
  const ctrl = {
    x: hand.x + (tip.x - hand.x) * 0.55,
    y: hand.y + (tip.y - hand.y) * 0.55 - 14 + bend * 30,
  };
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const t0 = i / 14;
    const t1 = (i + 1) / 14;
    const p0 = quadPoint(hand, ctrl, tip, t0);
    const p1 = quadPoint(hand, ctrl, tip, t1);
    ctx.strokeStyle = i < 2 ? '#4a3423' : '#7a5230';
    ctx.lineWidth = 6.5 - i * 0.36;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  }
  // Reel drum at the grip.
  ctx.fillStyle = '#c8cdd4';
  ctx.beginPath();
  ctx.arc(hand.x - 4, hand.y + 16, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5d6a7d';
  ctx.beginPath();
  ctx.arc(hand.x - 4, hand.y + 16, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Where the line ends, and how much it sags.
  let end = null;
  let sag = 30;
  if (game.mode === 'casting' && game.castAnim) {
    const k = game.castAnim.t / game.castAnim.dur;
    const { from, to } = game.castAnim;
    end = {
      x: from.x + (to.x - from.x) * k,
      y: from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 150,
    };
    sag = 12;
    drawBobber(end.x, end.y, 0);
  } else if ((game.mode === 'waiting' || game.mode === 'bite') && game.bobber) {
    end = { x: game.bobber.x, y: game.bobber.y + game.bobberDip * 13 };
    sag = game.mode === 'bite' ? 6 : 52;
  } else if (game.mode === 'reeling' && game.fight) {
    const fp = fightFishPos();
    const size = 66 + game.fightSpecies.shape.len * 48;
    drawFish(ctx, game.fightSpecies, fp.x, fp.y, size, {
      flip: true, t: game.t, bend: fp.bend,
      silhouette: !fp.leaping, alpha: fp.leaping ? 1 : 0.66,
    });
    if (fp.leaping) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(fp.x, fp.surfaceY, 58, 15, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    end = { x: fp.x - size * game.fightSpecies.shape.len * 0.48, y: fp.y };
    sag = Math.max(3, 42 - game.fight.tension * 0.34);
  } else if (game.mode === 'idle' || game.mode === 'charging' || game.mode === 'title') {
    // The bobber dangles from the tip, swaying, ready.
    const sway = Math.sin(game.t * 1.7) * 7;
    end = { x: tip.x + sway, y: tip.y + 44 };
    sag = 2;
    drawBobber(end.x, end.y, 0);
  }

  if (end) {
    ctx.save();
    ctx.strokeStyle = game.mode === 'reeling' && game.fight && game.fight.tension > 72
      ? 'rgba(255,170,140,0.95)' : 'rgba(245,248,250,0.88)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + end.x) / 2, (tip.y + end.y) / 2 + sag, end.x, end.y);
    ctx.stroke();
    ctx.restore();
  }
  if ((game.mode === 'waiting' || game.mode === 'bite') && game.bobber) {
    const bobY = game.bobber.y + Math.sin(game.t * 2.3) * 2.4 + game.bobberDip * 13;
    drawRipple(ctx, game.bobber.x, game.bobber.y + 4, 26 + Math.sin(game.t * 2.3) * 5, 0.4);
    drawBobber(game.bobber.x, bobY, game.bobberDip);
    if (game.mode === 'bite') {
      // The bite reads across the whole frame: a bursting ring and a "!".
      const pulse = 1 + Math.sin(game.t * 18) * 0.14;
      ctx.save();
      ctx.translate(game.bobber.x, game.bobber.y - 56);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#ff5c47';
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-7, 20);
      ctx.lineTo(0, 34);
      ctx.lineTo(9, 19);
      ctx.closePath();
      ctx.fillStyle = '#ff5c47';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 34px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 2);
      ctx.restore();
    }
  }
}

function quadPoint(a, c, b, t) {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
  };
}

function drawBobber(x, y, dip) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(game.t * 2.3) * 0.12);
  ctx.fillStyle = '#e84a3c';
  ctx.beginPath();
  ctx.arc(0, 0, 9, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#f7f1e3';
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,50,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#e84a3c';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(0, -19 - dip * 4);
  ctx.stroke();
  ctx.fillStyle = '#ffc857';
  ctx.beginPath();
  ctx.arc(0, -21 - dip * 4, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// --------------------------------------------------------------------- input
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW_W / rect.width),
    y: (event.clientY - rect.top) * (VIEW_H / rect.height),
  };
}
function buttonAt(pos) {
  return game.buttons.find((b) => pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
}

function handleAction(id) {
  game.audio.ensureStarted();
  if (id.startsWith('spot:')) { setSpot(id.slice(5)); return; }
  if (id.startsWith('buy:')) {
    const result = buyItem(game.state, id.slice(4));
    if (result.ok) { game.audio.coinClink(); showMessage('Bought. Maren nods approvingly.', 2); }
    return;
  }
  switch (id) {
    case 'begin':
      game.mode = 'idle';
      game.hour = DAY_START_HOUR + 0.4;
      showMessage('Dawn on Stillwater. Cast into a rising ring!', 3.4);
      break;
    case 'shop': game.overlay = 'shop'; game.audio.uiClick(); break;
    case 'log': game.overlay = 'log'; game.audio.uiClick(); break;
    case 'help': game.overlay = 'help'; game.audio.uiClick(); break;
    case 'sound':
      game.audio.setMuted(!game.audio.muted);
      break;
    case 'sell': {
      const { value, count } = sellCreel(game.state);
      if (count) {
        game.audio.coinClink();
        showMessage(`Sold ${count} fish for ${value} coins.`, 2.6);
      }
      break;
    }
    case 'close-overlay': game.overlay = null; game.audio.uiClick(); break;
    case 'keep':
      game.mode = 'idle';
      game.lastCatch = null;
      if (game.hour >= DAY_END_HOUR) endDay();
      break;
    case 'next-day': nextDay(); break;
    default: break;
  }
}

function pressAction() {
  game.audio.ensureStarted();
  if (game.overlay || game.paused) return;
  if (game.mode === 'title') { handleAction('begin'); return; }
  if (game.mode === 'idle') beginCharge();
  else if (game.mode === 'waiting') {
    endCast('Too soon — you spooked it. Wait for the plunge, then press.');
    game.audio.splash(false);
  } else if (game.mode === 'bite') setHook();
  else if (game.mode === 'caught') handleAction('keep');
  else if (game.mode === 'dayend') handleAction('next-day');
}

canvas.addEventListener('mousemove', (event) => {
  game.mouse = canvasPos(event);
  canvas.style.cursor = buttonAt(game.mouse) ? 'pointer' : 'crosshair';
});
canvas.addEventListener('mousedown', (event) => {
  game.mouse = canvasPos(event);
  const button = buttonAt(game.mouse);
  game.mouseDown = true;
  if (button) { handleAction(button.id); return; }
  if (game.mouse.y < 84 && game.mode !== 'title') return; // top bar is not water
  pressAction();
});
window.addEventListener('mouseup', () => {
  game.mouseDown = false;
  if (game.mode === 'charging' && !game.spaceDown) releaseCast();
});
canvas.addEventListener('touchstart', (event) => {
  event.preventDefault();
  const touch = event.touches[0];
  game.mouse = canvasPos(touch);
  const button = buttonAt(game.mouse);
  game.mouseDown = true;
  if (button) handleAction(button.id);
  else pressAction();
}, { passive: false });
canvas.addEventListener('touchend', (event) => {
  event.preventDefault();
  game.mouseDown = false;
  if (game.mode === 'charging') releaseCast();
}, { passive: false });

window.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  const key = event.key.toLowerCase();
  if (key === ' ') {
    event.preventDefault();
    game.spaceDown = true;
    pressAction();
  } else if (key === '1' || key === '2' || key === '3') {
    setSpot(SPOTS[Number(key) - 1].id);
  } else if (key === 'b') game.overlay = game.overlay === 'shop' ? null : 'shop';
  else if (key === 'l') game.overlay = game.overlay === 'log' ? null : 'log';
  else if (key === 'h' || key === '?') game.overlay = game.overlay === 'help' ? null : 'help';
  else if (key === 'm') { game.audio.ensureStarted(); game.audio.setMuted(!game.audio.muted); }
  else if (key === 'p') game.paused = !game.paused;
  else if (key === 'escape') {
    if (game.overlay) game.overlay = null;
    else game.paused = !game.paused;
  } else if (key === 'enter') {
    if (game.mode === 'title') handleAction('begin');
    else if (game.mode === 'caught') handleAction('keep');
    else if (game.mode === 'dayend') handleAction('next-day');
  }
});
window.addEventListener('keyup', (event) => {
  if (event.key === ' ') {
    game.spaceDown = false;
    if (game.mode === 'charging' && !game.mouseDown) releaseCast();
  }
});

// ------------------------------------------------------- screenshot posing
// Deterministic frames for the entry's screenshots: a real game state, posed
// mid-action with a fixed clock, so the renders show the game at its best.
function seedDayProgress(catches) {
  for (const c of catches) {
    recordCatch(game.state, c);
    game.dayCatches.push(c);
  }
}
function fixedCatch(speciesId, weightKg, value) {
  const sp = speciesById(speciesId);
  return {
    speciesId, name: sp.name, rarity: sp.rarity, weightKg,
    lengthCm: Math.round(30 * sp.shape.len * Math.cbrt(weightKg)), value,
    trophy: weightKg > sp.maxKg * 0.8,
  };
}

function poseShot(name) {
  game.t = 14.2;
  game.mode = 'idle';
  game.message = null;
  if (name === 'cover') {
    game.hour = 18.35; // golden hour
    game.weather = { id: 'clear', name: 'Clear' };
    game.spot = 'reeds';
    game.state.coins = 186;
    seedDayProgress([
      fixedCatch('sunscale-perch', 1.12, 19), fixedCatch('ember-minnow', 0.22, 2),
      fixedCatch('copper-bream', 1.7, 26), fixedCatch('bramble-bass', 1.9, 38),
      fixedCatch('pale-dace', 0.4, 4), fixedCatch('glassfin-smelt', 0.38, 11),
      fixedCatch('lantern-trout', 1.35, 51),
    ]);
    game.state.creel = game.dayCatches.slice(2); // two already sold
    const landing = 0.72;
    const p = landingToXY(landing);
    game.bobber = { x: p.x, y: p.y, landing, quality: 0.94 };
    game.mode = 'waiting';
    game.nibbles = 1;
    game.pendingCatch = fixedCatch('moonveil-koi', 2.6, 151);
    game.interested = {
      species: speciesById('moonveil-koi'), x: p.x - 84, y: p.y + 42,
      size: 82, phase: 2.1,
    };
    game.hotspots = [{ at: 0.72, age: 2, life: 99 }, { at: 0.38, age: 1, life: 99 }];
    addRipple(p.x, p.y, 60, 0.6);
    game.ripples[0].r = 34;
  } else if (name === 'reel') {
    game.hour = 17.95;
    game.weather = { id: 'breeze', name: 'Breeze' };
    game.spot = 'reeds';
    game.state.coins = 214;
    game.state.gear.rod = 1;
    seedDayProgress([
      fixedCatch('sunscale-perch', 0.94, 16), fixedCatch('copper-bream', 2.1, 32),
      fixedCatch('ember-minnow', 0.18, 2), fixedCatch('mist-carp', 3.4, 68),
      fixedCatch('bramble-bass', 2.3, 46),
    ]);
    game.fightSpecies = speciesById('thicket-pike');
    game.fightCatch = fixedCatch('thicket-pike', 3.85, 92);
    game.fight = startFight(game.fightSpecies, 3.85, 12.4);
    game.fight.tension = 81;
    game.fight.staminaLeft = game.fight.stamina * 0.58;
    game.fight.surging = 0.42; // mid-leap, mid-surge
    game.fight.telegraph = 0;
    game.mode = 'reeling';
    game.leapPhase = 0.4;
    const fp = fightFishPos();
    splashParticles(fp.x, fp.surfaceY, 30, 1.15);
    addRipple(fp.x, fp.surfaceY, 80, 0.7);
    game.ripples[0].r = 46;
    game.hotspots = [{ at: 0.55, age: 2, life: 99 }, { at: 0.88, age: 1, life: 99 }];
  } else if (name === 'catch') {
    game.hour = 19.62; // dusk, fireflies
    game.weather = { id: 'mist', name: 'Mist' };
    game.spot = 'reeds';
    game.state.coins = 268;
    seedDayProgress([
      fixedCatch('sunscale-perch', 1.12, 19), fixedCatch('copper-bream', 1.7, 26),
      fixedCatch('lantern-trout', 1.35, 51), fixedCatch('glassfin-smelt', 0.38, 11),
      fixedCatch('bramble-bass', 1.9, 38), fixedCatch('mist-carp', 2.8, 56),
      fixedCatch('pale-dace', 0.4, 4), fixedCatch('ember-minnow', 0.22, 2),
    ]);
    const caught = fixedCatch('moonveil-koi', 3.42, 198);
    recordCatch(game.state, caught);
    game.dayCatches.push(caught);
    game.state.creel = game.dayCatches.slice(4); // earlier fish already sold
    game.lastCatch = { ...caught, isNew: true };
    game.mode = 'caught';
    sparkleParticles(640, 290, 44);
    game.hotspots = [{ at: 0.6, age: 2, life: 99 }, { at: 0.3, age: 1, life: 99 }];
  } else if (name === 'shop') {
    game.hour = 18.1;
    game.weather = { id: 'clear', name: 'Clear' };
    game.spot = 'deep';
    game.state.coins = 342;
    game.state.gear.rod = 1;
    game.state.gear.lure = 1;
    game.state.bait = 9;
    seedDayProgress([
      fixedCatch('sunscale-perch', 1.12, 19), fixedCatch('ember-minnow', 0.22, 2),
      fixedCatch('copper-bream', 1.7, 26), fixedCatch('bramble-bass', 1.9, 38),
      fixedCatch('pale-dace', 0.4, 4), fixedCatch('glassfin-smelt', 0.38, 11),
      fixedCatch('lantern-trout', 1.35, 51), fixedCatch('mist-carp', 3.1, 62),
      fixedCatch('thicket-pike', 2.6, 62),
    ]);
    game.state.creel = game.dayCatches.slice(5); // four in the creel to sell
    game.mode = 'idle';
    game.overlay = 'shop';
    game.hotspots = [{ at: 0.66, age: 2, life: 99 }, { at: 0.34, age: 1, life: 99 }];
  }
}

if (shot) poseShot(shot);

// ---------------------------------------------------------------------- loop
let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (!shot) update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

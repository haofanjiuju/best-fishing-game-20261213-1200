// logic.js — the pure rules of The Last Light on Stillwater.
// No DOM, no canvas: species tables, spots, day phases, weather, catch odds,
// the tension fight model, the tackle-shop economy and a bot that plays whole
// days headlessly. The browser game and the test suite both drive this file,
// so what is balanced here is exactly what is played on screen.

// ---------------------------------------------------------------- seeded RNG
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (lo, hi) => lo + next() * (hi - lo);
  next.int = (lo, hi) => Math.floor(next.range(lo, hi + 1));
  next.chance = (p) => next() < p;
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  return next;
}

export function pickWeighted(rng, entries) {
  // entries: [{ value, weight }] with weight >= 0; returns one value.
  let total = 0;
  for (const e of entries) total += Math.max(0, e.weight);
  if (total <= 0) return entries.length ? entries[0].value : null;
  let roll = rng() * total;
  for (const e of entries) {
    roll -= Math.max(0, e.weight);
    if (roll <= 0) return e.value;
  }
  return entries[entries.length - 1].value;
}

// ------------------------------------------------------------------- the lake
export const SPOTS = [
  {
    id: 'dock', name: 'Willow Dock', key: '1',
    blurb: 'Shaded planks, bold little fish, the odd old carp underneath.',
    depth: 0.35, biteSpeed: 1.1, rareBonus: 0.9,
  },
  {
    id: 'reeds', name: 'Reed Shallows', key: '2',
    blurb: 'Warm shallows where pike lie still and koi drift at dusk.',
    depth: 0.18, biteSpeed: 1.0, rareBonus: 1.05,
  },
  {
    id: 'deep', name: 'Deep Channel', key: '3',
    blurb: 'Cold dark water. Slow bites, heavy fish, old legends.',
    depth: 0.9, biteSpeed: 0.72, rareBonus: 1.45,
  },
];

export const PHASES = [
  { id: 'dawn', name: 'Dawn', from: 5.5, to: 8, bite: 1.25, rare: 1.15 },
  { id: 'morning', name: 'Morning', from: 8, to: 11.5, bite: 1.05, rare: 1.0 },
  { id: 'midday', name: 'Midday', from: 11.5, to: 15, bite: 0.72, rare: 0.8 },
  { id: 'afternoon', name: 'Afternoon', from: 15, to: 17.5, bite: 0.95, rare: 0.95 },
  { id: 'golden', name: 'Golden Hour', from: 17.5, to: 19.5, bite: 1.3, rare: 1.3 },
  { id: 'dusk', name: 'Dusk', from: 19.5, to: 20.5, bite: 1.15, rare: 1.5 },
];

export const DAY_START_HOUR = 5.5;
export const DAY_END_HOUR = 20.5;
export const DAY_GOAL_COINS = 500;

export function phaseAtHour(hour) {
  for (const p of PHASES) if (hour >= p.from && hour < p.to) return p;
  return hour < DAY_START_HOUR ? PHASES[0] : PHASES[PHASES.length - 1];
}

export function formatClock(hour) {
  const h = Math.floor(hour);
  const m = Math.floor((hour - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const WEATHERS = [
  { id: 'clear', name: 'Clear', bite: 1.0, rare: 1.0 },
  { id: 'breeze', name: 'Breeze', bite: 1.12, rare: 1.0 },
  { id: 'drizzle', name: 'Drizzle', bite: 1.22, rare: 1.1 },
  { id: 'mist', name: 'Mist', bite: 0.9, rare: 1.35 },
];

export function weatherForHour(seed, hour) {
  // Weather turns over roughly every two and a half hours, seeded by the day.
  const slot = Math.floor((hour - DAY_START_HOUR) / 2.5);
  const rng = makeRng(seed * 7919 + slot * 104729 + 13);
  return WEATHERS[Math.floor(rng() * WEATHERS.length)];
}

// ---------------------------------------------------------------- the species
// rarity: 0 common, 1 uncommon, 2 rare, 3 epic, 4 legendary.
// spots/phases are affinity multipliers; a missing key means "rarely here".
export const RARITY_NAMES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
export const RARITY_COLORS = ['#b8c4c9', '#7fd08c', '#57b6e8', '#c792ea', '#ffc857'];

export const SPECIES = [
  { id: 'ember-minnow', name: 'Ember Minnow', rarity: 0, minKg: 0.05, maxKg: 0.3, valuePerKg: 9,
    fight: 0.25, stamina: 0.3, depth: 0.15, spots: { dock: 3, reeds: 2.4, deep: 0.4 },
    phases: { dawn: 1.6, morning: 1.2, golden: 1.3 },
    colors: { body: '#e8875a', belly: '#f7d9b0', fin: '#c85a32', mark: '#a03d1e' },
    pattern: 'stripe', shape: { len: 0.62, deep: 0.3, tail: 0.5 },
    blurb: 'A coal that learned to swim. Bites anything, forgives everything.' },
  { id: 'pale-dace', name: 'Pale Dace', rarity: 0, minKg: 0.1, maxKg: 0.55, valuePerKg: 10,
    fight: 0.35, stamina: 0.4, depth: 0.25, spots: { dock: 2.6, reeds: 2, deep: 0.8 },
    phases: { morning: 1.3, afternoon: 1.2 },
    colors: { body: '#cfd8d3', belly: '#f4f6f0', fin: '#9db3ac', mark: '#7d948c' },
    pattern: 'plain', shape: { len: 0.72, deep: 0.32, tail: 0.55 },
    blurb: 'Silver as a dropped coin, and about as easy to keep hold of.' },
  { id: 'silt-goby', name: 'Silt Goby', rarity: 0, minKg: 0.08, maxKg: 0.45, valuePerKg: 12,
    fight: 0.4, stamina: 0.5, depth: 0.7, spots: { dock: 1.6, reeds: 1.2, deep: 2 },
    phases: { midday: 1.4 },
    colors: { body: '#8a7a5c', belly: '#cbbd9c', fin: '#66583e', mark: '#4c3f28' },
    pattern: 'spots', shape: { len: 0.6, deep: 0.4, tail: 0.45 },
    blurb: 'Lives in the mud, judges you from it.' },
  { id: 'sunscale-perch', name: 'Sunscale Perch', rarity: 1, minKg: 0.3, maxKg: 1.6, valuePerKg: 17,
    fight: 0.6, stamina: 0.6, depth: 0.35, spots: { dock: 2.2, reeds: 2.4, deep: 0.7 },
    phases: { morning: 1.4, afternoon: 1.3, golden: 1.2 },
    colors: { body: '#e8b84b', belly: '#f9e7b8', fin: '#d97b2f', mark: '#8a5a1d' },
    pattern: 'bands', shape: { len: 0.8, deep: 0.46, tail: 0.6 },
    blurb: 'Wears the afternoon on its flank and fights like it owns it.' },
  { id: 'copper-bream', name: 'Copper Bream', rarity: 1, minKg: 0.5, maxKg: 2.4, valuePerKg: 15,
    fight: 0.55, stamina: 0.8, depth: 0.55, spots: { dock: 1.8, reeds: 1.4, deep: 1.6 },
    phases: { dawn: 1.3, dusk: 1.3 },
    colors: { body: '#b87347', belly: '#eec39a', fin: '#8a4f2a', mark: '#6e3c1e' },
    pattern: 'plain', shape: { len: 0.85, deep: 0.58, tail: 0.55 },
    blurb: 'Deep-bodied, slow, and worth more than it looks at the market.' },
  { id: 'glassfin-smelt', name: 'Glassfin Smelt', rarity: 1, minKg: 0.12, maxKg: 0.6, valuePerKg: 30,
    fight: 0.5, stamina: 0.45, depth: 0.3, spots: { dock: 1.2, reeds: 0.8, deep: 2.2 },
    phases: { dawn: 1.7, dusk: 1.5 },
    colors: { body: '#a8d8e0', belly: '#eaf7f7', fin: '#6fb3c4', mark: '#4a8a9c' },
    pattern: 'stripe', shape: { len: 0.78, deep: 0.26, tail: 0.7 },
    blurb: 'You can read the weather through its fins. Handle gently.' },
  { id: 'bramble-bass', name: 'Bramble Bass', rarity: 1, minKg: 0.6, maxKg: 3.2, valuePerKg: 20,
    fight: 0.85, stamina: 0.9, depth: 0.4, spots: { dock: 1.4, reeds: 2.4, deep: 0.9 },
    phases: { afternoon: 1.3, golden: 1.5 },
    colors: { body: '#5f7d4a', belly: '#d8e4b8', fin: '#3f5a2e', mark: '#2c4220' },
    pattern: 'spots', shape: { len: 0.95, deep: 0.5, tail: 0.65 },
    blurb: 'Ambushes from the roots and heads straight back into them.' },
  { id: 'thicket-pike', name: 'Thicket Pike', rarity: 2, minKg: 1.2, maxKg: 6.5, valuePerKg: 24,
    fight: 1.15, stamina: 1.1, depth: 0.3, spots: { dock: 0.5, reeds: 2.6, deep: 0.8 },
    phases: { morning: 1.3, golden: 1.4 },
    colors: { body: '#4a6e5a', belly: '#cfdcb0', fin: '#2e4a3a', mark: '#d8e8a8' },
    pattern: 'spots', shape: { len: 1.25, deep: 0.34, tail: 0.6 },
    blurb: 'A green torpedo with a grudge. Surges hard, twice.' },
  { id: 'mist-carp', name: 'Mist Carp', rarity: 2, minKg: 1.5, maxKg: 8, valuePerKg: 20,
    fight: 0.9, stamina: 1.6, depth: 0.6, spots: { dock: 1.6, reeds: 1.2, deep: 1.8 },
    phases: { dawn: 1.6, dusk: 1.4 },
    colors: { body: '#9aa8b8', belly: '#e2e8ee', fin: '#6e7f92', mark: '#54657a' },
    pattern: 'bands', shape: { len: 1.05, deep: 0.55, tail: 0.7 },
    blurb: 'Old, patient, and strong in the way rivers are strong.' },
  { id: 'lantern-trout', name: 'Lantern Trout', rarity: 2, minKg: 0.5, maxKg: 2.8, valuePerKg: 38,
    fight: 1.0, stamina: 0.95, depth: 0.45, spots: { dock: 0.7, reeds: 1.1, deep: 2 },
    phases: { golden: 1.8, dusk: 1.6 },
    colors: { body: '#e07840', belly: '#ffd9a0', fin: '#b84a28', mark: '#7a2e14' },
    pattern: 'spots', shape: { len: 0.95, deep: 0.42, tail: 0.65 },
    blurb: 'Glows amber in the last light, as if lit from inside.' },
  { id: 'velvet-eel', name: 'Velvet Eel', rarity: 3, minKg: 0.8, maxKg: 4.5, valuePerKg: 46,
    fight: 1.25, stamina: 1.5, depth: 0.85, spots: { dock: 0.4, reeds: 0.9, deep: 2.4 },
    phases: { dusk: 2.2, dawn: 0.7 },
    colors: { body: '#4a3a5e', belly: '#9a86b8', fin: '#2e2242', mark: '#c9b3e8' },
    pattern: 'stripe', shape: { len: 1.45, deep: 0.22, tail: 0.35 },
    blurb: 'Comes up only when the light goes. Pulls like a slow tide.' },
  { id: 'moonveil-koi', name: 'Moonveil Koi', rarity: 3, minKg: 1, maxKg: 5.5, valuePerKg: 58,
    fight: 1.05, stamina: 1.35, depth: 0.25, spots: { dock: 0.6, reeds: 2.2, deep: 0.5 },
    phases: { dusk: 2.0, golden: 1.5, dawn: 1.2 },
    colors: { body: '#f2ead8', belly: '#fffaf0', fin: '#e8a0b4', mark: '#d94f70' },
    pattern: 'patches', shape: { len: 1.0, deep: 0.5, tail: 0.85 },
    blurb: 'White silk with rose ink. The village pays a fortune for one.' },
  { id: 'stoneback-sturgeon', name: 'Stoneback Sturgeon', rarity: 3, minKg: 4, maxKg: 16, valuePerKg: 30,
    fight: 1.45, stamina: 2.2, depth: 0.95, spots: { dock: 0.2, reeds: 0.3, deep: 2.6 },
    phases: { midday: 1.3, afternoon: 1.2 },
    colors: { body: '#6e7268', belly: '#c4c8ba', fin: '#484c42', mark: '#e8e4d0' },
    pattern: 'bands', shape: { len: 1.4, deep: 0.4, tail: 0.75 },
    blurb: 'Armoured, ancient, and entirely unimpressed by your rod.' },
  { id: 'aurora-char', name: 'Aurora Char', rarity: 4, minKg: 1.2, maxKg: 5, valuePerKg: 105,
    fight: 1.5, stamina: 1.7, depth: 0.7, spots: { dock: 0.25, reeds: 0.5, deep: 2.2 },
    phases: { dawn: 2.4, dusk: 1.6 },
    colors: { body: '#2e7d8c', belly: '#b8ecdc', fin: '#7a4fd0', mark: '#ffd166' },
    pattern: 'spots', shape: { len: 1.05, deep: 0.44, tail: 0.8 },
    blurb: 'Carries the northern lights in its scales. Seen twice a year.' },
  { id: 'starfall-trout', name: 'Starfall Trout', rarity: 4, minKg: 0.9, maxKg: 4.2, valuePerKg: 118,
    fight: 1.6, stamina: 1.55, depth: 0.5, spots: { dock: 0.5, reeds: 1.2, deep: 1.6 },
    phases: { dusk: 2.6, golden: 1.4 },
    colors: { body: '#2b3a6e', belly: '#a8c4f0', fin: '#5a7fd0', mark: '#ffffff' },
    pattern: 'stars', shape: { len: 1.0, deep: 0.42, tail: 0.8 },
    blurb: 'Falls upward out of dark water, trailing sparks. Make a wish.' },
  { id: 'old-mother', name: 'Old Mother Stillwater', rarity: 4, minKg: 9, maxKg: 22, valuePerKg: 78,
    fight: 1.9, stamina: 2.8, depth: 0.9, spots: { dock: 0.5, reeds: 0.4, deep: 1.8 },
    phases: { dawn: 1.8, dusk: 2.0 },
    colors: { body: '#7a5a3a', belly: '#e8d0a8', fin: '#4f3820', mark: '#ffc857' },
    pattern: 'bands', shape: { len: 1.55, deep: 0.62, tail: 0.9 },
    blurb: 'The lake herself, on a hook. Land her and the day is legend.' },
];

export const speciesById = (id) => SPECIES.find((s) => s.id === id);

// -------------------------------------------------------------- catch rolling
// ctx: { spot, phase, weather, baitTier, lureTier, castQuality (0..1), lantern }
export function speciesWeights(ctx) {
  const spot = SPOTS.find((s) => s.id === ctx.spot) || SPOTS[0];
  const phase = PHASES.find((p) => p.id === ctx.phase) || PHASES[1];
  const weather = WEATHERS.find((w) => w.id === ctx.weather) || WEATHERS[0];
  return SPECIES.map((sp) => {
    let w = Math.pow(0.42, sp.rarity * 1.55); // rarity is the big lever
    w *= sp.spots[spot.id] ?? 0.35;
    w *= sp.phases[phase.id] ?? 0.55;
    // Depth match: casting far into the spot's water suits deep species.
    const castDepth = 0.15 + 0.85 * (ctx.castQuality ?? 0.5) * spot.depth + spot.depth * 0.25;
    w *= 1.25 - Math.min(0.85, Math.abs(sp.depth - castDepth));
    if (sp.rarity >= 2) {
      w *= spot.rareBonus * phase.rare * weather.rare;
      w *= 1 + 0.35 * (ctx.baitTier ?? 0) + 0.3 * (ctx.lureTier ?? 0);
      w *= 0.75 + 0.6 * (ctx.castQuality ?? 0.5); // a sweet cast finds better fish
      if (ctx.lantern && (phase.id === 'dusk' || phase.id === 'dawn')) w *= 1.5;
    }
    if (sp.rarity === 0) w *= 1 - 0.12 * (ctx.lureTier ?? 0);
    return { value: sp, weight: w };
  });
}

export function rollWeightKg(rng, species) {
  // Skewed toward small: most fish are ordinary, a few are trophies.
  const t = Math.pow(rng(), 1.7);
  return species.minKg + (species.maxKg - species.minKg) * t;
}

export function catchValue(species, weightKg) {
  const trophy = weightKg > species.maxKg * 0.8 ? 1.6 : 1;
  return Math.max(2, Math.round(species.valuePerKg * weightKg * trophy));
}

export function rollCatch(rng, ctx) {
  const species = pickWeighted(rng, speciesWeights(ctx));
  const weightKg = rollWeightKg(rng, species);
  const lengthCm = Math.round(14 * species.shape.len * Math.cbrt(weightKg / Math.max(0.05, species.minKg)) * rng.range(0.94, 1.06));
  return {
    speciesId: species.id,
    name: species.name,
    rarity: species.rarity,
    weightKg: Math.round(weightKg * 100) / 100,
    lengthCm,
    value: catchValue(species, weightKg),
    trophy: weightKg > species.maxKg * 0.8,
  };
}

// Seconds until a bite, given where and when you are fishing.
export function biteDelaySeconds(rng, ctx) {
  const spot = SPOTS.find((s) => s.id === ctx.spot) || SPOTS[0];
  const phase = PHASES.find((p) => p.id === ctx.phase) || PHASES[1];
  const weather = WEATHERS.find((w) => w.id === ctx.weather) || WEATHERS[0];
  const speed = spot.biteSpeed * phase.bite * weather.bite
    * (1 + 0.22 * (ctx.baitTier ?? 0)) * (0.8 + 0.45 * (ctx.castQuality ?? 0.5));
  return rng.range(2.2, 6.5) / speed;
}

// The hook-set window shrinks as the fish gets rarer and stronger.
export function hookWindowSeconds(species) {
  return Math.max(0.45, 1.15 - species.rarity * 0.14 - species.fight * 0.08);
}

// ------------------------------------------------------------------- casting
export const ROD_TIERS = [
  { name: 'Hazel Switch', range: 0.62, forgiveness: 1.0, price: 0 },
  { name: 'Split-Cane Rod', range: 0.8, forgiveness: 1.18, price: 140 },
  { name: 'River-Glass Rod', range: 0.95, forgiveness: 1.38, price: 380 },
  { name: 'Moonwood Rod', range: 1.1, forgiveness: 1.65, price: 850 },
];
export const LINE_TIERS = [
  { name: 'Twine Line', snapAt: 100, price: 0 },
  { name: 'Braided Line', snapAt: 118, price: 110 },
  { name: 'Silverthread Line', snapAt: 140, price: 320 },
];
export const CREEL_TIERS = [
  { name: 'Woven Creel', capacity: 8, price: 0 },
  { name: 'Deep Creel', capacity: 14, price: 90 },
  { name: 'Cold-Box Creel', capacity: 22, price: 240 },
];

// Where a cast lands: aim is 0..1 across the water, power 0..1.
// Returns the landing point and a quality score: landing near a rising ring
// (hotspot, also 0..1) is the sweet spot that draws better fish.
export function castLanding(aim, power, rodTier, hotspots) {
  const rod = ROD_TIERS[rodTier] || ROD_TIERS[0];
  const reach = 0.12 + power * rod.range;
  const landing = Math.min(0.98, Math.max(0.06, aim * 0.35 + reach * 0.75));
  let quality = 0.35 + 0.4 * power;
  for (const h of hotspots || []) {
    const d = Math.abs(landing - h);
    if (d < 0.09) quality = Math.max(quality, 1 - d * 4.5);
  }
  return { landing, quality: Math.min(1, quality) };
}

// ------------------------------------------------------------- the reel fight
// A fight state the game steps each frame and the bot steps headlessly.
// holding = the player is reeling. Tension 0..~140; the green zone is where
// you gain line safely. Fish surge on a rhythm you must read and release for.
export function startFight(species, weightKg, distance) {
  return {
    speciesId: species.id,
    fight: species.fight * (0.7 + 0.5 * (weightKg / species.maxKg)),
    stamina: species.stamina * (0.8 + weightKg / species.maxKg),
    staminaLeft: species.stamina * (0.8 + weightKg / species.maxKg),
    distance, // metres of line out; land the fish at <= 0.6
    tension: 34,
    slack: 0, // seconds of dangerous slack accumulated
    overTension: 0, // seconds spent above the snap line
    surgeIn: 1.6, // countdown to the next surge
    surging: 0, // seconds of surge remaining
    telegraph: 0, // seconds the surge warning has been showing
    time: 0,
    status: 'fighting', // fighting | landed | snapped | slipped
  };
}

export function tensionZone(tension, snapAt) {
  if (tension < 18) return 'slack';
  if (tension < 72) return 'green';
  if (tension < snapAt) return 'danger';
  return 'snap';
}

export function stepFight(f, holding, dt, gear) {
  if (f.status !== 'fighting') return f;
  const rod = ROD_TIERS[gear?.rod ?? 0] || ROD_TIERS[0];
  const line = LINE_TIERS[gear?.line ?? 0] || LINE_TIERS[0];
  f.time += dt;

  // Surge rhythm: telegraph, then a hard run, then a tired lull.
  if (f.surging > 0) {
    f.surging -= dt;
    if (f.surging <= 0) { f.surgeIn = 2.2 + (f.staminaLeft > 0.4 ? 0.9 : 1.8); f.telegraph = 0; }
  } else {
    f.surgeIn -= dt;
    f.telegraph = f.surgeIn < 0.65 ? 0.65 - f.surgeIn : 0;
    if (f.surgeIn <= 0) f.surging = 0.85 + f.fight * 0.35;
  }
  const surgePull = f.surging > 0 ? 34 * f.fight : 0;
  const tired = f.staminaLeft <= 0;

  // Tension: reeling loads the line, the fish loads it too; easing off sheds it.
  const reelLoad = holding ? 30 / rod.forgiveness : -46;
  const fishLoad = (tired ? 2 : 7 * f.fight) + surgePull;
  f.tension += (reelLoad + fishLoad - (holding ? 12 : 0)) * dt;
  f.tension = Math.max(0, Math.min(160, f.tension));

  // Line gained or lost.
  if (holding && f.tension > 14) {
    const gain = (tired ? 2.6 : 1.55) * (f.surging > 0 ? 0.25 : 1);
    f.distance -= gain * dt;
    f.staminaLeft -= dt * (0.16 + 0.1 * f.fight) * (f.tension > 45 ? 1.35 : 1);
  } else if (f.surging > 0) {
    f.distance += 1.15 * f.fight * dt; // the run takes line back
  } else if (!holding) {
    f.distance += 0.12 * dt; // drift
  }
  f.distance = Math.min(26, f.distance);

  // Failure modes: sustained over-tension snaps; long slack shakes the hook.
  if (f.tension >= line.snapAt) {
    f.overTension += dt;
    if (f.overTension > 0.55) f.status = 'snapped';
  } else {
    f.overTension = Math.max(0, f.overTension - dt * 2);
  }
  if (f.tension < 12 && !tired) {
    f.slack += dt;
    if (f.slack > 2.4) f.status = 'slipped';
  } else {
    f.slack = Math.max(0, f.slack - dt * 1.6);
  }
  if (f.distance <= 0.6 && f.status === 'fighting') f.status = 'landed';
  return f;
}

// A competent bot policy: reel in the green, ease off for the surge.
// Used by the balance simulation and the tests; also a fair picture of play.
export function botReelDecision(f) {
  if (f.surging > 0) return f.tension < 40;
  if (f.telegraph > 0.25 && f.tension > 62) return false;
  return f.tension < 76;
}

export function simulateFight(rng, species, weightKg, gear) {
  const f = startFight(species, weightKg, rng.range(9, 15));
  let guard = 0;
  while (f.status === 'fighting' && guard++ < 60 * 90) {
    stepFight(f, botReelDecision(f), 1 / 60, gear);
  }
  return f;
}

// ------------------------------------------------------------------ the shop
export const SHOP_ITEMS = [
  { id: 'rod', name: 'Better Rod', kind: 'tier', tiers: ROD_TIERS,
    blurb: 'Longer casts, gentler tension. Gear that changes the cast.' },
  { id: 'line', name: 'Stronger Line', kind: 'tier', tiers: LINE_TIERS,
    blurb: 'Raises the snap point. Surges stop being coin flips.' },
  { id: 'creel', name: 'Bigger Creel', kind: 'tier', tiers: CREEL_TIERS,
    blurb: 'Carry more of the day home before you must sell.' },
  { id: 'bait', name: 'Honeyed Bait ×5', kind: 'consumable', price: 35, amount: 5,
    blurb: 'Faster bites, better fish. One bait per cast.' },
  { id: 'lure', name: 'Glasswing Lure', kind: 'tier',
    tiers: [
      { name: 'No Lure', price: 0 },
      { name: 'Glasswing Lure', price: 160 },
      { name: 'Aurora Lure', price: 420 },
    ],
    blurb: 'Skips the small fry; rare fish turn to look.' },
  { id: 'lantern', name: 'Dusk Lantern', kind: 'once', price: 200,
    blurb: 'Its glow draws rare fish at dawn and dusk.' },
];

export function newAnglerState() {
  return {
    coins: 40, day: 1, bait: 6,
    gear: { rod: 0, line: 0, creel: 0, lure: 0, lantern: false },
    creel: [], // catches not yet sold
    log: {}, // speciesId -> { count, bestKg }
    totals: { catches: 0, earned: 0, bestValue: 0, bestName: '' },
  };
}

export function creelCapacity(state) {
  return CREEL_TIERS[state.gear.creel].capacity;
}

export function creelValue(state) {
  return state.creel.reduce((sum, c) => sum + c.value, 0);
}

export function nextTierPrice(state, item) {
  if (item.kind === 'consumable') return item.price;
  if (item.kind === 'once') return state.gear[item.id] ? null : item.price;
  const tier = state.gear[item.id] ?? 0;
  return tier + 1 < item.tiers.length ? item.tiers[tier + 1].price : null;
}

export function buyItem(state, itemId) {
  const item = SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item) return { ok: false, reason: 'unknown item' };
  const price = nextTierPrice(state, item);
  if (price === null) return { ok: false, reason: 'already owned' };
  if (state.coins < price) return { ok: false, reason: 'not enough coins' };
  state.coins -= price;
  if (item.kind === 'consumable') state.bait += item.amount;
  else if (item.kind === 'once') state.gear[item.id] = true;
  else state.gear[item.id] += 1;
  return { ok: true, price };
}

export function sellCreel(state) {
  const value = creelValue(state);
  const count = state.creel.length;
  state.coins += value;
  state.totals.earned += value;
  state.creel = [];
  return { value, count };
}

export function recordCatch(state, caught) {
  const entry = state.log[caught.speciesId] || { count: 0, bestKg: 0 };
  const isNew = entry.count === 0;
  const isBest = caught.weightKg > entry.bestKg;
  entry.count += 1;
  entry.bestKg = Math.max(entry.bestKg, caught.weightKg);
  state.log[caught.speciesId] = entry;
  state.creel.push(caught);
  state.totals.catches += 1;
  if (caught.value > state.totals.bestValue) {
    state.totals.bestValue = caught.value;
    state.totals.bestName = caught.name;
  }
  return { isNew, isBest };
}

export function speciesDiscovered(state) {
  return Object.keys(state.log).filter((id) => state.log[id].count > 0).length;
}

// --------------------------------------------------------------- day summary
export function gradeForDay(dayValue, speciesCount, legendary) {
  if (legendary && dayValue >= 350) return 'S';
  if (dayValue >= DAY_GOAL_COINS) return 'S';
  if (dayValue >= 380) return 'A';
  if (dayValue >= 260 || speciesCount >= 7) return 'B';
  if (dayValue >= 140) return 'C';
  return 'D';
}

export function summariseDay(dayCatches) {
  const value = dayCatches.reduce((s, c) => s + c.value, 0);
  const species = new Set(dayCatches.map((c) => c.speciesId));
  const best = dayCatches.reduce((a, c) => (!a || c.value > a.value ? c : a), null);
  const legendary = dayCatches.some((c) => c.rarity === 4);
  return {
    count: dayCatches.length,
    value,
    speciesCount: species.size,
    best,
    legendary,
    goalMet: value >= DAY_GOAL_COINS,
    grade: gradeForDay(value, species.size, legendary),
  };
}

// --------------------------------------------------------- headless whole day
// A bot fishes a full day: picks spots by phase, casts at rings, hooks on
// time mostly, reels by the tension policy, sells when the creel fills.
// The tests use it to prove the economy and difficulty are sane.
export function simulateDay(seed, gearOverride) {
  const rng = makeRng(seed);
  const state = newAnglerState();
  if (gearOverride) Object.assign(state.gear, gearOverride);
  state.bait = 999;
  const dayCatches = [];
  let casts = 0, hooked = 0, snapped = 0, slipped = 0, missed = 0;
  // One cast cycle is ~20 real seconds; a day is 720, so ~36 casts a day.
  for (let hour = DAY_START_HOUR; hour < DAY_END_HOUR; hour += 0.42) {
    const phase = phaseAtHour(hour);
    const weather = weatherForHour(seed, hour);
    const spot = phase.id === 'dusk' || phase.id === 'dawn'
      ? rng.pick(['reeds', 'deep', 'dock'])
      : rng.pick(['dock', 'reeds', 'deep', 'dock']);
    casts += 1;
    if (rng.chance(0.12)) { missed += 1; continue; } // late hook-set
    const ctx = {
      spot, phase: phase.id, weather: weather.id,
      baitTier: 1, lureTier: state.gear.lure,
      castQuality: rng.range(0.45, 1), lantern: state.gear.lantern,
    };
    const caught = rollCatch(rng, ctx);
    hooked += 1;
    const species = speciesById(caught.speciesId);
    const fight = simulateFight(rng, species, caught.weightKg, state.gear);
    if (fight.status === 'snapped') { snapped += 1; continue; }
    if (fight.status === 'slipped') { slipped += 1; continue; }
    recordCatch(state, caught);
    dayCatches.push(caught);
    if (state.creel.length >= creelCapacity(state)) sellCreel(state);
  }
  sellCreel(state);
  return {
    casts, hooked, snapped, slipped, missed,
    landed: dayCatches.length,
    summary: summariseDay(dayCatches),
    coins: state.coins,
    discovered: speciesDiscovered(state),
  };
}

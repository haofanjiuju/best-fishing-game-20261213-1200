// test/logic.test.mjs — rules tests for The Last Light on Stillwater.
// Run: node test/logic.test.mjs   (exits non-zero on the first failure count)
import assert from 'node:assert/strict';
import {
  SPECIES, SPOTS, PHASES, makeRng, phaseAtHour, weatherForHour, formatClock,
  speciesWeights, rollCatch, biteDelaySeconds, hookWindowSeconds, castLanding,
  startFight, stepFight, tensionZone, simulateFight, simulateDay,
  newAnglerState, buyItem, sellCreel, recordCatch, creelCapacity,
  summariseDay, gradeForDay, speciesById, DAY_GOAL_COINS,
} from '../game/src/logic.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

// ------------------------------------------------------------------ species
check('sixteen species across five rarity tiers, all fully specified', () => {
  assert.equal(SPECIES.length, 16);
  assert.deepEqual([...new Set(SPECIES.map((s) => s.rarity))].sort(), [0, 1, 2, 3, 4]);
  for (const sp of SPECIES) {
    assert.ok(sp.name && sp.blurb, sp.id);
    assert.ok(sp.minKg > 0 && sp.maxKg > sp.minKg, sp.id);
    assert.ok(sp.valuePerKg > 0 && sp.fight > 0 && sp.stamina > 0, sp.id);
    assert.ok(sp.colors.body && sp.colors.belly && sp.colors.fin && sp.colors.mark, sp.id);
    assert.ok(sp.shape.len > 0 && sp.shape.deep > 0 && sp.shape.tail > 0, sp.id);
  }
  assert.equal(new Set(SPECIES.map((s) => s.id)).size, 16);
});

check('every spot and phase can produce fish; affinities differ by spot', () => {
  for (const spot of SPOTS) {
    for (const phase of PHASES) {
      const weights = speciesWeights({ spot: spot.id, phase: phase.id, weather: 'clear', castQuality: 0.6 });
      assert.ok(weights.every((w) => w.weight > 0));
      assert.ok(weights.reduce((s, w) => s + w.weight, 0) > 0);
    }
  }
  const pikeAt = (spot) => speciesWeights({ spot, phase: 'golden', weather: 'clear', castQuality: 0.6 })
    .find((w) => w.value.id === 'thicket-pike').weight;
  assert.ok(pikeAt('reeds') > pikeAt('dock') * 3, 'pike belong to the reeds');
  const sturgeonAt = (spot) => speciesWeights({ spot, phase: 'midday', weather: 'clear', castQuality: 0.9 })
    .find((w) => w.value.id === 'stoneback-sturgeon').weight;
  assert.ok(sturgeonAt('deep') > sturgeonAt('reeds') * 4, 'sturgeon belong to the channel');
});

check('dusk and gear raise the rare share; midday suppresses it', () => {
  const rareShare = (ctx) => {
    const w = speciesWeights(ctx);
    const total = w.reduce((s, e) => s + e.weight, 0);
    return w.filter((e) => e.value.rarity >= 2).reduce((s, e) => s + e.weight, 0) / total;
  };
  const base = { spot: 'deep', weather: 'clear', castQuality: 0.7, baitTier: 0, lureTier: 0 };
  assert.ok(rareShare({ ...base, phase: 'dusk' }) > rareShare({ ...base, phase: 'midday' }) * 1.5);
  assert.ok(rareShare({ ...base, phase: 'golden', baitTier: 1, lureTier: 2 })
    > rareShare({ ...base, phase: 'golden' }) * 1.4);
  assert.ok(rareShare({ ...base, phase: 'golden', castQuality: 1 })
    > rareShare({ ...base, phase: 'golden', castQuality: 0.2 }));
});

check('catch rolls stay inside species weight bands and price sanely', () => {
  const rng = makeRng(42);
  for (let i = 0; i < 3000; i++) {
    const c = rollCatch(rng, { spot: 'reeds', phase: 'golden', weather: 'breeze', castQuality: 0.8, baitTier: 1 });
    const sp = speciesById(c.speciesId);
    assert.ok(c.weightKg >= sp.minKg - 0.01 && c.weightKg <= sp.maxKg + 0.01, c.name);
    assert.ok(c.value >= 2 && c.lengthCm > 5);
  }
});

check('seeded RNG is deterministic and seed-sensitive', () => {
  const seq = (seed) => {
    const rng = makeRng(seed);
    return Array.from({ length: 8 }, () => rollCatch(rng, { spot: 'dock', phase: 'dawn', weather: 'clear', castQuality: 0.5 }).speciesId);
  };
  assert.deepEqual(seq(7), seq(7));
  assert.notDeepEqual(seq(7), seq(8));
});

// ---------------------------------------------------------------- day cycle
check('phases tile the day and the clock formats', () => {
  assert.equal(phaseAtHour(5.6).id, 'dawn');
  assert.equal(phaseAtHour(12).id, 'midday');
  assert.equal(phaseAtHour(18.4).id, 'golden');
  assert.equal(phaseAtHour(20.2).id, 'dusk');
  assert.equal(formatClock(5.5), '05:30');
  assert.equal(formatClock(19.75), '19:45');
  for (let i = 0; i < PHASES.length - 1; i++) assert.equal(PHASES[i].to, PHASES[i + 1].from);
});

check('weather is seeded, stable within a slot, and varies across days', () => {
  assert.equal(weatherForHour(99, 9).id, weatherForHour(99, 10).id);
  const seen = new Set();
  for (let seed = 1; seed < 40; seed++) seen.add(weatherForHour(seed, 12).id);
  assert.ok(seen.size >= 3);
});

check('bite delay respects spot speed and bait; hook window shrinks with rarity', () => {
  const mean = (ctx) => {
    const rng = makeRng(5);
    let sum = 0;
    for (let i = 0; i < 400; i++) sum += biteDelaySeconds(rng, ctx);
    return sum / 400;
  };
  const dock = mean({ spot: 'dock', phase: 'golden', weather: 'clear', castQuality: 0.8, baitTier: 1 });
  const deep = mean({ spot: 'deep', phase: 'midday', weather: 'clear', castQuality: 0.4, baitTier: 0 });
  assert.ok(dock < deep * 0.6, `dock ${dock.toFixed(2)}s vs deep ${deep.toFixed(2)}s`);
  assert.ok(hookWindowSeconds(speciesById('ember-minnow')) > hookWindowSeconds(speciesById('starfall-trout')));
  assert.ok(hookWindowSeconds(speciesById('old-mother')) >= 0.45);
});

check('casting: power reaches farther, rings reward accuracy', () => {
  const soft = castLanding(0.6, 0.25, 0, []);
  const hard = castLanding(0.6, 1, 0, []);
  assert.ok(hard.landing > soft.landing);
  const betterRod = castLanding(0.6, 1, 3, []);
  assert.ok(betterRod.landing >= hard.landing);
  const inRing = castLanding(0.6, 0.8, 1, [castLanding(0.6, 0.8, 1, []).landing]);
  assert.ok(inRing.quality > 0.95);
  assert.ok(castLanding(0, 0, 0, []).landing >= 0.06);
  assert.ok(castLanding(1, 1, 3, []).landing <= 0.98);
});

// -------------------------------------------------------------------- fight
check('tension zones read slack / green / danger / snap', () => {
  assert.equal(tensionZone(5, 100), 'slack');
  assert.equal(tensionZone(50, 100), 'green');
  assert.equal(tensionZone(85, 100), 'danger');
  assert.equal(tensionZone(105, 100), 'snap');
  assert.equal(tensionZone(105, 140), 'danger', 'silverthread forgives more');
});

check('mashing the reel snaps the line; never reeling slips the hook', () => {
  const pike = speciesById('thicket-pike');
  const mash = startFight(pike, 4, 13);
  for (let i = 0; i < 60 * 30 && mash.status === 'fighting'; i++) stepFight(mash, true, 1 / 60, { rod: 0, line: 0 });
  assert.equal(mash.status, 'snapped');
  const idle = startFight(pike, 4, 13);
  for (let i = 0; i < 60 * 30 && idle.status === 'fighting'; i++) stepFight(idle, false, 1 / 60, { rod: 0, line: 0 });
  assert.equal(idle.status, 'slipped');
});

check('a reading bot lands most fish, legendaries are a real fight', () => {
  const rng = makeRng(1234);
  const landRate = (id, kg, gear) => {
    let landed = 0;
    const n = 120;
    for (let i = 0; i < n; i++) {
      if (simulateFight(rng, speciesById(id), kg, gear).status === 'landed') landed += 1;
    }
    return landed / n;
  };
  assert.ok(landRate('sunscale-perch', 0.9, { rod: 0, line: 0 }) > 0.9, 'perch are friendly');
  assert.ok(landRate('thicket-pike', 3.5, { rod: 0, line: 0 }) > 0.65, 'pike are fair');
  const motherStarter = landRate('old-mother', 15, { rod: 0, line: 0 });
  const motherGeared = landRate('old-mother', 15, { rod: 3, line: 2 });
  assert.ok(motherStarter < 0.85, `Old Mother on starter gear: ${motherStarter}`);
  assert.ok(motherGeared > motherStarter, 'gear changes the fight');
});

// ------------------------------------------------------------------ economy
check('shop: buying, refusing, selling, creel capacity', () => {
  const state = newAnglerState();
  assert.equal(buyItem(state, 'rod').ok, false, 'cannot afford a rod on 40c');
  state.coins = 500;
  assert.equal(buyItem(state, 'rod').ok, true);
  assert.equal(state.gear.rod, 1);
  assert.equal(state.coins, 360);
  assert.equal(buyItem(state, 'bait').ok, true);
  assert.equal(state.bait, 11);
  assert.equal(buyItem(state, 'lantern').ok, true);
  assert.equal(buyItem(state, 'lantern').ok, false, 'one lantern is enough');
  assert.equal(creelCapacity(state), 8);
  const rng = makeRng(3);
  const caught = rollCatch(rng, { spot: 'dock', phase: 'dawn', weather: 'clear', castQuality: 0.6 });
  const first = recordCatch(state, caught);
  assert.equal(first.isNew, true);
  assert.equal(recordCatch(state, caught).isNew, false);
  const sold = sellCreel(state);
  assert.equal(sold.count, 2);
  assert.equal(sold.value, caught.value * 2);
  assert.equal(state.creel.length, 0);
});

check('day summary and grades honour the goal', () => {
  const mk = (value, rarity = 0, id = 'ember-minnow') => ({
    speciesId: id, name: id, rarity, weightKg: 1, lengthCm: 30, value, trophy: false,
  });
  const rich = summariseDay([mk(300), mk(260, 4, 'aurora-char')]);
  assert.equal(rich.value, 560);
  assert.equal(rich.goalMet, true);
  assert.equal(rich.grade, 'S');
  assert.equal(summariseDay([]).grade, 'D');
  assert.equal(gradeForDay(DAY_GOAL_COINS, 4, false), 'S');
  assert.equal(gradeForDay(200, 8, false), 'B');
});

// ------------------------------------------------------------- balance (bot)
check('bot days are sane: catches land, goal is reachable but not free', () => {
  let totalLanded = 0;
  let totalValue = 0;
  let goalDays = 0;
  const days = 24;
  for (let seed = 1; seed <= days; seed++) {
    const day = simulateDay(seed * 977);
    assert.ok(day.casts > 30, 'a day holds many casts');
    assert.ok(day.landed > 8, `seed ${seed} landed ${day.landed}`);
    assert.ok(day.landed <= day.hooked);
    totalLanded += day.landed;
    totalValue += day.summary.value;
    if (day.summary.goalMet) goalDays += 1;
  }
  const meanValue = totalValue / days;
  console.log(`   bot: ${(totalLanded / days).toFixed(1)} fish/day, mean worth ${meanValue.toFixed(0)}c, goal met ${goalDays}/${days} days`);
  assert.ok(meanValue > 220 && meanValue < 1400, `mean day worth ${meanValue.toFixed(0)}c`);
  assert.ok(goalDays > 0 && goalDays < days, 'goal sometimes met, never automatic');
});

check('better gear earns more over the same seeded days', () => {
  const mean = (gear) => {
    let sum = 0;
    for (let seed = 1; seed <= 16; seed++) sum += simulateDay(seed * 331, gear).summary.value;
    return sum / 16;
  };
  const starter = mean(undefined);
  const geared = mean({ rod: 2, line: 1, lure: 2, lantern: true });
  console.log(`   starter ${starter.toFixed(0)}c/day vs geared ${geared.toFixed(0)}c/day`);
  assert.ok(geared > starter * 1.08, 'upgrades mechanically matter');
});

console.log(`\n${passed} checks passed — Stillwater rules hold.`);

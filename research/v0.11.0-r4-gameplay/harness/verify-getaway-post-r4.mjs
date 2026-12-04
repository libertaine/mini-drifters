// Post-R4 verification of calibrated Getaway police tuning and Showmanship medal targets.
// Uses the exact same driver battery as calibrate-getaway.mjs for apples-to-apples before/after comparison.
import { writeFileSync } from 'node:fs';
import { TUNING } from '../../../src/tuning.js';
import { createGame, startRun, tick } from '../../../src/game.js';
import { HANDLING_IDS, handlingById } from '../../../src/handling.js';
import { VEHICLE_IDS, vehicleById } from '../../../src/vehicles.js';
import { createUrbanChallenge } from '../../../src/getaway-urban.js';
import { getawayMedal } from '../../../src/getaway-records.js';
import { DEG, urbanGrip, urbanDrift, urbanBank, urbanEvasive, urbanStall, urbanDonut } from '../../../test/support/urban-drivers.mjs';

function safeEvasive(base, opts) {
  const ev = urbanEvasive(base, opts);
  return (game) => (game.challenge.pursuer ? ev(game) : base(game));
}

const footageDrivers = [
  { name: 'grip_conservative', kind: 'conservative', make: () => urbanGrip({ lateral: 8.5, cap: 24 }) },
  { name: 'grip_competent', kind: 'grip', make: () => urbanGrip({ lateral: 10.5 }) },
  { name: 'grip_fast', kind: 'grip', make: () => urbanGrip({ lateral: 12.2 }) },
  { name: 'grip_alley_smash', kind: 'grip', make: () => urbanGrip({ lateral: 11.5, narrowCost: 0.9, throughBarricades: true }) },
  { name: 'drift_cautious', kind: 'drift', make: () => urbanDrift({ lateral: 9.5, targetSlip: 26 * DEG, catchSlip: 36 * DEG, tapTime: 0.22, cooldown: 1.6 }) },
  { name: 'drift_moderate', kind: 'drift', make: () => urbanDrift({ lateral: 10.5, targetSlip: 30 * DEG, catchSlip: 42 * DEG, tapTime: 0.28, cooldown: 1.4 }) },
  { name: 'drift_deliberate', kind: 'drift', make: () => urbanDrift({ lateral: 11.5, targetSlip: 34 * DEG, catchSlip: 46 * DEG, tapTime: 0.34, cooldown: 1.1, throughBarricades: true }) },
  { name: 'drift_wide_clean', kind: 'drift', make: () => urbanDrift({ lateral: 10.0, targetSlip: 34 * DEG, catchSlip: 44 * DEG, tapTime: 0.32, cooldown: 1.1, narrowCost: 1.5, throughBarricades: true }) },
  { name: 'drift_high_grip', kind: 'drift', make: () => urbanDrift({ lateral: 13.0, targetSlip: 34 * DEG, catchSlip: 46 * DEG, tapTime: 0.42, cooldown: 0.95, throughBarricades: true }) },
  { name: 'drift_aggressive', kind: 'aggressive', make: () => urbanDrift({ lateral: 12.8, targetSlip: 38 * DEG, catchSlip: 50 * DEG, tapTime: 0.36, cooldown: 0.95, narrowCost: 1.0, throughBarricades: true }) },
  { name: 'drift_alley', kind: 'aggressive', make: () => urbanDrift({ lateral: 11.8, targetSlip: 34 * DEG, catchSlip: 45 * DEG, tapTime: 0.36, cooldown: 1.0, narrowCost: 0.85, throughBarricades: true }) },
  { name: 'bank_200', kind: 'drift', make: () => urbanBank(urbanDrift({ lateral: 10.5, targetSlip: 32 * DEG, catchSlip: 42 * DEG, tapTime: 0.30, cooldown: 1.2, throughBarricades: true }), urbanGrip({ lateral: 11.0, throughBarricades: true }), { bankAt: 200 }) },
  { name: 'bank_300', kind: 'drift', make: () => urbanBank(urbanDrift({ lateral: 11.5, targetSlip: 34 * DEG, catchSlip: 46 * DEG, tapTime: 0.34, cooldown: 1.1, throughBarricades: true }), urbanGrip({ lateral: 11.5, throughBarricades: true }), { bankAt: 300 }) },
  { name: 'bank_450', kind: 'aggressive', make: () => urbanBank(urbanDrift({ lateral: 12.5, targetSlip: 36 * DEG, catchSlip: 48 * DEG, tapTime: 0.38, cooldown: 1.0, throughBarricades: true }), urbanGrip({ lateral: 12.0, throughBarricades: true }), { bankAt: 450 }) },
  { name: 'bank_high_grip', kind: 'aggressive', make: () => urbanBank(urbanDrift({ lateral: 13.5, targetSlip: 35 * DEG, catchSlip: 47 * DEG, tapTime: 0.42, cooldown: 0.95, throughBarricades: true }), urbanGrip({ lateral: 12.5, throughBarricades: true }), { bankAt: 350 }) },
  { name: 'evasive_drift', kind: 'drift', make: () => safeEvasive(urbanDrift({ lateral: 11.5, targetSlip: 34 * DEG, catchSlip: 46 * DEG, tapTime: 0.34, cooldown: 1.1, throughBarricades: true })) },
  { name: 'evasive_grip', kind: 'grip', make: () => safeEvasive(urbanGrip({ lateral: 11.5, throughBarricades: true })) },
  { name: 'reckless_stall', kind: 'reckless', make: () => urbanStall(urbanGrip({ lateral: 10 }), { after: 150, seconds: 5 }) },
  { name: 'reckless_donut', kind: 'reckless', make: () => urbanDonut(urbanDrift({ lateral: 11 }), { after: 150, seconds: 8 }) },
];

const out = {};
for (const variant of ['downtown', 'industrial']) {
  const def = createUrbanChallenge({ variant });
  out[variant] = {};
  for (const vid of VEHICLE_IDS) {
    out[variant][vid] = {};
    for (const hid of HANDLING_IDS) {
      let escaped = 0, busted = 0, recklessBusted = 0;
      const medals = { gold: 0, silver: 0, bronze: 0 };
      let best = 0;
      for (const d of footageDrivers) {
        const game = createGame(undefined, { handling: handlingById(hid), vehicle: vehicleById(vid) });
        startRun(game, { mode: 'gymkhana', ghost: false, handling: handlingById(hid), vehicle: vehicleById(vid), challenge: def });
        const drv = d.make();
        const maxTicks = Math.round(160 / TUNING.simStep);
        for (let i = 0; i < maxTicks && game.state !== 'finished'; i += 1) tick(game, drv(game));
        if (d.kind === 'reckless') {
          if (game.challenge.reason === 'busted') recklessBusted += 1;
          continue;
        }
        if (game.challenge.phase === 'complete') {
          escaped += 1;
          const v = game.challenge.result.value;
          if (v > best) best = v;
          const m = getawayMedal(def, hid, v, vid);
          if (m) medals[m] += 1;
        } else {
          busted += 1;
        }
      }
      out[variant][vid][hid] = { nonReckless: 17, escaped, busted, escapePct: Number((escaped / 17 * 100).toFixed(1)), recklessBusted, bestShowmanship: best, medals };
    }
  }
}
writeFileSync(new URL('../results/getaway-post-r4.json', import.meta.url), `${JSON.stringify(out, null, 2)}\n`);
for (const city of ['downtown', 'industrial']) {
  console.log(`=== POST-R4 ${city.toUpperCase()} ===`);
  for (const vid of VEHICLE_IDS) {
    for (const hid of HANDLING_IDS) {
      console.log(`  ${vid}/${hid}: ${JSON.stringify(out[city][vid][hid])}`);
    }
  }
}

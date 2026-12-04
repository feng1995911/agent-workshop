// 按角色统计走路和干活的时间
import { readFileSync } from 'node:fs';
import { createSim } from '../src/sim.mjs';
const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
const params = JSON.parse(process.argv[3] || '{}');
const sim = createSim({ seed: +(process.argv[2] || 3), content, auto: true, firstAuto: 1, params }); const { S } = sim;
const W = {}, K = {}, IDLEW = {};
for (let i = 0; i < 6000; i++) {
  sim.step(0.1);
  for (const a of S.actors) if (a.model && a.role !== 'mika') {
    const r = a.role;
    if (a.moving) { W[r] = (W[r] || 0) + 0.1; if (!a.busy) IDLEW[r] = (IDLEW[r] || 0) + 0.1; }
    else if (a.act && !a.stuck && !a.down) K[r] = (K[r] || 0) + 0.1;
  }
}
let tw = 0, tk = 0;
for (const r of Object.keys({ ...W, ...K })) { tw += W[r] || 0; tk += K[r] || 0; console.log(r.padEnd(14), 'walk', (W[r] || 0).toFixed(0).padStart(5), '(idle', (IDLEW[r] || 0).toFixed(0).padStart(4) + ')', 'work', (K[r] || 0).toFixed(0).padStart(5), 'ratio', ((W[r] || 0) / ((W[r] || 0) + (K[r] || 0))).toFixed(2)); }
console.log('TOTAL ratio', (tw / (tw + tk)).toFixed(2), 'busyWalk ratio', (S.walkBusyT / (S.walkBusyT + S.workT)).toFixed(2), 'humanBusy', (S.humanBusyT / S.humanOnT).toFixed(2), 'qAvg', (S.qLenT / S.t).toFixed(2), 'done', S.doneCount, JSON.stringify(sim.stats()));

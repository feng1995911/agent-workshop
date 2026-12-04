// T30 口径：人的每次决定里打回的比例（按规模、按努力程度）
import { readFileSync } from 'node:fs';
import { createSim } from '../src/sim.mjs';
const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
for (const st of ['normal', 'hard', 'grind']) {
  const c = { M: [0, 0], L: [0, 0] };
  for (const seed of [1, 2, 3]) {
    const sim = createSim({ seed, content, auto: true, firstAuto: 1, effort: st }); sim.step(900);
    for (const e of sim.S.log) if (e.k === 'decide' && (e.size === 'M' || e.size === 'L') && ['approve', 'reject', 'accept', 'revise'].includes(e.ch)) { c[e.size][1]++; if (e.ch === 'reject' || e.ch === 'revise') c[e.size][0]++; }
  }
  console.log(st, 'M', (c.M[0] / c.M[1]).toFixed(3), `(${c.M[1]})`, 'L', (c.L[0] / c.L[1]).toFixed(3), `(${c.L[1]})`);
}

// 三档对比：种子合起来的质量、产出、打回比例。node tools/effort-agg.mjs 1,2,3,4,5,6 [参数 JSON]
import { readFileSync } from 'node:fs';
import { createSim } from '../src/sim.mjs';
const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
const seeds = (process.argv[2] || '1,2,3,4,5,6').split(',').map(Number), params = JSON.parse(process.argv[3] || '{}');
for (const ef of ['normal', 'hard', 'grind']) {
  let done = 0, big = 0, ok = 0, dec = 0, rej = 0;
  for (const seed of seeds) { const sim = createSim({ seed, content, auto: true, firstAuto: 1, effort: ef, params }); sim.step(+process.env.SEC || 900); for (const t of sim.S.tickets) if (t.status === 'done') { done++; if (t.size !== 'S') { big++; if (!t.flawed) ok++; } } for (const d of sim.S.decisions) { dec++; if (d.rej) rej++; } }
  console.log(ef, '产出', done, '中大单', big, '质量', (ok / big * 100).toFixed(1) + '%', '打回', (rej / dec * 100).toFixed(1) + '%');
}

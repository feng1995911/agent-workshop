// T25 口径：不卡住、不打回时各单占工位多久，超时的拆开看
import { readFileSync } from 'node:fs';
import { createSim } from '../src/sim.mjs';
const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
const lim = { S: 20, M: 45, L: 75 };
for (const seed of (process.argv[2] || '71,72,73').split(',').map(Number)) {
  const sim = createSim({ seed, content, auto: true, firstAuto: 1, params: { quotaCh: { claude: 1e12, codex: 1e12, gemini: 1e12 }, stuckP: 0, failP: { S: 0, M: 0, L: 0 }, bounceP: { S: 0, M: 0, L: 0 } } }); const S = sim.S;
  for (let i = 0; i < 6; i++) sim.spawn(['S', 'M', 'L'][i % 3]);
  sim.step(700);
  const occ = { S: [], M: [], L: [] };
  for (const a of S.log.filter(e => e.k === 'inSlot')) {
    const t = S.tickets.find(x => x.id === a.id), b = S.log.find(e => e.k === 'free' && e.id === a.id && e.t >= a.t); if (!b) continue;
    occ[t.size].push(b.t - a.t);
    if (b.t - a.t > lim[t.size]) console.log(`  seed ${seed} #${t.id}${t.size} ${(b.t - a.t).toFixed(1)}s`, S.log.filter(e => e.id === t.id && e.t >= a.t && e.t <= b.t && ['build', 'review', 'reviewPass', 'clone', 'gm', 'envReq', 'testStart', 'tested', 'proofread', 'free'].includes(e.k)).map(e => `${e.k}@${(e.t - a.t).toFixed(1)}`).join(' '));
  }
  console.log('seed', seed, Object.entries(occ).map(([k, v]) => `${k} n=${v.length} avg=${(v.reduce((x, y) => x + y, 0) / v.length).toFixed(1)} max=${Math.max(...v).toFixed(1)}`).join(' | '));
}

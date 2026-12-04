// 诊断：默认自动来单下各规模占工位时间、排队长度
import { readFileSync } from 'node:fs';
import { createSim } from '../src/sim.mjs';
const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
const params = JSON.parse(process.argv[3] || '{}');
const sim = createSim({ seed: +(process.argv[2] || 41), content, auto: true, firstAuto: 1, params }); const { S } = sim;
const q = []; for (let s = 0; s < 900; s++) { sim.step(1); q.push(S.queue.length); }
const occ = { S: [], M: [], L: [] };
for (const a of S.log.filter(e => e.k === 'inSlot')) { const b = S.log.find(e => e.k === 'free' && e.id === a.id && e.t >= a.t); if (b) occ[S.tickets.find(t => t.id === a.id).size].push(b.t - a.t); }
const st = a => a.length ? `n=${a.length} avg=${(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1)} max=${Math.max(...a).toFixed(1)}` : 'n=0';
for (const z of 'SML') console.log(z, st(occ[z]));
const avg = a => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
console.log('queue avg 0-300/300-600/600-900', avg(q.slice(0, 300)), avg(q.slice(300, 600)), avg(q.slice(600)), 'qS', S.qS.length, 'qML', S.qML.length, 'spawned', S.tickets.length, 'done', S.doneCount);
const stuck = S.log.filter(e => e.k === 'stuck').length; console.log('stuck events', stuck);
// 超时的单拆开看
const lim = { S: +(process.env.LS || 20), M: 45, L: 75 };
for (const a of S.log.filter(e => e.k === 'inSlot')) {
  const t = S.tickets.find(x => x.id === a.id), b = S.log.find(e => e.k === 'free' && e.id === a.id && e.t >= a.t);
  if (!b || b.t - a.t <= lim[t.size]) continue;
  const ev = S.log.filter(e => e.id === a.id && e.t >= a.t && e.t <= b.t && ['build', 'review', 'reviewPass', 'clone', 'gm', 'envReq', 'testStart', 'tested', 'bounce', 'free'].includes(e.k)).map(e => `${e.k}@${(e.t - a.t).toFixed(1)}`);
  console.log(`#${t.id}${t.size} ${(b.t - a.t).toFixed(1)}s`, ev.join(' '));
}

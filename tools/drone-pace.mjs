// 无人机送单对节奏的影响：同一批种子，不给 P.drone 和给 P.drone 各跑 8 周（自动来单），并排报四个数。
// node tools/drone-pace.mjs [周数]
import { readFileSync } from 'node:fs';
import { createSim } from '../src/sim.mjs';
import { DRONE, PARAMS } from '../src/params.mjs';
const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
const weeks = +(process.argv[2] || 8), SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const WD = ['周一', '周二', '周三', '周四', '周五'];

function run(seed, drone) {
  const sim = createSim({ seed, content, auto: true, firstAuto: 4, ...(drone ? { params: { drone: DRONE } } : {}) }), S = sim.S;
  sim.spawn('S', 0); sim.spawn('M', 2);
  const sec = weeks * PARAMS.day * 5;
  let flights = 0, droneN = 0, durSum = 0, last = new WeakSet();
  for (let i = 0; i < sec / 0.1; i++) {
    sim.step(0.1);
    for (const o of [...S.tickets, ...S.bundles, ...S.reqs]) if (o.fly && !last.has(o.fly)) { last.add(o.fly); flights++; durSum += o.fly.dur; if (o.fly.drone) droneN++; }
  }
  const masterDays = S.log.filter(e => e.k === 'master').map(e => Math.floor(e.t / PARAMS.day + 1e-9) % 5);
  return {
    perWeek: S.doneCount / weeks,
    masterDays,
    busy: S.humanBusyT / S.humanOnT,
    stuck: S.log.filter(e => e.k === 'stuck').length,
    flights, droneN, avgDur: durSum / flights,
  };
}
const rows = [];
for (const seed of SEEDS) rows.push([seed, run(seed, false), run(seed, true)]);
const avg = (k, i) => rows.reduce((s, r) => s + r[i][k], 0) / rows.length;
const days = i => { const c = [0, 0, 0, 0, 0]; rows.forEach(r => r[i].masterDays.forEach(d => c[d]++)); return c.map((n, d) => n ? WD[d] + ' ' + n : '').filter(Boolean).join('、'); };
console.log(`每个种子跑 ${weeks} 周（${weeks * PARAMS.day * 5} 秒），种子 ${SEEDS.join(' ')}`);
console.log('种子 | 每周做完（无/有） | 用户有事做占比 | 卡住次数 | 进主干的批 | 无人机送的趟数/全部飞行');
for (const [seed, a, b] of rows) console.log(`${seed} | ${a.perWeek.toFixed(1)} / ${b.perWeek.toFixed(1)} | ${(a.busy * 100).toFixed(1)}% / ${(b.busy * 100).toFixed(1)}% | ${a.stuck} / ${b.stuck} | ${a.masterDays.length} / ${b.masterDays.length} | ${b.droneN}/${b.flights}`);
console.log(`平均 | ${avg('perWeek', 1).toFixed(2)} / ${avg('perWeek', 2).toFixed(2)} | ${(avg('busy', 1) * 100).toFixed(1)}% / ${(avg('busy', 2) * 100).toFixed(1)}% | ${avg('stuck', 1).toFixed(1)} / ${avg('stuck', 2).toFixed(1)}`);
console.log(`平均每趟飞行 ${avg('avgDur', 1).toFixed(2)} 秒 / ${avg('avgDur', 2).toFixed(2)} 秒`);
console.log('进主干落在：不给 ' + days(1) + '；给 ' + days(2));

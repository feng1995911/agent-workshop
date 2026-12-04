// 节奏指标（放着不点、人在班、努力程度普通）：每周做完的单数、进主干落在周几、用户有事做的时间占比、卡住次数。
//   node tools/pace.mjs [秒数=1500] [种子=1,2,3,4,5,6]       SIM=路径 换一份 sim.mjs（量改动前的基线用）
// 一天 30 秒、一周 150 秒；默认跑 10 周。日志的 t 是模拟秒；进主干那一刻的星期由 t 算。
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { createSim } = await import(process.env.SIM ? pathToFileURL(process.env.SIM).href : '../src/sim.mjs');
const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
const sec = +(process.argv[2] || 1500), seeds = (process.argv[3] || '1,2,3,4,5,6').split(',').map(Number);
const DAYS = ['周一', '周二', '周三', '周四', '周五'];
let done = 0, weeks = 0, busy = 0, on = 0, stuck = 0, min = 0; const wd = [0, 0, 0, 0, 0], per = [];
for (const seed of seeds) {
  const sim = createSim({ seed, content, auto: true, firstAuto: 1 }), S = sim.S;
  for (let i = 0; i < sec * 10; i++) sim.step(0.1);
  const day = S.P ? S.P.day : 30;
  done += S.doneCount; weeks += S.t / (day * 5); per.push(S.doneCount / (S.t / (day * 5))); busy += S.humanBusyT; on += S.humanOnT || 0; min += S.t / 60;
  stuck += S.log.filter(e => e.k === 'stuck').length;
  for (const e of S.log.filter(e => e.k === 'master')) wd[Math.floor(e.t / day + 1e-9) % 5]++;
}
const m = wd.reduce((s, v) => s + v, 0);
console.log(`${seeds.length} 个种子 × ${sec} 秒（${(weeks / seeds.length).toFixed(1)} 周）`);
const mu = per.reduce((a, b) => a + b, 0) / per.length, sd = Math.sqrt(per.reduce((a, b) => a + (b - mu) ** 2, 0) / Math.max(1, per.length - 1));
console.log('每周做完', (done / weeks).toFixed(2), '张（各种子之间的标准差', sd.toFixed(2), '，均值的标准误', (sd / Math.sqrt(per.length)).toFixed(2) + '）');
console.log('进主干', m, '批：' + DAYS.map((d, i) => `${d} ${wd[i]}`).join('、'));
console.log('用户有事做', (busy / on * 100).toFixed(1) + '%');
console.log('卡住', stuck, '次，每分钟', (stuck / min).toFixed(3));

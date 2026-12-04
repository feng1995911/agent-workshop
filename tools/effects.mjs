// 「要达到的效果」实测：放着不点、人在班、努力程度普通。node tools/effects.mjs [秒数=900] [种子=1,2,3,4,5,6] [参数 JSON]
// 环境变量 EFFORT=1 另跑三档对比；SIM=路径 换一份 sim.mjs（量上一轮的基线用）
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { createSim } = await import(process.env.SIM ? pathToFileURL(process.env.SIM).href : '../src/sim.mjs');
const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
const sec = +(process.argv[2] || 900), seeds = (process.argv[3] || '1,2,3,4,5,6').split(',').map(Number), params = JSON.parse(process.argv[4] || '{}');
const pct = x => (x * 100).toFixed(1) + '%', avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const rows = [], gaps = { claude: [], codex: [], gemini: [] }, waits = [];
let wtFull = 0, wtMid = 0, selfWake = 0, wakes = 0, maxStuck = 0, stuckT = 0, totT = 0, stuckN = 0, Lall = 0, Lexp = 0, weeks = 0, masters = 0, mrBad = 0, wtN = 0, same = 0, claims = 0;
for (const seed of seeds) {
  const sim = createSim({ seed, content, auto: true, firstAuto: 1, params }); const { S } = sim;
  for (let i = 0; i < sec * 2; i++) { sim.step(0.5); const n = S.actors.filter(a => a.stuck).length; maxStuck = Math.max(maxStuck, n); if (n) stuckT += 0.5; totT += 0.5; }
  const empties = {};
  for (const e of S.log.filter(e => e.k === 'quotaEmpty')) (empties[e.ch] = empties[e.ch] || []).push(e.t);
  for (const ch in gaps) { const ts = empties[ch] || []; let prev = 0; for (const t of ts) { gaps[ch].push(t - prev); prev = t + 45; } }
  const st = S.log.filter(e => e.k === 'stuck'); stuckN += st.length;
  for (const s of st) { const w = S.log.find(x => x.k === 'wake' && x.a === s.a && x.t >= s.t); if (w) { waits.push(w.t - s.t); wakes++; if (w.by === 'self') selfWake++; } }
  const Ls = S.tickets.filter(t => t.size === 'L' && S.log.some(e => e.k === 'planStart' && e.id === t.id)); Lall += Ls.length; Lexp += Ls.filter(t => t.expert).length;
  weeks += S.t / ((S.P.day || 15) * 5); masters += S.master;
  for (const e of S.log.filter(e => e.k === 'openMR')) if (e.weekday !== 3) mrBad++;
  wtN += S.log.filter(e => e.k === 'wtStart').length; wtFull += S.log.filter(e => e.k === 'wtDone').length; wtMid += S.log.filter(e => e.k === 'wtMove').length;
  const cl = S.log.filter(e => e.k === 'claim'); claims += cl.length; same += cl.filter(e => e.same).length;
  rows.push({ seed, human: S.humanBusyT / S.humanOnT, q: S.qLenT / S.t, walk: S.walkBusyT / (S.walkBusyT + S.workT), master: S.master, Opus: S.tokens.opus });
}
for (const r of rows) console.log(r.seed, '人有事做', pct(r.human), '排队', r.q.toFixed(2), '在路上', pct(r.walk), '进主干', r.master);
console.log('平均：人有事做', pct(avg(rows.map(r => r.human))), '排队', avg(rows.map(r => r.q)).toFixed(2), '在路上', pct(avg(rows.map(r => r.walk))));
const w = waits.slice().sort((a, b) => a - b);
console.log('卡住', stuckN, '次，每分钟', (stuckN / (totT / 60)).toFixed(2), '；到叫醒平均', avg(waits).toFixed(2), '秒，95 分位', (w[Math.floor(w.length * 0.95)] || 0).toFixed(2), '秒；自己醒', selfWake, '；同时最多', maxStuck, '；有人卡着的时间', pct(stuckT / totT));
console.log('周四：合并请求不在周四发的', mrBad, '；进主干', masters, '批 / ', weeks.toFixed(1), '周');
console.log('专家：L 单', Lall, '张，评过', Lexp, '张', pct(Lexp / Lall));
console.log('工作树开工', wtN, '次（写完再等', wtFull, '，写到一半进工位', wtMid, '）；占工位时分支对上', same, '/', claims);
for (const ch in gaps) { const g = gaps[ch]; console.log(ch, '多久见底一次（分）', g.length ? `min ${(Math.min(...g) / 60).toFixed(1)} avg ${(avg(g) / 60).toFixed(1)} max ${(Math.max(...g) / 60).toFixed(1)} n=${g.length}` : '没见底'); }
if (process.env.EFFORT) {
  for (const ef of ['normal', 'hard', 'grind']) {
    let done = 0, big = 0, ok = 0, dec = 0, rej = 0;
    for (const seed of seeds) { const sim = createSim({ seed, content, auto: true, firstAuto: 1, effort: ef, params }); sim.step(900); for (const t of sim.S.tickets) if (t.status === 'done') { done++; if (t.size !== 'S') { big++; if (!t.flawed) ok++; } } for (const d of sim.S.decisions) { dec++; if (d.rej) rej++; } }
    console.log(ef, '产出', done, '质量', pct(ok / big), '打回比例', pct(rej / dec));
  }
}

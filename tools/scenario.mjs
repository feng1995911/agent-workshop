// 复现验收场景：A 连点 20 张（8S 8M 4L）跑到 334 秒；B 只开自动来单跑 180 秒
import { readFileSync } from 'node:fs';
import { createSim } from '../src/sim.mjs';
const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
for (const seed of [1, 2, 3]) {
  const a = createSim({ seed, content, auto: true, firstAuto: 4 }); const S = a.S;
  a.spawn('S', 0); a.spawn('M', 2);
  ['S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'M', 'M', 'M', 'M', 'M', 'M', 'M', 'M', 'L', 'L', 'L', 'L'].forEach(z => a.spawn(z));
  const trayIn = { confirm: 0, review: 0, merge: 0, env: 0 }; let maxWait = 0;
  for (let t = 0; t < 3340; t++) { a.step(0.1); }
  for (const e of S.log) { if (e.k === 'tray') trayIn[e.tray]++; if (e.k === 'dequeue') maxWait = Math.max(maxWait, e.wait); }
  for (const t of S.queue) maxWait = Math.max(maxWait, S.t - t.qAt);
  const done = z => S.tickets.filter(t => t.size === z && t.status === 'done').length;
  console.log(`A seed${seed} t=${S.t.toFixed(0)} done S/M/L=${done('S')}/${done('M')}/${done('L')} queue=${S.queue.length} maxWait=${maxWait.toFixed(0)} trayIn=${JSON.stringify(trayIn)}`);
  const b = createSim({ seed, content, auto: true, firstAuto: 4 }); b.spawn('S', 0); b.spawn('M', 2);
  const mood = {}; let qmax = 0;
  for (let t = 0; t < 1800; t++) { b.step(0.1); const n = Object.values(b.S.trays).reduce((s, v) => s + v.length, 0); const m = n >= 9 ? 'fried' : n >= 5 ? 'swamped' : n >= 2 ? 'busy' : 'calm'; mood[m] = (mood[m] || 0) + 1; qmax = Math.max(qmax, b.S.queue.length); }
  const slots = b.S.slots.map(t => t ? t.size : '-').join('');
  const bt = {}; for (const e of b.S.log) if (e.k === 'tray') bt[e.tray] = (bt[e.tray] || 0) + 1;
  console.log(`B seed${seed} queue=${b.S.queue.length} qmax=${qmax} slots=${slots} trayIn=${JSON.stringify(bt)} mood=${JSON.stringify(mood)}`);
}

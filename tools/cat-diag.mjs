// T43 诊断：某张单在托盘里等满 30 秒前后猫在干什么
import { readFileSync } from 'node:fs';
import { createSim } from '../src/sim.mjs';
const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
const [seed, id, t0] = process.argv.slice(2).map(Number);
const sim = createSim({ seed, content, auto: true, firstAuto: 1, params: { quotaCh: { claude: 4e6, codex: 12.5e6, gemini: 3.6e6 } } }); const { S, A } = sim;
for (let i = 0; i < 6000; i++) { sim.step(0.1); if (S.t > t0 - 5 && S.t < t0 + 25 && i % 10 === 0) console.log(S.t.toFixed(1), 'cat', A.cat.x.toFixed(1), A.cat.y.toFixed(1), A.cat.act, 'path', A.cat.path.length, 'human', S.humanOn); }
console.log(S.log.filter(e => (e.id === id && ['tray', 'decide'].includes(e.k)) || e.k === 'meow' && Math.abs(e.t - t0) < 40 || e.k === 'catGo' && Math.abs(e.t - t0) < 40).map(e => JSON.stringify(e)).join('\n'));

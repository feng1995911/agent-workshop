import { readFileSync } from 'node:fs';
import { createSim } from '../src/sim.mjs';
const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
const sim = createSim({ seed: 101, content, auto: true, firstAuto: 1, params: { quotaCh: { claude: 4e6, codex: 12.5e6, gemini: 3.6e6 } } }); const { S, A } = sim;
for (let i = 0; i < 6000; i++) { sim.step(0.1); if (S.t > 488 && S.t < 515 && i % 10 === 0) console.log(S.t.toFixed(0), 'cat', A.cat.x.toFixed(1), A.cat.y.toFixed(1), A.cat.act, 'human', A.human.x.toFixed(1), A.human.y.toFixed(1), A.human.seated, A.human.act, 'on', S.humanOn); }
console.log(S.log.filter(e => (e.k === 'meow' || e.k === 'catGo' || e.k === 'quotaEmpty') && e.t > 470 && e.t < 520).map(e => JSON.stringify(e)).join('\n'));

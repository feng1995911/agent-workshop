// 狗进人的工位诊断
import { readFileSync } from 'node:fs';
import { createSim } from '../src/sim.mjs';
import { L } from '../src/layout.mjs';
const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
const pen = L.human.pen, inPen = a => a.x > pen.x0 && a.x < pen.x1 && a.y > pen.y0 && a.y < pen.y1;
const sim = createSim({ seed: +(process.argv[2] || 101), content, auto: true, firstAuto: 1, params: { quotaCh: { claude: 4e6, codex: 12.5e6, gemini: 3.6e6 } } });
for (let i = 0; i < 6000; i++) { sim.step(0.1); const d = sim.A.dog; if (inPen(d)) { console.log(sim.S.t.toFixed(1), d.x.toFixed(2), d.y.toFixed(2), JSON.stringify(d.path), sim.S.actors.filter(a => a.stuck).map(a => a.id + '@' + a.x.toFixed(1) + ',' + a.y.toFixed(1)).join(' ')); break; } }

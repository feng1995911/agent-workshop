import { readFileSync } from 'node:fs';
import { createSim } from '../src/sim.mjs';
const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
const sim = createSim({ seed: 19, content, params: { stuckP: 0 } }); const { S } = sim;
for (let i = 0; i < 4; i++) sim.spawn('S', i % 3);
let off = false;
for (let i = 0; i < 4000; i++) { sim.step(0.1); if (!off && S.trays.merge.length === 1) { sim.setHuman(false); off = true; console.log('off at', S.t.toFixed(1)); } }
console.log('merge tray', S.trays.merge.length, 'master', S.master, 'shelf', S.shelf);
sim.setHuman(true); console.log('decide', sim.decide(S.trays.merge[0], 'mergeBtn'));
for (let i = 0; i < 600; i++) sim.step(0.1);
console.log('master', S.master, 'shelf', S.shelf, S.bundle && S.bundle.id);
console.log(S.log.filter(e => ['openMR','aiStart','aiRound','aiFix','summarize','tray','decide','master','sendBack','day'].includes(e.k) && (e.k!=='day'||e.weekday===3)).map(e => e.t.toFixed(1)+' '+JSON.stringify(e)).join('\n'));

// T21 诊断：各种子 600 秒里大单来了几张、走到哪
import { readFileSync } from 'node:fs';
import { createSim } from '../src/sim.mjs';
const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
for (const seed of (process.argv[2] || '31,32,33').split(',').map(Number)) {
  const sim = createSim({ seed, content, auto: true, firstAuto: 1 }); sim.step(600);
  const { S } = sim, by = z => S.tickets.filter(t => t.size === z);
  console.log(seed, ['S', 'M', 'L'].map(z => `${z} ${by(z).filter(t => t.status === 'done').length}/${by(z).length}`).join(' '), 'L:', by('L').map(t => `#${t.id}@${t.t0.toFixed(0)}:${t.status}`).join(' '));
}

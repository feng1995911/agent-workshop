// 诊断：休息角同一时刻最多几个人（本体，到了以后停着的；分身到门口就收起来，不算）。node tools/lounge-load.mjs [秒数=900] [种子=41,7,99,1,2,3]
import { readFileSync } from 'node:fs';
import { createSim } from '../src/sim.mjs';
const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
const DUR = +(process.argv[2] || 900), SEEDS = (process.argv[3] || '41,7,99,1,2,3').split(',').map(Number);
const LOADS = [['默认', {}, 'normal'], ['来单快一倍', { pace: { base: 4, per: 1.5, over: 3, max: 30, pauseAt: 20, resumeAt: 16, jitter: 0.15 } }, 'normal'], ['快一倍且卷', { pace: { base: 4, per: 1.5, over: 3, max: 30, pauseAt: 20, resumeAt: 16, jitter: 0.15 } }, 'grind']];
for (const [label, params, effort] of LOADS) {
  const hist = {}; let max = 0, ex = '', who = {};
  for (const seed of SEEDS) {
    const sim = createSim({ seed, content, auto: true, firstAuto: 1, params, effort }), S = sim.S;
    for (let i = 0; i < DUR * 10; i++) {
      sim.step(0.1);
      const at = S.actors.filter(a => a.atLounge || a.toLounge);
      const n = at.length; hist[n] = (hist[n] || 0) + 1;
      for (const a of at) who[a.base || a.role] = (who[a.base || a.role] || 0) + 1;
      if (n > max) { max = n; ex = `种子${seed} ${S.t.toFixed(0)}s：` + at.map(a => a.id + (a.toLounge ? '(路上)' : '')).join('、'); }
    }
  }
  const tot = Object.values(hist).reduce((s, v) => s + v, 0);
  console.log(label, '最多', max, ex);
  console.log('  人数分布', Object.entries(hist).map(([k, v]) => k + ':' + v).join(' '));
  console.log('  谁来得多', Object.entries(who).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ':' + (v / 10).toFixed(0) + 's').join(' '));
}

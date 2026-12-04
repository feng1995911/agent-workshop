// 模拟轨迹指纹：同一个种子跑一段，逐帧把单子、包裹、申请条的位置和状态、每个小人的位置揉成一个哈希。
// 测试 T60 用它确认「不给无人机参数时，模拟和加无人机之前一模一样」。node tools/golden.mjs 打印当前的指纹。
import { readFileSync } from 'node:fs';
import { createSim } from '../src/sim.mjs';
const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));

export function digest(seed, sec, params) {
  const sim = createSim({ seed, content, auto: true, firstAuto: 2, ...(params ? { params } : {}) }), S = sim.S;
  let h = 0x811c9dc5;
  const mix = s => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } };
  const f = v => (Math.round(v * 1e6) / 1e6).toString();
  for (let i = 0; i < Math.round(sec / 0.1); i++) {
    sim.step(0.1);
    for (const o of [...S.tickets, ...S.bundles, ...S.reqs]) mix(`${o.id}|${f(o.x)}|${f(o.y)}|${f(o.z)}|${o.loc.k}|${o.status ?? ''}|${o.fly ? f(o.fly.dur) + ',' + f(o.fly.h) : '-'};`);
    for (const a of S.actors) mix(`${a.id}|${f(a.x)}|${f(a.y)}|${a.act ?? ''};`);
    mix(`#${S.log.length}|${S.doneCount}|${S.master}`);
  }
  return h.toString(16).padStart(8, '0');
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('golden.mjs')) {
  for (const seed of [7, 11]) console.log(seed, digest(seed, 900));
}

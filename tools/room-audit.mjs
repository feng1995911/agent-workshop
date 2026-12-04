// 诊断：各房间里谁停在哪、干什么、停多久、最多几个人挤在一处、名牌叠不叠（给铺开下一批房间之前定摆法用，只读模拟）
//   node tools/room-audit.mjs [秒数=900] [种子,种子…=41,7,99]
// 跑三种负载（默认自动来单；来单快一倍；来单快一倍且用户「卷」），每 0.1 秒采样一次。
// 停：两次采样之间没动（a.moving 为假）。一个停点 = 一个人在同一处（0.15 格内）连续停着的一段。
// 挤：同一间房里停着的人，彼此间距 < 1.15 格（STYLE 7.1 第 5 条）连成一团，记最大的团有几个人。
// 名牌：用页面的 tagItems / layoutTags，在全景（一格 30 像素）和特写（一格 70 像素）下排一次，记被挤开、要拉细线的名牌数。
import { readFileSync } from 'node:fs';
import { createSim } from '../src/sim.mjs';
import { ROOMS, roomAt } from '../src/layout.mjs';
import { tagItems, layoutTags, tagName } from '../src/tags.mjs';
import { YS, ZS } from '../src/camera.mjs';

const content = JSON.parse(readFileSync(new URL('../src/content.zh.json', import.meta.url), 'utf8'));
const DUR = +(process.argv[2] || 900), SEEDS = (process.argv[3] || '41,7,99').split(',').map(Number), DT = 0.1;
const WANT = ['plan', 'data', 'queue', 'lab', 'review', 'dock', 'master', 'archive', 'receipt', 'gate', 'lounge'];
const LOADS = [['默认', {}, 'normal'], ['来单快一倍', { pace: { base: 4, per: 1.5, over: 3, max: 30, pauseAt: 20, resumeAt: 16, jitter: 0.15 } }, 'normal'], ['快一倍且卷', { pace: { base: 4, per: 1.5, over: 3, max: 30, pauseAt: 20, resumeAt: 16, jitter: 0.15 } }, 'grind']];
const R = Object.fromEntries(WANT.map(id => [id, { pts: new Map(), maxStill: 0, maxAll: 0, maxClump: 0, clumpEx: '', tagLead30: 0, tagLead70: 0, tagEx: '', samples: 0 }]));
const name = a => tagName(a, content.roles, content.ui);
const key = (x, y) => x.toFixed(1) + ',' + y.toFixed(1);
const proj = k => (x, y, z = 0) => [x * k, (y * YS - z * ZS) * k];

for (const [label, params, effort] of LOADS) for (const seed of SEEDS) {
  const sim = createSim({ seed, content, auto: true, firstAuto: 1, params, effort }), S = sim.S;
  const open = new Map();                                                    // 演员 id → 正在停的一段 {room, x, y, t0, acts:Set}
  const close = (a, o) => {
    const d = S.t - o.t0; if (d < 0.25) return;
    const r = R[o.room], k = key(o.x, o.y), p = r.pts.get(k) || r.pts.set(k, { x: o.x, y: o.y, roles: new Map(), acts: new Map(), n: 0, tot: 0, max: 0 }).get(k);
    const rn = a.base || a.role; p.roles.set(rn, (p.roles.get(rn) || 0) + 1);
    for (const ac of o.acts) p.acts.set(ac, (p.acts.get(ac) || 0) + 1);
    p.n++; p.tot += d; p.max = Math.max(p.max, d);
  };
  for (let i = 0; i < DUR / DT; i++) {
    sim.step(DT);
    const by = Object.fromEntries(WANT.map(id => [id, { still: [], all: [] }]));
    for (const a of S.actors) {
      if (a.decor || (a.role === 'human' && !S.humanOn)) continue;
      const rm = roomAt(a.x, a.y), id = rm && by[rm.id] ? rm.id : null, o = open.get(a.id);
      const still = !a.moving;
      if (o && (!still || id !== o.room || Math.hypot(a.x - o.x, a.y - o.y) > 0.15)) { close(a, o); open.delete(a.id); }
      if (!id) continue;
      by[id].all.push(a);
      if (still) { by[id].still.push(a); const c = open.get(a.id); if (c) { if (a.act) c.acts.add(a.act); } else open.set(a.id, { room: id, x: a.x, y: a.y, t0: S.t, acts: new Set(a.act ? [a.act] : []) }); }
    }
    if (i % 5) continue;                                                     // 挤和名牌每 0.5 秒看一次
    for (const id of WANT) {
      const r = R[id], { still, all } = by[id]; r.samples++;
      r.maxStill = Math.max(r.maxStill, still.length); r.maxAll = Math.max(r.maxAll, all.length);
      // 连成团：并查集
      const par = still.map((_, j) => j), f = j => par[j] === j ? j : (par[j] = f(par[j]));
      for (let p = 0; p < still.length; p++) for (let q = p + 1; q < still.length; q++) if (Math.hypot(still[p].x - still[q].x, still[p].y - still[q].y) < 1.15) par[f(p)] = f(q);
      const cnt = {}; still.forEach((_, j) => { cnt[f(j)] = (cnt[f(j)] || 0) + 1; });
      const big = Math.max(0, ...Object.values(cnt));
      if (big > r.maxClump) { r.maxClump = big; const root = Object.entries(cnt).find(([, n]) => n === big)[0]; r.clumpEx = `${label}/种子${seed}/${S.t.toFixed(0)}s：` + still.filter((_, j) => String(f(j)) === root).map(a => `${name(a)}(${a.x.toFixed(1)},${a.y.toFixed(1)}${a.act ? ' ' + a.act : ''})`).join('、'); }
      if (all.length < 2) continue;
      for (const k of [30, 70]) {
        const tags = layoutTags(tagItems(all, name, proj(k), k));
        const n = tags.filter(t => t.lead).length;
        if (k === 30 && n > r.tagLead30) { r.tagLead30 = n; r.tagEx = `${label}/种子${seed}/${S.t.toFixed(0)}s：` + tags.filter(t => t.lead).map(t => t.label).join('、'); }
        if (k === 70) r.tagLead70 = Math.max(r.tagLead70, n);
      }
    }
  }
}

const top = (m, n = 6) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${content.roles[k] ? content.roles[k].name : (content.acts[k] || content.ui[k] || k)}×${v}`).join(' ');
for (const id of WANT) {
  const r = R[id], room = ROOMS.find(x => x.id === id);
  console.log(`\n== ${id} (${content.zones[room.zone] ? content.zones[room.zone].name : id}) 房间 ${room.x0},${room.y0}–${room.x1},${room.y1}`);
  console.log(`同时在房里最多 ${r.maxAll} 人，停着的最多 ${r.maxStill} 人；间距不到 1.15 格连成一团最多 ${r.maxClump} 人`);
  if (r.clumpEx) console.log('  最挤那一刻：' + r.clumpEx);
  console.log(`名牌被挤开要拉线的（同一刻最多）：全景 ${r.tagLead30} 块，特写 ${r.tagLead70} 块` + (r.tagEx ? '；例：' + r.tagEx : ''));
  const pts = [...r.pts.values()].filter(p => p.tot > 2).sort((a, b) => b.tot - a.tot);
  for (const p of pts.slice(0, 14)) console.log(`  停点 (${p.x.toFixed(1)}, ${p.y.toFixed(1)})  ${p.n} 次，平均 ${(p.tot / p.n).toFixed(1)}s，最长 ${p.max.toFixed(1)}s  谁：${top(p.roles)}  干什么：${top(p.acts) || '（等着）'}`);
}

// 布局自检：主流程九站、辅助区到所服务的站的门到门路程（格）
import { route, pathLen, L } from '../src/layout.mjs';
const len = (a, b) => pathLen(a, route(a, b));
export const MAIN = [
  ['①飞书群→②入口', { x: 9.3, y: 6.5 }, { x: 10.7, y: 3.4 }],
  ['②入口→③方案室', { x: 15.3, y: 4.5 }, { x: 16.7, y: 4.5 }],
  ['③方案室→④排队区', { x: 27.3, y: 4.5 }, { x: 28.7, y: 4.5 }],
  ['④排队区→⑤工位走廊', { x: 35.3, y: 4.5 }, { x: 37.7, y: 3.4 }],
  ['⑤工位 4→⑥合并码头', { x: 37.7, y: 18.4 }, { x: 36.5, y: 20.3 }],
  ['⑥合并码头→⑦完成柜', { x: 28.7, y: 23.5 }, { x: 27.3, y: 23.5 }],
  ['⑦完成柜→⑧回执口', { x: 16.7, y: 23.5 }, { x: 15.3, y: 23.5 }],
  ['⑧回执口→①飞书群', { x: 10.7, y: 23.5 }, { x: 9.3, y: 22.5 }],
];
// 主干仓库不在主流程上：从它的门到合并码头的门
export const MASTER = ['主干仓库→合并码头', { x: 40.6, y: 23.5 }, { x: 36.5, y: 20.3 }];
export const AUX = [
  ['资料室→方案室', { x: 17.3, y: 9.6 }, { x: 18.6, y: 6.7 }],
  ['测试准备区→工位走廊', { x: 34.7, y: 11 }, { x: 36.5, y: 11 }],
  ['审查台→工位走廊', { x: 34.7, y: 16.5 }, { x: 36.5, y: 16.5 }],
  ['人的工位上门→方案室', { x: 23, y: 8.3 }, { x: 23, y: 6.7 }],
  ['人的工位右门→测试准备区', { x: 26.7, y: 12 }, { x: 29.3, y: 12 }],
  ['人的工位下门→完成柜', { x: 23, y: 18.7 }, { x: 22, y: 20.3 }],
  ['工作树小桌→排队区取单处', { x: 31.4, y: 6.4 }, { x: 34.2, y: 5.4 }],
];
export const SLOTDOORS = [0, 1, 2, 3].map(i => len({ x: 36.5, y: 0.2 }, { x: 37.7, y: i * 5 + 3.4 }));
export const rows = [...MAIN, MASTER, ...AUX].map(([n, a, b]) => [n, +len(a, b).toFixed(1)]);
if (process.argv[1] && process.argv[1].endsWith('layout-check.mjs')) {
  for (const [n, d] of rows) console.log(n.padEnd(16, '　'), d);
  console.log('工位走廊顶到四个工位门', SLOTDOORS.map(x => x.toFixed(1)).join(' / '));
  const show = (a, b) => console.log(JSON.stringify(a), '→', JSON.stringify(b), len(a, b).toFixed(1));
  show(L.plan.seats[0], L.slots[2].lead); show(L.lounge.seats.play, L.lab.stations.pool.stand); show(L.review.home, L.slots[0].rev); show(L.dock.home, L.human.pickBottom); show(L.dock.aiTop, L.master.door); show(L.groups[2].bot, L.receipt.pickup);
}

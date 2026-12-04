// 楼的布局（第五轮）：向左开口的 U。上臂 ①飞书→②入口→③方案室→④排队区，右边竖排四个工位⑤，
// 下臂 ⑥合并码头→⑦主干仓库→⑧完成柜→⑨回执口→回到①。U 的肚子里是资料室、休息角、人的工位、测试准备区和审查台。
// 第五轮压紧：工位房间宽 8 格；人的工位改成矮隔板围起来的开放工位。
// 第六轮：主干仓库拿下主流程，挪到合并码头右边（U 的外侧），只有周四的合并请求才进；完成柜接过它原来的地方。
// 每间 Unity 项目用隔板分成开发区（靠走廊）和实测间（里面）；排队区加 3 张工作树小桌；方案室加评选桌和专家的位子。
// 网格 x 向右、y 向下（靠近观众），z 向上。不碰 DOM。
export const GRID = { w: 47, h: 28 };

// 门：[x, y, 走廊上的接点 x, y] 或 [x, y, '隔壁房间 id']（两间屋直接相通）
const R = (id, zone, x0, y0, x1, y1, doors, extra) => ({ id, zone, x0, y0, x1, y1, doors: doors.map(d => typeof d[2] === 'string' ? { x: d[0], y: d[1], room: d[2] } : { x: d[0], y: d[1], cx: d[2], cy: d[3] }), ...extra });
export const ROOMS = [
  R('feishuA', 'feishu', 0, 0, 9, 9, [[9, 6.5, 10, 6.5]], { outside: true, group: 0 }),
  R('feishuB', 'feishu', 0, 9, 9, 18, [[9, 15.5, 10, 15.5]], { outside: true, group: 1 }),
  R('feishuC', 'feishu', 0, 18, 9, 27, [[9, 22.5, 10, 22.5]], { outside: true, group: 2 }),
  R('gate', 'gate', 11, 0, 15, 7, [[15, 4.5, 16, 4.5]]),
  R('plan', 'plan', 17, 0, 27, 7, [[17, 4.5, 16, 4.5], [27, 4.5, 28, 4.5], [18.6, 7, 18.6, 7.5], [23, 7, 23, 7.5]]),
  R('queue', 'queue', 29, 0, 35, 7, [[29, 4.5, 28, 4.5], [35, 4.5, 36.5, 4.5]]),
  R('slot0', 'slot', 38, 0, 46, 5, [[38, 3.4, 36.5, 3.4]], { slot: 0 }),
  R('slot1', 'slot', 38, 5, 46, 10, [[38, 8.4, 36.5, 8.4]], { slot: 1 }),
  R('slot2', 'slot', 38, 10, 46, 15, [[38, 13.4, 36.5, 13.4]], { slot: 2 }),
  R('slot3', 'slot', 38, 15, 46, 20, [[38, 18.4, 36.5, 18.4]], { slot: 3 }),
  R('data', 'data', 11, 8, 17, 14, [[17, 9.6, 18, 9.6]]),
  R('lounge', 'lounge', 11, 14, 17, 19, [[17, 16.5, 18, 16.5]]),
  R('human', 'human', 19, 8, 27, 19, [[23, 8, 23, 7.5], [27, 12, 28, 12], [23, 19, 23, 19.5]], { open: true }),
  R('lab', 'lab', 29, 8, 35, 14, [[29, 12, 28, 12], [35, 11, 36.5, 11], [32, 14, 'review'], [32, 8, 32, 7.5]], { open: true }),
  R('review', 'review', 29, 14, 35, 19, [[29, 16.5, 28, 16.5], [35, 16.5, 36.5, 16.5], [32, 14, 'lab'], [32, 19, 32, 19.5]], { open: true }),
  R('dock', 'dock', 29, 20, 40, 27, [[36.5, 20, 36.5, 19.5], [29, 23.5, 28, 23.5], [40, 23.5, 'master']]),
  R('master', 'master', 40, 20, 46, 27, [[40, 23.5, 'dock']]),
  R('archive', 'archive', 17, 20, 27, 27, [[17, 23.5, 16, 23.5], [27, 23.5, 28, 23.5], [22, 20, 22, 19.5]]),
  R('receipt', 'receipt', 11, 20, 15, 27, [[15, 23.5, 16, 23.5]]),
];
export const ROOM = Object.fromEntries(ROOMS.map(r => [r.id, r]));
// 走廊：一段段直线（街 x=10；上、下两条横廊；几条竖廊；工位走廊 x=36.5）
export const LINES = [
  { x: 10, y0: 0, y1: 28 }, { y: 7.5, x0: 10, x1: 36.5 }, { y: 19.5, x0: 10, x1: 36.5 },
  { x: 16, y0: 0, y1: 7.5 }, { x: 16, y0: 19.5, y1: 27.5 }, { x: 18, y0: 7.5, y1: 19.5 },
  { x: 28, y0: 0, y1: 27.5 }, { x: 36.5, y0: 0, y1: 19.5 },
];
export const SLOT_CORR = 36.5;
// 整栋楼（含墙高）的包围盒，给镜头用
export const BOUNDS = { x0: -0.6, x1: 46.3, y0: 0, y1: 28.2, zTop: 2.6 };

const p = (x, y, z = 0) => ({ x, y, z });
const groups = [0, 9, 18].map((y0, g) => {
  const desks = [0.5, 2.6, 4.7, 6.8].map(x => ({ x0: x, y0: y0 + 3.7, x1: x + 1.6, y1: y0 + 4.4, h: 0.85 })); // 策划、测试、美术、服务器
  return {
    room: ROOMS[g].id, y0, desks,
    seats: desks.map(d => p((d.x0 + d.x1) / 2, d.y0 - 0.45)),              // 同事坐在桌后
    // Bugbot 站在桌子的右前方说话（第二批）：原来站在桌前正中，头顶举着的单子正好盖住桌后同事的脸
    talk: desks.map(d => p(d.x1 + 0.3, d.y1 + 0.5)),
    bot: p(7.4, y0 + 7.0), win: p(8.4, y0 + 6.5),
  };
});
const slots = [0, 1, 2, 3].map(i => {
  const y0 = i * 5, x0 = 38;
  return {
    room: 'slot' + i, cx: 44, y0,
    desk: { x0: x0 + 0.6, y0: y0 + 0.55, x1: x0 + 3.9, y1: y0 + 1.3, h: 0.8 },
    seats: [p(x0 + 1.2, y0 + 2.05), p(x0 + 2.25, y0 + 2.15), p(x0 + 3.3, y0 + 2.05)],
    tspot: p(x0 + 2.25, y0 + 0.9, 1.75),
    // 隔板 x = x0 + 4.7：左边开发区，右边实测间；隔板在下半截留一道门洞
    wall: x0 + 4.7, wallDoor: [y0 + 3.4, y0 + 4.6], dev: { x0, x1: x0 + 4.7, y0, y1: y0 + 5 }, test: { x0: x0 + 4.7, x1: x0 + 8, y0, y1: y0 + 5 },
    pad: p(x0 + 6.45, y0 + 2.3), rec: p(x0 + 7.6, y0 + 0.6, 1.6), out: p(x0 + 7.55, y0 + 3.9),
    rev: p(x0 + 4.2, y0 + 2.9),
    lead: p(x0 + 0.7, y0 + 3.6),
    lamp: p(x0, y0 + 1.3, 1.9),
  };
});
const station = (x0, x1, y0, y1, h, stand) => ({ x0, x1, y0, y1, h, stand });

export const L = {
  groups, slots,
  gate: { desk: { x0: 12.4, y0: 0.9, x1: 14.0, y1: 1.6 }, home: p(13.2, 3.0), inlet: p(11.3, 3.4, 1.1), pick: p(12.0, 3.6), post: p(14.6, 5.6) },
  plan: {
    desk: { x0: 19.2, y0: 1.3, x1: 24.6, y1: 2.2 },
    // 方案评选桌：主程站左边，专家站右边，都站在桌子后面，桌上几份方案看得见；专家平时坐在右下角自己的位子上
    picktable: { x0: 20.6, y0: 5.3, x1: 23.4, y1: 5.95 }, pickLead: p(21.2, 4.8), pickExpert: p(22.8, 4.8), expertSeat: p(25.7, 5.9), expertDesk: { x0: 25.0, y0: 4.85, x1: 26.5, y1: 5.35 },
    seats: [p(21.9, 3.15), p(20.3, 3.15), p(23.5, 3.15), p(18.4, 3.9)],
    // 项目经理调流程：站在看板墙下、指挥台左边（第二批；原来在 (21.9, 4.2)，和送单、拆意见的点只差 0.4 格）
    inbox: p(17.7, 5.2), front: p(21.9, 4.6), board: { x0: 17.5, x1: 26.5 }, boardFront: p(18.0, 1.6),
    advisors: [p(25.25, 3.7), p(26.45, 3.7)],
  },
  data: {
    shelves: {
      docs: station(11.2, 12.5, 8.15, 8.8, 2.0, p(11.85, 9.5)), code: station(12.7, 14.0, 8.15, 8.8, 2.0, p(13.35, 9.5)),
      config: station(14.2, 15.5, 8.15, 8.8, 2.0, p(14.85, 9.5)), i18n: station(15.7, 16.85, 8.15, 8.8, 2.0, p(16.3, 9.5)),
      proto: station(11.5, 12.9, 10.6, 11.2, 1.4, p(12.2, 11.9)), events: station(13.3, 14.7, 10.6, 11.2, 1.4, p(14.0, 11.9)), logs: station(15.1, 16.5, 10.6, 11.2, 1.4, p(15.8, 11.9)),
    },
    spots: [p(12.0, 9.8), p(14.6, 9.9), p(16.3, 10.3), p(13.3, 10.1)],
  },
  queue: { lead: p(34.2, 5.4), pick: p(34.4, 4.6, 0.9), shelfRows: [[1.4, 2.0], [3.3, 3.9]], spot: (lane, i) => p(29.7 + (i % 7) * 0.8, (lane ? 3.65 : 1.75), 0.9 + Math.floor(i / 7) * 0.2),
    // 3 张工作树小桌：一张小桌一台笔记本，摆在两条排队线下面
    wt: [29.3, 30.85, 32.4].map(x => ({ desk: { x0: x, y0: 5.25, x1: x + 1.15, y1: 5.75 }, spot: p(x + 0.58, 5.5, 0.85), stands: [p(x + 0.58, 6.4), p(x + 0.15, 6.55), p(x + 1.0, 6.55)] })) },
  // 休息角（第二批重新摆）：沙发靠后墙，前面一张茶几；中间一排替补席长凳，前面也是一张茶几；咖啡机在右后角。
  // 八个位子：沙发三座、长凳三座（人坐在茶几后面，茶几挡住腿和鞋），咖啡机左边站一个，右边过道（门下面）站一个。
  // 6×5 的房间排不下十三个：右边过道只有一格宽，站两个人就前后叠在一起；咖啡机右边、正前方都不能站。
  // spots 是模拟里走到的点：坐的那六个在各自茶几前面（第二版画的时候挪到茶几后面坐下，见 art.js 的站点表），站的三个就是站的地方。
  // seats：各岗位优先去哪个位子，被占了按「坐的先、站的后」找下一个空的；八个都满了就留在自己的岗位上待命，不去门口挤着。
  // 分身照旧走到门口收起来（door）。专家不来休息角（模拟里排除），不给位子。
  lounge: {
    sofa: { x0: 11.2, y0: 14.1, x1: 14.8, y1: 15.0 }, tea: { x0: 11.4, y0: 15.2, x1: 14.6, y1: 15.7 },
    bench: { x0: 11.8, y0: 16.7, x1: 15.4, y1: 17.4 }, tea2: { x0: 12.0, y0: 17.6, x1: 15.2, y1: 18.1 },
    coffee: { x0: 15.75, y0: 14.2, x1: 16.75, y1: 14.9 }, door: p(16.3, 16.5),
    spots: [p(11.8, 16.2), p(13.0, 16.2), p(14.2, 16.2), p(12.4, 18.6), p(13.6, 18.6), p(14.8, 18.6), p(15.3, 14.65), p(16.3, 18.0)],
    sitN: 6,                                                                 // 前六个是坐的
    seats: { scout_sonnet: 0, scout_luna: 1, scout_haiku: 2, fe_opus: 3, logic_astra: 4, senior_astra: 5, fix_sol: 0, merge: 1, review: 2, fe_sonnet: 3, play: 4, lead: 5 },
    benchSign: p(13.6, 17.05),                                               // 替补席（只摆着的那位）：就是这条长凳
  },
  human: {                                                                  // 开放工位：矮隔板围一圈，四面各留一个口
    // 椅子和桌子之间留出一格多：俯视时五星脚不被桌面挡住
    desk: { x0: 21.2, y0: 12.15, x1: 24.8, y1: 12.85 }, chair: p(23, 10.85),
    trays: { confirm: p(20.75, 14.15), review: p(21.95, 14.25), merge: p(24.05, 14.25), env: p(25.25, 14.15) },
    // 隔板离房间右门的内侧点留够距离：寻路的格子中心不能落在隔板里，否则会从门口钻进隔板里面
    pen: { x0: 20.1, y0: 9.9, x1: 25.9, y1: 15.1 },
    outTop: p(23, 8.6), outRight: p(26.6, 12), outBottom: p(23, 18.4),
    pickTop: p(23, 8.4), pickRight: p(26.6, 12), pickBottom: p(23, 18.6), sign: p(20.2, 17.6),
    meow: p(25.5, 11.5), circle: [p(21.7, 11.3), p(22.2, 10.35), p(23.8, 10.35), p(24.3, 11.3), p(23.0, 11.65)],
  },
  lab: {
    stations: {
      pool: station(29.2, 30.6, 8.2, 8.9, 1.6, p(29.9, 9.7)), server_gm: station(30.8, 32.2, 8.2, 8.9, 2.0, p(31.5, 9.7)),
      client_gm: station(32.4, 33.5, 8.35, 9.0, 1.0, p(32.95, 9.7)), env: station(33.7, 34.85, 8.2, 8.9, 2.1, p(34.3, 9.7)),
      probe: station(29.2, 30.4, 12.9, 13.6, 1.2, p(30.9, 13.2)),
    },
    waitEnv: p(34.2, 10.6), spots: [p(31.4, 11.4), p(32.6, 11.6), p(33.8, 11.4), p(32.0, 12.7)],
  },
  review: { desk: { x0: 30.4, y0: 14.5, x1: 33.6, y1: 15.2 }, home: p(32, 16.0), spots: [p(32, 16.0), p(30.8, 16.3), p(33.2, 16.3), p(32, 17.4)] },
  corridorSpots: [p(35.8, 6.3), p(37.2, 6.6), p(35.8, 9.6), p(37.2, 10.0), p(35.8, 14.6), p(37.2, 15.0)],
  dock: {                                                                    // 三块：开发分支货架、AI 审核台和三个筐、墙上的周历；打包机保留
    shelf: { x0: 29.5, y0: 20.15, x1: 35.3, y1: 20.9, h: 1.5 }, shelfSpot: p(32.4, 21.9),
    ai: { x0: 30.0, y0: 23.6, x1: 31.9, y1: 24.6 }, aiTop: p(30.95, 24.1, 1.55), aiReview: p(31.0, 25.6), aiFix: p(34.0, 26.1),
    bins: { fix: p(32.7, 25.0), skip: p(33.7, 25.0), left: p(34.7, 25.0) },
    build: { x0: 37.4, y0: 24.2, x1: 39.4, y1: 25.6 }, buildStand: p(38.4, 26.4),
    calendar: { x0: 37.5, x1: 39.7 },
    crates: [],
    home: p(36.4, 22.4), spots: [p(36.4, 22.4), p(37.6, 22.6), p(35.6, 23.2)],
  },
  archive: { cab: { x0: 19.6, y0: 20.6, x1: 24.6, y1: 21.6 }, front: p(22.1, 22.6), cab2: { x0: 18.0, y0: 25.0, x1: 26.0, y1: 25.8 } },
  // 主干仓库：在码头右边，从码头的侧门进；后墙是大库门，平时关着，周四的合并请求来了才开
  master: { gate: { x0: 41.4, x1: 44.6 }, vaultBox: { x0: 41.4, y0: 21.0, x1: 44.6, y1: 21.9 }, door: p(39.4, 23.5), inside: p(43.0, 22.4), vault: p(43.0, 22.3) },
  receipt: { window: p(11.4, 23.5, 1.1), counter: { x0: 11.6, y0: 22.4, x1: 12.6, y1: 24.6 }, slot: p(12.1, 23.5, 1.05), pickup: p(10.0, 23.5) },
  dogLoop: [p(10, 7.5), p(28, 7.5), p(36.5, 7.5), p(36.5, 19.5), p(28, 19.5), p(10, 19.5)],
  catLoop: [p(18, 7.5), p(28, 7.5), p(28, 19.5), p(18, 19.5)],              // 猫绕人的工位外面一圈
  mikaStops: ['plan', 'data', 'queue', 'human', 'lab', 'review', 'dock', 'archive', 'receipt', 'gate'],
  // 项目经理-Opus 的巡视点（第二批）：每间房两三个固定的点，都在家具旁边，不站在哪台机器、哪张桌子的正前方，
  // 离各房间的站点、待命点都在 1.15 格以上。原来是在房间中心 ±2 格里随机抽，可能停在任何台子正前方
  mikaSpots: {
    plan: [p(19.4, 6.2)], data: [p(13.1, 12.9), p(14.9, 12.9)], queue: [p(34.6, 6.55), p(34.55, 0.7)],
    human: [p(19.5, 9.4), p(26.4, 15.6), p(24.6, 18.2)], lab: [p(29.6, 11.0), p(34.4, 12.9)], review: [p(29.7, 15.0), p(34.3, 15.0)],
    dock: [p(35.9, 21.3), p(29.6, 22.3), p(36.3, 25.9)], archive: [p(25.4, 21.7), p(18.8, 21.9)], receipt: [p(13.6, 21.4), p(13.6, 25.6)], gate: [p(14.5, 1.3), p(12.0, 5.8)],
  },
};

// 地面动线（橙色）：①飞书 → ②入口 → ③方案室 → ④排队区 → ⑤工位走廊 → ⑥合并码头 → ⑦完成柜 → ⑧回执口 → 回到 ①。不经过主干仓库
export const FLOW = [[4.5, 6.5], [10, 6.5], [10, 4.5], [36.5, 4.5], [36.5, 23.5], [10, 23.5], [10, 22.5], [4.5, 22.5]];
// 周四专线（另一种颜色的虚线）：AI 审核台 → 码头侧门 → 主干仓库的库门
export const FLOW_THU = [[31.0, 24.9], [36.0, 24.9], [39.0, 23.5], [41.2, 23.5], [43.0, 22.5]];
// 人的工位的矮隔板：四边各一段口子（单子从四面递进来）
const PEN = L.human.pen, GAP = 0.7;
const penMidX = (PEN.x0 + PEN.x1) / 2, penMidY = (PEN.y0 + PEN.y1) / 2 + 0.3;
export const PARTITIONS = [
  ...[PEN.y0, PEN.y1].flatMap(y => [{ x0: PEN.x0, x1: penMidX - GAP, y0: y - 0.06, y1: y + 0.06 }, { x0: penMidX + GAP, x1: PEN.x1, y0: y - 0.06, y1: y + 0.06 }]),
  ...[PEN.x0, PEN.x1].flatMap(x => [{ x0: x - 0.06, x1: x + 0.06, y0: PEN.y0, y1: penMidY - GAP }, { x0: x - 0.06, x1: x + 0.06, y0: penMidY + GAP, y1: PEN.y1 }]),
];
// 家具占地（寻路时绕开）
const rect = (o, pad) => ({ x0: o.x0 - pad, y0: o.y0 - pad, x1: o.x1 + pad, y1: o.y1 + pad });
export const OBST = [
  ...groups.flatMap(g => g.desks), L.gate.desk, L.plan.desk, ...Object.values(L.data.shelves),
  ...L.queue.shelfRows.map(([y0, y1]) => ({ x0: 29.4, x1: 34.6, y0, y1 })),
  L.lounge.sofa, L.lounge.tea, L.lounge.bench, L.lounge.tea2, L.lounge.coffee, ...L.slots.map(s => s.desk), L.human.desk, ...Object.values(L.lab.stations),
  L.review.desk, L.dock.shelf, L.dock.ai, L.dock.build, ...L.dock.crates, L.archive.cab, L.archive.cab2, L.master.vaultBox, L.receipt.counter,
  ...L.queue.wt.map(w => w.desk), L.plan.picktable, L.plan.expertDesk,
  ...Object.values(L.dock.bins).map(b => ({ x0: b.x - 0.3, x1: b.x + 0.3, y0: b.y - 0.22, y1: b.y + 0.22 })),
  ...L.slots.flatMap(sl => [{ x0: sl.wall - 0.06, x1: sl.wall + 0.06, y0: sl.y0, y1: sl.wallDoor[0] }, { x0: sl.wall - 0.06, x1: sl.wall + 0.06, y0: sl.wallDoor[1], y1: sl.y0 + 5 }]),
  ...Object.values(L.human.trays).map(t => ({ x0: t.x - 0.5, x1: t.x + 0.5, y0: t.y - 0.3, y1: t.y + 0.3 })),
  // 寻路时隔板当成没有口子的一圈：小人从外面绕过去，不穿过人的工位（只有猫会跳进去）
  // 只在椅子后面留一个口：人从这里起身出去转一圈（只有一个口，别人穿不过去）
  { x0: PEN.x0, x1: penMidX - GAP, y0: PEN.y0 - 0.06, y1: PEN.y0 + 0.06 }, { x0: penMidX + GAP, x1: PEN.x1, y0: PEN.y0 - 0.06, y1: PEN.y0 + 0.06 },
  { x0: PEN.x0, x1: PEN.x1, y0: PEN.y1 - 0.06, y1: PEN.y1 + 0.06 }, ...[PEN.x0, PEN.x1].map(x => ({ x0: x - 0.06, x1: x + 0.06, y0: PEN.y0, y1: PEN.y1 })),
].map(o => rect(o, 0.25));

export function roomAt(x, y) {
  return ROOMS.find(r => x > r.x0 + 0.02 && x < r.x1 - 0.02 && y > r.y0 + 0.02 && y < r.y1 - 0.02) || null;
}
export function roomCenter(id) { const r = ROOM[id]; return p((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2); }
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export function pathLen(a, pts) { let s = 0, c = a; for (const q of pts) { s += dist(c, q); c = q; } return s; }
export const blocked = (x, y) => OBST.some(o => x > o.x0 && x < o.x1 && y > o.y0 && y < o.y1);
function clearLine(a, b) {
  const n = Math.ceil(dist(a, b) / 0.2);
  for (let i = 1; i < n; i++) { const u = i / n; if (blocked(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u)) return false; }
  return true;
}
// 房间内绕家具：0.5 格网格上 A*，再按视线拉直
const cache = new Map();
function inRoom(r, a, b) {
  if (clearLine(a, b)) return [p(b.x, b.y)];
  const key = [r.id, a.x, a.y, b.x, b.y].join();                           // 精确坐标做键：缓存不能改变结果，否则同一种子跑出不同结果
  if (cache.has(key)) return cache.get(key).map(q => p(q.x, q.y));
  const S = 0.5, nx = Math.round((r.x1 - r.x0) / S), ny = Math.round((r.y1 - r.y0) / S);
  const cx = i => r.x0 + (i + 0.5) * S, cy = j => r.y0 + (j + 0.5) * S;
  const ci = x => Math.max(0, Math.min(nx - 1, Math.floor((x - r.x0) / S))), cj = y => Math.max(0, Math.min(ny - 1, Math.floor((y - r.y0) / S)));
  const si = ci(a.x), sj = cj(a.y), gi = ci(b.x), gj = cj(b.y), id = (i, j) => j * nx + i;
  const g = new Map([[id(si, sj), 0]]), prev = new Map(), open = [[0, si, sj]], done = new Set();
  let found = false;
  while (open.length) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
    const [, i, j] = open.splice(bi, 1)[0], k0 = id(i, j);
    if (done.has(k0)) continue; done.add(k0);
    if (i === gi && j === gj) { found = true; break; }
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue;
      const goal = ni === gi && nj === gj;
      if (!goal && blocked(cx(ni), cy(nj))) continue;
      if (di && dj && (blocked(cx(i + di), cy(j)) || blocked(cx(i), cy(j + dj)))) continue;
      const k1 = id(ni, nj), ng = g.get(k0) + (di && dj ? 1.414 : 1);
      if (ng < (g.get(k1) ?? Infinity)) { g.set(k1, ng); prev.set(k1, k0); open.push([ng + Math.hypot(gi - ni, gj - nj), ni, nj]); }
    }
  }
  let out;
  if (!found) out = [p(b.x, b.y)];
  else {
    const cells = []; for (let k = id(gi, gj); k !== undefined; k = prev.get(k)) cells.unshift(p(cx(k % nx), cy(Math.floor(k / nx))));
    cells[0] = p(a.x, a.y); cells[cells.length - 1] = p(b.x, b.y);
    out = []; let cur = cells[0], i = 0;
    while (i < cells.length - 1) { let j = cells.length - 1; while (j > i + 1 && !clearLine(cur, cells[j])) j--; out.push(cells[j]); cur = cells[j]; i = j; }
  }
  if (cache.size > 4000) cache.clear();
  cache.set(key, out);
  return out.map(q => p(q.x, q.y));
}

// ---------- 寻路图：走廊线段上的点 + 每个门的门口和门内侧 ----------
const NODES = [], EDGES = new Map();
const node = (x, y, room) => { NODES.push({ x, y, room, i: NODES.length }); return NODES.length - 1; };
const link = (a, b) => { const d = dist(NODES[a], NODES[b]); for (const [u, v] of [[a, b], [b, a]]) { if (!EDGES.has(u)) EDGES.set(u, []); EDGES.get(u).push([v, d]); } };
const onLine = (l, q) => l.x !== undefined ? Math.abs(q.x - l.x) < 1e-6 && q.y >= l.y0 - 1e-6 && q.y <= l.y1 + 1e-6 : Math.abs(q.y - l.y) < 1e-6 && q.x >= l.x0 - 1e-6 && q.x <= l.x1 + 1e-6;
const LINEPTS = LINES.map(() => []);
function corrNode(x, y) {
  let n = NODES.findIndex(o => !o.room && !o.door && Math.abs(o.x - x) < 1e-6 && Math.abs(o.y - y) < 1e-6);
  if (n < 0) n = node(x, y);
  LINES.forEach((l, k) => { if (onLine(l, { x, y }) && !LINEPTS[k].includes(n)) LINEPTS[k].push(n); });
  return n;
}
LINES.forEach(l => { if (l.x !== undefined) { corrNode(l.x, l.y0); corrNode(l.x, l.y1); } else { corrNode(l.x0, l.y); corrNode(l.x1, l.y); } });
LINES.forEach(a => LINES.forEach(b => { if (a.x !== undefined && b.y !== undefined && onLine(a, { x: a.x, y: b.y }) && onLine(b, { x: a.x, y: b.y })) corrNode(a.x, b.y); }));
const DOORN = new Map(ROOMS.map(r => [r.id, []]));
const inward = (r, d) => p(d.x === r.x0 ? d.x + 0.6 : d.x === r.x1 ? d.x - 0.6 : d.x, d.y === r.y0 ? d.y + 0.6 : d.y === r.y1 ? d.y - 0.6 : d.y);
const PAIR = new Map();
for (const r of ROOMS) for (const d of r.doors) {
  const q = inward(r, d), I = node(q.x, q.y, r), D = node(d.x, d.y); NODES[D].door = true;
  link(I, D); DOORN.get(r.id).push(I);
  if (d.room) { const key = [r.id, d.room].sort().join(); if (PAIR.has(key)) link(D, PAIR.get(key)); else PAIR.set(key, D); }
  else link(D, corrNode(d.cx, d.cy));
}
for (const r of ROOMS) { const ins = DOORN.get(r.id); for (let a = 0; a < ins.length; a++) for (let b = a + 1; b < ins.length; b++) link(ins[a], ins[b]); }
LINEPTS.forEach((pts, k) => { const key = LINES[k].x !== undefined ? 'y' : 'x'; pts.sort((u, v) => NODES[u][key] - NODES[v][key]); for (let i = 1; i < pts.length; i++) link(pts[i - 1], pts[i]); });

// 一个点接到图上：房间里接各门内侧；走廊上先落到最近那段线，再接这段线上的各点
function attach(q) {
  const r = roomAt(q.x, q.y);
  if (r) return { room: r, to: DOORN.get(r.id).map(n => [n, dist(q, NODES[n])]) };
  let snap = null, bd = Infinity, bk = -1;
  LINES.forEach((l, k) => { const c = l.x !== undefined ? { x: l.x, y: Math.max(l.y0, Math.min(l.y1, q.y)) } : { x: Math.max(l.x0, Math.min(l.x1, q.x)), y: l.y }; const d = dist(q, c); if (d < bd) { bd = d; snap = c; bk = k; } });
  return { to: LINEPTS[bk].map(n => [n, bd + dist(snap, NODES[n])]), snap, k: bk };
}
// 从 a 走到 b 的拐点列表（Dijkstra 最短路，房间里那一段绕家具）
export function route(a, b) {
  const ra = roomAt(a.x, a.y), rb = roomAt(b.x, b.y);
  if (ra && ra === rb) return inRoom(ra, a, b);
  const A = attach(a), B = attach(b);
  if (!ra && !rb && A.k === B.k) return [p(A.snap.x, A.snap.y), p(B.snap.x, B.snap.y), p(b.x, b.y)].filter((q, i, arr) => (i === 0 ? dist(q, a) : dist(q, arr[i - 1])) > 0.01);
  const best = new Map(), prev = new Map(), open = [];
  const endCost = new Map(B.to.map(([n, d]) => [n, d]));
  for (const [n, d] of A.to) { if (d < (best.get(n) ?? Infinity)) { best.set(n, d); prev.set(n, -1); open.push([d, n]); } }
  let endBest = Infinity, endFrom = null;
  while (open.length) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
    const [d, n] = open.splice(bi, 1)[0];
    if (d > (best.get(n) ?? Infinity) || d >= endBest) continue;
    if (endCost.has(n) && d + endCost.get(n) < endBest) { endBest = d + endCost.get(n); endFrom = n; }
    for (const [m, w] of EDGES.get(n) || []) { const nd = d + w; if (nd < (best.get(m) ?? Infinity)) { best.set(m, nd); prev.set(m, n); open.push([nd, m]); } }
  }
  if (endFrom === null) return [p(b.x, b.y)];
  const chain = []; for (let n = endFrom; n !== -1; n = prev.get(n)) chain.unshift(n);
  const out = []; let cur = p(a.x, a.y), curRoom = ra;
  if (!ra) { out.push(p(A.snap.x, A.snap.y)); cur = p(A.snap.x, A.snap.y); }
  for (const n of chain) {
    const q = NODES[n];
    if (curRoom && q.room === curRoom) out.push(...inRoom(curRoom, cur, q)); else out.push(p(q.x, q.y));
    curRoom = q.room || null; cur = p(q.x, q.y);
  }
  if (rb && curRoom === rb) out.push(...inRoom(rb, cur, b));
  else { if (!rb) out.push(p(B.snap.x, B.snap.y)); out.push(p(b.x, b.y)); }
  return out.filter((q, i, arr) => (i === 0 ? dist(q, a) : dist(q, arr[i - 1])) > 0.01);
}

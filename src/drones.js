// 第二版：送单的小无人机（只画，不碰模拟）。
// 模拟里远距离的东西按无人机航线飞（P.drone，见 sim.mjs 的 fly），这里给每一趟配一架无人机：
//   平时八架分散在楼上空的待命点悬停；有东西要送，离得最近的一架空闲的在抓起那 0.25 秒里很快飞过去，
//   载着东西按模拟的航线飞、放下，再很快飞回最近的空待命点；八架都在忙，就从楼外最近的一边飞进来一架，送完飞出去。
// 无人机和吊着的东西画在所有东西上面（不被墙和人挡），地上跟一小块影子；牌子、名牌画在它们上面。时间一律用模拟时间。
const DRONE_Z = 3.0, DRONE_FAST = 28, DRONE_TRAIL = 1.2, DRONE_W = 0.6, DRONE_MIN_PX = 24;   // 机身宽（格）和全景下的最小宽度（像素）：再小就看不见了                       // 航迹留多久（秒）                                          // 待命高度；空着飞的速度（格/秒）
// 待命点：影子落在走廊或空地上，无人机本身看上去悬在走廊上空，不压房间里的牌子
const DRONE_HOMES = [[10, 11], [10, 24], [18, 16.5], [31, 10.9], [28, 25], [36.5, 12], [36.5, 21], [22.5, 22.9]].map(([x, y]) => ({ x, y }));
const DR = { list: null, lastT: 0, seq: 0 };
function dronesOn() { return ART.on && !!(SIM && SIM.P && SIM.P.drone); }
function droneItems() { const S = SIM.S; return [...S.tickets, ...S.bundles, ...S.reqs]; }
// 东西挂在夹爪下面：夹爪对着东西的顶边。返回顶边比东西的 z 高多少（世界 z 单位）
function droneHang(o) {
  if (o.bundle) return 0.9 * (o.packed ? 1 : 0.6) / ZS;
  if (o.env) return 0.4 / ZS;
  return 0.62 * (o.sized ? { S: 0.85, M: 1, L: 1.18 }[o.size] : 0.9) / ZS;
}
// 这件东西这会儿在不在空中（抓起之后、落地之前）：在空中的不进普通的前后排序，改由无人机层画
function droneAir(o) { return dronesOn() && !!o.fly && !!o.fly.drone && SIM.S.t - o.fly.t0 >= o.fly.drone.pick; }
function droneEdge(x, y) {                                                    // 楼外最近的一边，往外再出去两格
  const B = BOUNDS, m = 2, c = [[B.x0 - m, y, x - B.x0], [B.x1 + m, y, B.x1 - x], [x, B.y0 - m, y - B.y0], [x, B.y1 + m, B.y1 - y]];
  const e = c.sort((p, q) => p[2] - q[2])[0]; return { x: e[0], y: e[1], z: DRONE_Z };
}
function droneHome(d) {                                                       // 最近的、没人占也没人正往那飞的待命点
  const taken = new Set(DR.list.filter(o => o !== d && !o.ext && (o.st === 'idle' || o.st === 'return')).map(o => o.home));
  let best = -1, bd = Infinity;
  DRONE_HOMES.forEach((h, i) => { if (taken.has(i)) return; const dd = Math.hypot(h.x - d.x, h.y - d.y); if (dd < bd) { bd = dd; best = i; } });
  return best < 0 ? d.home : best;
}
function droneUpdate() {
  if (!dronesOn()) return;
  const S = SIM.S, T = S.t;
  if (!DR.list) DR.list = DRONE_HOMES.map((h, i) => ({ id: i, x: h.x, y: h.y, z: DRONE_Z, home: i, st: 'idle', job: null, ext: false, tilt: 0 }));
  const dt = Math.max(0, Math.min(0.5, T - DR.lastT)); DR.lastT = T;
  // 送完了（东西落地，或者半路改了去处）：空着飞回去；楼外来的飞出去
  for (const d of DR.list) if (d.job && d.job.o.fly !== d.job.f) {
    d.job = null;
    if (d.ext) { d.st = 'exit'; d.to = droneEdge(d.x, d.y); } else { d.st = 'return'; d.home = droneHome(d); }
  }
  // 新的一趟：配离东西最近的一架空闲的；都在忙就从楼外进来一架
  const busy = new Set(DR.list.filter(d => d.job).map(d => d.job.f));
  const todo = droneItems().filter(o => o.fly && o.fly.drone && !busy.has(o.fly)).sort((p, q) => p.fly.t0 - q.fly.t0);
  for (const o of todo) {
    const f = o.fly; let d = null, bd = Infinity;
    for (const c of DR.list) if (!c.job && !c.ext && (c.st === 'idle' || c.st === 'return')) { const dd = Math.hypot(c.x - f.x0, c.y - f.y0); if (dd < bd) { bd = dd; d = c; } }
    if (!d) { const e = droneEdge(f.x0, f.y0); d = { id: 100 + (++DR.seq), x: e.x, y: e.y, z: e.z, home: -1, st: 'job', ext: true, tilt: 0 }; DR.list.push(d); }
    d.st = 'job'; d.job = { o, f, from: { x: d.x, y: d.y, z: d.z }, t0: T };
  }
  for (const d of DR.list) {
    const px = d.x;
    if (d.job) {
      const { o, f } = d.job, g = f.drone, el = T - f.t0, top = o.z + droneHang(o);
      if (el < g.pick) {                                                       // 赶过去：很快，最后放慢对准
        const span = Math.max(1e-3, f.t0 + g.pick - d.job.t0), p = Math.min(1, (T - d.job.t0) / span), e = 1 - (1 - p) * (1 - p);
        const fr = d.job.from; d.x = fr.x + (o.x - fr.x) * e; d.y = fr.y + (o.y - fr.y) * e; d.z = fr.z + (top - fr.z) * e;
      } else {
        d.x = o.x; d.y = o.y; d.z = top;
        const rel = el - g.pick - g.carry; if (rel > 0) d.z += Math.min(1, rel / g.drop) * 0.25;   // 放下：松开夹爪往上一抬
      }
    } else if (d.st === 'return' || d.st === 'exit') {
      const t = d.st === 'exit' ? d.to : { ...DRONE_HOMES[d.home], z: DRONE_Z }, dx = t.x - d.x, dy = t.y - d.y, dz = t.z - d.z, L0 = Math.hypot(dx, dy, dz), s = DRONE_FAST * dt;
      if (L0 <= s) { d.x = t.x; d.y = t.y; d.z = t.z; if (d.st === 'exit') d.gone = true; else d.st = 'idle'; }
      else { d.x += dx / L0 * s; d.y += dy / L0 * s; d.z += dz / L0 * s; }
    }
    d.trail = (d.trail || []).filter(p => T - p.t < DRONE_TRAIL && p.t <= T);   // 载着东西时身后拖一道渐隐的航迹，眼睛跟得上它从哪来、往哪去
    if (d.job && T - d.job.f.t0 >= d.job.f.drone.pick && !(d.trail.length && d.trail[d.trail.length - 1].t === T)) d.trail.push({ x: d.x, y: d.y, z: d.z, t: T });
    const vx = dt > 0 ? (d.x - px) / dt : 0;                                  // 往哪边飞就往哪边前倾一点（最多 8 度）
    d.tilt += (Math.max(-0.14, Math.min(0.14, vx * 0.012)) - d.tilt) * Math.min(1, dt * 10);
  }
  DR.list = DR.list.filter(d => !d.gone);
}
function droneScale(d) { return d.job && d.job.o.bundle ? 1.4 : 1; }          // 周四的大包裹用大一号的
// 地上的影子：画在地面之后、家具和人之前，看得出它在高处
function droneShadows() {
  if (!dronesOn() || !DR.list) return;
  const u = cam.k;
  for (const d of DR.list) { const [sx, sy] = project(d.x, d.y, 0); artShadowAt(sx, sy, 0.2 * u * droneScale(d), 0.07 * u * droneScale(d), 0.2); }
}
// 空中那一层：吊着的东西和无人机，画在所有东西上面
function droneLayer() {
  if (!dronesOn() || !DR.list) return;
  const u = cam.k, it = artProp('common', 'drone'), T = SIM.S.t;
  ctx.save(); ctx.lineCap = 'round';
  for (const d of DR.list) for (let i = 1; i < (d.trail || []).length; i++) {
    const a = d.trail[i - 1], b = d.trail[i], [ax, ay] = project(a.x, a.y, a.z + 0.15), [bx, by] = project(b.x, b.y, b.z + 0.15);
    const al = 1 - (T - a.t) / DRONE_TRAIL, w = Math.max(3.5, u * 0.12);      // 航迹要一眼看得见：全景下 3.5 像素粗，留 1.2 秒
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
    ctx.globalAlpha = 0.7 * al; ctx.strokeStyle = '#fffdf7'; ctx.lineWidth = w + 3; ctx.stroke();   // 白边：深浅地面上都看得清
    ctx.globalAlpha = 0.92 * al; ctx.strokeStyle = '#FF9426'; ctx.lineWidth = w; ctx.stroke();
  }
  ctx.restore();
  for (const d of DR.list.slice().sort((p, q) => p.y - q.y)) {
    const o = d.job && droneAir(d.job.o) ? d.job.o : null;
    if (o) { if (o.bundle) drawBundle(o); else if (o.env) drawReq(o); else drawTicket(o); }
    const bob = d.st === 'idle' ? Math.sin(NOW * 2.6 + d.id * 1.7) * 0.05 : 0;
    const [sx, sy] = project(d.x, d.y, d.z + bob), sc = droneScale(d);
    ctx.save(); if (VIEW.follow && !(o && o.id === VIEW.follow)) ctx.globalAlpha = 0.6;
    ctx.translate(sx, sy); ctx.rotate(d.tilt);
    const wpx = Math.max(DRONE_W * u, DRONE_MIN_PX) * sc;                      // 机身在屏幕上多宽
    if (it) { const f = wpx / 86; artBlit(it.img, -it.anchor[0] * f, -it.anchor[1] * f, it.size[0] * f, it.size[1] * f); }
    else droneProc(wpx / 0.5);
    ctx.restore();
  }
}
// 图没到时程序画一个简单的小四旋翼：原点是夹爪
function droneProc(u) {
  const lw = Math.max(1, u * 0.035), by = -u * 0.2;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = ART_INK; ctx.lineWidth = lw * 1.4;
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, by); ctx.lineTo(s * u * 0.2, by - u * 0.05); ctx.stroke(); }
  for (const [x, y] of [[-0.21, -0.27], [0.21, -0.27], [-0.13, -0.32], [0.13, -0.32]]) {   // 四个转起来的桨：浅色半透明的扁圆盘
    ctx.beginPath(); ctx.ellipse(x * u, y * u, u * 0.11, u * 0.035, 0, 0, 7); ctx.fillStyle = 'rgba(235,240,250,.55)'; ctx.fill(); ctx.strokeStyle = 'rgba(74,59,79,.55)'; ctx.lineWidth = lw * 0.6; ctx.stroke();
  }
  rr(-u * 0.12, by - u * 0.08, u * 0.24, u * 0.13, u * 0.05); fillStroke('#fbf3e4', ART_INK, lw);
  ctx.fillStyle = '#FFA43C'; ctx.fillRect(-u * 0.12 + lw, by - u * 0.02, u * 0.24 - lw * 2, u * 0.03);
  ctx.strokeStyle = ART_INK; ctx.lineWidth = lw; ctx.beginPath();            // 夹爪
  ctx.moveTo(0, by + u * 0.05); ctx.lineTo(0, -u * 0.06); ctx.moveTo(-u * 0.05, 0); ctx.lineTo(-u * 0.03, -u * 0.06); ctx.lineTo(u * 0.03, -u * 0.06); ctx.lineTo(u * 0.05, 0); ctx.stroke();
}

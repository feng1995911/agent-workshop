// 画布基础：唯一的投影函数、方块、阴影。所有世界坐标都经过 project(x, y, z)（YS、ZS 在 camera.mjs）。
const INK = '#3a3340', SKIN = '#ffe3cc';
const cam = { x: 27, y: 12, k: 22 };
let ctx = null, W = 0, H = 0, NOW = 0;
function project(x, y, z = 0) { return [W / 2 + (x - cam.x) * cam.k, H / 2 + (y * YS - z * ZS - cam.y) * cam.k]; }
function unproject(sx, sy) { return [(sx - W / 2) / cam.k + cam.x, ((sy - H / 2) / cam.k + cam.y) / YS]; }

function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, Math.max(0, r)) : ctx.rect(x, y, w, h); }
function fillStroke(f, s, lw) { if (f) { ctx.fillStyle = f; ctx.fill(); } if (s) { ctx.strokeStyle = s; ctx.lineWidth = lw || 1; ctx.stroke(); } }
function shade(hex, f) { // f>0 变亮，f<0 变暗
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = n >> 8 & 255, b = n & 255;
  const m = v => Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f));
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}
function poly(pts, fill, stroke, lw) { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); fillStroke(fill, stroke, lw); }
// 落地影子：往右下方投一块
function shadow(x0, y0, x1, y1, h, a = 0.14) {
  const s = Math.min(1.2, 0.25 + h * 0.35);
  const P = [[x0 + 0.1, y1], [x1, y1], [x1, y0 + 0.1], [x1 + s * 0.6, y0 + 0.1 + s * 0.5], [x1 + s * 0.6, y1 + s * 0.5], [x0 + 0.1 + s * 0.6, y1 + s * 0.5]].map(([x, y]) => project(x, y, 0));
  poly(P, `rgba(60,45,30,${a})`);
}
// 带高度的方块：顶面亮、正面暗
function box(x0, y0, x1, y1, h, top, front, z0 = 0, line = 'rgba(58,51,64,.6)') {
  const a = project(x0, y0, z0 + h), b = project(x1, y1, z0 + h), c = project(x1, y1, z0);
  ctx.fillStyle = top; ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
  ctx.fillStyle = front; ctx.fillRect(a[0], b[1], c[0] - a[0], c[1] - b[1]);
  if (line) { ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.strokeRect(a[0], a[1], b[0] - a[0], c[1] - a[1]); ctx.beginPath(); ctx.moveTo(a[0], b[1]); ctx.lineTo(c[0], b[1]); ctx.stroke(); }
  return [a[0], a[1], c[0] - a[0], c[1] - a[1]];
}
// 实心家具：一种底色自动出明暗，落地的带影子
function solid(o, h, color, z0 = 0, noShadow) {
  if (!z0 && !noShadow) shadow(o.x0, o.y0, o.x1, o.y1, h);
  return box(o.x0, o.y0, o.x1, o.y1, h, shade(color, 0.22), shade(color, -0.12), z0);
}
// 竖在墙面或家具正面上的一块（屏幕、牌子）：x 范围、贴在 y 处、z 从 z0 到 z1
function face(x0, x1, y, z0, z1, fill, stroke, r = 0) {
  const a = project(x0, y, z1), b = project(x1, y, z0);
  rr(a[0], a[1], b[0] - a[0], b[1] - a[1], r * cam.k); fillStroke(fill, stroke, Math.max(1, cam.k * 0.05));
  return [a[0], a[1], b[0] - a[0], b[1] - a[1]];
}
function flat(x0, y0, x1, y1, fill, z = 0, stroke) { const a = project(x0, y0, z), b = project(x1, y1, z); ctx.fillStyle = fill; ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); } return [a[0], a[1], b[0] - a[0], b[1] - a[1]]; }
function ellipseAt(x, y, z, rx, ry, fill, stroke) { const [sx, sy] = project(x, y, z); ctx.beginPath(); ctx.ellipse(sx, sy, rx * cam.k, ry * cam.k * YS, 0, 0, Math.PI * 2); fillStroke(fill, stroke, 1.5); }
function text(s, sx, sy, size, color = INK, align = 'center', weight = 600) {
  ctx.font = `${weight} ${size}px system-ui,"Microsoft YaHei","PingFang SC",sans-serif`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, sx, sy);
}
function pill(s, sx, sy, size, bg, fg = INK, border = INK) {
  ctx.font = `700 ${size}px system-ui,"Microsoft YaHei",sans-serif`;
  const w = ctx.measureText(s).width + size * 0.9, h = size * 1.5;
  rr(sx - w / 2, sy - h / 2, w, h, h / 2); fillStroke(bg, border, Math.max(1, size / 9));
  text(s, sx, sy + 0.5, size, fg, 'center', 700); return [sx - w / 2, sy - h / 2, w, h];
}
function star(cx, cy, r, n, inner, fill, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) { const rad = i % 2 ? r * inner : r, a = rot + i * Math.PI / n; ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); }
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
// 地面淡格纹
function floorGrid(r, color) {
  ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = Math.ceil(r.x0); x < r.x1; x++) { const a = project(x, r.y0, 0), b = project(x, r.y1, 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  for (let y = Math.ceil(r.y0); y < r.y1; y++) { const a = project(r.x0, y, 0), b = project(r.x1, y, 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  ctx.stroke();
}

// 投影常数和默认全景镜头（纯函数，测试 T20 直接调用）。
import { BOUNDS } from './layout.mjs';

export const YS = 0.8, ZS = 0.9;   // 斜俯视：y 压扁、z 往上

// 给定画布宽高，返回让整栋楼完整、居中落在画布里的镜头 {x, y, k}
export function fitView(W, H, B = BOUNDS, pad = 12) {
  const py0 = B.y0 * YS - B.zTop * ZS, py1 = B.y1 * YS;
  const k = Math.min((W - pad * 2) / (B.x1 - B.x0), (H - pad * 2) / (py1 - py0));
  return { x: (B.x0 + B.x1) / 2, y: (py0 + py1) / 2, k };
}
// 地面动线上的箭头：每 FLOW_GAP 格一个，每秒往前走 FLOW_SPEED 格。
// 返回第一个箭头离路线起点多远：随时间变大，满一个间隔回到 0。箭头必须顺着 ①→⑨ 往前走，不能倒着退（测试 T47）。
export const FLOW_GAP = 3, FLOW_SPEED = 0.8;
export function flowArrowStart(now) { return (now * FLOW_SPEED) % FLOW_GAP; }
// 和 draw.js 里的 project 同一个公式，给测试算屏幕包围盒用
export function projectWith(cam, W, H, x, y, z = 0) { return [W / 2 + (x - cam.x) * cam.k, H / 2 + (y * YS - z * ZS - cam.y) * cam.k]; }

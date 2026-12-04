// 本机预览用的静态服务（只给自测截图用，不进成品，只绑本机）：
//   node tools/serve.mjs        → 第一版单文件 dist/flow-town.html
//   node tools/serve.mjs v2     → 第二版 v2/（index.html 加 assets/）
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, normalize, extname, sep } from 'node:path';
const v2 = process.argv[2] === 'v2', port = +(process.argv[3] || (v2 ? 8766 : 8765));
const base = fileURLToPath(new URL(v2 ? '../v2/' : '../dist/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.json': 'application/json' };
createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p === '/' || !v2) p = v2 ? '/index.html' : '/flow-town.html';
  const f = normalize(join(base, p));
  if (!f.startsWith(base.replace(/[\\/]$/, '') + sep) || !existsSync(f) || !statSync(f).isFile()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); s.end(readFileSync(f));
}).listen(port, '127.0.0.1');
console.log('pid', process.pid, 'port', port);

// 本机预览用的静态服务（只给自测截图用，不进成品）：node tools/serve.mjs
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
const f = new URL('../dist/flow-town.html', import.meta.url);
createServer((q, s) => { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); s.end(readFileSync(f)); }).listen(8765, '127.0.0.1');
console.log('pid', process.pid);

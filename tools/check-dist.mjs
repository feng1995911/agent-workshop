// 成品自检。node tools/check-dist.mjs
// 第一版 dist/flow-town.html：零外链、零位图、零本机信息、零凭据、没有不该出现的说法、脚本能解析、大小。
// 第二版 v2/（有才查）：网页零外链、零本机信息、零凭据、说法同上；总清单里的文件都在、都在 assets 里；脚本能解析；资源总量不超过 8 MB。
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, normalize, sep } from 'node:path';
const LOCAL = { 'X:\\': /[A-Za-z]:\\/g, 'X:/': /\b[A-Za-z]:\/(?!\/)/g, IP: /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g, localhost: /localhost/gi, '/Users/': /\/Users\//g, password: /password/gi,
  'token:/=': /token\s*[:=]/gi, 'Bearer ': /Bearer /g, 'sk-': /\bsk-[A-Za-z0-9]/g };
const LINKS = { 'http:': /http:/gi, 'https:': /https:/gi, '//cdn': /["'(]\/\//g };
// 第六版统一的叫法：手游同事会把「实机」读成真手机，说「进游戏实测」；「服务器」「施工单」。按字段查的在测试 T48 里
const WORDS = { '老板': /老板/g, '办公室': /办公室/g, '严格': /严格/g, '实机测试': /实机测试/g, '服务端': /服务端/g, '施工卡': /施工卡/g };
// 唯一放行的一条链接：鲸娘说明卡里的协议名（CC BY-NC-SA 4.0 要求附协议链接）。只是 <a> 链接，页面不从那里加载任何东西
const ALLOW = ['https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans'];
const count = (h, pats) => { let bad = 0; h = ALLOW.reduce((s, u) => s.split(u).join(''), h); for (const [k, re] of Object.entries(pats)) { const n = (h.match(re) || []).length; bad += n; console.log(k.padEnd(10), n); } return bad; };
// 画面那几份脚本（art、world、props、ui）测试不会去加载，语法错只有打开页面才看得见：这里把成品里的脚本解析一遍
const parse = h => { let n = 0; for (const m of h.matchAll(/<script>([\s\S]*?)<\/script>/g)) { try { new Function(m[1]); } catch (e) { n++; console.log('脚本语法错：' + e.message); } } console.log('脚本语法错 ', n); return n; };

let bad = 0;
console.log('== 第一版 dist/flow-town.html');
const h = readFileSync(new URL('../dist/flow-town.html', import.meta.url), 'utf8');
bad += count(h, { ...LINKS, ...LOCAL, '<img': /<img/gi, base64: /base64/gi, '.png': /\.png/gi, ...WORDS });
bad += parse(h);
if (!/const ART_MANIFEST = null;/.test(h)) { console.log('第一版带了贴图清单'); bad++; }
const kb = Buffer.byteLength(h) / 1024;
console.log('size KB   ', kb.toFixed(1)); if (kb >= 700) bad++;

const V2 = fileURLToPath(new URL('../v2/', import.meta.url));
if (existsSync(join(V2, 'index.html'))) {
  console.log('== 第二版 v2/');
  const h2 = readFileSync(join(V2, 'index.html'), 'utf8');
  bad += count(h2, { ...LINKS, ...LOCAL, base64: /base64/gi, ...WORDS });
  bad += parse(h2);
  const man = JSON.parse(readFileSync(join(V2, 'assets', 'manifest.json'), 'utf8'));
  const m = h2.match(/const ART_MANIFEST = (\{[\s\S]*?\});\n/);
  if (!m || JSON.stringify(JSON.parse(m[1])) !== JSON.stringify(man)) { console.log('网页里的清单和 assets/manifest.json 对不上'); bad++; }
  const files = [...Object.values(man.chars).flatMap(c => Object.values(c.poses)), ...Object.values(man.props).flatMap(g => Object.values(g.items).map(i => i.file)), ...Object.values(man.tiles)];
  let miss = 0;
  for (const f of files) {
    const p = normalize(join(V2, f));
    if (!f.startsWith('assets/') || f.includes('..') || !p.startsWith(join(V2, 'assets') + sep) || !existsSync(p)) { miss++; console.log('清单里的文件不在：' + f); continue; }
    const b = readFileSync(p); if (b.readUInt32BE(0) !== 0x89504e47) { miss++; console.log('不是 PNG：' + f); }
  }
  console.log('清单文件   ', files.length, '缺', miss); bad += miss;
  const walk = d => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
  const all = walk(join(V2, 'assets')), mb = all.reduce((s, p) => s + statSync(p).size, 0) / 1024 / 1024;
  const extra = all.filter(p => !p.endsWith('manifest.json') && !files.some(f => normalize(join(V2, f)) === p));
  if (extra.length) { console.log('清单外的文件：' + extra.length); bad += extra.length; }
  console.log('assets MB ', mb.toFixed(2)); if (mb > 8) bad++;
}
if (bad) { console.log('不通过：' + bad); process.exit(1); }
console.log('通过');

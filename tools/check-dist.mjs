// 成品自检：零外链、零位图、零本机信息、零凭据、没有不该出现的说法、脚本能解析、大小。node tools/check-dist.mjs
import { readFileSync } from 'node:fs';
const h = readFileSync(new URL('../dist/flow-town.html', import.meta.url), 'utf8');
const pats = {
  'http:': /http:/gi, 'https:': /https:/gi, 'X:\\': /[A-Za-z]:\\/g, IP: /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g, localhost: /localhost/gi, password: /password/gi,
  '<img': /<img/gi, base64: /base64/gi, 'token:/=': /token\s*[:=]/gi, 'Bearer ': /Bearer /g, 'sk-': /\bsk-[A-Za-z0-9]/g, '老板': /老板/g, '办公室': /办公室/g, '严格': /严格/g,
  // 第六版统一的叫法：手游同事会把「实机」读成真手机，说「进游戏实测」；「服务器」「施工单」。按字段查的在测试 T48 里
  '实机测试': /实机测试/g, '服务端': /服务端/g, '施工卡': /施工卡/g,
};
let bad = 0;
for (const [k, re] of Object.entries(pats)) { const n = (h.match(re) || []).length; bad += n; console.log(k.padEnd(10), n); }
// 画面那几份脚本（world、props、ui）测试不会去加载，语法错只有打开页面才看得见：这里把成品里的脚本解析一遍
let syntax = 0;
for (const m of h.matchAll(/<script>([\s\S]*?)<\/script>/g)) { try { new Function(m[1]); } catch (e) { syntax++; console.log('脚本语法错：' + e.message); } }
console.log('脚本语法错 ', syntax); bad += syntax;
const kb = Buffer.byteLength(h) / 1024;
console.log('size KB   ', kb.toFixed(1));
if (bad || kb >= 700) process.exit(1);

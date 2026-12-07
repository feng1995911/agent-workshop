// node build.mjs → dist/flow-town.html（第一版：单文件、零外链、不带贴图）
//               + v2/index.html、v2/assets/…（第二版：网页加资源目录，贴图从 art/ 按各份清单拷过去）
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, copyFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const rd = f => readFileSync(join(root, 'src', f), 'utf8');
const stripModule = s => s.split(/\r?\n/).filter(l => !/^\s*import\s/.test(l)).map(l => l.replace(/^export\s+/, '')).join('\n');

function page(manifest) {
  const content = JSON.parse(rd('content.zh.json'), (k, v) => k === 'src' ? undefined : v); // src 只供内部核对，不进成品
  const js = [
    `const C = ${JSON.stringify(content)};`,
    `const ART_MANIFEST = ${JSON.stringify(manifest)};`,
    stripModule(rd('params.mjs')),
    stripModule(rd('layout.mjs')),
    stripModule(rd('camera.mjs')),
    stripModule(rd('tags.mjs')),
    stripModule(rd('wrap.mjs')),
    stripModule(rd('sim.mjs')),
    stripModule(rd('eggs.mjs')),
    rd('draw.js'), rd('art.js'), rd('chars.js'), rd('props.js'), rd('drones.js'), rd('eggs.js'), rd('world.js'), rd('ui.js'),
  ].join('\n;\n');
  return rd('index.html')
    .replace('/*CSS*/', () => rd('style.css'))
    .replace('/*JS*/', () => `(function(){'use strict';\n${js.replace(/<\/script/gi, '<\\/script')}\n})();`);
}

// 第一版
const v1 = page(null);
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist', 'flow-town.html'), v1);
console.log('dist/flow-town.html', (Buffer.byteLength(v1) / 1024).toFixed(1) + ' KB');

// 第二版：读 art/ 下各份清单，文件在的才进总清单；图先压成 256 色调色板 PNG（art/tools/pack.py，缓存在 art/.packed/），再拷进 v2/assets/
const ART = join(root, 'art'), OUT = join(root, 'v2'), AS = join(OUT, 'assets');
const readJSON = f => { if (!existsSync(f)) return null; try { return JSON.parse(readFileSync(f, 'utf8')); } catch (e) { console.warn('skip ' + f + ': ' + e.message); return null; } };
const dirs = d => existsSync(d) ? readdirSync(d).filter(n => statSync(join(d, n)).isDirectory()) : [];
const safe = n => /^[A-Za-z0-9_.-]+$/.test(n) && !n.startsWith('.');
const man = { chars: {}, props: {}, tiles: {} }, copies = [];
const take = (src, rel) => { copies.push([src, join(AS, ...rel.split('/'))]); return 'assets/' + rel; };
for (const key of dirs(join(ART, 'chars'))) {
  const m = readJSON(join(ART, 'chars', key, 'manifest.json')); if (!m || !m.poses || !safe(key)) continue;
  const poses = {};
  for (const [pose, f] of Object.entries(m.poses)) { const src = join(ART, 'chars', key, f); if (safe(f) && existsSync(src)) poses[pose] = take(src, `chars/${key}/${f}`); }
  if (!Object.keys(poses).length) { console.warn(`chars/${key}: no pose file, drawn by code`); continue; }   // 同事只有 sit 一帧也收
  man.chars[key] = { frame: m.frame || [256, 256], footY: m.footY ?? 236, scale: m.scale ?? 1, flipWalk: !!m.flipWalk, ...(typeof m.of === 'string' && safe(m.of) ? { of: m.of } : {}), poses };   // of：它是谁的另一套造型
}
for (const room of dirs(join(ART, 'props'))) {
  const m = readJSON(join(ART, 'props', room, 'manifest.json')); if (!m || !Array.isArray(m.items) || !safe(room)) continue;
  const items = {};
  for (const it of m.items) { const src = join(ART, 'props', room, it.file || ''); if (it.file && safe(it.file) && existsSync(src)) items[it.name] = { file: take(src, `props/${room}/${it.file}`), size: it.size, foot: it.foot, anchor: it.anchor, ...(Array.isArray(it.seats) ? { seats: it.seats } : {}), ...(Array.isArray(it.plate) ? { plate: it.plate } : {}), ...(Array.isArray(it.lamp) ? { lamp: it.lamp } : {}),
    ...(Array.isArray(it.stickers) ? { stickers: it.stickers, stickerSize: it.stickerSize ?? 28 } : {}) }; }   // 长桌上笔记本贴纸的中心（图里的像素）和边长
  man.props[room] = { cell: m.cell || 128, items };
}
for (const name of ['mint_mat', 'esd_blue', 'peach_carpet', 'corridor', 'feishu_floor', 'plan_floor', 'lounge_floor', 'data_floor', 'gate_floor', 'queue_floor', 'lab_floor', 'review_floor', 'dock_floor', 'master_floor', 'archive_floor', 'receipt_floor']) {
  const src = join(ART, 'tiles', name + '.png'); if (existsSync(src)) man.tiles[name] = take(src, `tiles/${name}.png`);
}
// 压缩：调得到 python 和 PIL 就先压，拷进去的是压过的；调不到就照旧拷原图，打一行提示
const rawBytes = copies.reduce((s, [src]) => s + statSync(src).size, 0);
const rels = copies.map(([src]) => relative(ART, src).replace(/\\/g, '/'));
let packed = null;
for (const py of [process.env.PYTHON, 'python', 'python3', 'py'].filter(Boolean)) {
  const r = spawnSync(py, [join(ART, 'tools', 'pack.py')], { input: JSON.stringify(rels), encoding: 'utf8', maxBuffer: 16 << 20 });
  if (r.error || r.status === null) continue;                               // 这个名字调不到，换下一个
  if (r.status === 0) { try { packed = JSON.parse(r.stdout); } catch { packed = null; } if (r.stderr) process.stdout.write(r.stderr); }
  else console.warn(`pack.py 没跑成（${py} 退出码 ${r.status}${r.status === 3 ? '，没有 PIL' : ''}）`);
  break;
}
if (!packed) console.warn('没压缩：调不到 python 或没有 PIL，照旧拷原图（pip install pillow 后重新构建即可压缩）');
rmSync(OUT, { recursive: true, force: true });
copies.forEach(([src, dst], i) => { const p = packed && packed[rels[i]]; mkdirSync(dirname(dst), { recursive: true }); copyFileSync(p ? join(ART, ...p.split('/')) : src, dst); });
writeFileSync(join(AS, 'manifest.json'), JSON.stringify(man, null, 1));
const v2 = page(man);
writeFileSync(join(OUT, 'index.html'), v2);
const bytes = copies.reduce((s, [, d]) => s + statSync(d).size, 0);
console.log('v2/index.html', (Buffer.byteLength(v2) / 1024).toFixed(1) + ' KB;', copies.length, 'images', (bytes / 1024 / 1024).toFixed(2) + ' MB' + (packed ? ` (raw ${(rawBytes / 1024 / 1024).toFixed(2)} MB)` : '') + ';',
  Object.keys(man.chars).length, 'chars,', Object.values(man.props).reduce((s, g) => s + Object.keys(g.items).length, 0), 'props,', Object.keys(man.tiles).length, 'tiles');

// node build.mjs → dist/flow-town.html（单文件、零外链）
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const rd = f => readFileSync(join(root, 'src', f), 'utf8');
const stripModule = s => s.split(/\r?\n/).filter(l => !/^\s*import\s/.test(l)).map(l => l.replace(/^export\s+/, '')).join('\n');

const content = JSON.parse(rd('content.zh.json'), (k, v) => k === 'src' ? undefined : v); // src 只供内部核对，不进成品
const js = [
  `const C = ${JSON.stringify(content)};`,
  stripModule(rd('params.mjs')),
  stripModule(rd('layout.mjs')),
  stripModule(rd('camera.mjs')),
  stripModule(rd('tags.mjs')),
  stripModule(rd('sim.mjs')),
  rd('draw.js'), rd('chars.js'), rd('props.js'), rd('world.js'), rd('ui.js'),
].join('\n;\n');
const html = rd('index.html')
  .replace('/*CSS*/', () => rd('style.css'))
  .replace('/*JS*/', () => `(function(){'use strict';\n${js.replace(/<\/script/gi, '<\\/script')}\n})();`);
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist', 'flow-town.html'), html);
console.log('dist/flow-town.html', (Buffer.byteLength(html) / 1024).toFixed(1) + ' KB');

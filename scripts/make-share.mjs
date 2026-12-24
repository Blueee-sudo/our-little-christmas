// 生成可上传的网站文件夹：不含原始照片和占位插画。用 npm run share 运行。
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = path.join(root, 'dist'), site = path.join(root, '分享', '网站');
if (path.dirname(path.dirname(site)) !== root) throw new Error('Invalid output path');
await fs.rm(site, { recursive: true, force: true });
const skip = new Set(['photos', 'demo-photos']);
await fs.cp(dist, site, { recursive: true, filter: s => !skip.has(path.relative(dist, s).split(path.sep)[0]) });
const files = (await fs.readdir(site, { recursive: true, withFileTypes: true })).filter(f => f.isFile());
const sizes = await Promise.all(files.map(async f => (await fs.stat(path.join(f.parentPath, f.name))).size));
console.log(`上传包：${files.length} 个文件，共 ${(sizes.reduce((a, b) => a + b, 0) / 1048576).toFixed(1)} MB，最大 ${(Math.max(...sizes) / 1048576).toFixed(1)} MB`);
if (process.platform === 'win32') {
  const zip = path.join(root, '分享', 'our-little-christmas.zip');
  await fs.rm(zip, { force: true });
  execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-a', '-cf', zip, ...(await fs.readdir(site))], { cwd: site });
  console.log('压缩包：' + zip);
}

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
sharp.cache({ files: 0 });
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const notesFile = '照片背面文字.txt';
const header = /^【\s*\d+\s*】\s*(.+\.(?:jpe?g|png|webp))\s*$/i;
const intro = ['# 照片背面的文字', '# 写在每张照片的【编号】下面就可以，能换行，也可以写表情。留空就只显示落款。', '# “地点：”后面写照片的地点，留空就不显示。', '# 编号和网站里放大照片时显示的数字一致。请不要改动【编号】那一行。', '# 写完按 Ctrl+S 保存。', ''].join('\r\n');
/** 记事本可能存成 UTF-8 或 GBK，两种都能读。 */
function decode(buffer) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); } catch { return new TextDecoder('gb18030').decode(buffer); }
}
export function parseNotes(text) {
  const notes = {}; let current = null;
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(header);
    if (match) notes[current = match[1].trim()] = [];
    else if (current) notes[current].push(line.trimEnd());
  }
  return Object.fromEntries(Object.entries(notes).map(([id, lines]) => [id, lines.join('\n').trim()]));
}
/** 从一段背面文字里取出“地点：”那一行。 */
export function splitPlace(note = '') {
  let place = '';
  const text = note.split('\n').filter(line => { const m = line.match(/^\s*地点\s*[：:](.*)$/); if (m) place = m[1].trim(); return !m; }).join('\n').trim();
  return { text, place };
}
/** 读取背面文字并写入清单；缺少的照片会补到文件末尾，已写的内容不会改动。 */
export async function applyNotes(projectRoot = root, manifest = null) {
  const file = path.join(projectRoot, notesFile), target = path.join(projectRoot, 'public/prepared/manifest.json');
  const entries = manifest ?? JSON.parse(await fs.readFile(target, 'utf8'));
  let text = '';
  try { text = decode(await fs.readFile(file)); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const notes = parseNotes(text);
  const missing = entries.map((p, i) => [p.id, i]).filter(([id]) => !(id in notes));
  if (missing.length) await fs.writeFile(file, (text ? text.trimEnd() + '\r\n\r\n' : intro + '\r\n') + missing.map(([id, i]) => `【${String(i + 1).padStart(2, '0')}】${id}\r\n地点：\r\n\r\n\r\n`).join(''));
  for (const p of entries) {
    const { text: back, place } = splitPlace(notes[p.id]);
    if (back) p.back = back; else delete p.back;
    if (place) p.place = place; else delete p.place;
  }
  await fs.writeFile(target, JSON.stringify(entries, null, 2));
  return entries;
}
export async function preparePhotos(projectRoot = root) {
  const input = path.join(projectRoot, 'public/photos');
  const output = path.join(projectRoot, 'public/prepared');
  await fs.mkdir(input, { recursive: true });
  await fs.mkdir(output, { recursive: true });
  const files = (await fs.readdir(input)).filter(f => /\.(jpe?g|png|webp)$/i.test(f)).sort((a,b) => a.localeCompare(b, 'en', { numeric: true }));
  let overrides = {};
  try { overrides = JSON.parse(await fs.readFile(path.join(projectRoot, 'src/data/photo-overrides.private.json'), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const manifest = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const source = path.join(input, file);
    const stem = `memory-${String(i + 1).padStart(3, '0')}`;
    // rotate() 按 EXIF 纠正方向。默认不保留任何 metadata，不修改原始文件。
    const big = await sharp(source).rotate().resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true }).webp({ quality: 86 }).toFile(path.join(output, `${stem}.webp`));
    await sharp(source).rotate().resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(output, `${stem}-thumb.webp`));
    manifest.push({ id: file, src: `/prepared/${stem}.webp`, thumb: `/prepared/${stem}-thumb.webp`, width: big.width, height: big.height, album: 'shared', ...overrides[file] });
  }
  const expected = new Set(['.gitkeep', 'manifest.json', ...manifest.flatMap(p => [path.basename(p.src), path.basename(p.thumb)])]);
  // 仅删除生成目录内、明确由本脚本生成的过期文件。
  for (const file of await fs.readdir(output)) if (/^memory-\d+(-thumb)?\.webp$/.test(file) && !expected.has(file)) await fs.unlink(path.join(output, file));
  return applyNotes(projectRoot, manifest);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(`已准备 ${(await preparePhotos()).length} 张照片；原始文件未改动。`);

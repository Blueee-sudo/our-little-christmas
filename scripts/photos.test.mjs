import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import sharp from 'sharp';
import {preparePhotos,applyNotes,notesFile} from './prepare-photos.mjs';
test('photo import preserves originals, corrects EXIF orientation, strips metadata and discovers formats',async()=>{
 const base=await fs.mkdtemp(path.join(os.tmpdir(),'christmas-photo-test-'));
 try{
  const input=path.join(base,'public/photos');await fs.mkdir(input,{recursive:true});
  await fs.mkdir(path.join(base,'src/data'),{recursive:true});
  await fs.writeFile(path.join(base,'src/data/photo-overrides.private.json'),JSON.stringify({'02.jpg':{caption:'A test caption'}}));
  const original=await sharp({create:{width:120,height:80,channels:3,background:'#789c8a'}}).jpeg().withMetadata({orientation:6,exif:{IFD0:{Artist:'private-test-metadata'}}}).toBuffer();
  await fs.writeFile(path.join(input,'02.jpg'),original);
  for(const [name,format] of [['01.PNG','png'],['10.jpeg','jpeg'],['03.webp','webp']]) await sharp({create:{width:60,height:100,channels:3,background:'#c5b98c'}}).toFormat(format).toFile(path.join(input,name));
  const manifest=await preparePhotos(base);assert.equal(manifest.length,4);assert.deepEqual(manifest.map(p=>p.id),['01.PNG','02.jpg','03.webp','10.jpeg']);
  const entry=manifest[1];assert.equal(entry.width,80);assert.equal(entry.height,120);assert.equal(entry.caption,'A test caption');
  const output=await sharp(await fs.readFile(path.join(base,'public',entry.src))).metadata();assert.equal(output.exif,undefined);assert.equal(output.icc,undefined);assert.equal(output.orientation,undefined);
  assert.deepEqual(await fs.readFile(path.join(input,'02.jpg')),original);
  // 背面文字：自动生成模板；填写后写入清单；再次处理不会改动已写内容；GBK 编码也能读。
  const notes=path.join(base,notesFile),blank=await fs.readFile(notes,'utf8');assert.match(blank,/【02】02\.jpg/);assert.equal(entry.back,undefined);
  const filled=blank.replace('【02】02.jpg\r\n','【02】02.jpg\r\n第一行\r\n\r\n第二行\r\n');await fs.writeFile(notes,filled);
  assert.equal((await applyNotes(base))[1].back,'第一行\n\n第二行');assert.equal(await fs.readFile(notes,'utf8'),filled);
  await fs.writeFile(notes,Buffer.concat([Buffer.from([0xa1,0xbe]),Buffer.from('02'),Buffer.from([0xa1,0xbf]),Buffer.from('02.jpg\r\n'),Buffer.from([0xc4,0xe3,0xba,0xc3])]));assert.equal((await applyNotes(base))[1].back,'你好');assert.match(await fs.readFile(notes,'utf8'),/02\.jpg\r\n你好[\s\S]*【01】01\.PNG/);
  // 地点单独成栏，不混进正文；留空则没有。
  assert.equal(entry.place,undefined);await fs.writeFile(notes,'【02】02.jpg\r\n地点： 海边 \r\n你好\r\n\r\n【01】01.PNG\r\n地点：\r\n');const placed=await applyNotes(base);assert.equal(placed[1].place,'海边');assert.equal(placed[1].back,'你好');assert.equal(placed[0].place,undefined);assert.equal(placed[0].back,undefined);
  await fs.unlink(path.join(input,'10.jpeg'));await preparePhotos(base);await assert.rejects(fs.access(path.join(base,'public/prepared/memory-004.webp')));
 }finally{
  if(path.dirname(base)===path.resolve(os.tmpdir())&&path.basename(base).startsWith('christmas-photo-test-'))await fs.rm(base,{recursive:true,force:true,maxRetries:5,retryDelay:100});
 }
});

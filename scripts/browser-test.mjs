import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const base=process.env.PREVIEW_URL||'http://127.0.0.1:5173';
await fs.mkdir('test-results',{recursive:true});
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling']});
const report={browser:await browser.version(),method:'Windows Edge headless; simulated viewports, not physical mobile devices',viewports:[],checks:[],errors:[],failedRequests:[]};
const observe=page=>{page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)report.failedRequests.push({url:r.url(),status:r.status()});});};
const shot=async(page,name)=>{await page.screenshot({path:`test-results/${name}.png`});console.log(`Screenshot: ${name}`);};
const enter=async page=>{await page.goto(base,{waitUntil:'networkidle'});await page.getByRole('button',{name:'Skip',exact:true}).click();await page.waitForTimeout(2000);};
const close=async page=>{await page.keyboard.press('Escape');await page.waitForTimeout(400);};
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});observe(page);await enter(page);await shot(page,'tree-1440x900');
 await page.mouse.move(720,400);await page.mouse.down();await page.mouse.move(1000,400,{steps:16});await page.mouse.up();await page.waitForTimeout(800);await shot(page,'tree-side');
 await page.mouse.move(720,400);await page.mouse.down();await page.mouse.move(1000,400,{steps:16});await page.mouse.up();await page.waitForTimeout(800);await shot(page,'tree-back');
 await page.mouse.move(720,400);await page.mouse.wheel(0,-390);await page.waitForTimeout(1200);await shot(page,'tree-details');report.checks.push('Mouse drag rotates; wheel zooms; no accidental photo modal during drag');assert.equal(await page.getByRole('dialog').count(),0);
 await page.reload({waitUntil:'networkidle'});await page.getByRole('button',{name:'Skip',exact:true}).click();await page.waitForTimeout(1200);
 await page.getByRole('button',{name:/memories/}).click();await page.getByRole('button',{name:'查看第 1 张照片',exact:true}).click();await page.waitForTimeout(800);await shot(page,'photo-viewer');
 const first=await page.locator('.large-polaroid img').getAttribute('src');await page.keyboard.press('ArrowRight');await page.waitForTimeout(650);assert.notEqual(await page.locator('.large-polaroid img').getAttribute('src'),first);await page.keyboard.press('ArrowLeft');assert.equal(await page.locator('.large-polaroid img').getAttribute('src'),first);await close(page);assert.equal(await page.getByRole('dialog').count(),0);report.checks.push('Gallery, full-resolution photo, keyboard arrows, Escape close');
 await page.getByRole('button',{name:'Galaxy',exact:true}).click();await page.waitForTimeout(2600);await shot(page,'galaxy');assert.equal(await page.getByRole('button',{name:'Galaxy',exact:true}).getAttribute('aria-pressed'),'true');
 await page.getByRole('button',{name:'Together',exact:true}).click();await page.waitForTimeout(2600);await shot(page,'together');
 await page.getByRole('button',{name:'Tree',exact:true}).click();await page.waitForTimeout(2400);report.checks.push('Tree → Galaxy → Together → Tree transitions');
 await page.getByRole('button',{name:'打开礼物菜单'}).click();await page.getByRole('button',{name:/Christmas Wishes/}).click();await page.waitForTimeout(1000);await shot(page,'wish-card');const wish=await page.locator('.wish-chinese').textContent();await page.getByRole('button',{name:'再抽一次'}).click();assert.notEqual(await page.locator('.wish-chinese').textContent(),wish);
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'保存祝福'}).click();const d=await download;await d.saveAs('test-results/wish-card-export.png');await close(page);report.checks.push('Gift wishes, nonrepeating redraw, PNG export download');
 await page.getByRole('button',{name:'阅读圣诞信件'}).click();await page.waitForTimeout(600);await shot(page,'christmas-letter');assert.match(await page.locator('.letter-body').textContent(),/Dear friends/);await close(page);
 await page.getByRole('button',{name:'打开礼物菜单'}).click();await page.getByRole('button',{name:/Our Memories 把/}).click();await page.waitForTimeout(1100);await shot(page,'memories-slideshow');await page.getByRole('button',{name:'暂停回忆相册'}).click();const paused=await page.locator('.large-polaroid img').getAttribute('src');await page.waitForTimeout(4200);assert.equal(await page.locator('.large-polaroid img').getAttribute('src'),paused);await page.getByRole('button',{name:'继续回忆相册'}).click();await page.waitForTimeout(4100);assert.notEqual(await page.locator('.large-polaroid img').getAttribute('src'),paused);await close(page);report.checks.push('Letter opens; slideshow pause and continue');
 await page.getByRole('button',{name:'打开礼物菜单'}).click();await page.getByRole('button',{name:/A Little Surprise/}).click();await page.waitForTimeout(2300);await shot(page,'fireworks');assert.equal(await page.getByText('See you in 2027!').count(),1);await page.waitForTimeout(6500);
 await page.getByRole('button',{name:'切换粉色主题'}).click();await page.waitForTimeout(2200);await shot(page,'pink-christmas');await page.getByRole('button',{name:'纯净观赏模式'}).click();await page.waitForTimeout(1000);await shot(page,'clean-view');await page.getByRole('button',{name:'显示界面'}).click();await page.getByRole('button',{name:'切换经典主题'}).click();report.checks.push('Surprise fireworks, pink theme and clean viewing mode');
 assert.equal(await page.getByRole('button',{name:'播放音乐'}).count(),0);report.checks.push('Without an audio file the music button stays hidden');
 await page.close();
 for(const [width,height] of [[1920,1080],[1440,900],[1366,768],[430,932],[390,844],[375,812],[360,800]]){
  const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,isMobile:width<700,hasTouch:width<700});observe(p);await enter(p);await p.waitForTimeout(900);await shot(p,`viewport-${width}x${height}`);
  const layout=await p.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,canvas:document.querySelector('canvas')?.getBoundingClientRect().toJSON(),stats:window.__christmas?.stats()}));assert.equal(layout.overflow,false);
  if(width===390){await p.getByRole('button',{name:/memories/}).tap();await p.getByRole('button',{name:'查看第 1 张照片',exact:true}).tap();await p.waitForTimeout(650);await shot(p,'mobile-photo');await p.getByRole('button',{name:'下一张照片'}).tap();assert.match(await p.locator('.large-polaroid img').getAttribute('src'),/02.svg/);await close(p);await p.getByRole('button',{name:'打开礼物菜单'}).tap();await p.getByRole('button',{name:/Christmas Wishes/}).tap();await p.waitForTimeout(950);await shot(p,'mobile-wish');await close(p);report.checks.push('390px touch targets, photo navigation and gift card');}
  report.viewports.push({width,height,...layout});await p.close();
 }
 const reduced=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});observe(reduced);await reduced.goto(base,{waitUntil:'networkidle'});await reduced.getByRole('button',{name:'打开圣诞信封'}).click();await reduced.waitForTimeout(500);assert.equal(await reduced.locator('.intro').count(),0);report.checks.push('Reduced-motion intro skips long animation');await reduced.close();
 console.log(JSON.stringify(report,null,2));
}catch(error){report.errors.push(error.stack);console.error(error);process.exitCode=1;}finally{await fs.writeFile('test-results/report.json',JSON.stringify(report,null,2));await browser.close();}

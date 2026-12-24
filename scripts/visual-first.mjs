import {chromium} from 'playwright';
import fs from 'node:fs/promises';
await fs.mkdir('test-results',{recursive:true});
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling']});
const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
try{
 await page.goto('http://127.0.0.1:5173',{waitUntil:'networkidle'});await page.getByRole('button',{name:'打开圣诞信封'}).waitFor();await page.waitForTimeout(1500);await page.screenshot({path:'test-results/first-intro.png'});
 await page.getByRole('button',{name:'打开圣诞信封'}).click({force:true});await page.waitForTimeout(9000);await page.screenshot({path:'test-results/first-tree.png'});
 console.log(JSON.stringify({errors,stats:await page.evaluate(()=>window.__christmas?.stats())},null,2));
}finally{await browser.close();}

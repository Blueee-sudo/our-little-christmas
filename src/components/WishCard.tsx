import { useEffect, useState } from 'react';
import { Download, Shuffle, Snowflake } from 'lucide-react';
import { wishes } from '../data/wishes';
function randomExcept(previous:number){if(wishes.length<2)return 0;const n=Math.floor(Math.random()*(wishes.length-1));return n>=previous?n+1:n;}
export function WishCard(){
 const [index,setIndex]=useState(()=>Math.floor(Math.random()*wishes.length)),[png,setPng]=useState('');
 useEffect(()=>()=>{if(png)URL.revokeObjectURL(png);},[png]);
 const save=async()=>{
  await document.fonts.ready;const c=document.createElement('canvas');c.width=1080;c.height=1440;const ctx=c.getContext('2d')!;
  ctx.fillStyle='#f4eddf';ctx.fillRect(0,0,1080,1440);ctx.strokeStyle='#b68d4f';ctx.lineWidth=3;ctx.strokeRect(55,55,970,1330);ctx.lineWidth=1;ctx.strokeRect(70,70,940,1300);
  for(const [cx,cy] of [[125,125],[955,125],[125,1315],[955,1315]]){ctx.strokeStyle='#64715a';for(let j=0;j<8;j++){const angle=j*Math.PI/4;ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx+Math.cos(angle)*32,cy+Math.sin(angle)*32);ctx.stroke();}}
  ctx.textAlign='center';ctx.fillStyle='#8a6738';ctx.font='24px "Cormorant Garamond", Georgia';ctx.fillText('OUR LITTLE CHRISTMAS · 2026',540,250);
  ctx.fillStyle='#324337';ctx.font='90px "Great Vibes", cursive';ctx.fillText('A wish for you',540,440);
  const lines:string[]=[];let line='';ctx.font='44px "Noto Serif SC", "Songti SC", SimSun, serif';
  for(const ch of wishes[index]){if(ctx.measureText(line+ch).width>770){lines.push(line);line=ch;}else line+=ch;}if(line)lines.push(line);
  lines.forEach((l,i)=>ctx.fillText(l,540,665+i*85));ctx.font='italic 32px "Cormorant Garamond", Georgia';ctx.fillStyle='#8a6738';ctx.fillText('May your days be merry & bright.',540,1015);
  ctx.font='60px "Great Vibes", cursive';ctx.fillText('With love, Lan',540,1185);ctx.font='24px "Cormorant Garamond", Georgia';ctx.fillText('MERRY CHRISTMAS',540,1280);
  const blob=await new Promise<Blob|null>(resolve=>c.toBlob(resolve,'image/png'));if(!blob)return;const url=URL.createObjectURL(blob);setPng(url);const a=document.createElement('a');a.href=url;a.download='Christmas-Wish-2026.png';a.click();
 };
 return <div className="wish-content"><article className="wish-paper" key={index}><span className="paper-corner corner-a"/><span className="paper-corner corner-b"/><span className="paper-corner corner-c"/><span className="paper-corner corner-d"/><Snowflake size={33} strokeWidth={1}/><span className="eyebrow">CHRISTMAS WISHES · 2026</span><h2>A wish for you</h2><p className="wish-chinese">{wishes[index]}</p><p className="wish-english">May your days be merry & bright.</p><span className="signature">With love, Lan ♡</span><span className="wish-number">Nº {String(index+1).padStart(2,'0')} / {wishes.length}</span></article><div className="paper-actions"><button className="paper-action" onClick={()=>{setPng('');setIndex(randomExcept(index));}}><Shuffle size={16}/> 再抽一次</button><button className="paper-action" onClick={save}><Download size={16}/> 保存祝福</button></div>{png&&<div className="save-preview"><p>已生成图片。如果浏览器没有下载，请长按下图保存。</p><a href={png} download="Christmas-Wish-2026.png"><img src={png} alt="可长按保存的圣诞祝福卡"/></a></div>}</div>;
}

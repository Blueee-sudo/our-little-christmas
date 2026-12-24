import fs from 'node:fs/promises';
import path from 'node:path';
const dir=path.resolve('public/demo-photos');await fs.mkdir(dir,{recursive:true});
for(let i=0;i<18;i++){
 const palettes=[['#123b42','#c6d4ce','#d7b46e'],['#4d2431','#d9c0af','#edcf8c'],['#243747','#b9c8cd','#e0c594'],['#394842','#c6c8af','#d6ac66'],['#353144','#c9bfca','#e6c4a0'],['#57413b','#d9c7b8','#e1bd7f']];
 const [sky,snow,gold]=palettes[i%6];let art='';
 for(let s=0;s<45;s++){const x=(s*71+i*13)%600,y=(s*s*19)%400;art+=`<circle cx="${x}" cy="${y}" r="${s%3===0?2:1}" fill="#fff9ea" opacity="${.2+s%4*.12}"/>`;}
 if(i%3===0){for(let k=0;k<9;k++){let x=k*85-50,y=260+(k*39)%90,w=45+(k*13)%30;art+=`<path d="M${x} ${y-180}l${w} 110h-${w*.4}l${w*.6} 65H${x-w}l${w*.6}-65h-${w*.4}Z" fill="${k%2?'#0c292d':'#23403d'}"/><path d="M${x} ${y-180}l${w*.38} 46h-${w*.76}Z" fill="${snow}" opacity=".8"/>`;}}
 else if(i%3===1){for(let k=0;k<5;k++){let x=k*130-35,y=240+(k*17)%45;art+=`<path d="M${x} ${y}h110v130H${x}Z" fill="${k%2?'#5d3436':'#c0a58a'}"/><path d="M${x-12} ${y}l67-70 67 70Z" fill="${snow}"/><path d="M${x+41} ${y+60}h30v70h-30Z" fill="#24353b"/><g fill="${gold}"><path d="M${x+15} ${y+20}h22v25h-22Z"/><path d="M${x+75} ${y+20}h22v25h-22Z"/></g>`;}}
 else {art+=`<path d="M0 310Q150 190 300 300T600 270V480H0Z" fill="#728b8d"/><path d="M0 350Q180 260 390 340T650 320V480H0Z" fill="${snow}"/><ellipse cx="300" cy="386" rx="190" ry="24" fill="#56787f" opacity=".5"/><path d="M210 334q85-120 170 0M226 334v-40m30 34v-52m30 46v-55m30 54v-55m30 61v-51m22 59v-40" fill="none" stroke="#3c4a48" stroke-width="8"/>`;}
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="480" viewBox="0 0 600 480"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset="1" stop-color="#7a8581"/></linearGradient><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope=".12"/></feComponentTransfer><feBlend in="SourceGraphic" mode="soft-light"/></filter></defs><g filter="url(#grain)"><path fill="url(#sky)" d="M0 0H600V480H0Z"/><circle cx="${420-i%4*45}" cy="100" r="32" fill="${gold}" opacity=".9"/>${art}<path d="M0 405Q140 370 295 404T600 390V480H0Z" fill="${snow}"/><path d="M20 453H580" stroke="${sky}" opacity=".2"/></g><text x="300" y="462" text-anchor="middle" fill="${sky}" font-family="Georgia,serif" font-size="13" letter-spacing="4">WINTER STUDY · ${String(i+1).padStart(2,'0')} · ILLUSTRATION</text></svg>`;
 await fs.writeFile(path.join(dir,`${String(i+1).padStart(2,'0')}.svg`),svg);
}
console.log('18 original winter illustrations created.');

import fs from 'node:fs/promises';
import path from 'node:path';
const target=path.resolve('public/mediapipe');
await fs.mkdir(target,{recursive:true});
await fs.cp('node_modules/@mediapipe/tasks-vision/wasm',path.join(target,'wasm'),{recursive:true});
const file=path.join(target,'hand_landmarker.task');
try{await fs.access(file);console.log('本地手势模型已存在。');}catch{
 const response=await fetch('https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',{signal:AbortSignal.timeout(60000)});
 if(!response.ok)throw new Error(`模型下载失败：${response.status}`);
 await fs.writeFile(file,new Uint8Array(await response.arrayBuffer()));console.log('已保存官方 MediaPipe 模型及本地 WASM。');
}

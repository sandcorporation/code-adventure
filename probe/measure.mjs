// 사용: CHROME=<chrome-headless-shell> node measure.mjs   (mirror/ 가 있어야 함: run.sh 가 받는다)
import {chromium} from 'playwright';
import http from 'node:http';import fs from 'node:fs';import zlib from 'node:zlib';import path from 'node:path';
const MIME={'.html':'text/html','.js':'text/javascript','.wasm':'application/wasm','.json':'application/json','.java':'text/plain'};
let served=[];
const srv=http.createServer((q,r)=>{
  const u=decodeURIComponent(q.url.split('?')[0]);
  const f=u==='/page.html'?'page.html':u.startsWith('/src/')?path.join('src',u.slice(5)):path.join('mirror',u);
  if(!fs.existsSync(f)){r.writeHead(404);return r.end()}
  const raw=fs.readFileSync(f), gz=zlib.gzipSync(raw);
  served.push({url:u,raw:raw.length,gzip:gz.length});
  r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream','content-encoding':'gzip','cache-control':'no-store'});r.end(gz);
}).listen(0);
await new Promise(r=>srv.on('listening',r));
const base=`http://127.0.0.1:${srv.address().port}`;
const med=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
const rng=a=>`${Math.min(...a).toFixed(0)}–${Math.max(...a).toFixed(0)}`;
const REPEAT=+process.env.REPEAT||3, rates=[4,1];
const out={};
for(const mode of ['javac','full']){
 for(const rate of rates){
  const runs=[];
  for(let i=0;i<REPEAT;i++){
    served=[];
    const b=await chromium.launch({executablePath:process.env.CHROME});
    const ctx=await b.newContext();            // 새 컨텍스트 = 빈 캐시
    const p=await ctx.newPage();
    const cdp=await ctx.newCDPSession(p);
    await cdp.send('Emulation.setCPUThrottlingRate',{rate});
    const t=Date.now();
    await p.goto(base+'/page.html');
    await p.waitForFunction(()=>window.ready===true,null,{timeout:300000});
    if(mode==='full')await p.evaluate(()=>window.needTeaVM());
    const readyWall=Date.now()-t;
    const times=[];let ok=true,wasm=0;
    for(let k=0;k<5;k++){const r=await p.evaluate(m=>m==='full'?window.full():Promise.resolve(window.javac()),mode);times.push(r.ms);ok=ok&&r.ok;wasm=r.wasmBytes||wasm}
    const dl=served.filter(s=>!s.url.startsWith('/src/')&&s.url!=='/page.html');
    runs.push({readyWall,first:times[0],fifth:times[4],ok,wasm,raw:dl.reduce((a,s)=>a+s.raw,0),gzip:dl.reduce((a,s)=>a+s.gzip,0),files:dl});
    await b.close();
  }
  out[`${mode}/${rate}x`]=runs;
 }
}
srv.close();
fs.writeFileSync('result.json',JSON.stringify(out,null,1));
const MB=n=>(n/1048576).toFixed(2)+' MB';
console.log('| 경로 | CPU | 첫 내려받기 전송(gzip) | 압축 전 | 첫 컴파일(ms) | 다섯째(ms) | 준비까지 벽시계(ms) |\n|---|---|---|---|---|---|---|');
for(const [k,runs] of Object.entries(out)){
  const [m,r]=k.split('/');
  console.log(`| ${m==='javac'?'javac 만':'javac+TeaVM→wasm'} | ${r==='4x'?'4배 감속':'감속 없음'} | ${MB(med(runs.map(x=>x.gzip)))} | ${MB(med(runs.map(x=>x.raw)))} | ${med(runs.map(x=>x.first)).toFixed(0)} (${rng(runs.map(x=>x.first))}) | ${med(runs.map(x=>x.fifth)).toFixed(0)} (${rng(runs.map(x=>x.fifth))}) | ${med(runs.map(x=>x.readyWall)).toFixed(0)} (${rng(runs.map(x=>x.readyWall))}) |`);
}
console.log('ok:',Object.values(out).flat().every(x=>x.ok),'wasm bytes:',out['full/1x'][0].wasm);

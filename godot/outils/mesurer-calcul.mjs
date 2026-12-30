// mesurer-calcul.mjs — Le temps de calcul d'une image à la vitesse d'un téléphone : le dessin est neutralisé, le processeur ralenti quatre fois.
//   IMAGE=1 node godot/outils/mesurer-calcul.mjs partie.json étiquette        (après outils/exporter.mjs)
//   IMAGE : 0 belle, 1 fluide, 2 légère. R= un autre dossier d'export, à comparer en alternance. PROFIL=1 : ce qui prend le temps.
import { fileURLToPath } from 'node:url'; import { createServer } from 'node:http'; import { createReadStream, existsSync, statSync, readFileSync } from 'node:fs'; import { extname, join } from 'node:path'; import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright');
const [,, partie, nom, plus='', dist='24', duree='12000'] = process.argv;
const R=process.env.R??fileURLToPath(new URL('../export',import.meta.url)), T={'.html':'text/html','.js':'text/javascript','.wasm':'application/wasm','.png':'image/png'};
const s=createServer((q,r)=>{const f=join(R,new URL(q.url,'http://x').pathname.replace(/\/$/,'/index.html')); if(!existsSync(f)||!statSync(f).isFile()){r.writeHead(404).end();return;} r.writeHead(200,{'content-type':T[extname(f)]??'application/octet-stream'}); createReadStream(f).pipe(r);});
await new Promise(r=>s.listen(0,'127.0.0.1',r));
const nav=await chromium.launch(); const p=await (await nav.newContext({viewport:{width:390,height:844},deviceScaleFactor:+(process.env.DSF??3),hasTouch:true,isMobile:true})).newPage();
p.on('pageerror',e=>console.log('PAGE '+e));p.on('console',m=>{if(/ERROR/.test(m.text()))console.log(m.text().slice(0,300))});
if(process.env.IMAGE) await p.addInitScript((n)=>{localStorage['strates:image']=JSON.stringify({n,seul:false});},+process.env.IMAGE);
await p.addInitScript(([g,q])=>{ if(globalThis.IMG===undefined) IMG=null;localStorage['strates:godot']??=g; globalThis.pose=q; globalThis.nImages=0; globalThis.raf=requestAnimationFrame; globalThis.tJs=0; globalThis.requestAnimationFrame=(f)=>raf((t)=>{const a=performance.now();f(t);tJs+=performance.now()-a;nImages++;});},[readFileSync(partie,'utf8'),{dist:+dist,cap:0.75,pente:0.65,dx:0,dz:0}]);
await p.addInitScript(()=>{const P=WebGL2RenderingContext.prototype; for(const k of ['drawElements','drawElementsInstanced','drawArrays','drawArraysInstanced','blitFramebuffer','clear']){const f=P[k]; P[k]=function(...x){ if(!globalThis.sansDessin) return f.apply(this,x);};}});
await p.goto(`http://127.0.0.1:${s.address().port}/?essai${plus?'&'+plus:''}`);
await p.waitForFunction(()=>globalThis.strates?.ecran,null,{timeout:80000});
await new Promise(r=>setTimeout(r,3000));
const c=await p.context().newCDPSession(p); await p.evaluate(()=>{globalThis.sansDessin=true;try{Object.defineProperty(strates,'essai',{value:false,configurable:true})}catch(e){console.log('ERROR '+e)}}); await c.send('Emulation.setCPUThrottlingRate',{rate:+(process.env.LENT??4)}); await new Promise(r=>setTimeout(r,3000)); if(process.env.PROFIL){await c.send('Profiler.enable'); await c.send('Profiler.start');}
const lire=()=>p.evaluate(()=>[nImages,tJs,performance.now()]); const a=await lire(); await new Promise(r=>setTimeout(r,+duree)); const b=await lire();
const e={};
await c.send('Emulation.setCPUThrottlingRate',{rate:1});console.log(nom,'image',((b[2]-a[2])/(b[0]-a[0])).toFixed(0),'ms · page',((b[1]-a[1])/(b[0]-a[0])).toFixed(1),'ms');
if(process.env.PROFIL){const {profile:q}=await c.send('Profiler.stop');const m=new Map();const parId=new Map(q.nodes.map(n=>[n.id,n]));q.samples.forEach((i,k)=>{const f=parId.get(i).callFrame;const n=f.functionName||f.url.split('/').pop()+':'+f.lineNumber;m.set(n,(m.get(n)??0)+q.timeDeltas[k]/1000);});console.log([...m].sort((a,b)=>b[1]-a[1]).slice(0,40).map(([n,t])=>n+' '+(t/(b[0]-a[0])).toFixed(2)).join('\n'));}
await nav.close(); s.close();

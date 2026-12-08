const f=require(process.env.F); const src=require('fs').readFileSync('sweep.js','utf8');
// reuse make() from sweep.js
eval(src.slice(src.indexOf('function rng'), src.indexOf('function rate')));
for(const bpm of [50,60,72,90,110,128,150,165,180,200]){const {buf,beats}=make(bpm,bpm,25,bpm%2?0.15:1);const h=f(buf);
 const g=h.slice(1).map((x,i)=>x-h[i]).sort((a,b)=>a-b); let hit=0;for(const b of beats)if(h.some(x=>Math.abs(x-b)<0.07))hit++;
 console.log(String(bpm).padStart(4),'bpm song → stars pulse',(60/g[g.length>>1]).toFixed(0).padStart(4),'times a minute, on',Math.round(100*hit/beats.length)+'% of beats, glow',(1/h.fade[h.fade.length>>1]).toFixed(2)+'s');}

const f=require(process.env.F||'./site.js'), old=require('./old.js');
function rng(seed){ let s=seed; return ()=> (s=(s*1664525+1013904223)>>>0)/4294967296; }
const sr=44100;
function make(bpm,seed,dur,level){const r=rng(seed),x=new Float32Array(sr*dur),y=new Float32Array(sr*dur),p=60/bpm,b=[];let i=0;
 const add=(t,fn,len,a)=>{const s=Math.round(t*sr);for(let k=0;k<len*sr&&s+k<x.length;k++){const v=fn(k/sr)*a;x[s+k]+=v;y[s+k]+=v*0.9;}};
 for(let t=0.5;t<dur-1;t+=p,i++){b.push(t);
  if(i%2===0)add(t,u=>Math.sin(2*Math.PI*(50+80*Math.exp(-u*30))*u)*Math.exp(-u*12),0.4,0.8*level);
  else add(t,u=>(r()*2-1)*Math.exp(-u*25),0.2,0.45*level);
  add(t+p/2,u=>(r()*2-1)*Math.exp(-u*80),0.06,0.12*level);
  const f0=[220,247,262,196][(i>>2)%4]; add(t,u=>0.15*Math.sin(2*Math.PI*f0*u)*Math.exp(-u*2),p,level);}
 for(let k=0;k<x.length;k++){const nz=(r()*2-1)*0.03*level;x[k]+=nz;y[k]+=nz;}
 return {buf:{sampleRate:sr,length:x.length,numberOfChannels:2,getChannelData:c=>c?y:x},beats:b};}
function rate(h,b){let hit=0;for(const q of b)if(h.some(x=>Math.abs(x-q)<0.07))hit++;let g=0;for(const x of h)if(b.some(q=>Math.abs(x-q)<0.07))g++;return [hit/b.length,h.length?g/h.length:0];}
let okN=0,okO=0;
for(const bpm of [60,68,75,84,92,100,108,118,126,136,150,165,180]){const {buf,beats}=make(bpm,bpm,25,bpm%2?0.15:1);
 const a=rate(f(buf),beats), c=rate(old(buf),beats);
 if(a[1]>0.85)okN++; if(c[1]>0.85)okO++;
 console.log(String(bpm).padStart(4),'bpm  new: caught',Math.round(a[0]*100)+'%','on beat',Math.round(a[1]*100)+'%','   old: caught',Math.round(c[0]*100)+'%','on beat',Math.round(c[1]*100)+'%');}
console.log('tempos where flares land on the beat (>85%): new',okN,'/ 13, old',okO,'/ 13');
const big=make(120,9,240,1); const t0=Date.now(); f(big.buf); console.log('4-minute stereo song analysed in',Date.now()-t0,'ms');

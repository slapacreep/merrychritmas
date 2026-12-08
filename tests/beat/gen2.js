// Layered test songs. Each has the "main" recurring part we want the stars to follow, plus busy extra notes on top.
function rng(seed){ let s=seed; return ()=> (s=(s*1664525+1013904223)>>>0)/4294967296; }
const sr=44100;
function song(name,dur,fn){const x=new Float32Array(sr*dur),main=[];const add=(t,f,len,a)=>{const s=Math.round(t*sr);for(let i=0;i<len*sr&&s+i<x.length;i++)x[s+i]+=f(i/sr)*a;};fn(add,main);return{name,sr,x,main};}
const kick=u=>Math.sin(2*Math.PI*(50+90*Math.exp(-u*35))*u)*Math.exp(-u*9);
const bassN=f=>u=>Math.sin(2*Math.PI*f*u)*Math.min(u/0.008,1)*Math.exp(-u*5);
const pl=f=>u=>(Math.sin(2*Math.PI*f*u)+0.4*Math.sin(4*Math.PI*f*u))*Math.min(u/0.004,1)*Math.exp(-u*6);
const out=[];
// 1. Pop 118: kick on every beat (main) + busy 16th-note piano riff + hats + offbeat claps.
out.push(song('pop: kick + busy piano',30,(add,m)=>{const r=rng(1),p=60/118;let i=0;for(let t=0.4;t<29;t+=p,i++){m.push(t);add(t,kick,0.5,0.9);
  for(let s=0;s<4;s++) if(r()<0.8) add(t+s*p/4,pl([523,587,659,784,880][Math.floor(r()*5)]),0.2,0.25);
  add(t+p/2,u=>(r()*2-1)*Math.exp(-u*60),0.08,0.1); if(i%2) add(t,u=>(r()*2-1)*Math.exp(-u*30),0.15,0.3);}}));
// 2. Funk 100: no kick; a strong bass line on every 8th note is the recurring part, random synth stabs over it.
out.push(song('funk: bass line + stabs',30,(add,m)=>{const r=rng(2),p=0.6;let i=0;for(let t=0.3;t<29;t+=p/2,i++){m.push(t);add(t,bassN([55,55,82,73,55,98,82,73][i%8]),0.28,0.8);
  if(r()<0.35) add(t+p/4*(r()<0.5?1:0),pl(400+r()*600),0.25,0.3);}}));
// 3. Ballad 70: soft piano chords on each beat (main) with a twinkly melody of random quick notes.
out.push(song('ballad: chords + melody',30,(add,m)=>{const r=rng(3),p=60/70;for(let t=0.3;t<29;t+=p){m.push(t);for(const f of[131,165,196])add(t,bassN(f),1.2,0.3);
  for(let s=0;s<3;s++) if(r()<0.6) add(t+(0.15+r()*0.7)*p,pl(700+r()*700),0.3,0.12);}}));
// 4. Drum & bass 172: kick/snare on every beat (main) and fast rolling hats.
out.push(song('drum & bass 172',30,(add,m)=>{const r=rng(4),p=60/172;let i=0;for(let t=0.2;t<29;t+=p,i++){m.push(t);if(i%2===0)add(t,kick,0.3,0.9);else add(t,u=>(r()*2-1)*Math.exp(-u*25)+0.6*Math.sin(2*Math.PI*190*u)*Math.exp(-u*30),0.2,0.6);
  for(let s=0;s<4;s++) add(t+s*p/4,u=>(r()*2-1)*Math.exp(-u*90),0.04,0.12);}}));
// 5. Voice note: speech-like syllables; every word is "main".
out.push(song('voice note',20,(add,m)=>{const r=rng(7);let t=0.4;while(t<19){const len=0.15+r()*0.25;m.push(t);add(t,u=>Math.sin(2*Math.PI*(140+40*Math.sin(u*9))*u)*Math.sin(Math.PI*Math.min(u/len,1))*(1+0.5*Math.sin(2*Math.PI*700*u)),len,0.35);t+=len+0.08+r()*(r()<0.15?0.9:0.25);}}));
// 6. Slow 58 with fast hi-hat ticks: the slow kick is main.
out.push(song('slow kick + fast hats',30,(add,m)=>{const r=rng(6),p=60/58;for(let t=0.4;t<29;t+=p){m.push(t);add(t,kick,0.6,0.9);for(let s=0;s<8;s++)add(t+s*p/8,u=>(r()*2-1)*Math.exp(-u*90),0.04,0.15);}}));
module.exports=out;

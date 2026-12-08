// Synthetic test tracks with known beats. Returns {name, sr, ch:[Float32Array], beats:[t]}
function rng(seed){ let s=seed; return ()=> (s=(s*1664525+1013904223)>>>0)/4294967296; }
function track(name, dur, fill){ const sr=44100, x=new Float32Array(Math.round(sr*dur)); const beats=fill(x,sr)||[]; return {name,sr,ch:[x],beats}; }
const add=(x,sr,t,fn,len)=>{ const s=Math.round(t*sr); for(let i=0;i<len*sr&&s+i<x.length;i++) x[s+i]+=fn(i/sr); };
const kick=(a)=>t=>a*Math.sin(2*Math.PI*(50+80*Math.exp(-t*30))*t)*Math.exp(-t*12);
const snare=(r,a)=>t=>a*(r()*2-1)*Math.exp(-t*25);
const hat=(r,a)=>t=>a*(r()*2-1)*Math.exp(-t*80);
const tone=(f,a,att,dec)=>t=>a*Math.sin(2*Math.PI*f*t)*Math.min(t/att,1)*Math.exp(-t*dec);
const out=[];
// 1. Dance, 128 BPM, kick every beat, hats offbeat, pad underneath.
out.push(track('dance 128',30,(x,sr)=>{const r=rng(1),p=60/128,b=[];for(let t=0.5;t<29;t+=p){b.push(t);add(x,sr,t,kick(0.8),0.4);add(x,sr,t+p/2,hat(r,0.15),0.1);} for(let i=0;i<x.length;i++)x[i]+=0.08*Math.sin(2*Math.PI*220*i/sr); return b;}));
// 2. Ballad, 72 BPM, piano-like notes with soft attack on each beat, no drums.
out.push(track('piano ballad 72',30,(x,sr)=>{const p=60/72,b=[],f=[262,330,392,349,294,440];let k=0;for(let t=0.3;t<29;t+=p){b.push(t);add(x,sr,t,tone(f[k++%6],0.4,0.03,1.5),2);add(x,sr,t,tone(f[k%6]/2,0.25,0.03,1.2),2);} return b;}));
// 3. Hip-hop 90 BPM: kick on 1 and the "and" of 2, snare on 2 and 4, busy hats.
out.push(track('hip-hop 90',30,(x,sr)=>{const r=rng(3),p=60/90,b=[];let i=0;for(let t=0.4;t<29;t+=p,i++){b.push(t);if(i%4===0)add(x,sr,t,kick(0.9),0.4);if(i%4===1){add(x,sr,t+p/2,kick(0.7),0.4);}if(i%2===1)add(x,sr,t,snare(r,0.5),0.25);for(let h=0;h<4;h++)add(x,sr,t+h*p/4,hat(r,0.1),0.06);} return b;}));
// 4. Drum and bass 174 BPM.
out.push(track('drum & bass 174',30,(x,sr)=>{const r=rng(4),p=60/174,b=[];let i=0;for(let t=0.2;t<29;t+=p,i++){b.push(t);if(i%4===0||i%4===2.5)add(x,sr,t,kick(0.8),0.3);if(i%2===1)add(x,sr,t,snare(r,0.6),0.2);add(x,sr,t+p/2,hat(r,0.12),0.05);} return b;}));
// 5. Quiet intro (soft, 20% level) then loud chorus, 100 BPM.
out.push(track('quiet then loud 100',30,(x,sr)=>{const r=rng(5),p=0.6,b=[];for(let t=0.5;t<29;t+=p){b.push(t);const a=t<12?0.12:0.9;add(x,sr,t,kick(a),0.4);add(x,sr,t+p/2,hat(r,a*0.2),0.08);} return b;}));
// 6. Acoustic guitar strum 110 BPM: strums are noisy chords with 15 ms attack, loud constant bed.
out.push(track('guitar strum 110',30,(x,sr)=>{const r=rng(6),p=60/110,b=[];for(let t=0.3;t<29;t+=p){b.push(t);add(x,sr,t,u=>(tone(196,0.3,0.015,3)(u)+tone(247,0.25,0.015,3)(u)+tone(294,0.2,0.015,3)(u))*(1+0.3*(r()-0.5)),0.6);} for(let i=0;i<x.length;i++)x[i]+=0.05*Math.sin(2*Math.PI*98*i/sr); return b;}));
// 7. Voice note: irregular syllable bursts, no beat (should still flare on words).
out.push(track('voice note',20,(x,sr)=>{const r=rng(7);let t=0.4;const b=[];while(t<19){const len=0.12+r()*0.25;b.push(t);add(x,sr,t,u=>0.4*Math.sin(2*Math.PI*(140+40*Math.sin(u*9))*u)*Math.sin(Math.PI*Math.min(u/len,1))*(0.7+0.3*(r()*2-1)),len);t+=len+0.05+r()*(r()<0.15?0.9:0.2);} return b;}));
// 8. Reggae/one-drop 76 BPM, kick+snare together on beat 3 only, offbeat skank chords.
out.push(track('one-drop 76',30,(x,sr)=>{const r=rng(8),p=60/76,b=[];let i=0;for(let t=0.4;t<29;t+=p,i++){b.push(t);if(i%4===2){add(x,sr,t,kick(0.8),0.4);add(x,sr,t,snare(r,0.4),0.2);}add(x,sr,t+p/2,tone(330,0.25,0.005,20),0.15);} return b;}));
module.exports=out;

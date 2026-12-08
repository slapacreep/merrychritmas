// Per track: the tempo the stars actually pulse at (median gap), how many true beats get a pulse, and the fade speed range.
const tracks=require('./gen.js'), f=require(process.env.F);
for(const t of tracks){const h=f({sampleRate:t.sr,length:t.ch[0].length,numberOfChannels:1,getChannelData:()=>t.ch[0]});
 const g=h.slice(1).map((x,i)=>x-h[i]).sort((a,b)=>a-b); let hit=0;for(const b of t.beats)if(h.some(x=>Math.abs(x-b)<0.07))hit++;
 const fd=h.fade.slice().sort((a,b)=>a-b);
 console.log(t.name.padEnd(22),'pulses/min',(60/g[g.length>>1]).toFixed(0).padStart(4),' song bpm',(60/(t.beats[1]-t.beats[0])).toFixed(0).padStart(4),' beats with a pulse',Math.round(100*hit/t.beats.length)+'%',' glow length',(1/fd[fd.length-1]).toFixed(2)+'–'+(1/fd[0]).toFixed(2)+'s');}

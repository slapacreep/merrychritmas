const tracks=require('./gen.js'); const f=require(process.argv[2]);
const buf=t=>({sampleRate:t.sr,length:t.ch[0].length,numberOfChannels:t.ch.length,getChannelData:c=>t.ch[c]});
for(const t of tracks){ const t0=Date.now(); const h=f(buf(t)); const ms=Date.now()-t0;
  const tol=0.07; let hit=0; for(const b of t.beats) if(h.some(x=>Math.abs(x-b)<tol)) hit++;
  let good=0; for(const x of h) if(t.beats.some(b=>Math.abs(x-b)<tol)) good++;
  // Longest stretch with no flare at all, while the music goes on.
  let gap=0, prev=0; for(const x of h){gap=Math.max(gap,x-prev);prev=x;} gap=Math.max(gap,t.ch[0].length/t.sr-1-prev);
  console.log(t.name.padEnd(22), 'beats caught', String(Math.round(100*hit/t.beats.length)).padStart(3)+'%', ' flares on a beat', String(h.length?Math.round(100*good/h.length):0).padStart(3)+'%', ' longest silence', gap.toFixed(1)+'s', ms+'ms');
}

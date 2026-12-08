const f=require(process.env.F); const songs=require('./gen2.js');
for(const s of songs){const h=f({sampleRate:s.sr,length:s.x.length,numberOfChannels:1,getChannelData:()=>s.x});
 let ok=0;for(const x of h) if(s.main.some(m=>Math.abs(m-x)<0.07)) ok++; let got=0;for(const m of s.main) if(h.some(x=>Math.abs(m-x)<0.07)) got++;
 console.log(s.name.padEnd(26),'main part caught',String(Math.round(100*got/s.main.length)).padStart(3)+'%','| pulses on other notes',String(h.length?Math.round(100*(h.length-ok)/h.length):0).padStart(3)+'%');}

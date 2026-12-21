// A short original, generated arrangement in A major at 120 bpm. Schedule
// against room time rather than advancing an audio loop separately per tab.
import {BPM} from './festival-motion.js?v=775537e84d';
const seconds=60/BPM;
const chords=[
  [45,52,56,61,64], [42,49,52,57,61], [38,45,49,54,57], [40,47,50,56,59],
  [45,52,56,59,64], [49,52,56,59,64], [38,45,49,54,57], [40,47,52,56,61],
];
const melody=[76,0,73,71,69,0,0,73,71,0,69,68,66,0,64,0,66,69,0,71,73,0,69,68,71,0,68,0,64,0,0,0];
const pitch=n=>440*2**((n-69)/12);
export function festivalAudio() {
  let ctx,output,noise,last=-1,enabled=false;
  function envelope(t,volume,length) {
    const g=ctx.createGain();
    g.gain.setValueAtTime(.00001,t);
    g.gain.linearRampToValueAtTime(volume,t+.006);
    g.gain.exponentialRampToValueAtTime(.00001,t+length);
    g.connect(output);
    return g;
  }
  function note(t,type,n,volume,length,kick=false) {
    const osc=ctx.createOscillator();osc.type=type;
    osc.frequency.setValueAtTime(pitch(n),t);
    if(kick) osc.frequency.exponentialRampToValueAtTime(46,t+.09);
    osc.connect(envelope(t,volume,length));
    osc.start(t);osc.stop(t+length+.025);
  }
  function percussion(t,volume,length,cutoff) {
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
    filter.type='highpass';filter.frequency.value=cutoff;
    source.buffer=noise;
    source.connect(filter).connect(envelope(t,volume,length));
    source.start(t);source.stop(t+length);
  }
  function schedule(step,t) {
    const chord=chords[Math.floor(step/8)%8], k=step%8;
    if(k===0 || k===4 || k===7 && step%16===7) note(t,'sine',47,.43,.32,true);
    if(k===2 || k===6) {
      percussion(t,.17,.23,1000);
      note(t,'triangle',55,.07,.13);
    }
    percussion(t,k%2 ? .055 : .024,.11,7200);
    if([0,3,4,6].includes(k)) note(t,'triangle',chord[0]-(k===6?0:12),.22,.45);
    if(k===0 || k===3 || k===6) chord.slice(1).forEach((n,i)=>note(t+i*.008,'sine',n,.073,k===0?1.25:.8));
    const n=melody[step%melody.length];
    if(n) note(t,'triangle',n+(step%64>31?-12:0),.072,.66);
  }
  async function toggle() {
    if(enabled) {off();return false;}
    if (!ctx) {
      ctx=new AudioContext();
      output=ctx.createGain();output.gain.value=0;
      const compressor=ctx.createDynamicsCompressor();
      output.connect(compressor).connect(ctx.destination);
      noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.4),ctx.sampleRate);
      const d=noise.getChannelData(0);
      for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
    }
    await ctx.resume();
    if(ctx.state!=='running') return false;
    last=-1;
    output.gain.setTargetAtTime(.30,ctx.currentTime,.07);
    enabled=true;
    return true;
  }
  function frame(beat) {
    if (!enabled || document.hidden) return;
    const index=Math.floor(beat*2);
    if(last<index-1 || last>index+5) last=index-1;
    for(;last<index+2;){
      const step=++last;
      const delay=seconds*(step/2-beat);
      if(step>=0 && delay>-.055) schedule(step,ctx.currentTime+Math.max(.005,delay));
    }
  }
  function clap() {
    if (!enabled) return;
    for(const d of [0,.013,.027]) percussion(ctx.currentTime+.004+d,.13,.15,1150);
  }
  function off() {
    enabled=false;
    if (output) output.gain.setTargetAtTime(0,ctx.currentTime,.028);
  }
  function dispose() {off();if(ctx) ctx.close().catch(()=>{});ctx=output=noise=null;}
  return {toggle,frame,off,clap,dispose,get enabled(){return enabled;}};
}

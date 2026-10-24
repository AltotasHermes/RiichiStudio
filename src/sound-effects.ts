export type SoundCue='discard'|'chi'|'peng'|'gang'|'lizhi'|'zimo'|'rong';
export const SOUND_GAIN=.16;
export interface SoundVoice {kind:'noise'|'tone';at:number;duration:number;gain:number;frequency:number;}
const tone=(frequency:number,at=0,duration=.10,gain=.23):SoundVoice=>({kind:'tone',frequency,at,duration,gain});
/** Short local timbres, deliberately below the level of music or speech. */
export function soundRecipe(cue:SoundCue):SoundVoice[]{
 switch(cue){
  case 'discard':return [{kind:'noise',at:0,duration:.035,gain:.36,frequency:2400},tone(1750,0,.045,.12),tone(1100,.004,.055,.08)];
  case 'chi':return [tone(660),tone(830,.06)];
  case 'peng':return [tone(550),tone(660,.06)];
  case 'gang':return [tone(440,0,.12),tone(550,.07,.13)];
  case 'lizhi':return [tone(740,0,.11),tone(990,.09,.14)];
  case 'zimo':return [tone(660,0,.17,.20),tone(830,.07,.20,.20),tone(990,.14,.24,.20)];
  case 'rong':return [tone(550,0,.17,.20),tone(740,.07,.20,.20),tone(990,.14,.24,.20)];
 }
}
/** Shared with offline rendering checks. No microphone, files or network. */
export function scheduleSound(context:BaseAudioContext,destination:AudioNode,cue:SoundCue,track:(source:AudioScheduledSourceNode,cleanup:()=>void)=>void){
 const start=context.currentTime+.004;
 for(const voice of soundRecipe(cue)){
  const gain=context.createGain(),nodes:AudioNode[]=[gain];let source:AudioBufferSourceNode|OscillatorNode;
  if(voice.kind==='noise'){
   const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*voice.duration),context.sampleRate),data=buffer.getChannelData(0);let seed=0x4f21;
   for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=(seed/0x100000000*2-1);}
   const noise=context.createBufferSource(),filter=context.createBiquadFilter();noise.buffer=buffer;filter.type='bandpass';filter.frequency.value=voice.frequency;filter.Q.value=.8;noise.connect(filter);filter.connect(gain);nodes.push(filter);source=noise;
  }else{const osc=context.createOscillator();osc.type='sine';osc.frequency.value=voice.frequency;osc.connect(gain);source=osc;}
  gain.connect(destination);const at=start+voice.at,end=at+voice.duration;
  gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(voice.gain,at+.003);gain.gain.exponentialRampToValueAtTime(.0001,end);gain.gain.linearRampToValueAtTime(0,end+.008);
  track(source,()=>{source.disconnect();nodes.forEach(n=>n.disconnect());});source.start(at);source.stop(end+.01);
 }
}
export class SoundEffects {
 private context:AudioContext|undefined;
 private master:GainNode|undefined;
 private sources=new Set<AudioScheduledSourceNode>();
 private disposed=false;
 constructor(public enabled=true,private createContext:()=>AudioContext|undefined=()=>typeof AudioContext==='undefined'?undefined:new AudioContext({latencyHint:'interactive'})){}
 /** Called only by a user gesture. Suspended effects are dropped, never queued. */
 unlock(){
  if(!this.enabled||this.disposed)return;
  try{
   if(!this.context){this.context=this.createContext();if(!this.context)return;this.master=this.context.createGain();this.master.gain.value=SOUND_GAIN;this.master.connect(this.context.destination);}
   if(this.context.state==='suspended')void this.context.resume().catch(()=>{});
  }catch{/* Audio failure must not interfere with the game. */}
 }
 play(cue:SoundCue):boolean {
  const context=this.context;if(!this.enabled||this.disposed||!context||context.state!=='running'||!this.master)return false;
  try{scheduleSound(context,this.master,cue,(source,cleanup)=>{this.sources.add(source);source.onended=()=>{this.sources.delete(source);cleanup();};});return true;}
  catch{this.stop();return false;}
 }
 setEnabled(value:boolean){this.enabled=value;if(!value)this.stop();}
 stop(){for(const source of this.sources){try{source.stop();}catch{}}this.sources.clear();}
 dispose(){this.stop();this.disposed=true;try{void this.context?.close().catch(()=>{});}catch{}}
}

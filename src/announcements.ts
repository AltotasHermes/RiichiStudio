import {t} from './i18n';
import {asset,tileName} from './model';
export const callStyles={
 chi:{title:'CHI',subtitle:'Sequence',duration:920},
 peng:{title:'PON',subtitle:'Triplet',duration:980},
 gang:{title:'KAN',subtitle:'Four of a kind',duration:1120},
 lizhi:{title:'RIICHI',subtitle:'Ready hand',duration:1320},
 zimo:{title:'TSUMO',subtitle:'Self-drawn win',duration:1540},
 rong:{title:'RON',subtitle:'Win on discard',duration:1460}
} as const;
export type CallKind=keyof typeof callStyles;
export interface Announcement {kind:CallKind;player:string;wind:string;position:'south'|'east'|'north'|'west';tiles?:string[];duration:number;}
export function callDuration(kind:string,speed:number):number {
 const c=callStyles[kind as CallKind];
 return c?Math.round(c.duration*(speed<=180?.8:speed>=850?1.1:1)):0;
}
/** Lives outside the table tree so normal board rendering cannot destroy an effect. */
export class Announcer {
 private layer=document.createElement('div');
 private queue:Announcement[]=[];
 private timer:number|undefined;
 private active=false;
 private current:Announcement|undefined;
 constructor(private onStart?:(call:Announcement)=>void){
  this.layer.className='announcement-layer';
  this.layer.setAttribute('role','status');
  this.layer.setAttribute('aria-live','polite');
  document.body.append(this.layer);
  window.addEventListener('resize',()=>this.place());
 }
 play(call:Announcement){this.queue.push(call);if(!this.active)this.next();}
 clear(){clearTimeout(this.timer);this.queue=[];this.active=false;this.current=undefined;this.layer.replaceChildren();this.layer.classList.remove('showing');}
 refresh(){
  const call=this.current,node=this.layer.querySelector<HTMLElement>('.call-announcement');if(!call||!node)return;
  const def=callStyles[call.kind],title=t(def.title),wind=t(call.wind);
  node.querySelector('.call-player')!.textContent=call.player+' · '+wind;
  node.querySelector('.call-title')!.textContent=title;node.querySelector('.call-subtitle')!.textContent=t(def.subtitle);
  node.querySelector('.call-seal')!.textContent=title.slice(0,1);node.setAttribute('aria-label',title+' · '+call.player+' · '+wind);
  node.querySelector('.call-riichi-stick')?.setAttribute('aria-label',t('Riichi deposit stick'));
  node.querySelectorAll<HTMLImageElement>('[data-code]').forEach(img=>img.alt=tileName(img.dataset.code!));
  this.place();
 }
 private place(){
  const rect=document.querySelector('.table')?.getBoundingClientRect();if(!rect)return;
  Object.assign(this.layer.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
 }
 private next(){
  const call=this.queue.shift();if(!call){this.active=false;this.current=undefined;this.layer.replaceChildren();this.layer.classList.remove('showing');return;}
  this.current=call;this.active=true;this.place();this.layer.classList.add('showing');
  this.onStart?.(call);
  const def=callStyles[call.kind],node=document.createElement('div');
  node.className=`call-announcement call-${call.kind} call-from-${call.position}`;
  node.dataset.call=call.kind;node.style.setProperty('--call-duration',call.duration+'ms');
  // Names and source tiles are assigned through textContent or validated tile codes.
  node.innerHTML='<div class="call-shade"></div><div class="call-aura"></div><div class="call-ring ring-one"></div><div class="call-ring ring-two"></div><div class="call-streak streak-one"></div><div class="call-streak streak-two"></div><div class="call-streak streak-three"></div><div class="call-particles" aria-hidden="true"></div><div class="call-ribbon"><div class="call-edge"></div><div class="call-content"><div class="call-player"></div><div class="call-title"></div><div class="call-subtitle"></div><div class="call-tiles"></div></div><div class="call-seal" aria-hidden="true"></div></div>';
  node.querySelector('.call-player')!.textContent=call.player+' · '+call.wind;
  node.querySelector('.call-title')!.textContent=def.title;
  node.querySelector('.call-subtitle')!.textContent=def.subtitle;
  node.setAttribute('aria-label',def.title+' · '+call.player+' · '+call.wind);
  node.querySelector('.call-seal')!.textContent=def.title.slice(0,1);
  const particles=node.querySelector('.call-particles')!;
  for(let i=0;i<12;i++){
   const part=document.createElement('i');part.style.setProperty('--angle',(i*30+12)+'deg');part.style.setProperty('--distance',(100+(i%4)*30)+'px');part.style.setProperty('--particle-delay',(80+(i%3)*35)+'ms');particles.append(part);
  }
  const tiles=node.querySelector('.call-tiles')!;
  if(call.kind==='lizhi'){
   const stick=document.createElement('span');stick.className='call-riichi-stick';stick.innerHTML='<i></i>';stick.setAttribute('aria-label','Riichi deposit stick');tiles.append(stick);
  }else for(const [i,code] of (call.tiles||[]).entries()){
   if(!/^(?:[mps][0-9]|z[1-7])$/.test(code))continue;
   const face=document.createElement('span');face.className='call-tile';face.style.setProperty('--tile-delay',(90+i*55)+'ms');
   const img=document.createElement('img');img.dataset.code=code;img.src=asset(code);img.alt=tileName(code);face.append(img);tiles.append(face);
  }
  this.layer.replaceChildren(node);this.refresh();
  // Resolve CSS immediately and align all tracks to the same document clock.
  // A quiet renderer may otherwise defer its first style calculation.
  const tracks=node.getAnimations({subtree:true});
  const start=document.timeline.currentTime;
  if(typeof start==='number')for(const track of tracks)track.startTime=start;
  this.timer=window.setTimeout(()=>this.next(),call.duration);
 }
}

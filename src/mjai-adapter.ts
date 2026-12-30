// Independent translation of Riichi Studio's authoritative replay events.
// Seat numbering in MJAI is fixed relative to the first dealer.
export type MjaiEvent = {type:string; [key:string]:unknown};
export interface SourceReplay {
 qijia:number; players:string[]; settings:{length:'east'|'south';aka:boolean;kuitan?:boolean};
 events:Record<string,any>[];
}
const winds='ESWN', honors='ESWNPFC';
function requireValue(condition:unknown,message:string):asserts condition {
 if(!condition)throw Error(message);
}
function seat(n:number):number {requireValue(Number.isInteger(n)&&n>=0&&n<4,'Invalid seat');return n;}
export function mjaiTile(code:string):string {
 requireValue(typeof code==='string'&&/^(?:[mps][0-9]|z[1-7])$/.test(code),'Invalid tile: '+code);
 const suit=code[0],n=code[1];
 return suit==='z'?honors[Number(n)-1]:n==='0'?'5'+suit+'r':n+suit;
}
function concealed(text:string):string[] {
 requireValue(typeof text==='string'&&/^(?:[mpsz][0-9]+)+$/.test(text),'Invalid initial hand');
 const tiles=[...text.matchAll(/([mpsz])([0-9]+)/g)].flatMap(m=>[...m[2]].map(n=>mjaiTile(m[1]+n)));
 requireValue(tiles.length===13,'Expected 13 dealt tiles');return tiles;
}
function rotate<T>(windOrder:T[],dealer:number):T[] {
 requireValue(Array.isArray(windOrder)&&windOrder.length===4,'Expected four entries');
 return Array.from({length:4},(_,i)=>windOrder[(i-dealer+4)%4]);
}
export function decodeMeld(m:string,actor:number,added=false):MjaiEvent {
 requireValue(typeof m==='string'&&/^[mpsz][0-9]+(?:[+=-][0-9]*)?$/.test(m),'Invalid meld: '+m);
 const suit=m[0],digits=[...m.slice(1).matchAll(/[0-9]/g)];
 const tiles=digits.map(x=>mjaiTile(suit+x[0]));
 const mark=m.match(/[+=-]/);
 const normal=tiles.map(t=>t.replace(/r$/,''));
 if(!mark) {
  requireValue(added&&tiles.length===4&&new Set(normal).size===1,'Invalid closed kan');
  return {type:'ankan',actor,consumed:tiles};
 }
 const index=mark.index!-2; // character before marker, after suit
 requireValue(index>=0&&index<tiles.length,'Invalid called tile');
 if(added){
  requireValue(tiles.length===4&&index===2&&new Set(normal).size===1,'Invalid added kan');
  return {type:'kakan',actor,pai:tiles[3],consumed:tiles.slice(0,3)};
 }
 const target=(actor+(({'-':3,'=':2,'+':1} as Record<string,number>)[mark[0]]))%4;
 const called=tiles[index],consumed=tiles.filter((_,i)=>i!==index);
 const same=new Set(normal).size===1;
 if(same)requireValue((tiles.length===3&&index===2)||(tiles.length===4&&index===3),'Invalid pon/open kan');
 else requireValue(tiles.length===3&&mark[0]==='-'&&suit!=='z'&&
  Number(normal[1][0])===Number(normal[0][0])+1&&Number(normal[2][0])===Number(normal[1][0])+1,'Invalid chi');
 return {type:same?(tiles.length===4?'daiminkan':'pon'):'chi',actor,target,pai:called,consumed};
}
const reasons:Record<string,string>={'九種九牌':'kyuushu','四風連打':'four_winds','四開槓':'four_kans','四家立直':'four_riichis','三家和':'three_rons','荒牌平局':'exhaustive','流し満貫':'nagashi','':'exhaustive'};
/** Convert an authoritative prefix. No future event beyond the prefix is used.
 * Output contains only the requested player's private tiles. A pending riichi
 * deposit becomes accepted only when a subsequent event proves it was accepted.
 */
export function toMjai(replay:SourceReplay,playerId:number):MjaiEvent[] {
 seat(playerId);seat(replay.qijia);
 requireValue(replay.settings.aka===true&&replay.settings.kuitan!==false,'Mikiri 2612 currently requires aka and open tanyao');
 const self=(playerId-replay.qijia+4)%4;
 const names=rotate(replay.players,(4-replay.qijia)%4);
 const out:MjaiEvent[]=[{type:'start_game',id:self,names,aka_flag:true,num_players:4,
  rule:{disp:replay.settings.length==='east'?'東喰赤':'南喰赤',aka:1}}];
 let dealer=0,ongoing=false,ended=false,reach:number|null=null,scores:number[]=[],last:{actor:number;pai:string}|null=null;
 const actor=(l:number)=>(dealer+seat(l))%4;
 const accept=()=>{if(reach!==null){scores[reach]-=1000;out.push({type:'reach_accepted',actor:reach,scores:[...scores]});reach=null;}};
 const close=()=>{if(ongoing){requireValue(ended,'New hand before previous hand ended');out.push({type:'end_kyoku'});ongoing=false;}};
 const settle=(d:any)=>{const deltas=rotate<number>(d.fenpei,dealer);requireValue(deltas.every(Number.isFinite),'Invalid score delta');scores=scores.map((n,i)=>n+deltas[i]);return {deltas,scores:[...scores]};};
 for(let i=0;i<replay.events.length;i++){
  const e=replay.events[i],keys=Object.keys(e);requireValue(keys.length===1,'Invalid event');
  const k=keys[0],d=e[k];
  if(k==='qipai'){
   close();dealer=seat(d.jushu%4);requireValue(Number.isInteger(d.zhuangfeng)&&d.zhuangfeng>=0&&d.zhuangfeng<4,'Invalid round');
   scores=rotate<number>(d.defen,dealer);requireValue(scores.every(Number.isFinite),'Invalid scores');
   const ownWind=(self-dealer+4)%4;
   const hands=Array.from({length:4},(_,id)=>id===self?concealed(d.shoupai[ownWind]):Array(13).fill('?'));
   out.push({type:'start_kyoku',bakaze:winds[d.zhuangfeng],kyoku:dealer+1,honba:d.changbang,kyotaku:d.lizhibang,oya:dealer,scores:[...scores],tehais:hands,dora_marker:mjaiTile(d.baopai)});
   ongoing=true;ended=false;reach=null;last=null;continue;
  }
  if(k==='jieju'){close();out.push({type:'end_game'});continue;}
  requireValue(ongoing&&(!ended||k==='hule'),'Event outside playable hand: '+k);
  // DORA in Majiang Core is recorded after the draw/discard/kan which
  // triggers it, but notified before that action's decision callbacks.
  if(k==='gangzimo'||k==='dapai'||k==='gang'){
   const next=replay.events[i+1]?.kaigang;
   if(next){out.push({type:'dora',dora_marker:mjaiTile(next.baopai)});i++;}
  }
  if(k==='zimo'||k==='gangzimo'){
   accept();const a=actor(d.l);last={actor:a,pai:a===self?mjaiTile(d.p):'?'};
   out.push({type:'tsumo',...last});
  }else if(k==='dapai'){
   accept();const a=actor(d.l);
   requireValue(/^(?:[mps][0-9]|z[1-7])_?\*?$/.test(d.p),'Invalid discard');
   if(d.p.endsWith('*')){out.push({type:'reach',actor:a});reach=a;}
   last={actor:a,pai:mjaiTile(d.p.slice(0,2))};
   out.push({type:'dahai',...last,tsumogiri:d.p.includes('_')});
  }else if(k==='fulou'){
   accept();const meld=decodeMeld(d.m,actor(d.l));
   requireValue(last&&last.actor===meld.target&&last.pai===meld.pai,'Call does not match last discard');
   out.push(meld);last=null;
  }else if(k==='gang'){
   accept();const meld=decodeMeld(d.m,actor(d.l),true);
   last=meld.type==='kakan'?{actor:actor(d.l),pai:String(meld.pai)}:null;out.push(meld);
  }else if(k==='kaigang'){
   out.push({type:'dora',dora_marker:mjaiTile(d.baopai)});
  }else if(k==='hule'){
   const a=actor(d.l),target=d.baojia==null?a:actor(d.baojia);
   // A winning declaration discard never pays its deposit.
   if(reach!==null){if(target===reach&&a!==target)reach=null;else accept();}
   // The winning tile is public. Read it from the winning hand for a
   // concealed opponent draw; no other revealed tile is needed by the actor.
   const won= d.baojia==null && last?.pai==='?' ? mjaiTile(d.shoupai.split(',')[0].replace(/\*$/,'').slice(-2)):last?.pai;
   requireValue(last&&last.actor===target&&won&&won!=='?','Missing winning tile');
   out.push({type:'hora',actor:a,target,pai:won,...settle(d)});ended=true;
  }else if(k==='pingju'){
   const reason=reasons[d.name];requireValue(reason,'Unsupported draw reason: '+d.name);
   if(reason==='three_rons')reach=null;else accept();
   out.push({type:'ryukyoku',reason,...settle(d)});ended=true;
  }else throw Error('Unsupported event: '+k);
 }
 // Complete a terminal prefix only if a next hand or end_game is present.
 // A second ron can still follow the first hule.
 return out;
}

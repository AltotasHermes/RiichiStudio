import {SESSION_ENGINE,SessionSave,SessionPhase,SessionView,parseSession} from './session';
import {explainAdvice} from './advice';
import M from '@kobalab/majiang-core';
import AI from '@kobalab/majiang-ai';
import {defaults,rules,seededRandom,snapshot,analyze,VERSION,Settings,Choice,Prompt,Reply,Replay,splitTiles,tilesOf} from './model';
import {callDuration} from './announcements';
let announcementUntil=0;
let game:any,settings:Settings,players:any[],pending:Prompt|undefined;
let seq=0,paused=false;const delayed:(()=>void)[]=[];
let events:any[]=[],decisions:any[]=[],walls:string[][]=[],createdAt='',seed='';
let human:any,phase='live',lastEvent:any={},generation=0;
let restoring=false,restoreSource:SessionSave|undefined,aborted=false,journal:SessionPhase[]=[],viewState:SessionView|undefined,boundarySaved=-1;
const emit=(x:any)=>{if(!restoring&&!aborted)postMessage(x);};
const clone=(x:any)=>JSON.parse(JSON.stringify(x));
function safeReply(callback:Function,reply:Reply={},delay=0){const gen=generation;const run=()=>{if(gen!==generation||aborted)return;const action=()=>{try{callback(reply);}catch(error){if(restoring)failRestore(error);else emit({type:'error',message:error instanceof Error?error.message:String(error)});}};if(paused)delayed.push(action);else action();};if(restoring)queueMicrotask(run);else setTimeout(run,delay);}
function replay():Replay {
 return clone({format:'riichi-studio-replay',version:1,appVersion:VERSION,createdAt,title:game.model.title,players:game.model.player,qijia:game.model.qijia,settings:{...settings,seed},rules:game._rule,status:phase==='end'?'complete':'in-progress',events,decisions,walls,paipu:game._paipu,
  legend:{notation:'m=characters, p=circles, s=bamboo, z=honors. Honors 1 East 2 South 3 West 4 North 5 White 6 Green 7 Red. 0 is red five. _ is drawn tile, * is riichi. + = - encode call source relative to the caller.',players:'Player IDs stay fixed. Event l is the current seat wind, 0 East 1 South 2 West 3 North. qipai rotates IDs using (qijia+jushu+l)%4.',wall:'Each walls entry is the complete initial wall array. Normal draws pop from the end. Replacement draws shift from the front. Indicator indices are defined by majiang-core 1.4.1 Shan.',information:'events and walls are omniscient for replay. Each decision.publicState and alternatives use only knowledge available to the human. Unseen copies include unknown hands and dead wall, so ukeire is an upper bound, not actual live-wall count.',analysisPrompt:'Review decisions for player ID 0. Separate information available then from hindsight. Assess tile efficiency, yaku/value, defense and placement. Consider omitted call and win opportunities. Ukeire alone is not an optimal-policy evaluator. Quote decision IDs and event indices. Do not treat unknown tile identities as known to the player.',advice:'Optional decisions[].adviceReport records the AI recommendation requested at that decision, even if the player chose another action. attack is a heuristic search score, not an expected point payment; closed-hand forecasts may assume future riichi and do not compare riichi with damaten separately. danger is an uncalibrated AI index, not a probability. shanten and ukeire are structural figures; chi and pon include a best-shape legal next discard, while kan precedes the replacement draw. Missing metrics were not supplied by the search. All evidence uses contemporaneous public information.',recovery:'Replay autosaves preserve analysis history. New matches also have a separate resumable session save with an exact reply journal.'}});
}
function sessionSave():SessionSave|null {
 if(!game||aborted||restoring)return null;
 if(phase==='end')return null;
 return clone({format:'riichi-studio-session',version:1,engine:SESSION_ENGINE,savedAt:new Date().toISOString(),replay:replay(),journal,waiting:pending&&pending.kind!=='end'?{phase:journal.length-1,prompt:pending,state:snapshot(game.model,lastEvent)}:undefined,view:viewState});
}
function persistSession(requestId?:string){if(!restoring&&!aborted)emit({type:'session',save:sessionSave(),requestId});}
function recordedReply(id:number){return restoring?restoreSource?.journal[journal.length-1]?.replies[id]??undefined:undefined;}
function failRestore(error:unknown){aborted=true;restoring=false;generation++;game?.stop(()=>{});postMessage({type:'restore-error',message:error instanceof Error?error.message:String(error)});}
function stabilize(){
 if(!pending||pending.kind==='end'||aborted)return;
 if(game._reply.filter((r:any,i:number)=>i!==0&&r).length!==3||game._reply[0])return;
 if(restoring){
  try{
   const source=restoreSource!;
   if(events.length<source.replay.events.length||journal.length<source.journal.length)throw Error('The saved match could not be reconstructed.');
   if(source.waiting){
    if(source.waiting.phase!==journal.length-1||source.waiting.prompt.id!==pending.id||source.waiting.prompt.kind!==pending.kind||JSON.stringify(source.waiting.prompt.choices)!==JSON.stringify(pending.choices)||JSON.stringify(source.waiting.state)!==JSON.stringify(snapshot(game.model,lastEvent)))throw Error('The saved decision does not match the reconstructed game.');
    Object.assign(pending,{hintRequested:(source.waiting.prompt as any).hintRequested,adviceReport:(source.waiting.prompt as any).adviceReport});
    if(source.view?.promptId===pending.id)viewState=source.view;
   }
   restoring=false;restoreSource=undefined;
   emit({type:'restored',settings,view:viewState});emit({type:'started',seed});emit({type:'state',state:snapshot(game.model,lastEvent)});emit({type:'prompt',prompt:pending});autosave();
  }catch(error){failRestore(error);return;}
 }
 if(boundarySaved!==journal.length-1){boundarySaved=journal.length-1;persistSession();}
}
function autosave(){emit({type:'autosave',replay:replay()});if(phase==='end')persistSession();}
function offer(kind:Prompt['kind'],choices:Omit<Choice,'id'>[],result?:any) {
 pending={id:++seq,kind,choices:choices.map((c,i)=>({...c,id:`${seq}-${i}`})),result};
 if(kind==='discard')pending.analysis=analyze(game.model.shoupai[human._menfeng],game.model,human._menfeng,game.get_dapai());
 viewState={promptId:pending.id,selected:null,ready:false};
 const recorded=recordedReply(0);
 if(recorded){if(!pending.choices.some(c=>JSON.stringify(c.reply)===JSON.stringify(recorded)))throw Error('A saved player action is no longer legal.');pending=undefined;safeReply(human._callback,recorded);return;}
 emit({type:'prompt',prompt:pending});queueMicrotask(stabilize);
}
class Human extends AI {
 action_kaiju(){this._callback();}
 action_qipai(){this._callback();}
 action_zimo(z:any,rinshan:boolean){
  if(z.l!==this._menfeng)return this._callback();
  const choices:Omit<Choice,'id'>[]=[];
  if(game.allow_hule())choices.push({kind:'tsumo',label:'Tsumo',reply:{hule:'-'}});
  if(game.allow_pingju())choices.push({kind:'abort',label:'Nine terminals',reply:{daopai:'-'}});
  for(const m of game.get_gang_mianzi()||[])choices.push({kind:'kan',label:'Kan',meld:m,reply:{gang:m}});
  for(const p of game.get_dapai())choices.push({kind:'discard',label:'Discard',tile:p,reply:{dapai:p}});
  for(const p of game.allow_lizhi()||[])choices.push({kind:'riichi',label:'Riichi',tile:p,reply:{dapai:p+'*'}});
  offer('discard',choices);
 }
 action_dapai(d:any){
  if(d.l===this._menfeng)return this._callback();
  const choices:Omit<Choice,'id'>[]=[];
  if(game.allow_hule(this._menfeng))choices.push({kind:'ron',label:'Ron',reply:{hule:'-'}});
  for(const [kind,label,list] of [['pon','Pon',game.get_peng_mianzi(this._menfeng)],['kan','Open kan',game.get_gang_mianzi(this._menfeng)],['chi','Chi',game.get_chi_mianzi(this._menfeng)]] as any){
   for(const m of list||[])choices.push({kind,label,meld:m,reply:{fulou:m}});
  }
  if(!choices.length)return this._callback();
  choices.push({kind:'pass',label:'Pass',reply:{}});offer('call',choices);
 }
 action_fulou(f:any){
  if(f.l!==this._menfeng||/^[mpsz]\d{4}/.test(f.m))return this._callback();
  offer('discard',game.get_dapai().map((p:string)=>({kind:'discard',label:'Discard',tile:p,reply:{dapai:p}})));
 }
 action_gang(g:any){
  if(g.l===this._menfeng||/^[mpsz]\d{4}$/.test(g.m))return this._callback();
  if(!game.allow_hule(this._menfeng))return this._callback();
  offer('call',[{kind:'ron',label:'Ron · rob the kan',reply:{hule:'-'}},{kind:'pass',label:'Pass',reply:{}}]);
 }
 action_hule(h:any){offer('result',[{kind:'continue',label:'Continue',reply:{}}],{hule:h});autosave();}
 action_pingju(p:any){offer('result',[{kind:'continue',label:'Continue',reply:{}}],{pingju:p});autosave();}
 action_jieju(p:any){phase='end';offer('end',[],{jieju:p});if(restoring){restoring=false;restoreSource=undefined;emit({type:'restored',settings});emit({type:'state',state:snapshot(game.model,lastEvent)});emit({type:'prompt',prompt:pending});}this._callback();autosave();}
}
class Bot extends AI {
 action(msg:any,callback?:Function){
  if(!callback){super.action(msg);return;}
  const saved=recordedReply(msg.kaiju?.id??this._id);
  if(saved){super.action(msg);safeReply(callback,saved);return;}
  const active=msg.zimo?.l===this._menfeng||msg.gangzimo?.l===this._menfeng||msg.fulou?.l===this._menfeng;
  const delay=msg.dapai?settings.speed*.45:active?settings.speed:0;
  const start=performance.now();
  super.action(msg,(reply:Reply)=>safeReply(callback,reply,Math.max(0,delay-(performance.now()-start))));
 }
}
function start(input:Partial<Settings>,source?:SessionSave){
 restoring=!!source;restoreSource=source;aborted=false;journal=[];viewState=undefined;boundarySaved=-1;
 generation++;announcementUntil=0;paused=false;delayed.length=0;pending=undefined;seq=0;events=[];decisions=[];walls=[];phase='live';
 settings={...defaults,...input};settings.name=String(settings.name).trim().slice(0,24)||'You';settings.speed=Math.max(0,Math.min(1500,Number(settings.speed)||0));
 seed=source?.replay.settings.seed||settings.seed||crypto.randomUUID();Math.random=seededRandom(seed);createdAt=source?.replay.createdAt||new Date().toISOString();
 if(source){decisions=clone(source.replay.decisions);if(JSON.stringify(source.replay.rules)!==JSON.stringify(rules(settings)))throw Error('This saved match uses different rules.');}
 human=new Human();players=[human,new Bot(),new Bot(),new Bot()];
 game=new M.Game(players,()=>{},rules(settings),source?.replay.title||'Riichi Studio · '+createdAt);
 game.model.player=[settings.name,'Sora','Ren','Aki'];game.speed=0;game.wait=0;
 const originalCall=game.call_players.bind(game),originalReply=game.reply.bind(game),originalNotify=game.notify_players.bind(game);
 game.call_players=(type:string,messages:any[],timeout?:number)=>{
  const index=journal.length,record=restoreSource?.journal[index];
  if(restoring&&record&&(record.type!==type||record.eventCount!==events.length))throw Error('The saved reply history does not match the game.');
  journal.push({type,eventCount:events.length,replies:[null,null,null,null]});
  if(!restoring)return originalCall(type,messages,timeout);
  game._status=type;game._reply=[];const gen=generation;
  for(let l=0;l<4;l++){const id=game.model.player_id[l];queueMicrotask(()=>{if(gen!==generation||aborted)return;try{players[id].action(messages[l],(reply:Reply)=>game.reply(id,reply));}catch(error){failRestore(error);}});}
 };
 game.notify_players=(type:string,messages:any[])=>{
  if(!restoring)return originalNotify(type,messages);const gen=generation;
  for(let l=0;l<4;l++){const id=game.model.player_id[l];queueMicrotask(()=>{if(gen!==generation||aborted)return;try{players[id].action(messages[l]);}catch(error){failRestore(error);}});}
 };
 game.reply=(id:number,reply:Reply={})=>{
  journal.at(-1)!.replies[id]=clone(reply||{});
  if(restoring){
   game._reply[id]=reply||{};
   if(game._reply.filter(Boolean).length===4){const gen=generation;queueMicrotask(()=>{if(gen===generation&&!aborted)try{game.next();}catch(error){failRestore(error);}});}
  }else originalReply(id,reply);
  stabilize();
 };

 // Commit each announced call only after its visual sequence has finished.
 // This also keeps the scoring dialog from covering a winning announcement.
 game.delay=(callback:Function)=>safeReply(callback,{},Math.max(0,announcementUntil-performance.now()));
 const originalAdd=game.add_paipu.bind(game);
 game.add_paipu=(event:any)=>{if(restoring&&events.length<restoreSource!.replay.events.length&&JSON.stringify(event)!==JSON.stringify(restoreSource!.replay.events[events.length]))throw Error('The saved event history does not match the game.');originalAdd(event);events.push(clone(event));};
 const originalDeal=game.qipai.bind(game);
 game.qipai=(wall?:any)=>{const shan=wall||new M.Shan(game._rule);if(restoring&&restoreSource!.replay.walls[walls.length]&&JSON.stringify(shan._pai)!==JSON.stringify(restoreSource!.replay.walls[walls.length]))throw Error('The saved wall does not match the game.');walls.push(shan._pai.slice());originalDeal(shan);};
 game.view={kaiju:()=>{},redraw:()=>{lastEvent=events.at(-1);emit({type:'state',state:snapshot(game.model,lastEvent)});},
  update:(event:any)=>{if(event){lastEvent=event;emit({type:'state',state:snapshot(game.model,event)});}},
  say:(name:string,l:number)=>{
   if(restoring)return;const duration=callDuration(name,settings.speed);if(!duration)return;
   announcementUntil=Math.max(performance.now(),announcementUntil)+duration+80;
   const reply=game.get_reply(l)||{};
   const m=reply.fulou||reply.gang;
   const win=name==='zimo'?game.model.shoupai[l]._zimo:name==='rong'?(game._status==='gang'?game._gang?.[0]+game._gang?.slice(-1):game._dapai?.slice(0,2)):null;
   emit({type:'say',name,wind:l,duration,tiles:m?splitTiles(m.replace(/[+=-]/g,'')):win?[win]:[]});
  },
  summary:(p:any)=>{const event={jieju:p};events.push(clone(event));emit({type:'state',state:snapshot(game.model,event)});}};
 game.kaiju();if(source&&game.model.qijia!==source.replay.qijia)throw Error('The saved initial dealer does not match.');emit({type:'started',seed});
}
self.onmessage=(e:MessageEvent)=>{try{
 const m=e.data;
 if(m.type==='start')start(m.settings);
 else if(m.type==='restore'){const source=parseSession(m.text);start(source.replay.settings,source);}
 else if(m.type==='checkpoint')persistSession(m.requestId);
 else if(m.type==='view-state'&&pending&&m.view?.promptId===pending.id){
  const v=m.view;if(typeof v.ready!=='boolean'||v.selected!==null&&(!Number.isInteger(v.selected)||v.selected<0||v.selected>=tilesOf(game.model.shoupai[human._menfeng]).length))return;
  viewState={promptId:pending.id,selected:v.selected,ready:v.ready};persistSession();
 }
 else if(m.type==='choice'&&pending&&m.promptId===pending.id){
  const choice=pending.choices.find(c=>c.id===m.choiceId);if(!choice)return;
  const id=pending.id;
  if(pending.kind==='discard'||pending.kind==='call')decisions.push({id,eventIndex:events.length-1,kind:pending.kind,hand:game.model.shoupai[human._menfeng].toString(),seat:human._menfeng,publicState:snapshot(game.model,lastEvent),legalChoices:pending.choices,alternatives:pending.analysis??[],choice,elapsedMs:m.elapsedMs??null,hintRequested:!!(pending as any).hintRequested,adviceReport:(pending as any).adviceReport});
  journal.at(-1)!.replies[0]=clone(choice.reply);pending=undefined;viewState=undefined;persistSession();emit({type:'prompt',prompt:null});safeReply(human._callback,choice.reply);if(events.length)autosave();
 }
 else if(m.type==='hint'&&pending&&(pending.kind==='discard'||pending.kind==='call')&&m.promptId===pending.id){
  (pending as any).hintRequested=true;
  const report=(pending as any).adviceReport??explainAdvice(human,pending,lastEvent);
  (pending as any).adviceReport=report;
  persistSession();const choice=report?.choice;
  emit({type:'hint',promptId:pending.id,choice,report,discard:choice?.reply.dapai??''});
 }
 else if(m.type==='export'&&game)emit({type:'export',purpose:m.purpose,replay:replay()});
 else if(m.type==='pause'){paused=true;}
 else if(m.type==='resume'){paused=false;while(delayed.length)delayed.shift()!();}
 else if(m.type==='speed'){settings.speed=Math.max(0,Math.min(1500,+m.value||0));}
}catch(error){if(restoring||e.data.type==='restore')failRestore(error);else emit({type:'error',message:error instanceof Error?error.message:String(error),stack:error instanceof Error?error.stack:''});}};
self.addEventListener('error',(e:any)=>{if(restoring){e.preventDefault?.();failRestore(Error(e.message||'The game worker stopped.'));}else emit({type:'error',message:e.message||'The game worker stopped.'});});

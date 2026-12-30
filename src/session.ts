import {isMikiriProfiles,requireMikiriProfiles} from './mikiri-profiles';
import {validateReplay} from './model';
import {validMatchId} from './statistics';
import type {Settings,Replay,Prompt,State,Reply} from './model';
export const SESSION_ENGINE='majiang-core-1.4.1-tenhou-1-ai-1.3.0';
export const MIKIRI_SESSION_ENGINE='majiang-core-1.4.1-tenhou-1-mikiri-4p-2612-B';
export const MIKIRI_PROFILE_SESSION_ENGINE='majiang-core-1.4.1-tenhou-1-mikiri-4p-2612-profiles';
export function sessionEngine(settings:Settings):string{
 if(settings.aiEngine!=='mikiri')return SESSION_ENGINE;
 return requireMikiriProfiles(settings.mikiriProfiles).every(p=>p==='B')?MIKIRI_SESSION_ENGINE:MIKIRI_PROFILE_SESSION_ENGINE;
}
export interface SessionPhase {type:string;eventCount:number;replies:(Reply|null)[];}
export interface SessionView {promptId:number;selected:number|null;ready:boolean;}
export interface SessionSave {
 format:'riichi-studio-session';version:1;engine:string;savedAt:string;
 replay:Replay;journal:SessionPhase[];
 waiting?:{phase:number;prompt:Prompt;state:State};view?:SessionView;
}
const phaseTypes=['kaiju','qipai','zimo','dapai','fulou','gang','gangzimo','hule','pingju','jieju'];
function validSettings(s:any):s is Settings{return s&&typeof s.name==='string'&&s.name.length<=24&&typeof s.seed==='string'&&s.seed.length<=80&&['east','south'].includes(s.length)&&typeof s.aka==='boolean'&&typeof s.kuitan==='boolean'&&Number.isFinite(s.speed)&&s.speed>=0&&s.speed<=1500&&(s.aiEngine===undefined||s.aiEngine==='kobalab'||s.aiEngine==='mikiri');}
export function parseSession(text:string):SessionSave {
 if(text.length>30*1024*1024)throw Error('Saved match exceeds the 30 MB limit.');
 const s=JSON.parse(text),r=s?.replay;
 if(s?.format!=='riichi-studio-session'||s.version!==1||![SESSION_ENGINE,MIKIRI_SESSION_ENGINE,MIKIRI_PROFILE_SESSION_ENGINE].includes(s.engine))throw Error('This saved match uses an unsupported engine version.');
 if(!r||r.format!=='riichi-studio-replay'||r.version!==1||r.status!=='in-progress'||(r.matchId!==undefined&&!validMatchId(r.matchId))||!validSettings(r.settings)||!Number.isInteger(r.qijia)||r.qijia<0||r.qijia>3||typeof r.createdAt!=='string'||typeof r.title!=='string'||r.title.length>300||!Array.isArray(r.events)||r.events.length>20000||!Array.isArray(r.decisions)||!Array.isArray(r.walls)||!r.walls.every((w:any)=>Array.isArray(w)&&w.length===136&&w.every((p:any)=>typeof p==='string'&&/^[mpsz]\d$/.test(p))))throw Error('The saved match is invalid.');
 if((r.settings.aiEngine==='mikiri')!==([MIKIRI_SESSION_ENGINE,MIKIRI_PROFILE_SESSION_ENGINE].includes(s.engine)))throw Error('Saved match AI engine does not match.');
 if(r.settings.mikiriProfiles!==undefined&&(!isMikiriProfiles(r.settings.mikiriProfiles)||r.settings.aiEngine!=='mikiri'))throw Error('Invalid Mikiri opponent profiles.');
 if(sessionEngine(r.settings)!==s.engine)throw Error('Saved match AI engine does not match.');
 if(r.settings.aiEngine==='mikiri'&&(!r.settings.aka||!r.settings.kuitan))throw Error('Mikiri requires red fives and open tanyao.');
 if(r.events.length)validateReplay(r);
 if(!Array.isArray(s.journal)||!s.journal.length||s.journal.length>40000)throw Error('The saved reply history is invalid.');
 s.journal.forEach((p:any,i:number)=>{
  if(!p||!phaseTypes.includes(p.type)||!Number.isInteger(p.eventCount)||p.eventCount<0||p.eventCount>r.events.length||!Array.isArray(p.replies)||p.replies.length!==4)throw Error('The saved reply history is invalid.');
  for(const reply of p.replies){if(reply===null){if(i<s.journal.length-1)throw Error('The saved reply history is incomplete.');continue;}if(!reply||typeof reply!=='object'||Array.isArray(reply)||Object.entries(reply).some(([k,v])=>!['dapai','hule','fulou','gang','daopai'].includes(k)||typeof v!=='string'||v.length>40))throw Error('The saved reply history is invalid.');}
 });
 if(s.view&&(!s.waiting||s.view.promptId!==s.waiting.prompt?.id||typeof s.view.ready!=='boolean'||s.view.selected!==null&&(!Number.isInteger(s.view.selected)||s.view.selected<0||s.view.selected>13)))throw Error('The saved decision is invalid.');
 if(s.waiting&&(!Number.isInteger(s.waiting.phase)||s.waiting.phase!==s.journal.length-1||!['discard','call','result'].includes(s.waiting.prompt?.kind)||!Number.isInteger(s.waiting.prompt?.id)||!Array.isArray(s.waiting.prompt?.choices)||(s.waiting.prompt.automatic!==undefined&&(s.waiting.prompt.automatic!==true||s.waiting.prompt.kind!=='discard'||s.waiting.prompt.choices.length!==1))||s.journal.at(-1).replies[0]!==null))throw Error('The saved decision is invalid.');
 return s;
}

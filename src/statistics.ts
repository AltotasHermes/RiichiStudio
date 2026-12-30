import type {Replay} from './model';
export type StatsEngine='kobalab'|'mikiri';
export type StatsLength='east'|'south';
export interface MatchStatistics {
 id:string;startedAt:string;engine:StatsEngine;length:StatsLength;rank:number;finalScore:number;matchPoints:number;
 hands:number;wins:number;ron:number;tsumo:number;dealIns:number;riichi:number;openHands:number;draws:number;winPoints:number;
}
export interface StatisticsSummary {
 matches:number;placements:number[];averageRank:number|null;averageScore:number|null;averageMatchPoints:number|null;
 hands:number;wins:number;ron:number;tsumo:number;dealIns:number;riichi:number;openHands:number;draws:number;averageWinPoints:number|null;
}
const integer=(n:unknown,min:number,max:number):n is number=>Number.isSafeInteger(n)&&Number(n)>=min&&Number(n)<=max;
const seat=(n:unknown):n is number=>integer(n,0,3);
export const validMatchId=(id:unknown):id is string=>typeof id==='string'&&id.length>0&&id.length<=300;
export function isMatchStatistics(x:any):x is MatchStatistics {
 if(!x||!validMatchId(x.id)||typeof x.startedAt!=='string'||!Number.isFinite(Date.parse(x.startedAt))||
 !['kobalab','mikiri'].includes(x.engine)||!['east','south'].includes(x.length)||!integer(x.rank,1,4)||
 !integer(x.finalScore,-10000000,10000000)||typeof x.matchPoints!=='number'||!Number.isFinite(x.matchPoints)||Math.abs(x.matchPoints)>100000||
 !integer(x.hands,1,20000)||!integer(x.winPoints,0,1000000000))return false;
 return ['wins','ron','tsumo','dealIns','riichi','openHands','draws'].every(k=>integer(x[k],0,x.hands))&&x.ron+x.tsumo===x.wins&&x.wins+x.dealIns+x.draws<=x.hands;
}
/** Only call for a completed live autosave, never for a replay opened for review.
 * Seats rotate each hand; final rank/score are indexed by fixed player ID. */
export function matchStatistics(r:Replay):MatchStatistics|null {
 if(r?.format!=='riichi-studio-replay'||r.version!==1||r.status!=='complete'||!validMatchId(r.matchId)||!Array.isArray(r.events)||r.events.length>20000||!seat(r.qijia))return null;
 const end=r.events.at(-1)?.jieju;if(!end||!Array.isArray(end.rank)||end.rank.length!==4||new Set(end.rank).size!==4||!end.rank.every((n:unknown)=>integer(n,1,4)))return null;
 const x:MatchStatistics={id:r.matchId,startedAt:r.createdAt,engine:r.settings?.aiEngine==='mikiri'?'mikiri':'kobalab',length:r.settings?.length,
 rank:end.rank[0],finalScore:end.defen?.[0],matchPoints:Number(end.point?.[0]),hands:0,wins:0,ron:0,tsumo:0,dealIns:0,riichi:0,openHands:0,draws:0,winPoints:0};
 let own=-1,settled=false,won=false,dealt=false,declared=false,opened=false,drawn=false,tsumo=false,points=0,pendingRiichi=false;
 const finish=()=>{if(own<0)return true;if(!settled)return false;
  x.hands++;if(won){x.wins++;x.winPoints+=points;if(tsumo)x.tsumo++;else x.ron++;}if(dealt)x.dealIns++;
  if(declared)x.riichi++;if(opened)x.openHands++;if(drawn)x.draws++;return true;};
 for(let i=0;i<r.events.length;i++){
  const e=r.events[i];
  if(!e||typeof e!=='object')return null;
  // A riichi stick is accepted only if the declaration discard is not ronned.
  if(pendingRiichi&&!e.kaigang){if(!e.hule)declared=true;pendingRiichi=false;}
  if(e.qipai){
   if(!finish()||!seat(e.qipai.jushu))return null;
   own=(8-r.qijia-e.qipai.jushu)%4;settled=won=dealt=declared=opened=drawn=tsumo=pendingRiichi=false;points=0;
  }else if(own<0)return null;
  else if(e.dapai?.l===own&&typeof e.dapai.p==='string'&&e.dapai.p.endsWith('*'))pendingRiichi=true;
  else if(e.fulou?.l===own&&typeof e.fulou.m==='string'&&/[+=-]/.test(e.fulou.m))opened=true;
  else if(e.hule){
   const h=e.hule;if(!seat(h.l)||(h.baojia!=null&&!seat(h.baojia))||drawn)return null;settled=true;
   if(h.l===own){if(won||!integer(h.defen,0,10000000))return null;won=true;tsumo=h.baojia==null;points=h.defen;}
   if(h.baojia===own&&h.l!==own)dealt=true;
  }else if(e.pingju){if(settled)return null;settled=drawn=true;}
  else if(e.jieju&&i!==r.events.length-1)return null;
 }
 return finish()&&isMatchStatistics(x)?x:null;
}
export function summarizeStatistics(records:ReadonlyArray<MatchStatistics>,engine:StatsEngine|'all'='all',length:StatsLength|'all'='all'):StatisticsSummary {
 const matches=records.filter(r=>(engine==='all'||r.engine===engine)&&(length==='all'||r.length===length));
 const s:StatisticsSummary={matches:matches.length,placements:[0,0,0,0],averageRank:null,averageScore:null,averageMatchPoints:null,hands:0,wins:0,ron:0,tsumo:0,dealIns:0,riichi:0,openHands:0,draws:0,averageWinPoints:null};
 let rank=0,score=0,matchPoints=0,winPoints=0;
 for(const r of matches){s.placements[r.rank-1]++;rank+=r.rank;score+=r.finalScore;matchPoints+=r.matchPoints;winPoints+=r.winPoints;
  for(const key of ['hands','wins','ron','tsumo','dealIns','riichi','openHands','draws'] as const)s[key]+=r[key];}
 if(s.matches){s.averageRank=rank/s.matches;s.averageScore=score/s.matches;s.averageMatchPoints=matchPoints/s.matches;}
 if(s.wins)s.averageWinPoints=winPoints/s.wins;
 return s;
}
export function parseStatistics(text:string|null):MatchStatistics[]{
 if(text===null)return [];
 const value=JSON.parse(text);
 if(value?.version!==1||!Array.isArray(value.matches)||!value.matches.every(isMatchStatistics)||new Set(value.matches.map((r:MatchStatistics)=>r.id)).size!==value.matches.length)throw Error('Invalid statistics file');
 return value.matches;
}
export function addStatistics(records:MatchStatistics[],record:MatchStatistics):MatchStatistics[]{
 if(!isMatchStatistics(record))throw Error('Invalid match statistics');
 return records.some(r=>r.id===record.id)?records:[...records,record];
}

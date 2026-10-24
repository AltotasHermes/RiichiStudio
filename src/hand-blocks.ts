import {Tile} from './model';
export type BlockKind='sequence'|'triplet'|'pair'|'two-sided'|'edge'|'closed'|'single';
interface LogicalBlock {kind:BlockKind;faces:number[];}
export interface HandBlock {kind:BlockKind;indices:number[];}
export interface HandBlocks {route:'standard'|'seven-pairs'|'orphans';shanten:number;blocks:HandBlock[];}
interface Candidate {groups:LogicalBlock[];m:number;p:number;t:number;g:number;quality:number;}
const face=(code:string)=>{if(!/^(?:[mps][0-9]|z[1-7])$/.test(code))throw Error('Invalid tile');return 'mpsz'.indexOf(code[0])*9+(+code[1]||5)-1;};
const orphan=(n:number)=>n>=27||n%9===0||n%9===8;
function distance(m:number,d:number,g:number,head:boolean){
 const n=head?4:5;if(m>4){d+=m-4;m=4;}if(m+d>4){g+=m+d-4;d=4-m;}if(m+d+g>n)g=n-m-d;
 return 13-m*3-(d+(head?1:0))*2-g;
}
/** Exhaustive shape partitions with memoized count states. A greedy extraction
 * of a first sequence can destroy a better pair or an overlapping shape. */
function standard(counts:number[],fixed:number):LogicalBlock[]{
 const memo=new Map<string,Candidate[]>();
 function solve():Candidate[]{
  const key=counts.join(''),cached=memo.get(key);if(cached)return cached;
  const i=counts.findIndex(n=>n>0);if(i<0)return [{groups:[],m:0,p:0,t:0,g:0,quality:0}];
  const best=new Map<string,Candidate>();
  const add=(kind:BlockKind,faces:number[],m:number,p:number,t:number,g:number,quality:number)=>{
   for(const n of faces)counts[n]--;
   for(const rest of solve()){
    const c={groups:[{kind,faces},...rest.groups],m:rest.m+m,p:rest.p+p,t:rest.t+t,g:rest.g+g,quality:rest.quality+quality};
    if(c.m+fixed>4)continue;const stats=[c.m,c.p,c.t].join(',');const old=best.get(stats);if(!old||c.quality>old.quality)best.set(stats,c);
   }
   for(const n of faces)counts[n]++;
  };
  if(counts[i]>=3)add('triplet',[i,i,i],1,0,0,0,0);
  if(i<27&&i%9<=6&&counts[i+1]&&counts[i+2])add('sequence',[i,i+1,i+2],1,0,0,0,0);
  if(counts[i]>=2)add('pair',[i,i],0,1,0,0,1);
  if(i<27&&i%9<=7&&counts[i+1])add(i%9===0||i%9===7?'edge':'two-sided',[i,i+1],0,0,1,0,i%9===0||i%9===7?0:3);
  if(i<27&&i%9<=6&&counts[i+2])add('closed',[i,i+2],0,0,1,0,1);
  add('single',[i],0,0,0,1,0);
  const out=[...best.values()];memo.set(key,out);return out;
 }
 const score=(c:Candidate)=>Math.min(distance(c.m+fixed,c.p+c.t,c.g,false),c.p?distance(c.m+fixed,c.p+c.t-1,c.g,true):Infinity);
 return solve().sort((a,b)=>score(a)-score(b)||b.m-a.m||Number(b.p>0)-Number(a.p>0)||Math.max(0,a.m+a.p+a.t+fixed-5)-Math.max(0,b.m+b.p+b.t+fixed-5)||b.quality-a.quality)[0]?.groups??[];
}
const cache=new Map<string,{route:HandBlocks['route'];shanten:number;groups:LogicalBlock[]}>();
/** Returns original physical indices. Red fives and the drawn copy are never
 * replaced, removed or written back into the engine hand. Open melds are fixed
 * blocks already visible on the board, not duplicated in the concealed row. */
export function partitionHand(tiles:Tile[],melds:string[]=[]):HandBlocks {
 const counts=Array(34).fill(0) as number[],buckets=Array.from({length:34},()=>[] as number[]);
 tiles.forEach((tile,i)=>{const n=face(tile.code);counts[n]++;buckets[n].push(i);});
 if(tiles.length>14||melds.length>4||counts.some(n=>n>4))throw Error('Invalid hand');
 const key=counts.join('')+'|'+melds.length;let result=cache.get(key);
 if(!result){
  let groups=standard(counts.slice(),melds.length),route:HandBlocks['route']='standard';
  const m=groups.filter(g=>g.kind==='sequence'||g.kind==='triplet').length+melds.length,p=groups.filter(g=>g.kind==='pair').length,t=groups.filter(g=>['two-sided','edge','closed'].includes(g.kind)).length,g=groups.filter(g=>g.kind==='single').length;
  const normal=Math.min(distance(m,p+t,g,false),p?distance(m,p+t-1,g,true):Infinity);
  const pairs=counts.filter(n=>n>=2).length,distinct=counts.filter(n=>n>0).length;
  const seven=melds.length?Infinity:13-pairs*2-Math.min(7-pairs,distinct-pairs);
  const kinds=counts.filter((n,i)=>n>0&&orphan(i)).length,hasPair=counts.some((n,i)=>n>=2&&orphan(i));
  const orphans=melds.length?Infinity:(hasPair?12:13)-kinds;
  if(seven<normal&&seven<=orphans){route='seven-pairs';groups=[];counts.forEach((n,i)=>{if(n>=2)groups.push({kind:'pair',faces:[i,i]});for(let j=n>=2?2:0;j<n;j++)groups.push({kind:'single',faces:[i]});});}
  else if(orphans<normal&&orphans<seven){route='orphans';groups=[];let paired=false;counts.forEach((n,i)=>{if(n>=2&&orphan(i)&&!paired){groups.push({kind:'pair',faces:[i,i]});paired=true;n-=2;}for(let j=0;j<n;j++)groups.push({kind:'single',faces:[i]});});}
  groups=groups.slice().sort((a,b)=>Number(a.kind==='single')-Number(b.kind==='single')||a.faces[0]-b.faces[0]);
  result={route,shanten:Math.min(normal,seven,orphans),groups};if(cache.size>=128)cache.clear();cache.set(key,result);
 }
 return {route:result.route,shanten:result.shanten,blocks:result.groups.map(b=>({kind:b.kind,indices:b.faces.map(n=>buckets[n].shift()!)}))};
}

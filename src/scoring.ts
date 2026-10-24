import {t} from './i18n';
export const yakuNames:Record<string,string>={
 '門前清自摸和':'Menzen tsumo','立直':'Riichi','ダブル立直':'Double riichi','一発':'Ippatsu','槍槓':'Chankan','嶺上開花':'Rinshan kaihou','海底摸月':'Haitei','河底撈魚':'Houtei','平和':'Pinfu','断幺九':'Tanyao','一盃口':'Iipeikou','場風 東':'Round wind East','場風 南':'Round wind South','場風 西':'Round wind West','場風 北':'Round wind North','自風 東':'Seat wind East','自風 南':'Seat wind South','自風 西':'Seat wind West','自風 北':'Seat wind North','門風 東':'Seat wind East','門風 南':'Seat wind South','門風 西':'Seat wind West','門風 北':'Seat wind North','翻牌 白':'White dragon','翻牌 發':'Green dragon','翻牌 中':'Red dragon','混全帯幺九':'Chanta','一気通貫':'Ittsu','三色同順':'Sanshoku doujun','三色同刻':'Sanshoku doukou','三槓子':'Sankantsu','対々和':'Toitoi','三暗刻':'Sanankou','小三元':'Shousangen','混老頭':'Honroutou','七対子':'Chiitoitsu','純全帯幺九':'Junchan','混一色':'Honitsu','二盃口':'Ryanpeikou','清一色':'Chinitsu','天和':'Tenhou','地和':'Chiihou','大三元':'Daisangen','四暗刻':'Suuankou','四暗刻単騎':'Suuankou tanki','字一色':'Tsuuiisou','緑一色':'Ryuuiisou','清老頭':'Chinroutou','国士無双':'Kokushi musou','国士無双十三面':'Kokushi thirteen-sided','大四喜':'Daisuushii','小四喜':'Shousuushii','四槓子':'Suukantsu','九蓮宝燈':'Chuuren poutou','純正九蓮宝燈':'Pure chuuren','ドラ':'Dora','赤ドラ':'Red dora','裏ドラ':'Ura dora'};

// English explanations accompany the customary romanized yaku names.
const descriptions:Record<string,string>={
 '門前清自摸和':'Self draw with a concealed hand','立直':'Ready hand declaration','ダブル立直':'Ready declaration on the opening turn',
 '一発':'Win within one uninterrupted turn after riichi','槍槓':'Robbing an added kan','嶺上開花':'Win on a replacement draw',
 '海底摸月':'Win on the last live-wall draw','河底撈魚':'Win on the last discard','平和':'Concealed sequences with a two-sided wait',
 '断幺九':'All simples','一盃口':'One pair of identical concealed sequences','翻牌 白':'Triplet or kan of white dragons',
 '翻牌 發':'Triplet or kan of green dragons','翻牌 中':'Triplet or kan of red dragons','混全帯幺九':'A terminal or honor in every group',
 '一気通貫':'One through nine in one suit','三色同順':'The same sequence in all suits','三色同刻':'The same triplet in all suits',
 '三槓子':'Three kans','対々和':'All triplets','三暗刻':'Three concealed triplets','小三元':'Two dragon sets and a dragon pair',
 '混老頭':'All terminals and honors','七対子':'Seven distinct pairs','純全帯幺九':'A terminal in every group, without honors',
 '混一色':'One suit with honors','二盃口':'Two pairs of identical concealed sequences','清一色':'One suit without honors',
 '天和':'Dealer win on the opening draw','地和':'Non-dealer win on the opening draw','大三元':'All dragon triplets',
 '四暗刻':'Four concealed triplets','四暗刻単騎':'Four concealed triplets with a pair wait','字一色':'All honors',
 '緑一色':'All green tiles','清老頭':'All terminals','国士無双':'Thirteen orphans','国士無双十三面':'Thirteen orphans with a thirteen-sided wait',
 '大四喜':'All wind triplets','小四喜':'Three wind triplets and a wind pair','四槓子':'Four kans','九蓮宝燈':'Nine gates',
 '純正九蓮宝燈':'Nine gates with a nine-sided wait','ドラ':'Bonus tiles from visible indicators','赤ドラ':'Red five bonus tiles','裏ドラ':'Bonus tiles from hidden indicators after riichi'
};
export function yakuLabel(name:string):string {
 return t(yakuNames[name] || 'Unrecognized scoring item');
}
export function yakuDescription(name:string):string {
 if(descriptions[name])return t(descriptions[name]);
 const wind=name.match(/^(場風|自風|門風) ([東南西北])$/);
 if(wind)return t(wind[1]==='場風'?'Triplet or kan of the round wind':'Triplet or kan of the seat wind');
 return t('Scoring item');
}

export function limitName(h:any):string {
 if(h.damanguan)return h.damanguan===1?t('Yakuman'):h.damanguan+'× '+t('Yakuman');
 const n=h.fanshu||0;
 if(n>=13)return t('Counted yakuman');if(n>=11)return t('Sanbaiman');if(n>=8)return t('Baiman');if(n>=6)return t('Haneman');
 if(n>=5||(h.fu||0)*2**(n+2)>=2000)return t('Mangan');return '';
}
export interface FuDetail {label:string;fu:number;groups:number[];explanation:string;}
export function fuDetails(h:any):FuDetail[] {
 if(h.damanguan)return [];
 const rows:FuDetail[]=[];
 const add=(label:string,fu:number,groups:number[],explanation:string)=>rows.push({label:t(label),fu,groups,explanation:t(explanation)});
 const ms=h.detail?.mianzi,d=h.detail?.hudi;
 if(!Array.isArray(ms)||!d){add('Scored fu',h.fu,[],'This record contains the final fu total without its scoring groups.');return rows;}
 if(ms.length===7){add('Seven pairs · fixed total',25,ms.map((_:any,i:number)=>i),'Seven pairs always scores 25 fu. It is not rounded to 30.');return rows;}
 if(ms.length!==5)return rows;
 add('Base',20,[],'A standard winning hand starts with 20 fu.');
 const pair=ms[0];
 if(pair[0]==='z'){
  const n=+pair[1];if(n===d.zhuangfeng+1)add('Round wind pair',2,[0],'The pair matches the round wind and adds 2 fu.');
  if(n===d.menfeng+1)add('Seat wind pair',2,[0],'The pair matches the winner’s seat wind and adds 2 fu.');
  if(n>=5)add('Dragon pair',2,[0],'A dragon pair adds 2 fu.');
 }
 if(d.danqi)add('Single tile wait',2,[0],'The winning tile completes the pair and adds 2 fu.');
 for(let i=1;i<ms.length;i++){
  const m=ms[i];if(/^[mpsz](\d)\1\1/.test(m)){
   const terminal=/[z19]/.test(m),closed=/^[mpsz](\d)\1\1(?:\1|_!)?$/.test(m),kan=/^[mpsz](\d)\1\1.*\1.*$/.test(m);
   const fu=2*(terminal?2:1)*(closed?2:1)*(kan?4:1);
   add((closed?'Concealed ':'Open ')+(kan?'kan':'triplet')+(terminal?' · terminal / honor':' · simple'),fu,[i],!closed&&/[+=-]!/.test(m)?'Ron completes this triplet. It counts as open for fu even though the hand may still qualify as concealed.':kan?'A kan starts at 8 fu. Concealment doubles it. A terminal or honor doubles it again.':'A triplet starts at 2 fu. Concealment doubles it. A terminal or honor doubles it again.');
  }else{
   if(/^[mps]\d\d[+=\-_]!\d$/.test(m))add('Closed wait',2,[i],'The winning tile is the middle tile of this sequence and adds 2 fu.');
   if(/^[mps](123[+=\-_]!|7[+=\-_]!89)$/.test(m))add('Edge wait',2,[i],'The winning tile is 3 for 1–2 or 7 for 8–9. This edge wait adds 2 fu.');
  }
 }
 if(d.zimo&&!d.pinghu)add('Self draw',2,[],'Self draw adds 2 fu. Pinfu tsumo is the exception and remains 20 fu.');
 if(!d.zimo&&d.menqian)add('Concealed ron',10,[],'A ron with a concealed hand adds 10 fu. A concealed kan does not open the hand.');
 const total=rows.reduce((n,r)=>n+r.fu,0);
 if(h.fu>total)add(!d.menqian&&!d.zimo&&total===20?'Open hand minimum':'Round up to next 10',h.fu-total,[],!d.menqian&&!d.zimo&&total===20?'An open ron with no other fu uses a 30-fu minimum.':'The subtotal is rounded up to the next multiple of 10.');
 return rows;
}
export function fuRows(h:any):{label:string;fu:number}[]{return fuDetails(h).map(({label,fu})=>({label,fu}));}
export function basicPoints(h:any):number {
 if(h.damanguan)return 8000*h.damanguan;
 const n=h.fanshu||0;return n>=13?8000:n>=11?6000:n>=8?4000:n>=6?3000:Math.min(2000,(h.fu||0)*2**(n+2));
}

/** ASCII Hepburn-style spellings remain Latin in both UI languages. */
export const yakuRomajiNames:Record<string,string>={...yakuNames,
 '門前清自摸和':'Menzen tsumo','ダブル立直':'Daburu riichi',
 '翻牌 白':'Yakuhai · Haku','翻牌 發':'Yakuhai · Hatsu','翻牌 中':'Yakuhai · Chun',
 '国士無双十三面':'Kokushi musou juusanmen machi','純正九蓮宝燈':'Junsei chuuren poutou',
 '赤ドラ':'Aka dora','裏ドラ':'Ura dora'
};
for(const [jp,romaji] of [['東','Ton'],['南','Nan'],['西','Shaa'],['北','Pei']]){
 yakuRomajiNames['場風 '+jp]='Yakuhai · Bakaze '+romaji;
 yakuRomajiNames['自風 '+jp]=yakuRomajiNames['門風 '+jp]='Yakuhai · Jikaze '+romaji;
}
export function yakuRomaji(name:string):string{return yakuRomajiNames[name]??'Unknown yaku';}

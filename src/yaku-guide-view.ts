import {t} from './i18n';
import {asset,tileName} from './model';
import {yakuLabel,yakuRomaji,yakuDescription} from './scoring';
import {YakuGuide,GuideItem} from './yaku-guide';
const esc=(s:unknown)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const han=(item:GuideItem)=>typeof item.han==='string'?t('Yakuman'):item.han+' '+t('han');
export function guideReason(item:GuideItem,held=false):string{
 switch(item.reason){
  case 'score':return t('Confirmed by the scoring engine.');
  case 'shape':return t('Winning shape verified; situational yaku are settled on winning.');
  case 'riichi':return t(held?'Riichi has been declared.':'Reach tenpai with a closed hand and declare riichi.');
  case 'yakuhai':return t(held?'Keep this value-honor triplet or kan.':'Complete this value-honor pair into a triplet.');
  case 'simples':return held?t('Keep terminals and honors out of the hand.'):t('Terminals or honors to replace')+' · '+item.needed;
  case 'flush':return t(held?'Keep this suit composition.':'Tiles outside the target composition')+(held?'':' · '+item.needed);
  case 'pairs':return t('Distinct pairs still needed')+' · '+item.needed;
  case 'triplets':return item.needed?t('Triplet or kan groups still needed')+' · '+item.needed:t('All four triplet groups are present.');
  case 'sequences':return t('Closed sequences with a non-value pair and a two-sided wait.');
  case 'orphans':return t('Keep one of each terminal and honor, plus one duplicate.');
  case 'template':return item.needed?t('Tiles missing from the shown pattern')+' · '+item.needed:t('The tiles for this pattern are present.');
  case 'wait':{
   const waits=item.waits??[];return t(waits.some(w=>w.ron)?'Available on the listed winning tiles.':'Self draw is required on the listed tiles.');
  }
 }
}
function row(item:GuideItem,held:boolean){return `<button type="button" class="yaku-guide-row ${held?'is-held':''}" data-yaku-name="${esc(item.name)}" data-yaku-section="${held?'held':'target'}" data-yaku-tooltip="${esc(yakuRomaji(item.name)+' · '+yakuDescription(item.name))}" aria-label="${esc(t('More about this yaku')+' · '+yakuLabel(item.name))}"><span class="yaku-guide-line"><span>${esc(yakuLabel(item.name))}</span><b>${esc(han(item))}</b></span><span class="yaku-guide-reason">${esc(guideReason(item,held))}</span></button>`;}
export function yakuGuideMarkup(guide:YakuGuide|undefined,open:boolean):string{
 if(!guide)return '<section id="yaku-guide" hidden></section>';
 return `<section id="yaku-guide" class="divider yaku-guide"><details ${open?'open':''}><summary>${t('Yaku guide')}</summary><div class="yaku-guide-context">${guide.preview?t('After selected discard')+' · '+esc(tileName(guide.preview)):t('Current hand')}</div><div class="yaku-guide-label">${t(guide.complete?(guide.held.every(item=>item.reason==='score')?'Counted on this win':'Winning shape'):'Basis in hand')}</div>${guide.held.length?guide.held.map(item=>row(item,true)).join(''):`<p class="yaku-guide-empty">${t('No established yaku yet')}</p>`}${!guide.complete?`<div class="yaku-guide-label target-label">${t(guide.targets.length>0&&guide.targets.every(item=>item.reason==='wait')?'Yaku on current waits':'Closest directions')}</div>${guide.targets.length?guide.targets.slice(0,2).map(item=>row(item,false)).join(''):`<p class="yaku-guide-empty">${t(guide.deadWait?'All shape waits are already visible.':'No nearby additional yaku found.')}</p>`}`:''}${guide.furiten?`<p class="yaku-guide-warning">${t('Discard furiten · self draw only on this wait.')}</p>`:''}${guide.dora||guide.aka?`<div class="yaku-guide-bonus" title="${t('Dora are bonuses, not a yaku.')}">${t('Bonus tiles')} · ${t('Dora')} ${guide.dora} · ${t('Red dora')} ${guide.aka}</div>`:''}<p class="yaku-guide-footnote">${t(guide.complete&&guide.held.every(item=>item.reason==='score')?'Confirmed by the scoring engine.':'Yaku are awarded only on a legal winning hand.')}</p></details></section>`;
}
function tileFaces(codes:string[]){return `<div class="yaku-guide-tiles">${codes.map(code=>`<span class="tile" title="${esc(tileName(code))}"><img src="${asset(code)}" alt="${esc(tileName(code))}" draggable="false"></span>`).join('')}</div>`;}
export function yakuGuideDetail(guide:YakuGuide,item:GuideItem,held:boolean):string{
 const waits=item.waits??[];
 return `<p class="yaku-romaji" lang="ja-Latn">${esc(yakuRomaji(item.name))} · ${esc(han(item))}</p><p class="rules-text" style="margin-top:12px">${esc(yakuDescription(item.name))}</p><div class="formula">${esc(guideReason(item,held))}${item.reason==='flush'?'<br>'+esc(t('Target suit'))+' · '+esc(tileName((item.suit??'m')+'1').slice(2)):''}</div>${item.tiles?tileFaces(item.tiles):''}${item.reason==='template'?`<p class="subtle">${t('The winning decomposition must retain this pattern.')}</p>`:''}${waits.length?`<table class="rules-table"><thead><tr><th>${t('Winning tile')}</th><th>${t('Unseen copies')}</th><th>${t('Win method')}</th></tr></thead><tbody>${waits.map(w=>`<tr><td>${tileFaces([w.tile])}</td><td>${w.unseen}</td><td>${w.ron?t('Ron')+' / ':''}${w.tsumo?t('Tsumo'):''}</td></tr>`).join('')}</tbody></table>`:''}<p class="rules-text">${t('Structural guide, not a win forecast.')}</p><p class="subtle" style="margin-top:12px">${t('Preserve the listed conditions until winning. Yaku can share tiles and their values cannot always be added together.')}</p><p class="subtle" style="margin-top:12px">${t('Only your hand and public tiles are used. Unseen copies include opponents’ hands and the dead wall. Temporary furiten and other win restrictions still apply.')}</p>${guide.closed&&!guide.held.some(y=>y.name==='立直')?`<p class="subtle" style="margin-top:12px">${t('A closed hand also keeps the riichi route open, subject to score and wall restrictions.')}</p>`:''}`;
}

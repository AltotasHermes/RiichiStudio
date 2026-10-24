import {asset,splitTiles,tileName,State} from './model';
import {scoringGroups,scoreEvidence} from './score-explanation';
import {t} from './i18n';
const esc=(s:unknown)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function scoreHand(h:any,s:State,selection=''){
 const groups=scoringGroups(h),e=scoreEvidence(h,s.indicators,selection,groups);
 const hasHighlights=!!e&&(e.groups.length>0||!!e.tiles?.length);
 const face=(p:string,classes='',attrs='')=>`<span class="tile ${classes}" ${attrs} title="${esc(tileName(p))}"><img src="${asset(p)}" alt="${esc(tileName(p))}" draggable="false"></span>`;
 return groups.length?`<div class="winner-tiles scoring-hand ${hasHighlights?'has-evidence':''}" aria-label="${t('Groups used for this score')}">${groups.map((g,i)=>`<span class="scoring-group ${g.open?'scoring-open':''}" data-score-group="${i}" title="${t(g.open?'Open group':'Concealed group')}">${g.tiles.map((p,j)=>{const highlighted=!!e&&(e.groups.includes(i)||!!e.tiles?.some(x=>x.group===i&&x.tile===j));return face(p,`${highlighted?'score-highlight':''} ${g.winning===j?'score-winning':''}`,`data-score-tile="${i}-${j}" ${g.winning===j?`aria-label="${esc(tileName(p))} · ${t('Winning tile')}"`:''}`);}).join('')}</span>`).join('')}</div>`:`<div class="winner-tiles">${splitTiles(h.shoupai).map(p=>face(p)).join('')}</div>`;
}
export function scoreExplanation(h:any,s:State,selection=''){
 const e=scoreEvidence(h,s.indicators,selection);
 return e?`<strong>${esc(e.label)}</strong><p>${esc(e.description)}</p>`:`<p>${t(scoringGroups(h).length?'Select a yaku or fu item to explain this score. The marked tile completed the hand.':'Select a yaku or fu item to explain this score.')}</p>`;
}
export function updateScoreIndicators(root:ParentNode,h:any,s:State,selection=''){
 const e=scoreEvidence(h,s.indicators,selection);
 root.querySelectorAll<HTMLElement>('[data-score-indicator]').forEach(node=>{const [kind,n]=node.dataset.scoreIndicator!.split('-');node.classList.toggle('score-highlight',!!e?.indicators?.includes(+n)&&!!e.ura===(kind==='ura'));});
}

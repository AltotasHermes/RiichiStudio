import {decisionLessonMarkup} from './decision-lesson-view';
import type {AdviceReport,AdviceOption,AdviceReason} from './advice';
import {t,numberText} from './i18n';
import {tileName} from './model';
import type {Choice,State} from './model';
import {meldMarkup} from './board';
const esc=(s:unknown)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const reasons:Record<AdviceReason,string>={
 mikiri:'Mikiri recommends this legal action using its learned policy.',
 win:'A legal win is available now. The AI chooses to take it.',
 abort:'The AI rates this opening hand as distant from tenpai and chooses the available nine-terminals draw.',
 riichi:'This discard reaches tenpai with a closed hand. The AI selects riichi at its attack-score threshold.',
 kan:'The AI selects this kan under its hand-development policy. A replacement draw follows.',
 forced:'Riichi is already declared. This recommendation is the legal drawn-tile discard.',
 defense:'This discard has a lower danger index than an evaluated alternative with a higher attack score.',
 attack:'This discard has the highest attack score among the alternatives recorded by the AI search.',
 efficiency:'This discard keeps the best structural shanten and maximum visible-information ukeire among the legal discards.',
 balance:'The AI selects this discard using its hand-value and defense policy. Raw ukeire alone does not explain the choice.',
 'call-value':'The AI gives this call a higher attack score than passing in its current search.',
 'call-route':'The AI selects this call to pursue a yaku-compatible development route.',
 'pass-value':'Passing scores at least as well as the call alternatives recorded by the AI search.',
 'pass-defense':'An opponent has declared riichi while this hand is distant from tenpai. The AI declines calls in this situation.',
 'pass-route':'The AI finds no call to select under its current yaku and defense policy.'
};
export function adviceSummary(report:AdviceReport){
 if(report.engine==='mikiri'){
  if(report.disposition==='forced')return t('Only one legal action is available. No Mikiri inference was needed.');
  if(report.disposition==='no-action')return t('Mikiri returned no action and passing is legal.');
  if(report.disposition==='legal-alternative')return t('Mikiri prefers this available legal alternative. Its first choice was unavailable under the table rules.');
 }
 return t(reasons[report.reason]);
}
function action(option:AdviceOption){const c=option.choice;return esc(t(c.label))+(c.tile?' · '+esc(tileName(c.tile)):'')+(c.meld?'<span class="advice-meld">'+meldMarkup(c.meld)+'</span>':'');}
const metric=(n:number|undefined)=>n===undefined?'—':numberText(Math.round(n*100)/100);
export function adviceDetail(report:AdviceReport,answer?:Choice,context?:State){
 const native=report.engine==='mikiri';
 const selected=report.options.find(o=>o.choice.id===report.choice.id)!;
 const alternatives=report.options.filter(o=>o!==selected).sort((a,b)=>(native?(b.probability??-Infinity)-(a.probability??-Infinity):(b.attack??-Infinity)-(a.attack??-Infinity))||(a.shanten??Infinity)-(b.shanten??Infinity)||(b.ukeire??0)-(a.ukeire??0));
 // Passing is an essential comparator for calls, even when other melds rank higher.
 const pass=alternatives.find(o=>o.choice.kind==='pass');
 const answered=answer?(report.options.find(o=>o.choice.id===answer.id)??{choice:answer}):undefined;
 const rows=[selected,...(answered&&answered!==selected?[answered]:[]),...(pass&&pass!==answered?[pass]:[]),...alternatives.filter(o=>o!==pass&&o!==answered)].slice(0,6);
 return `<p class="subtle study-source">${native?'Mikiri':'Kobalab'}</p>${answer?`<p class="subtle practice-note">${t('Your practice answer is marked in the comparison. The explanation describes the AI recommendation.')}</p>`:''}${decisionLessonMarkup(report,adviceSummary(report),context)}${report.opensHand?`<p class="advice-note">${t('This opens the hand. Riichi and closed-hand tsumo become unavailable.')}</p>`:''}${report.keepsClosed?`<p class="advice-note">${t('Passing preserves a closed hand. A later riichi still requires tenpai and the usual table conditions.')}</p>`:''}<div class="advice-table-scroll"><table class="analysis-table advice-table"><thead><tr><th>${t('Action')}</th><th>${t('Shanten')}</th><th>${t('Ukeire')}</th>${native?`<th>${t('Mikiri preference')}</th>`:`<th>${t('AI attack score')}</th><th>${t('AI danger index')}</th>`}</tr></thead><tbody>${rows.map(o=>`<tr class="${o===selected?'decision-selected':''}" data-advice-choice="${esc(o.choice.id)}" ${o===answered?'data-practice-answer="true"':''}><td>${action(o)}${o===answered?`<small class="advice-choice-note">${t('Your answer')}</small>`:''}${o===selected?`<small class="advice-choice-note">${t('Recommended')}</small>`:''}${o.shapeDiscard?`<small class="advice-choice-note">${t('Best shape discard')} · ${esc(tileName(o.shapeDiscard))}</small>`:''}${o.choice.kind==='kan'?`<small class="advice-choice-note">${t('Before replacement draw')}</small>`:''}</td><td>${o.shanten===-1?t('Winning hand'):o.shanten===0?t('Tenpai'):metric(o.shanten)}</td><td>${metric(o.ukeire)}</td>${native?`<td>${o.probability===undefined?'—':metric(o.probability*100)+'%'}</td>`:`<td>${metric(o.attack)}</td><td>${metric(o.danger)}</td>`}</tr>`).join('')}</tbody></table></div><p class="subtle advice-note">${t('Up to six alternatives are shown. A dash means the search did not provide that metric.')}</p><details class="advice-method"><summary>${t('How to read these values')}</summary>${native?`<p class="subtle advice-note">${t('Mikiri preference is the model action probability in its native ranking. It is not a win probability, expected value or danger estimate. Unlisted actions are not assigned a zero probability.')}</p>`:`<p class="subtle advice-note">${t('Attack scores are heuristic search values, not expected point payments. Closed-hand forecasts may assume future riichi. They do not separately compare riichi with damaten.')}</p><p class="subtle advice-note">${t('Danger is the AI model index, not a probability. A lower value does not guarantee a safe discard.')}</p>`}<p class="subtle advice-note">${t('Call shanten and ukeire use the structurally best legal next discard. Kan figures precede the replacement draw. Ukeire includes unseen opponent and dead-wall tiles.')}</p><p class="subtle advice-note">${t('Only information available at this decision is used. The recommendation does not predict the result of the hand.')}</p></details>`;
}

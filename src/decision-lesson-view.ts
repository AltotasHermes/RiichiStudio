import type {AdviceReport} from './advice';
import {decisionLesson} from './decision-lesson';
import type {State} from './model';
import {t,numberText} from './i18n';
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export const checkpointText={
 opening:'In the opening, check whether a valuable route is worth preserving while there is time to develop it.',
 middle:'Your first row of discards is complete. Reassess whether the original plan still fits the visible table.',
 late:'Your second row of discards is complete. Reassess whether the remaining draws justify continuing the original plan.'
};
export const tradeoffText={
 'value-over-shanten':'Another legal discard has a lower shanten. The recommendation has a higher recorded attack score.',
 'value-over-ukeire':'Another legal discard has more ukeire at the same shanten. The recommendation has a higher recorded attack score.'
};
export function decisionLessonMarkup(report:AdviceReport,application:string,context?:State){
 const lesson=decisionLesson(report,context),checkpoint=lesson.checkpoint;
 return `<section class="decision-lesson" data-lesson-topic="${lesson.topic}"><div class="eyebrow">${t('Learning principle')}</div><p class="lesson-principle">${esc(t(lesson.principle))}</p><div class="eyebrow">${t('In this position')}</div><p class="lesson-application">${esc(application)}</p>${lesson.tradeoff?`<p class="lesson-evidence subtle" data-lesson-tradeoff="${lesson.tradeoff}">${esc(t(tradeoffText[lesson.tradeoff]))}</p>`:''}<details class="lesson-transfer"><summary>${t('Apply it to another hand')}</summary><p>${esc(t(lesson.question))}</p>${checkpoint?`<div class="lesson-checkpoint" data-checkpoint-phase="${checkpoint.phase}" data-own-discards="${checkpoint.discards}"><strong>${t('Plan checkpoint')} · ${esc(t('{n} discards in your river').replace('{n}',numberText(checkpoint.discards)))}</strong><p>${esc(t(checkpointText[checkpoint.phase]))}</p></div>`:''}<p class="subtle">${t('Use the principle as a starting point. Check the current situation before applying it.')}</p></details></section>`;
}

import type {AdviceReport,AdviceReason} from './advice';
import type {State} from './model';

export type LessonTopic='policy'|'development'|'value'|'defense'|'call'|'riichi'|'kan'|'win'|'forced'|'abort';
export interface DecisionLesson {
 topic:LessonTopic;
 principle:string;
 question:string;
 tradeoff?:'value-over-shanten'|'value-over-ukeire';
 checkpoint?:{discards:number;phase:'opening'|'middle'|'late'};
}
const topics:Record<AdviceReason,LessonTopic>={
 mikiri:'policy',win:'win',abort:'abort',riichi:'riichi',kan:'kan',forced:'forced',defense:'defense',
 efficiency:'development',attack:'value',balance:'value',
 'call-value':'call','call-route':'call','pass-value':'call','pass-defense':'defense','pass-route':'call'
};
export const lessonText:Record<LessonTopic,{principle:string;question:string}>={
 policy:{
  principle:'A model preference expresses a choice among available actions. Compare the recommendation with the hand structure and the visible table.',
  question:'What advantages and risks can you identify in this position? The model ranking alone does not explain its reasoning.'
 },
 development:{
  principle:'Build useful shapes toward a complete hand. Ukeire measures immediate improvement; the value of the resulting hand still matters.',
  question:'Which block would you keep if the quickest route left you with a cheap hand? Check whether another discard preserves a useful improvement.'
 },
 value:{
  principle:'Develop a hand worth winning. A faster tenpai can lose its appeal when the resulting hand has little value.',
  question:'What valuable route would you give up to reach tenpai sooner? Check whether that sacrifice is worthwhile at this stage.'
 },
 defense:{
  principle:'Protecting points is part of playing a good match. Compare the opportunity in your hand with the threat before deciding to push.',
  question:'What would justify pushing this hand against the visible threat? Consider whether you could still defend after another dangerous draw.'
 },
 call:{
  principle:'A call commits part of your hand to a plan. Compare the gain in speed with the value you give up, and consider your remaining defensive options.',
  question:'What does this call achieve that passing cannot? Check the yaku route and whether the remaining hand could defend.'
 },
 riichi:{
  principle:'Riichi increases the potential value of a closed tenpai. It also commits you to drawn-tile discards until the hand ends.',
  question:'What do you gain by declaring now, and what flexibility do you give up? The attack figures here do not separately price riichi against damaten.'
 },
 kan:{
  principle:'A kan changes the conditions for everyone at the table. Consider the benefit to your hand before committing to the replacement draw.',
  question:'Would the kan still fit your plan if its new indicator helped an opponent? The comparison is made before the replacement tile is known.'
 },
 win:{
  principle:'An available legal win secures the current hand. Its effect on the match depends on the score situation.',
  question:'How would this win change your position in the match? This comparison does not calculate the value of declining it.'
 },
 forced:{
  principle:'A declared riichi fixes the hand. The next drawn tile must be discarded unless another legal action is available.',
  question:'Revisit the earlier riichi declaration to assess the commitment. This drawn-tile discard cannot recover the flexibility already given up.'
 },
 abort:{
  principle:'An available abortive draw is a choice about restarting the hand. Compare it with the development potential of the current opening.',
  question:'Which realistic route would make you continue this hand? The AI choice here is a heuristic assessment of the opening.'
 }
};

/** A teaching layer over recorded evidence, never a second move policy.
 * Context is optional for legacy reports. Only the human river length is read;
 * revealed opponent faces, future events and wall identities are irrelevant. */
export function decisionLesson(report:AdviceReport,context?:State):DecisionLesson {
 const topic=topics[report.reason],lesson:DecisionLesson={topic,...lessonText[topic]};
 const chosen=report.options.find(o=>o.choice.id===report.choice.id);
 if(chosen?.choice.kind==='discard'&&chosen.attack!==undefined&&chosen.shanten!==undefined){
  const alternatives=report.options.filter(o=>o.choice.kind==='discard'&&o.choice.id!==chosen.choice.id&&o.attack!==undefined&&o.shanten!==undefined&&chosen.attack!>o.attack+1e-7);
  if(alternatives.some(o=>o.shanten!<chosen.shanten!))lesson.tradeoff='value-over-shanten';
  else if(alternatives.some(o=>o.shanten===chosen.shanten&&o.ukeire!==undefined&&chosen.ukeire!==undefined&&o.ukeire>chosen.ukeire))lesson.tradeoff='value-over-ukeire';
 }
 const own=context?.seats?.find(s=>s.id===0),discards=own?.river?.length;
 if(!['win','forced','abort'].includes(topic)&&Number.isInteger(discards)&&discards!>=0&&discards!<=24){
  lesson.checkpoint={discards:discards!,phase:discards!>=12?'late':discards!>=6?'middle':'opening'};
 }
 return lesson;
}

import {isMikiriProfile,isMikiriProfiles,requireMikiriProfiles} from './mikiri-profiles';
import type {MikiriProfiles} from './mikiri-profiles';
import {mikiriProfileMarkup,mikiriProfileSummary} from './mikiri-profiles-view';
import {recordBrowserStatistics,readBrowserStatistics} from './statistics-browser';
import {statisticsMarkup} from './statistics-view';
import type {StatisticsFilter} from './statistics-view';
import type {MatchStatistics} from './statistics';
import {handRow} from './hand-block-view';
import {SoundEffects} from './sound-effects';
import {TableSounds} from './table-sounds';
import {PracticeAttempt,practiceTask,startAttempt,tileChoice,selectPractice,confirmPractice} from './practice';
import {practiceAction,practiceHand,practiceActions,practiceSidebar} from './practice-view';
import type {MatchStudy} from './match-review';
import type {EngineId} from './ai-provider';
import {matchStudyMarkup} from './match-review-view';
import {scoreHand,scoreExplanation,updateScoreIndicators} from './score-view';
import {SessionSave,SessionView,parseSession} from './session';
import {readSessionStore,writeSessionStore} from './session-store';
import {AdviceReport,isAdviceReport} from './advice';
import {adviceSummary,adviceDetail} from './advice-view';
import {bindYakuTooltips,hideYakuTooltip} from './yaku-tooltip';
import {analyzeYaku,YakuGuide,GuideItem} from './yaku-guide';
import {yakuGuideMarkup,yakuGuideDetail} from './yaku-guide-view';
import {analysisMarkdown} from './export';
import {t,locale,setLocale,windName,numberText,ru} from './i18n';
import {asset,tileName,splitTiles,winds,defaults,Settings,State,Prompt,Choice,Replay,replayState,validateReplay,eventLabel,drawNames,VERSION} from './model';
import {yakuLabel,yakuRomaji,yakuDescription,limitName,fuRows,basicPoints} from './scoring';
import {Announcer,callStyles,CallKind} from './announcements';
import {boardMarkup,meldMarkup} from './board';
import type {NativeResult} from './ai-provider';
import type {MjaiEvent} from './mjai-adapter';
declare global { interface Window { desktop?:{mikiriOpen:(token:string,profiles?:MikiriProfiles)=>Promise<void>;mikiriEvaluate:(token:string,slot:number,history:MjaiEvent[])=>Promise<NativeResult>;mikiriClose:(token:string)=>Promise<void>;mikiriReviewOpen:(token:string)=>Promise<void>;mikiriReviewEvaluate:(token:string,history:MjaiEvent[])=>Promise<NativeResult>;mikiriReviewClose:(token:string)=>Promise<void>;save:(text:string,kind:string,language?:string)=>Promise<boolean>;open:(language?:string)=>Promise<string|null>;autosave:(text:string)=>Promise<boolean>;recovery:()=>Promise<string|null>;saveSession:(text:string|null)=>Promise<boolean>;readSession:()=>Promise<string|null>;readStatistics:()=>Promise<MatchStatistics[]>;retryStatistics:(text:string)=>Promise<boolean>;onPrepareClose:(handler:()=>void)=>void;closeReady:(saved?:boolean)=>Promise<void>;}; } }
let initialLanguage='ru';
try{const savedLanguage=localStorage.getItem('riichi-language');if(savedLanguage==='en'||savedLanguage==='ru')initialLanguage=savedLanguage;}catch{}
setLocale(initialLanguage);
document.documentElement.lang=locale();
const app=document.querySelector<HTMLDivElement>('#app')!;
const overlay=document.querySelector<HTMLDivElement>('#overlay')!;
let soundEnabled=true;
try{soundEnabled=localStorage.getItem('riichi-sound-enabled')!=='false';}catch{}
const soundEffects=new SoundEffects(soundEnabled),tableSounds=new TableSounds(soundEffects);
const soundForeground=()=>document.visibilityState==='visible'&&document.hasFocus();
const announcer=new Announcer(call=>{if(screenMode==='live'&&soundForeground())soundEffects.play(call.kind);});
const unlockSound=(e:Event)=>{if(e.isTrusted&&!(e.target instanceof Element&&e.target.closest('.sound-toggle'))&&soundForeground())soundEffects.unlock();};
document.addEventListener('pointerdown',unlockSound,true);document.addEventListener('keydown',unlockSound,true);
document.addEventListener('visibilitychange',()=>{if(document.hidden)soundEffects.stop();});
window.addEventListener('blur',()=>soundEffects.stop());window.addEventListener('pagehide',()=>soundEffects.dispose());
let settings:Settings={...defaults};
try{settings={...settings,...JSON.parse(localStorage.getItem('riichi-settings')||'{}')};}catch{}
settings.aiEngine=settings.aiEngine==='mikiri'?'mikiri':'kobalab';
let preferredMikiriProfiles:MikiriProfiles=['B','B','B'];
try{const stored=JSON.parse(localStorage.getItem('riichi-mikiri-profiles')||'null');if(isMikiriProfiles(stored))preferredMikiriProfiles=stored;}catch{}
let mikiriToken:string|undefined,startingTable=false;
let worker:Worker|undefined,state:State|undefined,prompt:Prompt|null=null;
let screenMode:'lobby'|'live'|'review'|'practice'='lobby',selected:number|null=null,ready=false,coach=false;
let lastAdvice:AdviceReport|undefined;
let showBlocks=false;
try{showBlocks=localStorage.getItem('riichi-show-blocks')==='true';}catch{}
let promptAt=0,lastHint:Choice|undefined,log:{event:any;state:State}[]=[],liveFinished=false;
let review:Replay|undefined,index=0,reveal=false,playing:number|undefined,recovery:string|null=null,liveState:State|undefined;
let practice:PracticeAttempt|undefined,practiceOrigin:{replay:Replay;study:MatchStudy;decisionId:number;screen:'live'|'review'}|undefined;
let studyWorker:Worker|undefined,studyToken:string|undefined;const studyCache=new WeakMap<Replay,Map<EngineId,MatchStudy>>();
const selectedEngine=():EngineId=>settings.aiEngine==='mikiri'?'mikiri':'kobalab';
const cachedStudy=(r:Replay)=>studyCache.get(r)?.get(selectedEngine());
let savedSession:SessionSave|undefined,restoredView:SessionView|undefined,sessionWrites=Promise.resolve(),sessionWriteWarning=false;
let modalRefresh:(()=>void)|undefined;
let statsOpen=false,statsPaused:Worker|undefined,statsRecords:MatchStatistics[]|undefined,statsError=false,statsGeneration=0;
let statsWrites:Promise<void>=Promise.resolve(),statsFilter:StatisticsFilter={engine:'all',length:'all'};
const failedStatistics=new Map<string,Replay>();

let openedResultId=0,busy=false,seed='',toastTimer:number;
const esc=(s:any)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const fmt=numberText;
const signed=(n:number)=>(n>0?'+':'')+fmt(n);
function tile(code:string,classes='',attrs=''){return `<span class="tile ${classes}" title="${esc(tileName(code))}" ${attrs}><img draggable="false" src="${asset(code)}" alt="${esc(tileName(code))}"></span>`;}
function meld(m:string,conceal=false){return meldMarkup(m,conceal);}
function toast(s:string){const t=document.querySelector('#toast')!;t.textContent=s;t.classList.add('show');clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>t.classList.remove('show'),3000);}
function themeAttributes(){const dark=document.documentElement.dataset.theme==='dark';return {dark,label:t(dark?'Use light theme':'Use dark theme'),icon:dark?'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>':'<path d="M20.5 14A8.5 8.5 0 0 1 10 3.5 8.5 8.5 0 1 0 20.5 14Z"/>'};}
function themeControl(){const a=themeAttributes();return `<button class="theme-toggle quiet" type="button" title="${a.label}" aria-label="${a.label}" aria-pressed="${a.dark}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${a.icon}</svg></button>`;}
function refreshThemeControls(){const a=themeAttributes();document.querySelectorAll<HTMLButtonElement>('.theme-toggle').forEach(b=>{b.title=a.label;b.setAttribute('aria-label',a.label);b.setAttribute('aria-pressed',String(a.dark));b.querySelector('svg')!.innerHTML=a.icon;});}
window.addEventListener('riichi-theme-change',refreshThemeControls);
function bindTheme(root:ParentNode){root.querySelectorAll<HTMLButtonElement>('.theme-toggle').forEach(button=>button.addEventListener('click',()=>{const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=theme;try{localStorage.setItem('riichi-theme',theme);}catch{}refreshThemeControls();}));}
function soundAttributes(){return {enabled:soundEffects.enabled,label:t(soundEffects.enabled?'Mute sound':'Enable sound'),icon:'<path d="M11 5 6 9H3v6h3l5 4Z"/>'+(soundEffects.enabled?'<path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>':'<path d="m16 9 5 6m0-6-5 6"/>')};}
function soundControl(){const a=soundAttributes();return `<button class="sound-toggle quiet" type="button" title="${a.label}" aria-label="${a.label}" aria-pressed="${a.enabled}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${a.icon}</svg></button>`;}
function refreshSoundControls(){const a=soundAttributes();document.querySelectorAll<HTMLButtonElement>('.sound-toggle').forEach(b=>{b.title=a.label;b.setAttribute('aria-label',a.label);b.setAttribute('aria-pressed',String(a.enabled));b.querySelector('svg')!.innerHTML=a.icon;});}
function bindSound(root:ParentNode){root.querySelectorAll<HTMLButtonElement>('.sound-toggle').forEach(b=>b.addEventListener('click',()=>{soundEffects.setEnabled(!soundEffects.enabled);try{localStorage.setItem('riichi-sound-enabled',String(soundEffects.enabled));}catch{}refreshSoundControls();if(soundEffects.enabled&&soundForeground())soundEffects.unlock();}));}
function languageControl(){return `<label class="language-control"><span class="sr-only">${locale()==='ru'?'Язык':'Language'}</span><select class="language-select" aria-label="${locale()==='ru'?'Язык':'Language'}"><option value="en" ${locale()==='en'?'selected':''}>English</option><option value="ru" ${locale()==='ru'?'selected':''}>Русский</option></select></label>`;}
function bindLanguage(root:ParentNode){root.querySelectorAll<HTMLSelectElement>('.language-select').forEach(select=>select.addEventListener('change',()=>{
 if(screenMode==='lobby'){
  const field=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T|null;
  settings={...settings,name:field<HTMLInputElement>('name')?.value??settings.name,seed:field<HTMLInputElement>('seed')?.value??settings.seed,length:(field<HTMLSelectElement>('length')?.value as Settings['length'])??settings.length,speed:+(field<HTMLSelectElement>('pace')?.value??settings.speed),aka:field<HTMLInputElement>('aka')?.checked??settings.aka,kuitan:field<HTMLInputElement>('kuitan')?.checked??settings.kuitan,aiEngine:field<HTMLSelectElement>('ai-engine')?.value==='mikiri'?'mikiri':'kobalab'};
 }
 setLocale(select.value);document.documentElement.lang=locale();
 try{localStorage.setItem('riichi-language',locale());}catch{}
 document.querySelector('#toast')?.classList.remove('show');
 render();modalRefresh?.();announcer.refresh();
}));}
function header(){return `<header><div class="brand"><div class="brand-icon"><img src="tiles/Sou1.svg" alt=""></div><div><strong>RIICHI STUDIO</strong></div></div><div class="top-actions">${themeControl()}${soundControl()}${languageControl()}${screenMode==='practice'?`<button class="quiet small" id="practice-back">${t('Back to key decisions')}</button>`:screenMode==='live'?`<button class="quiet small" id="new">${t("New table")}</button><button class="quiet small" id="review">${t("Review")}</button><button class="small" id="save">${t("Save replay")}</button>`:screenMode==='review'?`<button class="quiet small" id="return">${worker?t("Return to table"):t("Home")}</button><button class="quiet small" id="open">${t("Open replay")}</button><button class="small" id="save">${t("Save replay")}</button>`:`<button class="quiet small" id="open">${t("Open replay")}</button>`}${screenMode!=='practice'?`<button class="quiet small" id="statistics">${t("Statistics")}</button>`:''}<button class="quiet small" id="rules">${t("Rules")}</button><button class="quiet small" id="help" title="${t("Help")}">?</button></div></header>`;}
function bindHeader(){
 bindLanguage(app);bindTheme(app);bindSound(app);bindBlocks();on('practice-back',returnFromPractice);on('statistics',openStatistics);
 document.querySelector('#open')?.addEventListener('click',openReplay);
 document.querySelector('#rules')?.addEventListener('click',rulesModal);
 document.querySelector('#help')?.addEventListener('click',helpModal);
 document.querySelector('#new')?.addEventListener('click',newTableModal);
 document.querySelector('#review')?.addEventListener('click',()=>worker?.postMessage({type:'export',purpose:'review'}));
 document.querySelector('#save')?.addEventListener('click',()=>{if(screenMode==='review'&&review)saveOptions(review);else worker?.postMessage({type:'export',purpose:'save'});});
 document.querySelector('#return')?.addEventListener('click',()=>{stopPlayback();if(worker){screenMode='live';state=liveState;worker.postMessage({type:'resume'});}else screenMode='lobby';render();});
}
function bindBlocks(){on('show-blocks',()=>{showBlocks=!showBlocks;try{localStorage.setItem('riichi-show-blocks',String(showBlocks));}catch{}render();document.getElementById('show-blocks')?.focus();});}
function closeMikiri(){const token=mikiriToken;mikiriToken=undefined;if(token)void window.desktop?.mikiriClose(token).catch(()=>{});}
function terminateTable(){worker?.terminate();worker=undefined;closeMikiri();}
function newTableModal(){
 modalRefresh=newTableModal;
 modal(t('Start a new table?'),`<p class="subtle">${t('The current match will be stopped. Save its replay first if you want to keep it.')}</p><div class="modal-actions"><button id="cancel">${t('Keep playing')}</button><button class="primary" id="confirm-new">${t('New table')}</button></div>`,()=>{on('cancel',closeModal);on('confirm-new',()=>{terminateTable();state=undefined;prompt=null;screenMode='lobby';closeModal();render();});});
}
function on(id:string,fn:EventListenerOrEventListenerObject){document.getElementById(id)?.addEventListener('click',fn);}
function render(){hideYakuTooltip();if(screenMode==='lobby')renderLobby();else if(screenMode==='review')renderReview();else if(screenMode==='practice')renderPractice();else renderLive();}
function renderLobby(){
 announcer.clear();
 app.innerHTML=header()+`<main class="lobby"><section class="lobby-copy"><h1>${t("Riichi mahjong efficiency trainer")}</h1><p>${t("Play riichi against considered opponents. Follow each winning hand, then revisit the decisions that shaped your game.")}</p><div class="lobby-preview">${['m1','m2','m3','p0','p5','p5','s7'].map(p=>tile(p)).join('')}</div></section><section class="setup-card"><div class="setup-heading"><h2>${t("Your table")}</h2><span class="pill">${t("4 players")}</span></div><div class="field"><label for="name">${t("Player name")}</label><input id="name" maxlength="24" value="${esc(settings.name)}" placeholder="${t("You")}" autocomplete="off"></div><div class="field-row"><div class="field"><label for="length">${t("Match length")}</label><select id="length"><option value="south" ${settings.length==='south'?'selected':''}>${t("East–South")}</option><option value="east" ${settings.length==='east'?'selected':''}>${t("East only")}</option></select></div><div class="field"><label for="pace">${t("Turn animation")}</label><select id="pace"><option value="480" ${settings.speed===480?'selected':''}>${t("Natural")}</option><option value="180" ${settings.speed===180?'selected':''}>${t("Quick")}</option><option value="850" ${settings.speed===850?'selected':''}>${t("Unhurried")}</option></select></div></div><div class="field"><label for="ai-engine">${t("AI engine")}</label><select id="ai-engine"><option value="kobalab" ${settings.aiEngine!=='mikiri'?'selected':''}>Kobalab</option><option value="mikiri" ${settings.aiEngine==='mikiri'?'selected':''}>Mikiri</option></select></div><label class="toggle-row" for="aka">${t("Red fives")}<input type="checkbox" id="aka" ${settings.aka?'checked':''}></label><label class="toggle-row" for="kuitan">${t("Open tanyao")}<input type="checkbox" id="kuitan" ${settings.kuitan?'checked':''}></label><details><summary>${t("Reproducible deal")}</summary><div class="field"><label for="seed">${t("Optional seed")}</label><input id="seed" maxlength="80" placeholder="${t("Random every match")}" value="${esc(settings.seed)}"></div></details>${savedSession?`<button class="primary" id="continue-session">${t('Continue match')}</button>`:''}<button class="${savedSession?'quiet':''} ${savedSession?'':'primary'}" id="start">${t(savedSession?'New table':'Take your seat')} <span style="float:right">↗</span></button><div class="setup-bottom">Sora · Ren · Aki</div><div class="options-summary">${t("25,000 starting points. 30,000 return. Dealer continues on tenpai. No decision timer.")}</div>${recovery?`<button class="quiet small" id="recover" style="width:100%;margin-top:13px">${t("Review last autosaved match")}</button>`:''}</section></main>`;
 bindHeader();document.querySelector<HTMLSelectElement>('#ai-engine')?.addEventListener('change',e=>{settings.aiEngine=(e.target as HTMLSelectElement).value==='mikiri'?'mikiri':'kobalab';localStorage.setItem('riichi-settings',JSON.stringify(settings));});on('continue-session',()=>{if(savedSession)startGame(savedSession);});on('start',()=>{
  settings={name:(document.querySelector<HTMLInputElement>('#name')!.value.trim()||t("You")),length:document.querySelector<HTMLSelectElement>('#length')!.value as any,speed:+document.querySelector<HTMLSelectElement>('#pace')!.value,aka:document.querySelector<HTMLInputElement>('#aka')!.checked,kuitan:document.querySelector<HTMLInputElement>('#kuitan')!.checked,seed:document.querySelector<HTMLInputElement>('#seed')!.value,aiEngine:document.querySelector<HTMLSelectElement>('#ai-engine')!.value==='mikiri'?'mikiri':'kobalab'};
  localStorage.setItem('riichi-settings',JSON.stringify(settings));if(settings.aiEngine==='mikiri')chooseMikiriProfiles();else void startGame();
 });on('recover',()=>{try{enterReview(validateReplay(JSON.parse(recovery!)));}catch(e){toast(String(e));}});
}
function chooseMikiriProfiles(){
 if(startingTable)return;
 let draft=requireMikiriProfiles(preferredMikiriProfiles);
 const show=()=>{
  modalRefresh=show;
  modal(t('Mikiri opponent profiles'),mikiriProfileMarkup(draft),()=>{
   for(let i=0;i<3;i++){const select=overlay.querySelector<HTMLSelectElement>('#mikiri-profile-'+i);select?.addEventListener('change',()=>{if(isMikiriProfile(select.value))draft[i]=select.value;});}
   on('profiles-reset',()=>{draft=['B','B','B'];show();});
   on('profiles-cancel',closeModal);
   on('profiles-start',()=>{
    if(startingTable)return;
    preferredMikiriProfiles=requireMikiriProfiles(draft);settings.mikiriProfiles=requireMikiriProfiles(draft);
    try{localStorage.setItem('riichi-mikiri-profiles',JSON.stringify(preferredMikiriProfiles));}catch{}
    closeModal();void startGame();
   });
  });
 };
 show();
}
async function startGame(saved?:SessionSave){
 if(startingTable)return;
 startingTable=true;
 const selectedSettings:Settings={...defaults,...(saved?saved.replay.settings:settings)};
 selectedSettings.aiEngine=selectedSettings.aiEngine==='mikiri'?'mikiri':'kobalab';
 terminateTable();
 try{
  if(selectedSettings.aiEngine==='mikiri'){
   selectedSettings.mikiriProfiles=requireMikiriProfiles(selectedSettings.mikiriProfiles);
   if(!selectedSettings.aka||!selectedSettings.kuitan)throw Error('Mikiri requires red fives and open tanyao.');
   if(!window.desktop?.mikiriOpen)throw Error('Mikiri requires the desktop application.');
   const token=crypto.randomUUID();mikiriToken=token;
   toast(t('Loading Mikiri…'));
   await window.desktop.mikiriOpen(token,selectedSettings.mikiriProfiles);
   if(mikiriToken!==token)throw Error('Mikiri match superseded');
  }else delete selectedSettings.mikiriProfiles;
 }catch(e){closeMikiri();startingTable=false;errorModal(t('Could not start Mikiri'),e instanceof Error?e.message:String(e),saved?.replay);return;}
 startingTable=false;settings=selectedSettings;
 let restoringAudio=!!saved;tableSounds.reset();restoredView=undefined;
 announcer.clear();stopPlayback();worker=new Worker('worker.js');screenMode='live';state=undefined;liveState=undefined;prompt=null;selected=null;ready=false;liveFinished=false;openedResultId=0;lastHint=undefined;lastAdvice=undefined;log=[];busy=false;
 const activeWorker=worker,token=mikiriToken;
 worker.onerror=(e)=>{if(worker===activeWorker){closeMikiri();errorModal(t("Game worker error"),e.message);}};
 worker.onmessage=({data:m})=>{
  if(worker!==activeWorker)return;
  if(m.type==='mikiri-request'){
   const send=(response:any)=>{if(worker===activeWorker)activeWorker.postMessage({type:'mikiri-response',id:m.id,...response});};
   if(!token||token!==mikiriToken||!window.desktop?.mikiriEvaluate){send({ok:false,error:'Mikiri match is no longer active'});return;}
   void window.desktop.mikiriEvaluate(token,m.slot,m.history).then(result=>send({ok:true,result}),e=>send({ok:false,error:e instanceof Error?e.message:String(e)}));
  }else if(m.type==='checkpoint-skipped'){
   if(m.requestId==='close')void Promise.all([sessionWrites,statsWrites]).then(()=>window.desktop?.closeReady(!failedStatistics.size));
  }else if(m.type==='mikiri-stopped'){
   closeMikiri();busy=false;prompt=null;renderLive();errorModal(t('The table stopped'),m.message);
  }else if(m.type==='state'){
   tableSounds.liveState(m.state,screenMode==='live'&&!restoringAudio&&soundForeground());
   liveState=m.state;
   if(m.state.stage==='qipai')log=[];
   log.push({event:m.state.event,state:m.state});log=log.slice(-10);
   if(screenMode==='live'){state=m.state;renderLive();}
  }else if(m.type==='prompt'){
   restoringAudio=false;
   prompt=m.prompt;selected=null;ready=false;lastHint=undefined;lastAdvice=undefined;busy=false;promptAt=performance.now();
   if(restoredView&&prompt?.id===restoredView.promptId){if(!prompt.automatic){ready=restoredView.ready&&prompt.choices.some(c=>c.kind==='riichi');selected=restoredView.selected;}restoredView=undefined;}
   if(!prompt?.automatic&&isAdviceReport((prompt as any)?.adviceReport)){lastAdvice=(prompt as any).adviceReport;lastHint=prompt?.choices.find(c=>c.id===lastAdvice?.choice.id);}
   if(prompt?.kind==='end'){liveFinished=true;closeMikiri();}
   if(screenMode==='live'){
    renderLive();
    if(!statsOpen&&prompt?.result&&prompt.id!==openedResultId){openedResultId=prompt.id;showResult(prompt.result,false);}
   }
  }else if(m.type==='say'){
   if(screenMode==='live'&&state&&m.name in callStyles){
    const seat=state.seats.find(s=>s.wind===m.wind);
    announcer.play({kind:m.name as CallKind,player:seat?.name||t("Player"),wind:winds[m.wind],position:(['south','east','north','west'] as const)[(m.wind-state.ownWind+4)%4],tiles:m.tiles,duration:m.duration});
   }
  }else if(m.type==='restored'){settings=m.settings;restoredView=m.view;toast(t('Match restored.'));}
  else if(m.type==='session'){
   const text=m.save?JSON.stringify(m.save):null;let written=true;
   const finalWrites=m.save===null?statsWrites:Promise.resolve();
   sessionWrites=sessionWrites.catch(()=>{}).then(async()=>{await finalWrites;try{if(!await writeSessionStore(text))throw Error('write failed');savedSession=m.save??undefined;}catch{written=false;if(!sessionWriteWarning||m.requestId==='close'){sessionWriteWarning=true;toast(t('Could not save the match. Keep the app open to preserve progress.'));}}});
   if(m.requestId==='close')void Promise.all([sessionWrites,statsWrites]).then(()=>window.desktop?.closeReady(written&&!failedStatistics.size));
  }else if(m.type==='restore-error'){terminateTable();state=undefined;prompt=null;screenMode='lobby';render();errorModal(t('Could not restore the match'),t(m.message),saved?.replay);}
  else if(m.type==='started')seed=m.seed;
  else if(m.type==='hint'){
   if(prompt&&prompt.id===m.promptId){lastHint=prompt.choices.find(c=>c.id===m.choice?.id);lastAdvice=isAdviceReport(m.report)&&m.report.promptId===prompt.id&&m.report.choice.id===lastHint?.id?m.report:undefined;busy=false;renderLive();if(!lastHint)toast(t('No recommendation available.'));}
  }else if(m.type==='hint-error'){
   if(prompt?.id===m.promptId){busy=false;renderLive();toast(t('Mikiri advice unavailable.')+' '+m.message);}
  }else if(m.type==='export'){
   if(m.purpose==='review')enterReview(m.replay);else if(m.purpose==='study')openMatchStudy(m.replay);else saveOptions(m.replay);
  }else if(m.type==='autosave'){
   const text=JSON.stringify(m.replay);recovery=text;
   if(window.desktop){
    const save=()=>window.desktop!.autosave(text);
    if(m.replay.status==='complete'){
     const completed:Replay=m.replay;
     statsWrites=statsWrites.catch(()=>{}).then(async()=>{if(!await save())throw Error('save failed');failedStatistics.delete(completed.matchId!);if(statsOpen)void loadStatistics();}).catch(()=>{failedStatistics.set(completed.matchId!,completed);toast(t('Could not save player statistics.'));});
    }else window.desktop.autosave(text).catch(()=>{});
   }else{
    try{localStorage.setItem('riichi-recovery',text);}catch{}
    if(m.replay.status==='complete'){const completed:Replay=m.replay;statsWrites=statsWrites.catch(()=>{}).then(async()=>{await recordBrowserStatistics(completed);failedStatistics.delete(completed.matchId!);if(statsOpen)void loadStatistics();}).catch(()=>{failedStatistics.set(completed.matchId!,completed);toast(t('Could not save player statistics.'));});}
   }
  }else if(m.type==='error'){busy=false;errorModal(t("The table stopped"),m.message);}
 };
 worker.postMessage(saved?{type:'restore',text:JSON.stringify(saved)}:{type:'start',settings});renderLive();
}
let yakuOpen=true;
try{yakuOpen=localStorage.getItem('riichi-yaku-guide-open')!=='false';}catch{}
let guideCacheKey='',guideCache:YakuGuide|undefined;
function currentGuide(){
 if(!state||screenMode!=='live')return;
 const own=ownSeat();if(!own)return;
 const canRiichi=prompt?.choices.some(c=>c.kind==='riichi')??false;
 const ronTile=prompt?.choices.some(c=>c.kind==='ron')?(state.event?.dapai?.p??(state.event?.gang?.m?state.event.gang.m[0]+state.event.gang.m.slice(-1):undefined)):undefined;
 const discardIndex=prompt?.kind==='discard'&&selected!==null?selected:undefined;
 // Cache keys exclude hidden opponent hands even if a replay supplied them.
 const key=JSON.stringify([own,state.round,state.remaining,state.indicators,state.event.hule??null,state.stage,state.event.gang??null,state.event.zimo?.l,state.event.gangzimo?.l,state.seats.map(s=>[s.river,s.melds]),settings.aka,settings.kuitan,canRiichi,ronTile,discardIndex]);
 if(key!==guideCacheKey){guideCache=analyzeYaku(state,settings,{discardIndex,canRiichi,ronTile});guideCacheKey=key;}
 return guideCache;
}
function bindYakuGuide(){
 bindYakuTooltips(document.querySelector('#yaku-guide')??document.createDocumentFragment());
 const details=document.querySelector<HTMLDetailsElement>('#yaku-guide details');
 details?.addEventListener('toggle',()=>{yakuOpen=details.open;try{localStorage.setItem('riichi-yaku-guide-open',String(yakuOpen));}catch{}});
 document.querySelectorAll<HTMLElement>('[data-yaku-name]').forEach(button=>button.addEventListener('click',()=>{
  const guide=currentGuide(),held=button.dataset.yakuSection==='held';
  const item=(held?guide?.held:guide?.targets)?.find(item=>item.name===button.dataset.yakuName);if(guide&&item)yakuModal(guide,item,held);
 }));
}
function yakuModal(guide:YakuGuide,item:GuideItem,held:boolean){modalRefresh=()=>yakuModal(guide,item,held);modal(yakuLabel(item.name),yakuGuideDetail(guide,item,held));}
function updateYakuGuide(){hideYakuTooltip();const node=document.getElementById('yaku-guide');if(node){node.outerHTML=yakuGuideMarkup(currentGuide(),yakuOpen);bindYakuGuide();}}
function tableMarkup(s:State,replayMode=false){return boardMarkup(s,{replay:replayMode,reveal,length:settings.length});}
function ownSeat(){return state?.seats.find(s=>s.id===0);}
function candidateForSelection(){const own=ownSeat();if(!own||selected===null)return undefined;const t=own.tiles[selected];if(!t)return;return prompt?.analysis?.find(c=>c.discard===t.code+(t.drawn?'_':''));}
function eligibleTile(i:number){
 const own=ownSeat();if(!own||!prompt||prompt.automatic||prompt.kind!=='discard')return;
 const t=own.tiles[i];if(!t)return;const code=t.code+(t.drawn?'_':'');return prompt.choices.find(c=>c.kind===(ready?'riichi':'discard')&&c.tile===code);
}
function handMarkup(){const own=ownSeat();return handRow(own?.tiles||[],own?.melds||[],(piece,i)=>`<button class="tile ${piece.drawn?'drawn':''} ${selected===i?'selected':''} ${prompt?.kind==='discard'&&!eligibleTile(i)?'unavailable':''}" data-tile="${i}" title="${esc(tileName(piece.code))}${piece.drawn?' · '+t('drawn'):''}" ${!eligibleTile(i)?'disabled':''} aria-label="${esc(tileName(piece.code))}${piece.drawn?' '+t('drawn'):''}" aria-pressed="${selected===i}"><img src="${asset(piece.code)}" alt="${esc(tileName(piece.code))}" draggable="false"></button>`,showBlocks);}
function hintText(){return lastHint?(lastAdvice?.engine==='mikiri'?'Mikiri · ':'')+t('AI suggests')+' '+t(lastHint.label)+(lastHint.tile?' · '+tileName(lastHint.tile):''):'';}
function boardActionsMarkup(){
 if(!prompt||prompt.automatic||!['discard','call'].includes(prompt.kind))return '';
 const special=prompt.choices.filter(c=>!['discard','riichi'].includes(c.kind));
 const buttons=special.map(c=>`<button class="${c.kind==='ron'||c.kind==='tsumo'?'primary':''} ${lastHint?.id===c.id?'ai-advised':''}" data-choice="${c.id}">${esc(t(c.label))}${c.meld?meld(c.meld):''}</button>`).join('');
 const riichi=prompt.choices.some(c=>c.kind==='riichi')?`<button id="riichi" class="${ready?'primary':''} ${lastHint?.kind==='riichi'?'ai-advised':''}">${ready?t('Cancel riichi'):t('Riichi')}</button>`:'';
 return buttons||riichi?`<div class="board-actions call-options" role="group" aria-label="${t('Available calls')}">${buttons}${riichi}</div>`:'';
}
function renderLive(){
 hideYakuTooltip(); if(screenMode!=='live')return;
 const sidebarScroll=document.querySelector('.sidebar')?.scrollTop??0;
 const own=ownSeat(),auto=prompt?.automatic===true,isTurn=prompt?.kind==='discard'&&!auto,isCall=prompt?.kind==='call';
 const c=candidateForSelection();const x=prompt?.analysis?.[0];
 const shanten=x?.shanten;
 const status=auto?t("Automatic riichi discard"):prompt?.kind==='result'?t("Hand complete"):prompt?.kind==='end'?t("Match complete"):isCall?t("A call is available"):isTurn?ready?t("Choose a riichi discard"):t("Your move"):t("Opponents are thinking");
 const info=auto?t("The drawn tile will be discarded automatically."):isTurn?t("Select a tile. Press Discard or double-click."):isCall?t("Choose a call, or pass."):t("The table will wait for your decisions.");
 app.innerHTML=`<div class="shell">${header()}<main class="workspace"><section class="table-area live-table-area">${state?tableMarkup(state):`<div class="subtle">${t("Preparing the table…")}</div>`}${boardActionsMarkup()}</section><aside class="sidebar"><section><div class="eyebrow">${liveFinished?t("Table complete"):t("At the table")}</div><div class="sidebar-title">${status}</div><p class="subtle">${info}</p>${coach&&isTurn?`<div class="metric-row"><div class="metric"><div class="value">${shanten===0?t("Ready"):shanten??'—'}</div><div class="label">${shanten===0?t("Tenpai available"):t("Best shanten after discard")}</div></div><div class="metric"><div class="value">${c?.ukeire??x?.ukeire??'—'}</div><div class="label">${c?t("Selected ukeire"):t("Best ukeire")}</div></div></div>`:''}</section><section class="divider"><label class="check-setting"><input type="checkbox" id="coach" ${coach?'checked':''}>${t("Show efficiency helper")}</label><div class="status-line" style="margin-top:15px">${own?.riichi?t("Riichi declared · drawn tile only"):state?.seats.some(s=>s.id!==0&&s.riichi)?t("Opponent in riichi · consider defense"):t("Play at your own pace")}</div>${coach&&isTurn?`<button class="quiet small" id="efficiency" style="padding-left:0">${t("Compare legal discards ↗")}</button><p class="subtle" style="font-size:10px">${t("Unseen copies include the dead wall and opponents’ hands.")}</p>`:''}</section>${lastAdvice?`<section class="divider advice-explanation"><p>${esc(adviceSummary(lastAdvice))}</p><button id="why-advice" class="quiet small">${t("Why this move?")}</button></section>`:''}${yakuGuideMarkup(currentGuide(),yakuOpen)}<section class="divider"><div class="eyebrow" style="margin-bottom:13px">${t("Recent turns")}</div><div class="events">${log.slice(-5).map(l=>`<div>${esc(eventLabel(l.event,undefined,l.state))}</div>`).join('')}</div></section><section class="sidebar-bottom divider"><div class="speed-control"><span>${t("Animation pace")}</span><select id="speed" aria-label="${t("Animation pace")}"><option value="850" ${settings.speed===850?'selected':''}>${t("Unhurried")}</option><option value="480" ${settings.speed===480?'selected':''}>${t("Natural")}</option><option value="180" ${settings.speed===180?'selected':''}>${t("Quick")}</option></select></div><div class="subtle" style="font-size:10px;margin-top:12px"><span class="kbd">Enter</span> ${t("discard")} <span style="margin-left:8px" class="kbd">Esc</span> ${t("pass")}</div></section></aside></main><footer class="hand-zone"><div class="player-zone"><div class="hand-info"><strong>${esc(own?.name||settings.name)} ${own?'· '+windName(own.wind):''}</strong><span>${own?.riichi?t("RIICHI"):own?.melds.some(m=>/[+=-]/.test(m))?t("OPEN HAND"):t("CONCEALED HAND")}</span></div>${handMarkup()}<div class="hint-inline">${ready?t("Choose a highlighted tile to declare riichi."):c&&coach?`${c.shanten===0?t("Tenpai"):c.shanten+' '+t('shanten')} · ${c.ukeire} ${t("unseen improving tiles")}`:isTurn?t("Select your discard"):isCall?t("Your response is required"):''}</div></div><div class="action-zone">${actionMarkup()}</div></footer></div>`;
 const sidebar=document.querySelector('.sidebar');if(sidebar)sidebar.scrollTop=sidebarScroll;
 bindHeader();bindYakuGuide();document.querySelectorAll<HTMLButtonElement>('[data-tile]').forEach(b=>{b.addEventListener('click',()=>selectTile(+b.dataset.tile!));b.addEventListener('dblclick',()=>{selected=+b.dataset.tile!;const c=eligibleTile(selected);if(c)choose(c);});});
 document.querySelector('#coach')?.addEventListener('change',(e)=>{coach=(e.target as HTMLInputElement).checked;renderLive();});
 on('efficiency',()=>efficiencyModal());
 document.querySelector('#speed')?.addEventListener('change',(e)=>{settings.speed=+(e.target as HTMLSelectElement).value;worker?.postMessage({type:'speed',value:settings.speed});});
 bindActions();
}
function bindActions(){
 const bind=(id:string,fn:()=>void)=>{const button=document.getElementById(id);if(button)button.onclick=fn;};
 bind('discard',()=>{if(selected!==null){const c=eligibleTile(selected);if(c)choose(c);}});
 bind('riichi',()=>{ready=!ready;selected=null;saveView();renderLive();});
 bind('hint',()=>{if(!busy&&prompt&&!prompt.automatic&&['discard','call'].includes(prompt.kind)){busy=true;worker?.postMessage({type:'hint',promptId:prompt.id});renderLive();}});
 document.querySelectorAll<HTMLElement>('[data-choice]').forEach(b=>b.onclick=()=>{const c=prompt?.choices.find(c=>c.id===b.dataset.choice);if(c)choose(c);});
 bind('why-advice',()=>{if(lastAdvice)adviceModal(lastAdvice,false,undefined,prompt?.id===lastAdvice.promptId?state:undefined);});
 bind('result',()=>{if(prompt?.result)showResult(prompt.result,false);});
}
function saveView(){if(prompt&&!prompt.automatic)worker?.postMessage({type:'view-state',view:{promptId:prompt.id,selected,ready}});}
function selectTile(i:number){
 if(prompt?.automatic)return;selected=i;saveView();updateYakuGuide();
 document.querySelectorAll<HTMLElement>('[data-tile]').forEach(b=>{const active=Number(b.dataset.tile)===i;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active));});
 const zone=document.querySelector('.action-zone');if(zone){zone.innerHTML=actionMarkup();bindActions();}
 const c=candidateForSelection(),info=document.querySelector('.hint-inline');
 if(info)info.textContent=ready?t("Choose a highlighted tile to declare riichi."):c&&coach?`${c.shanten===0?t("Tenpai"):c.shanten+' '+t('shanten')} · ${c.ukeire} ${t("unseen improving tiles")}`:t('Selected')+' '+tileName(ownSeat()!.tiles[i].code);
 const metrics=document.querySelectorAll('.metric .value');if(coach&&c&&metrics.length===2)metrics[1].textContent=String(c.ukeire);
}
function actionMarkup(){
 if(!prompt)return `<button id="hint" disabled>${t("Hint")}</button><p class="subtle">${t("Watching the table…")}</p>`;
 if(prompt.automatic)return `<p class="subtle" role="status">${t('Automatic riichi discard')}</p>`;
 if(prompt.kind==='result')return `<button class="primary" id="result">${t("Scoring breakdown")}</button><button data-choice="${prompt.choices[0]?.id}">${t("Continue")}</button>`;
 if(prompt.kind==='end')return `<button class="primary" id="result">${t("Match results")}</button><p class="subtle">${t("Save your replay for analysis.")}</p>`;
 const hint=`<button id="hint" ${busy?'disabled':''}>${t("Hint")}</button><div class="advice-result" role="status">${busy?t("Evaluating the visible position…"):esc(hintText())}${lastHint?.meld?meld(lastHint.meld):''}</div>`;
 if(prompt.kind==='call')return hint;
 return `${hint}<button id="discard" class="primary discard-button" ${selected===null||!eligibleTile(selected)?'disabled':''}>${ready?t("Declare riichi"):t("Discard")}${selected!==null&&ownSeat()?.tiles[selected]?' · '+esc(tileName(ownSeat()!.tiles[selected].code)):''}</button>`;
}
function choose(c:Choice){const p=prompt;if(!p||p.automatic)return;worker?.postMessage({type:'choice',promptId:p.id,choiceId:c.id,elapsedMs:Math.round(performance.now()-promptAt)});prompt=null;selected=null;ready=false;closeModal();renderLive();}
function modal(title:string,body:string,bind?:()=>void,wide=false,closable=true){
 hideYakuTooltip();
 overlay.innerHTML=`<div class="modal-backdrop"><section class="modal ${wide?'modal-wide':''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-header"><h2>${esc(title)}</h2>${themeControl()}${soundControl()}${languageControl()}${closable?`<button class="modal-close" id="close" aria-label="${t("Close")}">×</button>`:''}</div>${body}</section></div>`;
 bindLanguage(overlay);bindTheme(overlay);bindSound(overlay);on('close',closeModal);bind?.();const focus=overlay.querySelector<HTMLElement>('button,input,select');focus?.focus();
}
function stopStudy(){studyWorker?.terminate();studyWorker=undefined;const token=studyToken;studyToken=undefined;if(token)void window.desktop?.mikiriReviewClose(token).catch(()=>{});}
function closeModal(){
 stopStudy();overlay.innerHTML='';modalRefresh=undefined;
 if(statsOpen){statsOpen=false;statsGeneration++;const paused=statsPaused;statsPaused=undefined;if(paused&&paused===worker&&screenMode==='live'){paused.postMessage({type:'resume'});if(prompt?.result&&prompt.id!==openedResultId){openedResultId=prompt.id;showResult(prompt.result,false);}}}
}
function renderStatistics(){
 if(!statsOpen)return;modalRefresh=renderStatistics;
 const contents=statsError?'<p class="rules-text">'+t('Could not read player statistics. Existing data was not reset.')+'</p><button id="stats-retry">'+t('Retry')+'</button>':statsRecords?statisticsMarkup(statsRecords,statsFilter):'<p role="status">'+t('Loading statistics…')+'</p>';
 modal(t('Statistics'),contents+'<div class="modal-actions"><button class="primary" id="stats-done">'+t('Close')+'</button></div>',()=>{
  on('stats-done',closeModal);on('stats-retry',()=>void loadStatistics());
  const engine=overlay.querySelector<HTMLSelectElement>('#stats-engine'),length=overlay.querySelector<HTMLSelectElement>('#stats-length');
  engine?.addEventListener('change',()=>{statsFilter.engine=engine.value as StatisticsFilter['engine'];renderStatistics();overlay.querySelector<HTMLElement>('#stats-engine')?.focus();});
  length?.addEventListener('change',()=>{statsFilter.length=length.value as StatisticsFilter['length'];renderStatistics();overlay.querySelector<HTMLElement>('#stats-length')?.focus();});
 },true);
}
async function loadStatistics(){
 const gen=++statsGeneration;statsRecords=undefined;statsError=false;renderStatistics();
 try{
  await statsWrites;
  for(const [id,pending] of failedStatistics){if(window.desktop){if(!await window.desktop.retryStatistics(JSON.stringify(pending)))throw Error('save failed');}else await recordBrowserStatistics(pending);if(failedStatistics.get(id)===pending)failedStatistics.delete(id);}
  const records=window.desktop?await window.desktop.readStatistics():await readBrowserStatistics();
  if(statsOpen&&gen===statsGeneration){statsRecords=records;renderStatistics();}
 }catch{if(statsOpen&&gen===statsGeneration){statsError=true;renderStatistics();}}
}
function openStatistics(){
 closeModal();statsOpen=true;
 if(screenMode==='live'&&worker&&!liveFinished){statsPaused=worker;worker.postMessage({type:'pause'});}
 void loadStatistics();
}
function payments(result:any,s:State){return `<div class="payments">${s.seats.map(seat=>{const n=result.fenpei?.[seat.wind]??0;return `<div class="payment">${esc(seat.name)}<strong class="${n>0?'gain':n<0?'loss':''}">${signed(n)}</strong></div>`;}).join('')}</div>`;}
function resultMarkup(result:any,s:State,selection=''){
 if(result.jieju){const p=result.jieju;return `<p class="subtle">${t("Final standings after all settlements.")}</p>${p.rank.map((_:any,id:number)=>id).sort((a:number,b:number)=>p.rank[a]-p.rank[b]).map((id:number)=>`<div class="score-row" style="padding:15px 0"><span>${p.rank[id]}. ${esc(p.player[id])}</span><strong>${fmt(p.defen[id])}<small>${signed(+p.point[id])} ${t("match points")}</small></strong></div>`).join('')}<div class="formula">${t("Match points include the 30,000-point return and placement bonuses of +20 / +10 / −10 / −20. Ties follow the starting seat order.")}</div>`;}
 if(result.pingju){const p=result.pingju;return `<div class="eyebrow">${esc(t(drawNames[p.name]||p.name||t("Exhaustive draw")))}</div><p class="subtle" style="margin:15px 0">${p.name==='流し満貫'?t("Nagashi mangan replaces the usual noten settlement. Dealer continuation depends on tenpai."):!p.name||p.name==='荒牌平局'?t("The live wall is exhausted. Tenpai hands receive the noten settlement."):t("This hand ends in an abortive draw. The dealer continues.")}</p>${payments(p,s)}${p.shoupai.map((h:string,l:number)=>h?`<div style="margin-top:13px"><div class="eyebrow">${esc(s.seats[l].name)} ${!p.name||p.name==='荒牌平局'?'· '+t('tenpai'):''}</div><div class="winner-tiles">${splitTiles(h.split(',')[0]).map(t=>tile(t)).join('')}</div></div>`:'').join('')}`;}
 const h=result.hule,winner=s.seats[h.l];const rows=fuRows(h),base=basicPoints(h),limit=limitName(h);
 return `<div class="result-head"><div><div class="eyebrow">${esc(winner.name)} · ${h.baojia==null?t("Tsumo"):t('Ron from')+' '+esc(s.seats[h.baojia].name)}</div><div class="sidebar-title">${limit||`${h.fanshu} ${t("han")} · ${h.fu} ${t("fu")}`}</div>${limit&&h.fanshu?`<div class="subtle">${h.fanshu} ${t("han")}${h.fu?' · '+h.fu+' '+t('fu'):''}</div>`:''}</div><div class="result-points">${fmt(h.defen)}<div class="subtle" style="text-align:right;font-size:10px">${t("hand points")}</div></div></div><div id="score-hand">${scoreHand(h,s,selection)}</div><div id="score-explanation" class="score-explanation" role="status" aria-live="polite">${scoreExplanation(h,s,selection)}</div><div class="score-grid"><section><h3>${t("Yaku & bonus han")}</h3><div class="score-list">${h.hupai.map((y:any,i:number)=>`<button type="button" class="score-row score-item" data-score-item="yaku-${i}" aria-pressed="${selection==='yaku-'+i}"><span>${esc(yakuLabel(y.name))}${yakuRomaji(y.name)!==yakuLabel(y.name)?`<small class="yaku-romaji" lang="ja-Latn">${esc(yakuRomaji(y.name))}</small>`:''}<small>${esc(yakuDescription(y.name))}${y.baojia?' · '+t('liability applies'):''}</small></span><strong>${typeof y.fanshu==='string'?t("Yakuman"):y.fanshu+' '+t('han')}</strong></button>`).join('')}</div></section><section><h3>${t("Fu calculation")}</h3><div class="score-list">${rows.length?rows.map((r,i)=>`<button type="button" class="score-row score-item" data-score-item="fu-${i}" aria-pressed="${selection==='fu-'+i}"><span>${esc(r.label)}</span><strong>${r.fu}</strong></button>`).join('')+`<button type="button" class="score-row score-total score-item" data-score-item="fu-total" aria-pressed="${selection==='fu-total'}"><span>${t("Total")}</span><strong>${h.fu} ${t("fu")}</strong></button>`:`<p class="subtle" style="margin-top:13px">${t("Yakuman scoring uses a fixed limit. Fu does not affect this payment.")}</p>`}</div></section></div><div class="formula">${h.damanguan?`${h.damanguan} ${t("yakuman")} × 8,000 = ${fmt(base)} ${t("basic points.")}`:limit?`${limit} ${t("limit =")} ${fmt(base)} ${t("basic points.")}`:`${h.fu} × 2^(${h.fanshu} + 2) = ${fmt(base)} ${t("basic points.")}`}<br>${h.baojia!=null?`${t("Ron uses ×")}${h.l===0?6:4}${t(", rounded up to 100.")}`:h.l===0?t("Dealer tsumo uses ×2 from each opponent, rounded up to 100."):t("Non-dealer tsumo uses ×2 from East and ×1 from each other opponent, each rounded up to 100.")}${h.hupai.some((y:any)=>y.baojia)?`<br>${t("Tenhou liability overrides the usual payment split for the entire combined yakuman. All honba are paid by the liable player.")}`:''}<br>${t("Honba add 300 each. Collected riichi sticks add 1,000 each. The payments below include these extras.")}</div><div class="eyebrow">${t("Dora indicators")}</div><div class="dora" style="justify-content:flex-start;margin-top:8px">${s.indicators.map((p,i)=>tile(p,'',`data-score-indicator="dora-${i}"`)).join('')}${h.fubaopai?.length?`<span class="subtle" style="padding:6px 7px">${t("Ura")}</span>`+h.fubaopai.map((p:string,i:number)=>tile(p,'',`data-score-indicator="ura-${i}"`)).join(''):''}</div>${payments(h,s)}`;
}
function showResult(result:any,reviewOnly:boolean,selection=''){
 modalRefresh=()=>showResult(result,reviewOnly,selection);
 if(!state)return;
 modal(result.jieju?t("Match results"):result.pingju?t("Hand drawn"):t("Winning hand"),resultMarkup(result,state,selection)+`<div class="modal-actions">${reviewOnly?`<button class="primary" id="done">${t("Back to replay")}</button>`:result.jieju?`<button id="save-result">${t("Save replay")}</button><button class="primary" id="review-result">${t("Review match")}</button>`:`<button id="save-result">${t("Save replay")}</button><button class="primary" id="next-hand">${t("Continue")}</button>`}</div>`,()=>{
  if(result.hule&&state){const h=result.hule,s=state;updateScoreIndicators(overlay,h,s,selection);overlay.querySelectorAll<HTMLButtonElement>('[data-score-item]').forEach(button=>button.addEventListener('click',()=>{selection=button.dataset.scoreItem!;overlay.querySelector('#score-hand')!.innerHTML=scoreHand(h,s,selection);overlay.querySelector('#score-explanation')!.innerHTML=scoreExplanation(h,s,selection);overlay.querySelectorAll<HTMLElement>('[data-score-item]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));updateScoreIndicators(overlay,h,s,selection);}));}
  on('done',closeModal);on('next-hand',()=>{const c=prompt?.choices.find(c=>c.kind==='continue');if(c)choose(c);});
  on('save-result',()=>worker?.postMessage({type:'export',purpose:'save'}));
  on('review-result',()=>worker?.postMessage({type:'export',purpose:'study'}));
 },true);
}
async function openMatchStudy(r:Replay){
 stopPlayback();if(screenMode==='review')renderReview();closeModal();
 const engine=selectedEngine(),cached=cachedStudy(r);if(cached){showMatchStudy(r,cached);return;}
 let done=0,total=Array.isArray(r.decisions)?r.decisions.filter(d=>d.automatic!==true).length:0;
 const name=engine==='mikiri'?'Mikiri':'Kobalab';
 const loading=()=>{modalRefresh=loading;modal(t('Key decisions'),`<p class="rules-text">${t('Reviewing your recorded decisions. The game remains paused.')}</p><p class="subtle study-source">${name}</p><p id="study-progress" class="study-progress" role="status" aria-live="polite">${done} / ${total}</p><div class="modal-actions"><button id="study-cancel">${t('Cancel')}</button></div>`,()=>on('study-cancel',closeModal));};
 loading();const task=studyWorker=new Worker('review-worker.js');
 const token=engine==='mikiri'?crypto.randomUUID():undefined;
 const fail=(message:string)=>{if(studyWorker!==task)return;stopStudy();errorModal(t('Could not review the match'),message,r);};
 task.onmessage=({data:m})=>{
  if(studyWorker!==task)return;
  if(m.type==='progress'){done=m.done;total=m.total;const p=document.getElementById('study-progress');if(p)p.textContent=done+' / '+total;}
  else if(m.type==='mikiri-request'){
   const send=(response:any)=>{if(studyWorker===task)task.postMessage({type:'mikiri-response',id:m.id,...response});};
   if(!token||studyToken!==token||m.slot!==0||!window.desktop?.mikiriReviewEvaluate){send({ok:false,error:'Mikiri review is no longer active'});return;}
   void window.desktop.mikiriReviewEvaluate(token,m.history).then(result=>send({ok:true,result}),e=>send({ok:false,error:e instanceof Error?e.message:String(e)}));
  }else if(m.type==='study'){
   stopStudy();let byEngine=studyCache.get(r);if(!byEngine){byEngine=new Map();studyCache.set(r,byEngine);}byEngine.set(engine,m.study);
   if(screenMode==='review'&&review===r)renderReview();showMatchStudy(r,m.study);
  }else if(m.type==='error')fail(m.message);
 };
 task.onerror=e=>fail(e.message);
 try{
  if(engine==='mikiri'){
   if(!r.settings?.aka||r.settings.kuitan===false)throw Error('Mikiri requires red fives and open tanyao.');
   if(!window.desktop?.mikiriReviewOpen)throw Error('Mikiri requires the desktop application.');
   studyToken=token;await window.desktop.mikiriReviewOpen(token!);
  }
  if(studyWorker===task)task.postMessage({replay:r,engine});
 }catch(e){fail(e instanceof Error?e.message:String(e));}
}
function showMatchStudy(r:Replay,study:MatchStudy){
 const practiceIds=new Set<number>();for(const e of study.episodes){try{practiceTask(r,e.decisionId);practiceIds.add(e.decisionId);}catch{}}
 modalRefresh=()=>showMatchStudy(r,study);modal(t('Key decisions'),matchStudyMarkup(study,practiceIds)+`<div class="modal-actions"><button class="primary" id="study-full">${t('Open full replay')}</button></div>`,()=>{
  on('study-full',()=>enterReview(r));overlay.querySelectorAll<HTMLButtonElement>('[data-practice-decision]').forEach(b=>b.addEventListener('click',()=>beginPractice(r,study,+b.dataset.practiceDecision!)));overlay.querySelectorAll<HTMLButtonElement>('[data-study-event]').forEach(b=>b.addEventListener('click',()=>{enterReview(r);seek(+b.dataset.studyEvent!);}));
 },true);
}
function beginPractice(r:Replay,study:MatchStudy,decisionId:number){
 try{const task=practiceTask(r,decisionId);const screen=screenMode==='live'?'live':'review';closeModal();stopPlayback();worker?.postMessage({type:'pause'});practiceOrigin={replay:r,study,decisionId,screen};practice=startAttempt(task);screenMode='practice';renderPractice();}catch(e){toast(t(e instanceof Error?e.message:String(e)));}
}
function returnFromPractice(){const origin=practiceOrigin;if(!origin)return;closeModal();practice=undefined;practiceOrigin=undefined;screenMode=origin.screen;render();showMatchStudy(origin.replay,origin.study);}
function renderPractice(){
 if(screenMode!=='practice'||!practice||!practiceOrigin)return;
 const a=practice,s=a.task.state,own=s.seats.find(p=>p.id===0)!,episode=practiceOrigin.study.episodes.find(e=>e.decisionId===a.task.decisionId)!;
 const selected=a.task.choices.find(c=>c.id===a.selected),answered=!!a.answer;
 app.innerHTML=`<div class="shell practice-shell">${header()}<main class="workspace"><section class="table-area live-table-area">${boardMarkup(s,{replay:false,reveal:false,length:a.task.length})}${practiceActions(a)}</section><aside class="sidebar practice-sidebar">${practiceSidebar(a,answered?episode.choice:undefined)}</aside></main><footer class="hand-zone"><div class="player-zone"><div class="hand-info"><strong>${esc(own.name)} · ${windName(own.wind)}</strong><span>${t(answered?'Your answer':'Choose your move')}</span></div>${practiceHand(a,showBlocks)}<div class="hint-inline">${selected?practiceAction(selected):t('No answer selected')}</div></div><div class="action-zone">${answered?`<button class="primary" id="practice-explain">${t('Explain the AI comparison')}</button><button class="quiet small" id="practice-replay">${t('Open this decision')}</button>`:`<button class="primary" id="practice-confirm" ${selected?'':'disabled'}>${t('Confirm answer')}</button><div class="subtle practice-key"><span class="kbd">Enter</span> ${t('Confirm answer')}</div>`}</div></footer></div>`;
 bindHeader();app.querySelectorAll<HTMLButtonElement>('[data-practice-tile]').forEach(b=>b.addEventListener('click',()=>{const c=tileChoice(a,+b.dataset.practiceTile!);if(c&&selectPractice(a,c.id))renderPractice();}));
 app.querySelectorAll<HTMLButtonElement>('[data-practice-choice]').forEach(b=>b.addEventListener('click',()=>{if(selectPractice(a,b.dataset.practiceChoice!))renderPractice();}));
 on('practice-riichi',()=>{if(a.answer)return;a.riichi=!a.riichi;a.selected=null;renderPractice();});
 on('practice-confirm',()=>{if(confirmPractice(a))renderPractice();});
 on('practice-explain',()=>{if(a.answer)adviceModal(episode.report,!episode.recorded,a.answer,a.task.state);});
 on('practice-replay',()=>{const origin=practiceOrigin;if(!origin||!a.answer)return;practice=undefined;practiceOrigin=undefined;enterReview(origin.replay);seek(a.task.eventIndex);});
}
function practiceKey(e:KeyboardEvent){
 const a=practice;if(!a||a.answer)return;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
  const order=Array.from(app.querySelectorAll<HTMLElement>('[data-practice-tile]'),b=>+b.dataset.practiceTile!),n=order.length,dir=e.key==='ArrowRight'?1:-1;
  const current=order.findIndex(i=>tileChoice(a,i)?.id===a.selected);let next=current>=0?current:(dir>0?-1:n);
  for(let i=0;i<n;i++){next=(next+dir+n)%n;const c=tileChoice(a,order[next]);if(c){selectPractice(a,c.id);e.preventDefault();renderPractice();break;}}
 }else if(e.key==='Enter'&&confirmPractice(a)){e.preventDefault();renderPractice();}
}
function adviceModal(report:AdviceReport,recomputed=false,answer?:Choice,context?:State){
 const transferOpen=!!overlay.querySelector<HTMLDetailsElement>('.lesson-transfer')?.open;
 modalRefresh=()=>adviceModal(report,recomputed,answer,context);
 modal(t('Advice explanation'),(recomputed?`<p class="subtle study-source">${t(report.engine==='mikiri'?'Recomputed for review with Mikiri.':'Recomputed for review with Kobalab.')}</p>`:'')+adviceDetail(report,answer,context),()=>{const d=overlay.querySelector<HTMLDetailsElement>('.lesson-transfer');if(d)d.open=transferOpen;},true);
}
function efficiencyModal(candidates=prompt?.analysis||[],chosen?:string){
 modalRefresh=()=>efficiencyModal(candidates,chosen);
 modal(t("Compare discards"),`<p class="subtle">${t("Shanten measures distance from tenpai. Ukeire counts unseen copies that improve it. Defensive value can outweigh raw efficiency.")}</p><table class="analysis-table"><thead><tr><th>${t("Discard")}</th><th>${t("Shanten")}</th><th>${t("Ukeire")}</th><th>${t("Safe against riichi")}</th></tr></thead><tbody>${candidates.map(c=>`<tr class="${c.discard===chosen?'decision-selected':''}"><td>${tile(c.discard)}${esc(tileName(c.discard))}</td><td>${c.shanten===0?t("Tenpai"):c.shanten}</td><td>${c.ukeire}</td><td>${esc(c.safeAgainst.join(' / ')||'—')}</td></tr>`).join('')}</tbody></table><p class="subtle" style="font-size:11px;margin-top:15px">${t("Unseen copies can be in opponents’ hands or the dead wall. This comparison uses only visible information.")}</p>`);
}
function rulesModal(){
 modalRefresh=rulesModal;
 const s=screenMode==='practice'&&practiceOrigin?practiceOrigin.replay.settings:screenMode==='review'&&review?review.settings:settings;
 modal(t("Table rules"),`<div class="rules-text"><p>${t("The target is Tenhou’s ranked four-player rules. Your current table uses")} ${s.length==='south'?t("East–South"):t("East-only")} ${t("matches. Training play has no decision timer.")}</p></div><table class="rules-table">${[
 ...(s.aiEngine==='mikiri'?[[t('Mikiri opponent profiles'),screenMode==='lobby'?mikiriProfileSummary(preferredMikiriProfiles):s.mikiriProfiles===undefined?mikiriProfileSummary(requireMikiriProfiles()):isMikiriProfiles(s.mikiriProfiles)?mikiriProfileSummary(s.mikiriProfiles):t('Invalid Mikiri opponent profiles.')]]:[]),[t("Starting / return"),'25,000 / 30,000'],[t("Placement bonuses"),'+20 / +10 / −10 / −20'],[t("Open tanyao"),s.kuitan?t("Allowed"):t("Disabled")],[t("Red fives"),s.aka?t("One per suit"):t("Disabled")],[t("Dealer continuation"),t("Win or tenpai")],[t("Extension"),t("One extra wind · dealer continuation takes priority")],[t("Game end"),t("Negative score ends play · zero continues")],[t("All last dealer"),t("Automatic stop when leading with 30,000+ after win / tenpai")],[t("Multiple ron"),t("Double ron · triple ron aborts")],[t("Abortive draws"),t("Nine terminals / four winds / four riichi / four kans / triple ron")],[t("Nagashi mangan"),t("Replaces noten payments · dealer tenpai governs continuation")],[t("Fu"),t("Double wind pair 4 · rinshan tsumo +2")],[t("Limits"),t("No kiriage mangan · counted yakuman from 13 han")],[t("Yakuman"),t("Stacked · special waits remain single yakuman")],[t("Liability"),t("Daisangen / daisuushii · entire combined yakuman")],[t("Kan dora"),t("Concealed kan immediately · open / added kan delayed")],[t("Furiten"),t("Discard / temporary / riichi furiten enforced")],[t("Riichi kan"),t("Wait must stay unchanged · drawn-tile kan only")],[t("Calls"),t("No kuikae · no calls on last discard")],[t("Tie order"),t("Initial East seat order")]
 ].map(([a,b])=>`<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</table><div class="rules-text" style="margin-top:20px"><p>${t("Verified against the official manual on 15 October 2026. This is an independent offline game. It does not connect to Tenhou.")}</p><p>${t("Reference")} <span class="reference-url">https://tenhou.net/man/</span></p></div>`);
}
function helpModal(){modalRefresh=helpModal;modal(t("A quiet table, at your pace"),`<div class="rules-text"><p>${t("Click a tile to select it, then press Discard. Double-clicking a tile discards it immediately. Use the arrow keys to move the selection and press Enter to confirm.")}</p><p>${t("Riichi highlights the eligible discards. Choose one and confirm to place the declaration. Calls appear in the action area whenever they are legal. After riichi, mandatory drawn-tile discards are automatic. Winning calls and legal kan still require your choice.")}</p><p>${t("Escape passes a call. Right-click also passes. Winning calls always require your choice.")}</p><p>${t("The efficiency helper is optional. Hint asks the same AI used by your opponents for a visible-information recommendation. Neither uses hidden opponent tiles.")}</p><p>${t("Save replay exports a complete JSON record for playback and LLM analysis. The analysis companion is a readable Markdown report. Replays include hidden hands, but decisions record the information available to you at the time.")}</p><p>${t("Review can open an earlier moment without advancing the live table. Reveal hands is available during replay. Returning to the table resumes play.")}</p><p>${t("Select a yaku or fu row in a winning-hand result to explain its contribution. Highlighting follows the groups used for that score.")}</p><p>${t("Review match opens a short selection of completed-match decisions. Open an episode to compare it in the replay using the information available then.")}</p><p>${t("Try again opens a key decision without revealing either answer. Confirm a legal move, then open the AI explanation to compare your response. Practice leaves the recorded match unchanged.")}</p><p>${t("Advice explanations start with a learning principle. Open Apply it to another hand for a transfer question. Plan checkpoints use the number of discards already in your own river.")}</p><p>${t("The speaker button controls quiet table effects. Your choice is remembered between launches. Manual replay navigation stays silent.")}</p><p>${t("Show blocks groups the current hand by shape. The drawn tile keeps its marker. The display does not choose a discard for you.")}</p><p>${t("Each decision is saved locally. Continue match restores an unfinished table after restarting. Replay autosaves remain available for review.")}</p><p>${t("Engine and AI by Satoshi Kobayashi under the MIT license. The supplied tile artwork is bundled locally. Riichi Studio")} ${VERSION}.</p><p>${t('Mikiri and Miai model by nanomena.')} Miai Mahjong by nanomena · https://riichi.miai.moe/</p></div>`);}
function errorModal(title:string,message:string,fallback?:Replay){modalRefresh=()=>errorModal(title,message,fallback);modal(translateError(title),`<div class="error-box">${esc(translateError(message))}</div><p class="subtle">${t("You can save the recorded events before starting another table.")}</p><div class="modal-actions"><button id="error-save">${t("Save recorded replay")}</button><button class="primary" id="error-close">${t("Close")}</button></div>`,()=>{on('error-save',()=>{if(fallback)saveOptions(fallback);else worker?.postMessage({type:'export',purpose:'save'});});on('error-close',closeModal);});}
function stopPlayback(){if(playing){clearInterval(playing);playing=undefined;}soundEffects.stop();}
function enterReview(r:Replay){
 announcer.clear();stopPlayback();worker?.postMessage({type:'pause'});review=r;screenMode='review';index=0;reveal=false;closeModal();state=replayState(r,0,false);renderReview();
}
function seek(i:number,audible=false){if(!review)return;const previous=index;index=Math.max(0,Math.min(review.events.length-1,i));if(!audible)soundEffects.stop();try{state=replayState(review,index,reveal);renderReview();if(audible&&index===previous+1)tableSounds.replayEvent(state.event,soundForeground());}catch(e){stopPlayback();errorModal(t("Replay error"),String(e));}}
function renderReview(){hideYakuTooltip();
 if(!review||!state||screenMode!=='review')return;
 const r=review,s=state,ev=r.events[index],own=s.seats.find(s=>s.id===0)!;
 const decision=r.decisions?.find(d=>d.eventIndex===index);
 const comparison=cachedStudy(r)?.reports.find(x=>x.decisionId===decision?.id);const recorded=isAdviceReport(decision?.adviceReport)?decision.adviceReport:undefined;const decisionAdvice=comparison?.report??recorded;const adviceRecorded=comparison?comparison.recorded:!!recorded;
 const result=ev.hule||ev.pingju?ev:ev.jieju?ev:null;
 app.innerHTML=`<div class="shell">${header()}<main class="workspace"><section class="table-area">${tableMarkup(s,true)}</section><aside class="sidebar review-side"><section><div class="eyebrow">${t("Match review")}</div><div class="sidebar-title">${windName(s.round)} ${s.hand+1}</div><p class="subtle">${esc(eventLabel(ev,r.players,s))}</p><select id="jump" aria-label="${t("Jump to hand")}">${r.events.flatMap((e,i)=>e.qipai?[`<option value="${i}" ${i<=index&&!r.events.slice(i+1,index+1).some(e=>e.qipai)?'selected':''}>${windName(e.qipai.zhuangfeng)} ${e.qipai.jushu+1} · ${e.qipai.changbang} ${t("honba")}</option>`]:[]).join('')}</select></section><section class="divider"><label class="check-setting"><input type="checkbox" id="reveal" ${reveal?'checked':''}>${t("Reveal opponent hands")}</label><div class="timeline-note">${decision?(decision.automatic===true?t('Automatic riichi discard'):t('Your decision'))+' '+decision.id+' · '+esc(t(decision.choice.label))+(decision.choice.tile?' '+esc(tileName(decision.choice.tile)):''):t("Advance to a decision to inspect your alternatives.")}</div>${decisionAdvice?`<button id="recorded-advice">${t(adviceRecorded?'Recorded advice':'AI comparison')}</button>`:''}${decision?.alternatives?.length?`<button id="review-efficiency">${t("Compare your discards")}</button>`:''}<button class="quiet" id="prev-decision">← ${t("Previous decision")}</button><button class="quiet" id="next-decision">${t("Next decision")} →</button>${result?`<div class="result-mini">${result.hule?`${esc(s.seats[result.hule.l].name)} · ${fmt(result.hule.defen)} ${t("points")}`:result.jieju?t("Final standings"):t("Hand settlement")}<button id="inspect">${result.hule?t("Scoring breakdown"):t("View result")}</button></div>`:''}</section><section class="sidebar-bottom divider"><div class="eyebrow">${t("Replay information")}</div><div class="timeline-note">${esc(r.players[0])} · ${r.events.length} ${t("events")}<br>${r.decisions?.filter(d=>d.automatic!==true).length??0} ${t("player decisions")}<br>${r.status==='complete'?t("Complete match"):t("Partial match")}<br>${t("Hidden tiles are for retrospective analysis.")}</div>${r.status==='complete'?`<button id="match-study" class="quiet small">${t('Key decisions')}</button>`:''}</section></aside></main><footer class="hand-zone review-hand-zone"><div class="review-footer"><div class="review-footer-top"><span>${esc(own.name)} · ${windName(own.wind)}</span><span class="subtle" style="font-size:10px">${esc(eventLabel(ev,r.players,s))}</span></div>${handRow(own.tiles,own.melds,p=>tile(p.code,p.drawn?'drawn':''),showBlocks,'height:70px;--tile:40px')}<div class="review-controls"><button class="small" id="prev" aria-label="${t("Previous event")}">←</button><button class="small" id="play">${playing?t("Pause"):t("Play")}</button><button class="small" id="next" aria-label="${t("Next event")}">→</button><input id="timeline" aria-label="${t("Replay timeline")}" type="range" min="0" max="${r.events.length-1}" value="${index}"><div class="review-counter">${index+1} / ${r.events.length}</div></div></div></footer></div>`;
 bindHeader();on('prev',()=>{stopPlayback();seek(index-1);});on('next',()=>{stopPlayback();seek(index+1);});
 on('play',()=>{if(playing){stopPlayback();renderReview();}else{if(index===r.events.length-1)index=0;playing=window.setInterval(()=>{if(index>=r.events.length-1){stopPlayback();renderReview();}else seek(index+1,true);},550);renderReview();}});
 document.querySelector('#timeline')?.addEventListener('input',e=>{stopPlayback();seek(+(e.target as HTMLInputElement).value);});
 document.querySelector('#jump')?.addEventListener('change',e=>{stopPlayback();seek(+(e.target as HTMLSelectElement).value);});
 document.querySelector('#reveal')?.addEventListener('change',e=>{reveal=(e.target as HTMLInputElement).checked;seek(index);});
 on('prev-decision',()=>{const d=r.decisions?.filter(d=>d.automatic!==true&&d.eventIndex<index).at(-1);if(d){stopPlayback();seek(d.eventIndex);}else toast(t("No earlier decision."));});
 on('next-decision',()=>{const d=r.decisions?.find(d=>d.automatic!==true&&d.eventIndex>index);if(d){stopPlayback();seek(d.eventIndex);}else toast(t("No later decision."));});
 on('match-study',()=>openMatchStudy(r));on('recorded-advice',()=>{if(decisionAdvice)adviceModal(decisionAdvice,!adviceRecorded,undefined,s);});on('inspect',()=>{stopPlayback();renderReview();showResult(result,true);});on('review-efficiency',()=>efficiencyModal(decision.alternatives,decision.choice.tile));
}
async function openReplay(){
 if(window.desktop){try{const text=await window.desktop.open(locale());if(text)loadText(text);}catch(e){errorModal(t("Could not open replay"),String(e));}}
 else document.querySelector<HTMLInputElement>('#file')!.click();
}
function translateError(message:string){
 const text=String(message).replace(/^Error:\s*/, '');if(text.includes('JSON')||text.includes('Unexpected token'))return t('Invalid replay JSON.');
 const english=Object.entries(ru).find(([,value])=>value===text)?.[0]??text;return t(english);
}
function loadText(text:string){try{if(text.length>30*1024*1024)throw Error(t("Replay exceeds the 30 MB limit."));const r=validateReplay(JSON.parse(text));enterReview(r);}catch(e){errorModal(t("Could not open replay"),e instanceof Error?e.message:String(e));}}
document.querySelector<HTMLInputElement>('#file')!.addEventListener('change',async e=>{const input=e.target as HTMLInputElement,f=input.files?.[0];if(f){if(f.size>30*1024*1024)errorModal(t("Could not open replay"),t("Replay exceeds the 30 MB limit."));else loadText(await f.text());}input.value='';});
function saveOptions(r:Replay){
 modalRefresh=()=>saveOptions(r);
 modal(t("Save this match"),`<p class="subtle">${t("The JSON replay contains the complete event history. It includes hidden information for later analysis. Player decisions preserve the visible information from that moment.")}</p><div class="modal-actions"><button id="export-md">${t("Analysis companion (.md)")}</button><button class="primary" id="export-json">${t("Full replay (.json)")}</button></div>`,()=>{on('export-json',()=>saveFile(r,'json'));on('export-md',()=>saveFile(r,'md'));});
}
async function saveFile(r:Replay,kind:'json'|'md'){
 try{
  const text=kind==='json'?JSON.stringify(r,null,2):analysisMarkdown(r);let saved=true;
  if(window.desktop)saved=await window.desktop.save(text,kind,locale());
  else{const b=new Blob([text],{type:kind==='json'?'application/json':'text/markdown'});const url=URL.createObjectURL(b);const a=document.createElement('a');a.href=url;a.download=`Riichi-${r.createdAt.replace(/[.:]/g,'-')}${kind==='json'?'.riichi.json':'.md'}`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  if(saved){closeModal();toast(t("Replay saved."));}
 }catch(e){errorModal(t("Could not save replay"),String(e));}
}
document.addEventListener('keydown',e=>{
 if(overlay.innerHTML){if(e.key==='Escape')closeModal();if(e.key==='Tab'){const focus=Array.from(overlay.querySelectorAll<HTMLElement>('button,input,select,a[href]'));const first=focus[0],last=focus.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}return;}
 if((e.target as HTMLElement).matches('input,select,textarea'))return;
 if(e.key==='Enter'&&(e.target as HTMLElement).matches('button:not([data-tile]):not([data-practice-tile]),summary,a[href]'))return;
 if(screenMode==='practice'){practiceKey(e);return;}
 if(screenMode==='review'){
  if(e.key==='ArrowLeft'){e.preventDefault();stopPlayback();seek(index-1);}if(e.key==='ArrowRight'){e.preventDefault();stopPlayback();seek(index+1);}return;
 }
 if(screenMode!=='live'||!prompt||prompt.automatic)return;
 if(e.key==='Escape'){
  const c=prompt.choices.find(c=>c.kind==='pass');if(c){e.preventDefault();choose(c);}else if(ready){ready=false;saveView();renderLive();}
 }
 if(prompt.kind==='discard'&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){
  e.preventDefault();const order=Array.from(app.querySelectorAll<HTMLElement>('[data-tile]'),b=>+b.dataset.tile!),n=order.length,dir=e.key==='ArrowRight'?1:-1;
  const current=order.indexOf(selected??-1);let next=current>=0?current:(dir>0?-1:n);for(let i=0;i<n;i++){next=(next+dir+n)%n;if(eligibleTile(order[next])){selected=order[next];break;}}saveView();renderLive();
 }
 if(e.key==='Enter'&&prompt.kind==='discard'&&selected!==null){e.preventDefault();const c=eligibleTile(selected);if(c)choose(c);}
});
document.addEventListener('contextmenu',e=>{if(screenMode==='live'&&prompt?.kind==='call'&&!overlay.innerHTML){e.preventDefault();const c=prompt.choices.find(c=>c.kind==='pass');if(c)choose(c);}});
render();
window.desktop?.onPrepareClose(()=>{if(worker)worker.postMessage({type:'checkpoint',requestId:'close'});else void Promise.all([sessionWrites,statsWrites]).then(()=>window.desktop?.closeReady(!failedStatistics.size));});
// A best-effort extra snapshot complements stable-decision autosaves in browser previews.
window.addEventListener('pagehide',()=>worker?.postMessage({type:'checkpoint'}));
(async()=>{
 const [old,saved]=await Promise.allSettled([window.desktop?window.desktop.recovery():Promise.resolve(localStorage.getItem('riichi-recovery')),readSessionStore()]);
 if(old.status==='fulfilled'){recovery=old.value;if(!window.desktop&&recovery){try{const saved=JSON.parse(recovery);if(saved.status==='complete'&&saved.matchId)statsWrites=recordBrowserStatistics(saved).catch(()=>{failedStatistics.set(saved.matchId,saved);});}catch{}}}
 if(saved.status==='fulfilled'&&saved.value){try{savedSession=parseSession(saved.value);}catch{toast(t('The saved match could not be read. Its replay may still be reviewed.'));}}
 if(screenMode==='lobby')renderLobby();
})();

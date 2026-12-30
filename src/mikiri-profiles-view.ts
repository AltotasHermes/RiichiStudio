import {t} from './i18n';
import {mikiriProfiles,mikiriProfileNames} from './mikiri-profiles';
import type {MikiriProfiles} from './mikiri-profiles';
const names=['Sora','Ren','Aki'];
const positions=['Right opponent','Opposite opponent','Left opponent'];
export function mikiriProfileSummary(profiles:MikiriProfiles):string {
 return names.map((name,i)=>name+' ('+profiles[i]+')').join(' · ');
}
export function mikiriProfileMarkup(selected:MikiriProfiles):string{
 return '<p class="rules-text">'+t('Choose the strategic goal of each Mikiri opponent. Profiles change placement priorities, not model strength.')+'</p><div class="mikiri-profile-list">'+names.map((name,i)=>
  '<div class="mikiri-profile-row"><label for="mikiri-profile-'+i+'"><strong>'+name+'</strong><small>'+t(positions[i])+'</small></label><select id="mikiri-profile-'+i+'" aria-label="'+name+'">'+
  mikiriProfiles.map(p=>'<option value="'+p+'"'+(selected[i]===p?' selected':'')+'>'+t(mikiriProfileNames[p])+'</option>').join('')+'</select></div>').join('')+
  '</div><p class="subtle">'+t('Your hints and match review use profile B. Opponent profiles stay fixed throughout the match.')+'</p>'+
  '<div class="modal-actions"><button id="profiles-reset">'+t('All balanced')+'</button><button id="profiles-cancel">'+t('Cancel')+'</button><button class="primary" id="profiles-start">'+t('Take your seat')+'</button></div>';
}

import {isMikiriProfiles,requireMikiriProfiles} from './mikiri-profiles';
import {mikiriProfileSummary} from './mikiri-profiles-view';
import {Replay,tileName} from './model';
import {locale,t} from './i18n';
import {yakuLabel,yakuRomaji,yakuDescription,limitName,fuRows} from './scoring';
const guidanceRu={
 analysisPrompt:'Проанализируйте решения игрока с ID 0. Записи automatic:true представляют обязательные автоматические цумогири после риичи и не считаются самостоятельными решениями. Отделяйте доступную в тот момент информацию от знания последующих событий. Оцените эффективность, яку, стоимость руки, защиту и борьбу за место. Учитывайте упущенные возможности объявлений и победы. Наибольшее укэирэ само по себе не определяет оптимальную игру. Ссылайтесь на ID решений и индексы событий. Не считайте скрытые тайлы известными игроку.',
 notation:'m — ман, p — пин, s — соу, z — благородные тайлы. Для z значения 1–4 означают Восток, Юг, Запад и Север, 5–7 — белого, зелёного и красного драконов. 0 — красная пятёрка. _ — сброс только что взятого тайла, * — риичи. Знаки + = - кодируют источник открытой группы относительно объявившего игрока.',
 players:'ID игроков постоянны. Поле l в событии — текущий ветер места, от 0 (Восток) до 3 (Север). После qipai ID вычисляется как (qijia+jushu+l)%4. Поле settings.mikiriProfiles перечисляет профили постоянных ID 1, 2, 3. Советник использует B.',
 wall:'Каждая запись walls — полная исходная стена. Обычное взятие удаляет тайл с конца массива, взятие после кана — с начала. Индексы индикаторов задаёт Shan из majiang-core 1.4.1.',
 information:'events и walls содержат полную скрытую информацию для повтора. publicState и alternatives каждого решения используют только доступные игроку сведения. Записи automatic:true обозначают обязательные автоматические сбросы. Невидимые тайлы включают руки соперников и мёртвую стену. Укэирэ — верхняя оценка, а не точное число подходящих тайлов в живой стене.',
 advice:'Необязательное поле decisions[].adviceReport содержит запрошенный в этом решении совет ИИ. Игрок мог выбрать другой ход. attack — условная оценка поиска, её нельзя считать ожидаемой выплатой очков. Прогноз закрытой руки может предполагать будущее риичи без отдельного сравнения с даматеном. danger — индекс модели без вероятностной шкалы. Сянтэн и укэирэ описывают форму; чи и пон учитывают лучший следующий разрешённый сброс по форме, а кан показан до замещающего взятия. Отсутствующие оценки не были предоставлены поиском. Используются только доступные в тот момент сведения.',
 recovery:'Автосохранения сохраняют историю для повтора. Продолжить работающий матч по ним нельзя.'
};
/** Engine JSON remains lossless and language-independent inside either report. */
export function analysisMarkdown(r:Replay):string {
 const ru=locale()==='ru',label=(en:string,translated:string)=>ru?translated:en;
 const block=(data:unknown)=>'```json\n'+JSON.stringify(data,null,2)+'\n```\n\n';
 const guide=ru?guidanceRu:r.legend;
 let out='# '+label('Riichi Studio analysis companion','Riichi Studio — отчёт для анализа')+'\n\n';
 out+=label(`Created ${r.createdAt}. Player under review is ID 0, ${r.players[0]}.`,`Создано ${r.createdAt}. Анализируемый игрок — ID 0, ${r.players[0]}.`)+'\n\n';
 out+=Object.values(guide).join('\n\n')+'\n\n';
 out+=label('Match status','Статус матча')+' — '+t(r.status==='complete'?'Complete match':'Partial match')+'. '+label('Seed','Начальное значение генератора')+' — '+r.settings.seed+'.\n\n';
 out+=label('Engine identifiers and JSON fields retain their original spelling for exact reconstruction.','Идентификаторы движка и поля JSON сохранены в исходном виде для точного восстановления.')+'\n\n';
 if(r.settings.aiEngine==='mikiri'){const profiles=r.settings.mikiriProfiles;out+=t('Mikiri opponent profiles')+' · '+(profiles===undefined?mikiriProfileSummary(requireMikiriProfiles()):isMikiriProfiles(profiles)?mikiriProfileSummary(profiles):t('Invalid Mikiri opponent profiles.'))+'\n\n';}
 out+='## '+t('Rules')+'\n\n'+block(r.rules)+'## '+label('Full event record','Полная история событий')+'\n\n';
 for(const [i,e]of r.events.entries()){
  out+='### '+label('Event','Событие')+' '+i+'\n\n'+block(e);
  if(e.hule){const h=e.hule;
   out+=label('Score','Стоимость')+' — '+(h.damanguan?h.damanguan+' '+t('yakuman'):h.fanshu+' '+t('han')+' · '+h.fu+' '+t('fu'))+', '+h.defen+' '+t('points')+'. '+limitName(h)+'\n\n';
   out+=h.hupai.map((y:any)=>yakuLabel(y.name)+' ('+yakuRomaji(y.name)+') · '+yakuDescription(y.name)+' · '+(typeof y.fanshu==='string'?t('Yakuman'):y.fanshu+' '+t('han'))).join('\n\n')+'\n\n';
   out+=fuRows(h).map(row=>row.label+' — '+row.fu+' '+t('fu')).join('\n\n')+'\n\n';
  }
 }
 out+='## '+label('Player decisions with contemporaneous information','Решения игрока с доступной в тот момент информацией')+'\n\n';
 for(const d of r.decisions){out+='### '+(d.automatic===true?label('Automatic riichi discard','Автоматический сброс после риичи'):label('Decision','Решение'))+' '+d.id+' · '+label('Event','Событие')+' '+d.eventIndex+'\n\n';out+=t(d.choice.label)+(d.choice.tile?' · '+tileName(d.choice.tile):'')+'\n\n'+block(d);}
 return out+'## '+label('Initial walls for complete reconstruction','Исходные стены для полного восстановления')+'\n\n'+block(r.walls);
}

import {partitionHand,BlockKind} from './hand-blocks';
import {Tile} from './model';
import {t} from './i18n';
const labels:Record<BlockKind,string>={sequence:'Complete sequence',triplet:'Complete triplet',pair:'Pair', 'two-sided':'Two-sided shape',edge:'Edge shape',closed:'Closed shape',single:'Isolated tile'};
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function handRow(tiles:Tile[],melds:string[],render:(tile:Tile,index:number)=>string,showBlocks:boolean,style=''){
 const layout=showBlocks?partitionHand(tiles,melds):undefined;
 const content=layout?layout.blocks.map(b=>`<span class="hand-block" role="group" data-block-kind="${b.kind}" aria-label="${esc(t(labels[b.kind]))}" title="${esc(t(labels[b.kind]))}">${b.indices.map(i=>render(tiles[i],i)).join('')}</span>`).join(''):tiles.map(render).join('');
 const overhead=layout?(layout.blocks.length-1)*6+layout.blocks.length*6+(tiles.length-layout.blocks.length)*2:Math.max(0,tiles.length-1)*2+(tiles.some(t=>t.drawn)?10:0);
 return `<div class="hand-row"><button type="button" id="show-blocks" class="quiet block-toggle" aria-pressed="${showBlocks}" aria-controls="player-hand" title="${t('One possible grouping by shape. Choose your discard independently.')}" ${tiles.length?'':'disabled'}>${t(showBlocks?'Hide blocks':'Show blocks')}</button><div id="player-hand" class="hand ${layout?'hand-blocks':''}" role="group" aria-label="${t('Your hand')}" ${layout?`data-block-route="${layout.route}"`:''} style="${style};--tile-count:${Math.max(1,tiles.length)};--hand-overhead:${Math.max(0,overhead)}px">${content}</div></div>`;
}

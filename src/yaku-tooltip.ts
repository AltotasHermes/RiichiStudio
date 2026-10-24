let tip:HTMLDivElement,owner:HTMLElement|undefined,timer:number|undefined;
function node(){if(!tip){tip=document.createElement('div');tip.id='yaku-tooltip';tip.className='yaku-tooltip';tip.role='tooltip';tip.hidden=true;document.body.append(tip);tip.addEventListener('mouseenter',()=>clearTimeout(timer));tip.addEventListener('mouseleave',hideYakuTooltip);}return tip;}
export function hideYakuTooltip(){clearTimeout(timer);if(owner)owner.removeAttribute('aria-describedby');owner=undefined;if(tip)tip.hidden=true;}
function show(button:HTMLElement){
 if(!button.isConnected)return;hideYakuTooltip();owner=button;const el=node();el.textContent=button.dataset.yakuTooltip??'';el.hidden=false;button.setAttribute('aria-describedby',el.id);
 const rect=button.getBoundingClientRect(),box=el.getBoundingClientRect();let x=rect.left-box.width-12;if(x<12)x=rect.right+12;if(x+box.width>innerWidth-12)x=innerWidth-box.width-12;
 el.style.left=Math.max(12,x)+'px';el.style.top=Math.max(12,Math.min(rect.top,innerHeight-box.height-12))+'px';
}
export function bindYakuTooltips(root:ParentNode){
 root.querySelectorAll<HTMLElement>('[data-yaku-tooltip]').forEach(button=>{
  button.addEventListener('mouseenter',()=>{clearTimeout(timer);timer=window.setTimeout(()=>show(button),250);});
  button.addEventListener('mouseleave',e=>{clearTimeout(timer);if(tip?.contains(e.relatedTarget as Node))return;timer=window.setTimeout(hideYakuTooltip,120);});
  button.addEventListener('focus',()=>show(button));button.addEventListener('blur',hideYakuTooltip);button.addEventListener('click',hideYakuTooltip);
 });
}
window.addEventListener('resize',hideYakuTooltip);document.addEventListener('scroll',hideYakuTooltip,true);
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&tip&&!tip.hidden){hideYakuTooltip();event.preventDefault();event.stopImmediatePropagation();}},true);

// Apply the preference before loading styles so dark launches do not paint a light page.
(() => {
 const saved=()=>{try{const value=localStorage.getItem('riichi-theme');return value==='dark'||value==='light'?value:null;}catch{return null;}};
 const apply=()=>{document.documentElement.dataset.theme=saved()||'dark';window.dispatchEvent(new Event('riichi-theme-change'));};
 apply();
 window.addEventListener('storage',event=>{if(event.key==='riichi-theme'||event.key===null)apply();});
})();

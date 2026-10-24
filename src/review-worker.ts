import {analyzeMatch} from './match-review';
import {validateReplay} from './model';
self.onmessage=async({data})=>{try{const r=validateReplay(data.replay);if(r.status!=='complete')throw Error('Match study is available after the match is complete.');const study=await analyzeMatch(r,(done,total)=>postMessage({type:'progress',done,total}));postMessage({type:'study',study});}catch(e){postMessage({type:'error',message:e instanceof Error?e.message:String(e)});}};

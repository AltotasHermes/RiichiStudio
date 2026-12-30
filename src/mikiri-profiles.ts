/** Slot 0 is the player's advisor. Slots 1..3 are fixed opponent IDs, not winds. */
export type MikiriProfile='A'|'B'|'C';
export type MikiriProfiles=[MikiriProfile,MikiriProfile,MikiriProfile];
export const mikiriProfiles=['A','B','C'] as const;
export const isMikiriProfile=(x:unknown):x is MikiriProfile=>x==='A'||x==='B'||x==='C';
export function isMikiriProfiles(x:unknown):x is MikiriProfiles {
 return Array.isArray(x)&&x.length===3&&isMikiriProfile(x[0])&&isMikiriProfile(x[1])&&isMikiriProfile(x[2]);
}
/** Old sessions and callers had three B opponents. Explicit invalid values fail closed. */
export function requireMikiriProfiles(x:unknown=undefined):MikiriProfiles {
 if(x===undefined)return ['B','B','B'];
 if(!isMikiriProfiles(x))throw Error('Invalid Mikiri opponent profiles.');
 return [x[0],x[1],x[2]];
}
export function mikiriProfileLabel(profiles:MikiriProfiles):string {
 return profiles.every(p=>p==='B')?'Mikiri 4p 2612 B':'Mikiri 4p 2612 '+profiles.join('/')+' (advisor B)';
}
export const mikiriProfileNames:Record<MikiriProfile,string>={A:'A · Aim for first place',B:'B · Balanced',C:'C · Avoid fourth place'};

import { banks,pulses,required,stations } from './stock.mjs';
import { clocked,coil,excite,reverse } from './rotors.mjs';
import { orders } from './orders.mjs';
import { check,sample } from './receiver.mjs';
const encode=JSON.stringify;
export function checksum(text){let x=2166136261;for(const c of text)x=Math.imul(x^c.charCodeAt(0),16777619);return (x>>>0).toString(16).padStart(8,'0');}
export function mount(bank,id=`ED-${crypto.randomUUID().slice(0,8).toUpperCase()}`){
  if(!banks.includes(bank)||!/^ED-[0-9A-F]{8}$/.test(id))throw new Error('Choose an original echo bank and serial.');
  return {id,bank,clock:0,vector:excite(),pulse:null,armed:null,rows:[],job:null,sealed:null,receiver:null,actions:[]};
}
const commands={wait:['type'],arm:['type'],flip:['type','kind'],adopt:['type','kind','clock','end','limit','budget'],seal:['type'],dock:['type','station'],read:['type']};
function log(s,action){s.rows.push({action,clock:s.clock,vector:s.vector,signal:coil(s.vector)});}
export function act(old,a){
  const fields=commands[a?.type];
  if(!Array.isArray(fields)||Object.keys(a).length!==fields.length||!fields.every(k=>Object.hasOwn(a,k)))throw new Error('Unknown echo command.');
  const s=structuredClone(old);const {job,clock,pulse,armed}=s;
  if(s.sealed&&['wait','arm','flip','adopt'].includes(a.type))throw new Error('The echo frame is sealed.');
  switch(a.type){
    case 'wait':{
      if(clock>=12||(job&&(clock===job.end||(!pulse&&clock===job.flip)||(job.kind==='Soft'&&armed===null&&clock===job.startHeat))))throw new Error('Perform the scheduled phase operation before moving the clock.');
      s.clock+=1;s.vector=clocked(s.vector,s.bank,s.clock);log(s,'free');break;
    }
    case 'arm':{
      if(!clock||armed!==null||pulse||(job&&(job.kind!=='Soft'||job.startHeat!==clock)))throw new Error('The Soft head is not ready to reserve at this clock.');
      s.armed=clock;log(s,'warm');break;
    }
    case 'flip':{
      const {kind}=a;
      if(!Object.hasOwn(pulses,kind)||!clock||pulse||(kind==='Soft'&&(armed===null||clock<armed+2))||(kind==='Fast'&&armed!==null)||(job&&(job.kind!==kind||job.flip!==clock)))throw new Error('Only a scheduled or available fitted pulse can reverse these rotors.');
      s.pulse={kind,clock,material:pulses[kind].material};s.vector=reverse(s.vector,kind);log(s,kind);break;
    }
    case 'adopt':{
      const choice=orders(s,a.limit,a.budget).frontier.find(x=>x.kind===a.kind&&x.flip===a.clock&&x.end===a.end);
      if(job||!choice)throw new Error('No such available echo order under both limits.');
      s.job={...choice,deadline:a.limit,budget:a.budget};break;
    }
    case 'seal':{
      const signal=coil(s.vector);
      if(s.sealed||!pulse||clock<=pulse.clock||signal.amplitude<required-1e-12||(job&&job.end!==clock))throw new Error('Seal a truly regained echo at the chosen frame.');
      s.sealed={id:s.id,bank:s.bank,clock,signal,vector:s.vector,pulse};break;
    }
    case 'dock':{
      if(!s.sealed||!Object.hasOwn(stations,a.station))throw new Error('Mount an independent receiver on a sealed frame.');
      s.receiver={station:a.station,serial:stations[a.station].serial,readings:[],verdict:check(s.sealed,[])};break;
    }
    case 'read':{
      const d=s.receiver;
      if(!d||d.readings.length>=2)throw new Error('There is no further receiver channel open.');
      d.readings.push(sample(s.sealed,d.station,d.readings.length));d.verdict=check(s.sealed,d.readings);break;
    }
    default:throw new Error('Unknown echo step.');
  }
  s.actions.push(a);return s;
}
export function pack(state){return {version:'echo-dial-1',state,check:checksum(encode(state))};}
export function reopen(doc){
  const {version,state,check}=doc??{};
  if(version!=='echo-dial-1'||!state||!Array.isArray(state.actions)||state.actions.length>90||check!==checksum(encode(state)))throw new Error('Invalid Echo Dial archive.');
  let replay=mount(state.bank,state.id);
  for(const command of state.actions)replay=act(replay,command);
  if(encode(replay)!==encode(state))throw new Error('The archived phases do not match the actual replay.');
  return replay;
}

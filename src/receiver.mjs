import { stations } from './stock.mjs';
import { turn } from './rotors.mjs';
export function sample(sealed,station,which){
  if(!Object.hasOwn(stations,station)||![0,1].includes(which))throw new Error('Unknown receiver channel.');
  if(station==='Cover'&&which===1)return null;
  const {phase}=stations[station];
  const signal=turn([sealed.signal.i,sealed.signal.q],-phase);
  return {channel:['I','Q'][which],phase,value:signal[which]};
}
export function check(sealed,readings){
  if(readings.length!==2||readings.some(r=>!r))return {source:sealed.id,status:'Pending'};
  const [first,second]=readings;
  const magnitude=Math.hypot(first.value,second.value);
  const ratio=magnitude?Math.abs(second.value)/magnitude:null;
  return {source:sealed.id,status:ratio!==null&&ratio<=.25?'Accepted':'Rejected',magnitude,ratio};
}
// Two-frame paired receiver: per-frame local references and conjugate-product angle.
export { pairSample, pairVerdict, pairCertificate, pairVoucher, wrapAngle, resolvePairStation } from './pairs.mjs';

import { bins,damp,pulses,speed } from './stock.mjs';
export function excite(){return bins.map(()=>[1,0]);}
export function turn([i,q],angle){const c=Math.cos(angle),s=Math.sin(angle);return [i*c-q*s,i*s+q*c];}
export function clocked(rotors,bank,clock){
  const slope=speed(bank,clock);
  return rotors.map((pair,k)=>turn(pair,bins[k]*slope).map(x=>x*damp));
}
export function reverse(rotors,kind){
  if(!Object.hasOwn(pulses,kind))throw new Error('Only a fitted reverse head can change phase.');
  const {loss}=pulses[kind];
  return rotors.map(([i,q])=>[i*loss,-q*loss]);
}
export function coil(rotors){
  const [i,q]=rotors.reduce(([u,v],[a,b])=>[u+a/rotors.length,v+b/rotors.length],[0,0]);
  return {i,q,amplitude:Math.hypot(i,q)};
}

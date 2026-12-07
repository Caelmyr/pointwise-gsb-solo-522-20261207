import { pulses,required } from './stock.mjs';
import { clocked,coil,reverse } from './rotors.mjs';
export function orders(state,last,material){
  if(!Number.isInteger(last)||last<1||last>12||!Number.isInteger(material)||material<0||material>3)throw new Error('Use a deadline from 1 to 12 and a material budget from 0 to 3.');
  if(!state.clock||state.sealed)return {all:[],frontier:[]};
  const choices=[];
  const { bank,clock,vector,pulse,armed }=state;
  for(const [kind,config] of Object.entries(pulses)){
    if(config.material>material||(pulse&&kind!==pulse.kind)||(armed!==null&&kind!=='Soft'))continue;
    const ready=kind==='Fast'?clock:armed===null?clock+2:Math.max(clock,armed+2);
    const earliest=pulse?.clock??ready;
    const latest=pulse?.clock??last-1;
    for(let flip=earliest;flip<=latest;flip+=1){
      let current=vector;
      if(!pulse){
        for(let t=clock+1;t<=flip;t+=1)current=clocked(current,bank,t);
        current=reverse(current,kind);
      }
      const from=pulse?clock:flip;
      for(let end=from;end<=last;end+=1){
        if(end>from)current=clocked(current,bank,end);
        if(end>flip&&coil(current).amplitude>=required-1e-12){
          choices.push({kind,flip,end,material:config.material,amplitude:coil(current).amplitude,startHeat:kind==='Soft'&&armed===null?flip-2:armed});
        }
      }
    }
  }
  const frontier=choices.filter(a=>!choices.some(b=>(b.end<=a.end&&b.material<a.material)||(b.end<a.end&&b.material<=a.material)));
  return {all:choices,frontier};
}
// Two-frame adjacent-pair planning shares the same docket conventions.
export { pairOrders } from './pairs.mjs';

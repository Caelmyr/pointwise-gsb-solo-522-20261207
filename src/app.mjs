
import { coil } from './rotors.mjs';
import { orders } from './orders.mjs';
import { act,mount,pack,reopen } from './archive.mjs';
import { csv,download,paintLive,paintOld,receipt,saveText } from './evidence.mjs';
const $=id=>document.getElementById(id);
let state=mount('Still');
const fmt=x=>x.toFixed(6);
function error(text){$('error').textContent=text;}
function apply(a){try{state=act(state,a);error('');render();}catch(e){error(e.message);}}
function can(a){try{act(state,a);return true;}catch{return false;}}
function showOrders(){
  $('plans').replaceChildren();$('limit').disabled=Boolean(state.job);$('budget').disabled=Boolean(state.job);
  $('job').textContent=state.job?`${state.job.kind} reserved · reverse at ${state.job.flip} · read by ${state.job.end}`:'';
  if(state.job||state.sealed||!state.clock){$('options').textContent=state.job||state.sealed?'':'Record one free clock before reserving.';return;}
  const limit=$('limit').valueAsNumber,budget=$('budget').valueAsNumber;
  let choices;
  try{choices=orders(state,limit,budget);}
  catch(e){$('options').textContent=e.message;return;}
  $('options').textContent=choices.all.length?`${choices.all.length} physical continuation${choices.all.length===1?'':'s'} meet both limits at amplitude ≥ .87.`:'No echo meets both limits. The active packet is kept.';
  for(const a of choices.frontier){
    const div=document.createElement('div');div.className='plan';
    const caption=document.createElement('span');caption.textContent=`Clock ${a.end} · material ${a.material} · amplitude ${fmt(a.amplitude)}`;
    const button=document.createElement('button');button.textContent=`Reserve ${a.kind}`;
    button.onclick=()=>apply({type:'adopt',kind:a.kind,clock:a.flip,end:a.end,limit,budget});
    div.append(caption,button);$('plans').append(div);
  }
}
function showReceiver(){
  const {receiver,sealed}=state;
  $('dock').disabled=!sealed;$('read').disabled=!receiver||receiver.readings.length>=2;
  $('status').textContent=receiver?.verdict.status??'';
  if(!receiver){$('local').textContent=sealed?`${sealed.id} · clock ${sealed.clock}`:'';return;}
  const lines=[`${receiver.serial} · ${sealed.id}`];
  for(const row of receiver.readings)lines.push(row?`${row.channel} ${fmt(row.value)} · reference ${row.phase}`:'Q covered');
  if(receiver.verdict.ratio!=null)lines.push(`Amplitude ${fmt(receiver.verdict.magnitude)} · |Q| / amplitude ${fmt(receiver.verdict.ratio)}`);
  $('local').textContent=lines.join('\n');
}
function render(){
  const {id,bank,clock,armed,pulse}=state;
  $('run').textContent=`${bank} · ${id}`;$('clock').textContent=`Clock ${clock}`;
  const {i,q,amplitude}=coil(state.vector);
  const phase=pulse?`${pulse.kind} reversed at ${pulse.clock}`:armed===null?'Ready for free progression':`Soft warm-up ${Math.min(2,clock-armed)} / 2`;
  $('rotor').textContent=`${phase}\nI ${fmt(i)} · Q ${fmt(q)} · amplitude ${fmt(amplitude)}`;
  for(const c of ['wait','arm','seal'])$(c).disabled=!can({type:c});
  for(const kind of ['Fast','Soft'])$(kind.toLowerCase()).disabled=!can({type:'flip',kind});
  paintOld($('old'));paintLive($('live'),state);showOrders();showReceiver();
}
for(const c of ['wait','arm','read','seal'])$(c).onclick=()=>apply({type:c});
for(const kind of ['Fast','Soft'])$(kind.toLowerCase()).onclick=()=>apply({type:'flip',kind});
for(const key of ['limit','budget'])$(key).oninput=showOrders;
$('mount').onclick=()=>{state=mount($('bank').value);$('limit').value=6;$('budget').value=3;$('station').value='Near';error('');render();};
$('dock').onclick=()=>apply({type:'dock',station:$('station').value});
$('save').onclick=()=>saveText(`${state.id}-bench.json`,JSON.stringify(pack(state),null,2),'application/json');
$('open').onchange=async()=>{
  const [file]=$('open').files;if(!file)return;
  try{state=reopen(JSON.parse(await file.text()));$('bank').value=state.bank;$('station').value=state.receiver?.station??'Near';$('limit').value=state.job?.deadline??6;$('budget').value=state.job?.budget??3;error('');render();}
  catch(e){error(e.message);}finally{$('open').value='';}
};
for(const k of ['old','live'])$(`${k}-png`).onclick=()=>download(`${state.id}-${k}.png`,$(k).toDataURL());
$('json').onclick=()=>saveText(`${state.id}-receipt.json`,JSON.stringify(receipt(state),null,2),'application/json');
$('csv').onclick=()=>saveText(`${state.id}-echo.csv`,csv(state),'text/csv;charset=utf-8');
render();

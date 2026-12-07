
import { coil } from './rotors.mjs';
import { orders } from './orders.mjs';
import { act,mount,pack,reopen } from './archive.mjs';
import { csv,download,paintLive,paintOld,paintPair,receipt,saveText } from './evidence.mjs';
import { pairOrders,pairCertificate,pairVoucher } from './pairs.mjs';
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
function pairJobText(pj){
  const head=pj.kind==='Soft'?` · warm head at clock ${pj.startHeat}`:'';
  const lines=[`${pj.kind} pair reserved · real reversal at clock ${pj.flip}${head} · beats ${pj.first} + ${pj.second} · material ${pj.material}`];
  [pj.first,pj.second].forEach((clock,k)=>{
    const e=pj.evidence?.[k];
    lines.push(e
      ? `Beat ${k+1} · clock ${clock} · measured I ${fmt(e.i)} Q ${fmt(e.q)} · true amplitude ${fmt(e.amplitude)}${e.amplitude>=.7?' ✓ ≥ .70':' ✗'}`
      : `Beat ${k+1} · clock ${clock} · awaiting the real free clock`);
  });
  if(pj.evidence?.[0]&&!pj.evidence?.[1])lines.push('First real frame stored. Save bench, reopen on a narrow screen, then advance the next clock.');
  return lines.join('\n');
}
function showPairOrders(){
  $('pair-plans').replaceChildren();
  const pj=state.pairJob,ps=state.pairSealed;
  $('pair-limit').disabled=Boolean(pj||ps);$('pair-budget').disabled=Boolean(pj||ps);
  $('pair-run').textContent=ps?`pair sealed · ${ps.id}`:pj?`${pj.kind} pair · ${state.id}`:`${state.id}`;
  if(ps){$('pair-options').textContent=`Pair certificate sealed on the original serial ${ps.id} · clocks ${ps.plan.clocks.join(' and ')}. Send the same voucher to a paired phase head below.`;$('pair-job').textContent=pairJobText({kind:ps.plan.kind,material:ps.plan.material,flip:ps.plan.flip,startHeat:ps.plan.startHeat,first:ps.plan.clocks[0],second:ps.plan.clocks[1],evidence:ps.frames});return;}
  if(pj){$('pair-options').textContent='One self-consistent pair is reserved — both beats belong to this plan only.';$('pair-job').textContent=pairJobText(pj);return;}
  if(!state.clock){$('pair-options').textContent='Advance the first free clock on the real Still packet before reserving a two-frame order.';$('pair-job').textContent='';return;}
  const limit=$('pair-limit').valueAsNumber,budget=$('pair-budget').valueAsNumber;
  let choices;
  try{choices=pairOrders(state,limit,budget);}
  catch(e){$('pair-options').textContent=e.message;$('pair-job').textContent='';return;}
  if(!choices.frontier.length){
    $('pair-options').textContent=`No adjacent two-frame plan at deadline ${limit} and material budget ${budget} clears both amplitudes ≥ .70. The true first piece is kept; nothing is backfilled.`;
    $('pair-job').textContent='';return;
  }
  $('pair-options').textContent=`${choices.frontier.length} mutually non-dominated pair order${choices.frontier.length===1?'':'s'} · each binds one reversal and two adjacent real clocks · both true amplitudes ≥ .70.`;
  for(const p of choices.frontier){
    const div=document.createElement('div');div.className='plan';
    const caption=document.createElement('span');
    caption.className='pairbeat';
    caption.textContent=`${p.kind} · reverse@${p.flip}${p.kind==='Soft'?` · warm@${p.startHeat}`:''} · beats ${p.first}+${p.second} · material ${p.material} · true |S| ${fmt(p.amplitudes[0])} / ${fmt(p.amplitudes[1])}`;
    const button=document.createElement('button');button.textContent=`Reserve ${p.kind} pair`;
    button.setAttribute('aria-label',`Reserve ${p.kind} pair with beats ${p.first} and ${p.second}`);
    button.onclick=()=>apply({type:'pair-adopt',kind:p.kind,flip:p.flip,first:p.first,second:p.second,limit,budget});
    div.append(caption,button);$('pair-plans').append(div);
  }
  $('pair-job').textContent='';
}
function showPairReceiver(){
  const pr=state.pairReceiver,ps=state.pairSealed;
  $('pair-dock').disabled=!ps;
  $('pair-read').disabled=!pr||pr.readings.length>=2;
  $('pair-cert').disabled=!ps;
  $('pair-voucher').disabled=!ps;
  $('pair-seal').disabled=!can({type:'pair-seal'});
  $('pair-status').textContent=pr?.verdict.status??(ps?'voucher ready':'');
  if(!ps){$('pair-local').textContent='Seal a real two-frame pair first, then mount Same phase / Drifting phase / Covered.';return;}
  const lines=[`Upstream ${ps.id} · ${ps.bank} · original clocks ${ps.plan.clocks[0]} and ${ps.plan.clocks[1]} · ${ps.pulse.kind} reversal at ${ps.pulse.clock}`];
  if(!pr){$('pair-local').textContent=lines.join('\n')+'\nChoose a pair head and mount it.';return;}
  lines.push(`${pr.name} ${pr.serial} · local references (rad): ${pr.refs.map(r=>r===null?'blocked':r.toFixed(2)).join(' / ')}`);
  for(let k=0;k<2;k+=1){
    const r=pr.readings[k],ref=pr.refs[k];
    if(r)lines.push(`Frame ${k+1} · clock ${r.clock} · local ref ${fmt(r.reference)} rad · I ${fmt(r.I)} · Q ${fmt(r.Q)} · |z| ${fmt(r.amplitude)}`);
    else if(ref===null)lines.push(`Frame ${k+1} · clock ${ps.frames[k].clock} · second read blocked by Covered — no guessed I/Q.`);
    else lines.push(`Frame ${k+1} · clock ${ps.frames[k].clock} · awaiting read with local reference ${ref===null?'?':ref} rad`);
  }
  const v=pr.verdict;
  if(v.delta!=null)lines.push(`Directed phase difference from z₂·conj(z₁), wrapped to [−π,π]: ${fmt(v.delta)} rad · |Δ| ${fmt(v.absDelta)} ≤ .25 and both amplitudes ≥ .70 → ${v.status}.`);
  else lines.push(`Angle difference pending — the second frame read is missing or blocked (${v.status}).`);
  $('pair-local').textContent=lines.join('\n');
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
  paintPair($('pair-canvas'),state);showPairOrders();showPairReceiver();
}
for(const c of ['wait','arm','read','seal'])$(c).onclick=()=>apply({type:c});
for(const kind of ['Fast','Soft'])$(kind.toLowerCase()).onclick=()=>apply({type:'flip',kind});
for(const key of ['limit','budget'])$(key).oninput=showOrders;
for(const key of ['pair-limit','pair-budget'])$(key).oninput=showPairOrders;
$('mount').onclick=()=>{state=mount($('bank').value);$('limit').value=6;$('budget').value=3;$('station').value='Near';$('pair-limit').value=7;$('pair-budget').value=3;$('pair-station').value='same';error('');render();};
$('dock').onclick=()=>apply({type:'dock',station:$('station').value});
$('pair-seal').onclick=()=>apply({type:'pair-seal'});
$('pair-dock').onclick=()=>apply({type:'pair-dock',station:$('pair-station').value});
$('pair-read').onclick=()=>apply({type:'pair-read'});
$('pair-voucher').onclick=()=>{try{saveText(`${state.pairSealed.id}-pair-voucher.json`,JSON.stringify(pairVoucher(state),null,2),'application/json');}catch(e){error(e.message);}};
$('pair-cert').onclick=()=>{try{saveText(`${state.pairSealed.id}-pair-certificate-${$('pair-station').value}.json`,JSON.stringify(pairCertificate(state),null,2),'application/json');}catch(e){error(e.message);}};
$('pair-png').onclick=()=>download(`${state.id}-pair-phase.png`,$('pair-canvas').toDataURL());
$('save').onclick=()=>saveText(`${state.id}-bench.json`,JSON.stringify(pack(state),null,2),'application/json');
$('open').onchange=async()=>{
  const [file]=$('open').files;if(!file)return;
  try{state=reopen(JSON.parse(await file.text()));$('bank').value=state.bank;$('station').value=state.receiver?.station??'Near';$('limit').value=state.job?.deadline??6;$('budget').value=state.job?.budget??3;
    $('pair-limit').value=state.pairJob?.deadline??7;$('pair-budget').value=state.pairJob?.budget??3;$('pair-station').value=state.pairReceiver?.station??'same';error('');render();}
  catch(e){error(e.message);}finally{$('open').value='';}
};
for(const k of ['old','live'])$(`${k}-png`).onclick=()=>download(`${state.id}-${k}.png`,$(k).toDataURL());
$('json').onclick=()=>saveText(`${state.id}-receipt.json`,JSON.stringify(receipt(state),null,2),'application/json');
$('csv').onclick=()=>saveText(`${state.id}-echo.csv`,csv(state),'text/csv;charset=utf-8');
render();

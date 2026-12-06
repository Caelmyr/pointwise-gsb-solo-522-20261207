import { bins } from './stock.mjs';
import { coil } from './rotors.mjs';

export function download(name,uri){const a=document.createElement('a');a.href=uri;a.download=name;a.click();}
export function saveText(name,text,type){const u=URL.createObjectURL(new Blob([text],{type}));download(name,u);setTimeout(()=>URL.revokeObjectURL(u),1200);}
export function receipt(s){return {source:s.id,bank:s.bank,rows:s.rows,clock:s.clock,signal:coil(s.vector),job:s.job,seal:s.sealed,receiver:s.receiver};}
export function csv(s){
  const lines=s.rows.flatMap(row=>row.vector.map(([i,q],j)=>[s.id,row.action,row.clock,bins[j],i,q,row.signal.amplitude]));
  for(const item of s.receiver?.readings??[])lines.push(item?[s.id,`local_${item.channel}`,s.sealed.clock,'',item.channel==='I'?item.value:'',item.channel==='Q'?item.value:'','']:[s.id,'local_covered',s.sealed.clock,'','','','']);
  return ['source,action,clock,offset,i,q,amplitude',...lines.map(r=>r.join(','))].join('\n')+'\n';
}
export function paintOld(canvas){
  const c=canvas.getContext('2d');c.fillStyle='#e2e5d1';c.fillRect(0,0,canvas.width,canvas.height);
  c.fillStyle='#344741';c.font='bold 17px monospace';c.fillText('ORIGINAL FREQUENCY BINS',22,32);
  c.font='14px monospace';
  for(const [i,bin] of bins.entries()){
    const x=38+i*59;
    c.strokeStyle='#aab3a3';c.beginPath();c.moveTo(x,55);c.lineTo(x,139);c.stroke();
    c.fillStyle='#365e57';c.fillRect(x-8,78,16,54);c.fillStyle='#344741';c.fillText(String(bin),x-7,151);
  }
}
export function paintLive(canvas,state){
  const c=canvas.getContext('2d'), {width,height}=canvas;
  c.fillStyle='#f3e6c8';c.fillRect(0,0,width,height);
  const cx=width*.42,cy=height*.55,scale=height*.32;
  c.fillStyle='#334542';c.font='bold 17px monospace';c.fillText('LIVE ROTORS',20,29);
  c.strokeStyle='#b0a68c';c.beginPath();c.arc(cx,cy,scale,0,2*Math.PI);c.moveTo(cx-scale-4,cy);c.lineTo(cx+scale+4,cy);c.moveTo(cx,cy-scale-4);c.lineTo(cx,cy+scale+4);c.stroke();
  const colors=['#254366','#327f87','#298159','#ab6532','#924a51'];
  for(const [k,[i,q]] of state.vector.entries()){
    c.lineWidth=2;c.strokeStyle=colors[k];c.beginPath();c.moveTo(cx,cy);c.lineTo(cx+i*scale,cy-q*scale);c.stroke();
    c.fillStyle=colors[k];c.beginPath();c.arc(cx+i*scale,cy-q*scale,3,0,2*Math.PI);c.fill();
  }
  const {i,q,amplitude}=coil(state.vector);c.strokeStyle='#171b27';c.lineWidth=3;
  c.beginPath();c.moveTo(cx,cy);c.lineTo(cx+i*scale,cy-q*scale);c.stroke();
  c.font='14px monospace';c.fillStyle='#334542';c.fillText(`t ${state.clock}`,width-92,55);
  c.fillText(`|S| ${amplitude.toFixed(4)}`,width-110,79);
  c.fillText(state.bank,width-92,103);
  if(state.receiver)c.fillText(state.receiver.verdict.status,width-101,height-18);
}

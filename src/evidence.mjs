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
function haloText(c,text,x,y,color,align='left',font='bold 11px monospace'){
  c.font=font;c.textAlign=align;c.lineWidth=3;c.strokeStyle='rgba(243,236,210,.92)';c.strokeText(text,x,y);
  c.fillStyle=color;c.fillText(text,x,y);c.textAlign='left';
}
function miniWheel(c,cx,cy,r){
  c.strokeStyle='#b0a68c';c.lineWidth=1;c.beginPath();c.arc(cx,cy,r,0,2*Math.PI);c.stroke();
  c.beginPath();c.moveTo(cx-r-3,cy);c.lineTo(cx+r+3,cy);c.moveTo(cx,cy-r-3);c.lineTo(cx,cy+r+3);c.stroke();
}
function drawVector(c,cx,cy,scale,v,color,tag,tagDy=-8){
  const i=v.i??v.I,q=v.q??v.Q;
  const x=cx+i*scale,y=cy-q*scale;
  c.lineWidth=2.5;c.strokeStyle=color;c.beginPath();c.moveTo(cx,cy);c.lineTo(x,y);c.stroke();
  c.fillStyle=color;c.beginPath();c.arc(x,y,3.4,0,2*Math.PI);c.fill();
  if(tag)haloText(c,tag,x+6,y+tagDy,color,'left','bold 10px monospace');
}
export function paintPair(canvas,state){
  const c=canvas.getContext('2d'),{width,height}=canvas;
  c.fillStyle='#f3ecd2';c.fillRect(0,0,width,height);
  c.fillStyle='#334542';c.font='bold 15px monospace';c.fillText('PAIR CERTIFICATE · TWO REAL BEATS',14,22);
  const seal=state.pairSealed;
  const upstream=seal?seal.frames:(state.pairJob?.evidence??[]).filter(Boolean);
  const colors=['#254366','#924a51'];
  c.font='bold 10px monospace';c.fillStyle='#5a6b62';c.fillText('UPSTREAM TRUE FRAMES',14,42);
  // Two independent mini wheels share one amplitude scale so lengths stay comparable.
  const miniY=104,miniR=30,scale=30;
  const centers=[62,148];
  for(let k=0;k<2;k+=1){
    const cx=centers[k];miniWheel(c,cx,miniY,miniR);
    c.fillStyle='#5a6b62';c.font='bold 10px monospace';c.textAlign='center';
    c.fillText(`BEAT ${k+1}`,cx,miniY-miniR-8);c.textAlign='left';
    const f=upstream[k];
    if(f)drawVector(c,cx,miniY,scale,f,colors[k],`t${f.clock}`);
    else haloText(c,'awaiting',cx,miniY+4,'#7a735c','center');
    c.fillStyle='#334542';c.font='11px monospace';c.textAlign='center';
    if(f){c.fillText(`clock ${f.clock}`,cx,miniY+miniR+15);c.fillText(`|S| ${f.amplitude.toFixed(4)}`,cx,miniY+miniR+29);}
    else{c.fillText('no measured beat',cx,miniY+miniR+15);}
    c.textAlign='left';
  }
  // Receiver wheel: the two measured complexes after each reading's own local reference.
  const rx=262,ry=112,rr=46,rscale=46;
  c.font='bold 10px monospace';c.fillStyle='#5a6b62';c.fillText('LOCAL READINGS · RAD',196,42);
  miniWheel(c,rx,ry,rr);
  const pr=state.pairReceiver;
  if(pr&&pr.readings.length){
    const measured=pr.readings.filter(Boolean);
    measured.forEach((r,k)=>drawVector(c,rx,ry,rscale,r,colors[k],`F${k+1}·${r.reference.toFixed(2)}`,k===0?-8:16));
    const v=pr.verdict;
    if(v.delta!=null&&measured.length===2){
      const a1=Math.atan2(-measured[0].Q,measured[0].I),a2=Math.atan2(-measured[1].Q,measured[1].I);
      c.strokeStyle='#171b27';c.lineWidth=2;c.beginPath();c.arc(rx,ry,rr*.62,Math.min(a1,a2),Math.max(a1,a2));c.stroke();
      haloText(c,`Δφ ${v.delta.toFixed(3)} · tol ${v.tolerance.toFixed(2)}`,rx,182,'#171b27','center','bold 12px monospace');
      haloText(c,v.status,rx,200,v.status==='Accepted'?'#298159':'#924a51','center','bold 13px monospace');
    }else{
      haloText(c,pr.station==='covered'?'second read blocked':'second read pending',rx,188,'#762b25','center','bold 12px monospace');
    }
  }else{
    haloText(c,'dock a pair head',rx,ry+4,'#7a735c','center');
    c.fillStyle='#7a735c';c.font='11px monospace';c.textAlign='center';
    c.fillText('read frame I/Q twice',rx,188);c.textAlign='left';
  }
}

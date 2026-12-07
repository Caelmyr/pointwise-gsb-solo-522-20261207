import { pairAngleTol, pairRequired, pairStations, pulses } from './stock.mjs';
import { clocked, coil, reverse, turn } from './rotors.mjs';

export { pairRequired, pairAngleTol, pairStations };
export const PAIR_REQUIRED=pairRequired;
export const PAIR_THRESHOLD=pairRequired;
export const PAIR_ANGLE_TOL=pairAngleTol;
export const ANGLE_TOLERANCE=pairAngleTol;

// Accept both canonical keys and the exact display names used in the brief.
const stationAliases=Object.freeze({
  same:'same', Same:'same', 'Same phase':'same',
  drift:'drift', Drift:'drift', 'Drifting phase':'drift',
  covered:'covered', Cover:'covered', Covered:'covered',
});
export function resolvePairStation(key){
  const canonical=stationAliases[key]??(Object.hasOwn(pairStations,key)?key:null);
  if(!canonical)throw new Error('Unknown pair receiver station or frame.');
  return canonical;
}

// Wrap any angle into the directed principal interval [-pi, pi].
export function wrapAngle(angle){
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

// The directed phase difference of two REAL measured frame complexes,
// computed as arg(z_second * conj(z_first)) -- never from source phases or amplitudes.
export function conjugateProduct(first,second){
  const re=first.I*second.I+first.Q*second.Q;
  const im=first.I*second.Q-second.I*first.Q;
  return {re,im,angle:wrapAngle(Math.atan2(im,re))};
}
export function phaseDifference(first,second){
  return conjugateProduct(first,second).angle;
}

function bounds(last,material){
  if(!Number.isInteger(last)||last<1||last>12)throw new Error('Use a deadline from 1 to 12 clocks.');
  if(!Number.isInteger(material)||material<0||material>3)throw new Error('Use a material budget from 0 to 3.');
}

function frameAt(signal,clock){
  return {clock,i:signal.i,q:signal.q,amplitude:signal.amplitude};
}

// Enumerate every self-consistent TWO-FRAME work order from the real current bench.
// A plan owns one reversal and one ADJACENT pair of post-reversal free clocks;
// frames from different plans are never mixed. Both true coil amplitudes must
// be at least pairRequired.
export function pairOrders(state,last,material){
  bounds(last,material);
  if(!state.clock||state.sealed)return {all:[],frontier:[]};
  const choices=[];
  const {bank,clock,vector,pulse,armed}=state;
  for(const [kind,config] of Object.entries(pulses)){
    if(config.material>material)continue;
    if(pulse&&kind!==pulse.kind)continue;
    if(armed!==null&&kind!=='Soft')continue;
    let earliestFlip;
    if(pulse)earliestFlip=pulse.clock;
    else if(kind==='Fast')earliestFlip=clock;                 // Fast can reverse at the current real clock
    else earliestFlip=armed===null?clock+2:Math.max(clock,armed+2); // Soft needs two warmed clocks
    for(let flip=earliestFlip;flip<=last-2;flip+=1){
      let current=vector;
      if(!pulse){
        for(let t=clock+1;t<=flip;t+=1)current=clocked(current,bank,t);
        current=reverse(current,kind);
      }
      const trajectory=new Map([[flip,coil(current)]]);
      for(let t=flip+1;t<=last;t+=1){
        current=clocked(current,bank,t);
        trajectory.set(t,coil(current));
      }
      const armClock=kind==='Soft'?(armed===null?flip-2:armed):null;
      for(let first=flip+1;first<=last-1;first+=1){
        const second=first+1; // adjacent real free clocks
        const a=trajectory.get(first),b=trajectory.get(second);
        if(!a||!b)continue;
        if(a.amplitude<pairRequired-1e-12||b.amplitude<pairRequired-1e-12)continue;
        choices.push({
          kind,material:config.material,flip,startHeat:armClock,
          first,second,clocks:[first,second],end:second,threshold:pairRequired,
          amplitudes:[a.amplitude,b.amplitude],
          frames:[frameAt(a,first),frameAt(b,second)],
        });
      }
    }
  }
  // Mutually non-dominated on (latest beat, material): a route is dropped only when
  // another complete pair finishes no later and spends strictly less, or finishes
  // strictly earlier at no greater material.
  const frontier=choices.filter(a=>!choices.some(b=>
    (b.end<=a.end&&b.material<a.material)||(b.end<a.end&&b.material<=a.material)));
  frontier.sort((a,b)=>a.end-b.end||a.material-b.material||a.flip-b.flip||a.first-b.first);
  return {all:choices,frontier};
}

// Sample ONE frame's original same-source I/Q through that reading's own local reference.
// Returns null for a physically blocked second read (Covered).
export function pairSample(sealed,stationKey,frame){
  const station=pairStations[resolvePairStation(stationKey)];
  if(!station||![0,1].includes(frame))throw new Error('Unknown pair receiver station or frame.');
  const reference=station.refs[frame];
  if(reference===null)return null;
  const source=sealed.frames[frame];
  if(!source)throw new Error('The sealed pair does not contain that frame.');
  const [I,Q]=turn([source.i,source.q],-reference);
  return {
    frame,clock:source.clock,reference,
    sourceI:source.i,sourceQ:source.q,
    I,Q,amplitude:Math.hypot(I,Q),phase:Math.atan2(Q,I),
  };
}

// Verdict over the two actually measured frame readings (each carries its own reference).
export function pairVerdict(sealed,readings){
  const pending={source:sealed.id,status:'Pending',amplitudes:null,delta:null,absDelta:null,tolerance:pairAngleTol};
  if(!Array.isArray(readings)||readings.length!==2||readings.some(r=>!r))return pending;
  const [first,second]=readings;
  const amplitudes=[first.amplitude??Math.hypot(first.I,first.Q),second.amplitude??Math.hypot(second.I,second.Q)];
  const amplitudeOk=amplitudes[0]>=pairRequired-1e-12&&amplitudes[1]>=pairRequired-1e-12;
  const product=conjugateProduct(first,second);
  const delta=product.angle;
  const absDelta=Math.abs(delta);
  const phaseOk=absDelta<=pairAngleTol+1e-12;
  return {
    source:sealed.id,status:amplitudeOk&&phaseOk?'Accepted':'Rejected',
    amplitudes,amplitudeOk,
    delta,absDelta,tolerance:pairAngleTol,phaseOk,
    conjugateProduct:product,
  };
}

// The upstream two-frame voucher that later travels to the receiver heads.
export function pairVoucher(state){
  const seal=state.pairSealed;
  if(!seal)throw new Error('No sealed two-frame voucher yet.');
  return {
    format:'echo-dial-pair-voucher',version:1,unit:'rad',
    sealId:seal.id,source:seal.id,bank:seal.bank,
    serial:seal.id,
    pulse:{kind:seal.pulse.kind,clock:seal.pulse.clock,material:seal.pulse.material},
    order:{kind:seal.plan.kind,material:seal.plan.material,flip:seal.plan.flip,startHeat:seal.plan.startHeat,
      clocks:seal.plan.clocks,deadline:seal.plan.deadline,budget:seal.plan.budget},
    clocks:[...seal.plan.clocks],
    frames:seal.frames.map(f=>({clock:f.clock,i:f.i,q:f.q,amplitude:f.amplitude})),
  };
}

// Full export record: genuine upstream seal number, original clocks, per-reading local
// references, both frames' I/Q (source and locally measured), and the wrapped angle diff.
export function pairCertificate(state){
  const voucher=pairVoucher(state);
  const receiver=state.pairReceiver??null;
  const station=receiver?pairStations[receiver.station]:null;
  const readings=receiver?receiver.readings:[];
  const verdict=receiver?receiver.verdict:{source:voucher.sealId,status:'Not read',amplitudes:null,delta:null,absDelta:null,tolerance:pairAngleTol};
  return {
    format:'echo-dial-pair-certificate',version:1,unit:'rad',
    sealId:voucher.sealId,source:voucher.source,bank:voucher.bank,
    upstream:{
      sealId:voucher.sealId,
      clocks:voucher.clocks,
      pulse:voucher.pulse,
      order:voucher.order,
      frames:voucher.frames,
    },
    station:station?{key:station.key,name:station.name,serial:station.serial}:null,
    localReferences:station?[...station.refs]:null,
    frames:voucher.frames.map((f,i)=>({
      beat:i+1,clock:f.clock,
      sourceI:f.i,sourceQ:f.q,sourceAmplitude:f.amplitude,
      localReference:station?station.refs[i]:null,
      measured:readings[i]?{I:readings[i].I,Q:readings[i].Q,amplitude:readings[i].amplitude,phase:readings[i].phase}:null,
    })),
    readings:readings.map(r=>r?{frame:r.frame,clock:r.clock,reference:r.reference,I:r.I,Q:r.Q,amplitude:r.amplitude,phase:r.phase}:null),
    angleDifference:verdict.delta,
    absoluteAngleDifference:verdict.absDelta,
    angleTolerance:pairAngleTol,
    verdict:verdict.status,
    verdictDetail:verdict,
    pending:verdict.status==='Pending',
  };
}

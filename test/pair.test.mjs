import test from 'node:test';
import assert from 'node:assert/strict';
import { pairRequired,pairAngleTol,pairStations } from '../src/stock.mjs';
import { pairOrders,pairSample,pairVerdict,wrapAngle,pairCertificate,pairVoucher } from '../src/pairs.mjs';
import { act,mount,pack,reopen } from '../src/archive.mjs';
import { paintPair } from '../src/evidence.mjs';
const near=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<t,`${a} differs from ${b}`);
const fresh=(bank='Still')=>mount(bank,'ED-0011AA22');
const wait=s=>act(s,{type:'wait'});
const firstClock=(bank='Still')=>wait(fresh(bank)); // the common real first free clock
function adopt(s,p,limit=7,budget=3){return act(s,{type:'pair-adopt',kind:p.kind,flip:p.flip,first:p.first,second:p.second,limit,budget});}
function fastPair(){
  let s=firstClock('Still');
  const p=pairOrders(s,7,3).frontier.find(x=>x.kind==='Fast');
  s=adopt(s,p);s=act(s,{type:'flip',kind:'Fast'});s=wait(s);s=wait(s);
  return act(s,{type:'pair-seal'});
}
function softPair(){
  let s=firstClock('Still');
  const p=pairOrders(s,7,3).frontier.find(x=>x.kind==='Soft');
  s=adopt(s,p);s=act(s,{type:'arm'});s=wait(s);s=wait(s);
  s=act(s,{type:'flip',kind:'Soft'});s=wait(s);s=wait(s);s=wait(s);
  return act(s,{type:'pair-seal'});
}

test('pair stock: the two-frame floors and three heads are fixed',()=>{
  assert.equal(pairRequired,.70);assert.equal(pairAngleTol,.25);
  assert.deepEqual(pairStations.same.refs,[.12,.12]);
  assert.deepEqual(pairStations.drift.refs,[.12,.55]);
  assert.deepEqual(pairStations.covered.refs,[.12,null]);
});

test('pair orders: default clock 7 / material 3 yields exactly the two canonical non-dominated routes',()=>{
  const s=firstClock('Still');
  const {all,frontier}=pairOrders(s,7,3);
  assert.equal(all.length,4); // Fast[2,3], Fast flip2[3,4], Soft[5,6], Soft[6,7] (adjacent only)
  assert.deepEqual(frontier.map(p=>[p.kind,p.flip,p.startHeat,p.first,p.second,p.material]),
    [['Fast',1,null,2,3,3],['Soft',3,1,5,6,1]]);
  const [fast,soft]=frontier;
  near(fast.amplitudes[0],.91238,1e-12);near(fast.amplitudes[1],.7231946965973669,1e-12);
  near(soft.amplitudes[0],.7311117753811697,1e-12);near(soft.amplitudes[1],.8858423808639998,1e-12);
  assert.ok(frontier.every(p=>p.second===p.first+1&&p.amplitudes.every(a=>a>=.70-1e-12)));
});

test('pair orders: budget 1 with deadline 5 has no real two-frame plan; deadline 6 admits the Soft pair',()=>{
  const s=firstClock('Still');
  assert.deepEqual(pairOrders(s,5,1).frontier,[ ]);
  assert.deepEqual(pairOrders(s,5,1).all,[ ]);
  assert.deepEqual(pairOrders(s,5,3).frontier.map(p=>[p.kind,p.first,p.second]),[['Fast',2,3]]);
  assert.deepEqual(pairOrders(s,6,1).frontier.map(p=>[p.kind,p.flip,p.first,p.second, p.material]),[['Soft',3,5,6,1]]);
});

test('pair orders: an already warmed Soft head keeps its real arm clock and elapsed time',()=>{
  let s=act(firstClock('Still'),{type:'arm'});s=wait(s); // arm at 1, now clock 2
  const f=pairOrders(s,7,3).frontier.find(p=>p.kind==='Soft');
  assert.deepEqual([f.flip,f.startHeat,f.first,f.second],[3,1,5,6]);
});

test('pair orders: Slip peaks at clock 5 under the Soft walk but cannot pair both beats at .70',()=>{
  const s=firstClock('Slip');
  const soft=pairOrders(s,7,3).all.filter(p=>p.kind==='Soft');
  assert.ok(!soft.some(p=>p.first===5&&p.second===6)); // .8966 at 5 but .4041 at 6
  const early=soft.find(p=>p.first===4&&p.second===5);
  assert.equal(early,undefined); // clock 4 is only .5954
});

test('pair ritual: Fast reverses at clock 1 and beats 2+3 seal on the SAME original serial',()=>{
  const s=fastPair();
  assert.equal(s.pairSealed.id,'ED-0011AA22');
  assert.equal(s.pairSealed.bank,'Still');
  assert.deepEqual(s.pairSealed.plan.clocks,[2,3]);
  assert.equal(s.pairSealed.pulse.kind,'Fast');assert.equal(s.pairSealed.pulse.clock,1);
  assert.deepEqual(s.pairSealed.frames.map(f=>f.clock),[2,3]);
  near(s.pairSealed.frames[0].amplitude,.91238,1e-12);
  near(s.pairSealed.frames[1].amplitude,.7231946965973669,1e-12);
  assert.equal(s.pairJob.evidence[0].clock,2);assert.equal(s.pairJob.evidence[1].clock,3);
});

test('pair ritual: first-frame evidence survives save and mobile reopen byte-identical, then the next clock seals',()=>{
  let s=firstClock('Still');
  const p=pairOrders(s,7,3).frontier.find(x=>x.kind==='Fast');
  s=adopt(s,p);s=act(s,{type:'flip',kind:'Fast'});s=wait(s); // only the first real beat
  assert.ok(s.pairJob.evidence[0]&&s.pairJob.evidence[1]===null);
  const reopened=reopen(pack(s));
  assert.deepEqual(reopened.pairJob.evidence[0],s.pairJob.evidence[0]);
  assert.equal(reopened.pairSealed,null);
  const moved=act(reopened,{type:'wait'}); // actually advance the next clock on the reopened bench
  assert.equal(moved.clock,3);
  assert.ok(moved.pairJob.evidence[1]);
  const sealed=act(moved,{type:'pair-seal'});
  assert.equal(sealed.pairSealed.id,s.id); // same original number
  assert.deepEqual(sealed.pairSealed.frames.map(f=>f.clock),[2,3]);
});

test('pair ritual: Soft needs two real warm clocks and forms the earliest 5+6 pair',()=>{
  let s=firstClock('Still');
  const p=pairOrders(s,7,3).frontier.find(x=>x.kind==='Soft');
  s=adopt(s,p);s=act(s,{type:'arm'});
  s=wait(s); // clock 2, only one warm clock elapsed
  assert.throws(()=>act(s,{type:'flip',kind:'Soft'}),/two|warm|reverse|reserved/i);
  s=wait(s); // clock 3, second warm clock
  s=act(s,{type:'flip',kind:'Soft'});
  assert.equal(s.pulse.clock,3);
  s=wait(s);assert.equal(s.clock,4);
  s=wait(s);assert.equal(s.clock,5);assert.ok(s.pairJob.evidence[0]);
  s=wait(s);assert.equal(s.clock,6);assert.ok(s.pairJob.evidence[1]);
  const sealed=act(s,{type:'pair-seal'});
  assert.equal(sealed.pairSealed.id,'ED-0011AA22');
  near(sealed.pairSealed.frames[0].amplitude,.7311117753811697,1e-12);
  near(sealed.pairSealed.frames[1].amplitude,.8858423808639998,1e-12);
});

test('pair ritual: scheduled guards forbid skipping the reversal or sealing before both beats',()=>{
  let s=firstClock('Still');
  const p=pairOrders(s,7,3).frontier.find(x=>x.kind==='Fast');
  s=adopt(s,p);
  assert.throws(()=>act(s,{type:'wait'}),/scheduled pair reversal/);
  assert.throws(()=>act(s,{type:'pair-seal'}),/Both real frame/);
  s=act(s,{type:'flip',kind:'Fast'});s=wait(s);
  assert.throws(()=>act(s,{type:'pair-seal'}),/Both real frame/);
  s=wait(s);
  assert.throws(()=>act(s,{type:'wait'}),/Both adjacent pair beats/);
});

test('pair ritual: a plan identity outside the chosen limits cannot be signed',()=>{
  let s=firstClock('Still');
  assert.throws(()=>act(s,{type:'pair-adopt',kind:'Soft',flip:3,first:5,second:6,limit:5,budget:1}),/genuine adjacent-frame/);
  assert.throws(()=>act(s,{type:'pair-adopt',kind:'Fast',flip:1,first:2,second:3,limit:7,budget:1}),/genuine adjacent-frame/);
});

test('pair receiver: Same phase accepts with the conjugate-product angle near zero',()=>{
  const s=fastPair();
  let r=act(s,{type:'pair-dock',station:'same'});
  r=act(r,{type:'pair-read'});
  const first=r.pairReceiver.readings[0];
  near(first.I,.9058187431803504,1e-12);near(first.Q,-.10922302368626423,1e-12);near(first.reference,.12,1e-15);
  r=act(r,{type:'pair-read'});
  const v=r.pairReceiver.verdict;
  assert.equal(v.status,'Accepted');
  near(v.delta,0,1e-12);near(v.absDelta,0,1e-12);
  assert.deepEqual(v.amplitudes.map(a=>Number(a.toFixed(12))),[.91238,.723194696597]);
});

test('pair receiver: Drifting phase has identical amplitudes but a .43 rad local-reference jump and is rejected',()=>{
  const s=fastPair();
  let same=act(act(s,{type:'pair-dock',station:'same'}),{type:'pair-read'});
  same=act(same,{type:'pair-read'});
  let drift=act(act(s,{type:'pair-dock',station:'drift'}),{type:'pair-read'});
  drift=act(drift,{type:'pair-read'});
  assert.deepEqual(same.pairReceiver.verdict.amplitudes,drift.pairReceiver.verdict.amplitudes);
  const v=drift.pairReceiver.verdict;
  assert.equal(v.status,'Rejected');
  near(v.delta,-.43,1e-12);near(v.absDelta,.43,1e-12);
  assert.equal(v.phaseOk,false);assert.equal(v.amplitudeOk,true);
  // The angle really comes from the two measured complexes via the conjugate product.
  const [a,b]=drift.pairReceiver.readings;
  const re=a.I*b.I+a.Q*b.Q,im=a.I*b.Q-b.I*a.Q;
  near(v.conjugateProduct.re,re,1e-15);near(v.conjugateProduct.im,im,1e-15);
  near(wrapAngle(Math.atan2(im,re)),-.43,1e-12);
});

test('pair receiver: Covered blocks the second read and stays Pending with no guessed second I/Q',()=>{
  const s=fastPair();
  let c=act(s,{type:'pair-dock',station:'covered'});
  c=act(c,{type:'pair-read'}); // frame 1 (clock 2) with +.12
  assert.equal(c.pairReceiver.readings.length,1);
  c=act(c,{type:'pair-read'}); // frame 2 blocked -> explicit null
  assert.equal(c.pairReceiver.readings[1],null);
  assert.equal(c.pairReceiver.verdict.status,'Pending');
  const cert=pairCertificate(c);
  assert.equal(cert.verdict,'Pending');assert.equal(cert.angleDifference,null);
  assert.equal(cert.readings[1],null);assert.deepEqual(cert.localReferences,[.12,null]);
});

test('pair receiver: one frame alone can never certify the pair',()=>{
  const s=fastPair();
  let r=act(s,{type:'pair-dock',station:'same'});
  r=act(r,{type:'pair-read'});
  assert.equal(r.pairReceiver.verdict.status,'Pending');
});

test('pair certificate: export carries the same upstream serial, clocks, refs, both I/Q and angle',()=>{
  const s=fastPair();
  let r=act(s,{type:'pair-dock',station:'same'});
  r=act(r,{type:'pair-read'});r=act(r,{type:'pair-read'});
  const cert=pairCertificate(r);
  assert.equal(cert.sealId,'ED-0011AA22');assert.equal(cert.source,'ED-0011AA22');
  assert.deepEqual(cert.upstream.clocks,[2,3]);
  assert.deepEqual(cert.localReferences,[.12,.12]);
  assert.deepEqual(cert.frames.map(f=>f.clock),[2,3]);
  assert.ok(cert.frames.every(f=>Number.isFinite(f.sourceI)&&Number.isFinite(f.sourceQ)&&f.measured));
  assert.equal(cert.verdict,'Accepted');
  assert.ok(Math.abs(cert.angleDifference)<1e-12);
  assert.doesNotThrow(()=>JSON.stringify(cert));
  const voucher=pairVoucher(s);
  assert.equal(voucher.sealId,'ED-0011AA22');assert.deepEqual(voucher.clocks,[2,3]);
});

test('pair archive: a fully read Same-phase certificate survives save/reopen and tampering fails replay',()=>{
  const s=fastPair();
  let r=act(s,{type:'pair-dock',station:'same'});
  r=act(r,{type:'pair-read'});r=act(r,{type:'pair-read'});
  const back=reopen(pack(r));
  assert.deepEqual(back.pairReceiver.readings,r.pairReceiver.readings);
  assert.equal(back.pairReceiver.verdict.status,'Accepted');
  const tampered=pack(r);tampered.state.pairReceiver.readings[0].I=0;
  assert.throws(()=>reopen(tampered),/Invalid Echo Dial archive|actual replay/);
});

test('pair evidence: the pair wheel painter runs for planned, sealed and pending-receiver states',()=>{
  const draw=f=>{const a=[];f({width:352,height:210,getContext:()=>new Proxy({},{get:(_,k)=>(...xs)=>a.push([k,...xs])})},fastPair());return a;};
  const calls=draw(paintPair);
  assert.ok(calls.some(c=>c[0]==='fillText'));
  let planned=firstClock('Still');
  const p=pairOrders(planned,7,3).frontier[0];
  planned=adopt(planned,p);
  assert.doesNotThrow(()=>paintPair({width:352,height:210,getContext:()=>new Proxy({},{get:()=>()=>{}})},planned));
});

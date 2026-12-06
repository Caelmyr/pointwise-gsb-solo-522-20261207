import test from 'node:test';
import assert from 'node:assert/strict';
import { bins,damp,pulses,speed,stations } from '../src/stock.mjs';
import { clocked,coil,excite,reverse,turn } from '../src/rotors.mjs';
import { orders } from '../src/orders.mjs';
import { check,sample } from '../src/receiver.mjs';
import { act,mount,pack,reopen } from '../src/archive.mjs';
import { csv,paintLive,paintOld,receipt } from '../src/evidence.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} differs from ${b}`);
const fresh=(bank='Still')=>mount(bank,'ED-0011AA22');
const wait=s=>act(s,{type:'wait'});
const arm=s=>act(s,{type:'arm'});
const start=(bank='Still')=>wait(fresh(bank));
const flip=(s,kind)=>act(s,{type:'flip',kind});
const fixed=()=>act(wait(flip(start(),'Fast')),{type:'seal'});
const soft=(bank)=>wait(wait(wait(flip(wait(wait(arm(start(bank)))),'Soft'))));
const station=(k)=>act(act(act(fixed(),{type:'dock',station:k}),{type:'read'}),{type:'read'});

test('stock: authentic fixed five offset bins',()=>assert.deepEqual(bins,[-2,-1,0,1,2]));
test('stock: static clock stays at same angular velocity scale',()=>assert.equal(speed('Still',7),.45));
test('stock: slip changes only after the third clock',()=>assert.deepEqual([speed('Slip',3),speed('Slip',4)],[.45,.72]));
test('stock: physical losses and pulse resources are fixed',()=>assert.deepEqual([damp, pulses.Fast.material,pulses.Fast.loss,pulses.Soft.material],[.98,3,.95,1]));
test('stock: independent phase heads retain different marks',()=>assert.deepEqual([stations.Near.phase,stations.Turned.phase,stations.Cover.phase],[.12,.55,.12]));

test('rotors: running clock advances every individual phasor',()=>{const a=clocked(excite(),'Still',1);assert.equal(a.length,5);near(a[0][1],-.98*Math.sin(.9));near(a[4][1],.98*Math.sin(.9));});
test('rotors: true reversal conjugates each point and preserves decay',()=>{const a=clocked(excite(),'Still',1);const b=reverse(a,'Fast');for(const [k,z] of b.entries()){near(z[0],.95*a[k][0]);near(z[1],-.95*a[k][1]);}});
test('rotors: true slip reaches a weaker echo at clock six',()=>{near(coil(soft('Still').vector).amplitude,.885842380864);near(coil(soft('Slip').vector).amplitude,.404055603990213);});
test('rotors: complex mean separates coherence from individual magnitudes',()=>assert.deepEqual(coil([[1,0],[-1,0]]),{i:0,q:0,amplitude:0}));
test('rotors: local rotation is oriented and amplitude preserving',()=>{const a=turn([1,0],-.55);near(a[0],Math.cos(.55));near(a[1],-Math.sin(.55));near(Math.hypot(...a),1);});

test('orders: default actual first packet yields two Pareto routes',()=>{const s=orders(start(),6,3);assert.equal(s.all.length,3);assert.deepEqual(s.frontier.map(r=>[r.kind,r.flip,r.end,r.material]),[['Fast',1,2,3],['Soft',3,6,1]]);});
test('orders: cheap tighter bound admits only real warmed echo',()=>assert.deepEqual(orders(start(),6,1).frontier.map(r=>r.kind),['Soft']));
test('orders: earlier cheap deadline impossible from the actual first clock',()=>assert.deepEqual(orders(start(),4,1).all,[]));
test('orders: an already armed runner must retain its head and elapsed time',()=>{const s=orders(wait(arm(start())),6,3);assert.deepEqual(s.frontier.map(r=>[r.kind,r.flip]),[['Soft',3]]);});
test('orders: Slip actually reaches a distinct earlier partial echo',()=>{const [best]=orders(start('Slip'),6,1).frontier;assert.equal(best.end,5);near(best.amplitude,.896615824444413);});

test('receiver: local I is an independent rotated measurement',()=>near(sample(fixed().sealed,'Near',0).value,.9058187431803503));
test('receiver: both calibrated local magnitudes match the same real frame',()=>{const a=station('Near'),b=station('Turned');near(a.receiver.verdict.magnitude,b.receiver.verdict.magnitude);assert.equal(a.id,b.id);});
test('receiver: borrowed reference cannot make Turned pass',()=>{assert.equal(station('Near').receiver.verdict.status,'Accepted');assert.equal(station('Turned').receiver.verdict.status,'Rejected');near(station('Turned').receiver.verdict.ratio,.5226872289306592);});
test('receiver: covered Q remains explicitly pending',()=>{const x=station('Cover').receiver;assert.equal(x.readings[1],null);assert.equal(x.verdict.status,'Pending');});
test('receiver: no guessed Q can certify the first local I',()=>{const s=fixed().sealed;assert.equal(check(s,[sample(s,'Near',0)]).status,'Pending');});

test('archive: warmed half-job resumes actual rotating state',()=>{const s=wait(arm(start()));assert.deepEqual(reopen(pack(s)),s);});
test('archive: Soft pulse requires two actually elapsed warming clocks',()=>{const s=wait(arm(start()));assert.throws(()=>flip(s,'Soft'));assert.equal(flip(wait(s),'Soft').pulse.clock,3);});
test('archive: resumed result stays at the same physical clock and seal',()=>{const s=reopen(pack(fixed()));assert.equal(s.sealed.clock,2);near(s.sealed.signal.amplitude,.91238);});
test('archive: a changed local I cannot survive recomputed digest',()=>{const s=station('Near');s.receiver.readings[0].value=0;assert.throws(()=>reopen(pack(s)),/actual replay/);});
test('archive: unpulsed coherence cannot be sealed',()=>assert.throws(()=>act(fresh(),{type:'seal'})));

function draw(f,s){const a=[];f({width:352,height:201,getContext:()=>new Proxy({},{get:(_,k)=>(...xs)=>a.push([k,...xs])})},s);return a;}
test('evidence: the original frequency picture is deliberately independent of late packet changes',()=>assert.deepEqual(draw(paintOld,soft('Still')),draw(paintOld,soft('Slip'))));
test('evidence: the actual rotor picture reveals the genuine phase difference',()=>assert.notDeepEqual(draw(paintLive,soft('Still')),draw(paintLive,soft('Slip'))));
test('evidence: the CSV gives five real vectors per operated frame',()=>assert.equal(csv(start()).trim().split('\n').length,6));
test('evidence: covered device gives explicit blank Q export',()=>assert.match(csv(station('Cover')),/ED-0011AA22,local_covered,2,,,,/));
test('evidence: measured receipt retains seal and present local phase',()=>{const r=receipt(station('Near'));assert.equal(r.source,r.seal.id);assert.equal(r.receiver.readings[1].phase,.12);});

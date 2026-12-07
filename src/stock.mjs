export const bins=Object.freeze([-2,-1,0,1,2]);
export const banks=Object.freeze(['Still','Slip']);
export const damp=.98;
export const stations=Object.freeze({ Near:{serial:'NR-12',phase:.12}, Turned:{serial:'TR-55',phase:.55}, Cover:{serial:'CV-12',phase:.12} });
export const pulses=Object.freeze({ Fast:{loss:.95,material:3}, Soft:{loss:1,material:1} });
export const required=.87;
// Two-frame paired certificate rules (the Echo Dial pair docket).
// Both adjacent real free-clock frames must clear this original I/Q amplitude.
export const pairRequired=.70;
// Directed wrapped phase difference between the two measured real frames, radians.
export const pairAngleTol=.25;
// Pair receiver heads. Each frame is read with its OWN local reference (radians);
// null means that second read is physically blocked (Covered).
export const pairStations=Object.freeze({
  same:Object.freeze({key:'same',name:'Same phase',serial:'SP-12',refs:Object.freeze([.12,.12])}),
  drift:Object.freeze({key:'drift',name:'Drifting phase',serial:'DP-55',refs:Object.freeze([.12,.55])}),
  covered:Object.freeze({key:'covered',name:'Covered',serial:'CV-12',refs:Object.freeze([.12,null])}),
});
export const pairStationList=Object.freeze(Object.values(pairStations));
export function speed(bank,clock){
  if(!banks.includes(bank)||!Number.isInteger(clock)||clock<=0)throw new Error('Choose a known rotor packet and a positive clock.');
  return bank==='Slip'&&clock>3?.72:.45;
}

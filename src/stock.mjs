export const bins=Object.freeze([-2,-1,0,1,2]);
export const banks=Object.freeze(['Still','Slip']);
export const damp=.98;
export const stations=Object.freeze({ Near:{serial:'NR-12',phase:.12}, Turned:{serial:'TR-55',phase:.55}, Cover:{serial:'CV-12',phase:.12} });
export const pulses=Object.freeze({ Fast:{loss:.95,material:3}, Soft:{loss:1,material:1} });
export const required=.87;
export function speed(bank,clock){
  if(!banks.includes(bank)||!Number.isInteger(clock)||clock<=0)throw new Error('Choose a known rotor packet and a positive clock.');
  return bank==='Slip'&&clock>3?.72:.45;
}

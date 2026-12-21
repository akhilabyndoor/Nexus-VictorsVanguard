import { clamp, norm } from './model.js';
export const WEIGHTS={energy:.20,spatial:.15,boundary:.25,temporal:.10,interdimensional:.20,structural:.10};
export function assess(u) {
  // Category penalties normalised to 0–100. These are illustrative engineering weights.
  const eDev=Math.abs(u.energyDensity/u.baseEnergy-1)*100;
  const categories={
    energy:clamp(100-.45*eDev-2*u.energyFluctuation-2*Math.abs(u.energyImbalance)-.40*u.entropy-2*u.energyLeakage),
    spatial:clamp(100-7*norm(u.velocity)-10*norm(u.acceleration)-.5*u.gravitationalDistortion-12*Math.abs(u.expansionRate)),
    boundary:clamp(.68*u.boundaryIntegrity+.16*(100-u.riftDensity)+.16*(100-u.boundaryStress)),
    temporal:clamp(100-5*Math.abs(u.temporalDrift)-1.5*u.temporalFluctuation-.30*u.timelineDivergence-.25*(100-u.temporalSynchronisation)),
    interdimensional:clamp(100-.22*u.frequencyResonance-.70*u.interdimensionalInterference-.16*u.proximityIndex-.55*u.instabilityPropagation),
    structural:clamp(.72*u.structuralCoherence+.28*(100-u.cumulativeDamage))
  };
  let score=Object.keys(WEIGHTS).reduce((sum,k)=>sum+WEIGHTS[k]*categories[k],0);
  // Severe local damage must not be concealed by averaging.
  if(u.boundaryIntegrity<20) score=Math.min(score,39);
  else if(u.boundaryIntegrity<40) score=Math.min(score,59);
  if(u.structuralCoherence<20) score=Math.min(score,19);
  return {categories,stability:clamp(score)};
}
export function status(s){ return s>=80?'Stable':s>=60?'Warning':s>=40?'Unstable':s>=20?'Critical':'Collapse risk';}

import { clamp, norm, subtract, vec, add, scale } from './model.js';
// Every pair is evaluated using the previous state. Transfer is equal and opposite.
export function interactions(universes) {
  const rows=universes.map(()=>({acceleration:vec(), distortion:0,influence:0,resonance:0,proximity:0,propagation:0,leakage:0,incoming:0,clockSum:0,clockWeight:0}));
  const links=[];
  for(let i=0;i<universes.length;i++) for(let j=i+1;j<universes.length;j++){
    const a=universes[i], b=universes[j], A=rows[i], B=rows[j];
    const displacement=subtract(b.position,a.position), distance=norm(displacement);
    const gap=distance-a.radius-b.radius;
    const proximity=clamp(100*Math.exp(-Math.max(gap,0)/26));
    const resonance=100*Math.exp(-((a.dimensionalFrequency-b.dimensionalFrequency)**2)/(2*.085**2));
    const coupling=(proximity/100)*(.28+.72*resonance/100);
    // Smooth finite acceleration, even if centres overlap.
    const force=scale(displacement,0.80/(distance**2+80));
    A.acceleration=add(A.acceleration, force); B.acceleration=add(B.acceleration,scale(force,-1));
    const influenceAB=clamp(35*coupling*(b.energyDensity/b.baseEnergy)*(.12+b.boundaryPermeability/100));
    const influenceBA=clamp(35*coupling*(a.energyDensity/a.baseEnergy)*(.12+a.boundaryPermeability/100));
    A.influence+=influenceAB; B.influence+=influenceBA;
    A.propagation+=coupling*(100-b.stability)*.55; B.propagation+=coupling*(100-a.stability)*.55;
    A.resonance=Math.max(A.resonance,resonance*proximity/100); B.resonance=Math.max(B.resonance,resonance*proximity/100);
    A.proximity=Math.max(A.proximity,proximity); B.proximity=Math.max(B.proximity,proximity);
    // Units EU/s: transfer follows energy gradient, magnified by permeability.
    const transfer=.085*coupling*((a.boundaryPermeability+b.boundaryPermeability)/200)*(a.energyDensity-b.energyDensity);
    if(transfer>=0){ A.leakage+=transfer; B.incoming+=transfer; } else {B.leakage-=transfer;A.incoming-=transfer;}
    A.clockSum+=coupling*Math.abs(a.temporalDrift-b.temporalDrift); B.clockSum+=coupling*Math.abs(a.temporalDrift-b.temporalDrift);
    A.clockWeight+=coupling; B.clockWeight+=coupling;
    links.push({a:a.id,b:b.id,distance,gap,resonance,proximity,coupling,interference:Math.max(influenceAB,influenceBA)});
  }
  for(const r of rows){r.distortion=clamp(norm(r.acceleration)*160); r.influence=clamp(r.influence);r.propagation=clamp(r.propagation);}
  return {rows,links};
}

// Normal 3D worlds drift around their own spatial anchors. Real crisis worlds
// use free dynamics, or a deliberate inward field during a Doomsday Incursion.
// Shared by the live engine and the forward collision predictor.
export function motionAcceleration(u, gravity, time) {
  if (u.incursionTarget) {
    const delta = subtract(u.incursionTarget, u.position);
    const distance = norm(delta);
    const desired = scale(delta, Math.min(18, distance * .85) / Math.max(distance, 1e-6));
    return add(scale(subtract(desired, u.velocity), 1.4), scale(gravity, .15));
  }
  if (!u.motionAnchor) return add(gravity, scale(u.velocity, -.045));
  const phase = u.motionPhase || 0;
  const w = .15, t = time * w + phase;
  const target = add(u.motionAnchor, vec(5 * Math.sin(t), 4 * Math.cos(t), 5 * Math.sin(t * .83 + phase)));
  const targetVelocity = vec(5*w*Math.cos(t), -4*w*Math.sin(t), 5*.83*w*Math.cos(t*.83+phase));
  return add(add(scale(gravity, .35), scale(subtract(target, u.position), .30)), scale(subtract(targetVelocity, u.velocity), .65));
}

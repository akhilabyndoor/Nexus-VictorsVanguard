// Synthetic dimensionless model, not measured multiverse physics.
export const clamp = (n, lo=0, hi=100) => Math.min(hi, Math.max(lo,n));
export const norm = (v) => Math.hypot(v.x,v.y,v.z);
export const mean = (xs) => xs.reduce((a,b)=>a+b,0) / Math.max(1,xs.length);
export const std = (xs) => Math.sqrt(mean(xs.map(x=>(x-mean(xs))**2)));
export const vec = (x=0,y=0,z=0) => ({x,y,z});
export const add = (a,b) => vec(a.x+b.x,a.y+b.y,a.z+b.z);
export const scale = (a,k) => vec(a.x*k,a.y*k,a.z*k);
export const subtract = (a,b) => add(a,scale(b,-1));
export const DT = 0.25; // simulated seconds
export const WORLD = { width: 220, height: 150 };
export const HISTORY_LIMIT = 300;
export function seededRandom(seed=42) {
  let a=seed>>>0;
  return () => { a=(1664525*a+1013904223)>>>0; return a/4294967296; };
}
const profiles = [
  ['U-01','Astra','Balanced',-66,-34,60,13,1.00,0.50,65,0.22],
  ['U-02','Vega','High energy',-13,-36,74,12,1.10,0.38,58,0.16],
  ['U-03','Orion','Resilient',64,-40,55,14,1.40,0.85,83,0.34],
  ['U-04','Lyra','Temporal sensitivity',-68,35,58,11,1.23,0.40,62,0.08],
  ['U-05','Nova','Fragile boundary',-9,30,64,12,1.12,0.27,48,0.16],
  ['U-06','Helios','Highly coupled',53,31,65,13,1.16,0.43,62,0.20]
];
// Keep the original six-universe scenario unchanged by default.
export function worldForCount(count=6, spatial3D=false) {
  if(spatial3D){
    const radius=132*Math.sqrt(count/6);
    const d=radius*2;
    return {width:d,height:d,depth:d,radius,spherical:true};
  }
  if (count <= 6) return {...WORLD};
  const k=Math.sqrt(count/6);
  return {width:280*k,height:184*k};
}
const extraNames=['Zenith','Calypso','Titan','Aether','Draco','Cygnus','Solara','Erebus','Nereus','Atlas','Cosma','Kepler','Altair','Pulsar','Sirius','Rhea','Aurora','Nyx','Hyperion','Mirage','Eos','Vesper','Aquila','Umbra','Neptune','Cassiopeia','Crux','Selene','Iris','Andromeda','Phoenix','Celeste','Oberon','Lumen','Arcturus','Procyon','Hesper','Cetus','Polaris','Elara','Io','Aster','Vulcan','Echo','Vela','Thalassa','Meridian','Kronos','Europa','Ariel','Sable','Arcadia','Callisto','Zora','Fornax','Antares','Gemini','Cerulean','Eclipse','Horizon'];
const extraProfiles=[
  ['Balanced',56,1.05,.56,67,.25],
  ['High energy',84,1.17,.39,59,.17],
  ['Resilient',48,1.44,.86,85,.36],
  ['Temporal sensitivity',60,1.26,.43,60,.085],
  ['Fragile boundary',63,1.13,.24,43,.14],
  ['Highly coupled',70,1.15,.42,64,.20],
  ['Low energy',43,1.52,.64,72,.29],
  ['Slow recovery',69,.90,.20,58,.06],
  ['Rapid recovery',65,1.32,.90,76,.42],
  ['Resonant',76,1.08,.50,57,.19]
];
export function createUniverses(seed=42,count=6,world=worldForCount(count),spatial3D=false) {
  const random=seededRandom(seed);
  const all=profiles.map(row=>[...row]);
  if(count>6){
    const placement=seededRandom(seed+1559);
    for(const p of all){p[3]*=world.width/WORLD.width;p[4]*=world.height/WORLD.height;}
    for(let i=6;i<count;i++){
      const [profile,e,f,healing,tolerance,recovery]=extraProfiles[(i-6)%extraProfiles.length];
      const r=6.2+placement()*5.3; let x=0,y=0;
      for(let attempt=0;attempt<250;attempt++){
        x=(placement()-.5)*(world.width-2*r-18);
        y=(placement()-.5)*(world.height-2*r-18);
        if(all.every(p=>Math.hypot(x-p[3],y-p[4])>r+p[6]+15))break;
      }
      all.push(['U-'+String(i+1).padStart(2,'0'),extraNames[(i-6)%extraNames.length]+(i>=6+extraNames.length?' '+(Math.floor((i-6)/extraNames.length)+1):''),profile,x,y,e+(placement()-.5)*10,r,f+(placement()-.5)*.16,clamp(healing+(placement()-.5)*.12,.12,.97),clamp(tolerance+(placement()-.5)*10,35,95),recovery]);
    }
  }
  // Shuffled Golden-Angle Vogel spiral inside a 3D sphere guarantees spherical distribution AND separated XY projections at spawn.
  const place=seededRandom(seed+8031);
  const slots=Array.from({length:count},(_,i)=>i);
  for(let i=slots.length-1;i>0;i--){const j=Math.floor(place()*(i+1));[slots[i],slots[j]]=[slots[j],slots[i]];}
  const goldenAngle=Math.PI*(3-Math.sqrt(5));
  return all.map(([id,name,profile,x,y,e,r,f,healing,tolerance,recovery],i) => {
    let z=0;
    if(spatial3D){
      const sphereR=(world.radius||world.width/2)-r-10;
      const slot=slots[i];
      // Radial disc distribution inside 0.88 * sphereR so every point has rich 3D spherical Z-cap room
      const radialFrac=Math.sqrt((slot+0.5)/count)*0.88;
      const theta=slot*goldenAngle+(place()-.5)*0.14;
      const xyRad=radialFrac*sphereR;
      x=Math.cos(theta)*xyRad;
      y=Math.sin(theta)*xyRad;
      const maxZ=Math.sqrt(Math.max(16,sphereR*sphereR-xyRad*xyRad));
      z=(place()*2-1)*maxZ*0.88;
    }
    return ({
    id,name,profile,position:vec(x,y,z),velocity:vec((random()-.5)*.28,(random()-.5)*.28,spatial3D?(random()-.5)*.28:0),acceleration:vec(),
    radius:r,baseRadius:r,baseEnergy:e,energyDensity:e, energyFluctuation:0,energyImbalance:0,entropy:6,energyLeakage:0,
    gravitationalDistortion:0,expansionRate:0,boundaryIntegrity:96,boundaryThickness:9.6,boundaryStress:0,riftDensity:2,boundaryPermeability:4,
    temporalDrift:0,temporalFluctuation:0,timelineDivergence:0,temporalSynchronisation:100,temporalRecoveryRate:recovery, clockRate:1,
    dimensionalFrequency:f,baseFrequency:f,frequencyResonance:0,interdimensionalInterference:0,proximityIndex:0,instabilityPropagation:0,
    structuralCoherence:98,selfHealingCapacity:healing,stressTolerance:tolerance,cumulativeDamage:0,stabilityTrend:0,
    categories:{energy:100,spatial:100,boundary:96,temporal:100,interdimensional:100,structural:98},stability:98.8,
    energyHistory:[e],clockHistory:[1],stabilityHistory:[],events:{surge:0,drain:0,expansion:0}
  });});
}
// Metadata drives the inspector. Exactly 30 factors, six groups.
export const FACTORS = [
  { label:'Energy', key:'energy', items:[
    ['energyDensity','Energy density','EU','Stored synthetic energy concentration.'],
    ['energyFluctuation','Energy fluctuation','EU','Standard deviation of recent energy samples.'],
    ['energyImbalance','Energy imbalance','EU/s','Net generation minus dissipation and exchange.'],
    ['entropy','Entropy index','%','Disorder accumulates under internal and external disturbances.'],
    ['energyLeakage','Energy leakage','EU/s','Gross outward transfer to other universes.']
  ]},
  { label:'Spatial & gravitational',key:'spatial',items:[
    ['position','Spatial position','DU','X, Y, Z coordinates in the simulated spatial field.'],
    ['velocity','Drift velocity','DU/s','Current movement vector.'],
    ['acceleration','Drift acceleration','DU/s²','Change in velocity due to modelled forces.'],
    ['gravitationalDistortion','Gravitational distortion','%','Normalised magnitude of nearby-universe attraction.'],
    ['expansionRate','Expansion rate','DU/s','Signed change in the radius of the circle.']
  ]},
  {label:'Dimensional boundary',key:'boundary',items:[
    ['boundaryIntegrity','Boundary integrity','%','Remaining strength of the simulated boundary.'],
    ['boundaryThickness','Boundary thickness','DU','Barrier thickness proportional to integrity.'],
    ['boundaryStress','Boundary stress','%','Pressure from energy, expansion and interference.'],
    ['riftDensity','Rift density','%','Simulated cracks accumulate under stress.'],
    ['boundaryPermeability','Boundary permeability','%','Weak barriers permit increasing energy transfer.']
  ]},
  {label:'Temporal',key:'temporal',items:[
    ['temporalDrift','Temporal drift','s','Offset between local and reference clock.'],
    ['temporalFluctuation','Temporal fluctuation','%','Recent variation in simulated clock rate.'],
    ['timelineDivergence','Timeline divergence','%','Departure from baseline energy and time evolution.'],
    ['temporalSynchronisation','Temporal synchronisation','%','Similarity to nearby universes’ clock offsets.'],
    ['temporalRecoveryRate','Temporal recovery rate','1/s','Profile-specific relaxation coefficient.']
  ]},
  {label:'Interdimensional',key:'interdimensional',items:[
    ['dimensionalFrequency','Dimensional frequency','FU','Synthetic oscillation frequency of this universe.'],
    ['frequencyResonance','Frequency resonance','%','Strongest nearby frequency similarity.'],
    ['interdimensionalInterference','Interdimensional interference','%','Aggregate incoming interference.'],
    ['proximityIndex','Proximity index','%','Closeness to the nearest other circle’s edge.'],
    ['instabilityPropagation','Instability propagation','%','Incoming disturbance from already unstable neighbours.']
  ]},
  {label:'Resilience & structural',key:'structural',items:[
    ['structuralCoherence','Structural coherence','%','Remaining structural consistency.'],
    ['selfHealingCapacity','Self-healing capacity','%','Profile-specific recovery efficiency.'],
    ['stressTolerance','Stress tolerance','%','Stress level above which permanent damage accumulates.'],
    ['cumulativeDamage','Cumulative damage','%','Integrated exposure above tolerance, plus irreversible rift damage.'],
    ['stabilityTrend','Stability trend','pts/s','Recent slope of the overall stability score.']
  ]}
];

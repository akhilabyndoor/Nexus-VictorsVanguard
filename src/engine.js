import { createUniverses, worldForCount, seededRandom, clamp, DT, WORLD, HISTORY_LIMIT, std, norm, add,scale,vec } from './model.js';
import { interactions, motionAcceleration } from './physics.js';
import { assess } from './stability.js';
const record=(arr,x,max=40)=>[...arr,x].slice(-max);
export const EVENTS=[
  ['surge','Energy surge','Adds a sustained 12 EU/s source for 12 seconds.'],
  ['drain','Energy drain','Adds a sustained 9 EU/s sink for 12 seconds.'],
  ['rift','Dimensional rift','Instant boundary damage and increased crack density.'],
  ['temporal','Temporal shock','Adds 6 seconds of local clock drift.'],
  ['impulse','Spatial disturbance','Applies a velocity impulse.'],
  ['resonance','Resonance shift','Aligns the frequency with the nearest universe.'],
  ['expansion','Expansion shock','Forces radius growth for 10 seconds.'],
  ['recover','Recovery pulse','Restores some boundary integrity and reduces disorder.']
];
export class Engine {
  constructor(seed=42,count=6,spatial3D=false){this.count=count;this.spatial3D=spatial3D;this.reset(seed,count);}
  reset(seed=this.seed,count=this.count){
    this.count=Math.max(6,Math.min(180,Math.floor(Number(count)||6)));this.world=worldForCount(this.count,this.spatial3D);
    this.seed=seed;this.random=seededRandom(seed+83);this.time=0;this.universes=createUniverses(seed,this.count,this.world,this.spatial3D);this.events=[];this.doomsdayActive=false;
    if(this.spatial3D) this.universes.forEach((u,i)=>{u.motionAnchor={...u.position};u.motionPhase=i*2.399963;});
    const {rows,links}=interactions(this.universes); this.links=links;
    this.universes=this.universes.map((u,i)=>{
      const r=rows[i];const v={...u,frequencyResonance:r.resonance,proximityIndex:r.proximity,interdimensionalInterference:r.influence,instabilityPropagation:r.propagation,gravitationalDistortion:r.distortion};
      return {...v,...assess(v)};
    });
    for(const u of this.universes) u.stabilityHistory=[{time:0,value:u.stability}];
  }
  launchDoomsday(){
    this.doomsdayActive=true;
    for(const u of this.universes){
      u.motionAnchor=null;
      u.incursionTarget=vec(0,0,0);
    }
    this.events.unshift({time:this.time,id:'ALL',label:'Doomsday Incursion'});
  }
  inject(id,type){
    const u=this.universes.find(x=>x.id===id); if(!u || !EVENTS.some(e=>e[0]===type)) return false;
    switch(type){
      case 'surge':u.events.surge=12;break;
      case 'drain':u.events.drain=12;break;
      case 'rift':u.boundaryIntegrity=clamp(u.boundaryIntegrity-48);u.riftDensity=clamp(u.riftDensity+35);u.cumulativeDamage=clamp(u.cumulativeDamage+10);break;
      case 'temporal':u.temporalDrift+=6;break;
      case 'impulse':u.velocity=add(u.velocity,vec(3.6,1.8,this.spatial3D?2.4:0));break;
      case 'resonance':{
        const other=this.universes.filter(x=>x!==u).sort((a,b)=>norm(vec(a.position.x-u.position.x,a.position.y-u.position.y,a.position.z-u.position.z))-norm(vec(b.position.x-u.position.x,b.position.y-u.position.y,b.position.z-u.position.z)))[0];
        if(other) u.dimensionalFrequency=other.dimensionalFrequency;break;
      }
      case 'expansion':u.events.expansion=10;break;
      case 'recover':u.boundaryIntegrity=clamp(u.boundaryIntegrity+18);u.entropy=clamp(u.entropy-14);u.riftDensity=clamp(u.riftDensity-12);break;
    }
    u.boundaryThickness=u.boundaryIntegrity*.1;
    u.boundaryPermeability=clamp(100-u.boundaryIntegrity+.2*u.riftDensity);
    Object.assign(u,assess(u));
    this.events.unshift({time:this.time,id,label:EVENTS.find(e=>e[0]===type)[1]});
    this.events=this.events.slice(0,80);
    return true;
  }
  step() {
    const dt=DT, {rows,links}=interactions(this.universes);
    this.time+=dt;
    this.universes=this.universes.map((old,i)=>{
      const q=rows[i], u={...old,events:{...old.events}};
      const noise=(this.random()-.5)*.6;
      const source=(u.events.surge>0?12:0)-(u.events.drain>0?9:0);
      const baseFlow=.45*(u.baseEnergy-u.energyDensity); // equilibrium restoring energy flow
      const imbalance=baseFlow+source+noise+q.incoming-q.leakage;
      u.energyDensity=clamp(u.energyDensity+imbalance*dt,0,180);
      u.energyImbalance=imbalance;u.energyLeakage=q.leakage;
      u.energyHistory=record(u.energyHistory,u.energyDensity);
      u.energyFluctuation=std(u.energyHistory);
      u.frequencyResonance=q.resonance;u.interdimensionalInterference=q.influence;u.proximityIndex=q.proximity;u.instabilityPropagation=q.propagation;
      u.gravitationalDistortion=q.distortion;
      u.acceleration=motionAcceleration(old,q.acceleration,this.time-dt);
      u.velocity=add(old.velocity,scale(u.acceleration,dt));
      u.position=add(old.position,scale(u.velocity,dt));
      const energyDeviation=Math.abs(u.energyDensity/u.baseEnergy-1)*100;
      u.expansionRate=clamp(.018*(u.energyDensity-u.baseEnergy)-.11*(u.radius-u.baseRadius)+(u.events.expansion>0?1.35:0),-2,2);
      const nextRadius=clamp(u.radius+u.expansionRate*dt,6,26);u.expansionRate=(nextRadius-u.radius)/dt;u.radius=nextRadius;
      // Reflect smoothly against the 3D spherical galaxy shell (or 2D viewport rectangle in legacy mode).
      if(this.spatial3D && this.world.spherical){
        const maxR=(this.world.radius||this.world.width/2)-u.radius;
        const dist=norm(u.position);
        if(dist>maxR && dist>1e-6){
          const nx=u.position.x/dist,ny=u.position.y/dist,nz=u.position.z/dist;
          u.position=vec(nx*maxR,ny*maxR,nz*maxR);
          const vn=u.velocity.x*nx+u.velocity.y*ny+u.velocity.z*nz;
          if(vn>0) u.velocity=vec(u.velocity.x-1.7*vn*nx,u.velocity.y-1.7*vn*ny,u.velocity.z-1.7*vn*nz);
        }
      }else{
        for(const [axis,size] of [['x',this.world.width],['y',this.world.height],...(this.spatial3D?[['z',this.world.depth]]:[])]){
          const lim=size/2-u.radius;
          if(Math.abs(u.position[axis])>lim){
            u.position[axis]=Math.sign(u.position[axis])*lim;u.velocity[axis]*=-.7;
          }
        }
      }
      u.entropy=clamp(u.entropy+dt*(.052*energyDeviation+.07*q.influence+.06*Math.abs(imbalance)-.14*u.selfHealingCapacity*u.entropy));
      u.boundaryStress=clamp(.70*energyDeviation+1.3*q.influence+q.propagation*.70+10*Math.abs(u.expansionRate)+u.entropy*.18);
      const excess=Math.max(0,u.boundaryStress-u.stressTolerance);
      u.boundaryIntegrity=clamp(old.boundaryIntegrity+dt*(.070*u.selfHealingCapacity*(100-old.boundaryIntegrity)-.11*excess-.028*q.influence));
      u.boundaryThickness=.1*u.boundaryIntegrity;
      u.riftDensity=clamp(old.riftDensity+dt*(.09*excess-.17*u.selfHealingCapacity*old.riftDensity));
      u.boundaryPermeability=clamp(100-u.boundaryIntegrity+.2*u.riftDensity);
      const timeDisturbance=.0018*energyDeviation+.003*q.influence+(this.random()-.5)*(u.profile==='Temporal sensitivity'?.04:.012);
      u.clockRate=1+timeDisturbance-u.temporalRecoveryRate*old.temporalDrift;
      // Clock rate is bounded and local time offset evolves continuously.
      u.clockRate=clamp(u.clockRate,.1,2.5);
      u.temporalDrift=clamp(old.temporalDrift+(u.clockRate-1)*dt,-30,30);
      u.clockHistory=record(u.clockHistory,u.clockRate);
      u.temporalFluctuation=clamp(std(u.clockHistory)*100);
      u.timelineDivergence=clamp(5*Math.abs(u.temporalDrift)+.4*energyDeviation);
      u.temporalSynchronisation=clamp(100-9*q.clockSum/Math.max(q.clockWeight,.00001));
      u.dimensionalFrequency=clamp(old.dimensionalFrequency+dt*(.012*(u.baseFrequency-old.dimensionalFrequency)+.0001*(u.energyDensity-u.baseEnergy)),.5,2);
      u.cumulativeDamage=clamp(old.cumulativeDamage+dt*.025*excess);
      u.structuralCoherence=clamp(old.structuralCoherence+dt*(.08*u.selfHealingCapacity*(100-u.cumulativeDamage-old.structuralCoherence)-.032*excess-.012*u.entropy));
      for(const k of Object.keys(u.events)) u.events[k]=Math.max(0,u.events[k]-dt);
      Object.assign(u,assess(u));
      u.stabilityHistory=record(old.stabilityHistory,{time:this.time,value:u.stability},HISTORY_LIMIT);
      const start=u.stabilityHistory[Math.max(0,u.stabilityHistory.length-21)];
      u.stabilityTrend=(u.stability-start.value)/Math.max(dt,this.time-start.time);
      return u;
    });
    // Link geometry is recomputed for display after state updates.
    this.links=interactions(this.universes).links;
    return this.universes;
  }
}

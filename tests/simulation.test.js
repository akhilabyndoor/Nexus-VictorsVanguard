import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine, EVENTS } from '../src/engine.js';
import { FACTORS, norm } from '../src/model.js';
import { interactions } from '../src/physics.js';
import { assess, WEIGHTS } from '../src/stability.js';
test('exactly 30 distinct factors across six categories',()=>{
  const keys=FACTORS.flatMap(g=>g.items.map(i=>i[0]));
  assert.equal(FACTORS.length,6); assert.equal(new Set(keys).size,30);
  assert.ok(FACTORS.every(g=>g.items.length===5));
  const u=new Engine().universes[0];for(const k of keys)assert.ok(k in u,k);
});
test('same seed and events yield identical results; reset restores state',()=>{
  const a=new Engine(11),b=new Engine(11),original=structuredClone(a.universes);
  for(const e of [a,b]){e.inject('U-01','surge');for(let i=0;i<100;i++)e.step();}
  assert.deepEqual(a.universes,b.universes);a.reset();assert.deepEqual(a.universes,original);
});
test('pairwise energy transfer balances across universes',()=>{
  const e=new Engine();e.inject('U-01','rift');const {rows}=interactions(e.universes);
  assert.ok(Math.abs(rows.reduce((acc,r)=>acc+r.leakage-r.incoming,0))<1e-10);
});
test('normal conditions remain stable over 60 seconds',()=>{
  const e=new Engine();for(let i=0;i<240;i++)e.step();
  assert.ok(e.universes.every(u=>u.stability>=80));
});
test('energy surge changes density, fluctuation, entropy and stress',()=>{
  const a=new Engine(),b=new Engine();a.inject('U-01','surge');
  for(let i=0;i<32;i++){a.step();b.step();}
  for(const k of ['energyDensity','energyFluctuation','entropy','boundaryStress'])assert.ok(a.universes[0][k]>b.universes[0][k],k);
});
test('rift reduces integrity and propagates into neighbour interference',()=>{
  const a=new Engine(),b=new Engine();a.inject('U-01','rift');a.inject('U-01','rift');
  a.step();b.step();
  assert.ok(a.universes[0].boundaryIntegrity<20);
  assert.ok(a.universes[0].stability<=39);
  assert.ok(a.universes[1].interdimensionalInterference>b.universes[1].interdimensionalInterference);
  assert.ok(a.universes[1].instabilityPropagation>b.universes[1].instabilityPropagation);
});
test('time shock gradually recovers',()=>{
  const e=new Engine();e.inject('U-04','temporal');assert.equal(e.universes[3].temporalDrift,6);
  for(let i=0;i<320;i++)e.step();
  assert.ok(Math.abs(e.universes[3].temporalDrift)<1);
});
test('expansion and impulse affect geometry',()=>{
  const e=new Engine(),a=e.universes[0],r=a.radius,p=structuredClone(a.position);
  e.inject('U-01','expansion');e.inject('U-01','impulse');for(let i=0;i<20;i++)e.step();
  assert.ok(e.universes[0].radius>r);assert.ok(norm({x:e.universes[0].position.x-p.x,y:e.universes[0].position.y-p.y,z:0})>2);
});
test('all events, long simulation: finite and bounded factor scores',()=>{
  const e=new Engine();
  for(const [id] of EVENTS){e.inject('U-02',id);e.step();}
  for(let i=0;i<1800;i++)e.step();
  for(const u of e.universes){
    for(const [key] of FACTORS.flatMap(g=>g.items)){
      if(typeof u[key]==='object')assert.ok(Object.values(u[key]).every(Number.isFinite),key);else assert.ok(Number.isFinite(u[key]),key);
    }
    assert.ok(u.stability>=0&&u.stability<=100);
    assert.ok(u.position.z===0&&u.radius>=6&&u.radius<=26);
    assert.ok(Object.values(u.categories).every(x=>x>=0&&x<=100));
  }
  assert.ok(Math.abs(Object.values(WEIGHTS).reduce((a,b)=>a+b,0)-1)<1e-10);
});

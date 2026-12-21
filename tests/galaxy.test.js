import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../src/engine.js';
import { FACTORS, WORLD } from '../src/model.js';
import { interactions } from '../src/physics.js';
test('default Engine remains the original six-universe contract',()=>{
  const e=new Engine(42);assert.equal(e.universes.length,6);assert.deepEqual(e.world,WORLD);assert.equal(e.universes[0].name,'Astra');assert.equal(e.universes[0].position.x,-66);
});
test('expanded galaxies have unique IDs, 30 factors, deterministic data and clear initial placement',()=>{
  for(const count of [30,60,90]){
    const a=new Engine(42,count),b=new Engine(42,count);
    assert.deepEqual(a.universes,b.universes);assert.equal(a.universes.length,count);
    assert.equal(new Set(a.universes.map(u=>u.id)).size,count);
    assert.equal(a.links.length,count*(count-1)/2);
    assert.ok(a.links.every(l=>l.gap>0));
    for(const u of a.universes)for(const g of FACTORS)for(const [key] of g.items)assert.ok(key in u,key);
    assert.ok(new Set(a.universes.map(u=>u.profile)).size>6);
  }
});
test('expanded engine supports disturbances, original equations, histories and reset',()=>{
  const e=new Engine(42,60),u=e.universes[59],before=u.boundaryIntegrity;
  assert.equal(e.inject(u.id,'rift'),true);
  assert.ok(e.universes[59].boundaryIntegrity<before);
  for(let i=0;i<120;i++)e.step();
  for(const u of e.universes){
    assert.ok(u.stability>=0&&u.stability<=100);
    assert.ok(Math.abs(u.position.x)<=e.world.width/2-u.radius+1e-6);
    assert.ok(Math.abs(u.position.y)<=e.world.height/2-u.radius+1e-6);
    assert.ok(u.stabilityHistory.length>1);
    for(const g of FACTORS)for(const [key] of g.items){const v=u[key];assert.ok(typeof v==='object'?Object.values(v).every(Number.isFinite):Number.isFinite(v),key);}
  }
  const {rows}=interactions(e.universes);assert.ok(Math.abs(rows.reduce((s,r)=>s+r.leakage-r.incoming,0))<1e-9);
  e.reset(42,30);assert.equal(e.universes.length,30);assert.equal(e.time,0);
});
test('3D mode has depth, clear top projection at spawn, and depth-aware moving positions',()=>{
  for(const count of [6,30,60,90]){
    const e=new Engine(42,count,true);
    assert.ok(new Set(e.universes.map(u=>u.position.z)).size===count);
    for(let i=0;i<count;i++)for(let j=i+1;j<count;j++){const a=e.universes[i],b=e.universes[j];assert.ok(Math.hypot(a.position.x-b.position.x,a.position.y-b.position.y)>a.radius+b.radius);}
    const first=e.universes[0].position.z;
    for(let i=0;i<5;i++)e.step();
    assert.notEqual(e.universes[0].position.z,first);
    assert.ok(e.universes.every(u=>Math.abs(u.position.z)<=e.world.depth/2-u.radius+1e-6));
  }
});

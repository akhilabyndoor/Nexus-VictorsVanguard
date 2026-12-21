import test from 'node:test';
import assert from 'node:assert/strict';
import {Engine} from '../src/engine.js';
import {FACTORS} from '../src/model.js';
test('180-world population retains all factors, distinct identities and safe trajectories',()=>{
  const e = new Engine(42,180,true);
  assert.equal(e.count,180);
  assert.equal(e.links.length,16110);
  assert.equal(new Set(e.universes.map(u=>u.id)).size,180);
  assert.equal(new Set(e.universes.map(u=>u.name)).size,180);
  for(const u of e.universes) for(const grp of FACTORS) for(const [key] of grp.items) assert.ok(key in u);
  for(let i=0;i<240;i++){e.step();assert.ok(e.links.every(l=>l.gap>0));}
  e.launchDoomsday();
  for(let i=0;i<180;i++) e.step();
  assert.equal(e.links.filter(l=>l.gap<=0).length,16110);
  e.reset();
  assert.equal(e.doomsdayActive,false);
  assert.ok(e.links.every(l=>l.gap>0));
});
test('large-galaxy forecast worker executes all 16,110 pair evaluations', async()=>{
  const e = new Engine(42,180,true);
  let output;
  globalThis.self={postMessage:r=>{output=r}};
  try {
    await import('../src/forecast-worker.js');
    self.onmessage({data:{universes:e.universes,time:e.time,options:{world:e.world,spatial3D:true,horizonSeconds:12}}});
    assert.ok(!output.error,output.error);
    assert.equal(output.evaluatedPairs,16110);
    assert.equal(Object.keys(output.universeRisk).length,180);
    assert.equal(output.predictedCollisions,0);
    assert.equal(output.pairPredictions.length,8);
  } finally {delete globalThis.self;}
});

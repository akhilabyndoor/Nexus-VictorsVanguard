import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../src/engine.js';
import { predictCollisions } from '../src/collision.js';
import { processMultiverseTelemetry, triggerZeroHourScenario, resetTelemetryAdaptation } from '../src/telemetry.js';

test('ordinary 3D galaxy moves without contact for 120 simulated seconds', () => {
  for (const count of [6,18,30,60,90]) {
    const e = new Engine(42,count,true);
    const p = {...e.universes[0].position};
    for(let i=0;i<480;i++){
      e.step();
      assert.ok(e.links.every(l=>l.gap>0), `overlap for ${count} worlds at ${e.time}s`);
    }
    assert.notDeepEqual(e.universes[0].position,p);
    assert.equal(e.doomsdayActive,false);
  }
});
test('explicit Doomsday converges all worlds and reset restores normal movement', () => {
  const e=new Engine(42,18,true);
  const opts={world:e.world,spatial3D:true,horizonSeconds:30};
  assert.ok(predictCollisions(e.universes,e.time,opts).every(p=>!p.willCollide));
  e.launchDoomsday();
  assert.equal(e.doomsdayActive,true);
  assert.ok(predictCollisions(e.universes,e.time,opts).every(p=>p.willCollide));
  for(let i=0;i<160;i++) e.step();
  assert.ok(e.links.every(l=>l.gap<=0));
  e.reset();
  assert.equal(e.doomsdayActive,false);
  assert.ok(e.links.every(l=>l.gap>0));
  assert.ok(e.universes.every(u=>u.motionAnchor && !u.incursionTarget));
});
test('Full Zero Hour has a useful raw vs adapted comparison at an arbitrary launch time', () => {
  resetTelemetryAdaptation();
  const e=new Engine(42,18,true);
  for(let i=0;i<40;i++){ e.step(); processMultiverseTelemetry(e.universes,e.time); }
  triggerZeroHourScenario(e,'full_zero_hour');
  const {comparison:c}=processMultiverseTelemetry(e.universes,e.time);
  assert.ok(c.before.falseAlarms>=1);
  assert.ok(c.before.missedThreats>=1);
  assert.equal(c.after.falseAlarms,0);
  assert.equal(c.after.missedThreats,0);
  assert.ok(c.after.uncertainQuarantines>=1);
  assert.ok(c.after.usiMae<c.before.usiMae);
});

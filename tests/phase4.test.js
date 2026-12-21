import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../src/engine.js';
import {
    predictCollisions,
    generateCollisionAlerts,
    planPreventionActions,
    assessCollisionAndPrevention,
    resetCollisionPrevention
} from '../src/collision.js';

test('Phase 4: predictCollisions evaluates all 15 pairs over 30s horizon without mutating universes', () => {
    resetCollisionPrevention();
    const engine = new Engine(42);
    for (let i = 0; i < 12; i++) engine.step();

    const before = structuredClone(engine.universes);
    const pairs = predictCollisions(engine.universes, engine.time, { horizonSeconds: 30 });

    assert.deepEqual(engine.universes, before, 'predictCollisions must never mutate universe objects');
    assert.equal(pairs.length, 15, '6 universes should yield 15 distinct pairs');
    assert.doesNotThrow(() => JSON.stringify(pairs));

    for (const p of pairs) {
        assert.ok(p.riskScore >= 0 && p.riskScore <= 100);
        assert.ok(['Minimal', 'Low', 'Moderate', 'High', 'Critical'].includes(p.riskLevel));
        assert.ok(p.minPredictedGap <= p.currentGap + 1e-6);
    }
});

test('Phase 4: accurately predicts imminent collision when two universes are driven onto a collision course', () => {
    resetCollisionPrevention();
    const engine = new Engine(42);

    // Aim U-01 (-66, -34) and U-02 (-13, -36) directly toward each other with expansion shocks
    const u1 = engine.universes[0];
    const u2 = engine.universes[1];
    u1.velocity = { x: 2.2, y: 0, z: 0 };
    u2.velocity = { x: -2.2, y: 0, z: 0 };
    engine.inject('U-01', 'expansion');
    engine.inject('U-02', 'expansion');

    const report = assessCollisionAndPrevention(engine.universes, engine.time, { horizonSeconds: 30 });
    const u1u2 = report.pairPredictions.find(p => p.pairId === 'U-01-U-02');

    assert.equal(u1u2.willCollide, true, 'Lookahead must predict U-01 and U-02 collision');
    assert.ok(u1u2.timeToCollision !== null && u1u2.timeToCollision < 15);
    assert.ok(u1u2.riskScore >= 75);
    assert.ok(report.alerts.some(a => a.pairId === 'U-01-U-02'));
    assert.ok(report.preventionPlan.some(p => p.universeId === 'U-01' || p.universeId === 'U-02'));
});

test('Phase 4: Stark Auto-Shield autonomous prevention actively improves stability and mitigates incursion damage', () => {
    resetCollisionPrevention();
    const unshielded = new Engine(42);
    const shielded = new Engine(42);

    // Trigger compound crisis: double rift + surge + expansion on U-05 (Nova, fragile boundary)
    for (const eng of [unshielded, shielded]) {
        eng.inject('U-05', 'rift');
        eng.inject('U-05', 'rift');
        eng.inject('U-05', 'surge');
        eng.inject('U-05', 'expansion');
    }

    let totalInterventions = 0;
    for (let step = 0; step < 60; step++) {
        unshielded.step();
        shielded.step();
        const rep = assessCollisionAndPrevention(shielded.universes, shielded.time, {
            autoPrevent: true,
            engine: shielded
        });
        totalInterventions += rep.executedActions.length;
    }

    const novaUnshielded = unshielded.universes.find(u => u.id === 'U-05');
    const novaShielded = shielded.universes.find(u => u.id === 'U-05');

    assert.ok(totalInterventions > 0, 'Auto-Shield should execute preventive interventions');
    assert.ok(
        novaShielded.boundaryIntegrity > novaUnshielded.boundaryIntegrity + 25,
        `Expected shielded integrity (${novaShielded.boundaryIntegrity}) >> unshielded (${novaUnshielded.boundaryIntegrity})`
    );
    assert.ok(
        novaShielded.stability > novaUnshielded.stability + 20,
        `Expected shielded USI (${novaShielded.stability}) >> unshielded (${novaUnshielded.stability})`
    );
    assert.ok(
        novaShielded.radius < novaUnshielded.radius,
        'Geometric radius contraction via drain should shrink swollen radius'
    );
});

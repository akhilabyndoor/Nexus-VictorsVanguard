import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../src/engine.js';
import {
    triggerZeroHourScenario,
    processMultiverseTelemetry,
    resetTelemetryAdaptation
} from '../src/telemetry.js';
import { assessCollisionAndPrevention, resetCollisionPrevention } from '../src/collision.js';

test('Zero Hour (Phantom Collapse): rejects false alarms on a healthy universe when primary sensor is corrupted', () => {
    resetTelemetryAdaptation();
    const engine = new Engine(42, 6, true);
    for (let i = 0; i < 8; i++) engine.step();

    triggerZeroHourScenario(engine, 'phantom_collapse');
    const result = processMultiverseTelemetry(engine.universes, engine.time);

    assert.ok(result.comparison.before.falseAlarms >= 1, 'Raw naive feed must suffer a false alarm');
    assert.equal(result.comparison.after.falseAlarms, 0, 'Adapted fusion must block the false alarm');
    assert.ok(result.comparison.after.usiMae < 3, `Expected fused MAE < 3, got ${result.comparison.after.usiMae}`);
    assert.ok(result.comparison.before.usiMae > 8, `Expected raw MAE > 8, got ${result.comparison.before.usiMae}`);
});

test('Zero Hour (Masked Incursion): uncovers hidden collision & rift crisis that raw primary feed misses', () => {
    resetTelemetryAdaptation();
    resetCollisionPrevention();
    const engine = new Engine(42, 6, true);
    for (let i = 0; i < 6; i++) engine.step();

    triggerZeroHourScenario(engine, 'masked_incursion');
    engine.step();
    const result = processMultiverseTelemetry(engine.universes, engine.time);

    assert.ok(result.comparison.before.missedThreats >= 1, 'Raw spoofed feed misses the masked crisis');
    assert.equal(result.comparison.after.missedThreats, 0, 'Adapted fusion uncovers the genuine crisis');

    // Verify Phase 4 collision prediction catches the threat on fused telemetry vs missing/underestimating on raw
    const rawCol = assessCollisionAndPrevention(result.rawUniverses, engine.time, {
        world: engine.world,
        spatial3D: true
    });
    const fusedCol = assessCollisionAndPrevention(result.fusedUniverses, engine.time, {
        world: engine.world,
        spatial3D: true
    });
    assert.ok(
        fusedCol.highestRiskScore > rawCol.highestRiskScore + 20,
        `Adapted Phase 4 risk (${fusedCol.highestRiskScore}) should exceed masked raw risk (${rawCol.highestRiskScore})`
    );
});

test('Zero Hour (3-Sensor Storm): quantifies uncertainty and quarantines reckless interventions when data is insufficient', () => {
    resetTelemetryAdaptation();
    resetCollisionPrevention();
    const engine = new Engine(42, 6, true);
    for (let i = 0; i < 6; i++) engine.step();

    const info = triggerZeroHourScenario(engine, 'sensor_storm');
    const targetId = info.targets[0];
    // Step to peak wave amplitude so all 3 sensors diverge strongly
    engine.time = 0.45;
    const result = processMultiverseTelemetry(engine.universes, engine.time);
    const stormReport = result.reports.find(r => r.universeId === targetId);

    assert.equal(stormReport.integrityStatus, 'Insufficient Data (Uncertain)');
    assert.ok(stormReport.confidence < 55, `Expected low confidence under 3-sensor storm, got ${stormReport.confidence}`);
    assert.ok(stormReport.uncertaintyBand >= 8.5, `Expected wide uncertainty band, got ${stormReport.uncertaintyBand}`);

    // Verify Phase 4 emits an explicit uncertainty alert and holds automated interventions on the uncertain target
    const uncertainIds = new Set([targetId]);
    const colRep = assessCollisionAndPrevention(result.fusedUniverses, engine.time, {
        world: engine.world,
        spatial3D: true,
        uncertainIds,
        autoPrevent: true,
        engine
    });
    assert.ok(colRep.alerts.some(a => a.id === `TELEMETRY_UNCERTAIN_${targetId}`));
    assert.ok(!colRep.executedActions.some(a => a.universeId === targetId));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../src/engine.js';
import { FACTORS } from '../src/model.js';
import {
    extractFactors,
    analyseCategories,
    analyseTrend,
    monitorUniverse,
    monitorAll
} from '../src/monitoring.js';
import {
    extractFeatures,
    collectData,
    detectAnomaly,
    detectAll,
    resetAnomalyDetector,
    evaluateAnomalyDetector
} from '../src/anomaly.js';

test('Phase 2: monitorAll preserves contract, monitors all 30 factors, and never mutates universes', () => {
    const engine = new Engine(42);
    for (let i = 0; i < 20; i++) engine.step();

    const snapshotBefore = structuredClone(engine.universes);
    const results = monitorAll(engine.universes, engine.time);

    assert.deepEqual(engine.universes, snapshotBefore, 'monitorAll must not mutate universe objects');
    assert.equal(results.length, 6);

    const factorKeys = FACTORS.flatMap(g => g.items.map(i => i[0]));
    for (const r of results) {
        for (const requiredKey of [
            'universeId', 'universeName', 'time', 'stability', 'health',
            'factors', 'categoryAnalysis', 'weakestCategory', 'trend',
            'criticalFactors', 'rootCauses', 'warnings', 'recommendations', 'explanation'
        ]) {
            assert.ok(requiredKey in r, `Missing key ${requiredKey}`);
        }
        assert.equal(Object.keys(r.factors).length, 30);
        for (const fk of factorKeys) {
            assert.ok(fk in r.factors, `Missing factor ${fk}`);
        }
        // JSON serialisability check
        assert.doesNotThrow(() => JSON.stringify(r));
    }
});

test('Phase 2: identifies root causes, critical factors, override caps, warnings, and recommendations under disturbances', () => {
    const engine = new Engine(42);
    // Double rift triggers <20% boundaryIntegrity hard cap (USI <= 39)
    engine.inject('U-05', 'rift');
    engine.inject('U-05', 'rift');
    // Surge on U-01 triggers energy disequilibrium
    engine.inject('U-01', 'surge');
    // Temporal shock on U-04 triggers temporal desynchronisation
    engine.inject('U-04', 'temporal');

    for (let i = 0; i < 16; i++) engine.step();

    const reports = monitorAll(engine.universes, engine.time);
    const nova = reports.find(r => r.universeId === 'U-05');
    const astra = reports.find(r => r.universeId === 'U-01');
    const lyra = reports.find(r => r.universeId === 'U-04');

    // Nova boundary override check
    assert.ok(nova.overrides.overrideTriggered);
    assert.ok(nova.criticalFactors.some(f => f.factor === 'boundaryIntegrity'));
    assert.ok(nova.rootCauses.some(c => c.id === 'BOUNDARY_RIFT_DEGRADATION'));
    assert.ok(nova.recommendations.some(rec => rec.suggestedIntervention === 'recover'));
    assert.ok(nova.warnings.length > 0);

    // Astra surge check
    assert.ok(astra.rootCauses.some(c => c.id === 'ENERGY_SURGE_DISEQUILIBRIUM'));
    assert.ok(astra.criticalFactors.some(f => f.factor === 'energyDensity' || f.factor === 'boundaryStress'));

    // Lyra temporal shock check
    assert.ok(lyra.rootCauses.some(c => c.id === 'TEMPORAL_DESYNCHRONISATION'));
    assert.ok(lyra.criticalFactors.some(f => f.factor === 'temporalDrift'));
    assert.equal(analyseTrend(engine.universes[0]).direction, 'Deteriorating');
    assert.equal(analyseCategories(engine.universes[4]).length, 6);
    assert.equal(Object.keys(extractFactors(engine.universes[0])).length, 30);
});

test('Phase 3: detectAll preserves contract, cold-start learning, immutability, and low false positives', () => {
    resetAnomalyDetector();
    const engine = new Engine(42);

    // Step 1: learning phase (< 40 samples)
    engine.step();
    const before = structuredClone(engine.universes);
    const first = detectAll(engine.universes, engine.time);
    assert.deepEqual(engine.universes, before, 'detectAll must not mutate universe objects');
    assert.equal(first.length, 6);
    assert.equal(first[0].ready, false);
    assert.equal(first[0].severity, 'Learning');
    assert.equal(Object.keys(extractFeatures(engine.universes[0])).length, 31); // 30 factors with position -> positionX, positionY

    // Complete warmup (total 60 steps normal motion)
    let normalFalsePositives = 0;
    for (let i = 1; i < 60; i++) {
        engine.step();
        const res = detectAll(engine.universes, engine.time);
        if (i >= 40) {
            for (const r of res) {
                assert.equal(r.ready, true);
                if (r.anomalyDetected) normalFalsePositives++;
                assert.doesNotThrow(() => JSON.stringify(r));
            }
        }
    }
    // Normal orbital movement should produce near-zero false positives
    assert.ok(normalFalsePositives <= 3, `Expected minimal false positives during normal motion, got ${normalFalsePositives}`);

    // Inject surge on U-01 and verify early warning anomaly detection before USI drops below 80
    engine.inject('U-01', 'surge');
    engine.step();
    const postSurge = detectAll(engine.universes, engine.time);
    const astraAnomaly = postSurge.find(r => r.universeId === 'U-01');
    assert.equal(astraAnomaly.anomalyDetected, true);
    assert.ok(astraAnomaly.anomalyScore > 25);
    assert.ok(astraAnomaly.anomalousFactors.length > 0);
    assert.equal(astraAnomaly.earlyWarning, true, 'Should raise early warning while USI is still >= 80');

    // Reset clears history back to learning mode
    resetAnomalyDetector();
    const afterReset = detectAnomaly(engine.universes[0], engine.time);
    assert.equal(afterReset.ready, false);
    collectData(engine.universes[0], engine.time);
});

test('Phase 3: synthetic scenario evaluation achieves strong precision, recall, F1, and quick detection', () => {
    const report = evaluateAnomalyDetector({ seeds: [42, 77] });
    assert.ok(report.metrics.precision >= 0.80, `Precision too low: ${report.metrics.precision}`);
    assert.ok(report.metrics.recall >= 0.70, `Recall too low: ${report.metrics.recall}`);
    assert.ok(report.metrics.f1Score >= 0.75, `F1-score too low: ${report.metrics.f1Score}`);
    assert.ok(report.metrics.falsePositiveRate <= 0.05, `FPR too high: ${report.metrics.falsePositiveRate}`);
    assert.ok(report.metrics.meanDetectionDelaySeconds <= 1.0, `Detection delay too slow: ${report.metrics.meanDetectionDelaySeconds}s`);
});

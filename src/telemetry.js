// NEXUS — ROUND 3 DOOM PROTOCOL (PROJECT ZERO HOUR)
// Problem Statement 01 / Stark Protocol: Conflicting & Corrupted Telemetry
// File: src/telemetry.js

/*
ZERO HOUR ADAPTATION ARCHITECTURE:

1. Multi-Source Sensor Triplet Simulation:
   Generates 3 independent monitoring feeds per universe:
   - STARK-SAT (Primary quantum array — vulnerable to targeted spoofing/masking)
   - STRANGE-SANCTUM (Astral/temporal resonance beacon)
   - DEEP-PROBE (Gravimetric & boundary transponder)

2. Four Self-Created Crisis Modes:
   - 'phantom_collapse': Safe universe appears critically unstable on corrupted feeds (tests False Alarm rejection).
   - 'masked_incursion': Real collision & rift crisis injected into physics engine while primary feed masks it as 95% Stable (tests Missed Threat recovery).
   - 'sensor_storm': All 3 channels suffer heavy contradictory fluctuations on target worlds (tests Uncertainty Quantification when data is insufficient).
   - 'full_zero_hour': Combined multi-universe crisis (Phantom Collapse on U-01 + Masked Incursion on U-02/U-05 + Sensor Storm on U-04).

3. Adapted Reconciliation Pipeline (Zero-Hour Fusion):
   - Cross-Sensor Byzantine Consensus: Precision-weighted median & pairwise channel agreement across the 3 feeds.
   - Physics-Informed Consistency Checks: Audits readings against invariant governing laws
     (boundaryThickness === 0.1 * boundaryIntegrity, permeability law, timelineDivergence law,
     and kinematic continuity |x(t) - (x(t-1) + v*dt)|).
   - Kalman-Style Temporal Prior: Blends consensus measurement with 1-step forward physics prediction;
     when all sensors conflict severely, relies on bounded forward prediction while widening uncertainty.
   - Explicit Uncertainty Quantification: Outputs confidence (0–100%), uncertaintyBand (±USI),
     and status ('Verified' | 'Degraded — Reconstructed' | 'Insufficient Data — Uncertain').

4. Before-vs-After Live Comparator:
   Simultaneously evaluates Naive Raw Feed (Before Adaptation) vs Fused Reconstructed State (After Adaptation)
   against ground-truth threats to quantify False Alarms eliminated, Missed Threats recovered, and USI MAE reduction.
*/

import { FACTORS, DT, clamp, norm, vec, seededRandom } from './model.js';
import { assess, status } from './stability.js';

const SENSOR_NAMES = ['STARK-SAT', 'STRANGE-SANCTUM', 'DEEP-PROBE'];

// Active corruption rules keyed by universeId
const corruptions = new Map();
// Temporal Kalman-like prior state per universeId
const priors = new Map();
let rng = seededRandom(9001);

const round = (n, d = 2) => (Number.isFinite(n) ? Number(n.toFixed(d)) : 0);

function median3(a, b, c) {
    if ((a >= b && a <= c) || (a <= b && a >= c)) return a;
    if ((b >= a && b <= c) || (b <= a && b >= c)) return b;
    return c;
}

function cloneUniverseShallow(u) {
    return {
        ...u,
        position: vec(u.position.x, u.position.y, u.position.z || 0),
        velocity: vec(u.velocity.x, u.velocity.y, u.velocity.z || 0),
        acceleration: vec(u.acceleration.x, u.acceleration.y, u.acceleration.z || 0),
        categories: { ...u.categories },
        events: { ...(u.events || {}) }
    };
}

// Configure or inject a Zero Hour telemetry crisis on specific universes (and optionally real physics threats).
export function triggerZeroHourScenario(engine, scenarioType = 'full_zero_hour') {
    const us = engine.universes;
    if (!us.length) return null;

    const u1 = us[0];
    const u2 = us[1] || us[0];
    const u3 = us[Math.min(2, us.length - 1)];
    const u4 = us[Math.min(3, us.length - 1)];
    const u5 = us[Math.min(4, us.length - 1)];

    if (scenarioType === 'clear') {
        corruptions.clear();
        priors.clear();
        return { scenario: 'clear', description: 'All telemetry feeds restored to clean operation.' };
    }

    if (scenarioType === 'phantom_collapse') {
        // Safe universe U-01 gets spoofed on STARK-SAT to look like catastrophic collapse
        corruptions.set(u1.id, {
            mode: 'phantom_collapse',
            label: 'Phantom Collapse Spoof (Safe appears Critical)',
            affectedSensors: ['STARK-SAT'],
            startedAt: engine.time
        });
        return {
            scenario: 'phantom_collapse',
            targets: [u1.id],
            description: `${u1.name} (${u1.id}) is physically healthy, but primary STARK-SAT telemetry reports catastrophic rift & energy spike.`
        };
    }

    if (scenarioType === 'masked_incursion') {
        // Create a REAL physical collision & rift emergency between u2 and u5 (or u3), while masking primary telemetry!
        const partner = u5 !== u2 ? u5 : u3;
        const dir = vec(
            partner.position.x - u2.position.x,
            partner.position.y - u2.position.y,
            (partner.position.z || 0) - (u2.position.z || 0)
        );
        const d = Math.max(1, norm(dir));
        // Place partner close and on a direct closing vector if separated in large 3D sphere
        if (d > u2.radius + partner.radius + 26) {
            partner.position = vec(
                u2.position.x + (dir.x / d) * (u2.radius + partner.radius + 18),
                u2.position.y + (dir.y / d) * (u2.radius + partner.radius + 18),
                (u2.position.z || 0) + (dir.z / d) * (u2.radius + partner.radius + 18)
            );
        }
        const closeDir = vec(
            partner.position.x - u2.position.x,
            partner.position.y - u2.position.y,
            (partner.position.z || 0) - (u2.position.z || 0)
        );
        const cd = Math.max(1, norm(closeDir));
        u2.motionAnchor = null;
        partner.motionAnchor = null;
        // A deliberate position change is not a sensor discontinuity. Reinitialize only these priors.
        priors.delete(u2.id);
        priors.delete(partner.id);
        u2.velocity = vec((closeDir.x / cd) * 2.4, (closeDir.y / cd) * 2.4, (closeDir.z / cd) * 2.4);
        partner.velocity = vec((-closeDir.x / cd) * 2.4, (-closeDir.y / cd) * 2.4, (-closeDir.z / cd) * 2.4);

        engine.inject(u2.id, 'rift');
        engine.inject(u2.id, 'expansion');
        engine.inject(partner.id, 'expansion');

        [u2, partner].forEach((target, k) => {
            corruptions.set(target.id, {
                mode: 'masked_incursion',
                label: 'Masked Incursion (Active threat spoofed as Stable)',
                affectedSensors: ['STARK-SAT'],
                spoofSign: k === 0 ? -1 : 1,
                startedAt: engine.time
            });
        });
        return {
            scenario: 'masked_incursion',
            targets: [u2.id, partner.id],
            description: `${u2.name} & ${partner.name} are on an active collision + rift course, while primary STARK-SAT telemetry masks them as 96% Stable & far apart.`
        };
    }

    if (scenarioType === 'sensor_storm') {
        corruptions.set(u4.id, {
            mode: 'sensor_storm',
            label: 'Multi-Channel Contradictory Blackout Storm',
            affectedSensors: ['STARK-SAT', 'STRANGE-SANCTUM', 'DEEP-PROBE'],
            startedAt: engine.time
        });
        return {
            scenario: 'sensor_storm',
            targets: [u4.id],
            description: `All 3 monitoring feeds on ${u4.name} (${u4.id}) report violent contradictory swings — testing explicit uncertainty quarantine.`
        };
    }

    // Default: 'full_zero_hour' — All 3 Doom Protocol crises simultaneously!
    corruptions.clear();
    triggerZeroHourScenario(engine, 'phantom_collapse');
    triggerZeroHourScenario(engine, 'masked_incursion');
    triggerZeroHourScenario(engine, 'sensor_storm');
    return {
        scenario: 'full_zero_hour',
        targets: [...corruptions.keys()],
        description: 'PROJECT ZERO HOUR ACTIVE: Phantom Collapse false-alarm spoof + Masked Incursion collision threat + Multi-Sensor Contradictory Storm.'
    };
}

// Generate 3 monitoring channel readings for a single universe (with realistic sensor noise + active crisis corruption).
export function readUniverseSensors(trueUniverse, time = 0) {
    const rule = corruptions.get(trueUniverse.id) || null;
    const jitter = () => (rng() - 0.5) * 2;

    const channels = SENSOR_NAMES.map((sensorName, idx) => {
        const s = cloneUniverseShallow(trueUniverse);
        // Nominal micro-sensor variance
        s.energyDensity = clamp(s.energyDensity + jitter() * 0.35, 0, 180);
        s.boundaryIntegrity = clamp(s.boundaryIntegrity + jitter() * 0.3, 0, 100);
        s.boundaryThickness = 0.1 * s.boundaryIntegrity;
        s.boundaryPermeability = clamp(100 - s.boundaryIntegrity + 0.2 * s.riftDensity);
        s.temporalDrift = clamp(s.temporalDrift + jitter() * 0.03, -30, 30);

        // Inject targeted corruption according to active Doom Protocol rule
        if (rule) {
            if (rule.mode === 'phantom_collapse' && idx === 0) {
                // Primary STARK-SAT lies: claims world is collapsing!
                // Note physical inconsistency left behind: boundaryThickness & neighbour couplings don't match!
                s.energyDensity = clamp(s.baseEnergy * 2.35 + Math.sin(time * 5) * 14, 0, 180);
                s.boundaryIntegrity = clamp(14 + Math.sin(time * 4) * 5, 4, 24);
                s.boundaryStress = 91;
                s.riftDensity = 64;
                s.entropy = 74;
                // Subtle physical inconsistency: corrupted packet forgets to scale thickness or clock divergence coherently
                s.boundaryThickness = trueUniverse.boundaryThickness;
            } else if (rule.mode === 'masked_incursion' && idx === 0) {
                // Primary STARK-SAT masks a real collision + rift crisis as calm & widely separated!
                const sg = rule.spoofSign || 1;
                s.energyDensity = s.baseEnergy;
                s.energyFluctuation = 0;
                s.energyImbalance = 0;
                s.entropy = 5;
                s.boundaryIntegrity = 96.5;
                s.riftDensity = 1.8;
                s.boundaryStress = 6.0;
                s.proximityIndex = 2.0;
                s.interdimensionalInterference = 0.5;
                s.instabilityPropagation = 0;
                s.expansionRate = 0;
                s.radius = s.baseRadius * 0.85;
                // Spoofs the two colliding worlds in opposite directions (+75 vs -75 DU) while leaving thickness/gravimetric inconsistencies
                s.position = vec(s.position.x + sg * 75, s.position.y - sg * 60, (s.position.z || 0) + sg * 45);
                s.velocity = vec(0.02, -0.02, 0);
            } else if (rule.mode === 'sensor_storm') {
                // All 3 channels contradict each other wildly!
                const offsets = [
                    { e: 58, b: -68, d: 9.5, pos: 38 },
                    { e: -36, b: -25, d: -7.2, pos: -32 },
                    { e: 24, b: 12, d: 4.4, pos: 14 }
                ][idx];
                const wave = Math.sin((Math.max(0, time - rule.startedAt) + .45) * (3.5 + idx * 1.9));
                s.energyDensity = clamp(s.energyDensity + offsets.e * wave, 5, 178);
                s.boundaryIntegrity = clamp(s.boundaryIntegrity + offsets.b * Math.abs(wave), 5, 100);
                s.boundaryStress = clamp(s.boundaryStress + 45 * Math.abs(wave), 0, 100);
                s.temporalDrift = clamp(s.temporalDrift + offsets.d * wave, -28, 28);
                s.position = vec(
                    s.position.x + offsets.pos * wave,
                    s.position.y - offsets.pos * wave * 0.7,
                    (s.position.z || 0) + offsets.pos * 0.5
                );
            }
        }

        const assessed = assess(s);
        s.categories = assessed.categories;
        s.stability = assessed.stability;

        return {
            sensor: sensorName,
            reading: s
        };
    });

    return {
        universeId: trueUniverse.id,
        corruptionRule: rule,
        channels
    };
}

// Audit physical law consistency of a single sensor reading (0 = completely broken physics, 1 = physically consistent).
function auditPhysicsConsistency(reading, priorState) {
    let score = 1.0;
    const violations = [];

    // Law 1: boundaryThickness === 0.1 * boundaryIntegrity
    const expectedThickness = 0.1 * reading.boundaryIntegrity;
    if (Math.abs(reading.boundaryThickness - expectedThickness) > 1.2) {
        score -= 0.42;
        violations.push('Thickness/integrity invariant mismatch');
    }

    // Law 2: boundaryPermeability === clamp(100 - integrity + 0.2 * riftDensity)
    const expectedPerm = clamp(100 - reading.boundaryIntegrity + 0.2 * reading.riftDensity);
    if (Math.abs(reading.boundaryPermeability - expectedPerm) > 8) {
        score -= 0.30;
        violations.push('Permeability/barrier invariant mismatch');
    }

    // Law 3: Pairwise gravitational distortion vs spoofed stillness/isolation
    if (reading.gravitationalDistortion > 6 && norm(reading.velocity) < 0.05 && reading.boundaryStress < 8) {
        score -= 0.28;
        violations.push('High gravimetric distortion contradicts zero-motion mask');
    }

    // Law 4: Kinematic position continuity against Kalman prior
    if (priorState) {
        const dt = Math.max(DT, priorState.dt || DT);
        const predictedPos = vec(
            priorState.position.x + priorState.velocity.x * dt,
            priorState.position.y + priorState.velocity.y * dt,
            (priorState.position.z || 0) + (priorState.velocity.z || 0) * dt
        );
        const posJump = norm(vec(
            reading.position.x - predictedPos.x,
            reading.position.y - predictedPos.y,
            (reading.position.z || 0) - (predictedPos.z || 0)
        ));
        if (posJump > 18) {
            score -= clamp(posJump / 75, 0.25, 0.55);
            violations.push(`Unphysical ${round(posJump, 1)} DU teleport jump`);
        }
    }

    return {
        trust: clamp(score, 0.04, 1.0),
        violations
    };
}

// Reconcile contradictory multi-sensor feeds into a physics-verified fused universe state + uncertainty quantification.
export function reconcileUniverseTelemetry(sensorBundle, time = 0) {
    const { universeId, channels, corruptionRule } = sensorBundle;
    const rawPrimary = channels[0].reading; // STARK-SAT naive raw feed (what an unadapted system sees)
    const prior = priors.get(universeId) || null;

    // 1. Audit physics consistency + cross-channel consensus agreement for each sensor
    const channelAudits = channels.map((ch, idx) => {
        const phys = auditPhysicsConsistency(ch.reading, prior);
        const others = channels.filter((_, j) => j !== idx);

        // Normalized discrepancy from peer channels on key state variables
        const peerDiffs = others.map(o => {
            const dUsi = Math.abs(ch.reading.stability - o.reading.stability) / 100;
            const dInt = Math.abs(ch.reading.boundaryIntegrity - o.reading.boundaryIntegrity) / 100;
            const dEng = Math.abs(ch.reading.energyDensity - o.reading.energyDensity) / Math.max(20, ch.reading.baseEnergy);
            const dPos = norm(vec(
                ch.reading.position.x - o.reading.position.x,
                ch.reading.position.y - o.reading.position.y,
                (ch.reading.position.z || 0) - (o.reading.position.z || 0)
            )) / 80;
            return (dUsi + dInt + dEng + dPos) / 4;
        });

        const minPeerDiff = Math.min(...peerDiffs);
        const consensusTrust = clamp(1 - minPeerDiff * 1.9, 0.05, 1.0);
        const combinedWeight = clamp(phys.trust * 0.55 + consensusTrust * 0.45, 0.02, 1.0);

        return {
            sensor: ch.sensor,
            reportedStability: round(ch.reading.stability, 1),
            reportedIntegrity: round(ch.reading.boundaryIntegrity, 1),
            reportedEnergy: round(ch.reading.energyDensity, 1),
            physicsTrust: round(phys.trust, 2),
            consensusTrust: round(consensusTrust, 2),
            weight: round(combinedWeight, 3),
            faulty: combinedWeight < 0.62 || minPeerDiff > 0.22,
            violations: phys.violations
        };
    });

    // Measure overall spread / disagreement across the 3 channels
    const stabilities = channels.map(c => c.reading.stability);
    const spreadUsi = Math.max(...stabilities) - Math.min(...stabilities);
    const healthySensors = channelAudits.filter(a => !a.faulty).length;

    // 2. Fuse scalar and vector factors using Byzantine median when 2 sensors agree,
    //    or precision-weighted Kalman blend with forward physics prior when all 3 conflict!
    const fused = cloneUniverseShallow(rawPrimary);
    const weights = channelAudits.map(a => (a.faulty ? a.weight * 0.08 : a.weight ** 2));
    const wSum = weights.reduce((s, w) => s + w, 0) || 1;

    const fuseScalar = (key, lo = -Infinity, hi = Infinity) => {
        const vals = channels.map(c => c.reading[key]);
        const med = median3(vals[0], vals[1], vals[2]);
        const weighted = vals.reduce((s, v, i) => s + v * weights[i], 0) / wSum;
        let est = healthySensors >= 2 ? 0.65 * med + 0.35 * weighted : weighted;

        // If all 3 sensors are in a chaotic storm (healthySensors === 0) and we have a temporal prior,
        // anchor heavily to the physics prior so noise spikes don't destabilize control decisions!
        if (healthySensors === 0 && prior && Number.isFinite(prior.state[key])) {
            est = 0.72 * prior.state[key] + 0.28 * med;
        }
        return clamp(est, lo, hi);
    };

    const fuseVec = (key) => {
        const vs = channels.map(c => c.reading[key]);
        const mx = median3(vs[0].x, vs[1].x, vs[2].x);
        const my = median3(vs[0].y, vs[1].y, vs[2].y);
        const mz = median3(vs[0].z || 0, vs[1].z || 0, vs[2].z || 0);
        if (healthySensors === 0 && prior && prior.state[key]) {
            const pv = prior.state[key];
            return vec(0.75 * pv.x + 0.25 * mx, 0.75 * pv.y + 0.25 * my, 0.75 * (pv.z || 0) + 0.25 * mz);
        }
        return vec(mx, my, mz);
    };

    for (const group of FACTORS) {
        for (const [key] of group.items) {
            if (['selfHealingCapacity', 'stressTolerance', 'temporalRecoveryRate'].includes(key)) continue;
            if (['position', 'velocity', 'acceleration'].includes(key)) {
                fused[key] = fuseVec(key);
            } else {
                fused[key] = fuseScalar(key, -1000, 1000);
            }
        }
    }
    fused.radius = fuseScalar('radius', 6, 26);

    // Enforce physical invariants on the reconstructed state
    fused.boundaryIntegrity = clamp(fused.boundaryIntegrity, 0, 100);
    fused.boundaryThickness = 0.1 * fused.boundaryIntegrity;
    fused.boundaryPermeability = clamp(100 - fused.boundaryIntegrity + 0.2 * fused.riftDensity);

    const fusedAssess = assess(fused);
    fused.categories = fusedAssess.categories;
    fused.stability = fusedAssess.stability;

    // 3. Uncertainty & Confidence Quantification
    const meanTrust = channelAudits.reduce((s, a) => s + a.weight, 0) / channelAudits.length;
    const confidence = round(
        clamp(
            healthySensors >= 2
                ? 82 + meanTrust * 18 - Math.min(18, spreadUsi * 0.15)
                : healthySensors === 1
                    ? 52 + meanTrust * 20 - Math.min(20, spreadUsi * 0.22)
                    : 24 - Math.min(16, spreadUsi * 0.15) + meanTrust * 25,
            8,
            99.5
        ),
        1
    );

    const uncertaintyBand = round(
        healthySensors >= 3
            ? Math.max(0.4, spreadUsi * 0.25)
            : healthySensors === 2
                ? Math.max(1.2, spreadUsi * 0.08)
                : Math.max(8.5, spreadUsi * 0.38),
        1
    );

    const integrityStatus =
        healthySensors === 3 && spreadUsi < 4 ? 'Verified' :
        confidence >= 55 ? 'Reconstructed (Fault Isolated)' :
        'Insufficient Data (Uncertain)';

    // Update temporal Kalman prior only when confidence is sufficient (or propagate forward gently)
    const prevTime = prior?.time ?? time;
    priors.set(universeId, {
        time,
        dt: Math.max(DT, time - prevTime),
        position: vec(fused.position.x, fused.position.y, fused.position.z || 0),
        velocity: vec(fused.velocity.x, fused.velocity.y, fused.velocity.z || 0),
        state: cloneUniverseShallow(fused)
    });

    // Determine specific discrepancy diagnosis
    const faultyNames = channelAudits.filter(a => a.faulty).map(a => a.sensor);
    let discrepancyNote = 'All 3 telemetry channels aligned within nominal tolerance.';
    if (integrityStatus === 'Insufficient Data (Uncertain)') {
        discrepancyNote = `CRITICAL TELEMETRY UNCERTAINTY: All 3 feeds conflict (USI spread ${round(spreadUsi, 1)} pts). Holding destructive interventions; propagating physics prior (±${uncertaintyBand} USI).`;
    } else if (faultyNames.length > 0) {
        const rawClass = status(rawPrimary.stability);
        const fusedClass = status(fused.stability);
        if (rawPrimary.stability < 65 && fused.stability >= 80) {
            discrepancyNote = `FALSE ALARM BLOCKED: ${faultyNames.join(', ')} reported "${rawClass}" (${round(rawPrimary.stability, 1)}%), contradicted by peer consensus & thickness invariant. Reconstructed true state: ${round(fused.stability, 1)}% (${fusedClass}).`;
        } else if (rawPrimary.stability >= 80 && fused.stability < 75) {
            discrepancyNote = `MASKED THREAT UNCOVERED: ${faultyNames.join(', ')} spoofed "${rawClass}" (${round(rawPrimary.stability, 1)}%), but Sanctum/Probe consensus & gravimetric invariants revealed active damage (${round(fused.stability, 1)}% ${fusedClass}).`;
        } else {
            discrepancyNote = `Isolated corrupted feed on ${faultyNames.join(', ')} (spread ${round(spreadUsi, 1)} pts); state reconstructed at ${confidence}% confidence.`;
        }
    }

    return {
        universeId,
        universeName: fused.name,
        time,
        corrupted: Boolean(corruptionRule) || faultyNames.length > 0,
        corruptionMode: corruptionRule?.mode || null,
        corruptionLabel: corruptionRule?.label || null,
        integrityStatus,
        confidence,
        uncertaintyBand,
        spreadUsi: round(spreadUsi, 1),
        faultySensors: faultyNames,
        channelAudits,
        discrepancyNote,
        rawUniverse: rawPrimary,
        fusedUniverse: fused
    };
}

// Run full multiverse telemetry sensing, reconciliation, and Live Before-vs-After Adaptation Benchmark!
export function processMultiverseTelemetry(trueUniverses, time = 0) {
    const reports = trueUniverses.map(u => {
        const bundle = readUniverseSensors(u, time);
        return reconcileUniverseTelemetry(bundle, time);
    });

    const rawUniverses = reports.map(r => r.rawUniverse);
    const fusedUniverses = reports.map(r => r.fusedUniverse);

    // Live Before-vs-After Comparison against physical reality
    let rawErrorSum = 0;
    let fusedErrorSum = 0;
    let beforeFalseAlarms = 0;
    let afterFalseAlarms = 0;
    let beforeMissedThreats = 0;
    let afterMissedThreats = 0;
    let uncertainQuarantines = 0;

    const pairThreatTrue = new Set();
    const pairThreatRaw = new Set();
    const pairThreatFused = new Set();

    // Check pairwise close-incursion threats (< 22 DU edge gap and closing)
    const detectClosePairs = (list, targetSet) => {
        for (let i = 0; i < list.length; i++) {
            for (let j = i + 1; j < list.length; j++) {
                const a = list[i], b = list[j];
                const gap = norm(vec(b.position.x - a.position.x, b.position.y - a.position.y, (b.position.z || 0) - (a.position.z || 0))) - a.radius - b.radius;
                if (gap < 22) {
                    targetSet.add(a.id);
                    targetSet.add(b.id);
                }
            }
        }
    };
    detectClosePairs(trueUniverses, pairThreatTrue);
    detectClosePairs(rawUniverses, pairThreatRaw);
    detectClosePairs(fusedUniverses, pairThreatFused);

    const comparisons = trueUniverses.map((truth, i) => {
        const rep = reports[i];
        const raw = rep.rawUniverse;
        const fused = rep.fusedUniverse;

        const rawErr = Math.abs(raw.stability - truth.stability);
        const fusedErr = Math.abs(fused.stability - truth.stability);
        rawErrorSum += rawErr;
        fusedErrorSum += fusedErr;

        const trulyThreatened = truth.stability < 78 || truth.boundaryIntegrity < 70 || pairThreatTrue.has(truth.id);
        const rawAlarms = raw.stability < 78 || raw.boundaryIntegrity < 70 || pairThreatRaw.has(truth.id);
        const isUncertain = rep.integrityStatus === 'Insufficient Data (Uncertain)';
        if (isUncertain) uncertainQuarantines++;

        // Adapted system only raises hard threat alarm when confident, or flags explicit uncertainty advisory
        const fusedAlarms = !isUncertain && (fused.stability < 78 || fused.boundaryIntegrity < 70 || pairThreatFused.has(truth.id));

        if (!trulyThreatened && rawAlarms) beforeFalseAlarms++;
        if (!trulyThreatened && fusedAlarms) afterFalseAlarms++;
        if (trulyThreatened && !rawAlarms) beforeMissedThreats++;
        if (trulyThreatened && !fusedAlarms && !isUncertain) afterMissedThreats++;

        return {
            universeId: truth.id,
            universeName: truth.name,
            corruptionMode: rep.corruptionMode,
            trueStability: round(truth.stability, 1),
            rawStability: round(raw.stability, 1),
            fusedStability: round(fused.stability, 1),
            uncertaintyBand: rep.uncertaintyBand,
            confidence: rep.confidence,
            integrityStatus: rep.integrityStatus,
            beforeOutcome: !trulyThreatened && rawAlarms
                ? 'FALSE ALARM'
                : trulyThreatened && !rawAlarms
                    ? 'MISSED THREAT'
                    : 'Accurate',
            afterOutcome: isUncertain
                ? 'UNCERTAINTY QUARANTINE'
                : !trulyThreatened && fusedAlarms
                    ? 'FALSE ALARM'
                    : trulyThreatened && !fusedAlarms
                        ? 'MISSED THREAT'
                        : 'VERIFIED ACCURATE'
        };
    });

    const n = Math.max(1, trueUniverses.length);

    return {
        time,
        crisisActive: corruptions.size > 0,
        corruptedCount: reports.filter(r => r.corrupted).length,
        uncertainCount: uncertainQuarantines,
        meanConfidence: round(reports.reduce((s, r) => s + r.confidence, 0) / n, 1),
        rawUniverses,
        fusedUniverses,
        reports,
        comparison: {
            before: {
                pipeline: 'Unadapted (Raw Primary Feed)',
                usiMae: round(rawErrorSum / n, 2),
                falseAlarms: beforeFalseAlarms,
                missedThreats: beforeMissedThreats
            },
            after: {
                pipeline: 'Adapted (Zero-Hour Consensus + Physics Kalman)',
                usiMae: round(fusedErrorSum / n, 2),
                falseAlarms: afterFalseAlarms,
                missedThreats: afterMissedThreats,
                uncertainQuarantines
            },
            rows: comparisons
        }
    };
}

export function getActiveCorruptions() {
    return new Map(corruptions);
}

export function resetTelemetryAdaptation() {
    corruptions.clear();
    priors.clear();
    rng = seededRandom(9001);
}

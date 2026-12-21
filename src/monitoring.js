// NEXUS — PHASE 2: INTELLIGENT STABILITY MONITORING
// File: src/monitoring.js

import { FACTORS, DT, WORLD, norm, clamp } from './model.js';
import { assess, status, WEIGHTS } from './stability.js';

// Lookup map for all 30 factor metadata entries from model.js.
const FACTOR_META = new Map();
for (const group of FACTORS) {
    for (const [key, label, unit, description] of group.items) {
        FACTOR_META.set(key, {
            key,
            label,
            unit,
            description,
            category: group.key,
            categoryLabel: group.label
        });
    }
}

const THRESHOLDS = [80, 60, 40, 20];

const round = (n, decimals = 4) =>
    Number.isFinite(n) ? Number(n.toFixed(decimals)) : 0;

function cloneFactorValue(value) {
    if (value !== null && typeof value === 'object') {
        return { x: value.x, y: value.y, z: value.z };
    }
    return value;
}

// Extract all 30 factors without mutating or leaking references to internal vectors.
export function extractFactors(universe) {
    const factors = {};

    for (const group of FACTORS) {
        for (const [key] of group.items) {
            factors[key] = cloneFactorValue(universe[key]);
        }
    }

    return factors;
}

// Analyse category-wise contribution to instability (weighted USI drop before cap overrides).
export function analyseCategories(universe) {
    const result = assess(universe);

    return Object.entries(WEIGHTS)
        .map(([category, weight]) => ({
            category,
            score: round(result.categories[category], 3),
            weight,
            contribution: round(
                weight * (100 - result.categories[category]),
                4
            )
        }))
        .sort((a, b) => b.contribution - a.contribution);
}

// Analyse stability trend, deterioration/recovery acceleration, and projected trajectory.
export function analyseTrend(universe) {
    const rate = universe.stabilityTrend || 0;
    const history = Array.isArray(universe.stabilityHistory)
        ? universe.stabilityHistory
        : [];

    // Short-window slope (~1.25 s = 5 steps) vs medium-window slope (~5 s = 20 steps)
    let shortTermRate = rate;
    if (history.length >= 2) {
        const recent = history.at(-1);
        const anchor = history[Math.max(0, history.length - 6)];
        const dt = Math.max(DT, recent.time - anchor.time);
        shortTermRate = (recent.value - anchor.value) / dt;
    }

    const acceleration = shortTermRate - rate;

    const direction =
        rate < -0.1 ? 'Deteriorating' :
        rate > 0.1 ? 'Recovering' :
        'Steady';

    let phase = 'Equilibrium';
    if (direction === 'Deteriorating') {
        phase = acceleration < -0.15
            ? 'Accelerating deterioration'
            : acceleration > 0.15
                ? 'Decelerating deterioration'
                : 'Sustained deterioration';
    } else if (direction === 'Recovering') {
        phase = acceleration > 0.15
            ? 'Accelerating recovery'
            : 'Gradual stabilisation';
    } else if (Math.abs(shortTermRate) > 0.25) {
        phase = shortTermRate < 0
            ? 'Onset of decline'
            : 'Early recovery';
    }

    // Estimate time to next lower stability classification if deteriorating.
    const effectiveRate = Math.min(rate, shortTermRate);
    let nextThreshold = null;
    let secondsToNextThreshold = null;
    if (effectiveRate < -0.05) {
        for (const t of THRESHOLDS) {
            if (universe.stability > t) {
                nextThreshold = t;
                secondsToNextThreshold = round(
                    (universe.stability - t) / Math.abs(effectiveRate),
                    2
                );
                break;
            }
        }
    }

    return {
        rate: round(rate, 4),
        shortTermRate: round(shortTermRate, 4),
        acceleration: round(acceleration, 4),
        direction,
        phase,
        projectedStability5s: round(
            clamp(universe.stability + shortTermRate * 5, 0, 100),
            2
        ),
        projectedStability15s: round(
            clamp(universe.stability + rate * 15, 0, 100),
            2
        ),
        nextThreshold,
        secondsToNextThreshold
    };
}

// Evaluate hard structural/boundary USI overrides from stability.js (lines 16-18).
export function analyseOverrides(universe) {
    const result = assess(universe);
    const weightedScore = Object.keys(WEIGHTS).reduce(
        (sum, k) => sum + WEIGHTS[k] * result.categories[k],
        0
    );

    const activeOverrides = [];
    let activeCap = 100;

    if (universe.structuralCoherence < 20) {
        activeCap = Math.min(activeCap, 19);
        activeOverrides.push({
            type: 'structuralCoherence<20',
            factor: 'structuralCoherence',
            value: round(universe.structuralCoherence, 2),
            threshold: 20,
            cap: 19,
            reason: 'Structural coherence below 20% forces USI <= 19 (Collapse risk override).'
        });
    }

    if (universe.boundaryIntegrity < 20) {
        activeCap = Math.min(activeCap, 39);
        activeOverrides.push({
            type: 'boundaryIntegrity<20',
            factor: 'boundaryIntegrity',
            value: round(universe.boundaryIntegrity, 2),
            threshold: 20,
            cap: 39,
            reason: 'Boundary integrity below 20% caps USI at 39 (Critical boundary override).'
        });
    } else if (universe.boundaryIntegrity < 40) {
        activeCap = Math.min(activeCap, 59);
        activeOverrides.push({
            type: 'boundaryIntegrity<40',
            factor: 'boundaryIntegrity',
            value: round(universe.boundaryIntegrity, 2),
            threshold: 40,
            cap: 59,
            reason: 'Boundary integrity below 40% caps USI at 59 (Unstable boundary override).'
        });
    }

    const cappedScore = Math.min(weightedScore, activeCap);
    const penaltyFromOverride = Math.max(0, weightedScore - cappedScore);

    return {
        weightedScore: round(clamp(weightedScore), 3),
        finalStability: round(result.stability, 3),
        overrideActive: activeOverrides.length > 0 && penaltyFromOverride > 0,
        overrideTriggered: activeOverrides.length > 0,
        activeCap: activeOverrides.length > 0 ? activeCap : null,
        overridePenalty: round(penaltyFromOverride, 3),
        activeOverrides,
        margins: {
            boundaryUnstableMargin: round(universe.boundaryIntegrity - 40, 2),
            boundaryCriticalMargin: round(universe.boundaryIntegrity - 20, 2),
            structuralCollapseMargin: round(universe.structuralCoherence - 20, 2)
        }
    };
}

// Compute exact equation-backed penalties and indirect risk scores for all 30 factors.
export function evaluateAllFactors(universe, worldBounds = WORLD) {
    const eDev = Math.abs(universe.energyDensity / universe.baseEnergy - 1) * 100;
    const speed = norm(universe.velocity);
    const accelMag = norm(universe.acceleration);
    const excessStress = Math.max(0, universe.boundaryStress - universe.stressTolerance);

    const limX = (worldBounds?.width || WORLD.width) / 2 - universe.radius;
    const limY = (worldBounds?.height || WORLD.height) / 2 - universe.radius;
    const limZ = worldBounds?.depth ? worldBounds.depth / 2 - universe.radius : Infinity;
    const edgeMargin = Math.min(
        limX - Math.abs(universe.position.x),
        limY - Math.abs(universe.position.y),
        Number.isFinite(limZ) ? limZ - Math.abs(universe.position.z || 0) : Infinity
    );
    const edgeRatio = clamp(1 - edgeMargin / 25, 0, 1);

    const freqShift = Math.abs(
        universe.dimensionalFrequency - universe.baseFrequency
    );

    // Exact direct USI penalties (pts of overall USI lost directly via stability.js equations)
    // plus dynamical indirect risk (0-100 scale) from engine.js & physics.js coupling equations.
    const specs = {
        // 1. ENERGY (weight = 0.20)
        energyDensity: {
            scalar: universe.energyDensity,
            baseline: universe.baseEnergy,
            categoryPenalty: 0.45 * eDev,
            usiDrop: WEIGHTS.energy * 0.45 * eDev,
            indirectImpact: clamp(0.70 * eDev * 0.6 + 0.4 * eDev * 0.3),
            equation: '0.20 * 0.45 * |E/E_base - 1|*100 USI drop; drives expansionRate, entropy & boundaryStress (0.70*eDev)'
        },
        energyFluctuation: {
            scalar: universe.energyFluctuation,
            baseline: 0,
            categoryPenalty: 2 * universe.energyFluctuation,
            usiDrop: WEIGHTS.energy * 2 * universe.energyFluctuation,
            indirectImpact: clamp(universe.energyFluctuation * 8),
            equation: '0.20 * 2.0 * std(energyHistory) USI drop'
        },
        energyImbalance: {
            scalar: universe.energyImbalance,
            baseline: 0,
            categoryPenalty: 2 * Math.abs(universe.energyImbalance),
            usiDrop: WEIGHTS.energy * 2 * Math.abs(universe.energyImbalance),
            indirectImpact: clamp(Math.abs(universe.energyImbalance) * 5),
            equation: '0.20 * 2.0 * |imbalance| USI drop; integrates into energyDensity and entropy (+0.06*|imbalance|)'
        },
        entropy: {
            scalar: universe.entropy,
            baseline: 6,
            categoryPenalty: 0.40 * universe.entropy,
            usiDrop: WEIGHTS.energy * 0.40 * universe.entropy,
            indirectImpact: clamp(universe.entropy * 0.45),
            equation: '0.20 * 0.40 * entropy USI drop; adds 0.18*entropy to boundaryStress and erodes structuralCoherence (-0.012*entropy)'
        },
        energyLeakage: {
            scalar: universe.energyLeakage,
            baseline: 0,
            categoryPenalty: 2 * universe.energyLeakage,
            usiDrop: WEIGHTS.energy * 2 * universe.energyLeakage,
            indirectImpact: clamp(universe.energyLeakage * 18),
            equation: '0.20 * 2.0 * leakage USI drop; pairwise transfer = 0.085*coupling*avgPermeability*(E_i - E_j)'
        },

        // 2. SPATIAL & GRAVITATIONAL (weight = 0.15)
        position: {
            scalar: round(norm(universe.position), 3),
            baseline: 0,
            categoryPenalty: 0,
            usiDrop: 0,
            indirectImpact: clamp(universe.proximityIndex * 0.45 + edgeRatio * 25),
            equation: 'Determines pairwise gap = d - r_i - r_j, proximity = 100*exp(-gap/26), and viewport wall reflection'
        },
        velocity: {
            scalar: speed,
            baseline: 0,
            categoryPenalty: 7 * speed,
            usiDrop: WEIGHTS.spatial * 7 * speed,
            indirectImpact: clamp(speed * 14),
            equation: '0.15 * 7.0 * ||velocity|| USI drop; alters pairwise distance and neighbour proximity'
        },
        acceleration: {
            scalar: accelMag,
            baseline: 0,
            categoryPenalty: 10 * accelMag,
            usiDrop: WEIGHTS.spatial * 10 * accelMag,
            indirectImpact: clamp(accelMag * 45),
            equation: '0.15 * 10.0 * ||acceleration|| USI drop; driven by gravitational attraction 0.80*d_vec/(d^2+80)'
        },
        gravitationalDistortion: {
            scalar: universe.gravitationalDistortion,
            baseline: 0,
            categoryPenalty: 0.5 * universe.gravitationalDistortion,
            usiDrop: WEIGHTS.spatial * 0.5 * universe.gravitationalDistortion,
            indirectImpact: clamp(universe.gravitationalDistortion * 0.6),
            equation: '0.15 * 0.50 * distortion USI drop; distortion = clamp(160 * ||pairAcceleration||)'
        },
        expansionRate: {
            scalar: universe.expansionRate,
            baseline: 0,
            categoryPenalty: 12 * Math.abs(universe.expansionRate),
            usiDrop: WEIGHTS.spatial * 12 * Math.abs(universe.expansionRate),
            indirectImpact: clamp(10 * Math.abs(universe.expansionRate) * 1.2),
            equation: '0.15 * 12.0 * |expansionRate| USI drop; adds 10*|expansionRate| to boundaryStress and shrinks inter-universe edge gap'
        },

        // 3. DIMENSIONAL BOUNDARY (weight = 0.25)
        boundaryIntegrity: {
            scalar: universe.boundaryIntegrity,
            baseline: 96,
            categoryPenalty: 0.68 * (100 - universe.boundaryIntegrity),
            usiDrop:
                WEIGHTS.boundary * 0.68 * (100 - universe.boundaryIntegrity) +
                (universe.boundaryIntegrity < 20 ? 18 : universe.boundaryIntegrity < 40 ? 10 : 0),
            indirectImpact: clamp(100 - universe.boundaryIntegrity),
            equation: '0.25 * 0.68 * (100 - integrity) USI drop + hard USI caps (<40 -> 59, <20 -> 39); governs permeability'
        },
        boundaryThickness: {
            scalar: universe.boundaryThickness,
            baseline: 9.6,
            categoryPenalty: 0,
            usiDrop: 0,
            indirectImpact: clamp((10 - universe.boundaryThickness) * 8),
            equation: 'thickness = 0.1 * boundaryIntegrity; structural indicator of barrier thinning'
        },
        boundaryStress: {
            scalar: universe.boundaryStress,
            baseline: 0,
            categoryPenalty: 0.16 * universe.boundaryStress,
            usiDrop: WEIGHTS.boundary * 0.16 * universe.boundaryStress,
            indirectImpact: clamp(excessStress * 1.6 + universe.boundaryStress * 0.35),
            equation: '0.25 * 0.16 * stress USI drop; excess above stressTolerance degrades integrity (-0.11*excess), coherence (-0.032*excess) & adds rift/cumulativeDamage'
        },
        riftDensity: {
            scalar: universe.riftDensity,
            baseline: 2,
            categoryPenalty: 0.16 * universe.riftDensity,
            usiDrop: WEIGHTS.boundary * 0.16 * universe.riftDensity,
            indirectImpact: clamp(universe.riftDensity * 0.85),
            equation: '0.25 * 0.16 * riftDensity USI drop; increases boundaryPermeability (+0.2*riftDensity)'
        },
        boundaryPermeability: {
            scalar: universe.boundaryPermeability,
            baseline: 4,
            categoryPenalty: 0,
            usiDrop: 0,
            indirectImpact: clamp(universe.boundaryPermeability * 0.85),
            equation: 'permeability = clamp(100 - integrity + 0.2*riftDensity); magnifies outgoing interference and pairwise energy leakage'
        },

        // 4. TEMPORAL (weight = 0.10)
        temporalDrift: {
            scalar: universe.temporalDrift,
            baseline: 0,
            categoryPenalty: 5 * Math.abs(universe.temporalDrift),
            usiDrop: WEIGHTS.temporal * 5 * Math.abs(universe.temporalDrift),
            indirectImpact: clamp(Math.abs(universe.temporalDrift) * 10),
            equation: '0.10 * 5.0 * |temporalDrift| USI drop; directly amplifies timelineDivergence (5*|drift|) and desynchronises coupled neighbours'
        },
        temporalFluctuation: {
            scalar: universe.temporalFluctuation,
            baseline: 0,
            categoryPenalty: 1.5 * universe.temporalFluctuation,
            usiDrop: WEIGHTS.temporal * 1.5 * universe.temporalFluctuation,
            indirectImpact: clamp(universe.temporalFluctuation * 3),
            equation: '0.10 * 1.5 * temporalFluctuation USI drop; reflects 100*std(clockRate)'
        },
        timelineDivergence: {
            scalar: universe.timelineDivergence,
            baseline: 0,
            categoryPenalty: 0.30 * universe.timelineDivergence,
            usiDrop: WEIGHTS.temporal * 0.30 * universe.timelineDivergence,
            indirectImpact: clamp(universe.timelineDivergence * 0.5),
            equation: '0.10 * 0.30 * timelineDivergence USI drop; driven by 5*|temporalDrift| + 0.4*energyDeviation'
        },
        temporalSynchronisation: {
            scalar: universe.temporalSynchronisation,
            baseline: 100,
            categoryPenalty: 0.25 * (100 - universe.temporalSynchronisation),
            usiDrop: WEIGHTS.temporal * 0.25 * (100 - universe.temporalSynchronisation),
            indirectImpact: clamp((100 - universe.temporalSynchronisation) * 0.6),
            equation: '0.10 * 0.25 * (100 - sync) USI drop; sync = 100 - 9 * couplingWeightedClockDiff'
        },
        temporalRecoveryRate: {
            scalar: universe.temporalRecoveryRate,
            baseline: 0.20,
            categoryPenalty: 0,
            usiDrop: 0,
            indirectImpact: Math.abs(universe.temporalDrift) > 0.5
                ? clamp((0.35 - universe.temporalRecoveryRate) * 120 * Math.min(1, Math.abs(universe.temporalDrift) / 3))
                : 0,
            equation: 'Restores clockRate via -temporalRecoveryRate * temporalDrift; low profile rate slows clock recovery'
        },

        // 5. INTERDIMENSIONAL (weight = 0.20)
        dimensionalFrequency: {
            scalar: universe.dimensionalFrequency,
            baseline: universe.baseFrequency,
            categoryPenalty: 0,
            usiDrop: 0,
            indirectImpact: clamp(
                freqShift * 180 +
                (universe.frequencyResonance > 50 ? universe.frequencyResonance * 0.45 : 0)
            ),
            equation: 'Determines Gaussian resonance = 100*exp(-(f_i - f_j)^2 / (2*0.085^2)), multiplying pairwise coupling up to 3.57x'
        },
        frequencyResonance: {
            scalar: universe.frequencyResonance,
            baseline: 0,
            categoryPenalty: 0.22 * universe.frequencyResonance,
            usiDrop: WEIGHTS.interdimensional * 0.22 * universe.frequencyResonance,
            indirectImpact: clamp(universe.frequencyResonance * 0.65),
            equation: '0.20 * 0.22 * resonance USI drop; boosts coupling = (proximity/100)*(0.28 + 0.72*resonance/100)'
        },
        interdimensionalInterference: {
            scalar: universe.interdimensionalInterference,
            baseline: 0,
            categoryPenalty: 0.70 * universe.interdimensionalInterference,
            usiDrop: WEIGHTS.interdimensional * 0.70 * universe.interdimensionalInterference,
            indirectImpact: clamp(universe.interdimensionalInterference * 1.3),
            equation: '0.20 * 0.70 * interference USI drop; raises boundaryStress (+1.3*inf), entropy (+0.07*inf), clock noise & erodes boundaryIntegrity (-0.028*inf)'
        },
        proximityIndex: {
            scalar: universe.proximityIndex,
            baseline: 0,
            categoryPenalty: 0.16 * universe.proximityIndex,
            usiDrop: WEIGHTS.interdimensional * 0.16 * universe.proximityIndex,
            indirectImpact: clamp(universe.proximityIndex * 0.55),
            equation: '0.20 * 0.16 * proximity USI drop; primary multiplier on inter-universe coupling'
        },
        instabilityPropagation: {
            scalar: universe.instabilityPropagation,
            baseline: 0,
            categoryPenalty: 0.55 * universe.instabilityPropagation,
            usiDrop: WEIGHTS.interdimensional * 0.55 * universe.instabilityPropagation,
            indirectImpact: clamp(universe.instabilityPropagation * 1.15),
            equation: '0.20 * 0.55 * propagation USI drop; adds 0.70*propagation to boundaryStress from unstable neighbours'
        },

        // 6. RESILIENCE & STRUCTURAL (weight = 0.10)
        structuralCoherence: {
            scalar: universe.structuralCoherence,
            baseline: 98,
            categoryPenalty: 0.72 * (100 - universe.structuralCoherence),
            usiDrop:
                WEIGHTS.structural * 0.72 * (100 - universe.structuralCoherence) +
                (universe.structuralCoherence < 20 ? 25 : 0),
            indirectImpact: clamp((100 - universe.structuralCoherence) * 1.1),
            equation: '0.10 * 0.72 * (100 - coherence) USI drop + Collapse risk override (<20 -> USI <= 19)'
        },
        selfHealingCapacity: {
            scalar: universe.selfHealingCapacity,
            baseline: 0.50,
            categoryPenalty: 0,
            usiDrop: 0,
            indirectImpact: (universe.boundaryIntegrity < 85 || universe.entropy > 18)
                ? clamp((0.60 - universe.selfHealingCapacity) * 90)
                : 0,
            equation: 'Governs recovery rates of entropy (-0.14*h), boundaryIntegrity (+0.07*h), riftDensity (-0.17*h) & coherence (+0.08*h)'
        },
        stressTolerance: {
            scalar: universe.stressTolerance,
            baseline: 65,
            categoryPenalty: 0,
            usiDrop: 0,
            indirectImpact: excessStress > 0
                ? clamp((75 - universe.stressTolerance) * 0.9 + excessStress * 0.8)
                : 0,
            equation: 'Threshold for excess = max(0, boundaryStress - stressTolerance); lower tolerance accelerates permanent damage'
        },
        cumulativeDamage: {
            scalar: universe.cumulativeDamage,
            baseline: 0,
            categoryPenalty: 0.28 * universe.cumulativeDamage,
            usiDrop: WEIGHTS.structural * 0.28 * universe.cumulativeDamage,
            indirectImpact: clamp(universe.cumulativeDamage * 1.25),
            equation: '0.10 * 0.28 * cumulativeDamage USI drop; permanently caps maximum structuralCoherence to (100 - cumulativeDamage)'
        },
        stabilityTrend: {
            scalar: universe.stabilityTrend,
            baseline: 0,
            categoryPenalty: 0,
            usiDrop: 0,
            indirectImpact: universe.stabilityTrend < 0
                ? clamp(Math.abs(universe.stabilityTrend) * 18)
                : 0,
            equation: 'Rolling 5s USI derivative d(USI)/dt; negative slope indicates active stability degradation'
        }
    };

    const evaluated = [];

    for (const [key, meta] of FACTOR_META.entries()) {
        const spec = specs[key];
        // Combined severity score on a 0-100 scale blending direct USI loss and downstream dynamical coupling impact.
        const severityScore = clamp(
            spec.usiDrop * 6.5 + spec.indirectImpact * 0.42,
            0,
            100
        );

        const severityLevel =
            severityScore >= 65 ? 'Critical' :
            severityScore >= 38 ? 'High' :
            severityScore >= 16 ? 'Moderate' :
            severityScore >= 4 ? 'Low' :
            'Nominal';

        evaluated.push({
            factor: key,
            label: meta.label,
            category: meta.category,
            unit: meta.unit,
            value: cloneFactorValue(universe[key]),
            scalarValue: round(spec.scalar, 4),
            baseline: round(spec.baseline, 4),
            categoryPenalty: round(clamp(spec.categoryPenalty, 0, 100), 3),
            directUsiDrop: round(spec.usiDrop, 4),
            indirectRisk: round(spec.indirectImpact, 2),
            severityScore: round(severityScore, 2),
            severity: severityLevel,
            mechanism: spec.equation
        });
    }

    return evaluated.sort((a, b) => b.severityScore - a.severityScore);
}

// Return ranked critical factors contributing meaningfully to instability.
export function rankCriticalFactors(universe) {
    const evaluated = evaluateAllFactors(universe);

    return evaluated
        .filter(f => f.severityScore >= 4 || f.directUsiDrop >= 0.35)
        .slice(0, 10)
        .map((item, idx) => ({
            rank: idx + 1,
            ...item
        }));
}

// Identify probable causal root causes using the governing equations in engine.js & physics.js.
export function identifyRootCauses(universe) {
    const causes = [];
    const eRatio = universe.energyDensity / universe.baseEnergy;
    const eDev = Math.abs(eRatio - 1) * 100;
    const excessStress = Math.max(0, universe.boundaryStress - universe.stressTolerance);
    const speed = norm(universe.velocity);
    const freqShift = Math.abs(universe.dimensionalFrequency - universe.baseFrequency);

    // 1. Sustained Energy Surge / Drain Disequilibrium
    if (eDev > 10 || Math.abs(universe.energyImbalance) > 2.2) {
        const isSurge = universe.energyDensity >= universe.baseEnergy;
        const confidence = clamp(0.45 + eDev / 55 + Math.abs(universe.energyImbalance) / 20, 0, 0.99);
        causes.push({
            id: isSurge ? 'ENERGY_SURGE_DISEQUILIBRIUM' : 'ENERGY_DRAIN_DEPLETION',
            cause: isSurge
                ? 'Sustained energy excess / surge disequilibrium'
                : 'Sustained energy deficit / drain depletion',
            primaryCategory: 'energy',
            confidence: round(confidence, 2),
            impactScore: round(clamp(eDev * 1.3 + Math.abs(universe.energyImbalance) * 4), 1),
            drivers: ['energyDensity', 'energyImbalance', 'energyFluctuation', 'entropy'],
            causalChain: isSurge
                ? 'Positive energyImbalance -> elevated energyDensity -> drives expansionRate (+0.018*dE), entropy (+0.052*eDev), and boundaryStress (+0.70*eDev)'
                : 'Negative energyImbalance -> depleted energyDensity -> drives inward contraction, entropy (+0.052*eDev), boundaryStress (+0.70*eDev), and incoming neighbour energy transfer',
            evidence: `Energy density is ${round(universe.energyDensity, 1)} EU vs baseline ${universe.baseEnergy} EU (${round(eDev, 1)}% deviation), imbalance ${round(universe.energyImbalance, 2)} EU/s.`
        });
    }

    // 2. Dimensional Rift / Barrier Failure
    if (universe.boundaryIntegrity < 78 || universe.riftDensity > 10) {
        const deficit = 96 - universe.boundaryIntegrity;
        const confidence = clamp(0.50 + deficit / 70 + universe.riftDensity / 70, 0, 0.99);
        causes.push({
            id: 'BOUNDARY_RIFT_DEGRADATION',
            cause: universe.boundaryIntegrity < 40
                ? 'Severe dimensional boundary breach and high permeability'
                : 'Boundary integrity erosion and rift accumulation',
            primaryCategory: 'boundary',
            confidence: round(confidence, 2),
            impactScore: round(clamp(deficit * 1.35 + universe.riftDensity * 0.9), 1),
            drivers: ['boundaryIntegrity', 'riftDensity', 'boundaryPermeability', 'boundaryThickness'],
            causalChain: 'Reduced boundaryIntegrity & elevated riftDensity -> high boundaryPermeability (100 - integrity + 0.2*rifts) -> amplifies pairwise energy leakage and outgoing interference; triggers hard USI caps below 40% and 20%',
            evidence: `Boundary integrity at ${round(universe.boundaryIntegrity, 1)}%, rift density ${round(universe.riftDensity, 1)}%, permeability ${round(universe.boundaryPermeability, 1)}%.`
        });
    }

    // 3. Above-Tolerance Stress & Irreversible Structural Fatigue
    if (excessStress > 0 || universe.cumulativeDamage > 5 || universe.structuralCoherence < 85) {
        const confidence = clamp(
            0.45 + excessStress / 35 + universe.cumulativeDamage / 30 + (98 - universe.structuralCoherence) / 80,
            0,
            0.99
        );
        causes.push({
            id: 'STRESS_OVERLOAD_STRUCTURAL_FATIGUE',
            cause: excessStress > 0
                ? 'Boundary stress exceeding profile tolerance causing active structural damage'
                : 'Accumulated irreversible structural damage limiting coherence ceiling',
            primaryCategory: 'structural',
            confidence: round(confidence, 2),
            impactScore: round(
                clamp(excessStress * 1.8 + universe.cumulativeDamage * 1.5 + (98 - universe.structuralCoherence) * 1.1),
                1
            ),
            drivers: ['boundaryStress', 'stressTolerance', 'cumulativeDamage', 'structuralCoherence'],
            causalChain: 'boundaryStress > stressTolerance -> positive excess stress -> erodes boundaryIntegrity (-0.11*excess), grows riftDensity (+0.09*excess), and permanently raises cumulativeDamage (+0.025*excess), capping structuralCoherence <= 100 - cumulativeDamage',
            evidence: `Boundary stress ${round(universe.boundaryStress, 1)}% vs tolerance ${universe.stressTolerance}% (excess ${round(excessStress, 1)}%), cumulative damage ${round(universe.cumulativeDamage, 1)}%, coherence ${round(universe.structuralCoherence, 1)}%.`
        });
    }

    // 4. Interdimensional Resonance & Neighbour Coupling Contagion
    if (
        universe.interdimensionalInterference > 12 ||
        universe.instabilityPropagation > 5 ||
        (universe.proximityIndex > 35 && universe.frequencyResonance > 45)
    ) {
        const couplingStrength = (universe.proximityIndex / 100) * (0.28 + 0.72 * universe.frequencyResonance / 100);
        const confidence = clamp(
            0.42 + universe.interdimensionalInterference / 55 + universe.instabilityPropagation / 35 + couplingStrength * 0.4,
            0,
            0.99
        );
        causes.push({
            id: 'INTERDIMENSIONAL_COUPLING_CONTAGION',
            cause: freqShift > 0.04 && universe.frequencyResonance > 60
                ? 'Frequency resonance alignment amplifying neighbour interference and contagion'
                : 'Close proximity and inter-universe coupling transmitting neighbour instability',
            primaryCategory: 'interdimensional',
            confidence: round(confidence, 2),
            impactScore: round(
                clamp(
                    universe.interdimensionalInterference * 1.35 +
                    universe.instabilityPropagation * 1.6 +
                    universe.frequencyResonance * 0.35
                ),
                1
            ),
            drivers: [
                'interdimensionalInterference',
                'instabilityPropagation',
                'proximityIndex',
                'frequencyResonance',
                'dimensionalFrequency'
            ],
            causalChain: 'High proximityIndex & frequencyResonance -> elevated pairwise coupling -> drives interdimensionalInterference & instabilityPropagation -> adds 1.3*interference + 0.7*propagation to boundaryStress and erodes boundaryIntegrity',
            evidence: `Interference ${round(universe.interdimensionalInterference, 1)}%, propagation ${round(universe.instabilityPropagation, 1)}%, proximity ${round(universe.proximityIndex, 1)}%, resonance ${round(universe.frequencyResonance, 1)}%.`
        });
    }

    // 5. Temporal Desynchronisation / Clock Shock
    if (
        Math.abs(universe.temporalDrift) > 0.8 ||
        universe.timelineDivergence > 10 ||
        universe.temporalSynchronisation < 82
    ) {
        const confidence = clamp(
            0.45 + Math.abs(universe.temporalDrift) / 8 + (100 - universe.temporalSynchronisation) / 60,
            0,
            0.99
        );
        causes.push({
            id: 'TEMPORAL_DESYNCHRONISATION',
            cause: universe.temporalRecoveryRate <= 0.10
                ? 'Temporal clock drift exacerbated by low profile temporal recovery rate'
                : 'Local temporal drift and timeline divergence shock',
            primaryCategory: 'temporal',
            confidence: round(confidence, 2),
            impactScore: round(
                clamp(
                    Math.abs(universe.temporalDrift) * 9 +
                    universe.timelineDivergence * 0.55 +
                    (100 - universe.temporalSynchronisation) * 0.5
                ),
                1
            ),
            drivers: [
                'temporalDrift',
                'timelineDivergence',
                'temporalFluctuation',
                'temporalSynchronisation',
                'temporalRecoveryRate'
            ],
            causalChain: 'Clock rate perturbation -> temporalDrift offset -> drives timelineDivergence (5*|drift| + 0.4*eDev) and reduces neighbour temporalSynchronisation; relaxes slowly at rate temporalRecoveryRate',
            evidence: `Temporal drift ${round(universe.temporalDrift, 2)} s, divergence ${round(universe.timelineDivergence, 1)}%, sync ${round(universe.temporalSynchronisation, 1)}% (recovery rate ${universe.temporalRecoveryRate}/s).`
        });
    }

    // 6. Spatial Drift Impulse / Forced Geometric Expansion
    if (speed > 0.65 || Math.abs(universe.expansionRate) > 0.22 || universe.gravitationalDistortion > 20) {
        const confidence = clamp(
            0.40 + speed / 4 + Math.abs(universe.expansionRate) / 1.8 + universe.gravitationalDistortion / 70,
            0,
            0.98
        );
        causes.push({
            id: 'SPATIAL_KINEMATIC_EXPANSION_SHOCK',
            cause: Math.abs(universe.expansionRate) >= speed * 0.5
                ? 'Rapid radius expansion/contraction straining dimensional boundary'
                : 'High-velocity spatial drift increasing collision proximity and distortion',
            primaryCategory: 'spatial',
            confidence: round(confidence, 2),
            impactScore: round(
                clamp(speed * 14 + Math.abs(universe.expansionRate) * 28 + universe.gravitationalDistortion * 0.5),
                1
            ),
            drivers: ['expansionRate', 'velocity', 'acceleration', 'gravitationalDistortion', 'position'],
            causalChain: 'Elevated expansionRate & velocity -> shrinks edge gap (d - r_i - r_j) raising proximityIndex -> adds 10*|expansionRate| directly to boundaryStress and penalises Spatial USI',
            evidence: `Velocity ${round(speed, 2)} DU/s, expansion rate ${round(universe.expansionRate, 3)} DU/s, radius ${round(universe.radius, 1)} DU (base ${universe.baseRadius} DU).`
        });
    }

    // 7. Profile-Specific Intrinsic Vulnerability Amplifier
    if (
        (universe.selfHealingCapacity <= 0.30 && (universe.entropy > 14 || universe.boundaryIntegrity < 88)) ||
        (universe.stressTolerance <= 50 && universe.boundaryStress > 38)
    ) {
        causes.push({
            id: 'FRAGILE_PROFILE_VULNERABILITY',
            cause: `Intrinsic ${universe.profile.toLowerCase()} profile vulnerability slowing natural recovery`,
            primaryCategory: 'structural',
            confidence: 0.78,
            impactScore: round(
                clamp((0.55 - universe.selfHealingCapacity) * 70 + Math.max(0, 60 - universe.stressTolerance) * 0.9),
                1
            ),
            drivers: ['selfHealingCapacity', 'stressTolerance'],
            causalChain: 'Low selfHealingCapacity & low stressTolerance reduce natural damping of entropy, rifts, and integrity loss while lowering the threshold for permanent cumulativeDamage',
            evidence: `Profile "${universe.profile}" has self-healing ${(universe.selfHealingCapacity * 100).toFixed(0)}% and stress tolerance ${universe.stressTolerance}%.`
        });
    }

    return causes.sort((a, b) => b.impactScore - a.impactScore);
}

// Generate early predictive warnings before severe instability or hard USI cap overrides strike.
export function generateWarnings(universe, trend, overrides) {
    const warnings = [];
    const excessStress = universe.boundaryStress - universe.stressTolerance;

    // 1. Active or imminent hard override caps (stability.js lines 16-18)
    if (overrides.overrideActive) {
        for (const ov of overrides.activeOverrides) {
            warnings.push({
                code: 'ACTIVE_USI_CAP_OVERRIDE',
                level: ov.cap <= 19 ? 'Critical' : ov.cap <= 39 ? 'Critical' : 'High',
                factor: ov.factor,
                message: `${ov.reason} Weighted score (${overrides.weightedScore}%) is being clamped down to ${overrides.finalStability}%.`,
                estimatedLeadTimeSeconds: 0
            });
        }
    } else {
        // Check proximity to boundaryIntegrity < 40 or < 20 caps
        if (universe.boundaryIntegrity >= 40 && universe.boundaryIntegrity < 52) {
            const integrityDropRate = Math.max(
                0,
                0.11 * Math.max(0, excessStress) +
                0.028 * universe.interdimensionalInterference -
                0.070 * universe.selfHealingCapacity * (100 - universe.boundaryIntegrity)
            );
            const eta = integrityDropRate > 0.05
                ? round((universe.boundaryIntegrity - 40) / integrityDropRate, 1)
                : null;
            warnings.push({
                code: 'APPROACHING_BOUNDARY_40_CAP',
                level: 'High',
                factor: 'boundaryIntegrity',
                message: `Boundary integrity (${round(universe.boundaryIntegrity, 1)}%) is within ${round(universe.boundaryIntegrity - 40, 1)} pts of the 40% hard override cap (which forces USI <= 59 Unstable).`,
                estimatedLeadTimeSeconds: eta
            });
        } else if (universe.boundaryIntegrity >= 20 && universe.boundaryIntegrity < 30) {
            const integrityDropRate = Math.max(
                0,
                0.11 * Math.max(0, excessStress) +
                0.028 * universe.interdimensionalInterference -
                0.070 * universe.selfHealingCapacity * (100 - universe.boundaryIntegrity)
            );
            const eta = integrityDropRate > 0.05
                ? round((universe.boundaryIntegrity - 20) / integrityDropRate, 1)
                : null;
            warnings.push({
                code: 'APPROACHING_BOUNDARY_20_CAP',
                level: 'Critical',
                factor: 'boundaryIntegrity',
                message: `Boundary integrity (${round(universe.boundaryIntegrity, 1)}%) is approaching the 20% critical override cap (forces USI <= 39 Critical).`,
                estimatedLeadTimeSeconds: eta
            });
        }

        if (universe.structuralCoherence >= 20 && universe.structuralCoherence < 35) {
            warnings.push({
                code: 'APPROACHING_STRUCTURAL_COLLAPSE_CAP',
                level: 'Critical',
                factor: 'structuralCoherence',
                message: `Structural coherence (${round(universe.structuralCoherence, 1)}%) is approaching the 20% collapse override (forces USI <= 19 Collapse risk).`,
                estimatedLeadTimeSeconds: null
            });
        }
    }

    // 2. Stress exceeding or nearing stressTolerance (irreversible cumulativeDamage warning)
    if (excessStress > 0) {
        warnings.push({
            code: 'STRESS_EXCEEDS_TOLERANCE',
            level: excessStress > 20 ? 'Critical' : 'High',
            factor: 'boundaryStress',
            message: `Boundary stress (${round(universe.boundaryStress, 1)}%) exceeds stress tolerance (${universe.stressTolerance}%) by ${round(excessStress, 1)} pts — irreversible cumulative damage is actively accruing.`,
            estimatedLeadTimeSeconds: 0
        });
    } else if (excessStress > -10 && universe.boundaryStress > 30) {
        warnings.push({
            code: 'STRESS_APPROACHING_TOLERANCE',
            level: 'Moderate',
            factor: 'boundaryStress',
            message: `Boundary stress (${round(universe.boundaryStress, 1)}%) is within ${round(Math.abs(excessStress), 1)} pts of stress tolerance (${universe.stressTolerance}%).`,
            estimatedLeadTimeSeconds: null
        });
    }

    // 3. Trajectory / Threshold crossing early warning
    if (
        trend.secondsToNextThreshold !== null &&
        trend.secondsToNextThreshold <= 25
    ) {
        const targetClass = status(trend.nextThreshold - 0.1);
        warnings.push({
            code: 'PROJECTED_BAND_DOWNGRADE',
            level: trend.nextThreshold <= 40 ? 'Critical' : trend.nextThreshold <= 60 ? 'High' : 'Moderate',
            factor: 'stabilityTrend',
            message: `At current deterioration rate (${round(trend.rate, 2)} pts/s), stability will cross below ${trend.nextThreshold}% into "${targetClass}" in ~${trend.secondsToNextThreshold}s.`,
            estimatedLeadTimeSeconds: trend.secondsToNextThreshold
        });
    }

    // 4. Interdimensional contagion & geometric overlap warning
    if (universe.proximityIndex > 65 || universe.instabilityPropagation > 10) {
        warnings.push({
            code: 'INTERDIMENSIONAL_CONTAGION_RISK',
            level: universe.instabilityPropagation > 20 || universe.proximityIndex > 85 ? 'High' : 'Moderate',
            factor: 'instabilityPropagation',
            message: `Strong neighbour coupling detected (proximity ${round(universe.proximityIndex, 1)}%, resonance ${round(universe.frequencyResonance, 1)}%, incoming propagation ${round(universe.instabilityPropagation, 1)}%).`,
            estimatedLeadTimeSeconds: null
        });
    }

    // 5. Severe energy or temporal excursion warning while USI still looks >= 80
    const eDev = Math.abs(universe.energyDensity / universe.baseEnergy - 1) * 100;
    if (universe.stability >= 80 && (eDev > 18 || Math.abs(universe.temporalDrift) > 2.5)) {
        warnings.push({
            code: 'PRE_INSTABILITY_EXCURSION',
            level: 'Moderate',
            factor: eDev > 18 ? 'energyDensity' : 'temporalDrift',
            message: `Early precursor detected while overall USI is still Stable (${round(universe.stability, 1)}%): ${
                eDev > 18
                    ? `energy density deviates ${round(eDev, 1)}% from baseline`
                    : `temporal drift is ${round(universe.temporalDrift, 2)}s`
            }.`,
            estimatedLeadTimeSeconds: null
        });
    }

    const rankOrder = { Critical: 3, High: 2, Moderate: 1, Low: 0 };
    return warnings.sort((a, b) => rankOrder[b.level] - rankOrder[a.level]);
}

// Generate targeted, actionable corrective recommendations justified by Phase 1 equations.
export function generateRecommendations(universe, rootCauses, overrides) {
    const recommendations = [];
    const seen = new Set();
    const addRec = (rec) => {
        if (!seen.has(rec.id)) {
            seen.add(rec.id);
            recommendations.push(rec);
        }
    };

    const excessStress = Math.max(0, universe.boundaryStress - universe.stressTolerance);
    const eRatio = universe.energyDensity / universe.baseEnergy;

    if (
        universe.boundaryIntegrity < 82 ||
        universe.riftDensity > 8 ||
        universe.entropy > 22 ||
        overrides.overrideTriggered
    ) {
        addRec({
            id: 'APPLY_RECOVERY_PULSE',
            priority: universe.boundaryIntegrity < 45 ? 'Immediate' : 'High',
            targetCategory: 'boundary',
            targetFactors: ['boundaryIntegrity', 'riftDensity', 'entropy', 'boundaryPermeability'],
            suggestedIntervention: 'recover',
            action: 'Trigger a Recovery Pulse (`recover`) to restore +18% boundary integrity, seal -12% rift density, and purge -14% entropy.',
            expectedEffect: universe.boundaryIntegrity < 40
                ? 'Lifts boundaryIntegrity toward/above the 40% hard USI cap and cuts boundaryPermeability, immediately curbing leakage and neighbour interference.'
                : 'Strengthens dimensional barrier thickness, lowers permeability, and reduces entropy-driven structural decay.'
        });
    }

    if (eRatio > 1.12 || universe.energyImbalance > 3.0) {
        addRec({
            id: 'COUNTER_ENERGY_SURGE',
            priority: excessStress > 10 ? 'Immediate' : 'High',
            targetCategory: 'energy',
            targetFactors: ['energyDensity', 'energyImbalance', 'boundaryStress', 'expansionRate'],
            suggestedIntervention: 'drain',
            action: 'Apply controlled Energy Drain (`drain`, -9 EU/s) or allow natural 0.45*(E_base - E) dissipation without further surge injections.',
            expectedEffect: 'Reduces energyDeviation, cutting boundaryStress (-0.70*eDev), halting outward radius expansion (-0.018*dE), and slowing entropy growth.'
        });
    } else if (eRatio < 0.88 || universe.energyImbalance < -3.0) {
        addRec({
            id: 'REPLENISH_ENERGY_DEFICIT',
            priority: 'High',
            targetCategory: 'energy',
            targetFactors: ['energyDensity', 'energyImbalance', 'timelineDivergence'],
            suggestedIntervention: 'surge',
            action: 'Inject a controlled Energy Surge (`surge`, +12 EU/s) to restore energy density toward baseline (' + universe.baseEnergy + ' EU).',
            expectedEffect: 'Eliminates negative energy deviation penalty, stops radius contraction, and reduces energy-induced timeline divergence.'
        });
    }

    if (excessStress > 0) {
        addRec({
            id: 'RELIEVE_EXCESS_BOUNDARY_STRESS',
            priority: 'Immediate',
            targetCategory: 'structural',
            targetFactors: ['boundaryStress', 'cumulativeDamage', 'structuralCoherence'],
            suggestedIntervention: 'recover',
            action: `Reduce boundaryStress (${round(universe.boundaryStress, 1)}%) below profile stressTolerance (${universe.stressTolerance}%) by damping energy deviation, expansion, and incoming interference.`,
            expectedEffect: 'Halts irreversible cumulativeDamage (+0.025*excess/s) so structuralCoherence can heal toward (100 - cumulativeDamage).'
        });
    }

    if (universe.interdimensionalInterference > 14 || universe.instabilityPropagation > 6) {
        addRec({
            id: 'DECOUPLE_NEIGHBOUR_CONTAGION',
            priority: universe.instabilityPropagation > 15 ? 'High' : 'Moderate',
            targetCategory: 'interdimensional',
            targetFactors: ['interdimensionalInterference', 'instabilityPropagation', 'frequencyResonance', 'proximityIndex'],
            suggestedIntervention: 'recover',
            action: 'Stabilise and seal high-permeability neighbouring universes (`recover` on the unstable neighbour) and avoid Resonance Shift (`resonance`) while in close proximity.',
            expectedEffect: 'Lowers neighbour outgoing influence 35*coupling*(E/E_base)*(0.12 + perm/100) and cuts incoming instabilityPropagation.'
        });
    }

    if (Math.abs(universe.temporalDrift) > 0.8 || universe.timelineDivergence > 12) {
        addRec({
            id: 'ALLOW_TEMPORAL_RELAXATION',
            priority: universe.profile === 'Temporal sensitivity' ? 'High' : 'Moderate',
            targetCategory: 'temporal',
            targetFactors: ['temporalDrift', 'timelineDivergence', 'temporalSynchronisation'],
            suggestedIntervention: null,
            action: `Avoid temporal shocks and suppress energy/interference noise while clock feedback (-${universe.temporalRecoveryRate} * temporalDrift) re-synchronises local time.`,
            expectedEffect: `Exponentially decays temporalDrift toward 0s (characteristic relaxation time ~${round(1 / Math.max(0.01, universe.temporalRecoveryRate), 1)}s) and restores neighbour clock synchronisation.`
        });
    }

    if (Math.abs(universe.expansionRate) > 0.3 || norm(universe.velocity) > 1.2) {
        addRec({
            id: 'DAMP_SPATIAL_KINEMATICS',
            priority: 'Moderate',
            targetCategory: 'spatial',
            targetFactors: ['expansionRate', 'velocity', 'proximityIndex'],
            suggestedIntervention: null,
            action: 'Avoid spatial impulses and expansion shocks; allow velocity drag (-0.045*v) and radius restoring force (-0.11*(r - r_base)) to settle geometry.',
            expectedEffect: 'Reduces 10*|expansionRate| boundary stress load and lowers collision/overlap proximity surges.'
        });
    }

    if (recommendations.length === 0) {
        addRec({
            id: 'MAINTAIN_NOMINAL_EQUILIBRIUM',
            priority: 'Low',
            targetCategory: 'energy',
            targetFactors: [],
            suggestedIntervention: null,
            action: 'Maintain passive monitoring; no corrective intervention required.',
            expectedEffect: 'Natural self-healing and equilibrium restoring flows keep all six USI categories within nominal bounds.'
        });
    }

    return recommendations;
}

// Build a clear natural-language diagnostic explanation grounded in the model's physics.
export function explainInstability(universe, categories, trend, overrides, criticalFactors, rootCauses) {
    const health = status(universe.stability);
    const topCategory = categories[0];

    if (universe.stability >= 85 && trend.direction !== 'Deteriorating' && !overrides.overrideTriggered) {
        return `${universe.name} (${universe.id}, ${universe.profile}) is operating stably at ${round(universe.stability, 1)}% USI (${trend.direction.toLowerCase()} trend ${round(trend.rate, 2)} pts/s). Minor residual variance is led by ${topCategory.category} (${round(topCategory.score, 1)}%), well within safe tolerance.`;
    }

    const parts = [
        `${universe.name} (${universe.id}) is classified as "${health}" at ${round(universe.stability, 1)}% USI with a ${trend.direction.toLowerCase()} trajectory (${trend.rate >= 0 ? '+' : ''}${round(trend.rate, 2)} pts/s, ${trend.phase.toLowerCase()}).`
    ];

    if (overrides.overrideActive) {
        const reasons = overrides.activeOverrides.map(o => `${o.factor}=${o.value}% < ${o.threshold}% (cap ${o.cap}%)`).join('; ');
        parts.push(`A hard safety override is actively clamping the weighted category score from ${round(overrides.weightedScore, 1)}% down to ${round(overrides.finalStability, 1)}% due to ${reasons}.`);
    } else if (topCategory && topCategory.contribution > 0.5) {
        const second = categories[1];
        parts.push(
            `Weighted USI loss is driven primarily by ${topCategory.category} (score ${round(topCategory.score, 1)}%, deducting ${round(topCategory.contribution, 2)} USI pts)` +
            (second && second.contribution > 0.5 ? ` followed by ${second.category} (${round(second.score, 1)}%, -${round(second.contribution, 2)} USI pts).` : '.')
        );
    }

    if (criticalFactors.length > 0) {
        const topFactors = criticalFactors
            .slice(0, 3)
            .map(f => `${f.factor} (${f.scalarValue} ${f.unit}, severity ${f.severityScore})`)
            .join(', ');
        parts.push(`Top destabilising factors: ${topFactors}.`);
    }

    if (rootCauses.length > 0) {
        parts.push(`Primary root cause: ${rootCauses[0].cause} — ${rootCauses[0].causalChain}.`);
    }

    return parts.join(' ');
}

// Main monitoring function.
export function monitorUniverse(universe, time) {
    const categories = analyseCategories(universe);
    const trend = analyseTrend(universe);
    const overrides = analyseOverrides(universe);
    const criticalFactors = rankCriticalFactors(universe);
    const rootCauses = identifyRootCauses(universe);
    const warnings = generateWarnings(universe, trend, overrides);
    const recommendations = generateRecommendations(universe, rootCauses, overrides);
    const explanation = explainInstability(
        universe,
        categories,
        trend,
        overrides,
        criticalFactors,
        rootCauses
    );

    return {
        universeId: universe.id,
        universeName: universe.name,
        profile: universe.profile,
        time,

        stability: universe.stability,
        health: status(universe.stability),

        factors: extractFactors(universe),
        categoryAnalysis: categories,
        overrides,

        weakestCategory: categories[0]?.category,
        trend,

        criticalFactors,
        rootCauses,
        warnings,
        recommendations,
        explanation
    };
}

// Monitor every universe in the existing engine.
export function monitorAll(universes, time) {
    return universes.map(
        universe => monitorUniverse(universe, time)
    );
}

// NEXUS — PHASE 3: AI ANOMALY DETECTION
// File: src/anomaly.js

/*
ALGORITHM & LIMITATIONS OVERVIEW:

1. Hybrid Unsupervised Architecture:
   - Per-universe Isolation Forest (48 randomised isolation trees, subsample size <= 128,
     deterministic LCG PRNG) trained on standardised dynamic features + 1-step temporal
     feature derivatives (deltas) to capture multivariable geometric & dynamical anomalies.
   - Robust Univariate Detector using Median & Median Absolute Deviation (MAD, scaled by
     1.4826) with adaptive noise floors so near-constant or fixed profile features
     (selfHealingCapacity, stressTolerance, temporalRecoveryRate) never divide by ~0.
   - Regularised Multivariable Energy / Mahalanobis Distance across dynamic factor groups
     to detect subtle correlated shifts across multiple variables simultaneously.

2. Normal Drift & Contamination Handling:
   - Spatial coordinates (positionX, positionY) drift continuously during normal orbital
     motion; they are retained in extractFeatures() per contract, while the ML model
     evaluates their step-to-step kinematic deltas ( sudden teleport / wall-bounce /
     impulse shifts ) rather than flagging normal orbital traversal as anomalous.
   - Contamination Guard: confirmed moderate/high/critical anomalous readings are down-
     weighted / quarantined from overwriting the clean reference window, while a bounded
     streak escape allows gradual adaptation if a new steady regime persists indefinitely.

3. Limitations:
   - Cold-Start Window: requires MIN_SAMPLES (40 steps = 10.0 simulated seconds) per
     universe to learn its profile-specific baseline before activating detection.
   - Early Injection Blindness: if a disturbance is injected during the first 10 seconds
     (before ready === true), those samples enter the initial baseline window.
   - Synthetic Threshold Calibration: decision thresholds are calibrated on the six
     Phase 1 universe profiles and deterministic physics equations; extreme custom
     modifications to physics coefficients would require threshold re-tuning.
*/

import { FACTORS, DT, norm, clamp, seededRandom } from './model.js';
import { Engine } from './engine.js';

// Historical data and cached Isolation Forest models stored separately per universe.
const histories = new Map();
const cleanBaselines = new Map();
const forestCache = new Map();
const anomalyStreaks = new Map();

const MAX_HISTORY = 300;
const MIN_SAMPLES = 40;
const RETRAIN_INTERVAL = 12;
const NUM_TREES = 48;
const SUBSAMPLE_SIZE = 128;

// Structural / profile-constant factors and smooth orbital coordinates need tailored handling.
const STATIC_PROFILE_FEATURES = new Set([
    'selfHealingCapacity',
    'stressTolerance',
    'temporalRecoveryRate'
]);

const SPATIAL_COORDINATE_FEATURES = new Set([
    'positionX',
    'positionY',
    'positionZ'
]);

// Domain-calibrated minimum scale floors prevent near-constant features from blowing up Z-scores
// under normal floating-point jitter or gentle orbital approach.
const FEATURE_NOISE_FLOOR = {
    energyDensity: 0.45,
    energyFluctuation: 0.18,
    energyImbalance: 0.45,
    entropy: 0.60,
    energyLeakage: 0.03,
    positionX: 8.0,
    positionY: 8.0,
    positionZ: 8.0,
    velocity: 0.08,
    acceleration: 0.008,
    gravitationalDistortion: 1.2,
    expansionRate: 0.04,
    boundaryIntegrity: 0.60,
    boundaryThickness: 0.06,
    boundaryStress: 1.10,
    riftDensity: 0.35,
    boundaryPermeability: 0.65,
    temporalDrift: 0.06,
    temporalFluctuation: 0.35,
    timelineDivergence: 0.45,
    temporalSynchronisation: 0.80,
    temporalRecoveryRate: 0.01,
    dimensionalFrequency: 0.008,
    frequencyResonance: 2.2,
    interdimensionalInterference: 0.90,
    proximityIndex: 2.5,
    instabilityPropagation: 0.40,
    structuralCoherence: 0.45,
    selfHealingCapacity: 0.01,
    stressTolerance: 0.5,
    cumulativeDamage: 0.15,
    stabilityTrend: 0.12
};

const FACTOR_LABELS = new Map([
    ['positionX', 'Spatial position X'],
    ['positionY', 'Spatial position Y'],
    ['positionZ', 'Spatial position Z']
]);
const FACTOR_CATEGORIES = new Map([
    ['positionX', 'spatial'],
    ['positionY', 'spatial'],
    ['positionZ', 'spatial']
]);
for (const group of FACTORS) {
    for (const [key, label] of group.items) {
        FACTOR_LABELS.set(key, label);
        FACTOR_CATEGORIES.set(key, group.key);
    }
}

const round = (n, d = 4) => (Number.isFinite(n) ? Number(n.toFixed(d)) : 0);

// Convert all 30 factors into 31 numerical features (position split into positionX, positionY).
export function extractFeatures(universe) {
    const features = {};

    for (const group of FACTORS) {
        for (const [key] of group.items) {
            const value = universe[key];

            if (key === 'position') {
                // Preserve spatial coordinates separately (include Z when operating in true 3D mode).
                features.positionX = value.x;
                features.positionY = value.y;
                if (value.z !== 0) {
                    features.positionZ = value.z;
                }
            } else if (
                value !== null &&
                typeof value === 'object'
            ) {
                features[key] = norm(value);
            } else {
                features[key] = value;
            }
        }
    }

    return features;
}

// Store historical feature data with baseline contamination protection.
export function collectData(universe, time, options = {}) {
    if (!histories.has(universe.id)) {
        histories.set(universe.id, []);
    }
    if (!cleanBaselines.has(universe.id)) {
        cleanBaselines.set(universe.id, []);
    }

    const history = histories.get(universe.id);
    const clean = cleanBaselines.get(universe.id);

    // Avoid recording duplicate simulation steps.
    if (history.at(-1)?.time === time) return;

    const features = extractFeatures(universe);
    const prevRow = history.at(-1) || null;
    const deltas = {};
    for (const key of Object.keys(features)) {
        deltas[key] = prevRow
            ? features[key] - prevRow.features[key]
            : 0;
    }

    const entry = {
        time,
        features,
        deltas,
        stability: universe.stability
    };

    history.push(entry);
    if (history.length > MAX_HISTORY) {
        history.shift();
    }

    // Contamination protection:
    // During cold start (< MIN_SAMPLES) we always populate the clean baseline.
    // Afterwards, only admit clean readings (or force subtle adaptation if a streak > 160 steps).
    const streak = anomalyStreaks.get(universe.id) || 0;
    const isContaminated = Boolean(options.isAnomalous) && streak < 160;

    if (clean.length < MIN_SAMPLES || !isContaminated) {
        clean.push(entry);
        if (clean.length > MAX_HISTORY) {
            clean.shift();
        }
    }
}

// Statistical helpers (mean, std, median, MAD).
function mean(values) {
    return values.reduce((a, b) => a + b, 0)
        / Math.max(1, values.length);
}

function standardDeviation(values) {
    const average = mean(values);

    return Math.sqrt(
        mean(values.map(v => (v - average) ** 2))
    );
}

function median(values) {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
        ? 0.5 * (sorted[mid - 1] + sorted[mid])
        : sorted[mid];
}

function robustScale(values, floor = 1e-4) {
    const med = median(values);
    const absDevs = values.map(v => Math.abs(v - med));
    const mad = 1.4826 * median(absDevs);
    const std = standardDeviation(values);
    // Combine MAD with dampened std so bimodal orbital swings don't collapse MAD to 0,
    // while outliers still have bounded leverage, and enforce domain noise floor.
    return {
        center: med,
        mean: mean(values),
        std,
        mad,
        scale: Math.max(floor, mad, 0.65 * std)
    };
}

// Average path length c(n) of unsuccessful search in a Binary Search Tree (Liu et al., 2008).
function cFactor(n) {
    if (n <= 1) return 0;
    if (n === 2) return 1;
    const H = Math.log(n - 1) + 0.5772156649;
    return 2 * H - (2 * (n - 1)) / n;
}

// Build a single randomised Isolation Tree over dense feature vectors.
function buildIsolationTree(points, depth, maxDepth, rng) {
    const n = points.length;
    if (n <= 1 || depth >= maxDepth) {
        return { size: n, leaf: true };
    }

    const dims = points[0].length;
    // Try up to 6 random feature dimensions to find a non-degenerate split.
    for (let attempt = 0; attempt < 6; attempt++) {
        const attr = Math.floor(rng() * dims);
        let minV = Infinity;
        let maxV = -Infinity;
        for (let i = 0; i < n; i++) {
            const v = points[i][attr];
            if (v < minV) minV = v;
            if (v > maxV) maxV = v;
        }
        if (maxV - minV > 1e-7) {
            const split = minV + rng() * (maxV - minV);
            const left = [];
            const right = [];
            for (let i = 0; i < n; i++) {
                if (points[i][attr] < split) left.push(points[i]);
                else right.push(points[i]);
            }
            if (left.length > 0 && right.length > 0) {
                return {
                    leaf: false,
                    attr,
                    split,
                    left: buildIsolationTree(left, depth + 1, maxDepth, rng),
                    right: buildIsolationTree(right, depth + 1, maxDepth, rng)
                };
            }
        }
    }

    return { size: n, leaf: true };
}

function pathLength(point, node, depth = 0) {
    if (node.leaf) {
        return depth + cFactor(node.size);
    }
    if (point[node.attr] < node.split) {
        return pathLength(point, node.left, depth + 1);
    }
    return pathLength(point, node.right, depth + 1);
}

// Build standardized feature vector + baseline statistics for a universe's clean history.
function fitUniverseModel(universeId, referenceRows) {
    const sampleKeys = Object.keys(referenceRows[0].features);
    const activeKeys = sampleKeys.filter(
        k => !STATIC_PROFILE_FEATURES.has(k) && !SPATIAL_COORDINATE_FEATURES.has(k)
    );

    const stats = {};
    const deltaStats = {};

    for (const key of sampleKeys) {
        const vals = referenceRows.map(r => r.features[key]).filter(Number.isFinite);
        const dVals = referenceRows.slice(1).map(r => r.deltas[key]).filter(Number.isFinite);
        const floor = FEATURE_NOISE_FLOOR[key] ?? 0.05;
        stats[key] = robustScale(vals, floor);
        deltaStats[key] = robustScale(
            dVals.length > 4 ? dVals : [0],
            Math.max(floor * 0.25, 0.01)
        );
    }

    // Encode each historical row into a normalised vector combining state z-values and kinematic deltas.
    const encode = (features, deltas) => {
        const vec = [];
        for (const key of activeKeys) {
            const st = stats[key];
            vec.push(clamp((features[key] - st.center) / st.scale, -25, 25));
        }
        // Include step-to-step velocity/position/energy/boundary jump features to catch abrupt shocks immediately.
        for (const dKey of [
            'energyDensity',
            'boundaryIntegrity',
            'temporalDrift',
            'velocity',
            'dimensionalFrequency',
            'expansionRate',
            'positionX',
            'positionY',
            ...(deltaStats.positionZ ? ['positionZ'] : [])
        ]) {
            const dst = deltaStats[dKey];
            const dv = deltas ? (deltas[dKey] ?? 0) : 0;
            vec.push(clamp((dv - dst.center) / dst.scale, -25, 25));
        }
        return vec;
    };

    const matrix = referenceRows.map(r => encode(r.features, r.deltas));

    // Train deterministic Isolation Forest on the normalised matrix.
    const seedBase = [...universeId].reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 1337);
    const rng = seededRandom(seedBase + referenceRows.length);
    const subSize = Math.min(SUBSAMPLE_SIZE, matrix.length);
    const maxDepth = Math.max(4, Math.ceil(Math.log2(subSize)));
    const trees = [];

    for (let t = 0; t < NUM_TREES; t++) {
        const sample = [];
        for (let i = 0; i < subSize; i++) {
            sample.push(matrix[Math.floor(rng() * matrix.length)]);
        }
        trees.push(buildIsolationTree(sample, 0, maxDepth, rng));
    }

    const cn = Math.max(1e-6, cFactor(subSize));
    const scoreVector = (vec) => {
        let totalDepth = 0;
        for (let t = 0; t < trees.length; t++) {
            totalDepth += pathLength(vec, trees[t], 0);
        }
        const avgDepth = totalDepth / trees.length;
        // Standard Isolation Forest anomaly score s(x, n) = 2^(-E(h(x)) / c(n)) in (0, 1].
        return 2 ** (-avgDepth / cn);
    };

    // Calibrate the distribution of Isolation Forest scores and multivariable Mahalanobis distances on the clean baseline.
    const baselineIfScores = matrix.map(scoreVector);
    const baselineMahal = matrix.map(v => Math.sqrt(mean(v.map(z => z * z))));

    return {
        trainedCount: referenceRows.length,
        lastTrainedTime: referenceRows.at(-1)?.time ?? 0,
        activeKeys,
        stats,
        deltaStats,
        encode,
        scoreVector,
        ifStats: robustScale(baselineIfScores, 0.025),
        mahalStats: robustScale(baselineMahal, 0.18)
    };
}

function getOrTrainModel(universeId, referenceRows) {
    const cached = forestCache.get(universeId);
    if (
        cached &&
        referenceRows.length - cached.trainedCount < RETRAIN_INTERVAL &&
        referenceRows.at(-1)?.time >= cached.lastTrainedTime
    ) {
        return cached;
    }
    const model = fitUniverseModel(universeId, referenceRows);
    forestCache.set(universeId, model);
    return model;
}

// Hybrid ML + Robust Multivariate & Univariate Anomaly Detection.
export function detectAnomaly(universe, time) {
    const history = histories.get(universe.id) || [];
    const clean = cleanBaselines.get(universe.id) || history;
    const referenceRows = clean.length >= MIN_SAMPLES ? clean : history;
    const current = extractFeatures(universe);

    if (referenceRows.length < MIN_SAMPLES) {
        return {
            universeId: universe.id,
            universeName: universe.name,
            profile: universe.profile,
            time,
            anomalyDetected: false,
            anomalyScore: null,
            severity: 'Learning',
            anomalousFactors: [],
            multivariableScore: null,
            isolationScore: null,
            earlyWarning: false,
            warning: `Collecting baseline data (${referenceRows.length}/${MIN_SAMPLES} samples)`,
            explanation: `Learning normal dynamical baseline for ${universe.name} (${universe.profile}); ${MIN_SAMPLES - referenceRows.length} more simulation steps required.`,
            ready: false
        };
    }

    const model = getOrTrainModel(universe.id, referenceRows);
    const prevRow = history.at(-1) || referenceRows.at(-1);
    const currentDeltas = {};
    for (const [k, v] of Object.entries(current)) {
        currentDeltas[k] = prevRow ? v - prevRow.features[k] : 0;
    }

    // 1. Evaluate per-factor robust z-scores and step-change shock z-scores.
    const anomalousFactors = [];
    const categoryMaxZ = {};

    for (const [key, value] of Object.entries(current)) {
        if (!Number.isFinite(value)) continue;
        if (STATIC_PROFILE_FEATURES.has(key)) {
            // Static profile parameters only trigger if externally tampered with.
            const st = model.stats[key];
            if (Math.abs(value - st.center) > 1e-4) {
                anomalousFactors.push({
                    factor: key,
                    label: FACTOR_LABELS.get(key) || key,
                    category: FACTOR_CATEGORIES.get(key) || 'structural',
                    value: round(value, 4),
                    expected: round(st.center, 4),
                    zScore: 10,
                    delta: round(currentDeltas[key], 4),
                    reason: 'Unexpected mutation of fixed profile parameter'
                });
            }
            continue;
        }

        const st = model.stats[key];
        const dst = model.deltaStats[key];

        // For smooth spatial coordinates, evaluate kinematic step jumps (teleport / wall reflection / impulse)
        // rather than flagging normal orbital traversal across the plane.
        const stateZ = SPATIAL_COORDINATE_FEATURES.has(key)
            ? 0
            : Math.abs(value - st.center) / st.scale;

        const deltaZ = Math.abs(currentDeltas[key] - dst.center) / Math.max(dst.scale * 1.35, FEATURE_NOISE_FLOOR[key] * 0.30 || 0.02);

        const effectiveZ = SPATIAL_COORDINATE_FEATURES.has(key)
            ? deltaZ * 0.75
            : Math.max(stateZ, deltaZ * 0.72);

        const cat = FACTOR_CATEGORIES.get(key) || 'other';
        categoryMaxZ[cat] = Math.max(categoryMaxZ[cat] || 0, effectiveZ);

        // Adaptive threshold: slightly higher for interdimensional proximity/resonance that smoothly vary in orbit.
        const threshold = ['proximityIndex', 'frequencyResonance', 'gravitationalDistortion'].includes(key)
            ? 4.2
            : 3.4;

        if (effectiveZ > threshold) {
            const direction = value >= st.center ? 'above' : 'below';
            const shockDriven = deltaZ * 0.72 > stateZ;
            anomalousFactors.push({
                factor: key,
                label: FACTOR_LABELS.get(key) || key,
                category: cat,
                value: round(value, 4),
                expected: round(st.center, 4),
                zScore: round(effectiveZ, 3),
                stateZScore: round(stateZ, 3),
                rateZScore: round(deltaZ, 3),
                delta: round(currentDeltas[key], 4),
                reason: shockDriven
                    ? `Abrupt step change (${currentDeltas[key] >= 0 ? '+' : ''}${round(currentDeltas[key], 3)} in ${DT}s, rate-Z ${round(deltaZ, 1)})`
                    : `Value ${round(value, 2)} is ${round(stateZ, 1)} robust-sigma ${direction} baseline (${round(st.center, 2)})`
            });
        }
    }

    anomalousFactors.sort((a, b) => b.zScore - a.zScore);

    // 2. Evaluate Isolation Forest score & Multivariable Mahalanobis score.
    const encodedVec = model.encode(current, currentDeltas);
    const rawIfScore = model.scoreVector(encodedVec);
    const ifExcessZ = Math.max(0, (rawIfScore - model.ifStats.center) / model.ifStats.scale);

    const rawMahal = Math.sqrt(mean(encodedVec.map(z => z * z)));
    const mahalExcessZ = Math.max(0, (rawMahal - model.mahalStats.center) / model.mahalStats.scale);

    const affectedCategories = Object.values(categoryMaxZ).filter(z => z > 2.6).length;

    //Genuine multivariable anomaly trigger: multiple correlated features/categories shift together
    // so both Isolation Forest and Mahalanobis distance spike even if single-factor Z-scores are moderate.
    const multivariableAnomaly =
        (ifExcessZ > 3.3 && mahalExcessZ > 3.1 && affectedCategories >= 2) ||
        (mahalExcessZ > 4.2 && affectedCategories >= 2);

    // If multivariable anomaly fired without an individual factor crossing 3.4, surface the top 3 contributing factors.
    if (multivariableAnomaly && anomalousFactors.length === 0) {
        const rankedContributors = model.activeKeys
            .map(key => {
                const st = model.stats[key];
                const z = Math.abs(current[key] - st.center) / st.scale;
                return {
                    factor: key,
                    label: FACTOR_LABELS.get(key) || key,
                    category: FACTOR_CATEGORIES.get(key) || 'other',
                    value: round(current[key], 4),
                    expected: round(st.center, 4),
                    zScore: round(z, 3),
                    stateZScore: round(z, 3),
                    rateZScore: 0,
                    delta: round(currentDeltas[key], 4),
                    reason: 'Correlated multivariable shift detected by Isolation Forest + Mahalanobis model'
                };
            })
            .filter(item => item.zScore > 2.0)
            .sort((a, b) => b.zScore - a.zScore)
            .slice(0, 3);

        anomalousFactors.push(...rankedContributors);
    }

    const anomalyDetected = anomalousFactors.length > 0 || multivariableAnomaly;

    // 3. Composite Anomaly Severity Score (0 - 100) combining top factor Z, multivariable Mahalanobis, and Isolation Forest.
    const topZ = anomalousFactors[0]?.zScore || 0;
    const univariateComponent = topZ > 0 ? clamp((topZ - 2.2) * 11.5, 0, 100) : 0;
    const multivariableComponent = clamp(mahalExcessZ * 10.5 + ifExcessZ * 7.5, 0, 100);
    const breadthBonus = Math.min(18, Math.max(0, anomalousFactors.length - 1) * 3.5);

    const rawComposite = anomalyDetected
        ? Math.max(
            25,
            0.55 * Math.max(univariateComponent, multivariableComponent) +
            0.35 * Math.min(univariateComponent, multivariableComponent) +
            breadthBonus
        )
        : clamp(0.4 * multivariableComponent, 0, 22);

    const anomalyScore = round(clamp(rawComposite, 0, 100), 2);

    const severity =
        !anomalyDetected ? 'Normal' :
        anomalyScore >= 80 ? 'Critical' :
        anomalyScore >= 60 ? 'High' :
        'Moderate';

    // Early warning flag: anomaly is caught BEFORE overall USI drops below the Stable band (80%).
    const earlyWarning = anomalyDetected && universe.stability >= 80;

    let warning = 'No anomaly detected';
    if (anomalyDetected) {
        const leadFactors = anomalousFactors.slice(0, 3).map(f => f.factor).join(', ');
        if (earlyWarning) {
            warning = `EARLY WARNING (${severity}): Abnormal multivariable signature in [${leadFactors}] detected while USI is still Stable (${round(universe.stability, 1)}%)`;
        } else {
            warning = `${severity} anomaly detected across ${anomalousFactors.length} factor(s) [${leadFactors}]`;
        }
    }

    const explanation = anomalyDetected
        ? `${universe.name} deviated from its learned "${universe.profile}" baseline (Isolation score ${round(rawIfScore, 3)}, Mahalanobis ${round(rawMahal, 2)}, composite ${anomalyScore}/100). Primary anomalous signals: ${anomalousFactors.slice(0, 3).map(f => `${f.factor}=${f.value} (expected ~${f.expected}, z=${f.zScore})`).join('; ')}.`
        : `${universe.name} remains consistent with its learned "${universe.profile}" baseline (Isolation score ${round(rawIfScore, 3)}, composite ${anomalyScore}/100).`;

    return {
        universeId: universe.id,
        universeName: universe.name,
        profile: universe.profile,
        time,

        anomalyDetected,
        anomalyScore,
        severity,

        anomalousFactors,

        multivariableAnomaly,
        multivariableScore: round(clamp(multivariableComponent, 0, 100), 2),
        isolationScore: round(rawIfScore, 4),
        earlyWarning,

        warning,
        explanation,
        ready: true
    };
}

// Analyse all universes per step: detect first, then update history with contamination guard.
export function detectAll(universes, time) {
    return universes.map(universe => {
        // Detect first so the current reading does not influence its own baseline.
        const result = detectAnomaly(universe, time);

        if (result.ready) {
            const prevStreak = anomalyStreaks.get(universe.id) || 0;
            anomalyStreaks.set(
                universe.id,
                result.anomalyDetected ? prevStreak + 1 : 0
            );
        }

        collectData(universe, time, {
            isAnomalous: result.anomalyDetected && result.anomalyScore >= 35
        });

        return result;
    });
}

// Clear all learned baselines, trees, and streaks when simulation is reset.
export function resetAnomalyDetector() {
    histories.clear();
    cleanBaselines.clear();
    forestCache.clear();
    anomalyStreaks.clear();
}

// Evaluate Precision, Recall, F1-score, False Positive Rate, and Early-Warning Detection Delay
// across synthetic labelled disturbance scenarios generated directly via Phase 1's Engine class.
export function evaluateAnomalyDetector(options = {}) {
    const seeds = options.seeds || [42, 77, 105];
    const warmupSteps = options.warmupSteps || 80; // 20s normal baseline
    const postEventSteps = options.postEventSteps || 36; // 9s active anomaly window

    const scenarios = [
        { target: 'U-01', events: ['surge'], label: 'Energy surge on Balanced Astra' },
        { target: 'U-01', events: ['surge', 'expansion'], label: 'Compound surge + expansion on Astra' },
        { target: 'U-02', events: ['drain'], label: 'Energy drain on High-energy Vega' },
        { target: 'U-05', events: ['rift'], label: 'Dimensional rift on Fragile-boundary Nova' },
        { target: 'U-04', events: ['temporal'], label: 'Temporal shock on Temporal-sensitive Lyra' },
        { target: 'U-03', events: ['impulse'], label: 'Spatial impulse on Resilient Orion' },
        { target: 'U-06', events: ['expansion'], label: 'Expansion shock on Highly-coupled Helios' },
        { target: 'U-06', events: ['resonance'], label: 'Resonance shift on Highly-coupled Helios' },
        { target: null, events: [], label: 'Control scenario (no disturbance)' }
    ];

    // Snapshot any live runtime state so evaluation never corrupts an active session.
    const savedHistories = new Map(histories);
    const savedClean = new Map(cleanBaselines);
    const savedForest = new Map(forestCache);
    const savedStreaks = new Map(anomalyStreaks);

    let tp = 0;
    let fp = 0;
    let tn = 0;
    let fn = 0;
    const detectionDelays = [];
    const earlyWarningLeadTimes = [];
    const scenarioReports = [];

    try {
        for (const seed of seeds) {
            for (const sc of scenarios) {
                resetAnomalyDetector();
                const engine = new Engine(seed);

                // 1. Warmup / Normal operation window (negative labels once ready === true)
                let controlFalsePositives = 0;
                let controlNegatives = 0;

                for (let step = 0; step < warmupSteps; step++) {
                    engine.step();
                    const results = detectAll(engine.universes, engine.time);
                    for (const res of results) {
                        if (!res.ready) continue;
                        controlNegatives++;
                        if (res.anomalyDetected) {
                            fp++;
                            controlFalsePositives++;
                        } else {
                            tn++;
                        }
                    }
                }

                if (!sc.events || sc.events.length === 0) {
                    // Pure normal run for extra steps to test false positive rate during orbital motion
                    for (let step = 0; step < postEventSteps; step++) {
                        engine.step();
                        const results = detectAll(engine.universes, engine.time);
                        for (const res of results) {
                            if (!res.ready) continue;
                            controlNegatives++;
                            if (res.anomalyDetected) {
                                fp++;
                                controlFalsePositives++;
                            } else {
                                tn++;
                            }
                        }
                    }
                    scenarioReports.push({
                        seed,
                        scenario: sc.label,
                        detected: controlFalsePositives > 0,
                        falsePositives: controlFalsePositives,
                        evaluatedSamples: controlNegatives
                    });
                    continue;
                }

                // 2. Inject disturbance event(s) at t = injectionTime
                const injectionTime = engine.time;
                for (const ev of sc.events) {
                    engine.inject(sc.target, ev);
                }

                let firstDetectionTime = null;
                let firstInstabilityTime = null;
                let detectedSteps = 0;

                for (let step = 0; step < postEventSteps; step++) {
                    engine.step();
                    const targetU = engine.universes.find(u => u.id === sc.target);
                    if (firstInstabilityTime === null && targetU.stability < 80) {
                        firstInstabilityTime = engine.time;
                    }

                    const results = detectAll(engine.universes, engine.time);
                    const targetRes = results.find(r => r.universeId === sc.target);

                    if (targetRes.anomalyDetected) {
                        tp++;
                        detectedSteps++;
                        if (firstDetectionTime === null) {
                            firstDetectionTime = engine.time;
                        }
                    } else {
                        fn++;
                    }
                }

                const delaySeconds = firstDetectionTime !== null
                    ? round(firstDetectionTime - injectionTime, 2)
                    : null;

                if (delaySeconds !== null) {
                    detectionDelays.push(delaySeconds);
                    if (firstInstabilityTime !== null) {
                        earlyWarningLeadTimes.push(round(firstInstabilityTime - firstDetectionTime, 2));
                    }
                }

                scenarioReports.push({
                    seed,
                    scenario: sc.label,
                    targetUniverse: sc.target,
                    event: sc.events.join('+'),
                    detected: firstDetectionTime !== null,
                    detectionDelaySeconds: delaySeconds,
                    detectedStepsOutOfWindow: `${detectedSteps}/${postEventSteps}`,
                    earlyWarningLeadSeconds:
                        firstDetectionTime !== null && firstInstabilityTime !== null
                            ? round(firstInstabilityTime - firstDetectionTime, 2)
                            : null
                });
            }
        }
    } finally {
        // Restore runtime detector state
        resetAnomalyDetector();
        for (const [k, v] of savedHistories) histories.set(k, v);
        for (const [k, v] of savedClean) cleanBaselines.set(k, v);
        for (const [k, v] of savedForest) forestCache.set(k, v);
        for (const [k, v] of savedStreaks) anomalyStreaks.set(k, v);
    }

    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1Score = precision + recall > 0
        ? (2 * precision * recall) / (precision + recall)
        : 0;
    const falsePositiveRate = fp + tn > 0 ? fp / (fp + tn) : 0;

    const eventReports = scenarioReports.filter(r => r.event);
    const eventDetectionRate = eventReports.length > 0
        ? eventReports.filter(r => r.detected).length / eventReports.length
        : 0;

    return {
        algorithm: 'Hybrid Isolation Forest (48 trees) + Robust MAD Z-Score + Multivariable Mahalanobis Detector',
        confusionMatrix: { tp, fp, tn, fn },
        metrics: {
            precision: round(precision, 4),
            recall: round(recall, 4),
            f1Score: round(f1Score, 4),
            falsePositiveRate: round(falsePositiveRate, 4),
            scenarioDetectionRate: round(eventDetectionRate, 4),
            meanDetectionDelaySeconds: round(mean(detectionDelays), 3),
            meanEarlyWarningLeadSeconds: earlyWarningLeadTimes.length > 0
                ? round(mean(earlyWarningLeadTimes), 3)
                : 0
        },
        limitations: [
            `Cold-start learning period of ${MIN_SAMPLES} simulation steps (${MIN_SAMPLES * DT}s) before baseline is ready.`,
            'Disturbances injected during the initial 10s learning window can partially enter the baseline.',
            'Subtle resonance shifts on distant, weakly-coupled universes exhibit smaller downstream multivariable footprints than direct energy/boundary shocks.'
        ],
        scenarios: scenarioReports
    };
}

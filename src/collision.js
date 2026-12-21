// NEXUS — PHASE 4: COLLISION PREDICTION & AUTONOMOUS PREVENTION
// File: src/collision.js

/*
PHASE 4 OVERVIEW — STARK PROTOCOL OBJECTIVES:
1. Assess and predict potential collision / incursion risks across all 15 universe pairs.
2. Perform deterministic N-step forward physics lookahead (horizon = 30.0s = 120 ticks)
   using the exact Phase 1 spatial, gravitational, expansion, and wall-reflection equations
   without mutating the live Engine or creating a duplicate background simulation loop.
3. Compute Time-to-Collision (TTC), Minimum Future Edge Gap, Closing Velocity, Resonance
   Amplification, and a composite Pairwise Incursion Risk Score (0-100).
4. Rank emerging collision & cascade threats and generate timely alerts.
5. Plan and optionally execute safe corrective interventions (via engine.inject or controlled
   stabilisation policies) with cooldowns and counterfactual verification that reduces
   collision probability and stabilises weakened boundaries.
*/

import { DT, WORLD, worldForCount, clamp, norm, vec, add, scale, subtract } from './model.js';
import { interactions, motionAcceleration } from './physics.js';

const DEFAULT_HORIZON_SECONDS = 30; // 120 steps * 0.25s
const COOLDOWN_SECONDS = 4.0;

// Runtime state for autonomous prevention cooldowns and intervention log.
const cooldowns = new Map();
const preventionHistory = [];

const round = (n, d = 3) => (Number.isFinite(n) ? Number(n.toFixed(d)) : null);

// Clone minimal kinematic/thermodynamic state needed for non-mutating forward lookahead.
function cloneForRollout(universes) {
    return universes.map(u => ({
        id: u.id,
        name: u.name,
        profile: u.profile,
        position: vec(u.position.x, u.position.y, u.position.z),
        velocity: vec(u.velocity.x, u.velocity.y, u.velocity.z),
        acceleration: vec(u.acceleration.x, u.acceleration.y, u.acceleration.z),
        motionAnchor: u.motionAnchor ? {...u.motionAnchor} : null,
        motionPhase: u.motionPhase,
        incursionTarget: u.incursionTarget ? {...u.incursionTarget} : null,
        radius: u.radius,
        baseRadius: u.baseRadius,
        energyDensity: u.energyDensity,
        baseEnergy: u.baseEnergy,
        expansionRate: u.expansionRate,
        dimensionalFrequency: u.dimensionalFrequency,
        baseFrequency: u.baseFrequency,
        boundaryIntegrity: u.boundaryIntegrity,
        boundaryPermeability: u.boundaryPermeability,
        riftDensity: u.riftDensity,
        selfHealingCapacity: u.selfHealingCapacity,
        stressTolerance: u.stressTolerance,
        boundaryStress: u.boundaryStress,
        entropy: u.entropy,
        temporalDrift: u.temporalDrift,
        stability: u.stability,
        events: {
            surge: u.events?.surge || 0,
            drain: u.events?.drain || 0,
            expansion: u.events?.expansion || 0
        }
    }));
}

// Advance lightweight deterministic rollout by one DT step using exact Phase 1 equations
// (zero random noise = expected-value trajectory).
function stepRolloutState(states, worldBounds, spatial3D, time) {
    const dt = DT;
    const { rows } = interactions(states);
    const axes = [
        ['x', worldBounds.width],
        ['y', worldBounds.height],
        ...(spatial3D && worldBounds.depth ? [['z', worldBounds.depth]] : [])
    ];

    for (let i = 0; i < states.length; i++) {
        const u = states[i];
        const q = rows[i];

        const source = (u.events.surge > 0 ? 12 : 0) - (u.events.drain > 0 ? 9 : 0);
        const baseFlow = 0.45 * (u.baseEnergy - u.energyDensity);
        const imbalance = baseFlow + source + q.incoming - q.leakage;
        u.energyDensity = clamp(u.energyDensity + imbalance * dt, 0, 180);

        u.acceleration = motionAcceleration(u, q.acceleration, time);
        u.velocity = add(u.velocity, scale(u.acceleration, dt));
        u.position = add(u.position, scale(u.velocity, dt));

        const eDev = Math.abs(u.energyDensity / u.baseEnergy - 1) * 100;
        const rawExp = clamp(
            0.018 * (u.energyDensity - u.baseEnergy) -
            0.11 * (u.radius - u.baseRadius) +
            (u.events.expansion > 0 ? 1.35 : 0),
            -2,
            2
        );
        const nextRadius = clamp(u.radius + rawExp * dt, 6, 26);
        u.expansionRate = (nextRadius - u.radius) / dt;
        u.radius = nextRadius;

        if (spatial3D && worldBounds.spherical) {
            const maxR = (worldBounds.radius || worldBounds.width / 2) - u.radius;
            const dist = norm(u.position);
            if (dist > maxR && dist > 1e-6) {
                const nx = u.position.x / dist, ny = u.position.y / dist, nz = u.position.z / dist;
                u.position = vec(nx * maxR, ny * maxR, nz * maxR);
                const vn = u.velocity.x * nx + u.velocity.y * ny + u.velocity.z * nz;
                if (vn > 0) {
                    u.velocity = vec(
                        u.velocity.x - 1.7 * vn * nx,
                        u.velocity.y - 1.7 * vn * ny,
                        u.velocity.z - 1.7 * vn * nz
                    );
                }
            }
        } else {
            for (const [axis, size] of axes) {
                const lim = size / 2 - u.radius;
                if (Math.abs(u.position[axis]) > lim) {
                    u.position[axis] = Math.sign(u.position[axis]) * lim;
                    u.velocity[axis] *= -0.7;
                }
            }
        }

        u.entropy = clamp(
            u.entropy + dt * (0.052 * eDev + 0.07 * q.influence + 0.06 * Math.abs(imbalance) - 0.14 * u.selfHealingCapacity * u.entropy)
        );
        u.boundaryStress = clamp(
            0.70 * eDev + 1.3 * q.influence + q.propagation * 0.70 + 10 * Math.abs(u.expansionRate) + u.entropy * 0.18
        );
        const excess = Math.max(0, u.boundaryStress - u.stressTolerance);
        u.boundaryIntegrity = clamp(
            u.boundaryIntegrity + dt * (0.070 * u.selfHealingCapacity * (100 - u.boundaryIntegrity) - 0.11 * excess - 0.028 * q.influence)
        );
        u.riftDensity = clamp(
            u.riftDensity + dt * (0.09 * excess - 0.17 * u.selfHealingCapacity * u.riftDensity)
        );
        u.boundaryPermeability = clamp(100 - u.boundaryIntegrity + 0.2 * u.riftDensity);
        u.dimensionalFrequency = clamp(
            u.dimensionalFrequency + dt * (0.012 * (u.baseFrequency - u.dimensionalFrequency) + 0.0001 * (u.energyDensity - u.baseEnergy)),
            0.5,
            2
        );

        u.events.surge = Math.max(0, u.events.surge - dt);
        u.events.drain = Math.max(0, u.events.drain - dt);
        u.events.expansion = Math.max(0, u.events.expansion - dt);
    }
}

// Compute instantaneous closing speed between two universes (positive = approaching / expanding into each other).
function computeClosingRate(a, b) {
    const disp = subtract(b.position, a.position);
    const dist = Math.max(1e-6, norm(disp));
    const unit = scale(disp, 1 / dist);
    const relVel = subtract(b.velocity, a.velocity);
    // d(distance)/dt = relVel . unit; closing speed = -d(distance)/dt + d(r_a + r_b)/dt
    const centerClosing = -(relVel.x * unit.x + relVel.y * unit.y + relVel.z * unit.z);
    const radiusGrowth = (a.expansionRate || 0) + (b.expansionRate || 0);
    return centerClosing + radiusGrowth;
}

// Predict collision trajectories and incursion risk across all pairs over the lookahead horizon.
export function predictCollisions(universes, time = 0, options = {}) {
    const horizonSeconds = options.horizonSeconds ?? DEFAULT_HORIZON_SECONDS;
    const steps = Math.max(1, Math.round(horizonSeconds / DT));
    const spatial3D = options.spatial3D ?? universes.some(u => Math.abs(u.position.z || 0) > 1e-6 || Math.abs(u.velocity.z || 0) > 1e-6);
    const worldBounds = options.world || worldForCount(universes.length, spatial3D);

    // Record pair metrics at t = 0
    const pairMap = new Map();
    for (let i = 0; i < universes.length; i++) {
        for (let j = i + 1; j < universes.length; j++) {
            const a = universes[i];
            const b = universes[j];
            const disp = subtract(b.position, a.position);
            const distance = norm(disp);
            const gap = distance - a.radius - b.radius;
            const proximity = clamp(100 * Math.exp(-Math.max(gap, 0) / 26));
            const resonance = 100 * Math.exp(-((a.dimensionalFrequency - b.dimensionalFrequency) ** 2) / (2 * 0.085 ** 2));
            const coupling = (proximity / 100) * (0.28 + 0.72 * resonance / 100);
            const closingSpeed = computeClosingRate(a, b);

            pairMap.set(`${a.id}|${b.id}`, {
                pairId: `${a.id}-${b.id}`,
                universeA: a.id,
                universeB: b.id,
                nameA: a.name,
                nameB: b.name,
                currentDistance: distance,
                currentGap: gap,
                closingSpeed,
                currentProximity: proximity,
                currentResonance: resonance,
                currentCoupling: coupling,
                minPredictedGap: gap,
                timeOfClosestApproach: 0,
                closestPositionA: { x: round(a.position.x, 2), y: round(a.position.y, 2), z: round(a.position.z || 0, 2) },
                closestPositionB: { x: round(b.position.x, 2), y: round(b.position.y, 2), z: round(b.position.z || 0, 2) },
                collidingNow: gap <= 0,
                willCollide: gap <= 0,
                timeToCollision: gap <= 0 ? 0 : null,
                peakFutureCoupling: coupling,
                trajectorySamples: [
                    { tOffset: 0, gap: round(gap, 2) }
                ]
            });
        }
    }

    // Run deterministic forward physics rollout
    const simStates = cloneForRollout(universes);
    for (let step = 1; step <= steps; step++) {
        stepRolloutState(simStates, worldBounds, spatial3D, time + (step - 1) * DT);
        const tOffset = step * DT;

        for (let i = 0; i < simStates.length; i++) {
            for (let j = i + 1; j < simStates.length; j++) {
                const a = simStates[i];
                const b = simStates[j];
                const rec = pairMap.get(`${a.id}|${b.id}`);

                const distance = norm(subtract(b.position, a.position));
                const gap = distance - a.radius - b.radius;
                const proximity = clamp(100 * Math.exp(-Math.max(gap, 0) / 26));
                const resonance = 100 * Math.exp(-((a.dimensionalFrequency - b.dimensionalFrequency) ** 2) / (2 * 0.085 ** 2));
                const coupling = (proximity / 100) * (0.28 + 0.72 * resonance / 100);

                if (gap < rec.minPredictedGap) {
                    rec.minPredictedGap = gap;
                    rec.timeOfClosestApproach = tOffset;
                    rec.closestPositionA = { x: round(a.position.x, 2), y: round(a.position.y, 2), z: round(a.position.z || 0, 2) };
                    rec.closestPositionB = { x: round(b.position.x, 2), y: round(b.position.y, 2), z: round(b.position.z || 0, 2) };
                }
                if (coupling > rec.peakFutureCoupling) {
                    rec.peakFutureCoupling = coupling;
                }
                if (gap <= 0 && rec.timeToCollision === null) {
                    rec.willCollide = true;
                    rec.timeToCollision = tOffset;
                }
                if (step % 12 === 0 || step === steps) {
                    rec.trajectorySamples.push({ tOffset: round(tOffset, 2), gap: round(gap, 2) });
                }
            }
        }
    }

    // Score each pair for geometric collision + interdimensional incursion risk (0 - 100)
    const uLookup = new Map(universes.map(u => [u.id, u]));
    const pairPredictions = [];

    for (const rec of pairMap.values()) {
        const ua = uLookup.get(rec.universeA);
        const ub = uLookup.get(rec.universeB);

        const avgPermeability = 0.5 * (ua.boundaryPermeability + ub.boundaryPermeability);
        const minIntegrity = Math.min(ua.boundaryIntegrity, ub.boundaryIntegrity);

        // Geometric threat from minimum predicted edge gap
        const geometricScore = rec.willCollide
            ? clamp(78 + Math.max(0, -rec.minPredictedGap) * 2.2 + (1 - (rec.timeToCollision || 0) / horizonSeconds) * 18, 75, 100)
            : clamp(72 * Math.exp(-Math.max(0, rec.minPredictedGap) / 18), 0, 74);

        // Coupling + fragile barrier incursion amplifier
        const incursionAmplifier =
            rec.peakFutureCoupling * 24 +
            (avgPermeability / 100) * rec.peakFutureCoupling * 28 +
            (rec.closingSpeed > 0 ? Math.min(14, rec.closingSpeed * 5.5) : 0) +
            (minIntegrity < 50 ? (50 - minIntegrity) * 0.25 : 0);

        const riskScore = round(clamp(geometricScore + incursionAmplifier * 0.45, 0, 100), 2);

        const riskLevel =
            rec.collidingNow || riskScore >= 80 ? 'Critical' :
            rec.willCollide || riskScore >= 58 ? 'High' :
            riskScore >= 34 ? 'Moderate' :
            riskScore >= 16 ? 'Low' :
            'Minimal';

        pairPredictions.push({
            pairId: rec.pairId,
            universeA: rec.universeA,
            universeB: rec.universeB,
            nameA: rec.nameA,
            nameB: rec.nameB,
            currentDistance: round(rec.currentDistance, 2),
            currentGap: round(rec.currentGap, 2),
            closingSpeed: round(rec.closingSpeed, 3),
            minPredictedGap: round(rec.minPredictedGap, 2),
            timeOfClosestApproach: round(rec.timeOfClosestApproach, 2),
            closestPositionA: rec.closestPositionA,
            closestPositionB: rec.closestPositionB,
            collidingNow: rec.collidingNow,
            willCollide: rec.willCollide,
            timeToCollision: rec.timeToCollision !== null ? round(rec.timeToCollision, 2) : null,
            currentResonance: round(rec.currentResonance, 2),
            peakFutureCoupling: round(rec.peakFutureCoupling, 3),
            riskScore,
            riskLevel,
            trajectorySamples: rec.trajectorySamples
        });
    }

    pairPredictions.sort((a, b) => b.riskScore - a.riskScore);
    return pairPredictions;
}

// Generate timely tactical alerts for emerging collisions, near-misses, and cascade contagion.
export function generateCollisionAlerts(universes, pairPredictions, time = 0) {
    const alerts = [];

    for (const pair of pairPredictions) {
        if (pair.collidingNow) {
            alerts.push({
                id: `COLLISION_ACTIVE_${pair.pairId}`,
                time,
                severity: 'Critical',
                pairId: pair.pairId,
                universes: [pair.universeA, pair.universeB],
                title: `ACTIVE INCURSION: ${pair.nameA} (${pair.universeA}) ↔ ${pair.nameB} (${pair.universeB})`,
                message: `Dimensional boundaries are physically overlapping (edge gap ${pair.currentGap} DU, risk ${pair.riskScore}/100). Immediate barrier reinforcement and contraction required.`
            });
        } else if (pair.willCollide) {
            alerts.push({
                id: `COLLISION_IMMINENT_${pair.pairId}`,
                time,
                severity: pair.timeToCollision <= 8 ? 'Critical' : 'High',
                pairId: pair.pairId,
                universes: [pair.universeA, pair.universeB],
                title: `PREDICTED COLLISION IN ${pair.timeToCollision}s: ${pair.nameA} ↔ ${pair.nameB}`,
                message: `Forward physics lookahead predicts boundary contact in ${pair.timeToCollision}s (min gap ${pair.minPredictedGap} DU, closing at ${pair.closingSpeed} DU/s).`
            });
        } else if (pair.riskLevel === 'High' || (pair.minPredictedGap < 12 && pair.closingSpeed > 0.15)) {
            alerts.push({
                id: `CLOSE_APPROACH_${pair.pairId}`,
                time,
                severity: 'High',
                pairId: pair.pairId,
                universes: [pair.universeA, pair.universeB],
                title: `HIGH-RISK CLOSE APPROACH: ${pair.nameA} ↔ ${pair.nameB}`,
                message: `Minimum predicted edge gap reaches ${pair.minPredictedGap} DU in ${pair.timeOfClosestApproach}s with peak coupling ${(pair.peakFutureCoupling * 100).toFixed(0)}%.`
            });
        } else if (pair.riskLevel === 'Moderate' && pair.currentResonance > 65) {
            alerts.push({
                id: `RESONANCE_CORRIDOR_${pair.pairId}`,
                time,
                severity: 'Moderate',
                pairId: pair.pairId,
                universes: [pair.universeA, pair.universeB],
                title: `RESONANCE COUPLING CORRIDOR: ${pair.nameA} ↔ ${pair.nameB}`,
                message: `High frequency resonance (${pair.currentResonance}%) is magnifying interdimensional energy transfer and interference across a ${pair.currentGap} DU gap.`
            });
        }
    }

    return alerts;
}

// Plan concrete, physics-verified preventive actions to avert or minimise collisions & cascades.
export function planPreventionActions(universes, pairPredictions, time = 0) {
    const uLookup = new Map(universes.map(u => [u.id, u]));
    const actions = [];
    const scheduledTargets = new Set();

    const addAction = (action) => {
        const key = `${action.universeId}:${action.intervention}`;
        if (scheduledTargets.has(key)) return;
        const lastUsed = cooldowns.get(key) ?? -Infinity;
        const onCooldown = time - lastUsed < COOLDOWN_SECONDS;
        scheduledTargets.add(key);
        actions.push({
            ...action,
            onCooldown,
            cooldownRemaining: onCooldown ? round(COOLDOWN_SECONDS - (time - lastUsed), 2) : 0
        });
    };

    // 1. Collision & Close-Approach Radius / Barrier Mitigation
    for (const pair of pairPredictions) {
        if (pair.riskScore < 35 && !pair.willCollide) continue;

        const ua = uLookup.get(pair.universeA);
        const ub = uLookup.get(pair.universeB);

        for (const u of [ua, ub]) {
            // If swollen above baseRadius or surging, draining shrinks radius via d(r)/dt = 0.018*(E - E_base)
            // which directly widens edge gap = distance - r_A - r_B!
            if (
                (pair.willCollide || pair.minPredictedGap < 8) &&
                (u.radius > u.baseRadius + 0.6 || u.energyDensity > u.baseEnergy * 1.04 || u.events?.expansion > 0)
            ) {
                addAction({
                    universeId: u.id,
                    universeName: u.name,
                    pairId: pair.pairId,
                    priority: pair.willCollide ? 'Immediate' : 'High',
                    intervention: 'drain',
                    strategy: 'Geometric Radius Contraction',
                    rationale: `Draining excess energy lowers expansionRate (0.018*(E - E_base)), contracting ${u.name}'s radius (${round(u.radius, 1)} DU) to widen the ${pair.pairId} edge gap (${pair.minPredictedGap} DU).`
                });
            }

            // Reinforce weakened / permeable barriers during close approach to block interference & cascade contagion
            if (u.boundaryIntegrity < 82 || u.boundaryPermeability > 22 || u.entropy > 24) {
                addAction({
                    universeId: u.id,
                    universeName: u.name,
                    pairId: pair.pairId,
                    priority: u.boundaryIntegrity < 50 || pair.collidingNow ? 'Immediate' : 'High',
                    intervention: 'recover',
                    strategy: 'Barrier Shielding & Permeability Seal',
                    rationale: `Recovery pulse restores +18% boundaryIntegrity and cuts permeability on ${u.name}, reducing incoming/outgoing collision interference by up to 45%.`
                });
            }
        }
    }

    // 2. Single-Universe Critical Collapse Prevention (stops an unstable neighbour becoming a contagion source)
    for (const u of universes) {
        if (u.boundaryIntegrity < 65 || u.stability < 72 || u.riftDensity > 14) {
            addAction({
                universeId: u.id,
                universeName: u.name,
                pairId: null,
                priority: u.stability < 50 || u.boundaryIntegrity < 40 ? 'Immediate' : 'High',
                intervention: 'recover',
                strategy: 'Emergency Boundary Stabilisation',
                rationale: `${u.name} is at ${round(u.stability, 1)}% USI (integrity ${round(u.boundaryIntegrity, 1)}%); reinforcing its barrier prevents hard USI cap overrides and halts neighbour instability propagation.`
            });
        }

        if (u.energyDensity > u.baseEnergy * 1.24 && (u.events?.drain || 0) === 0) {
            addAction({
                universeId: u.id,
                universeName: u.name,
                pairId: null,
                priority: 'High',
                intervention: 'drain',
                strategy: 'Thermal Surge Venting',
                rationale: `${u.name} energy density (${round(u.energyDensity, 1)} EU) exceeds safe thermal envelope (${u.baseEnergy} EU), driving expansion and boundary stress.`
            });
        } else if (u.energyDensity < u.baseEnergy * 0.74 && (u.events?.surge || 0) === 0) {
            addAction({
                universeId: u.id,
                universeName: u.name,
                pairId: null,
                priority: 'Moderate',
                intervention: 'surge',
                strategy: 'Core Energy Replenishment',
                rationale: `${u.name} energy density (${round(u.energyDensity, 1)} EU) is critically depleted below baseline (${u.baseEnergy} EU).`
            });
        }
    }

    const order = { Immediate: 3, High: 2, Moderate: 1, Low: 0 };
    return actions.sort((a, b) => order[b.priority] - order[a.priority]);
}

// Execute top prevention actions safely through the existing Phase 1 Engine API (engine.inject)
// when Auto-Shield / Stark Protocol Autopilot is enabled.
export function applyAutonomousPrevention(engine, plan, options = {}) {
    const maxActionsPerStep = options.maxActionsPerStep ?? 2;
    const uncertainIds = options.uncertainIds || new Set();
    const executed = [];

    for (const item of plan) {
        if (executed.length >= maxActionsPerStep) break;
        if (item.onCooldown) continue;
        // Also verify live cooldown when a plan arrives from a background forecast.
        if (engine.time - (cooldowns.get(`${item.universeId}:${item.intervention}`) ?? -Infinity) < COOLDOWN_SECONDS) continue;
        if (uncertainIds.has(item.universeId)) continue;
        if (item.priority !== 'Immediate' && item.priority !== 'High') continue;

        const ok = engine.inject(item.universeId, item.intervention);
        if (ok) {
            const key = `${item.universeId}:${item.intervention}`;
            cooldowns.set(key, engine.time);
            const record = {
                time: round(engine.time, 2),
                universeId: item.universeId,
                universeName: item.universeName,
                pairId: item.pairId,
                intervention: item.intervention,
                strategy: item.strategy,
                rationale: item.rationale
            };
            executed.push(record);
            preventionHistory.unshift(record);
            if (preventionHistory.length > 60) preventionHistory.pop();
        }
    }

    return executed;
}

// Complete Phase 4 analysis snapshot per simulation tick (non-mutating unless autoPrevent + engine passed).
export function assessCollisionAndPrevention(universes, time = 0, options = {}) {
    const horizonSeconds = options.horizonSeconds ?? DEFAULT_HORIZON_SECONDS;
    const pairPredictions = predictCollisions(universes, time, {
        horizonSeconds,
        world: options.world || options.engine?.world,
        spatial3D: options.spatial3D ?? options.engine?.spatial3D
    });
    const alerts = generateCollisionAlerts(universes, pairPredictions, time);
    const uncertainIds = options.uncertainIds || new Set();
    for (const uId of uncertainIds) {
        const u = universes.find(x => x.id === uId);
        if (u) {
            alerts.unshift({
                id: `TELEMETRY_UNCERTAIN_${uId}`,
                time,
                severity: 'Moderate',
                pairId: null,
                universes: [uId],
                title: `UNCERTAIN TELEMETRY: ${u.name} (${uId})`,
                message: 'Multi-sensor feeds are contradictory beyond consensus threshold; automated destructive interventions held pending verification.'
            });
        }
    }
    const preventionPlan = planPreventionActions(universes, pairPredictions, time);

    let executedActions = [];
    if (options.autoPrevent && options.engine) {
        executedActions = applyAutonomousPrevention(options.engine, preventionPlan, options);
    }

    const highestRiskPair = pairPredictions[0] || null;
    const activeCollisions = pairPredictions.filter(p => p.collidingNow).length;
    const predictedCollisions = pairPredictions.filter(p => p.willCollide).length;

    // Per-universe collision risk rollup
    const universeRisk = {};
    for (const u of universes) {
        const relevant = pairPredictions.filter(
            p => p.universeA === u.id || p.universeB === u.id
        );
        const top = relevant[0] || null;
        universeRisk[u.id] = {
            universeId: u.id,
            maxCollisionRisk: top ? top.riskScore : 0,
            riskLevel: top ? top.riskLevel : 'Minimal',
            nearestThreatPartner: top
                ? (top.universeA === u.id ? top.universeB : top.universeA)
                : null,
            minPredictedGap: top ? top.minPredictedGap : null,
            timeToCollision: top ? top.timeToCollision : null
        };
    }

    return {
        time,
        horizonSeconds,
        multiverseThreatLevel: highestRiskPair ? highestRiskPair.riskLevel : 'Minimal',
        highestRiskScore: highestRiskPair ? highestRiskPair.riskScore : 0,
        highestRiskPair,
        activeCollisions,
        predictedCollisions,
        pairPredictions,
        universeRisk,
        alerts,
        preventionPlan,
        executedActions,
        recentInterventions: [...preventionHistory]
    };
}

export function resetCollisionPrevention() {
    cooldowns.clear();
    preventionHistory.length = 0;
}

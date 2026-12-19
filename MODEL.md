# Model specification — Phase 1

The universe is represented by a circle of radius r on a 220 × 150 synthetic distance unit (DU) plane. A 3-component position/velocity/acceleration vector is recorded, but z stays zero. This is a fictional, phenomenological model, not a proposal for actual physical properties of the multiverse. A fixed simulation step Δt=0.25 s is independent of rendering speed.

## All 30 factors and dependencies
| # | Factor | Unit | Implementation |
|---:|---|---|---|
| 1 | Energy density | EU | Integrate net energy imbalance; bounded 0–180. |
| 2 | Energy fluctuation | EU | Rolling standard deviation of last 40 density samples. |
| 3 | Energy imbalance | EU/s | 0.45(E_baseline−E)+event source/sink+noise+incoming−outgoing transfer. |
| 4 | Entropy index | % | Integrate energy deviation, incoming interference and absolute imbalance; profile recovery reduces entropy. |
| 5 | Energy leakage | EU/s | Sum of gross outward energy exchanges for every pair. |
| 6 | Spatial position | DU | Integrate velocity; reflect at world edges. |
| 7 | Drift velocity | DU/s | Integrate acceleration. |
| 8 | Drift acceleration | DU/s² | Sum soft-distance attraction minus velocity damping. |
| 9 | Gravitational distortion | % | Clamp 160×magnitude of pair attraction vector. |
| 10 | Expansion rate | DU/s | 0.018(E−E_baseline)−0.11(r−r_baseline)+expansion event. Radius bound 6–26 DU. |
| 11 | Boundary integrity | % | Natural healing minus above-tolerance stress and interference damage. Severe rift can reduce it abruptly. |
| 12 | Boundary thickness | DU | 0.1×integrity, 0–10 DU. |
| 13 | Boundary stress | % | Weighted energy deviation, interference, instability propagation, expansion and entropy. |
| 14 | Rift density | % | Integrate above-tolerance stress minus natural healing. |
| 15 | Boundary permeability | % | Clamp(100−integrity+0.2×rift density). |
| 16 | Temporal drift | s | Integrate local clock rate minus reference rate 1. |
| 17 | Temporal fluctuation | % | 100×rolling standard deviation of clock-rate samples. |
| 18 | Timeline divergence | % | Clamp(5×abs(clock offset)+0.4×normalised energy deviation). |
| 19 | Temporal synchronisation | % | 100−9×coupling-weighted average absolute neighbour clock difference, clamped. |
| 20 | Temporal recovery rate | 1/s | Fixed per-profile coefficient; subtracts recovery×drift from clock rate. |
| 21 | Dimensional frequency | FU | Initial characteristic frequency relaxes toward baseline; excess/deficit energy shifts frequency slightly. |
| 22 | Frequency resonance | % | Maximum proximity-weighted Gaussian pair frequency similarity. |
| 23 | Interdimensional interference | % | Sum of incoming pair influence depending on proximity, relative energy, resonance and permeability. |
| 24 | Proximity index | % | Maximum of 100×exp(−max(edge gap,0)/26). |
| 25 | Instability propagation | % | Sum of coupling×neighbour prior instability×0.55. |
| 26 | Structural coherence | % | Recovers toward 100−damage; entropy and excessive stress reduce it. |
| 27 | Self-healing capacity | % | Fixed profile value, stored 0–1 and displayed/exported as 0–100. |
| 28 | Stress tolerance | % | Fixed profile limit. Above it, damage accumulates. |
| 29 | Cumulative damage | % | Integrate 0.025×excess stress; rifts add irreversible damage. |
| 30 | Stability trend | points/s | Change in USI over up to last 5 seconds of samples, divided by elapsed time. |

## Pairwise interaction
For circles i and j:
- d = Euclidean centre distance; edge gap g = d − r_i − r_j. Negative gap means geometric overlap.
- p = exp(−max(g,0)/26). 
- F = exp(−(f_i−f_j)^2/(2×0.085^2)).
- coupling = p×(0.28+0.72F).
- Attraction vector = 0.80×(position_j−position_i)/(d²+80).
- Transfer i→j = 0.085×coupling×average permeability fraction×(E_i−E_j). A negative sign reverses flow.
- Incoming interference i from j = 35×coupling×(E_j/E_baseline_j)×(0.12+permeability_j/100).

Each pair reads the previous state. Energy passed out by one partner is counted as incoming by the other. This avoids array-order effects on the interaction calculation. Internal random disturbances use seeded pseudo-random generation and the fixed profile order.

## Stability assessment
All six subscores are normalised 0–100 with penalties for abnormal values.
USI = 0.20 Energy + 0.15 Spatial + 0.25 Boundary + 0.10 Temporal + 0.20 Interdimensional + 0.10 Structural.
The exact coefficients are in src/stability.js. Boundary below 40 caps USI at 59; below 20 caps at 39. Structural coherence below 20 caps at 19. Status ranges: stable ≥80, warning ≥60, unstable ≥40, critical ≥20, collapse risk below 20. USI is an interpretable model score, not a calibrated probability.

## Update order
1. Compute pair interactions from previous state.
2. Update energy, spatial motion, radius, entropy and boundary factors.
3. Update clock, frequency and structural factors.
4. Recalculate USI, history, rolling trend.
5. Recalculate map geometry and display. All derived dynamics advance on simulation ticks; while paused, an injected intervention changes its direct targets immediately and downstream effects appear on the next tick.

No machine learning is needed to implement these Phase 1 factors. Later work may use this simulator to produce labelled scenario data for anomaly detection, with held-out seeds/scenarios to test generalisation.

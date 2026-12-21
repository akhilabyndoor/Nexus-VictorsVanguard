# NEXUS — 180-World 3D Multiverse Stability, AI Anomaly & Zero-Hour Command

> **Operation: Doomsday · Stark Protocol (Problem Statement 01) & Project Zero Hour (Round 3)**  
> **Team Victor's Vanguard** — Akhila Byndoor · Abhigna Bhat S · Bhuvan Ananth

**NEXUS** is a dependency-free, real-time **3D multiverse stability, anomaly detection, collision forecasting, and resilient sensor-fusion platform**. Built in pure ES Modules with custom WebGL 3D shaders and off-thread Web Workers, NEXUS scales from the canonical **6-universe** model up to **180 distinct 3D worlds (16,110 simultaneously monitored universe pairs)** at interactive frame rates—requiring zero external npm packages, CDNs, databases, or API keys.

---

## Key Capabilities

### 1. Scalable 180-World Spherical 3D Simulation (Phase 1)
- **30 Coupled Physical Factors across 6 Subsystems**: Simulates Energy (`20%`), Spatial & Gravitational (`15%`), Dimensional Boundary (`25%`), Temporal (`10%`), Interdimensional (`20%`), and Resilience & Structural (`10%`) dynamics on a fixed $\Delta t = 0.25\text{ s}$ timestep.
- **Weighted Universe Stability Index (USI) & Safety Overrides**: Combines normalized subsystem scores with non-concealable hard safety clamps (`boundaryIntegrity < 40%` $\rightarrow$ max USI `59`; `< 20%` $\rightarrow$ max USI `39`; `structuralCoherence < 20%` $\rightarrow$ max USI `19`).
- **True 3D Spherical Galaxy (`6` to `180` Worlds)**:
  - Worlds spawn inside an isotropic 3D containment sphere ($R = 132\sqrt{N/6}\text{ DU}$) using a shuffled **Golden-Angle Vogel Spiral** that guarantees separated XY projections at initialization and smooth 3D spherical shell reflection.
  - **Bounded Spatial Anchors**: Under nominal operation, 3D worlds orbit independent harmonic 3D spatial anchors (`motionAcceleration` in `src/physics.js`) so dense populations move organically without spontaneous gravitational collapse, while injected crises release anchors or trigger global convergence.
- **Custom WebGL 3D Engine**: Procedural multi-octave FBM planet shaders (terrain, gas bands, clouds, rim glow, magma rift cracks, AI anomaly scanlines), depth-tested 3D tilted planetary rings, a holographic celestial sphere, 3D orbital trails, and a procedural flow-state aurora background.

### 2. Intelligent Stability Monitoring (Phase 2)
- Continuously audits all 30 factors without mutating simulation state (`src/monitoring.js`).
- Computes equation-backed **factor severity rankings**, **hard USI override margins**, **7 probable causal root-cause chains**, short- vs. medium-window **stability trajectory projections**, predictive early warnings, and targeted corrective interventions.

### 3. Unsupervised AI Anomaly Sentinel (Phase 3)
- **Hybrid ML Ensemble (`src/anomaly.js`)**: Trains a per-universe **48-Tree Isolation Forest** alongside **Robust Median/MAD Z-Scores** and **Multivariable Mahalanobis Distance** over standardized state features and 1-step kinematic derivatives.
- **Orbital Drift Immunity & Contamination Quarantine**: Evaluates velocity/step-change shocks rather than raw spatial coordinates so normal 3D orbital motion produces near-zero false alarms, while quarantining anomalous spikes (`score >= 35`) and training baselines strictly on adapted clean readings.
- **Pre-Instability Early Warnings**: Flags abnormal multivariable signatures *before* overall USI drops below the `80%` Stable threshold (`~98.4%` Precision, `100%` Recall, `~99.2%` F1-Score on synthetic multi-seed benchmarks).

### 4. All-Pairs 3D Collision Forecasting & Stark Auto-Shield (Phase 4)
- **Deterministic Forward Physics Rollout (`src/collision.js`)**: Clones kinematic and thermodynamic state and rolls forward using exact simulation dynamics (`30s` horizon for $\le 18$ worlds, `20s` for $\le 35$ worlds, `12s` for $60\text{–}180$ worlds) to compute **Time-to-Collision (TTC)**, **Minimum Predicted 3D Edge Gap**, **Closing Speed**, and **Incursion Risk (`0–100%`)**.
- **Off-Thread Web Worker Scaling (`src/forecast-worker.js`)**: For populations above 90 worlds (up to **180 worlds / 16,110 pairs**), stripped factor snapshots are dispatched to a background ES Module Web Worker so all-pairs lookahead never blocks the 60 FPS WebGL render loop.
- **Autonomous Stark Auto-Shield**: Deploys physics-verified countermeasures with 4.0s cooldowns—**Geometric Radius Contraction (`drain`)** to shrink swollen radii and widen edge gaps, and **Barrier Shielding (`recover`)** to restore `+18%` boundary integrity and seal rifts.

### 5. Doom Protocol — Conflicting & Corrupted Telemetry (Round 3 Zero Hour)
- **3-Channel Sensor Array (`src/telemetry.js`)**: Observes every universe through three independent feeds (`STARK-SAT`, `STRANGE-SANCTUM`, `DEEP-PROBE`) and provides interactive crisis scenarios:
  - **👻 False Alarm (Phantom Collapse)**: Primary `STARK-SAT` spoofs catastrophic rift/energy readings on a healthy universe.
  - **🕶️ Masked Collision (Hidden Threat)**: Injects a real physical collision + rift emergency between two worlds while spoofing primary telemetry to appear `96.5%` Stable and widely separated.
  - **🌩️ 3-Sensor Conflict (Uncertainty Storm)**: Corrupts all three feeds with violent contradictory swings.
  - **⚡ Full Zero Hour Crisis**: Launches all three telemetry attacks simultaneously.
  - **☄ Doomsday Incursion · All Worlds**: Releases all 3D spatial anchors, disables Auto-Shield, and drives every universe in the galaxy toward a central singularity `(0, 0, 0)`.
- **Physics-Informed Consensus & Kalman Temporal Fusion**:
  - Audits each sensor against physical invariants (`boundaryThickness = 0.1 * boundaryIntegrity`, permeability law, gravimetric distortion vs. zero-velocity masking, and kinematic continuity), fuses via precision-weighted Byzantine consensus, and outputs explicit **Confidence (`0–100%`)** and **Uncertainty Bands (`USI ± σ`)**.
  - When all three sensors conflict (`Insufficient Data`), NEXUS anchors to its temporal physics prior and **quarantines automated destructive interventions** rather than misfiring on bad data.
  - **Live Before vs. After Toggle**: Switches the active downstream pipeline between **After Adaptation (Sensor Fusion)** and **Before Adaptation (Raw Feed)** on the exact same simulation tick without resampling telemetry.

---

## Prerequisites & Quick Start

- **Runtime**: [Node.js](https://nodejs.org/) **v18+** (uses built-in `node:http` and `node:test`; **no `npm install` needed**).
- **Browser**: Any modern desktop browser with WebGL and ES Module Web Worker support (Chrome, Edge, Firefox, Safari).

### Run Locally

Open a terminal inside the `nexus-phase1` directory (`NEXUS_180_Worlds/nexus-phase1`):

```bash
cd nexus-phase1

# Run the automated test suite (28 tests across 7 test files)
npm test

# Start the local web server on http://localhost:3000
npm run dev
```

> **Windows PowerShell Tip**: If PowerShell script execution policy blocks `npm.ps1`, invoke Node directly:
> ```powershell
> cd "c:\Operation Doomsday\NEXUS_180_Worlds\nexus-phase1"
> node --test tests/simulation.test.js tests/galaxy.test.js tests/large_galaxy.test.js tests/normal_doom_modes.test.js tests/phase2_3.test.js tests/phase4.test.js tests/doom_protocol.test.js
> node server.js
> ```

Then open **http://localhost:3000** in your browser (custom port supported via `PORT=8080 node server.js`).

---

## Dashboard Guide & Demo Walkthrough

The interface is organized into **three focused presentation tabs** plus a persistent simulation transport bar:

### 1. `01 · 3D Galaxy`
- **Camera Controls**:
  - **Right-Drag** or **Shift + Left-Drag**: Orbit freely in 3D perspective.
  - **Left-Drag** or **W / A / S / D / Arrow Keys**: Pan across the galaxy.
  - **Scroll Wheel** or **`+` / `−`**: Zoom in/out (`3D` resets perspective orbit; `⌂` switches to orthographic top view).
- **Viewport Toggles**: Toggle continuous **⟳ Orbit**, the holographic containment **🌐 Sphere**, **〰 Trails**, pairwise **☍ Links** (automatically capped at 450 background beams at 180 worlds for readability), and **🏷 Labels**.
- **Disturbance Lab & Inspector**: Click **🌪️ Chaos Burst** or **⚡ Inject** to trigger disturbances, or click any 3D planet to open its live rotating 3D mini-globe inspector.
- **Scaling to 180 Worlds**: Use the **Worlds** selector in the bottom bar (`6`, `18`, `30`, `60`, `90`, `180`) to scale up to 180 universes (16,110 pairs), or click **🎲 Randomize** in the top bar to generate a fresh multiverse seed.

### 2. `02 · Universes`
- Select any universe from the dropdown to inspect its four headline KPIs (**Stability USI**, **Weakest Subsystem**, **AI Anomaly Score**, and **30s/12s Collision Risk**), all 8 core physical properties, and live readings across **all 30 factors**.
- Click **◎ Locate in 3D** to fly the 3D camera directly to that universe, or click **⚡ Deploy Best Fix** to apply the top recommended countermeasure.

### 3. `03 · Doom Protocol` (Zero Hour Demo Flow)
1. Click **⚡ Launch Full Zero Hour Crisis** (after running ~10 simulated seconds so Phase 3 AI baselines are active).
2. Compare the **Before Adaptation** vs. **After Adaptation** scorecards and the **Multiverse Reconciliation Matrix** (which shows **True Simulation USI**, **Raw USI**, and **Adapted USI ± Uncertainty** side by side).
3. Toggle between **🛡️ After Adaptation (Sensor Fusion)** and **⚠️ Before Adaptation (Raw Feed)** at the top right:
   - In **Before Adaptation**, the system suffers **False Alarms** on healthy worlds and **Missed Threats** on masked collisions.
   - In **After Adaptation**, false alarms drop to `0`, masked collisions are uncovered and intercepted by **🛡️ Stark Auto-Shield**, and 3-sensor storms are safely placed into **Uncertainty Quarantine**.
4. Click **☄ Doomsday Incursion · All Worlds** for a dramatic finale where all worlds break orbit and converge toward the galaxy core, then click **✓ Restore Normal Galaxy** (or **↻ Reset**) to return to stable anchored orbits.

---

## Project Architecture & File Map

```text
NEXUS_180_Worlds/
   ├── index.html                  # 3-tab holographic command layout & persistent team banner
   ├── style.css                   # Glassmorphic dark theme, 3D gyro emblem & flow-state aurora styles
   ├── server.js                   # Dependency-free Node.js static HTTP server (port 3000)
   ├── package.json                # ES module config & npm scripts (dev, test)
   ├── MODEL.md                    # Mathematical specification of the 30 factors & USI equations
   ├── README.md                   # Project documentation
   ├── assets/                     # Bundled offline fonts (Space Grotesk & DM Mono + licenses)
   ├── src/
   │   ├── model.js                # Universe profiles, 6–180 spherical Vogel spawn, 30-factor metadata
   │   ├── physics.js              # All-pairs gravity, resonance, energy transfer & 3D anchor/incursion motion
   │   ├── stability.js            # Subsystem scoring, USI weights & hard safety cap overrides
   │   ├── engine.js               # Fixed-timestep (0.25s) simulator, 8 events & Doomsday convergence
   │   ├── monitoring.js           # Phase 2: factor severity ranking, root causes, trends & warnings
   │   ├── anomaly.js              # Phase 3: 48-tree Isolation Forest + Robust MAD + Mahalanobis ML
   │   ├── collision.js            # Phase 4: N-step 3D trajectory lookahead, TTC & Stark Auto-Shield
   │   ├── forecast-worker.js      # Web Worker offloading 16,110-pair lookahead for >90 worlds
   │   ├── telemetry.js            # Round 3: 3-sensor corruption simulator, physics audit & Kalman fusion
   │   ├── space.js                # Native WebGL 3D planet/ring shader & holographic sphere HUD
   │   ├── starfield.js            # Procedural flow-state aurora ribbons & harmonic vector streamlines
   │   └── ui.js                   # Main controller binding simulation, worker forecasts & 3-tab UI
   └── tests/
       ├── simulation.test.js      # Core 30-factor bounds, determinism, energy conservation & events
       ├── galaxy.test.js          # Multi-size galaxy generation & 3D depth/projection invariants
       ├── large_galaxy.test.js    # 180-world (16,110-pair) safety, Doomsday convergence & worker tests
       ├── normal_doom_modes.test.js # 120s collision-free normal drift & arbitrary-tick Zero Hour tests
       ├── phase2_3.test.js        # Phase 2 diagnostics, immutability & Phase 3 ML Precision/Recall/F1
       ├── phase4.test.js          # Phase 4 30s collision prediction & Stark Auto-Shield mitigation
       └── doom_protocol.test.js   # Zero Hour false-alarm rejection, masked threat recovery & quarantine
```

---

## Scope & Modeling Assumptions

- **Synthetic Phenomenological Model**: All units (`DU` distance units, `EU` energy units, `FU` frequency units) and coupling equations are synthetic engineering constructs created for the Stark Protocol challenge, not physical measurements of real cosmology.
- **Pairwise Conservation vs. External Events**: Inter-universe energy transfer is strictly equal and opposite across every pair, while injected disturbances (`surge`, `drain`, `recover`) and clamping boundaries act as explicit external sources/sinks.
- **Local Deterministic Execution**: Simulations use seeded pseudo-random generators (`seededRandom`) for reproducible trajectories and benchmarks and run entirely client-side in the browser (or in Node.js during automated testing) without external persistence.

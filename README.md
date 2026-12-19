# NEXUS — Phase 1
A synthetic universe-stability laboratory for the Stark Protocol hackathon. Phase 1 implements all 30 monitoring factors, six dynamic circles, a weighted Universe Stability Index (USI), interactive disturbances, historical readings, and pairwise interaction telemetry. This is a fictional engineering simulation, not a model of actual cosmology.

## Upload to your team's GitHub repository (once)
1. Extract the ZIP to your computer. You should have a folder named `nexus-phase1`.
2. The repository owner invites each teammate via Settings → Collaborators → Add people. Everyone accepts.
3. On the GitHub repository's Code page, click Add file → Upload files. Drag the extracted **nexus-phase1 folder** into the upload area (not the ZIP). Keep the existing root README unchanged. Confirm paths begin with `nexus-phase1/`.
4. Enter commit message `Add Phase 1 simulation`. Create a new branch (e.g. `phase1-start`), propose changes, open a pull request, then have the owner review and merge it into the default branch.
5. Everyone creates their OWN Codespace from the updated repository: Code → Codespaces → Create codespace on main (or the actual default branch).
6. If you already created a Codespace earlier, open the terminal and, with a clean working tree, use:
   ```bash
   git switch main
   git pull --ff-only origin main
   ```
   Substitute your repository's actual default branch name if different.

## Start the prototype
Open Terminal → New Terminal in the Codespace. From the repository root:
```bash
cd nexus-phase1
node --version
npm test
npm run dev
```
Requires Node.js 18+; no package install, API token, database, or external library is needed. The preview runs on port 3000. Open the browser from the forwarded-port notification or Ports tab. Press Ctrl+C in the terminal to stop the server.

## Demo
- Start paused. Select any circle/user card.
- Click Play, change speed to 2× or 5×, and watch all readings.
- Pause or Step to inspect one tick at a time.
- Select Astra or Vega and inject Energy surge. Run 8–12 simulated seconds. Observe density, fluctuation, imbalance, entropy and boundary stress.
- Inject Dimensional rift twice. Step/run: inspect the reduced boundary integrity, increased permeability, neighbouring interference and stability reduction.
- Inject Temporal shock into Lyra, run simulation, and observe temporal recovery.
- Try Spatial disturbance and Expansion shock to visibly move or resize the circle.
- Click Export snapshot to download six rows with all 30 factors per universe.
- Reset restores the same seed's initial conditions. Use a new seed to vary initial velocities and perturbations.

## Team collaboration
GitHub is the shared source of truth. Codespaces are separate work environments; other teammates do not automatically see your unsaved/unpushed changes. Each member uses a task branch and owns a module for that task.

At the START of a task, from anywhere in the repo, with no uncommitted changes:
```bash
git status
git switch main
git pull --ff-only origin main
git switch -c YOURNAME-YOURTASK
```
Replace the uppercase placeholder with your unique branch name (e.g. `bhuvan-energy`). Do not create the same branch twice; use `git switch branch-name` to resume it.

After editing and saving, run `npm test` inside `nexus-phase1`. From anywhere in the repo:
```bash
git status
git add -A
git commit -m "Describe what you changed"
git push -u origin HEAD
```
Review the staged changes before committing (`git diff --cached`); do not stage ZIPs, passwords, unrelated files, or generated data. Open a pull request from your branch to main. Get a teammate to review, then merge. When the PR is merged and your working tree is clean, switch to main and pull again. Never force push or delete someone else's branch.

Example work allocation (can be changed):
- Member A: model.js + internal dynamics in engine.js
- Member B: physics.js inter-universe relationships
- Member C: stability.js + tests/simulation.test.js
- Member D: ui.js, index.html and style.css
If two people need to edit engine.js at once, communicate and sequence the edits or coordinate via separate branches. All teammates can access the complete project. Each Codespace runs its own local simulation, not a synchronised multi-user session.

## File map
| File | Responsibility |
| --- | --- |
| index.html | Dashboard layout |
| style.css | Responsive visual style |
| src/model.js | Universe profiles, constants, 30-factor metadata, seeded random generator |
| src/physics.js | Pairwise distance, attraction, resonance, energy exchange, interference |
| src/engine.js | Fixed step updates for every universe, event injection, simulation history |
| src/stability.js | Category scores, USI weights and threshold classification |
| src/ui.js | Canvas circles, factor inspector, charts, controls, snapshot export |
| server.js | Dependency-free Node.js preview server |
| tests/simulation.test.js | Automated checks |
| MODEL.md | Assumptions, units and relationships |

## Scope and caveats
This version deliberately excludes trained ML, collision prediction, prevention/optimisation, persistence, login and a shared runtime. The boundary-overlap number in the table is geometric information, not a prediction. Energy exchange is conserved at pair level, but the toy model uses external sources/sinks and bounds. The energy density label denotes a synthetic scalar, not physical energy per volume. Positions are 3-component vectors with Z=0; DU=synthetic distance units, EU=synthetic energy units, FU=synthetic frequency units. The coefficients, scores and thresholds need calibration if you change your scenario assumptions. The initial six profiles and the weighted score are project design choices.

## Official GitHub references
- https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/repository-access-and-collaboration/inviting-collaborators-to-a-personal-repository
- https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository
- https://docs.github.com/en/codespaces/quickstart
- https://docs.github.com/en/codespaces/developing-in-a-codespace/using-source-control-in-your-codespace

# NEXUS — Integrated Hackathon Build
A synthetic universe-stability laboratory for the Stark Protocol hackathon. Phase 1 implements all 30 monitoring factors, six dynamic circles, a weighted Universe Stability Index (USI), interactive disturbances, historical readings, and pairwise interaction telemetry. This is a fictional engineering simulation, not a model of actual cosmology.

## Latest demo controls
- Select **180** in the Worlds dropdown to expand the galaxy to 180 distinct universes (16,110 monitored pairs). At this scale, the 12-second all-pairs forecast runs in a background worker; the latest completed snapshot is displayed. Rendering caps non-selected coupling beams for readability. Actual speed depends on hardware.
- Normal 3D galaxy: worlds move around independent 3D spatial anchors instead of collapsing.
- Doom Protocol → Doomsday Incursion: deliberately drives all worlds toward one shared point, disables Auto-Shield for the demo, and opens the galaxy. Reset or Restore Normal Galaxy ends the crisis.
- Doom Protocol → Full Zero Hour Crisis: compare the raw primary sensor feed with multi-source adapted telemetry. The active feed drives the universe KPIs, anomaly scores, and collision forecasting. The comparison shows both readings against synthetic ground truth on the same tick.
- Before/After switching does not resample telemetry. The anomaly baseline is trained on adapted readings.
- The Universes tab retains the four KPIs and all 30 factors. Detailed root-cause and forecast calculations still run in the backend.
- Local Windows CMD: open the extracted nexus-phase1 folder, run `npm run dev`, then open http://localhost:3000.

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
The integrated build contains synthetic simulation, stability monitoring, anomaly detection, forward collision prediction, prevention, and telemetry reconciliation. The model is fictional rather than measured cosmology. Normal 3D motion uses independent bounded drift anchors; deliberately injected collision scenarios release anchors. The legacy 2D engine retains its original dynamics. Energy exchange is conserved at pair level, but the model uses external sources/sinks and bounds. Units and scores are synthetic. The project does not provide a shared runtime, persistence, or real-world validation.

## Official GitHub references
- https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/repository-access-and-collaboration/inviting-collaborators-to-a-personal-repository
- https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository
- https://docs.github.com/en/codespaces/quickstart
- https://docs.github.com/en/codespaces/developing-in-a-codespace/using-source-control-in-your-codespace

import { Engine, EVENTS } from './engine.js';
import { FACTORS, DT, mean, seededRandom } from './model.js';
import { status, WEIGHTS } from './stability.js';
import { createSpace, createMiniPlanetPreview } from './space.js';
import { createStarfield } from './starfield.js';
import { monitorAll } from './monitoring.js';
import { detectAll, detectAnomaly, resetAnomalyDetector } from './anomaly.js';
import {
  assessCollisionAndPrevention,
  applyAutonomousPrevention,
  resetCollisionPrevention
} from './collision.js';
import {
  processMultiverseTelemetry,
  triggerZeroHourScenario,
  resetTelemetryAdaptation
} from './telemetry.js';

const $ = id => document.getElementById(id);
const fmt = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : '—');
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
));

const colors = {
  Stable: '#5ce6bc',
  Warning: '#f4c164',
  Unstable: '#ff996c',
  Critical: '#ff667a',
  'Collapse risk': '#c88eff'
};
const color = u => colors[status(u.stability)];

let currentSeed = 42;
let engine = new Engine(currentSeed, 18, true);
let selected = engine.universes[0].id;
let inspectedId = engine.universes[0].id;
let drawerOpen = false;
let running = true;
let activeView = 'galaxy';
let accumulator = 0;
let lastFrame = performance.now();
let lastRender = 0;
let viewStamp = 0;
let toastTimer = null;
let autoShieldEnabled = false;
let collisionStepCounter = 0;
let forecastWorker = null;
let forecastPending = false;
let pipelineMode = 'adapted'; // 'adapted' vs 'raw'

let random = seededRandom(8042);

let telemetryState = processMultiverseTelemetry(engine.universes, engine.time);
const getObservedUniverses = () =>
  pipelineMode === 'adapted' ? telemetryState.fusedUniverses : telemetryState.rawUniverses;

let monitoringResults = monitorAll(getObservedUniverses(), engine.time);
let anomalyResults = detectAll(getObservedUniverses(), engine.time);
let collisionReport = runCollisionAssessment(false);

const starfield = createStarfield($('starCanvas'));
const miniPlanet = createMiniPlanetPreview($('miniPlanet'));

const getSelected = () =>
  getObservedUniverses().find(u => u.id === (selected || inspectedId)) || getObservedUniverses()[0];

const space = createSpace(
  $('map'),
  $('overlay'),
  () => engine,
  () => (drawerOpen ? selected : null),
  selectUniverse,
  color,
  () => {
    const corruptedMap = new Map();
    for (const rep of telemetryState.reports) {
      if (rep.corrupted || rep.integrityStatus === 'Insufficient Data (Uncertain)') {
        corruptedMap.set(rep.universeId, {
          uncertain: rep.integrityStatus === 'Insufficient Data (Uncertain)',
          band: rep.uncertaintyBand,
          rawMode: pipelineMode === 'raw'
        });
      }
    }
    return {
      displayUniverses: getObservedUniverses(),
      corruptedMap,
      anomalySet: new Set(anomalyResults.filter(a => a.anomalyDetected).map(a => a.universeId)),
      collisionPairs: collisionReport.pairPredictions.slice(0, 8)
    };
  },
  view => {
    starfield.setParallax(Math.sin(view.yaw || 0), view.pitch || 0);
    const now = performance.now();
    if (now - viewStamp < 180) return;
    viewStamp = now;
    $('orbitToggle').setAttribute('aria-pressed', view.autoOrbit);
  }
);

function getUncertainSet() {
  if (pipelineMode !== 'adapted') return new Set();
  return new Set(
    telemetryState.reports
      .filter(r => r.integrityStatus === 'Insufficient Data (Uncertain)')
      .map(r => r.universeId)
  );
}

function forecastHorizon(n) { return n <= 18 ? 30 : n <= 35 ? 20 : 12; }

// At large populations, keep the full all-pairs forecast off the rendering thread.
function cancelLargeForecast() {
  forecastWorker?.terminate();
  forecastWorker = null;
  forecastPending = false;
}

function runCollisionAssessment(allowAuto = false) {
  const obs = getObservedUniverses();
  const horizonSeconds = forecastHorizon(obs.length);
  const options = {
    horizonSeconds, world: engine.world, spatial3D: engine.spatial3D,
    uncertainIds: getUncertainSet()
  };
  if (obs.length <= 90 || typeof Worker === 'undefined') {
    return assessCollisionAndPrevention(obs, engine.time, {
      ...options, autoPrevent: allowAuto && autoShieldEnabled, engine
    });
  }

  // Manual changes (including feed switches, reset and crisis launch) invalidate old forecasts.
  if (!allowAuto) cancelLargeForecast();
  if (!forecastWorker) {
    forecastWorker = new Worker(new URL('./forecast-worker.js', import.meta.url), {type:'module'});
    forecastWorker.onmessage = ({data}) => {
      forecastPending = false;
      if (data.error) {
        console.error('Forecast worker:', data.error);
        return;
      }
      collisionReport = data;
      if (autoShieldEnabled && !engine.doomsdayActive && engine.time - data.time <= 6) {
        const actions = applyAutonomousPrevention(engine, data.preventionPlan, {uncertainIds:getUncertainSet()});
        if (actions.length) {
          telemetryState = processMultiverseTelemetry(engine.universes, engine.time);
          monitoringResults = monitorAll(getObservedUniverses(), engine.time);
          notice('🛡️ Auto-Shield: ' + actions[0].strategy + ' on ' + actions[0].universeName);
        }
      }
      render();
    };
    forecastWorker.onerror = event => {
      forecastPending = false;
      console.error('Forecast worker:', event.message);
      cancelLargeForecast();
    };
  }
  if (!forecastPending) {
    forecastPending = true;
    // The forecast needs current factors, but not the bulky past time series.
    const snapshot = obs.map(({stabilityHistory, energyHistory, clockHistory, ...u}) => u);
    forecastWorker.postMessage({universes:snapshot, time:engine.time, options});
  }
  // Keep previous finished report during automatic refresh; explicit changes show pending.
  return allowAuto ? collisionReport : {
    time:null, horizonSeconds, pairPredictions:[], universeRisk:{}, predictedCollisions:null,
    executedActions:[], preventionPlan:[]
  };
}

function advance() {
  engine.step();
  telemetryState = processMultiverseTelemetry(engine.universes, engine.time);
  const obs = getObservedUniverses();

  monitoringResults = monitorAll(obs, engine.time);
  const adaptedAnomalies = detectAll(telemetryState.fusedUniverses, engine.time);
  anomalyResults = pipelineMode === "adapted" ? adaptedAnomalies : obs.map(u => detectAnomaly(u, engine.time));

  collisionStepCounter++;
  const stride = obs.length > 90 ? 4 : obs.length > 35 ? 3 : 1;
  if (collisionStepCounter % stride === 0 || autoShieldEnabled) {
    collisionReport = runCollisionAssessment(true);
    if (collisionReport.executedActions.length > 0) {
      telemetryState = processMultiverseTelemetry(engine.universes, engine.time);
      monitoringResults = monitorAll(getObservedUniverses(), engine.time);
      anomalyResults = getObservedUniverses().map(u => detectAnomaly(u, engine.time));
      const act = collisionReport.executedActions[0];
      notice(`🛡️ Auto-Shield: ${act.strategy} on ${act.universeName}`);
    }
  }
}

function refreshAnalyticsNow() {
  telemetryState = processMultiverseTelemetry(engine.universes, engine.time);
  monitoringResults = monitorAll(getObservedUniverses(), engine.time);
  anomalyResults = getObservedUniverses().map(u => detectAnomaly(u, engine.time));
  collisionReport = runCollisionAssessment(false);
}

// =====================================================================
// NAVIGATION & SELECTION (3 TABS: galaxy | universes | doom)
// =====================================================================
function switchMainView(viewName) {
  activeView = viewName;
  for (const btn of document.querySelectorAll('.phase-tab')) {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  }
  for (const v of ['galaxy', 'universes', 'doom']) {
    $('view-' + v).hidden = v !== viewName;
  }
  if (viewName !== 'galaxy') {
    $('inspector').hidden = true;
    document.body.classList.remove('inspecting');
  } else if (drawerOpen) {
    $('inspector').hidden = false;
    document.body.classList.add('inspecting');
  }
  render();
}

function selectUniverse(id, openDrawer = true) {
  if (!engine.universes.some(u => u.id === id)) return;
  selected = id;
  inspectedId = id;
  syncUniversePickers();
  if (openDrawer) {
    if (activeView !== 'galaxy') switchMainView('galaxy');
    drawerOpen = true;
    $('inspector').hidden = false;
    document.body.classList.add('inspecting');
  }
  render();
}

function closeInspector() {
  drawerOpen = false;
  $('inspector').hidden = true;
  document.body.classList.remove('inspecting');
}

function syncUniversePickers() {
  const optionsHtml = engine.universes
    .map(u => `<option value="${u.id}">${esc(u.id)} · ${esc(u.name)} (${esc(u.profile)})</option>`)
    .join('');
  for (const id of ['uniSelect', 'doomUniverseSelect']) {
    const el = $(id);
    if (!el) continue;
    if (el.dataset.count !== String(engine.universes.length) || el.dataset.seed !== String(engine.seed)) {
      el.innerHTML = optionsHtml;
      el.dataset.count = String(engine.universes.length);
      el.dataset.seed = String(engine.seed);
    }
    el.value = inspectedId;
  }
}

function factorValue(u, key) {
  const v = u[key];
  if (v && typeof v === 'object') {
    return `(${fmt(v.x, 1)}, ${fmt(v.y, 1)}, ${fmt(v.z || 0, 1)})`;
  }
  if (key === 'selfHealingCapacity') return fmt(v * 100, 0);
  return fmt(
    v,
    ['dimensionalFrequency', 'temporalRecoveryRate', 'energyLeakage', 'stabilityTrend', 'expansionRate'].includes(key) ? 3 : 1
  );
}

function initStaticControls() {
  $('categories').innerHTML = FACTORS.map(g =>
    '<div class="category-row"><span>' + g.label + '</span><strong id="c_' + g.key + '">—</strong><div class="track"><i id="b_' + g.key + '"></i></div></div>'
  ).join('');
  $('eventType').innerHTML = EVENTS.map(([key, label]) => `<option value="${key}">${label}</option>`).join('');
  $('randomEvent').innerHTML = '<option value="any">Random event</option>' +
    EVENTS.filter(e => e[0] !== 'recover').map(([k, l]) => `<option value="${k}">${l}</option>`).join('');
}

// =====================================================================
// TAB 1 FLOATING QUICK INSPECTOR
// =====================================================================
function renderInspector(u) {
  if (!u || !drawerOpen) return;
  const c = color(u);
  $('selectedId').textContent = u.id;
  $('selectedName').textContent = u.name;
  $('selectedProfile').textContent = u.profile;
  $('stateBadge').textContent = status(u.stability);
  $('stateBadge').style.color = c;

  $('selectedScore').textContent = fmt(u.stability) + '%';
  $('selectedScore').style.color = c;
  $('gaugeValue').textContent = fmt(u.stability, 0);
  $('gaugeValue').style.color = c;
  $('gauge').style.background = `conic-gradient(${c} ${u.stability}%, #1c3047 ${u.stability}%)`;
  $('trend').textContent = `${u.stabilityTrend >= 0 ? '+' : ''}${fmt(u.stabilityTrend, 2)} pts/s`;

  const props = [
    ['3D XYZ', `(${fmt(u.position.x, 0)}, ${fmt(u.position.y, 0)}, ${fmt(u.position.z || 0, 0)})`],
    ['RADIUS', `${fmt(u.radius, 1)} DU`],
    ['ENERGY', `${fmt(u.energyDensity, 1)} EU`],
    ['INTEGRITY', `${fmt(u.boundaryIntegrity, 0)}%`]
  ];
  $('profileGrid').innerHTML = props.map(([k, v]) => `<div><span>${k}</span><strong>${esc(v)}</strong></div>`).join('');
  for (const g of FACTORS) {
    const v = u.categories[g.key];
    $('c_' + g.key).textContent = fmt(v, 0) + '%';
    $('b_' + g.key).style.width = v + '%';
    $('b_' + g.key).style.background = color({ stability: v });
  }
}

// =====================================================================
// TAB 2: UNIVERSES (PHASES 2, 3, 4 + ALL PROPERTIES & 30 FACTORS)
// =====================================================================
function renderUniversesTab() {
  const obs = getObservedUniverses();
  const u = obs.find(x => x.id === inspectedId) || obs[0];
  const mon = monitoringResults.find(r => r.universeId === u.id) || monitoringResults[0];
  const anom = anomalyResults.find(a => a.universeId === u.id) || anomalyResults[0];
  const colRisk = collisionReport.universeRisk[u.id];

  $('uniKpiStrip').innerHTML = [
    ['STABILITY (USI)', `${fmt(u.stability, 1)}%`, `${status(u.stability)} · ${mon.trend.phase}`],
    ['WEAKEST SUBSYSTEM', mon.weakestCategory.toUpperCase(), `${fmt(u.categories[mon.weakestCategory], 0)}% subsystem score`],
    ['AI ANOMALY SCORE', anom?.ready ? `${fmt(anom.anomalyScore, 1)} / 100` : 'LEARNING', anom?.earlyWarning ? '⚡ Early Pre-Instability Warning' : (anom?.severity || 'Warming up 10s')],
    [(collisionReport.horizonSeconds || 30) + 's COLLISION RISK', colRisk ? `${fmt(colRisk.maxCollisionRisk, 0)}%` : 'SCANNING', colRisk?.nearestThreatPartner ? `Nearest: ${colRisk.nearestThreatPartner} (${fmt(colRisk.minPredictedGap, 1)} DU)` : 'Forecast pending']
  ].map(([k, v, sub]) => `<div class="kpi-card"><span>${k}</span><strong>${v}</strong><small>${esc(sub)}</small></div>`).join('');

  // Quick Fix button state
  const topFix = mon.recommendations.find(r => r.suggestedIntervention);
  $('deployQuickFixBtn').disabled = !topFix;
  $('deployQuickFixBtn').dataset.fixEv = topFix?.suggestedIntervention || '';

  // All Intrinsic Properties + All 30 Factors
  $('uniPropsHeading').textContent = `${u.name} (${u.id}) — Core Properties & All 30 Factors`;
  $('uniIntrinsicGrid').innerHTML = [
    ['PROFILE', u.profile],
    ['RADIUS / BASE', `${fmt(u.radius, 1)} / ${fmt(u.baseRadius, 1)} DU`],
    ['ENERGY / BASE', `${fmt(u.energyDensity, 1)} / ${fmt(u.baseEnergy, 1)} EU`],
    ['FREQ / BASE', `${fmt(u.dimensionalFrequency, 3)} / ${fmt(u.baseFrequency, 2)} FU`],
    ['CLOCK RATE', `${fmt(u.clockRate ?? 1, 3)}×`],
    ['3D POSITION', factorValue(u, 'position')],
    ['SELF-HEALING', `${fmt(u.selfHealingCapacity * 100, 0)}%`],
    ['TOLERANCE', `${fmt(u.stressTolerance, 0)}%`]
  ].map(([k, v]) => `<div class="intrinsic-box"><span>${k}</span><strong>${esc(v)}</strong></div>`).join('');

  $('uni30Grid').innerHTML = FACTORS.map(grp =>
    `<article class="factor-card"><h3>${esc(grp.label)} <span>${fmt(u.categories[grp.key], 0)}% · Weight ${Math.round(WEIGHTS[grp.key] * 100)}%</span></h3>` +
    grp.items.map(([key, label, unit]) =>
      `<div class="factor"><div class="factor-top"><span>${esc(label)}</span><strong>${esc(factorValue(u, key))} <small>${esc(unit)}</small></strong></div></div>`
    ).join('') + `</article>`
  ).join('');
}

// =====================================================================
// TAB 3: DOOM PROTOCOL (CONFLICTING & CORRUPTED TELEMETRY)
// =====================================================================
function renderDoomTab() {
  const ts = telemetryState;
  const cmp = ts.comparison;

  $('modeAdaptedBtn').classList.toggle('active', pipelineMode === 'adapted');
  $('modeRawBtn').classList.toggle('active', pipelineMode === 'raw');
  $('modeAdaptedBtn').setAttribute('aria-pressed', pipelineMode === 'adapted');
  $('modeRawBtn').setAttribute('aria-pressed', pipelineMode === 'raw');
  $('doomBeforeCard').classList.toggle('pipeline-selected', pipelineMode === 'raw');
  $('doomAfterCard').classList.toggle('pipeline-selected', pipelineMode === 'adapted');
  const active = pipelineMode === 'raw' ? cmp.before : cmp.after;
  const modeLabel = pipelineMode === 'raw' ? 'BEFORE ADAPTATION · Raw primary feed' : 'AFTER ADAPTATION · Reconciled sensor feed';
  $('doomActiveReadout').textContent = modeLabel + ' | USI error: ' + fmt(active.usiMae, 2) + ' pts | False alarms: ' + active.falseAlarms + ' | Missed threats: ' + active.missedThreats + (pipelineMode === 'adapted' ? ' | Quarantined: ' + active.uncertainQuarantines : '') + ' · This feed drives the Galaxy and Universe tabs.';


  $('doomStatusBadge').textContent = engine.doomsdayActive ? 'DOOMSDAY INCURSION ACTIVE' : ts.crisisActive
    ? `${ts.corruptedCount} Worlds Under Telemetry Attack`
    : 'Clean Telemetry';
  $('doomStatusBadge').style.color = (engine.doomsdayActive || ts.crisisActive) ? '#ff667a' : '#5ce6bc';

  $('doomBeforeStats').innerHTML = [
    ['USI ERROR (MAE)', `${fmt(cmp.before.usiMae, 1)} pts`, cmp.before.usiMae > 3 ? '#ff667a' : '#5ce6bc'],
    ['FALSE ALARMS', String(cmp.before.falseAlarms), cmp.before.falseAlarms > 0 ? '#ff667a' : '#5ce6bc'],
    ['MISSED THREATS', String(cmp.before.missedThreats), cmp.before.missedThreats > 0 ? '#ff667a' : '#5ce6bc']
  ].map(([lbl, val, col]) => `<div class="margin-cell"><span>${lbl}</span><strong style="color:${col}">${val}</strong></div>`).join('');

  $('doomAfterStats').innerHTML = [
    ['USI ERROR (MAE)', `${fmt(cmp.after.usiMae, 1)} pts`, cmp.after.usiMae < 3 ? '#b7ff4a' : '#f4c164'],
    ['FALSE ALARMS', String(cmp.after.falseAlarms), cmp.after.falseAlarms === 0 ? '#b7ff4a' : '#ff667a'],
    ['MISSED / QUARANTINED', `${cmp.after.missedThreats} / ${cmp.after.uncertainQuarantines}`, '#6ef0ff']
  ].map(([lbl, val, col]) => `<div class="margin-cell"><span>${lbl}</span><strong style="color:${col}">${val}</strong></div>`).join('');

  const rep = ts.reports.find(r => r.universeId === inspectedId) || ts.reports[0];
  if (rep) {
    $('doomDiscrepancyNote').textContent = rep.discrepancyNote;
    $('doomSensorTriplet').innerHTML = rep.channelAudits.map(ch => {
      const stCol = ch.faulty ? '#ff667a' : '#5ce6bc';
      const violText = ch.violations.length ? ch.violations.join('; ') : 'Physics invariants verified';
      return (
        `<div class="sensor-box ${ch.faulty ? 'faulty' : ''}">` +
        `<div class="diag-head"><span>${esc(ch.sensor)}</span><span style="color:${stCol};font:bold 11px var(--mono)">${ch.faulty ? 'CORRUPTED / SPOOFED' : 'VERIFIED'}</span></div>` +
        `<div class="sensor-metrics">` +
        `<div><span>REPORTED USI</span><strong>${fmt(ch.reportedStability, 1)}%</strong></div>` +
        `<div><span>INTEGRITY</span><strong>${fmt(ch.reportedIntegrity, 1)}%</strong></div>` +
        `<div><span>ENERGY</span><strong>${fmt(ch.reportedEnergy, 1)} EU</strong></div>` +
        `<div><span>TRUST WEIGHT</span><strong style="color:${stCol}">${Math.round(ch.weight * 100)}%</strong></div>` +
        `</div>` +
        `<div class="diag-sub">${esc(violText)}</div>` +
        `</div>`
      );
    }).join('');
  }

  const sortedRows = [...cmp.rows].sort((a, b) => (b.corruptionMode ? 1 : 0) - (a.corruptionMode ? 1 : 0));
  $('doomMatrixBody').innerHTML = sortedRows.map(row => {
    const bCol = row.beforeOutcome === 'Accurate' ? '#92accb' : '#ff667a';
    const aCol = row.afterOutcome === 'VERIFIED ACCURATE'
      ? '#b7ff4a'
      : row.afterOutcome === 'UNCERTAINTY QUARANTINE'
        ? '#f4c164'
        : '#ff667a';
    return (
      `<tr>` +
      `<td><button data-doom-pick="${row.universeId}">${esc(row.universeName)} · ${esc(row.universeId)}</button></td>` +
      `<td style="color:${row.corruptionMode ? '#f4c164' : '#92accb'}">${esc(row.corruptionMode || 'Clean')}</td>` +
      `<td>${fmt(row.trueStability, 1)}%</td>` +
      `<td style="color:${row.beforeOutcome !== 'Accurate' ? '#ff667a' : '#edf4ff'}">${fmt(row.rawStability, 1)}%</td>` +
      `<td style="color:#6ef0ff;font-weight:700">${fmt(row.fusedStability, 1)}% ± ${fmt(row.uncertaintyBand, 1)}</td>` +
      `<td>${fmt(row.confidence, 0)}%</td>` +
      `<td style="color:${bCol};font-weight:700">${esc(row.beforeOutcome)}</td>` +
      `<td style="color:${aCol};font-weight:700">${esc(row.afterOutcome)}</td>` +
      `</tr>`
    );
  }).join('');
}

// =====================================================================
// MASTER RENDER & LOOP
// =====================================================================
function render() {
  const obs = getObservedUniverses();
  $('runStatus').innerHTML = '<i></i> ' + (running ? 'LIVE' : 'PAUSED');
  $('runStatus').classList.toggle('running', running);
  $('play').textContent = running ? 'Ⅱ Pause' : '▶ Play';
  $('step').disabled = running;

  const modeBadge = $('galaxyModeBadge');
  modeBadge.hidden = !engine.doomsdayActive && !telemetryState.crisisActive && pipelineMode === 'adapted';
  modeBadge.textContent = engine.doomsdayActive
    ? '☄ DOOMSDAY INCURSION · ' + engine.links.filter(l => l.gap <= 0).length + ' / ' + engine.links.length + ' pairs in contact'
    : pipelineMode === 'raw' ? 'BEFORE ADAPTATION · RAW FEED' : 'AFTER ADAPTATION · FUSED FEED';
  modeBadge.style.color = engine.doomsdayActive || pipelineMode === 'raw' ? '#ff667a' : '#6ef0ff';
  $('count').textContent = obs.length;
  $('meanStability').textContent = fmt(mean(obs.map(u => u.stability)), 0) + '%';
  $('simTime').textContent = fmt(engine.time, 2) + ' s';

  const readyAnom = anomalyResults.some(a => a.ready);
  const anomCount = anomalyResults.filter(a => a.anomalyDetected).length;
  $('topAnomalies').textContent = readyAnom ? String(anomCount) : 'LEARN';
  $('topAnomalies').style.color = anomCount > 0 ? '#c88eff' : '#6ef0ff';

  const incCount = collisionReport.predictedCollisions;
  $('forecastLabel').textContent = (collisionReport.horizonSeconds || 30) + 's COLLISIONS';
  $('overlaps').textContent = incCount == null ? 'SCAN' : String(incCount);
  $('overlaps').title = collisionReport.time == null ? 'Calculating all-pairs forecast' : 'Forecast snapshot at ' + fmt(collisionReport.time, 2) + ' simulated seconds';
  $('overlaps').style.color = incCount > 0 ? '#ff667a' : '#5ce6bc';

  const riskTotal = anomCount + (incCount ?? 0);
  $('navRiskBadge').hidden = riskTotal === 0;
  $('navRiskBadge').textContent = String(riskTotal);

  const doomCount = engine.doomsdayActive ? engine.universes.length : telemetryState.corruptedCount;
  $('navDoomBadge').hidden = doomCount === 0;
  $('navDoomBadge').textContent = String(doomCount);

  syncUniversePickers();
  if (drawerOpen) renderInspector(getSelected());
  if (activeView === 'universes') renderUniversesTab();
  else if (activeView === 'doom') renderDoomTab();
}

function notice(msg) {
  clearTimeout(toastTimer);
  $('toast').hidden = false;
  $('toast').textContent = msg;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3000);
}

function resetGalaxy(seedVal, popVal) {
  currentSeed = seedVal;
  cancelLargeForecast();
  engine.reset(currentSeed, popVal);
  pipelineMode = "adapted";
  resetAnomalyDetector();
  resetCollisionPrevention();
  resetTelemetryAdaptation();
  space.clearTrails();
  random = seededRandom(currentSeed + 8000);
  collisionStepCounter = 0;

  telemetryState = processMultiverseTelemetry(engine.universes, engine.time);
  selected = engine.universes[0].id;
  inspectedId = engine.universes[0].id;
  monitoringResults = monitorAll(getObservedUniverses(), engine.time);
  anomalyResults = detectAll(getObservedUniverses(), engine.time);
  collisionReport = runCollisionAssessment(false);

  accumulator = 0;
  space.overview(false);
  space.setAutoOrbit(true);
  render();
}

// =====================================================================
// INTERACTIVE EVENTS
// =====================================================================
for (const btn of document.querySelectorAll('.phase-tab')) {
  btn.addEventListener('click', () => switchMainView(btn.dataset.view));
}

$('closeInspector').onclick = closeInspector;
$('focusView').onclick = () => space.focus(selected);
$('openDeepDiag').onclick = () => {
  inspectedId = selected || inspectedId;
  switchMainView('universes');
};

$('orbitToggle').onclick = () => {
  const v = !space.getAutoOrbit();
  space.setAutoOrbit(v);
  $('orbitToggle').setAttribute('aria-pressed', v);
};
for (const [id, fn] of [
  ['cubeToggle', v => space.setCube(v)],
  ['trailsToggle', v => space.setTrails(v)],
  ['linksToggle', v => space.setLinks(v)],
  ['labelsToggle', v => space.setLabels(v)]
]) {
  $(id).onclick = () => {
    const v = $(id).getAttribute('aria-pressed') !== 'true';
    $(id).setAttribute('aria-pressed', v);
    fn(v);
  };
}

$('zoomIn').onclick = () => space.zoom(0.74);
$('zoomOut').onclick = () => space.zoom(1.35);
$('perspectiveView').onclick = () => { space.overview(false); space.setAutoOrbit(true); };
$('resetView').onclick = () => space.overview(true);

$('play').onclick = () => {
  running = !running;
  accumulator = 0;
  lastFrame = performance.now();
  render();
};
$('step').onclick = () => { advance(); render(); };
$('reset').onclick = () => {
  resetGalaxy(currentSeed, Number($('population').value));
  notice(`↻ Spherical galaxy reset · ${engine.universes.length} worlds`);
};
$('population').onchange = () => {
  resetGalaxy(currentSeed, Number($('population').value));
  notice(`🌌 ${engine.universes.length} worlds active`);
};
$('speed').onchange = () => { accumulator = 0; };

$('randomizeBtn').onclick = () => {
  const newSeed = Math.floor(Math.random() * 999999) + 100;
  resetGalaxy(newSeed, Number($('population').value));
  if (!running) { running = true; lastFrame = performance.now(); }
  notice(`🎲 Randomized Spherical Galaxy · Seed #${newSeed}`);
};

$('randomInject').onclick = () => {
  const choices = EVENTS.filter(e => e[0] !== 'recover');
  const mode = $('randomEvent').value;
  const type = mode === 'any' ? choices[Math.floor(random() * choices.length)][0] : mode;
  const u = engine.universes[Math.floor(random() * engine.universes.length)];
  if (u && engine.inject(u.id, type)) {
    refreshAnalyticsNow();
    render();
    notice(`⚡ ${EVENTS.find(e => e[0] === type)?.[1] || type} → ${u.name}`);
  }
};

$('chaosBurst').onclick = () => {
  const choices = EVENTS.filter(e => e[0] !== 'recover');
  let hits = 0;
  for (let i = 0; i < 4; i++) {
    const type = choices[Math.floor(Math.random() * choices.length)][0];
    const u = engine.universes[Math.floor(Math.random() * engine.universes.length)];
    if (u && engine.inject(u.id, type)) hits++;
  }
  refreshAnalyticsNow();
  render();
  notice(`🌪️ Chaos Burst across ${hits} worlds`);
};

$('inject').onclick = () => {
  const target = selected || inspectedId;
  if (target && engine.inject(target, $('eventType').value)) {
    refreshAnalyticsNow();
    render();
    notice(`⚡ Injected ${$('eventType').value} into ${target}`);
  }
};

$('transportAutoShield').onchange = e => {
  autoShieldEnabled = e.target.checked;
  render();
  notice(autoShieldEnabled ? '🛡️ Stark Auto-Shield engaged' : 'Auto-Shield standby');
};

$('uniSelect').onchange = e => { inspectedId = e.target.value; selected = inspectedId; render(); };
$('doomUniverseSelect').onchange = e => { inspectedId = e.target.value; selected = inspectedId; render(); };

$('viewIn3DBtn').onclick = () => {
  selectUniverse(inspectedId, true);
  space.focus(inspectedId);
};

$('deployQuickFixBtn').onclick = () => {
  const ev = $('deployQuickFixBtn').dataset.fixEv;
  const uObj = engine.universes.find(x => x.id === inspectedId);
  if (ev && uObj && engine.inject(uObj.id, ev)) {
    refreshAnalyticsNow();
    render();
    notice(`🛡️ Deployed ${ev} on ${uObj.name}`);
  }
};

// Zero Hour Crisis & Before/After Controls
function setPipelineMode(mode) {
  pipelineMode = mode;
  space.clearTrails();
  monitoringResults = monitorAll(getObservedUniverses(), engine.time);
  anomalyResults = getObservedUniverses().map(u => detectAnomaly(u, engine.time));
  collisionReport = runCollisionAssessment(false);
  render();
  notice(mode === 'adapted'
    ? '🛡️ After Adaptation: Multi-Sensor Fusion & Physics Audit active'
    : '⚠️ Before Adaptation: Trusting raw corrupted feed');
}
$('modeAdaptedBtn').onclick = () => setPipelineMode('adapted');
$('modeRawBtn').onclick = () => setPipelineMode('raw');

function launchDoomCrisis(type) {
  if (type === 'clear') {
    resetGalaxy(currentSeed, engine.universes.length);
    notice('Normal galaxy restored · clean feeds');
    return;
  }
  if (type === 'doomsday_incursion') {
    triggerZeroHourScenario(engine, 'clear');
    engine.launchDoomsday();
    pipelineMode = 'adapted';
    autoShieldEnabled = false;
    $('transportAutoShield').checked = false;
    running = true;
    accumulator = 0;
    lastFrame = performance.now();
    refreshAnalyticsNow();
    closeInspector();
    space.overview(false);
    switchMainView('galaxy');
    notice('☄ DOOMSDAY INCURSION: All universes converging. Reset to restore normal galaxy.');
    return;
  }
  // Each telemetry demonstration starts from a clean, independent scenario.
  if (engine.doomsdayActive || telemetryState.crisisActive) {
    const previousMode = pipelineMode;
    resetGalaxy(currentSeed, engine.universes.length);
    pipelineMode = previousMode;
  }
  const info = triggerZeroHourScenario(engine, type);
  if (info?.targets?.length) {
    inspectedId = info.targets[0];
    selected = inspectedId;
  }
  if (type !== 'clear' && !running) {
    running = true;
    accumulator = 0;
    lastFrame = performance.now();
  }
  refreshAnalyticsNow();
  render();
  notice(info?.description || 'Telemetry updated');
}
$('crisisDoomsdayBtn').onclick = () => launchDoomCrisis('doomsday_incursion');
$('crisisFullBtn').onclick = () => launchDoomCrisis('full_zero_hour');
$('crisisPhantomBtn').onclick = () => launchDoomCrisis('phantom_collapse');
$('crisisMaskedBtn').onclick = () => launchDoomCrisis('masked_incursion');
$('crisisStormBtn').onclick = () => launchDoomCrisis('sensor_storm');
$('crisisClearBtn').onclick = () => launchDoomCrisis('clear');

document.addEventListener('click', e => {
  const actBtn = e.target.closest('button[data-act-u]');
  if (actBtn && !actBtn.disabled) {
    const uId = actBtn.dataset.actU;
    const ev = actBtn.dataset.actEv;
    const uObj = engine.universes.find(x => x.id === uId);
    if (uObj) {
      applyAutonomousPrevention(
        engine,
        [{
          universeId: uId,
          universeName: uObj.name,
          pairId: null,
          priority: 'Immediate',
          intervention: ev,
          strategy: 'Operator Countermeasure',
          rationale: `Deployed ${ev}`,
          onCooldown: false
        }],
        { maxActionsPerStep: 1 }
      );
      refreshAnalyticsNow();
      render();
      notice(`🛡️ Deployed ${ev} on ${uObj.name}`);
    }
    return;
  }

  const doomPick = e.target.closest('[data-doom-pick]');
  if (doomPick) {
    inspectedId = doomPick.dataset.doomPick;
    selected = inspectedId;
    render();
  }
});

$('fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    notice('Fullscreen unavailable');
  }
};

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && drawerOpen) closeInspector();
});

function frame(now) {
  const dt = Math.min(0.25, (now - lastFrame) / 1000);
  lastFrame = now;

  if (running) {
    accumulator += dt * Number($('speed').value);
    // Yield to rendering between large-world simulation steps; avoid runaway catch-up.
    if (engine.count > 90) accumulator = Math.min(accumulator, DT * 2);
    let steps = 0;
    while (accumulator >= DT) {
      advance();
      accumulator -= DT;
      if (engine.count > 90 && ++steps >= 1) break;
    }
    if (now - lastRender > 180) {
      render();
      lastRender = now;
    }
  }

  starfield.draw(now);
  if (activeView === 'galaxy') {
    space.draw(now, dt);
    if (drawerOpen) {
      const u = getSelected();
      const idx = getObservedUniverses().indexOf(u);
      const isAnom = anomalyResults.find(a => a.universeId === u?.id)?.anomalyDetected;
      miniPlanet.draw(u, idx, color, isAnom, now);
    }
  }

  requestAnimationFrame(frame);
}

initStaticControls();
syncUniversePickers();
render();
requestAnimationFrame(frame);

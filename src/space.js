// Native WebGL 3D Multiverse Renderer + Holographic 3D Spatial HUD.
// Renders procedural FBM 3D planets, 3D tilted planetary rings, 3D wireframe bounding cube,
// 3D depth floor grid, 3D motion trails, Phase-3 AI anomaly shields, and Phase-4 3D collision corridors.
// Zero external dependencies or CDN required.

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];
const unit = a => {
  const n = Math.hypot(...a) || 1;
  return a.map(v => v / n);
};
const minus = (a, b) => a.map((v, i) => v - b[i]);
const clamp = (v, l, h) => Math.max(l, Math.min(h, v));

const palettes = [
  '#398af3', '#fb9549', '#aa79ff', '#e06dc5', '#40e0ae', '#ffc953',
  '#44cde9', '#ec6679', '#aeb8ed', '#84d468', '#db8bff', '#e8b792'
];
export const planetColor = i => palettes[i % palettes.length];
const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

function shader(gl, type, source) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw Error(gl.getShaderInfoLog(sh));
  }
  return sh;
}

function makeRenderer(canvas) {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: true,
    premultipliedAlpha: false
  });
  if (!gl) return null;

  // 1. 3D Planet Sphere Shader (procedural continents, gas bands, clouds, rim glow, magma rifts, anomaly pulse)
  const vert = `
    attribute vec3 aNormal;
    uniform vec3 uCenter, uEye, uRight, uUp, uForward;
    uniform float uRadius, uAspect, uFocal, uOrtho, uDistance;
    varying vec3 vNormal;
    void main() {
      vec3 q = uCenter + aNormal * uRadius - uEye;
      float z = dot(q, uForward);
      vNormal = aNormal;
      float w = mix(z, uDistance, uOrtho);
      gl_Position = vec4(
        dot(q, uRight) * uFocal / uAspect,
        dot(q, uUp) * uFocal,
        uOrtho > 0.5 ? (z / 6000.0) * w : 1.0004 * z - 2.0004,
        w
      );
    }`;

  const frag = `
    precision highp float;
    varying vec3 vNormal;
    uniform vec3 uColor, uEye, uCenter, uStatus;
    uniform float uIndex, uTime, uStyle, uDamage, uAnomaly;
    float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    float noise(vec3 p) {
      vec3 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
        mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
        f.z
      );
    }
    float fbm(vec3 p) {
      float a = 0.5, s = 0.0;
      for (int i = 0; i < 4; i++) {
        s += a * noise(p);
        p = p * 2.04 + vec3(1.3, 2.2, -0.7);
        a *= 0.5;
      }
      return s;
    }
    void main() {
      vec3 n = normalize(vNormal);
      vec3 eye = normalize(uEye - uCenter);
      float angle = uTime * 0.065 + uIndex * 1.37;
      vec3 p = vec3(n.x * cos(angle) + n.z * sin(angle), n.y, -n.x * sin(angle) + n.z * cos(angle));
      float terrain = fbm(p * 5.0 + uIndex * 2.7);
      float grain = fbm(p * 22.0 + uIndex);
      float bands = 0.5 + 0.5 * sin(p.y * 29.0 + terrain * 10.0);
      float cloud = smoothstep(0.50, 0.72, fbm(p * 9.0 + vec3(uTime * 0.03, uIndex, 0.0)));
      vec3 base = mix(uColor * 0.22, uColor * 1.18, smoothstep(0.15, 0.78, terrain));
      if (uStyle < 0.9) {
        base = mix(base, vec3(0.14, 0.62, 0.43) * mix(0.65, 1.5, grain), smoothstep(0.49, 0.63, terrain));
      } else if (uStyle < 1.9) {
        base = mix(uColor * 0.21, mix(uColor, vec3(1.0, 0.87, 0.67), 0.36), bands * 0.78 + 0.18 * grain);
      } else if (uStyle < 2.9) {
        base = mix(base, mix(uColor, vec3(0.92, 0.97, 1.0), 0.68), smoothstep(0.45, 0.82, terrain));
      } else {
        base = mix(uColor * 0.16, uColor * 1.35, smoothstep(0.28, 0.70, grain));
        base += uColor * 0.34 * smoothstep(0.65, 0.86, terrain);
      }
      base = mix(base, vec3(0.92, 0.97, 1.0), cloud * 0.36);

      vec3 lightDir = normalize(vec3(-0.66, 0.68, 0.88));
      float sun = max(0.0, dot(n, lightDir));
      vec3 halfV = normalize(lightDir + eye);
      float spec = pow(max(0.0, dot(n, halfV)), 26.0) * 0.28;
      float rim = pow(1.0 - clamp(dot(n, eye), 0.0, 1.0), 2.6);

      vec3 light = base * (0.24 + sun * 0.98) + vec3(spec) + uColor * rim * 0.65 + uStatus * rim * 0.32;

      // Glowing dimensional rifts / magma cracks when boundary integrity drops
      float cracks = smoothstep(0.87, 0.98, 1.0 - abs(sin(terrain * 46.0 + grain * 7.0)));
      light += vec3(1.0, 0.18, 0.14) * cracks * uDamage * 0.78;

      // Phase 3 AI Anomaly holographic scanline shimmer
      if (uAnomaly > 0.5) {
        float scan = 0.5 + 0.5 * sin(n.y * 34.0 - uTime * 5.5);
        light += vec3(0.76, 0.52, 1.0) * rim * (0.45 + 0.35 * scan);
      }

      gl_FragColor = vec4(clamp(light, 0.0, 1.0), 1.0);
    }`;

  // 2. 3D Planetary Ring Shader (translucent Saturn/accretion rings tilted in 3D space)
  const ringVert = `
    attribute vec2 aRingCoord;
    uniform vec3 uCenter, uEye, uRight, uUp, uForward, uAxisA, uAxisB;
    uniform float uInner, uOuter, uAspect, uFocal, uOrtho, uDistance;
    varying float vRad;
    varying float vAngle;
    void main() {
      float r = mix(uInner, uOuter, aRingCoord.x);
      float ang = aRingCoord.y;
      vec3 pos = uCenter + (cos(ang) * uAxisA + sin(ang) * uAxisB) * r;
      vec3 q = pos - uEye;
      float z = dot(q, uForward);
      float w = mix(z, uDistance, uOrtho);
      vRad = aRingCoord.x;
      vAngle = ang;
      gl_Position = vec4(
        dot(q, uRight) * uFocal / uAspect,
        dot(q, uUp) * uFocal,
        uOrtho > 0.5 ? (z / 6000.0) * w : 1.0004 * z - 2.0004,
        w
      );
    }`;

  const ringFrag = `
    precision mediump float;
    varying float vRad;
    varying float vAngle;
    uniform vec3 uRingColor;
    uniform float uTime, uAlpha;
    void main() {
      float band1 = 0.55 + 0.45 * sin(vRad * 34.0);
      float band2 = 0.70 + 0.30 * cos(vRad * 14.0 - vAngle * 2.0 + uTime * 0.9);
      float edgeFade = smoothstep(0.0, 0.16, vRad) * (1.0 - smoothstep(0.78, 1.0, vRad));
      float alpha = edgeFade * band1 * band2 * uAlpha;
      gl_FragColor = vec4(uRingColor * (0.85 + 0.35 * band1), alpha);
    }`;

  const program = gl.createProgram();
  gl.attachShader(program, shader(gl, gl.VERTEX_SHADER, vert));
  gl.attachShader(program, shader(gl, gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw Error(gl.getProgramInfoLog(program));
  }

  const ringProg = gl.createProgram();
  gl.attachShader(ringProg, shader(gl, gl.VERTEX_SHADER, ringVert));
  gl.attachShader(ringProg, shader(gl, gl.FRAGMENT_SHADER, ringFrag));
  gl.linkProgram(ringProg);
  if (!gl.getProgramParameter(ringProg, gl.LINK_STATUS)) {
    throw Error(gl.getProgramInfoLog(ringProg));
  }

  // Sphere geometry
  const verts = [], indices = [], lat = 26, lon = 36;
  for (let i = 0; i <= lat; i++) {
    const t = (Math.PI * i) / lat;
    for (let j = 0; j <= lon; j++) {
      const a = (2 * Math.PI * j) / lon;
      verts.push(Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a));
    }
  }
  for (let i = 0; i < lat; i++) {
    for (let j = 0; j < lon; j++) {
      const a = i * (lon + 1) + j, b = a + lon + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  const sphereBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, sphereBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
  const sphereIdx = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sphereIdx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

  // Ring geometry (triangle strip as indexed triangles)
  const ringVerts = [], ringIndices = [], segs = 56;
  for (let j = 0; j <= segs; j++) {
    const a = (2 * Math.PI * j) / segs;
    ringVerts.push(0, a, 1, a);
  }
  for (let j = 0; j < segs; j++) {
    const k = j * 2;
    ringIndices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  const ringBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, ringBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(ringVerts), gl.STATIC_DRAW);
  const ringIdx = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ringIdx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ringIndices), gl.STATIC_DRAW);

  const aNormalLoc = gl.getAttribLocation(program, 'aNormal');
  const U = {};
  for (const name of [
    'Center', 'Eye', 'Right', 'Up', 'Forward', 'Radius', 'Aspect',
    'Focal', 'Ortho', 'Distance', 'Color', 'Status', 'Index', 'Time', 'Style', 'Damage', 'Anomaly'
  ]) {
    U[name] = gl.getUniformLocation(program, 'u' + name);
  }

  const aRingLoc = gl.getAttribLocation(ringProg, 'aRingCoord');
  const RU = {};
  for (const name of [
    'Center', 'Eye', 'Right', 'Up', 'Forward', 'AxisA', 'AxisB',
    'Inner', 'Outer', 'Aspect', 'Focal', 'Ortho', 'Distance', 'RingColor', 'Time', 'Alpha'
  ]) {
    RU[name] = gl.getUniformLocation(ringProg, 'u' + name);
  }

  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);

  return {
    draw(camera, points, now, statusColor, anomalySet, selectedId) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const tSec = (now / 1000) % 600;

      // Pass 1: Opaque 3D procedural planets
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, sphereBuf);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sphereIdx);
      gl.enableVertexAttribArray(aNormalLoc);
      gl.vertexAttribPointer(aNormalLoc, 3, gl.FLOAT, false, 0, 0);

      gl.uniform3fv(U.Eye, camera.eye);
      gl.uniform3fv(U.Right, camera.right);
      gl.uniform3fv(U.Up, camera.up);
      gl.uniform3fv(U.Forward, camera.forward);
      gl.uniform1f(U.Aspect, camera.aspect);
      gl.uniform1f(U.Focal, camera.focal);
      gl.uniform1f(U.Ortho, camera.ortho ? 1 : 0);
      gl.uniform1f(U.Distance, camera.distance);
      gl.uniform1f(U.Time, tSec);

      for (const p of points) {
        if (p.depth < 1 || p.x + p.r * 2 < 0 || p.y + p.r * 2 < 0 || p.x - p.r * 2 > camera.w || p.y - p.r * 2 > camera.h) continue;
        gl.uniform3fv(U.Center, p.world);
        gl.uniform3fv(U.Color, hexRGB(planetColor(p.i)));
        gl.uniform3fv(U.Status, hexRGB(statusColor(p.u)));
        gl.uniform1f(U.Radius, p.u.radius);
        gl.uniform1f(U.Index, p.i);
        gl.uniform1f(U.Style, p.i % 4);
        gl.uniform1f(U.Damage, clamp((72 - p.u.boundaryIntegrity) / 72, 0, 1));
        gl.uniform1f(U.Anomaly, anomalySet?.has(p.u.id) ? 1 : 0);
        gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
      }

      // Pass 2: Translucent 3D planetary & accretion rings (for ringed worlds, anomalies, or selected universe)
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      gl.useProgram(ringProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, ringBuf);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ringIdx);
      gl.disableVertexAttribArray(aNormalLoc);
      gl.enableVertexAttribArray(aRingLoc);
      gl.vertexAttribPointer(aRingLoc, 2, gl.FLOAT, false, 0, 0);

      gl.uniform3fv(RU.Eye, camera.eye);
      gl.uniform3fv(RU.Right, camera.right);
      gl.uniform3fv(RU.Up, camera.up);
      gl.uniform3fv(RU.Forward, camera.forward);
      gl.uniform1f(RU.Aspect, camera.aspect);
      gl.uniform1f(RU.Focal, camera.focal);
      gl.uniform1f(RU.Ortho, camera.ortho ? 1 : 0);
      gl.uniform1f(RU.Distance, camera.distance);
      gl.uniform1f(RU.Time, tSec);

      for (const p of points) {
        const isAnom = anomalySet?.has(p.u.id);
        const isSel = p.u.id === selectedId;
        const hasNaturalRing = p.i % 2 === 0 || p.u.energyDensity > p.u.baseEnergy * 1.08;
        if (!hasNaturalRing && !isAnom && !isSel) continue;
        if (p.depth < 1 || p.x + p.r * 3 < 0 || p.y + p.r * 3 < 0 || p.x - p.r * 3 > camera.w || p.y - p.r * 3 > camera.h) continue;

        const tiltA = 0.42 + (p.i % 5) * 0.17;
        const tiltB = p.i * 1.13 + tSec * 0.12;
        const axisA = unit([Math.cos(tiltB), Math.sin(tiltA) * 0.55, Math.sin(tiltB)]);
        const axisB = unit(cross(axisA, [0, 1, 0.35]));

        gl.uniform3fv(RU.Center, p.world);
        gl.uniform3fv(RU.AxisA, axisA);
        gl.uniform3fv(RU.AxisB, axisB);
        gl.uniform1f(RU.Inner, p.u.radius * 1.32);
        gl.uniform1f(RU.Outer, p.u.radius * (isSel || isAnom ? 2.15 : 1.88));
        gl.uniform3fv(
          RU.RingColor,
          isAnom ? [0.78, 0.54, 1.0] : isSel ? [0.45, 0.94, 1.0] : hexRGB(planetColor(p.i))
        );
        gl.uniform1f(RU.Alpha, isAnom ? 0.58 : isSel ? 0.52 : 0.32);
        gl.drawElements(gl.TRIANGLES, ringIndices.length, gl.UNSIGNED_SHORT, 0);
      }

      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  };
}

// Standalone 3D mini-globe renderer for the Inspector Panel!
export function createMiniPlanetPreview(canvas) {
  let renderer = null;
  try {
    renderer = makeRenderer(canvas);
  } catch {
    renderer = null;
  }
  const focal = 1 / Math.tan(Math.PI / 8);

  return {
    draw(u, index, statusColor, isAnomalous, now = performance.now()) {
      if (!u || !renderer) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(64, Math.round(rect.width || 86));
      const h = Math.max(64, Math.round(rect.height || 86));
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const dist = u.radius * 4.4;
      const cam = {
        eye: [0, u.radius * 0.45, dist],
        right: [1, 0, 0],
        up: [0, 1, 0],
        forward: [0, -0.1, -1],
        focal,
        aspect: w / h,
        w,
        h,
        ortho: false,
        distance: dist
      };
      const pt = {
        u,
        i: Math.max(0, index),
        world: [0, 0, 0],
        depth: dist,
        x: w / 2,
        y: h / 2,
        r: u.radius * 2
      };
      const anomSet = isAnomalous ? new Set([u.id]) : null;
      renderer.draw(cam, [pt], now * 1.4, statusColor, anomSet, u.id);
    }
  };
}

export function createSpace(canvas, overlay, getEngine, getSelected, select, statusColor, getIntel, onView) {
  let renderer = null;
  try {
    renderer = makeRenderer(canvas);
  } catch (e) {
    console.warn('WebGL renderer unavailable', e);
  }
  const ctx = overlay.getContext('2d');
  let width = 1, height = 1, dpr = 1, points = [], hover = null, drag = null;
  let follow = false, linksEnabled = true, labelsEnabled = false, cubeEnabled = true, trailsEnabled = true, autoOrbit = true;
  // Start in a dramatic 3D perspective angle right away for instant "wow" factor!
  let tx = 0, ty = 0, tz = 0, distance = 600, yaw = -0.34, pitch = 0.36, viewTarget = null, ortho = false;
  const keys = new Set();
  const focal = 1 / Math.tan(Math.PI / 7.5);
  const trailHistory = new Map();
  let lastTrailTime = -1;

  function resize() {
    const r = overlay.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    const d = Math.min(1.65, window.devicePixelRatio || 1);
    if (w !== width || h !== height || d !== dpr) {
      width = w; height = h; dpr = d;
      for (const c of [canvas, overlay]) {
        c.width = Math.round(w * d);
        c.height = Math.round(h * d);
      }
    }
  }

  function overview(topOrtho = false) {
    const w = getEngine().world;
    const R = w.radius || w.width / 2;
    tx = 0; ty = 0; tz = 0;
    if (topOrtho) {
      yaw = 0; pitch = 0; ortho = true; autoOrbit = false;
    } else {
      yaw = -0.36; pitch = 0.28; ortho = false;
    }
    const aspect = Math.max(0.5, width / Math.max(1, height));
    distance = Math.max(R * 3.05, (R * 2.65) / Math.min(1, aspect));
    follow = false;
    viewTarget = null;
  }

  resize();
  overview(false);

  function camera() {
    const center = [tx, ty, tz];
    const eye = [
      tx + distance * Math.sin(yaw) * Math.cos(pitch),
      ty + distance * Math.sin(pitch),
      tz + distance * Math.cos(yaw) * Math.cos(pitch)
    ];
    const forward = unit(minus(center, eye));
    const right = unit(cross(forward, [0, 1, 0]));
    const up = cross(right, forward);
    return { eye, right, up, forward, focal, aspect: width / height, w: width, h: height, ortho, distance };
  }

  function projectCoord(worldPt, cam) {
    const q = minus(worldPt, cam.eye);
    const depth = dot(q, cam.forward);
    const sc = (height * 0.5 * focal) / Math.max(0.1, cam.ortho ? cam.distance : depth);
    return {
      depth,
      scale: sc,
      x: width / 2 + dot(q, cam.right) * sc,
      y: height / 2 - dot(q, cam.up) * sc
    };
  }

  function project(u, i, cam) {
    const world = [u.position.x, -u.position.y, u.position.z || 0];
    const pr = projectCoord(world, cam);
    return {
      u,
      i,
      world,
      depth: pr.depth,
      x: pr.x,
      y: pr.y,
      r: u.radius * pr.scale
    };
  }

  function translate(dx, dy) {
    const cam = camera();
    const m = distance / (focal * height * 0.5);
    tx += (-dx * cam.right[0] + dy * cam.up[0]) * m;
    ty += (-dx * cam.right[1] + dy * cam.up[1]) * m;
    tz += (-dx * cam.right[2] + dy * cam.up[2]) * m;
    const w = getEngine().world;
    tx = clamp(tx, -w.width * 1.3, w.width * 1.3);
    ty = clamp(ty, -w.height * 1.3, w.height * 1.3);
    tz = clamp(tz, -(w.depth || w.height) * 1.3, (w.depth || w.height) * 1.3);
    viewTarget = null;
    follow = false;
  }

  function zoom(factor) {
    distance = clamp(distance * factor, 24, Math.max(getEngine().world.width, getEngine().world.height) * 4.2);
    viewTarget = null;
    follow = false;
  }

  function focus(id = getSelected()) {
    const u = getEngine().universes.find(p => p.id === id);
    if (!u) return;
    ortho = false;
    viewTarget = {
      x: u.position.x,
      y: -u.position.y,
      z: u.position.z || 0,
      distance: Math.max(46, u.radius * 7.8)
    };
    follow = false;
  }

  // Draw 3D holographic spherical galaxy shell (latitude parallels, meridians & orbital rings)
  function draw3DBoundingGrid(cam, world, now = 0) {
    const R = world.radius || Math.min(world.width, world.height) * 0.52;
    const segs = 64;

    const strokeCurve = (pts3d, style, lw = 1, dash = []) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = lw;
      ctx.setLineDash(dash);
      ctx.beginPath();
      let penDown = false;
      for (const pt of pts3d) {
        const pr = projectCoord(pt, cam);
        if (pr.depth < 2) {
          penDown = false;
          continue;
        }
        if (!penDown) {
          ctx.moveTo(pr.x, pr.y);
          penDown = true;
        } else {
          ctx.lineTo(pr.x, pr.y);
        }
      }
      ctx.stroke();
    };

    // Soft outer silhouette glow of the spherical multiverse
    const centerProj = projectCoord([0, 0, 0], cam);
    if (centerProj.depth > 2) {
      const screenR = R * centerProj.scale;
      const shellGrad = ctx.createRadialGradient(
        centerProj.x, centerProj.y, screenR * 0.65,
        centerProj.x, centerProj.y, screenR * 1.06
      );
      shellGrad.addColorStop(0, 'rgba(70, 190, 245, 0)');
      shellGrad.addColorStop(0.88, 'rgba(92, 224, 255, 0.045)');
      shellGrad.addColorStop(1, 'rgba(110, 240, 255, 0)');
      ctx.fillStyle = shellGrad;
      ctx.beginPath();
      ctx.arc(centerProj.x, centerProj.y, screenR * 1.06, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(110, 240, 255, 0.16)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(centerProj.x, centerProj.y, screenR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Latitude parallels (equator + tropics)
    for (const latDeg of [-50, -25, 0, 25, 50]) {
      const lat = (latDeg * Math.PI) / 180;
      const ringR = R * Math.cos(lat);
      const y = R * Math.sin(lat);
      const pts = [];
      for (let s = 0; s <= segs; s++) {
        const a = (2 * Math.PI * s) / segs;
        pts.push([Math.cos(a) * ringR, y, Math.sin(a) * ringR]);
      }
      const isEq = latDeg === 0;
      strokeCurve(
        pts,
        isEq ? 'rgba(110, 240, 255, 0.24)' : 'rgba(95, 185, 235, 0.09)',
        isEq ? 1.25 : 0.8,
        isEq ? [] : [3, 6]
      );
    }

    // Longitude meridians (3 great circles around the sphere)
    for (let m = 0; m < 3; m++) {
      const phi = (m * Math.PI) / 3;
      const pts = [];
      for (let s = 0; s <= segs; s++) {
        const t = (2 * Math.PI * s) / segs;
        pts.push([
          R * Math.cos(t) * Math.cos(phi),
          R * Math.sin(t),
          R * Math.cos(t) * Math.sin(phi)
        ]);
      }
      strokeCurve(pts, 'rgba(110, 210, 250, 0.10)', 0.85, [4, 7]);
    }

    // Slowly precessing holographic gyroscope great-ring
    const spin = now * 0.00018;
    const gyroPts = [];
    const tilt = 0.52;
    for (let s = 0; s <= segs; s++) {
      const a = (2 * Math.PI * s) / segs;
      const x0 = R * 1.03 * Math.cos(a);
      const z0 = R * 1.03 * Math.sin(a);
      const y1 = -z0 * Math.sin(tilt);
      const z1 = z0 * Math.cos(tilt);
      gyroPts.push([
        x0 * Math.cos(spin) + z1 * Math.sin(spin),
        y1,
        -x0 * Math.sin(spin) + z1 * Math.cos(spin)
      ]);
    }
    strokeCurve(gyroPts, 'rgba(195, 145, 255, 0.18)', 1.1, [8, 6]);
    ctx.setLineDash([]);
  }

  function recordTrails(e) {
    if (e.time === 0) {
      trailHistory.clear();
      lastTrailTime = 0;
      return;
    }
    if (Math.abs(e.time - lastTrailTime) < 0.45) return;
    lastTrailTime = e.time;
    for (const u of e.universes) {
      let arr = trailHistory.get(u.id);
      if (!arr) {
        arr = [];
        trailHistory.set(u.id, arr);
      }
      arr.push([u.position.x, -u.position.y, u.position.z || 0]);
      if (arr.length > 22) arr.shift();
    }
  }

  function draw(now = performance.now(), dt = 0.016) {
    resize();
    const move = Math.min(0.05, dt) * distance * 0.6;
    if (keys.has('w') || keys.has('arrowup')) translate(0, -move);
    if (keys.has('s') || keys.has('arrowdown')) translate(0, move);
    if (keys.has('a') || keys.has('arrowleft')) translate(move, 0);
    if (keys.has('d') || keys.has('arrowright')) translate(-move, 0);

    // Gentle cinematic 3D turntable orbit when autoOrbit is active and user isn't dragging
    if (autoOrbit && !drag && !ortho) {
      yaw += dt * 0.085;
      if (yaw > Math.PI) yaw -= Math.PI * 2;
    }

    if (viewTarget) {
      tx += (viewTarget.x - tx) * 0.11;
      ty += (viewTarget.y - ty) * 0.11;
      tz += (viewTarget.z - tz) * 0.11;
      distance += (viewTarget.distance - distance) * 0.11;
      if (
        Math.abs(viewTarget.x - tx) +
        Math.abs(viewTarget.y - ty) +
        Math.abs(viewTarget.distance - distance) +
        Math.abs(viewTarget.z - tz) < 0.25
      ) {
        viewTarget = null;
      }
    }
    if (follow) {
      const u = getEngine().universes.find(x => x.id === getSelected());
      if (u) {
        tx = u.position.x;
        ty = -u.position.y;
        tz = u.position.z || 0;
      }
    }

    const cam = camera();
    const e = getEngine();
    const intel = getIntel?.() || {};
    const anomalySet = intel.anomalySet || new Set();
    const collisionPairs = intel.collisionPairs || [];
    const corruptedMap = intel.corruptedMap || new Map();
    const displayUniverses = intel.displayUniverses || e.universes;

    recordTrails({ time: e.time, universes: displayUniverses });

    points = displayUniverses
      .map((u, i) => project(u, i, cam))
      .filter(p => p.depth > 1)
      .sort((a, b) => b.depth - a.depth);

    if (renderer) {
      renderer.draw(cam, points, now, statusColor, anomalySet, getSelected());
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    if (cubeEnabled) {
      draw3DBoundingGrid(cam, e.world, now);
    }

    // Draw 3D orbital motion trails
    if (trailsEnabled) {
      for (const p of points) {
        const tr = trailHistory.get(p.u.id);
        if (!tr || tr.length < 2) continue;
        const tone = planetColor(p.i);
        ctx.strokeStyle = tone + '55';
        ctx.lineWidth = p.u.id === getSelected() ? 2 : 1.1;
        ctx.beginPath();
        let started = false;
        for (const wp of tr) {
          const tp = projectCoord(wp, cam);
          if (tp.depth < 1) continue;
          if (!started) { ctx.moveTo(tp.x, tp.y); started = true; }
          else ctx.lineTo(tp.x, tp.y);
        }
        if (started) ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
    }

    const selected = getSelected();
    const byId = new Map(points.map(p => [p.u.id, p]));

    // Pairwise coupling beams
    let drawnBeams = 0;
    for (const l of e.links) {
      const active = selected && (l.a === selected || l.b === selected);
      if (l.gap > 0 && !((linksEnabled && l.coupling > 0.16) || (active && l.coupling > 0.08))) continue;
      const a = byId.get(l.a), b = byId.get(l.b);
      if (!a || !b) continue;
      if (e.universes.length > 90 && !active && drawnBeams >= 450) continue;
      drawnBeams++;
      ctx.lineWidth = l.gap <= 0 ? 2.2 : active ? 1.4 : 0.85;
      ctx.strokeStyle = l.gap <= 0
        ? 'rgba(255,90,111,0.92)'
        : active
          ? 'rgba(113,232,245,0.62)'
          : 'rgba(100,180,243,0.22)';
      ctx.setLineDash(l.gap <= 0 ? [5, 3] : [3, 6]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Phase 4: 3D Predicted Collision Corridors & Ghost Impact Markers
    for (const cp of collisionPairs) {
      if (!cp.willCollide && cp.riskScore < 55) continue;
      const a = byId.get(cp.universeA), b = byId.get(cp.universeB);
      if (!a || !b) continue;

      ctx.save();
      ctx.strokeStyle = cp.willCollide ? '#ff576b' : '#f3c065';
      ctx.lineWidth = cp.willCollide ? 2.4 : 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Project 3D closest-approach point
      if (cp.closestPositionA && cp.closestPositionB) {
        const midWorld = [
          0.5 * (cp.closestPositionA.x + cp.closestPositionB.x),
          -0.5 * (cp.closestPositionA.y + cp.closestPositionB.y),
          0.5 * ((cp.closestPositionA.z || 0) + (cp.closestPositionB.z || 0))
        ];
        const mp = projectCoord(midWorld, cam);
        if (mp.depth > 2) {
          const pulse = 7 + 3 * Math.sin(now * 0.008);
          ctx.strokeStyle = cp.willCollide ? '#ff576b' : '#f3c065';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(mp.x, mp.y, pulse, 0, Math.PI * 2);
          ctx.stroke();

          const tag = cp.collidingNow
            ? 'INCURSION!'
            : cp.willCollide
              ? `TTC ${cp.timeToCollision.toFixed(1)}s`
              : `RISK ${cp.riskScore.toFixed(0)}%`;
          ctx.font = 'bold 10px "DM Mono", monospace';
          const tw = ctx.measureText(tag).width;
          ctx.fillStyle = 'rgba(14,8,22,0.88)';
          ctx.fillRect(mp.x - tw / 2 - 6, mp.y - 23, tw + 12, 16);
          ctx.strokeRect(mp.x - tw / 2 - 6, mp.y - 23, tw + 12, 16);
          ctx.fillStyle = cp.willCollide ? '#ff9aa6' : '#ffe09e';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tag, mp.x, mp.y - 15);
        }
      }
      ctx.restore();
    }

    // Per-planet atmospheric glows, Phase 3 AI anomaly rings, targeting reticles, and HUD tags
    for (const p of points) {
      if (p.x + p.r + 36 < 0 || p.y + p.r + 36 < 0 || p.x - p.r - 36 > width || p.y - p.r - 36 > height) continue;
      const { x, y, r, u, i } = p;
      const active = u.id === selected;
      const hot = u.id === hover;
      const isAnom = anomalySet.has(u.id);
      const c = statusColor(u);
      const tone = planetColor(i);
      const R = Math.max(2.5, r);
      const halo = Math.max(R + 6, R * 1.65);

      const g = ctx.createRadialGradient(x, y, R * 0.9, x, y, halo);
      g.addColorStop(0, tone + '00');
      g.addColorStop(0.25, (isAnom ? '#c58cff' : u.stability < 80 ? c : tone) + '55');
      g.addColorStop(1, tone + '00');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, halo, 0, Math.PI * 2);
      ctx.fill();

      if (!renderer) {
        const gr = ctx.createRadialGradient(x - R * 0.36, y - R * 0.42, R * 0.03, x, y, R);
        gr.addColorStop(0, '#eaf6ff');
        gr.addColorStop(0.22, tone);
        gr.addColorStop(1, '#090c25');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(x, y, R, 0, Math.PI * 2);
        ctx.fill();
      }

      // Status stability ring
      ctx.lineWidth = active ? 1.9 : u.stability < 80 ? 1.5 : 0.75;
      ctx.strokeStyle = active || u.stability < 80 ? c : c + '8a';
      ctx.setLineDash(u.boundaryIntegrity < 55 ? [3, 4] : []);
      ctx.beginPath();
      ctx.arc(x, y, R + 2.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Phase 3 AI Anomaly pulsing octagonal/dashed energy shield
      if (isAnom) {
        const ar = R + 6.5 + 1.5 * Math.sin(now * 0.007 + i);
        ctx.strokeStyle = '#d39bff';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(x, y, ar, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Zero Hour Telemetry Corruption / Uncertainty Indicator Ring
      const tInfo = corruptedMap.get(u.id);
      if (tInfo) {
        const zr = R + (isAnom ? 10.5 : 7) + 1.2 * Math.cos(now * 0.009 + i);
        ctx.strokeStyle = tInfo.uncertain ? '#f4c164' : '#b7ff4a';
        ctx.lineWidth = 1.7;
        ctx.setLineDash([2, 5]);
        ctx.beginPath();
        ctx.arc(x, y, zr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Active / Hover holographic targeting brackets
      if (active || hot) {
        const S = R + (tInfo ? 13 : isAnom ? 11 : 8.5);
        const rot = now * 0.0008;
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = active ? '#71e8f5' : tone;
        ctx.beginPath();
        for (const baseA of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
          const a = baseA + (active ? rot : 0);
          ctx.moveTo(x + Math.cos(a - 0.28) * S, y + Math.sin(a - 0.28) * S);
          ctx.arc(x, y, S, a - 0.28, a + 0.28);
        }
        ctx.stroke();
      }

      if (active || hot || isAnom || tInfo || (labelsEnabled && R > 5.5) || R > 26) {
        const suffix = tInfo
          ? (tInfo.rawMode ? ' ⚠RAW' : tInfo.uncertain ? ` ±${tInfo.band}%` : ' ✓FUSED')
          : (isAnom ? ' ⚡AI' : '');
        const tag = `${u.name.toUpperCase()}  ${u.stability.toFixed(0)}%${suffix}`;
        ctx.font = (active ? 'bold ' : '') + '10.5px "DM Mono", monospace';
        const tw = ctx.measureText(tag).width;
        const lx = clamp(x - tw / 2 - 8, 4, width - tw - 20);
        const ly = clamp(y + R + 12, 4, height - 25);
        ctx.fillStyle = 'rgba(6,14,30,0.90)';
        ctx.fillRect(lx, ly, tw + 16, 19);
        ctx.strokeStyle = tInfo ? (tInfo.uncertain ? '#f4c164' : '#b7ff4a') : isAnom ? '#c58cff' : active ? '#71e8f5' : '#395d7a';
        ctx.lineWidth = 1;
        ctx.strokeRect(lx + 0.5, ly + 0.5, tw + 15, 18);
        ctx.fillStyle = tInfo ? '#eeffcc' : isAnom ? '#ebd6ff' : '#dff3ff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, lx + 8, ly + 9.5);
      }
    }

    onView?.({
      x: tx,
      y: -ty,
      z: tz,
      yaw,
      pitch,
      distance,
      autoOrbit,
      ortho,
      renderer: renderer ? 'WEBGL 3D SHADER' : 'CANVAS 3D',
      follow,
      visible: points.filter(p => p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height).length
    });
  }

  function hit(event) {
    const r = overlay.getBoundingClientRect();
    const x = event.clientX - r.left;
    const y = event.clientY - r.top;
    return [...points].reverse().find(p => Math.hypot(x - p.x, y - p.y) <= Math.max(8, p.r + 5));
  }

  overlay.addEventListener('contextmenu', e => e.preventDefault());
  overlay.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.button !== 2) return;
    // Left-drag orbits in 3D when Shift/Right-click is held, or pans smoothly; let's allow Right-click or Shift+Drag for 3D orbit, Left-drag for Pan (matching V4 guide + intuitive controls)
    drag = {
      x: e.clientX,
      y: e.clientY,
      travel: 0,
      orbit: e.button === 2 || e.shiftKey
    };
    overlay.setPointerCapture(e.pointerId);
    overlay.style.cursor = 'grabbing';
  });

  overlay.addEventListener('pointermove', e => {
    if (!drag) {
      hover = hit(e)?.u.id || null;
      overlay.style.cursor = hover ? 'pointer' : 'grab';
      return;
    }
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.travel += Math.hypot(dx, dy);
    if (drag.travel > 4) {
      if (drag.orbit) {
        ortho = false;
        autoOrbit = false;
        yaw -= dx * 0.0065;
        pitch = clamp(pitch + dy * 0.0065, -1.25, 1.25);
        viewTarget = null;
        follow = false;
      } else {
        translate(dx, dy);
      }
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
  });

  overlay.addEventListener('pointerup', e => {
    if (drag && drag.travel <= 4 && !drag.orbit) {
      const p = hit(e);
      if (p) select(p.u.id);
    }
    drag = null;
    overlay.style.cursor = 'grab';
  });

  overlay.addEventListener('pointercancel', () => { drag = null; });
  overlay.addEventListener('pointerleave', () => { if (!drag) hover = null; });
  overlay.addEventListener('wheel', e => {
    e.preventDefault();
    zoom(Math.exp(e.deltaY * 0.001));
  }, { passive: false });

  document.addEventListener('keydown', e => {
    if (/INPUT|SELECT|TEXTAREA|BUTTON/.test(document.activeElement?.tagName)) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      keys.add(k);
      e.preventDefault();
    }
  });
  document.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  return {
    draw,
    overview,
    focus,
    zoom,
    clearTrails: () => trailHistory.clear(),
    move: (x, y) => translate(x, y),
    setLinks: v => (linksEnabled = v),
    setLabels: v => (labelsEnabled = v),
    setCube: v => (cubeEnabled = v),
    setTrails: v => (trailsEnabled = v),
    setAutoOrbit: v => { autoOrbit = v; if (v) ortho = false; },
    getAutoOrbit: () => autoOrbit,
    setFollow: v => (follow = v)
  };
}

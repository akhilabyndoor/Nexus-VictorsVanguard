// Procedural "Flow-State" Cosmic Background:
// Silky harmonic aurora ribbons, smooth curl-like vector streamlines, and gentle parallax drift.

export function createStarfield(canvas) {
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, d = 1;
  let seed = 4702;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

  // Soft ambient deep-field stars
  const stars = Array.from({ length: 420 }, () => {
    const z = 0.25 + rand() * 1.4;
    return {
      x: rand(),
      y: rand(),
      z,
      r: (0.35 + rand() ** 3.2 * 1.45) * (0.7 + z * 0.3),
      a: 0.14 + rand() * 0.55,
      phase: rand() * Math.PI * 2,
      hue: 185 + rand() * 95
    };
  });

  // Flow-state particles gliding smoothly along continuous harmonic vector field streamlines
  const flowMotes = Array.from({ length: 140 }, () => ({
    x: rand(),
    y: rand(),
    speed: 0.012 + rand() * 0.022,
    len: 26 + rand() * 54,
    width: 0.8 + rand() * 1.6,
    alpha: 0.09 + rand() * 0.22,
    hue: 182 + rand() * 96,
    depth: 0.5 + rand() * 1.1
  }));

  // Silky aurora wave ribbons
  const ribbons = [
    { yBase: 0.28, amp: 0.085, freq: 1.5, speed: 0.18, hue1: 188, hue2: 262, alpha: 0.085, thickness: 110 },
    { yBase: 0.54, amp: 0.105, freq: 1.15, speed: -0.14, hue1: 168, hue2: 215, alpha: 0.070, thickness: 135 },
    { yBase: 0.76, amp: 0.075, freq: 1.8, speed: 0.12, hue1: 245, hue2: 192, alpha: 0.065, thickness: 95 }
  ];

  let camOffset = { x: 0, y: 0 };
  let lastT = 0;

  function setParallax(px = 0, py = 0) {
    camOffset.x += (px - camOffset.x) * 0.08;
    camOffset.y += (py - camOffset.y) * 0.08;
  }

  // Smooth divergence-free-like harmonic flow angle at normalized (nx, ny, t)
  function flowAngle(nx, ny, t) {
    return (
      Math.sin(nx * 3.1 + t * 0.22) * 0.55 +
      Math.cos(ny * 2.7 - t * 0.18) * 0.48 +
      Math.sin((nx + ny) * 2.2 + t * 0.14) * 0.32
    );
  }

  function draw(now) {
    const rect = canvas.getBoundingClientRect();
    const W = Math.round(rect.width);
    const H = Math.round(rect.height);
    const D = Math.min(1.5, window.devicePixelRatio || 1);
    if (W !== w || H !== h || D !== d) {
      w = W; h = H; d = D;
      canvas.width = Math.max(1, Math.round(w * d));
      canvas.height = Math.max(1, Math.round(h * d));
    }
    if (!w || !h) return;

    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const t = now / 1000;
    const dt = Math.min(0.05, Math.max(0.005, t - lastT || 0.016));
    lastT = t;

    // 1. Flowing silk aurora ribbons
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const rb of ribbons) {
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, `hsla(${rb.hue1}, 90%, 62%, 0)`);
      grad.addColorStop(0.28, `hsla(${rb.hue1}, 92%, 65%, ${rb.alpha})`);
      grad.addColorStop(0.68, `hsla(${rb.hue2}, 88%, 68%, ${rb.alpha})`);
      grad.addColorStop(1, `hsla(${rb.hue2}, 90%, 62%, 0)`);

      ctx.strokeStyle = grad;
      ctx.lineWidth = rb.thickness;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = u * (w + 160) - 80;
        const wave =
          Math.sin(u * Math.PI * rb.freq + t * rb.speed) * rb.amp * h +
          Math.cos(u * Math.PI * (rb.freq * 1.7) - t * rb.speed * 0.7) * (rb.amp * 0.45 * h);
        const y = rb.yBase * h + wave + camOffset.y * 18;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // 2. Continuous flow-field streamlines (glowing silk filaments)
    for (const m of flowMotes) {
      const ang = flowAngle(m.x, m.y, t);
      m.x += Math.cos(ang) * m.speed * dt;
      m.y += Math.sin(ang) * m.speed * dt * 0.75;
      if (m.x > 1.08) m.x = -0.08;
      if (m.x < -0.08) m.x = 1.08;
      if (m.y > 1.08) m.y = -0.08;
      if (m.y < -0.08) m.y = 1.08;

      const hx = m.x * w - camOffset.x * m.depth * 22;
      const hy = m.y * h + camOffset.y * m.depth * 22;

      // Trace backward smoothly along the vector field for curved streamline tail
      const midAng = flowAngle(m.x - Math.cos(ang) * 0.018, m.y - Math.sin(ang) * 0.018, t);
      const tx1 = hx - Math.cos(ang) * m.len * 0.5;
      const ty1 = hy - Math.sin(ang) * m.len * 0.5;
      const tx2 = tx1 - Math.cos(midAng) * m.len * 0.5;
      const ty2 = ty1 - Math.sin(midAng) * m.len * 0.5;

      const sg = ctx.createLinearGradient(tx2, ty2, hx, hy);
      sg.addColorStop(0, `hsla(${m.hue}, 90%, 75%, 0)`);
      sg.addColorStop(1, `hsla(${m.hue}, 95%, 82%, ${m.alpha})`);

      ctx.strokeStyle = sg;
      ctx.lineWidth = m.width;
      ctx.beginPath();
      ctx.moveTo(tx2, ty2);
      ctx.quadraticCurveTo(tx1, ty1, hx, hy);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Calm breathing ambient stars
    for (const s of stars) {
      const px = -camOffset.x * s.z * 24;
      const py = camOffset.y * s.z * 24;
      const x = (((s.x * w + t * 0.9 * s.z + px) % w) + w) % w;
      const y = (((s.y * h + Math.sin(t * 0.25 + s.phase) * 4 + py) % h) + h) % h;
      ctx.globalAlpha = s.a * (0.68 + 0.32 * Math.sin(t * 0.55 + s.phase));
      ctx.fillStyle = `hsl(${s.hue}, 82%, 88%)`;
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
  }

  return { draw, setParallax };
}

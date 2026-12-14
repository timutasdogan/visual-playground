sketch(function () {
  // Double pendulum: two rods, two weights, gravity, and chaos.
  let swings = [], simTime = 0;

  // Equations of motion: rates of change of [angle1, angle2, spin1, spin2].
  function deriv([t1, t2, w1, w2], q) {
    const { m1, m2, l1, l2, g, damping } = q;
    const d = t1 - t2, den = 2 * m1 + m2 - m2 * Math.cos(2 * d);
    const a1 = (-g * (2 * m1 + m2) * Math.sin(t1) - m2 * g * Math.sin(t1 - 2 * t2)
      - 2 * Math.sin(d) * m2 * (w2 * w2 * l2 + w1 * w1 * l1 * Math.cos(d))) / (l1 * den);
    const a2 = (2 * Math.sin(d) * (w1 * w1 * l1 * (m1 + m2) + g * (m1 + m2) * Math.cos(t1)
      + w2 * w2 * l2 * m2 * Math.cos(d))) / (l2 * den);
    return [w1, w2, a1 - damping * w1, a2 - damping * w2];
  }

  // Runge-Kutta 4: a standard, accurate way to step the equations forward by time h.
  function rk4(s, h, q) {
    const k1 = deriv(s, q);
    const k2 = deriv(s.map((v, i) => v + (h / 2) * k1[i]), q);
    const k3 = deriv(s.map((v, i) => v + (h / 2) * k2[i]), q);
    const k4 = deriv(s.map((v, i) => v + h * k3[i]), q);
    return s.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
  }

  return {
    id: 'pendulum',
    name: 'Double pendulum',
    group: 'Physics',
    about: 'Two rods, two weights, gravity, and yet the motion is chaotic. Several pendulums start a hair apart (0.001 radians, about 0.06°). For a few seconds they swing as one, then they split onto completely different paths: the butterfly effect (tiny causes, huge effects). Set the start gap to 0 and they stay together forever.',
    params: {
      count: { value: 3, min: 1, max: 100, step: 1, reset: true, fixed: true, label: 'Pendulums', folder: 'Start' },
      spread: { value: 0.001, min: 0, max: 0.1, step: 0.0001, reset: true, label: 'Start gap (rad)', folder: 'Start' },
      angle1: { value: 120, min: -180, max: 180, step: 1, reset: true, label: 'Angle 1 (°)', folder: 'Start' },
      angle2: { value: 150, min: -180, max: 180, step: 1, reset: true, label: 'Angle 2 (°)', folder: 'Start' },
      length1: { value: 1, min: 0.2, max: 2, step: 0.01, label: 'Rod 1 (m)', folder: 'Physics' },
      length2: { value: 1, min: 0.2, max: 2, step: 0.01, label: 'Rod 2 (m)', folder: 'Physics' },
      mass1: { value: 1, min: 0.1, max: 5, step: 0.01, label: 'Weight 1 (kg)', folder: 'Physics' },
      mass2: { value: 1, min: 0.1, max: 5, step: 0.01, label: 'Weight 2 (kg)', folder: 'Physics' },
      gravity: { value: 9.81, min: 0, max: 30, step: 0.01, label: 'Gravity (m/s²)', folder: 'Physics' },
      damping: { value: 0, min: 0, max: 0.5, step: 0.001, label: 'Friction', folder: 'Physics' },
      timeScale: { value: 1, min: 0, max: 3, step: 0.01, label: 'Time speed', folder: 'Physics' },
      trail: { value: 400, min: 0, max: 2000, step: 10, label: 'Trail length', folder: 'Look' },
      rods: { value: true, label: 'Show rods', folder: 'Look' },
      hue: { value: 200, min: 0, max: 360, step: 1, folder: 'Look' },
      hueRange: { value: 160, min: 0, max: 360, step: 1, folder: 'Look' },
      background: { value: '#07080c', dark: true, folder: 'Look' },
    },

    setup({ p }) {
      const rad = Math.PI / 180;
      swings = Array.from({ length: p.count }, (_, i) => ({
        s: [p.angle1 * rad + i * p.spread, p.angle2 * rad, 0, 0],
        trail: [],
      }));
      simTime = 0;
    },

    draw({ ctx, p, w, h, dt, caption }) {
      ctx.fillStyle = p.background;
      ctx.fillRect(0, 0, w, h);
      const q = { m1: p.mass1, m2: p.mass2, l1: p.length1, l2: p.length2, g: p.gravity, damping: p.damping };

      // 20 small physics steps per frame keep the simulation accurate.
      const steps = 20, hstep = (dt * p.timeScale) / steps;
      for (const sw of swings) {
        for (let i = 0; i < steps; i++) sw.s = rk4(sw.s, hstep, q);
        const [t1, t2] = sw.s;
        sw.trail.push([q.l1 * Math.sin(t1) + q.l2 * Math.sin(t2), q.l1 * Math.cos(t1) + q.l2 * Math.cos(t2)]);
        if (sw.trail.length > p.trail) sw.trail.splice(0, sw.trail.length - p.trail);
      }
      simTime += dt * p.timeScale;

      const scale = (Math.min(w, h) * 0.45) / (q.l1 + q.l2), ox = w / 2, oy = h / 2;
      ctx.lineCap = ctx.lineJoin = 'round';
      swings.forEach((sw, i) => {
        const hue = p.hue + (swings.length > 1 ? (i / (swings.length - 1) - 0.5) * p.hueRange : 0);
        const tr = sw.trail, bands = 6, per = Math.ceil(tr.length / bands);
        ctx.lineWidth = 1.5;
        for (let b = 0; b < bands; b++) { // older trail segments fade out
          ctx.strokeStyle = `hsla(${hue}, 85%, 62%, ${((b + 1) / bands) * 0.8})`;
          ctx.beginPath();
          for (let j = b * per; j < Math.min(tr.length, (b + 1) * per + 1); j++) ctx.lineTo(ox + tr[j][0] * scale, oy + tr[j][1] * scale);
          ctx.stroke();
        }
        if (p.rods) {
          const [t1, t2] = sw.s;
          const x1 = ox + q.l1 * Math.sin(t1) * scale, y1 = oy + q.l1 * Math.cos(t1) * scale;
          const x2 = x1 + q.l2 * Math.sin(t2) * scale, y2 = y1 + q.l2 * Math.cos(t2) * scale;
          ctx.strokeStyle = `hsla(${hue}, 30%, 85%, 0.8)`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.fillStyle = `hsl(${hue}, 85%, 65%)`;
          ctx.beginPath();
          ctx.arc(x1, y1, 3 + 3 * Math.sqrt(q.m1), 0, TAU);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(x2, y2, 3 + 3 * Math.sqrt(q.m2), 0, TAU);
          ctx.fill();
        }
      });
      const n = swings.length;
      caption(`t = ${simTime.toFixed(1)} s · ${n} pendulum${n > 1 ? `s started ${p.spread} rad apart` : ''}`);
    },
  };
});

sketch(function () {
  // Harmonograph: the curve traced by two damped pendulums, one swinging per axis.
  let phase = 0;

  return {
    id: 'harmonograph',
    name: 'Harmonograph',
    group: 'Physics',
    about: 'A Victorian drawing machine in code: two pendulums move a pen, one per axis, while friction slowly shrinks the swing. Frequency ratios near whole numbers (2:3, 3:4) close the loops; small detuning makes the figure drift and precess.',
    params: {
      fx1: { value: 2, min: 1, max: 8, step: 0.001, label: 'X freq A', folder: 'Pendulums' },
      fx2: { value: 3.004, min: 1, max: 8, step: 0.001, label: 'X freq B', folder: 'Pendulums' },
      fy1: { value: 3, min: 1, max: 8, step: 0.001, label: 'Y freq A', folder: 'Pendulums' },
      fy2: { value: 2.003, min: 1, max: 8, step: 0.001, label: 'Y freq B', folder: 'Pendulums' },
      damping: { value: 0.005, min: 0, max: 0.03, step: 0.0005, folder: 'Pendulums' },
      morph: { value: 0.15, min: 0, max: 2, step: 0.01, label: 'Morph speed', folder: 'Motion' },
      duration: { value: 260, min: 20, max: 800, step: 10, label: 'Pen time', folder: 'Motion' },
      points: { value: 10000, min: 500, max: 40000, step: 500, fixed: true, folder: 'Motion' },
      lineWidth: { value: 1, min: 0.2, max: 5, step: 0.05, folder: 'Look' },
      hue: { value: 300, min: 0, max: 360, step: 1, folder: 'Look' },
      hueRange: { value: 200, min: 0, max: 360, step: 1, folder: 'Look' },
      glow: { value: true, label: 'Additive glow', folder: 'Look' },
      background: { value: '#08060f', dark: true, folder: 'Look' },
    },

    setup() {},

    draw({ ctx, p, w, h, dt }) {
      ctx.fillStyle = p.background;
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w / 2, h / 2);
      ctx.lineWidth = p.lineWidth;
      ctx.lineCap = ctx.lineJoin = 'round';
      if (p.glow) ctx.globalCompositeOperation = 'lighter';

      phase += dt * p.morph;
      const R = Math.min(w, h) * 0.22, n = p.points, SEG = 64, per = Math.ceil(n / SEG);
      // The curve is split into 64 segments so the color can shift along its length.
      for (let s = 0; s < SEG; s++) {
        ctx.beginPath();
        for (let i = s * per; i <= Math.min(n, (s + 1) * per); i++) {
          const u = (i / n) * p.duration;
          const d = R * Math.exp(-p.damping * u);
          const x = d * (Math.sin(p.fx1 * u + phase) + Math.sin(p.fx2 * u));
          const y = d * (Math.sin(p.fy1 * u + phase * 0.7) + Math.sin(p.fy2 * u + 1.57));
          ctx.lineTo(x, y);
        }
        const k = s / SEG;
        ctx.strokeStyle = `hsla(${p.hue + (k - 0.5) * p.hueRange}, 90%, 65%, ${p.glow ? 0.55 : 1 - k * 0.5})`;
        ctx.stroke();
      }
    },
  };
});

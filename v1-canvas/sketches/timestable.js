sketch(function () {
  // Times-table circle: N points on a circle, and a line from each point i to point i × k.
  return {
    id: 'timestable',
    name: 'Times-table circle',
    group: 'Math',
    about: 'Place N points around a circle and draw a line from each point i to point i × k, wrapping around the circle. k = 2 draws a cardioid (heart curve), k = 3 a nephroid (kidney curve), and every value in between morphs smoothly. The multiplier drifts on its own; set Drift to 0 and use the arrow keys for slow, hand-made changes.',
    params: {
      points: { value: 300, min: 10, max: 1500, step: 1, folder: 'Pattern' },
      multiplier: { value: 2, min: 0, max: 100, step: 0.01, folder: 'Pattern' },
      drift: { value: 0.03, min: -1, max: 1, step: 0.001, label: 'Drift per second', folder: 'Pattern' },
      lineWidth: { value: 0.7, min: 0.1, max: 3, step: 0.05, folder: 'Look' },
      opacity: { value: 0.55, min: 0.05, max: 1, step: 0.01, folder: 'Look' },
      hue: { value: 190, min: 0, max: 360, step: 1, folder: 'Look' },
      hueRange: { value: 150, min: 0, max: 360, step: 1, folder: 'Look' },
      colorBy: { value: 'length', options: ['length', 'index', 'single'], folder: 'Look' },
      dots: { value: true, label: 'Show points', folder: 'Look' },
      background: { value: '#06070d', dark: true, folder: 'Look' },
    },

    setup() {},

    draw({ ctx, p, w, h, dt, set, caption }) {
      if (p.drift) set('multiplier', clamp(+(p.multiplier + p.drift * dt).toFixed(6), 0, 100));
      ctx.fillStyle = p.background;
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w / 2, h / 2);

      const R = Math.min(w, h) * 0.43, n = p.points, k = p.multiplier;
      const B = 24, paths = Array.from({ length: B }, () => new Path2D()); // 24 color groups, one stroke each
      const at = i => (i / n) * TAU - Math.PI / 2; // angle of point i, starting at the top
      for (let i = 0; i < n; i++) {
        const a1 = at(i), a2 = at(i * k);
        const x1 = Math.cos(a1) * R, y1 = Math.sin(a1) * R;
        const x2 = Math.cos(a2) * R, y2 = Math.sin(a2) * R;
        const t = p.colorBy === 'index' ? i / n : p.colorBy === 'length' ? Math.hypot(x2 - x1, y2 - y1) / (2 * R) : 0.5;
        const path = paths[clamp(Math.floor(t * B), 0, B - 1)];
        path.moveTo(x1, y1);
        path.lineTo(x2, y2);
      }
      ctx.lineWidth = p.lineWidth;
      ctx.globalCompositeOperation = 'lighter';
      for (let b = 0; b < B; b++) {
        ctx.strokeStyle = `hsla(${p.hue + (b / B - 0.5) * p.hueRange}, 85%, 60%, ${p.opacity})`;
        ctx.stroke(paths[b]);
      }

      if (p.dots && n <= 600) {
        const dots = new Path2D();
        for (let i = 0; i < n; i++) {
          const a = at(i), x = Math.cos(a) * R, y = Math.sin(a) * R;
          dots.moveTo(x + 1.6, y);
          dots.arc(x, y, 1.6, 0, TAU);
        }
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.fill(dots);
      }
      caption(`k = ${k.toFixed(3)} · N = ${n}`);
    },
  };
});

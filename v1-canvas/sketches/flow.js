sketch(function () {
  // Flow field: particles steer by angles read from 3D Perlin noise (x, y, time).
  const BUCKETS = 24; // particles are drawn in 24 color groups, one stroke call per group
  let pts = [], z = 0;

  function spawn(q, w, h, r, life) {
    q.x = r() * w;
    q.y = r() * h;
    q.k = r();
    q.age = r() * life;
    return q;
  }

  return {
    id: 'flow',
    name: 'Flow field',
    group: 'Art',
    about: 'Thousands of particles ride an invisible wind map built from Perlin noise (smooth random values). Each particle draws one short line per frame; the slowly fading background turns those lines into trails.',
    params: {
      particles: { value: 6000, min: 200, max: 30000, step: 100, reset: true, fixed: true, folder: 'Particles' },
      speed: { value: 1.5, min: 0.2, max: 6, step: 0.1, folder: 'Particles' },
      lineWidth: { value: 0.9, min: 0.2, max: 4, step: 0.05, folder: 'Particles' },
      life: { value: 180, min: 20, max: 600, step: 10, label: 'Lifespan', folder: 'Particles' },
      zoom: { value: 0.0022, min: 0.0003, max: 0.012, step: 0.0001, label: 'Noise zoom', folder: 'Field' },
      swirl: { value: 2.4, min: 0.5, max: 10, step: 0.1, folder: 'Field' },
      drift: { value: 0.1, min: 0, max: 1, step: 0.01, label: 'Field drift', folder: 'Field' },
      seed: { value: 11, min: 1, max: 999, step: 1, reset: true, folder: 'Field' },
      trail: { value: 0.03, min: 0.005, max: 0.4, step: 0.005, label: 'Trail fade', folder: 'Color' },
      hue: { value: 195, min: 0, max: 360, step: 1, folder: 'Color' },
      hueRange: { value: 150, min: 0, max: 360, step: 1, folder: 'Color' },
      colorBy: { value: 'direction', options: ['direction', 'particle', 'position'], folder: 'Color' },
      glow: { value: true, label: 'Additive glow', folder: 'Color' },
      background: { value: '#05060b', dark: true, folder: 'Color' },
    },

    setup({ ctx, p, w, h }) {
      Noise.seed(p.seed);
      const r = rng(p.seed);
      pts = Array.from({ length: p.particles }, () => spawn({}, w, h, r, p.life));
      ctx.fillStyle = p.background;
      ctx.fillRect(0, 0, w, h);
    },

    draw({ ctx, p, w, h, dt }) {
      ctx.fillStyle = rgba(p.background, p.trail);
      ctx.fillRect(0, 0, w, h);

      z += dt * p.drift;
      const paths = Array.from({ length: BUCKETS }, () => new Path2D());
      for (const q of pts) {
        const a = Noise.noise3(q.x * p.zoom, q.y * p.zoom, z) * Math.PI * p.swirl;
        const nx = q.x + Math.cos(a) * p.speed;
        const ny = q.y + Math.sin(a) * p.speed;
        const k = p.colorBy === 'direction' ? ((a / TAU) % 1 + 1) % 1
          : p.colorBy === 'particle' ? q.k
          : (nx / w + ny / h) / 2;
        const path = paths[clamp(Math.floor(k * BUCKETS), 0, BUCKETS - 1)];
        path.moveTo(q.x, q.y);
        path.lineTo(nx, ny);
        q.x = nx;
        q.y = ny;
        if (--q.age < 0 || nx < 0 || ny < 0 || nx > w || ny > h) spawn(q, w, h, Math.random, p.life);
      }

      ctx.lineWidth = p.lineWidth;
      ctx.lineCap = 'round';
      if (p.glow) ctx.globalCompositeOperation = 'lighter';
      for (let b = 0; b < BUCKETS; b++) {
        ctx.strokeStyle = `hsla(${p.hue + (b / BUCKETS - 0.5) * p.hueRange}, 85%, 62%, ${p.glow ? 0.5 : 0.9})`;
        ctx.stroke(paths[b]);
      }
    },
  };
});

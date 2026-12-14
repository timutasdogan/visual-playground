sketch(function () {
  // Fractal tree: one function draws a branch, then calls itself for each child branch.
  let wind = 0;

  return {
    id: 'tree',
    name: 'Fractal tree',
    group: 'Nature',
    about: 'Recursion (a function that calls itself): draw one branch, then grow smaller branches from its tip, again and again. A handful of numbers shape the whole tree. Wind bends the thin tips more than the trunk.',
    params: {
      depth: { value: 11, min: 1, max: 14, step: 1, folder: 'Shape' },
      branches: { value: 2, min: 2, max: 4, step: 1, folder: 'Shape' },
      angle: { value: 22, min: 0, max: 90, step: 0.5, label: 'Spread (deg)', folder: 'Shape' },
      lean: { value: 3, min: -30, max: 30, step: 0.5, label: 'Lean (deg)', folder: 'Shape' },
      shrink: { value: 0.75, min: 0.5, max: 0.86, step: 0.005, label: 'Length ratio', folder: 'Shape' },
      trunk: { value: 0.21, min: 0.08, max: 0.35, step: 0.005, label: 'Trunk length', folder: 'Shape' },
      thickness: { value: 12, min: 1, max: 40, step: 0.5, folder: 'Shape' },
      chaos: { value: 0.3, min: 0, max: 1, step: 0.01, label: 'Randomness', folder: 'Shape' },
      seed: { value: 3, min: 1, max: 999, step: 1, folder: 'Shape' },
      wind: { value: 0.4, min: 0, max: 2, step: 0.01, label: 'Wind strength', folder: 'Wind' },
      gust: { value: 0.9, min: 0, max: 4, step: 0.05, label: 'Wind speed', folder: 'Wind' },
      leaves: { value: true, folder: 'Color' },
      leafSize: { value: 3, min: 0.5, max: 10, step: 0.1, folder: 'Color' },
      wood: { value: '#6b4a3a', folder: 'Color' },
      leaf: { value: '#ff7eb6', folder: 'Color' },
      background: { value: '#0c0e14', dark: true, folder: 'Color' },
    },

    setup() {},

    draw({ ctx, p, w, h, dt }) {
      ctx.fillStyle = p.background;
      ctx.fillRect(0, 0, w, h);
      wind += dt * p.gust;

      const n = p.branches;
      // Cap the branch count near 50,000 so 3 or 4 branches per tip stay smooth.
      const depth = Math.min(p.depth, Math.floor(Math.log(50000) / Math.log(n)));
      const levels = Array.from({ length: depth }, () => new Path2D());
      const leaves = new Path2D();
      const spread = (p.angle * Math.PI) / 180, lean = (p.lean * Math.PI) / 180;
      const salt = Math.floor(hash01(p.seed) * 1e9);

      const grow = (x, y, ang, len, level, id) => {
        const rnd = hash01(id + salt) - 0.5; // this branch's own fixed random number
        const sway = Math.sin(wind + level * 0.5 + rnd * 3) * p.wind * 0.12 * (level / depth) ** 1.5;
        const a = ang + rnd * p.chaos * spread * 1.5 + sway;
        const L = len * (1 + rnd * p.chaos * 0.6);
        const x2 = x + Math.cos(a) * L, y2 = y + Math.sin(a) * L;
        levels[level].moveTo(x, y);
        levels[level].lineTo(x2, y2);
        if (level + 1 === depth) {
          if (p.leaves) {
            const r = p.leafSize * (0.6 + (rnd + 0.5) * 0.8);
            leaves.moveTo(x2 + r, y2);
            leaves.arc(x2, y2, r, 0, TAU);
          }
          return;
        }
        for (let i = 0; i < n; i++) {
          const off = (i / (n - 1) - 0.5) * 2 * spread;
          grow(x2, y2, a + off + lean, L * p.shrink, level + 1, id * n + i + 1);
        }
      };
      grow(w / 2, h, -Math.PI / 2, h * p.trunk, 0, 0);

      ctx.lineCap = 'round';
      for (let l = 0; l < depth; l++) {
        ctx.lineWidth = Math.max(0.5, p.thickness * 0.7 ** l);
        ctx.strokeStyle = mixHex(p.wood, p.leaf, (l / depth) ** 2);
        ctx.stroke(levels[l]);
      }
      ctx.fillStyle = rgba(p.leaf, 0.7);
      ctx.fill(leaves);
    },
  };
});

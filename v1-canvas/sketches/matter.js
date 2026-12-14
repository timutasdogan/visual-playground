sketch(function () {
  // States of matter: molecules that attract when close and repel when touching (the Lennard-Jones force).
  // Units: distance in molecule diameters, energy and temperature in units of the attraction strength.
  const RC = 2.5, DT = 0.005; // force reach and time step
  let N = 0, x, y, vx, vy, fx, fy, nb, head, next, bw = 1, bh = 1, cols = 1, rows = 1, measuredT = 0;
  const bonds = [];

  // Forces between all close pairs. A grid of 2.5-diameter cells limits the search to neighbors.
  function forces(p) {
    fx.fill(0);
    fy.fill(0);
    nb.fill(0);
    head.fill(-1);
    bonds.length = 0;
    const cw = bw / cols, ch = bh / rows;
    for (let i = 0; i < N; i++) {
      const c = clamp(Math.floor(x[i] / cw), 0, cols - 1) + clamp(Math.floor(y[i] / ch), 0, rows - 1) * cols;
      next[i] = head[c];
      head[c] = i;
    }
    const e24 = 24 * p.stickiness, rc2 = RC * RC;
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        for (let i = head[cx + cy * cols]; i !== -1; i = next[i]) {
          for (let ny = Math.max(0, cy - 1); ny <= Math.min(rows - 1, cy + 1); ny++) {
            for (let nx = Math.max(0, cx - 1); nx <= Math.min(cols - 1, cx + 1); nx++) {
              for (let j = head[nx + ny * cols]; j !== -1; j = next[j]) {
                if (j <= i) continue;
                const dx = x[i] - x[j], dy = y[i] - y[j], r2 = dx * dx + dy * dy;
                if (r2 >= rc2) continue;
                const inv2 = 1 / Math.max(r2, 0.36), inv6 = inv2 * inv2 * inv2;
                const f = Math.min(e24 * inv2 * inv6 * (2 * inv6 - 1), 2000); // positive pushes apart, negative pulls together
                fx[i] += f * dx;
                fy[i] += f * dy;
                fx[j] -= f * dx;
                fy[j] -= f * dy;
                if (r2 < 1.69) { // closer than 1.3 diameters: count as neighbors
                  nb[i]++;
                  nb[j]++;
                  bonds.push(i, j);
                }
              }
            }
          }
        }
      }
    }
    for (let i = 0; i < N; i++) fy[i] -= p.gravity;
  }

  // One time step (velocity Verlet), with bouncy walls and a thermostat.
  function step(p) {
    for (let i = 0; i < N; i++) {
      vx[i] += 0.5 * DT * fx[i];
      vy[i] += 0.5 * DT * fy[i];
      if (!(Math.abs(vx[i]) < 50)) vx[i] = 0; // safety net against numerical blow-ups
      if (!(Math.abs(vy[i]) < 50)) vy[i] = 0;
      x[i] += DT * vx[i];
      y[i] += DT * vy[i];
      if (x[i] < 0.5) { x[i] = 0.5; vx[i] = Math.abs(vx[i]); } else if (x[i] > bw - 0.5) { x[i] = bw - 0.5; vx[i] = -Math.abs(vx[i]); }
      if (y[i] < 0.5) { y[i] = 0.5; vy[i] = Math.abs(vy[i]); } else if (y[i] > bh - 0.5) { y[i] = bh - 0.5; vy[i] = -Math.abs(vy[i]); }
    }
    forces(p);
    let ke = 0;
    for (let i = 0; i < N; i++) {
      vx[i] += 0.5 * DT * fx[i];
      vy[i] += 0.5 * DT * fy[i];
      ke += vx[i] * vx[i] + vy[i] * vy[i];
    }
    // Thermostat: nudge all speeds toward the target. In 2D, temperature = average v² / 2.
    measuredT = ke / (2 * N);
    const lam = Math.sqrt(clamp(1 + DT * (p.temperature / Math.max(measuredT, 1e-6) - 1), 0.8, 1.25));
    for (let i = 0; i < N; i++) {
      vx[i] *= lam;
      vy[i] *= lam;
    }
  }

  return {
    id: 'matter',
    name: 'States of matter',
    group: 'Chemistry',
    about: 'Molecules pull on each other when close and push hard when they touch (the Lennard-Jones force, the textbook model of a simple substance such as argon). Start cold and they lock into a hexagonal crystal. Raise the temperature slowly with the arrow keys: somewhere around 0.4 the crystal melts into a liquid, and higher up molecules boil off as gas. Colors count close neighbors: 6 means crystal. Hold the mouse button to heat one spot.',
    params: {
      temperature: { value: 0.2, min: 0.01, max: 2, step: 0.005, folder: 'Conditions' },
      stickiness: { value: 1, min: 0.3, max: 3, step: 0.01, label: 'Attraction', folder: 'Conditions' },
      gravity: { value: 0.02, min: 0, max: 0.3, step: 0.001, folder: 'Conditions' },
      molecules: { value: 500, min: 100, max: 1200, step: 10, reset: true, fixed: true, folder: 'Setup' },
      density: { value: 0.4, min: 0.1, max: 0.8, step: 0.01, reset: true, fixed: true, label: 'Box fill', folder: 'Setup' },
      speed: { value: 8, min: 1, max: 30, step: 1, label: 'Steps per frame', folder: 'Setup' },
      colorBy: { value: 'phase', options: ['phase', 'speed'], label: 'Color by', folder: 'Look' },
      bonds: { value: true, label: 'Show bonds', folder: 'Look' },
      size: { value: 0.9, min: 0.3, max: 1.4, step: 0.01, label: 'Draw size', folder: 'Look' },
      solid: { value: '#5cc8ff', label: 'Crystal color', folder: 'Look' },
      liquid: { value: '#a98bff', label: 'Liquid color', folder: 'Look' },
      gas: { value: '#ff7a59', label: 'Gas color', folder: 'Look' },
      background: { value: '#07080d', dark: true, folder: 'Look' },
    },

    setup({ p, w, h }) {
      N = p.molecules;
      const aspect = w / h;
      bh = Math.sqrt(N / p.density / aspect);
      bw = bh * aspect;
      [x, y, vx, vy, fx, fy] = Array.from({ length: 6 }, () => new Float64Array(N));
      nb = new Uint8Array(N);
      next = new Int32Array(N);
      cols = Math.max(1, Math.floor(bw / RC));
      rows = Math.max(1, Math.floor(bh / RC));
      head = new Int32Array(cols * rows);
      // Start as a hexagonal crystal block resting on the floor, spaced at the force's sweet spot (1.12).
      const a = 1.12, perRow = Math.max(1, Math.min(Math.floor((bw - 2) / a), Math.ceil(Math.sqrt(N) * 1.2)));
      const x0 = (bw - perRow * a) / 2 + a / 2, s = Math.sqrt(3 * p.temperature);
      for (let i = 0; i < N; i++) {
        const row = Math.floor(i / perRow);
        x[i] = x0 + (i % perRow) * a + (row % 2) * (a / 2);
        y[i] = 0.6 + row * a * 0.866;
        vx[i] = (Math.random() * 2 - 1) * s;
        vy[i] = (Math.random() * 2 - 1) * s;
      }
      forces(p);
    },

    draw({ ctx, p, w, mouse, caption }) {
      const scale = w / bw; // pixels per molecule diameter
      if (mouse.down && mouse.inside) { // heat gun: random kicks near the cursor
        const mx = mouse.x / scale, my = bh - mouse.y / scale;
        for (let i = 0; i < N; i++) {
          const dx = x[i] - mx, dy = y[i] - my;
          if (dx * dx + dy * dy < 9) {
            vx[i] += (Math.random() - 0.5) * 1.5;
            vy[i] += (Math.random() - 0.5) * 1.5;
          }
        }
      }
      for (let s = 0; s < p.speed; s++) step(p);

      ctx.fillStyle = p.background;
      ctx.fillRect(0, 0, w, bh * scale);
      if (p.bonds) {
        const path = new Path2D();
        for (let k = 0; k < bonds.length; k += 2) {
          const i = bonds[k], j = bonds[k + 1];
          path.moveTo(x[i] * scale, (bh - y[i]) * scale);
          path.lineTo(x[j] * scale, (bh - y[j]) * scale);
        }
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.stroke(path);
      }

      // Molecules in 7 color groups: by neighbor count (0 to 6) or by speed.
      const B = 7, paths = Array.from({ length: B }, () => new Path2D()), r = 0.5 * scale * p.size;
      const vmax = 3 * Math.sqrt(Math.max(p.temperature, 0.05));
      let total = 0;
      for (let i = 0; i < N; i++) {
        total += nb[i];
        const k = p.colorBy === 'phase' ? Math.min(nb[i], 6) : clamp(Math.floor((Math.hypot(vx[i], vy[i]) / vmax) * B), 0, B - 1);
        const X = x[i] * scale, Y = (bh - y[i]) * scale;
        paths[k].moveTo(X + r, Y);
        paths[k].arc(X, Y, r, 0, TAU);
      }
      for (let k = 0; k < B; k++) {
        const t = k / (B - 1);
        ctx.fillStyle = p.colorBy === 'phase'
          ? (t < 0.5 ? mixHex(p.gas, p.liquid, t * 2) : mixHex(p.liquid, p.solid, t * 2 - 1))
          : mixHex(p.solid, p.gas, t);
        ctx.fill(paths[k]);
      }
      caption(`temperature ${measuredT.toFixed(3)} · ${(total / N).toFixed(1)} close neighbors per molecule (6 = crystal, near 0 = gas)`);
    },
  };
});

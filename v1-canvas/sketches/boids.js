sketch(function () {
  // Boids: Craig Reynolds' 1986 flocking model. Three local rules, no leader.
  let boids = [];
  const F = { x: 0, y: 0 }; // force accumulator for the boid being updated

  // Adds a steering force toward direction (tx, ty), capped at maxF, scaled by weight.
  function steer(b, tx, ty, weight, vmax, maxF) {
    const m = Math.hypot(tx, ty);
    if (!m || !weight) return;
    let sx = (tx / m) * vmax - b.vx, sy = (ty / m) * vmax - b.vy;
    const f = Math.hypot(sx, sy);
    if (f > maxF) { sx *= maxF / f; sy *= maxF / f; }
    F.x += sx * weight;
    F.y += sy * weight;
  }

  return {
    id: 'boids',
    name: 'Flocking',
    group: 'Nature',
    about: 'Boids (a 1986 flocking simulation): each bird follows three local rules. Keep some distance (separation), match the neighbors\' heading (alignment), drift toward the group (cohesion). No bird sees the whole flock. Move the mouse over the canvas to scare them.',
    params: {
      count: { value: 800, min: 20, max: 3000, step: 10, reset: true, fixed: true, folder: 'Flock' },
      maxSpeed: { value: 3.2, min: 0.5, max: 8, step: 0.1, folder: 'Flock' },
      mouse: { value: 'scare', options: ['scare', 'attract', 'ignore'], label: 'Mouse', folder: 'Flock' },
      separation: { value: 1.6, min: 0, max: 4, step: 0.05, folder: 'Rules' },
      alignment: { value: 1, min: 0, max: 4, step: 0.05, folder: 'Rules' },
      cohesion: { value: 0.9, min: 0, max: 4, step: 0.05, folder: 'Rules' },
      vision: { value: 50, min: 10, max: 150, step: 1, label: 'Vision radius', folder: 'Rules' },
      size: { value: 5, min: 2, max: 14, step: 0.5, folder: 'Look' },
      trail: { value: 0.25, min: 0.02, max: 1, step: 0.01, label: 'Trail fade', folder: 'Look' },
      hue: { value: 25, min: 0, max: 360, step: 1, folder: 'Look' },
      hueRange: { value: 110, min: 0, max: 360, step: 1, folder: 'Look' },
      background: { value: '#05070b', dark: true, folder: 'Look' },
    },

    setup({ ctx, p, w, h }) {
      boids = Array.from({ length: p.count }, () => {
        const a = Math.random() * TAU;
        return { x: Math.random() * w, y: Math.random() * h, vx: Math.cos(a) * p.maxSpeed, vy: Math.sin(a) * p.maxSpeed, cx: 0, cy: 0, ax: 0, ay: 0 };
      });
      ctx.fillStyle = p.background;
      ctx.fillRect(0, 0, w, h);
    },

    draw({ ctx, p, w, h, mouse }) {
      ctx.fillStyle = rgba(p.background, p.trail);
      ctx.fillRect(0, 0, w, h);

      // 1. Sort boids into a grid of vision-sized cells, so each boid checks 9 cells, not the whole flock.
      const R = p.vision, R2 = R * R, sep2 = (p.size * 4) ** 2;
      const cols = Math.ceil(w / R), rows = Math.ceil(h / R);
      const grid = Array.from({ length: cols * rows }, () => []);
      for (const b of boids) {
        b.cx = clamp(Math.floor(b.x / R), 0, cols - 1);
        b.cy = clamp(Math.floor(b.y / R), 0, rows - 1);
        grid[b.cx + b.cy * cols].push(b);
      }

      // 2. Compute every boid's steering from the same snapshot.
      const vmax = p.maxSpeed, maxF = 0.06;
      for (const b of boids) {
        let n = 0, ax = 0, ay = 0, cx = 0, cy = 0, sx = 0, sy = 0;
        for (let gy = Math.max(0, b.cy - 1); gy <= Math.min(rows - 1, b.cy + 1); gy++) {
          for (let gx = Math.max(0, b.cx - 1); gx <= Math.min(cols - 1, b.cx + 1); gx++) {
            for (const o of grid[gx + gy * cols]) {
              if (o === b) continue;
              const dx = b.x - o.x, dy = b.y - o.y, d2 = dx * dx + dy * dy;
              if (d2 > R2) continue;
              n++;
              ax += o.vx; ay += o.vy;
              cx += o.x; cy += o.y;
              if (d2 < sep2 && d2 > 0) { sx += dx / d2; sy += dy / d2; }
            }
          }
        }
        F.x = 0; F.y = 0;
        steer(b, sx, sy, p.separation, vmax, maxF);
        if (n) {
          steer(b, ax, ay, p.alignment, vmax, maxF);
          steer(b, cx / n - b.x, cy / n - b.y, p.cohesion, vmax, maxF);
        }
        if (mouse.inside && p.mouse !== 'ignore') {
          const dx = mouse.x - b.x, dy = mouse.y - b.y;
          const sign = p.mouse === 'attract' ? 1 : -1;
          if (dx * dx + dy * dy < 150 * 150) steer(b, dx * sign, dy * sign, 3, vmax, maxF * 2);
        }
        b.ax = F.x;
        b.ay = F.y;
      }

      // 3. Move, keep speed between 40% and 100% of max, wrap around the edges.
      for (const b of boids) {
        b.vx += b.ax;
        b.vy += b.ay;
        const s = Math.hypot(b.vx, b.vy) || 1, lim = clamp(s, vmax * 0.4, vmax);
        b.vx *= lim / s;
        b.vy *= lim / s;
        b.x = (b.x + b.vx + w) % w;
        b.y = (b.y + b.vy + h) % h;
      }

      // 4. Draw each boid as a triangle, colored by heading (12 color groups, one fill call each).
      const B = 12, paths = Array.from({ length: B }, () => new Path2D()), sz = p.size;
      for (const b of boids) {
        const a = Math.atan2(b.vy, b.vx);
        const path = paths[clamp(Math.floor((((a / TAU) % 1 + 1) % 1) * B), 0, B - 1)];
        const fx = Math.cos(a) * sz, fy = Math.sin(a) * sz;
        path.moveTo(b.x + fx * 1.8, b.y + fy * 1.8);
        path.lineTo(b.x - fx - fy * 0.8, b.y - fy + fx * 0.8);
        path.lineTo(b.x - fx + fy * 0.8, b.y - fy - fx * 0.8);
        path.closePath();
      }
      for (let k = 0; k < B; k++) {
        ctx.fillStyle = `hsl(${p.hue + (k / B - 0.5) * p.hueRange}, 85%, 62%)`;
        ctx.fill(paths[k]);
      }
    },
  };
});

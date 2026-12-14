sketch(function () {
  // Gray-Scott reaction-diffusion: chemical U feeds chemical V, V consumes U, and both spread out.
  const PRESETS = {
    coral: [0.0545, 0.062], mitosis: [0.0367, 0.0649], spots: [0.03, 0.062], worms: [0.078, 0.061],
    maze: [0.029, 0.057], holes: [0.039, 0.058], chaos: [0.026, 0.051], waves: [0.014, 0.045],
  };
  let gw = 0, gh = 0, u = null, v = null, u2 = null, v2 = null;
  let off = null, offCtx = null, img = null, pix = null, lut = null, lutKey = '';

  // Puts a round drop of chemical V on the dish (the edges wrap around).
  function drop(cx, cy, r) {
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y <= r * r) v[((cy + y + gh) % gh) * gw + ((cx + x + gw) % gw)] = 1;
      }
    }
  }

  // One time step for every cell. The 3x3 weights (neighbors 0.2, corners 0.05, center -1)
  // measure how much a cell differs from its surroundings; that difference drives the spreading.
  function step(F, K) {
    for (let y = 0; y < gh; y++) {
      const up = (y === 0 ? gh - 1 : y - 1) * gw, dn = (y === gh - 1 ? 0 : y + 1) * gw, row = y * gw;
      for (let x = 0; x < gw; x++) {
        const l = x === 0 ? gw - 1 : x - 1, r = x === gw - 1 ? 0 : x + 1, i = row + x;
        const uc = u[i], vc = v[i];
        const lu = 0.2 * (u[row + l] + u[row + r] + u[up + x] + u[dn + x]) + 0.05 * (u[up + l] + u[up + r] + u[dn + l] + u[dn + r]) - uc;
        const lv = 0.2 * (v[row + l] + v[row + r] + v[up + x] + v[dn + x]) + 0.05 * (v[up + l] + v[up + r] + v[dn + l] + v[dn + r]) - vc;
        const uvv = uc * vc * vc; // the reaction U + 2V -> 3V
        u2[i] = uc + lu - uvv + F * (1 - uc);
        v2[i] = vc + 0.5 * lv + uvv - (F + K) * vc;
      }
    }
    [u, u2] = [u2, u];
    [v, v2] = [v2, v];
  }

  return {
    id: 'reaction',
    name: 'Reaction-diffusion',
    group: 'Chemistry',
    about: 'Two chemicals on a dish. U is fed in from outside; V eats U to make more of itself (U + 2V → 3V) and slowly dies off. Both spread out, V half as fast. That recipe grows coral, splitting cells, mazes and spots: the mechanism Alan Turing proposed in 1952 for how animals get their stripes. Pick a preset, then nudge feed and kill by 0.0001. Hold the mouse button to drip more V.',
    params: {
      preset: {
        value: 'coral', options: Object.keys(PRESETS), folder: 'Chemistry',
        apply: (name, set) => { set('feed', PRESETS[name][0]); set('kill', PRESETS[name][1]); },
      },
      feed: { value: 0.0545, min: 0.005, max: 0.1, step: 0.0001, label: 'Feed rate', folder: 'Chemistry' },
      kill: { value: 0.062, min: 0.04, max: 0.075, step: 0.0001, label: 'Kill rate', folder: 'Chemistry' },
      speed: { value: 10, min: 1, max: 40, step: 1, label: 'Steps per frame', folder: 'Simulation' },
      cell: { value: 3, min: 2, max: 8, step: 1, reset: true, fixed: true, label: 'Cell size (px)', folder: 'Simulation' },
      brush: { value: 5, min: 1, max: 20, step: 1, label: 'Mouse brush', folder: 'Simulation' },
      background: { value: '#0b0a1a', dark: true, folder: 'Color' },
      mid: { value: '#3a7bff', folder: 'Color' },
      high: { value: '#ffe7a8', folder: 'Color' },
    },

    setup({ p, w, h }) {
      gw = Math.ceil(w / p.cell);
      gh = Math.ceil(h / p.cell);
      const n = gw * gh;
      u = new Float32Array(n).fill(1);
      v = new Float32Array(n);
      u2 = new Float32Array(n);
      v2 = new Float32Array(n);
      off = document.createElement('canvas');
      off.width = gw;
      off.height = gh;
      offCtx = off.getContext('2d');
      img = offCtx.createImageData(gw, gh);
      pix = new Uint32Array(img.data.buffer);
      for (let s = 0; s < 18; s++) drop(Math.floor(Math.random() * gw), Math.floor(Math.random() * gh), 3 + Math.floor(Math.random() * 4));
    },

    draw({ ctx, p, mouse }) {
      if (mouse.down && mouse.inside) drop(Math.floor(mouse.x / p.cell), Math.floor(mouse.y / p.cell), p.brush);
      for (let s = 0; s < p.speed; s++) step(p.feed, p.kill);

      const key = p.background + p.mid + p.high;
      if (key !== lutKey) {
        lut = ramp([p.background, p.mid, p.high]);
        lutKey = key;
      }
      for (let i = 0; i < pix.length; i++) pix[i] = lut[clamp((v[i] * 640) | 0, 0, 255)];
      offCtx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, 0, 0, gw * p.cell, gh * p.cell);
    },
  };
});

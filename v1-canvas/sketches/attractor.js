sketch(function () {
  // Strange attractor: one simple rule moves a point; millions of repeats trace a shape.
  let hits = null, gw = 0, gh = 0, x = 0.1, y = 0.1, max = 1, phase = 0;
  let off = null, offCtx = null, img = null, pix = null, lut = null, lutKey = '';

  return {
    id: 'attractor',
    name: 'Strange attractor',
    group: 'Math',
    about: 'One rule moves a point: its new x and y are sines and cosines of the old ones, scaled by four numbers a, b, c, d. Repeat the rule millions of times and the point never settles, yet it keeps landing on the same delicate shape, a strange attractor (a hallmark of chaos). Brightness counts how often each pixel was hit. Nudge a to d by 0.001 and watch the shape fold.',
    params: {
      type: { value: 'Clifford', options: ['Clifford', 'de Jong'], reset: true, folder: 'Rule' },
      a: { value: -1.4, min: -3, max: 3, step: 0.001, reset: true, label: 'a', folder: 'Rule' },
      b: { value: 1.6, min: -3, max: 3, step: 0.001, reset: true, label: 'b', folder: 'Rule' },
      c: { value: 1, min: -3, max: 3, step: 0.001, reset: true, label: 'c', folder: 'Rule' },
      d: { value: 0.7, min: -3, max: 3, step: 0.001, reset: true, label: 'd', folder: 'Rule' },
      breathe: { value: false, label: 'Animate a and b', folder: 'Rule' },
      perFrame: { value: 200000, min: 20000, max: 1000000, step: 10000, label: 'Points per frame', fixed: true, folder: 'Render' },
      exposure: { value: 1.2, min: 0.2, max: 4, step: 0.01, folder: 'Render' },
      background: { value: '#05040a', dark: true, folder: 'Color' },
      low: { value: '#6a2cf0', label: 'Low density', folder: 'Color' },
      high: { value: '#ffc46b', label: 'High density', folder: 'Color' },
    },

    // Clears the hit counts; reallocates only when the window size changed.
    setup({ w, h }) {
      const W = Math.max(1, Math.floor(w)), H = Math.max(1, Math.floor(h));
      if (!hits || W !== gw || H !== gh) {
        gw = W;
        gh = H;
        hits = new Float32Array(gw * gh);
        off = document.createElement('canvas');
        off.width = gw;
        off.height = gh;
        offCtx = off.getContext('2d');
        img = offCtx.createImageData(gw, gh);
        pix = new Uint32Array(img.data.buffer);
      } else {
        hits.fill(0);
      }
      max = 1;
      x = 0.1;
      y = 0.1;
    },

    draw({ ctx, p, w, h, dt }) {
      let { a, b } = p;
      const { c, d } = p, clifford = p.type === 'Clifford';
      if (p.breathe) { // drift a and b slowly; the picture is rebuilt from scratch every frame
        phase += dt * 0.25;
        a += Math.sin(phase) * 0.06;
        b += Math.cos(phase * 0.8) * 0.06;
        hits.fill(0);
        max = 1;
      }

      // Fit the attractor's possible range into the window.
      const rx = clifford ? 1 + Math.abs(c) : 2, ry = clifford ? 1 + Math.abs(d) : 2;
      const s = Math.min(gw / (2 * rx), gh / (2 * ry)) * 0.92, cx = gw / 2, cy = gh / 2;
      let px = x, py = y, m = max;
      for (let i = 0; i < p.perFrame; i++) {
        const nx = clifford ? Math.sin(a * py) + c * Math.cos(a * px) : Math.sin(a * py) - Math.cos(b * px);
        const ny = clifford ? Math.sin(b * px) + d * Math.cos(b * py) : Math.sin(c * px) - Math.cos(d * py);
        px = nx;
        py = ny;
        const ix = (cx + px * s) | 0, iy = (cy + py * s) | 0;
        if (ix >= 0 && iy >= 0 && ix < gw && iy < gh) {
          const v = ++hits[iy * gw + ix];
          if (v > m) m = v;
        }
      }
      x = px;
      y = py;
      max = m;

      // Tone mapping: log of the hit count, so faint threads and dense cores both stay visible.
      const key = p.background + p.low + p.high;
      if (key !== lutKey) {
        lut = ramp([p.background, p.low, p.high, '#ffffff']);
        lutKey = key;
      }
      const norm = 1 / Math.log(1 + max), g = 1 / p.exposure, bg = lut[0];
      for (let i = 0; i < hits.length; i++) {
        const v = hits[i];
        pix[i] = v ? lut[Math.min(255, (Math.pow(Math.log(1 + v) * norm, g) * 255) | 0)] : bg;
      }
      offCtx.putImageData(img, 0, 0);
      ctx.drawImage(off, 0, 0, w, h);
    },
  };
});

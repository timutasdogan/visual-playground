sketch(function () {
  // Chladni plate: sand on a vibrating plate collects along the lines that stay still.
  let sand = null, fieldKey = '';
  const off = document.createElement('canvas'), offCtx = off.getContext('2d');
  off.width = off.height = 160;

  // How far the plate moves at x, y (both 0..1) when it rings in mode (m, n).
  function plate(x, y, m, n, plus) {
    const a = Math.cos(n * Math.PI * x) * Math.cos(m * Math.PI * y);
    const b = Math.cos(m * Math.PI * x) * Math.cos(n * Math.PI * y);
    return plus ? a + b : a - b;
  }

  return {
    id: 'chladni',
    name: 'Chladni plate',
    group: 'Physics',
    about: 'Sprinkle sand on a metal plate and make it ring: the sand bounces off the moving parts and piles up on the lines that stay still (nodal lines). Ernst Chladni showed this in 1787; each pair of whole numbers m and n is a different note. Change m or n and watch the sand migrate. Values between whole numbers blend two patterns.',
    params: {
      m: { value: 3, min: 1, max: 16, step: 0.01, label: 'Mode m', folder: 'Vibration' },
      n: { value: 5, min: 1, max: 16, step: 0.01, label: 'Mode n', folder: 'Vibration' },
      mix: { value: 'minus', options: ['minus', 'plus'], label: 'Mode mix', folder: 'Vibration' },
      vibration: { value: 0.012, min: 0, max: 0.05, step: 0.0005, label: 'Shake strength', folder: 'Vibration' },
      field: { value: false, label: 'Show vibration', folder: 'Vibration' },
      grains: { value: 25000, min: 2000, max: 80000, step: 1000, reset: true, fixed: true, folder: 'Sand' },
      grainSize: { value: 1.3, min: 0.5, max: 4, step: 0.1, folder: 'Sand' },
      sand: { value: '#f3d9a4', label: 'Sand color', folder: 'Color' },
      plateColor: { value: '#17131d', dark: true, label: 'Plate color', folder: 'Color' },
      fieldColor: { value: '#7b61ff', label: 'Vibration color', folder: 'Color' },
      background: { value: '#09080c', dark: true, folder: 'Color' },
    },

    setup({ p }) {
      sand = new Float32Array(p.grains * 2);
      for (let i = 0; i < sand.length; i++) sand[i] = Math.random();
    },

    draw({ ctx, p, w, h, caption }) {
      const plus = p.mix === 'plus';
      // Shake: each grain jumps randomly, as far as the plate moves under it. Still spots keep their sand.
      for (let s = 0; s < 3; s++) {
        for (let i = 0; i < sand.length; i += 2) {
          const amp = Math.abs(plate(sand[i], sand[i + 1], p.m, p.n, plus)) * p.vibration;
          sand[i] = clamp(sand[i] + (Math.random() - 0.5) * amp, 0, 1);
          sand[i + 1] = clamp(sand[i + 1] + (Math.random() - 0.5) * amp, 0, 1);
        }
      }

      ctx.fillStyle = p.background;
      ctx.fillRect(0, 0, w, h);
      const S = Math.min(w, h) * 0.86, x0 = (w - S) / 2, y0 = (h - S) / 2;
      ctx.fillStyle = p.plateColor;
      ctx.fillRect(x0, y0, S, S);

      if (p.field) { // a faint map of how strongly each spot vibrates, recomputed only when the mode changes
        const key = `${p.m},${p.n},${p.mix},${p.fieldColor}`;
        if (key !== fieldKey) {
          const img = offCtx.createImageData(160, 160), d = img.data, [r, g, b] = hexRgb(p.fieldColor);
          for (let j = 0; j < 160; j++) {
            for (let i = 0; i < 160; i++) {
              const k = (j * 160 + i) * 4;
              d[k] = r;
              d[k + 1] = g;
              d[k + 2] = b;
              d[k + 3] = Math.min(1, Math.abs(plate((i + 0.5) / 160, (j + 0.5) / 160, p.m, p.n, plus)) / 2) * 200;
            }
          }
          offCtx.putImageData(img, 0, 0);
          fieldKey = key;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(off, x0, y0, S, S);
      }

      const g = p.grainSize, path = new Path2D();
      for (let i = 0; i < sand.length; i += 2) path.rect(x0 + sand[i] * S - g / 2, y0 + sand[i + 1] * S - g / 2, g, g);
      ctx.fillStyle = p.sand;
      ctx.fill(path);
      const flat = !plus && Math.abs(p.m - p.n) < 0.005;
      caption(`m = ${p.m.toFixed(2)} · n = ${p.n.toFixed(2)}${flat ? ' · m = n cancels out in minus mode: change one' : ''}`);
    },
  };
});

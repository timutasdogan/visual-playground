sketch(function () {
  // Fourier series: a repeating wave built from circles that spin at whole-number speeds.
  let angle = 0, wave = [];

  // [speed, radius] of the first `count` circles for each wave shape.
  function circles(shape, count) {
    const out = [];
    for (let k = 1; out.length < count && k < 1000; k++) {
      if (shape === 'square' && k % 2) out.push([k, 4 / (Math.PI * k)]);
      else if (shape === 'sawtooth') out.push([k, (k % 2 ? 2 : -2) / (Math.PI * k)]);
      else if (shape === 'triangle' && k % 2) out.push([k, (((k - 1) / 2) % 2 ? -8 : 8) / (Math.PI * Math.PI * k * k)]);
    }
    return out;
  }

  // The perfect wave each recipe converges to, for comparison.
  function ideal(shape, a) {
    if (shape === 'square') return Math.sign(Math.sin(a));
    if (shape === 'sawtooth') return ((((a + Math.PI) % TAU) + TAU) % TAU - Math.PI) / Math.PI;
    return (2 / Math.PI) * Math.asin(Math.sin(a));
  }

  return {
    id: 'fourier',
    name: 'Fourier circles',
    group: 'Math',
    about: 'Any repeating wave can be built from circles. Each circle spins at a whole-number speed (1, 3, 5, ...) with a radius set by the wave\'s recipe; stacked tip to tail, the last tip traces the wave. Add circles one at a time with the arrow keys and watch a square wave sharpen. The small overshoot at each corner never goes away, however many circles you add (the Gibbs phenomenon, about 9%).',
    params: {
      shape: { value: 'square', options: ['square', 'sawtooth', 'triangle'], reset: true, folder: 'Wave' },
      terms: { value: 4, min: 1, max: 80, step: 1, label: 'Circles', folder: 'Wave' },
      speed: { value: 0.25, min: 0, max: 2, step: 0.01, label: 'Turns per second', folder: 'Wave' },
      ideal: { value: true, label: 'Show target wave', folder: 'Wave' },
      size: { value: 1, min: 0.3, max: 2, step: 0.01, folder: 'Look' },
      scroll: { value: 2, min: 0.5, max: 6, step: 0.1, label: 'Scroll speed', folder: 'Look' },
      circles: { value: true, label: 'Show circles', folder: 'Look' },
      hue: { value: 45, min: 0, max: 360, step: 1, folder: 'Look' },
      background: { value: '#0a0b12', dark: true, folder: 'Look' },
    },

    setup() {
      wave = [];
    },

    draw({ ctx, p, w, h, dt, caption }) {
      ctx.fillStyle = p.background;
      ctx.fillRect(0, 0, w, h);
      angle += dt * p.speed * TAU;

      // Stack the circles tip to tail.
      const R = Math.min(w, h) * 0.17 * p.size, list = circles(p.shape, p.terms);
      let x = w * 0.27, y = h / 2;
      for (const [k, r] of list) {
        const px = x, py = y, rad = r * R;
        x += rad * Math.cos(k * angle);
        y -= rad * Math.sin(k * angle); // minus: screen y grows downward
        if (p.circles) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
          ctx.beginPath();
          ctx.arc(px, py, Math.abs(rad), 0, TAU);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(x, y);
          ctx.stroke();
        }
      }

      // The wave scrolls right from x0; each frame adds the tip's height at the front.
      const x0 = w * 0.5;
      wave.unshift({ y, a: angle });
      wave.length = Math.min(wave.length, Math.ceil((w * 0.48) / p.scroll));

      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x0, y);
      ctx.stroke();
      if (p.ideal) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.beginPath();
        wave.forEach((s, i) => ctx.lineTo(x0 + i * p.scroll, h / 2 - R * ideal(p.shape, s.a)));
        ctx.stroke();
      }
      ctx.setLineDash([]);

      ctx.strokeStyle = `hsl(${p.hue}, 90%, 65%)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      wave.forEach((s, i) => ctx.lineTo(x0 + i * p.scroll, s.y));
      ctx.stroke();
      ctx.fillStyle = `hsl(${p.hue}, 90%, 70%)`;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, TAU);
      ctx.fill();
      caption(`${list.length} circle${list.length > 1 ? 's' : ''} · ${p.shape} wave`);
    },
  };
});

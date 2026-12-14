sketch(function () {
  // Starter sketch: copy this file to make your own.
  // 1. Save a copy as sketches/mysketch.js and change `id` (match the file name), `name` and `group`.
  //    Tip: "Show code" > "Copy code" in the panel copies this file with your current values as defaults.
  // 2. Add <script src="sketches/mysketch.js"></script> to index.html, before main.js.
  // 3. Every entry in `params` becomes a control: a number gets a slider and ▲▼ buttons,
  //    true/false a checkbox, '#rrggbb' a color picker, and `options: [...]` a dropdown.
  // Variables declared up here (like `time`) persist between frames.
  let time = 0;

  return {
    id: 'starter',
    name: 'Starter: orbits',
    group: 'Art',
    about: 'The template for your own sketch (sketches/starter.js). Each ring of dots spins a little faster than the ring inside it, so the dots wind into spirals, line up, and wind again.',
    params: {
      rings: { value: 14, min: 1, max: 40, step: 1 },
      dots: { value: 36, min: 1, max: 120, step: 1, label: 'Dots per ring' },
      speed: { value: 0.3, min: -2, max: 2, step: 0.01 },
      twist: { value: 0.12, min: -1, max: 1, step: 0.005, label: 'Speed per ring' },
      size: { value: 2.5, min: 0.5, max: 12, step: 0.1, label: 'Dot size' },
      color: { value: '#ffd166' },
      fade: { value: true, label: 'Fade outer rings' },
      background: { value: '#0f1018', dark: true },
    },

    // setup() runs at start, on Restart, and when a param marked `reset: true` changes.
    setup() {
      time = 0;
    },

    // draw() runs every frame, about 60 times a second. `p` holds the current control values.
    draw({ ctx, p, w, h, dt }) {
      time += dt * p.speed;
      ctx.fillStyle = p.background;
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w / 2, h / 2);
      ctx.fillStyle = p.color;

      const maxR = Math.min(w, h) * 0.45;
      for (let i = 1; i <= p.rings; i++) {
        const r = (i / p.rings) * maxR;
        const spin = time * (1 + i * p.twist);
        ctx.globalAlpha = p.fade ? 1 - (i - 1) / (p.rings + 1) : 1;
        ctx.beginPath();
        for (let j = 0; j < p.dots; j++) {
          const a = (j / p.dots) * TAU + spin;
          const x = Math.cos(a) * r, y = Math.sin(a) * r;
          ctx.moveTo(x + p.size, y);
          ctx.arc(x, y, p.size, 0, TAU);
        }
        ctx.fill();
      }
    },
  };
});

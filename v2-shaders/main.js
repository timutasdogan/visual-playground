// Owns the canvases, the animation loop, the panel header and the URL state.
(() => {
  const $ = id => document.getElementById(id);
  const { el } = Panel;
  const c2d = $('c2d'), cgl = $('cgl');
  const ctx = c2d.getContext('2d');
  // WebGL2 when available: the reaction-diffusion sketch needs its floating-point render targets.
  const glOpts = { preserveDrawingBuffer: true };
  const gl = cgl.getContext('webgl2', glOpts) || cgl.getContext('webgl', glOpts);
  const mouse = { x: 0, y: 0, inside: false, down: false };
  const env = { ctx, gl, p: {}, w: 0, h: 0, dpr: 1, t: 0, dt: 0, frame: 0, mouse };
  let sketch = null, ui = null, paused = false, recorder = null, urlTimer = 0;

  // Panel header: sketch picker, actions, stats. Parameter rows go into `params`.
  const btn = (text, title, fn) =>
    el('button', { textContent: text, title, onclick: e => { e.currentTarget.blur(); fn(); } });
  const picker = el('select', { onchange: () => load(picker.value) },
    ...SKETCHES.map((s, i) => el('option', { value: s.id, textContent: `${i + 1}. ${s.name}${s.tag ? ' · ' + s.tag : ''}` })));
  const about = el('p', { className: 'about' });
  const pauseBtn = btn('Pause', 'Space', togglePause);
  const recBtn = btn('Record', 'Record a video clip of the canvas', toggleRecord);
  const fps = el('span'), size = el('span');
  const source = el('a', { target: '_blank', textContent: 'View code' });
  const params = el('div');

  $('panel').append(
    el('div', { className: 'head' }, el('h1', { textContent: 'Visual Playground · Shaders' }), btn('Hide', 'H', togglePanel)),
    picker,
    about,
    el('div', { className: 'btns' },
      btn('Randomize', 'R', randomize), btn('Reset', 'Back to defaults', reset), btn('Restart', 'Run setup again', restart),
      btn('Save PNG', 'S', savePng), recBtn, pauseBtn),
    el('div', { className: 'stats' }, fps, size, source),
    params,
    el('div', {
      className: 'keys',
      innerHTML: `<kbd>1</kbd>-<kbd>${SKETCHES.length % 10}</kbd> sketch · <kbd>R</kbd> randomize · <kbd>S</kbd> save · <kbd>H</kbd> hide · <kbd>Space</kbd> pause`,
    }),
  );
  $('tab').onclick = togglePanel;

  function load(id, overrides = {}) {
    if (recorder) recorder.stop();
    sketch = SKETCHES.find(s => s.id === id) || SKETCHES[0];
    picker.value = sketch.id;
    about.textContent = sketch.about;
    source.href = `sketches/${sketch.id}.js`;
    env.p = {};
    for (const [k, d] of Object.entries(sketch.params)) env.p[k] = k in overrides ? overrides[k] : d.value;
    const webgl = sketch.canvas === 'webgl';
    c2d.hidden = webgl;
    cgl.hidden = !webgl;
    if (webgl && !gl) about.textContent = 'WebGL is not available in this browser.';
    ui = Panel.build(params, sketch.params, env.p, onChange);
    $('panel').scrollTop = 0;
    env.t = 0;
    env.frame = 0;
    restart();
    saveUrl();
  }

  // Runs the sketch's setup() on a clean canvas.
  function restart() {
    if (sketch.canvas === 'webgl') return sketch.setup(env);
    ctx.save();
    try {
      ctx.setTransform(env.dpr, 0, 0, env.dpr, 0, 0);
      ctx.clearRect(0, 0, env.w, env.h);
      sketch.setup(env);
    } finally {
      ctx.restore();
    }
  }

  function onChange(key, value) {
    env.p[key] = value;
    if (sketch.params[key].reset) restart();
    saveUrl();
  }

  function randomValue(d) {
    const kind = Panel.kindOf(d), r = Math.random();
    if (kind === 'toggle') return r < 0.5;
    if (kind === 'select') return d.options[Math.floor(r * d.options.length)];
    if (kind === 'color') {
      return d.dark ? hslHex(r * 360, 40, 3 + Math.random() * 7) : hslHex(r * 360, 65 + Math.random() * 30, 50 + Math.random() * 20);
    }
    const step = d.step ?? 0.01;
    return clamp(+(Math.round((d.min + r * (d.max - d.min)) / step) * step).toFixed(6), d.min, d.max);
  }

  function randomize() {
    for (const [k, d] of Object.entries(sketch.params)) if (!d.fixed) env.p[k] = randomValue(d);
    ui.sync(env.p);
    restart();
    saveUrl();
  }

  function reset() {
    for (const [k, d] of Object.entries(sketch.params)) env.p[k] = d.value;
    ui.sync(env.p);
    restart();
    saveUrl();
  }

  function togglePause() {
    paused = !paused;
    pauseBtn.textContent = paused ? 'Play' : 'Pause';
    pauseBtn.classList.toggle('on', paused);
  }

  function togglePanel() {
    document.body.classList.toggle('hide-panel');
  }

  const activeCanvas = () => (sketch.canvas === 'webgl' ? cgl : c2d);

  function download(blob, ext) {
    const a = el('a', { href: URL.createObjectURL(blob), download: `${sketch.id}-${Date.now()}.${ext}` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  function savePng() {
    activeCanvas().toBlob(b => download(b, 'png'));
  }

  function toggleRecord() {
    if (recorder) return recorder.stop();
    const types = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
    const type = window.MediaRecorder && types.find(t => MediaRecorder.isTypeSupported(t));
    if (!type) { recBtn.textContent = 'Unsupported'; return; }
    const chunks = [];
    recorder = new MediaRecorder(activeCanvas().captureStream(60), { mimeType: type, videoBitsPerSecond: 16e6 });
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    recorder.onstop = () => {
      download(new Blob(chunks, { type }), type.startsWith('video/mp4') ? 'mp4' : 'webm');
      recorder = null;
      recBtn.textContent = 'Record';
      recBtn.classList.remove('on');
    };
    recorder.start();
    recBtn.textContent = 'Stop rec';
    recBtn.classList.add('on');
  }

  // Every setting lives in the URL hash, so a bookmark or shared link restores the exact look.
  function saveUrl() {
    clearTimeout(urlTimer);
    urlTimer = setTimeout(() => {
      const q = new URLSearchParams({ s: sketch.id });
      for (const [k, v] of Object.entries(env.p)) q.set(k, typeof v === 'boolean' ? Number(v) : v);
      try { history.replaceState(null, '', '#' + q); } catch { /* some browsers block this on file:// */ }
    }, 300);
  }

  function readUrl() {
    const q = new URLSearchParams(location.hash.slice(1));
    const s = SKETCHES.find(x => x.id === q.get('s'));
    const vals = {};
    if (!s) return [SKETCHES[0].id, vals];
    for (const [k, d] of Object.entries(s.params)) {
      const raw = q.get(k);
      if (raw === null) continue;
      const kind = Panel.kindOf(d);
      if (kind === 'number' && isFinite(parseFloat(raw))) vals[k] = clamp(parseFloat(raw), d.min, d.max);
      if (kind === 'toggle') vals[k] = raw === '1';
      if (kind === 'color' && /^#[0-9a-f]{6}$/i.test(raw)) vals[k] = raw;
      if (kind === 'select' && d.options.includes(raw)) vals[k] = raw;
    }
    return [s.id, vals];
  }

  function resize() {
    env.dpr = Math.min(devicePixelRatio || 1, 2);
    env.w = innerWidth;
    env.h = innerHeight;
    c2d.width = Math.round(env.w * env.dpr);
    c2d.height = Math.round(env.h * env.dpr);
    size.textContent = `${env.w}×${env.h}`;
    if (sketch) restart();
  }

  let last = performance.now(), frames = 0, fpsAt = last;
  function frame(now) {
    requestAnimationFrame(frame);
    env.dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    frames++;
    if (now - fpsAt >= 500) {
      fps.textContent = `${Math.round((frames * 1000) / (now - fpsAt))} fps`;
      frames = 0;
      fpsAt = now;
    }
    if (paused) return;
    env.t += env.dt;
    env.frame++;
    if (sketch.canvas === 'webgl') return sketch.draw(env);
    ctx.save();
    try {
      ctx.setTransform(env.dpr, 0, 0, env.dpr, 0, 0);
      sketch.draw(env);
    } finally {
      ctx.restore();
    }
  }

  addEventListener('resize', resize);
  addEventListener('pointermove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.inside = !e.target.closest('#panel, #tab');
  });
  addEventListener('pointerdown', e => { mouse.down = !e.target.closest('#panel, #tab'); });
  addEventListener('pointerup', () => { mouse.down = false; });
  document.documentElement.addEventListener('pointerleave', () => { mouse.inside = false; });
  addEventListener('hashchange', () => load(...readUrl())); // a pasted settings link loads in place
  addEventListener('keydown', e => {
    const target = e.target instanceof Element ? e.target : document.body;
    if (e.metaKey || e.ctrlKey || e.altKey || target.matches('input[type="number"], select, textarea')) return;
    const k = e.key.toLowerCase();
    if (k === ' ') {
      if (target.matches('input, button')) return;
      e.preventDefault();
      togglePause();
    } else if (k === 'h') togglePanel();
    else if (k === 'r') randomize();
    else if (k === 's') savePng();
    else if (/^\d$/.test(k) && SKETCHES[(+k + 9) % 10]) load(SKETCHES[(+k + 9) % 10].id); // 1-9, then 0 for the 10th
  });

  resize();
  load(...readUrl());
  requestAnimationFrame(frame);
})();

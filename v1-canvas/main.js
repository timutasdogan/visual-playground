// Owns the canvases, the animation loop, the panel header, the live code view and the URL state.
(() => {
  const $ = id => document.getElementById(id);
  const { el, literal } = Panel;
  const c2d = $('c2d'), cgl = $('cgl');
  const ctx = c2d.getContext('2d');
  const gl = cgl.getContext('webgl', { preserveDrawingBuffer: true });
  const mouse = { x: 0, y: 0, inside: false, down: false };
  const env = { ctx, gl, p: {}, w: 0, h: 0, dpr: 1, t: 0, dt: 0, frame: 0, mouse, set: setParam, caption };
  let sketch = null, ui = null, paused = false, recorder = null, urlTimer = 0, codeQueued = false;

  // Dropdown groups, in this order. A sketch with a new group name adds a group at the end.
  const GROUPS = ['Art', 'Math', 'Physics', 'Chemistry', 'Nature'];
  for (const s of SKETCHES) {
    s.group ||= 'Mine';
    if (!GROUPS.includes(s.group)) GROUPS.push(s.group);
  }
  const ORDER = GROUPS.flatMap(g => SKETCHES.filter(s => s.group === g));

  // ---- Panel header: picker, actions, stats. Parameter rows go into `params`. ----
  const btn = (text, title, fn) =>
    el('button', { textContent: text, title, onclick: e => { e.currentTarget.blur(); fn(e.currentTarget); } });
  const picker = el('select', { onchange: () => load(picker.value) },
    ...GROUPS.filter(g => ORDER.some(s => s.group === g)).map(g =>
      el('optgroup', { label: g }, ...ORDER.filter(s => s.group === g).map(s => el('option', { value: s.id, textContent: s.name })))));
  const about = el('p', { className: 'about' });
  const pauseBtn = btn('Pause', 'Space', togglePause);
  const recBtn = btn('Record', 'Record a video clip of the canvas', toggleRecord);
  const codeBtn = btn('Show code', 'C · this sketch\'s code, with your current values filled in live', toggleCode);
  const fps = el('span'), size = el('span');
  const params = el('div');

  $('panel').append(
    el('div', { className: 'head' }, el('h1', { textContent: 'Visual Playground' }), btn('Hide', 'H', togglePanel)),
    picker,
    about,
    el('div', { className: 'btns' },
      btn('Randomize', 'R', randomize), btn('Reset', 'Back to defaults', reset), btn('Restart', 'Run setup again', restart),
      btn('Save PNG', 'S', savePng), recBtn, pauseBtn,
      btn('Copy settings', 'Copies every current value as code, with changed values marked. Paste it into a chat or a note.', b => copyText(settingsText(), b)),
      btn('Copy link', 'Copies a link that reopens exactly these settings', b => copyText(currentUrl(), b)),
      codeBtn),
    el('div', { className: 'stats' }, fps, size),
    params,
    el('div', {
      className: 'keys',
      innerHTML:
        'Click a row, then <kbd>↑</kbd> <kbd>↓</kbd> nudge it one step (<kbd>⇧</kbd> ×10, <kbd>⌥</kbd> ×0.1). ' +
        '<kbd>N</kbd> <kbd>P</kbd> next / previous · <kbd>R</kbd> randomize · <kbd>C</kbd> code · <kbd>S</kbd> save · <kbd>H</kbd> hide · <kbd>Space</kbd> pause',
    }),
  );
  $('tab').onclick = togglePanel;

  // ---- Code view: the sketch's source with every `value:` replaced by the live setting ----
  const codeTitle = el('span');
  const codeBody = el('code');
  const codeBox = el('section', { id: 'code', hidden: true },
    el('header', {}, codeTitle,
      btn('Copy code', 'Copies the whole sketch file with your current values as its defaults', b => copyText(codeFor(false), b)),
      btn('Close', 'C', toggleCode)),
    el('pre', {}, codeBody));
  const captionEl = el('div', { id: 'caption' });
  document.body.append(codeBox, captionEl);

  function load(id, overrides = {}) {
    if (recorder) recorder.stop();
    sketch = SKETCHES.find(s => s.id === id) || ORDER[0];
    picker.value = sketch.id;
    about.textContent = sketch.about;
    env.p = {};
    for (const [k, d] of Object.entries(sketch.params)) env.p[k] = k in overrides ? overrides[k] : d.value;
    const webgl = sketch.canvas === 'webgl';
    c2d.hidden = webgl;
    cgl.hidden = !webgl;
    if (webgl && !gl) about.textContent = 'WebGL is not available in this browser.';
    ui = Panel.build(params, sketch.params, env.p, onChange);
    $('panel').scrollTop = 0;
    caption('');
    env.t = 0;
    env.frame = 0;
    restart();
    changed();
    renderCode(true);
  }

  // Runs the sketch's setup() on a clean canvas.
  function restart() {
    if (sketch.canvas === 'webgl') {
      if (gl) sketch.setup(env);
      return;
    }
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
    const d = sketch.params[key];
    d.apply?.(value, setParam);
    if (d.reset) restart();
    changed();
  }

  // Lets a sketch move its own controls, e.g. a slowly drifting multiplier.
  function setParam(key, value) {
    env.p[key] = value;
    ui.set(key, value);
    changed();
  }

  function caption(text) {
    if (captionEl.textContent !== text) captionEl.textContent = text;
  }

  function changed() {
    saveUrl();
    refreshCode();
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
    const defs = Object.entries(sketch.params);
    for (const [k, d] of defs) if (!d.fixed) env.p[k] = randomValue(d);
    for (const [k, d] of defs) if (!d.fixed && d.apply) d.apply(env.p[k], setParam);
    ui.sync(env.p);
    restart();
    changed();
  }

  function reset() {
    for (const [k, d] of Object.entries(sketch.params)) env.p[k] = d.value;
    ui.sync(env.p);
    restart();
    changed();
  }

  function togglePause() {
    paused = !paused;
    pauseBtn.textContent = paused ? 'Play' : 'Pause';
    pauseBtn.classList.toggle('on', paused);
  }

  function togglePanel() {
    document.body.classList.toggle('hide-panel');
  }

  // ---- Copying: settings, link, full code ----
  async function copyText(text, button) {
    button.dataset.label ||= button.textContent;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = el('textarea', { value: text });
      area.style.cssText = 'position:fixed;left:-9999px';
      document.body.append(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    button.textContent = 'Copied ✓';
    button.classList.add('ok');
    clearTimeout(button.timer);
    button.timer = setTimeout(() => {
      button.textContent = button.dataset.label;
      button.classList.remove('ok');
    }, 1500);
  }

  function settingsText() {
    const lines = Object.entries(sketch.params).map(([k, d]) => {
      const v = env.p[k];
      return `  ${k}: ${literal(v)},${v !== d.value ? `  // changed, default ${literal(d.value)}` : ''}`;
    });
    return `// ${sketch.name} settings (sketches/${sketch.id}.js)\n// Reopen: ${currentUrl()}\n{\n${lines.join('\n')}\n}\n`;
  }

  // The sketch's own source, with each param's `value:` replaced by the current setting.
  function codeFor(html) {
    const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const marks = [];
    let src = sketch.source || '// Source not available.\n';
    for (const [k, d] of Object.entries(sketch.params)) {
      const re = new RegExp(`(\\b${k}:\\s*\\{\\s*value:\\s*)('[^']*'|"[^"]*"|[^,}\\s]+)`);
      src = src.replace(re, (m, pre) => `${pre}\u0001${marks.push({ text: literal(env.p[k]), changed: env.p[k] !== d.value }) - 1}\u0002`);
    }
    const fill = (s, show) => s.replace(/\u0001(\d+)\u0002/g, (m, i) => show(marks[i]));
    return html
      ? fill(esc(src), m => `<span class="${m.changed ? 'val changed' : 'val'}">${esc(m.text)}</span>`)
      : fill(src, m => m.text);
  }

  function renderCode(scroll) {
    codeQueued = false;
    if (codeBox.hidden) return;
    codeTitle.textContent = `sketches/${sketch.id}.js · live values`;
    codeBody.innerHTML = codeFor(true);
    if (scroll) codeBody.querySelector('.val')?.scrollIntoView({ block: 'center' });
  }

  function refreshCode() {
    if (codeBox.hidden || codeQueued) return;
    codeQueued = true;
    requestAnimationFrame(() => renderCode(false));
  }

  function toggleCode() {
    codeBox.hidden = !codeBox.hidden;
    codeBtn.textContent = codeBox.hidden ? 'Show code' : 'Hide code';
    renderCode(true);
  }

  // ---- Export ----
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

  // ---- URL: every setting lives in the hash, so a bookmark or link restores the exact look ----
  function currentUrl() {
    const q = new URLSearchParams({ s: sketch.id });
    for (const [k, v] of Object.entries(env.p)) q.set(k, typeof v === 'boolean' ? Number(v) : v);
    return `${location.href.split('#')[0]}#${q}`;
  }

  function saveUrl() {
    clearTimeout(urlTimer);
    urlTimer = setTimeout(() => {
      try { history.replaceState(null, '', currentUrl()); } catch { /* some browsers block this on file:// */ }
    }, 300);
  }

  function readUrl() {
    const q = new URLSearchParams(location.hash.slice(1));
    const s = SKETCHES.find(x => x.id === q.get('s'));
    const vals = {};
    if (!s) return [ORDER[0].id, vals];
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

  // ---- Loop ----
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
    if (sketch.canvas === 'webgl') {
      if (gl) sketch.draw(env);
      return;
    }
    ctx.save();
    try {
      ctx.setTransform(env.dpr, 0, 0, env.dpr, 0, 0);
      sketch.draw(env);
    } finally {
      ctx.restore();
    }
  }

  // ---- Input ----
  const overUi = e => e.target instanceof Element && e.target.closest('#panel, #tab, #code');
  addEventListener('resize', resize);
  addEventListener('pointermove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.inside = !overUi(e);
  });
  addEventListener('pointerdown', e => { mouse.down = !overUi(e); });
  addEventListener('pointerup', () => { mouse.down = false; });
  document.documentElement.addEventListener('pointerleave', () => { mouse.inside = false; });
  addEventListener('hashchange', () => load(...readUrl())); // a pasted settings link loads in place
  addEventListener('keydown', e => {
    const target = e.target instanceof Element ? e.target : document.body;
    if (e.metaKey || e.ctrlKey) return;
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !target.closest('select, textarea, #code')) {
      if (ui.nudge(e.key === 'ArrowUp' ? 1 : -1, e.shiftKey ? 10 : e.altKey ? 0.1 : 1)) e.preventDefault();
      return;
    }
    if (e.altKey || target.matches('input[type="number"], select, textarea')) return;
    const k = e.key.toLowerCase();
    if (k === ' ') {
      if (target.matches('input, button')) return;
      e.preventDefault();
      togglePause();
    } else if (k === 'h') togglePanel();
    else if (k === 'r') randomize();
    else if (k === 's') savePng();
    else if (k === 'c') toggleCode();
    else if (k === 'n' || k === 'p') {
      const i = ORDER.indexOf(sketch) + (k === 'n' ? 1 : -1);
      load(ORDER[(i + ORDER.length) % ORDER.length].id);
    }
  });

  resize();
  load(...readUrl());
  requestAnimationFrame(frame);
})();

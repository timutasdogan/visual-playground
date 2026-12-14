// Tiny control-panel builder. It turns a sketch's `params` object into controls,
// the same idea as the lil-gui and Tweakpane libraries:
//   number            -> slider, number box and ▲▼ step buttons (needs min, max, step)
//   true / false      -> checkbox
//   '#rrggbb'         -> color picker
//   options: [...]    -> dropdown
// Optional keys: label, folder (groups rows), reset (re-run setup on change),
// fixed (Randomize skips it), dark (Randomize picks a dark color),
// apply(value, set) (runs when the control changes, e.g. a preset that sets other params).
const Panel = (() => {
  function el(tag, props = {}, ...kids) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids);
    return node;
  }

  const kindOf = d =>
    d.options ? 'select'
    : typeof d.value === 'boolean' ? 'toggle'
    : typeof d.value === 'string' ? 'color'
    : 'number';

  // 'lineWidth' becomes 'Line width' unless the param sets its own label.
  const labelOf = (key, d) => d.label || key.replace(/([A-Z])/g, ' $1').toLowerCase().replace(/^./, c => c.toUpperCase());
  const decimals = step => (String(step).split('.')[1] || '').length;

  // How a value is written in code: 0.30000000000000004 becomes 0.3, strings get quotes.
  const literal = v => (typeof v === 'number' ? String(+v.toFixed(10)) : typeof v === 'string' ? `'${v}'` : String(v));

  function build(root, defs, values, onChange) {
    root.replaceChildren();
    const setters = {}, rows = {}, folders = {};
    let active = null;

    // The active row is the one the arrow keys nudge. Clicking or focusing a number row selects it.
    function activate(key) {
      if (active) rows[active].classList.remove('active');
      active = key;
      rows[key].classList.add('active');
    }

    // One step is the param's `step`. mult is 10 with Shift, 0.1 with Alt; whole-number params stay whole.
    function nudge(key, dir, mult = 1) {
      const d = defs[key], base = d.step ?? 0.01;
      const step = Number.isInteger(base) ? base * Math.max(1, Math.round(mult)) : base * mult;
      const v = clamp(+(values[key] + dir * step).toFixed(10), d.min, d.max);
      setters[key](v);
      onChange(key, v);
    }

    function numberControls(key, d) {
      const step = d.step ?? 0.01, dec = decimals(step);
      // Shows one extra decimal when a fine (Alt) nudge left the value between steps.
      const fmt = v => {
        const a = Number(v).toFixed(dec), b = Number(v).toFixed(dec + 1);
        return +a === +b ? a : b;
      };
      const range = el('input', { type: 'range', min: d.min, max: d.max, step });
      const box = el('input', { type: 'number', min: d.min, max: d.max, step: 'any' });
      const set = v => { range.value = v; box.value = fmt(v); };
      range.oninput = () => { box.value = fmt(range.value); onChange(key, +range.value); };
      box.onchange = () => {
        const v = clamp(+box.value || 0, d.min, d.max);
        set(v);
        onChange(key, v);
      };
      // ▲▼ buttons: one step per click, repeating while held.
      const stepper = (text, dir) => {
        let timer = 0;
        const stop = () => clearTimeout(timer);
        return el('button', {
          className: 'nudge',
          textContent: text,
          tabIndex: -1,
          title: `One step ${dir > 0 ? 'up' : 'down'}. Hold to repeat. Shift ×10, Alt ×0.1`,
          onmousedown: e => e.preventDefault(),
          onpointerdown: e => {
            activate(key);
            const mult = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
            const tick = wait => { nudge(key, dir, mult); timer = setTimeout(() => tick(70), wait); };
            stop();
            tick(400);
          },
          onpointerup: stop,
          onpointerleave: stop,
          onpointercancel: stop,
        });
      };
      return { set, nodes: [range, box, el('div', { className: 'steps' }, stepper('▲', 1), stepper('▼', -1))] };
    }

    for (const [key, d] of Object.entries(defs)) {
      const kind = kindOf(d), text = labelOf(key, d);
      const row = el('div', { className: 'row ' + kind }, el('label', { textContent: text, title: text }));
      let set;
      if (kind === 'number') {
        const c = numberControls(key, d);
        set = c.set;
        row.append(...c.nodes);
        row.addEventListener('pointerdown', () => activate(key));
        row.addEventListener('focusin', () => activate(key));
      } else if (kind === 'toggle') {
        const box = el('input', { type: 'checkbox', onchange: () => onChange(key, box.checked) });
        set = v => { box.checked = v; };
        row.append(box);
      } else if (kind === 'color') {
        const pick = el('input', { type: 'color', oninput: () => onChange(key, pick.value) });
        set = v => { pick.value = v; };
        row.append(pick);
      } else {
        const sel = el('select', { onchange: () => onChange(key, sel.value) },
          ...d.options.map(o => el('option', { value: o, textContent: o })));
        set = v => { sel.value = v; };
        row.append(sel);
      }
      rows[key] = row;
      setters[key] = set;
      set(values[key]);
      const parent = d.folder
        ? (folders[d.folder] ||= root.appendChild(el('details', { open: true }, el('summary', { textContent: d.folder }))))
        : root;
      parent.append(row);
    }

    return {
      sync: vals => { for (const k in setters) setters[k](vals[k]); },
      set: (key, v) => setters[key]?.(v),
      nudge: (dir, mult) => {
        if (!active) return false;
        nudge(active, dir, mult);
        return true;
      },
    };
  }

  return { el, build, kindOf, literal };
})();

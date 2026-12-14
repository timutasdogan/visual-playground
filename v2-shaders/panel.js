// Tiny control-panel builder. It turns a sketch's `params` object into controls,
// the same idea as the lil-gui and Tweakpane libraries:
//   number            -> slider plus a typed number box (needs min, max, step)
//   true / false      -> checkbox
//   '#rrggbb'         -> color picker
//   options: [...]    -> dropdown
// Optional keys: label, folder (groups rows), reset (re-run setup on change),
// fixed (Randomize skips it), dark (Randomize picks a dark color).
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

  // Builds one row. Returns the row plus a setter, so Randomize and Reset can update the UI.
  function row(key, d, onChange) {
    const kind = kindOf(d);
    const text = labelOf(key, d);
    const name = el('label', { textContent: text, title: text });
    const wrap = el('div', { className: 'row ' + kind });
    let set;

    if (kind === 'number') {
      const step = d.step ?? 0.01;
      const fmt = v => Number(v).toFixed(decimals(step));
      const range = el('input', { type: 'range', min: d.min, max: d.max, step });
      const box = el('input', { type: 'number', min: d.min, max: d.max, step });
      range.oninput = () => { box.value = fmt(range.value); onChange(key, +range.value); };
      box.onchange = () => {
        const v = clamp(+box.value || 0, d.min, d.max);
        set(v);
        onChange(key, v);
      };
      set = v => { range.value = v; box.value = fmt(v); };
      wrap.append(name, range, box);
    } else if (kind === 'toggle') {
      const box = el('input', { type: 'checkbox' });
      box.onchange = () => onChange(key, box.checked);
      set = v => { box.checked = v; };
      wrap.append(name, box);
    } else if (kind === 'color') {
      const pick = el('input', { type: 'color' });
      pick.oninput = () => onChange(key, pick.value);
      set = v => { pick.value = v; };
      wrap.append(name, pick);
    } else {
      const sel = el('select', {}, ...d.options.map(o => el('option', { value: o, textContent: o })));
      sel.onchange = () => onChange(key, sel.value);
      set = v => { sel.value = v; };
      wrap.append(name, sel);
    }
    return { node: wrap, set };
  }

  // Renders every param into `root`, grouped into collapsible folders.
  function build(root, defs, values, onChange) {
    root.replaceChildren();
    const setters = {}, folders = {};
    for (const [key, d] of Object.entries(defs)) {
      const r = row(key, d, onChange);
      setters[key] = r.set;
      r.set(values[key]);
      let parent = root;
      if (d.folder) {
        if (!folders[d.folder]) {
          folders[d.folder] = el('details', { open: true }, el('summary', { textContent: d.folder }));
          root.append(folders[d.folder]);
        }
        parent = folders[d.folder];
      }
      parent.append(r.node);
    }
    return { sync: vals => { for (const k in setters) setters[k](vals[k]); } };
  }

  return { el, build, kindOf };
})();

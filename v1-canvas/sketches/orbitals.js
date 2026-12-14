sketch(function () {
  // Hydrogen orbitals: where the electron of a hydrogen atom is likely to be, on a slice through the atom.
  let paint = null, turn = 0, peakKey = '', invPeak = 1;
  const LETTERS = 'spdfghi';

  // The electron's wave value at (x, y, z), in Bohr radii (0.053 nm). Unnormalized; the same math runs in the shader.
  function psi(n, l, m, x, y, z) {
    const r = Math.hypot(x, y, z), rho = (2 * r) / n;
    const k = n - l - 1, alpha = 2 * l + 1; // radial part: a Laguerre polynomial times a decay
    let L0 = 1, L1 = 1 + alpha - rho, L = k === 0 ? 1 : L1;
    for (let i = 1; i < k; i++) {
      const L2 = ((2 * i + 1 + alpha - rho) * L1 - (i + alpha) * L0) / (i + 1);
      L0 = L1;
      L1 = L2;
      L = L2;
    }
    const R = rho ** l * Math.exp(-rho / 2) * L;
    const ct = r > 0 ? z / r : 1, st = Math.sqrt(Math.max(0, 1 - ct * ct)), am = Math.abs(m); // angular part: a Legendre polynomial
    let pmm = 1;
    for (let i = 1; i <= am; i++) pmm *= -(2 * i - 1) * st;
    let P = pmm;
    if (l > am) {
      let pmm1 = ct * (2 * am + 1) * pmm;
      P = pmm1;
      for (let ll = am + 2; ll <= l; ll++) {
        const pll = (ct * (2 * ll - 1) * pmm1 - (ll + am - 1) * pmm) / (ll - am);
        pmm = pmm1;
        pmm1 = pll;
        P = pll;
      }
    }
    const phi = Math.atan2(y, x);
    return R * P * (m > 0 ? Math.cos(m * phi) : m < 0 ? Math.sin(am * phi) : 1);
  }

  // Highest density anywhere in the atom, so every orbital uses the full brightness range.
  function peak(n, l, m) {
    let best = 1e-30;
    const rMax = n * n * 2.5 + 6;
    for (let i = 1; i <= 160; i++) {
      const r = (i / 160) * rMax;
      for (let j = 0; j <= 24; j++) {
        const th = (j / 24) * Math.PI, sr = Math.sin(th) * r, zr = Math.cos(th) * r;
        for (let k = 0; k < 12; k++) {
          const ph = (k / 12) * TAU, v = psi(n, l, m, sr * Math.cos(ph), sr * Math.sin(ph), zr);
          if (v * v > best) best = v * v;
        }
      }
    }
    return best;
  }

  const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uScale, uN, uL, uM, uSpin, uTilt, uInvPeak, uExposure, uPhase;
uniform vec3 uPos, uNeg, uBg;

float psi(vec3 q) {
  float r = length(q), rho = 2.0 * r / uN;
  float k = uN - uL - 1.0, alpha = 2.0 * uL + 1.0;
  float L0 = 1.0, L1 = 1.0 + alpha - rho, L = k < 0.5 ? 1.0 : L1;
  for (int i = 1; i < 7; i++) {
    float fi = float(i);
    if (fi >= k) break;
    float L2 = ((2.0 * fi + 1.0 + alpha - rho) * L1 - (fi + alpha) * L0) / (fi + 1.0);
    L0 = L1; L1 = L2; L = L2;
  }
  float rl = 1.0;
  for (int i = 0; i < 7; i++) { if (float(i) >= uL) break; rl *= rho; }
  float R = rl * exp(-0.5 * rho) * L;

  float ct = r > 0.0 ? q.z / r : 1.0, st = sqrt(max(0.0, 1.0 - ct * ct)), am = abs(uM);
  float pmm = 1.0;
  for (int i = 1; i < 7; i++) { float fi = float(i); if (fi > am) break; pmm *= -(2.0 * fi - 1.0) * st; }
  float P = pmm;
  if (uL > am + 0.5) {
    float pmm1 = ct * (2.0 * am + 1.0) * pmm;
    P = pmm1;
    for (int j = 2; j < 8; j++) {
      float ll = am + float(j);
      if (ll > uL + 0.5) break;
      float pll = (ct * (2.0 * ll - 1.0) * pmm1 - (ll + am - 1.0) * pmm) / (ll - am);
      pmm = pmm1; pmm1 = pll; P = pll;
    }
  }
  float phi = abs(q.x) + abs(q.y) > 1e-6 ? atan(q.y, q.x) : 0.0;
  float ang = uM > 0.5 ? cos(uM * phi) : (uM < -0.5 ? sin(am * phi) : 1.0);
  return R * P * ang;
}

void main() {
  vec2 s = (gl_FragCoord.xy - 0.5 * uRes) * uScale; // position on the slice, in Bohr radii
  vec3 q = vec3(s.x, 0.0, s.y);
  float ct = cos(uTilt), st = sin(uTilt);
  q = vec3(q.x, q.y * ct - q.z * st, q.y * st + q.z * ct); // tilt the slice around the x axis
  float cs = cos(uSpin), ss = sin(uSpin);
  q = vec3(q.x * cs - q.y * ss, q.x * ss + q.y * cs, q.z); // turn it around the vertical z axis
  float v = psi(q);
  float d = v * v * uInvPeak;                                 // probability density, 0..1
  float b = log(1.0 + uExposure * d) / log(1.0 + uExposure);  // log scale keeps faint outer shells visible
  vec3 lobe = mix(mix(uPos, uNeg, 0.5), v >= 0.0 ? uPos : uNeg, uPhase);
  gl_FragColor = vec4(mix(uBg, lobe, clamp(b, 0.0, 1.0)), 1.0);
}`;

  return {
    id: 'orbitals',
    name: 'Electron orbitals',
    group: 'Chemistry',
    canvas: 'webgl',
    about: 'The shapes chemistry is built on. Each pixel shows how likely the electron of a hydrogen atom is to be found there, on a flat slice through the atom. Three whole numbers pick the orbital: n sets the size, l the shape (s, p, d, f), m the direction. Blue and orange mark the two signs of the electron\'s wave; chemical bonds form where lobes of matching sign overlap. Dark lines and rings are nodes, where the electron is never found. Raise Exposure to see faint outer shells.',
    params: {
      n: { value: 3, min: 1, max: 7, step: 1, label: 'n (shell)', folder: 'Quantum numbers' },
      l: { value: 2, min: 0, max: 6, step: 1, label: 'l (s p d f)', folder: 'Quantum numbers' },
      m: { value: 1, min: -6, max: 6, step: 1, label: 'm (direction)', folder: 'Quantum numbers' },
      spin: { value: 0, min: -180, max: 180, step: 0.5, label: 'Turn (°)', folder: 'View' },
      tilt: { value: 0, min: -90, max: 90, step: 0.5, label: 'Tilt (°)', folder: 'View' },
      autoTurn: { value: 12, min: -90, max: 90, step: 1, label: 'Auto turn (°/s)', folder: 'View' },
      zoom: { value: 1, min: 0.3, max: 4, step: 0.01, folder: 'View' },
      exposure: { value: 40, min: 1, max: 3000, step: 1, folder: 'Look' },
      phase: { value: true, label: 'Color by sign', folder: 'Look' },
      plus: { value: '#4da3ff', label: 'Plus lobes', folder: 'Look' },
      minus: { value: '#ff8a4d', label: 'Minus lobes', folder: 'Look' },
      background: { value: '#04050a', dark: true, folder: 'Look' },
      resolution: { value: 1, min: 0.25, max: 2, step: 0.25, label: 'Pixel scale', fixed: true, folder: 'Performance' },
    },

    setup({ gl }) {
      paint ||= shaderProgram(gl, FRAG);
    },

    draw({ gl, p, w, h, dt, caption }) {
      const [W, H] = fitGL(gl, w, h, p.resolution);
      const n = p.n, l = Math.min(p.l, n - 1), m = clamp(p.m, -l, l); // l must be below n, and |m| at most l
      const key = `${n},${l},${m}`;
      if (key !== peakKey) {
        invPeak = 1 / peak(n, l, m);
        peakKey = key;
      }
      turn += dt * p.autoTurn;
      const view = (n * n * 2.6 + 5) / p.zoom; // Bohr radii from the center to the top edge
      const rad = Math.PI / 180;
      paint(u => {
        gl.uniform2f(u('uRes'), W, H);
        gl.uniform1f(u('uScale'), view / (H / 2));
        gl.uniform1f(u('uN'), n);
        gl.uniform1f(u('uL'), l);
        gl.uniform1f(u('uM'), m);
        gl.uniform1f(u('uSpin'), (p.spin + turn) * rad);
        gl.uniform1f(u('uTilt'), p.tilt * rad);
        gl.uniform1f(u('uInvPeak'), invPeak);
        gl.uniform1f(u('uExposure'), p.exposure);
        gl.uniform1f(u('uPhase'), p.phase ? 1 : 0);
        gl.uniform3fv(u('uPos'), hexVec(p.plus));
        gl.uniform3fv(u('uNeg'), hexVec(p.minus));
        gl.uniform3fv(u('uBg'), hexVec(p.background));
      });
      const capped = l !== p.l || m !== p.m ? ' (capped: l stays below n, |m| at most l)' : '';
      caption(`${n}${LETTERS[l]} orbital · n = ${n}, l = ${l}, m = ${m}${capped}`);
    },
  };
});

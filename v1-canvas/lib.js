// Shared helpers: the sketch registry, seeded randomness, Perlin noise, color and WebGL utilities.
const SKETCHES = [];
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Each sketch file calls sketch(function () { ...; return { id, name, params, setup, draw }; }).
// Keeping the whole file inside one function lets the panel show and copy its source code.
function sketch(factory) {
  const def = factory();
  def.source = `sketch(${factory});\n`;
  SKETCHES.push(def);
}

// Stateless hash: the same integer always gives the same number in [0, 1).
function hash01(n) {
  let t = (Math.imul(n | 0, 0x9e3779b1) + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// Seeded random generator: rng(42) always produces the same sequence.
function rng(seed) {
  let i = Math.imul(seed | 0, 1000003);
  return () => hash01(i++);
}

// Classic 3D Perlin noise (Ken Perlin, 2002): smooth random values in roughly [-1, 1].
const Noise = (() => {
  const perm = new Uint8Array(512);
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + t * (b - a);
  const grad = (h, x, y, z) => {
    h &= 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return (h & 1 ? -u : u) + (h & 2 ? -v : v);
  };

  function seed(s) {
    const r = rng(s), p = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  }

  function noise3(x, y, z) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z), P = perm;
    const A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z;
    const B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
    return lerp(
      lerp(lerp(grad(P[AA], x, y, z), grad(P[BA], x - 1, y, z), u),
           lerp(grad(P[AB], x, y - 1, z), grad(P[BB], x - 1, y - 1, z), u), v),
      lerp(lerp(grad(P[AA + 1], x, y, z - 1), grad(P[BA + 1], x - 1, y, z - 1), u),
           lerp(grad(P[AB + 1], x, y - 1, z - 1), grad(P[BB + 1], x - 1, y - 1, z - 1), u), v),
      w);
  }

  seed(1);
  return { seed, noise3 };
})();

// Colors: '#rrggbb' in, CSS color strings out.
const hexRgb = hex => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const hexVec = hex => hexRgb(hex).map(v => v / 255); // for WebGL: [r, g, b] in 0..1
const rgba = (hex, a) => `rgba(${hexRgb(hex)},${a})`;
const mixHex = (h1, h2, t) => {
  const a = hexRgb(h1), b = hexRgb(h2);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t))})`;
};

// hue 0-360, saturation and lightness 0-100, returns '#rrggbb'.
function hslHex(h, s, l) {
  s /= 100; l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = n => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}

// 256-step color ramp through the given '#rrggbb' stops, packed for a Uint32Array view of ImageData.
function ramp(stops) {
  const cols = stops.map(hexRgb), lut = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    const x = (i / 255) * (cols.length - 1), j = Math.min(Math.floor(x), cols.length - 2), f = x - j;
    const [r, g, b] = cols[j].map((c, k) => Math.round(c + (cols[j + 1][k] - c) * f));
    lut[i] = (255 << 24) | (b << 16) | (g << 8) | r;
  }
  return lut;
}

// WebGL: compiles a fragment shader that paints every pixel of the screen.
// Returns paint(setUniforms); setUniforms receives u(name), which returns a uniform's location.
function shaderProgram(gl, frag) {
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, 'attribute vec2 pos; void main() { gl_Position = vec4(pos, 0.0, 1.0); }'));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); // one triangle covers the screen
  const pos = gl.getAttribLocation(prog, 'pos'), locs = {};
  const u = name => (name in locs ? locs[name] : (locs[name] = gl.getUniformLocation(prog, name)));
  return setUniforms => {
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
    setUniforms(u);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

// Sizes the WebGL canvas to the window times `scale`. Returns [width, height] in canvas pixels.
function fitGL(gl, w, h, scale) {
  const c = gl.canvas, W = Math.max(1, Math.round(w * scale)), H = Math.max(1, Math.round(h * scale));
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  gl.viewport(0, 0, W, H);
  return [W, H];
}

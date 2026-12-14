// Shared WebGL plumbing for the shader sketches: compiling, the full-screen triangle, uniforms.
//
// shaderSketch({ id, name, tag, about, params, frag }) registers a sketch that is a single fragment
// shader (a program the graphics card runs once per pixel, all pixels in parallel). Each param
// reaches the shader as a uniform named u + Key (zoom -> uZoom): a number arrives as a float,
// '#rrggbb' as a vec3 with 0-1 channels, true/false as 1.0 or 0.0, and a dropdown as the float
// index of the chosen option. Every shader also gets uRes, uTime, uMouse and the helpers in COMMON.
const GL = (() => {
  const VERT = 'attribute vec2 pos; void main() { gl_Position = vec4(pos, 0.0, 1.0); }';

  // Prepended to every fragment shader.
  const COMMON = `precision highp float;
uniform vec2 uRes;    // canvas size in pixels
uniform float uTime;  // seconds, scaled by the sketch's speed param when it has one
uniform vec4 uMouse;  // xy: eased pointer, 0-1 with y up; z: 1 while over the canvas; w: 1 while pressed
#define PI 3.14159265
#define TAU 6.28318531

// Pseudo-random numbers from coordinates: the same input always gives the same output in [0, 1).
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
vec2 hash22(vec2 p) {
  vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

// Value noise: random numbers on a grid, smoothly blended between grid points.
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash31(i), hash31(i + vec3(1.0, 0.0, 0.0)), u.x),
                 mix(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(1.0, 1.0, 0.0)), u.x), u.y),
             mix(mix(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(1.0, 0.0, 1.0)), u.x),
                 mix(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(1.0, 1.0, 1.0)), u.x), u.y), u.z);
}

// Fractal noise: up to 8 layers ("octaves") of noise, each twice as fine and half as strong.
float fbm(vec2 p, float octaves) {
  float v = 0.0, amp = 0.5;
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 8; i++) {
    if (float(i) >= octaves) break;
    v += amp * noise(p);
    p = r * p * 2.0 + vec2(3.1, 1.7);
    amp *= 0.5;
  }
  return v;
}
float fbm3(vec3 p, float octaves) {
  float v = 0.0, amp = 0.5;
  for (int i = 0; i < 8; i++) {
    if (float(i) >= octaves) break;
    v += amp * noise3(p);
    p = p * 2.03 + vec3(3.1, 1.7, 4.3);
    amp *= 0.5;
  }
  return v;
}

// Rotation by angle a (radians, counterclockwise): rot(a) * v.
mat2 rot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, s, -s, c);
}

// Loops smoothly through three colors as t grows: a, b, c, a, ...
vec3 ramp3(vec3 a, vec3 b, vec3 c, float t) {
  t = fract(t) * 3.0;
  if (t < 1.0) return mix(a, b, smoothstep(0.0, 1.0, t));
  if (t < 2.0) return mix(b, c, smoothstep(0.0, 1.0, t - 1.0));
  return mix(c, a, smoothstep(0.0, 1.0, t - 2.0));
}
`;
  const COMMON_LINES = COMMON.split('\n').length - 1;

  let tri = null;

  function compile(gl, frag) {
    const part = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        throw new Error(`${gl.getShaderInfoLog(s)}(line numbers include the ${COMMON_LINES} lines of GL.COMMON)`);
      }
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, part(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, part(gl.FRAGMENT_SHADER, COMMON + frag));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    return { prog, pos: gl.getAttribLocation(prog, 'pos'), locs: {} };
  }

  // Sets uniforms by name: a number becomes a float, an array of 2-4 numbers a vec2-vec4.
  function uniforms(gl, program, values) {
    for (const [name, v] of Object.entries(values)) {
      if (!(name in program.locs)) program.locs[name] = gl.getUniformLocation(program.prog, name);
      const loc = program.locs[name];
      if (loc === null) continue; // the compiler drops uniforms the shader never reads
      if (typeof v === 'number') gl.uniform1f(loc, v);
      else gl[`uniform${v.length}fv`](loc, v);
    }
  }

  // Runs `program` over every pixel of the current render target.
  function draw(gl, program, values = {}) {
    gl.useProgram(program.prog);
    if (!tri) {
      // One oversized triangle covers the whole screen; the fragment shader colors every pixel inside it.
      tri = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, tri);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, tri);
    gl.enableVertexAttribArray(program.pos);
    gl.vertexAttribPointer(program.pos, 2, gl.FLOAT, false, 0, 0);
    uniforms(gl, program, values);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Sizes the canvas to the window times `scale` and draws to it. Returns [width, height] in pixels.
  function fit(gl, w, h, scale) {
    const c = gl.canvas, W = Math.round(w * scale), H = Math.round(h * scale);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    return [W, H];
  }

  // Eases m = [x, y, over, pressed] toward the real pointer, `rate` per second.
  // Away from the canvas the position drifts back to the center.
  function easeMouse(m, { mouse, w, h, dt }, rate) {
    const k = 1 - Math.exp(-dt * rate);
    m[0] += ((mouse.inside ? mouse.x / w : 0.5) - m[0]) * k;
    m[1] += ((mouse.inside ? 1 - mouse.y / h : 0.5) - m[1]) * k;
    m[2] += ((mouse.inside ? 1 : 0) - m[2]) * k;
    m[3] = mouse.down ? 1 : 0;
  }

  const uniformName = key => 'u' + key[0].toUpperCase() + key.slice(1);

  // A param's current value, in the form the shader expects.
  function asUniform(d, v) {
    if (d.options) return d.options.indexOf(v);
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'string') return hexRgb(v).map(c => c / 255);
    return v;
  }

  const RESOLUTION = { value: 1, min: 0.25, max: 2, step: 0.25, label: 'Pixel scale', fixed: true, folder: 'Performance' };

  return { COMMON, compile, uniforms, draw, fit, easeMouse, uniformName, asUniform, RESOLUTION };
})();

// Registers a one-shader sketch. `ease` sets how quickly uMouse follows the pointer.
function shaderSketch({ frag, params, ease = 2.5, ...info }) {
  let program = null, failed = false, time = 0;
  const mouse = [0.5, 0.5, 0, 0];
  const all = { ...params, resolution: GL.RESOLUTION };
  const names = Object.fromEntries(Object.keys(all).map(k => [k, GL.uniformName(k)]));

  SKETCHES.push({
    ...info,
    canvas: 'webgl',
    params: all,

    setup({ gl }) {
      if (!gl || program || failed) return;
      try {
        program = GL.compile(gl, frag);
      } catch (e) {
        failed = true;
        console.error(`${info.id}: the shader did not compile.\n${e.message}`);
      }
    },

    draw(env) {
      if (!program) return;
      const { gl, p } = env;
      time += env.dt * (p.speed ?? 1);
      GL.easeMouse(mouse, env, ease);
      const values = { uRes: GL.fit(gl, env.w, env.h, p.resolution), uTime: time, uMouse: mouse };
      for (const k in all) values[names[k]] = GL.asUniform(all[k], p[k]);
      GL.draw(gl, program, values);
    },
  });
}

sketch(function () {
  // GPU shader: a small program that runs once per pixel, in parallel, on the graphics card.
  // Every slider below is passed into the program as a "uniform" (a value shared by all pixels).
  let paint = null, mx = 0, my = 0, time = 0;

  const FRAG = `
precision highp float;
uniform vec2 uRes, uMouse;
uniform float uTime, uZoom, uWarp, uContrast, uGrain, uBands, uOct;
uniform vec3 uA, uB, uC;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Value noise: random numbers on a grid, smoothly blended between grid points.
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

// Fractal noise: layers ("octaves") of noise, each twice as fine and half as strong.
float fbm(vec2 p) {
  float v = 0.0, amp = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 8; i++) {
    if (float(i) >= uOct) break;
    v += amp * noise(p);
    p = rot * p * 2.0 + vec2(3.1, 1.7);
    amp *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y * uZoom + uMouse;
  float t = uTime;

  // Domain warping: feed noise into the coordinates of more noise.
  vec2 q = vec2(fbm(uv + 0.05 * t), fbm(uv + vec2(5.2, 1.3) - 0.04 * t));
  vec2 r = vec2(fbm(uv + uWarp * q + vec2(1.7, 9.2) + 0.12 * t),
                fbm(uv + uWarp * q + vec2(8.3, 2.8) - 0.10 * t));
  float f = fbm(uv + uWarp * r);

  float k = clamp((f - 0.5) * uContrast + 0.5, 0.0, 1.0);
  vec3 col = mix(uA, uB, smoothstep(0.1, 0.75, k));
  col = mix(col, uC, smoothstep(0.45, 0.8, r.x) * 0.85);
  col *= 0.55 + 0.9 * k;

  float band = abs(fract(f * 18.0) - 0.5);
  col *= mix(1.0, 0.55 + 0.45 * smoothstep(0.0, 0.1, band), uBands);

  vec2 v = gl_FragCoord.xy / uRes - 0.5;
  col *= 1.0 - 0.6 * dot(v, v);
  col += (hash(gl_FragCoord.xy + fract(uTime * 7.13) * 500.0) - 0.5) * uGrain;
  gl_FragColor = vec4(col, 1.0);
}`;

  return {
    id: 'shader',
    name: 'GPU shader',
    group: 'Art',
    canvas: 'webgl',
    about: 'A fragment shader (a program the graphics card runs once per pixel, millions of times per frame) paints this marbled nebula from layered noise. Domain warp feeds noise into noise. Move the mouse to drift the view.',
    params: {
      zoom: { value: 2.4, min: 0.3, max: 8, step: 0.05, folder: 'Pattern' },
      warp: { value: 3.5, min: 0, max: 8, step: 0.05, label: 'Domain warp', folder: 'Pattern' },
      octaves: { value: 6, min: 1, max: 8, step: 1, label: 'Detail layers', folder: 'Pattern' },
      speed: { value: 0.6, min: 0, max: 3, step: 0.01, folder: 'Pattern' },
      contrast: { value: 2, min: 0.5, max: 5, step: 0.05, folder: 'Color' },
      colorA: { value: '#120a33', label: 'Shadow', folder: 'Color' },
      colorB: { value: '#ff4f7a', label: 'Main', folder: 'Color' },
      colorC: { value: '#3fd8ff', label: 'Accent', folder: 'Color' },
      bands: { value: false, label: 'Contour lines', folder: 'Color' },
      grain: { value: 0.04, min: 0, max: 0.25, step: 0.005, label: 'Film grain', folder: 'Color' },
      resolution: { value: 1, min: 0.25, max: 2, step: 0.25, label: 'Pixel scale', fixed: true, folder: 'Performance' },
    },

    setup({ gl }) {
      paint ||= shaderProgram(gl, FRAG);
    },

    draw({ gl, p, w, h, dt, mouse }) {
      const [W, H] = fitGL(gl, w, h, p.resolution);
      time += dt * p.speed;
      const tx = mouse.inside ? (mouse.x / w - 0.5) * 0.8 : 0;
      const ty = mouse.inside ? (0.5 - mouse.y / h) * 0.8 : 0;
      mx += (tx - mx) * 0.04;
      my += (ty - my) * 0.04;
      paint(u => {
        gl.uniform2f(u('uRes'), W, H);
        gl.uniform2f(u('uMouse'), mx, my);
        gl.uniform1f(u('uTime'), time);
        gl.uniform1f(u('uZoom'), p.zoom);
        gl.uniform1f(u('uWarp'), p.warp);
        gl.uniform1f(u('uContrast'), p.contrast);
        gl.uniform1f(u('uGrain'), p.grain);
        gl.uniform1f(u('uBands'), p.bands ? 1 : 0);
        gl.uniform1f(u('uOct'), p.octaves);
        gl.uniform3fv(u('uA'), hexVec(p.colorA));
        gl.uniform3fv(u('uB'), hexVec(p.colorB));
        gl.uniform3fv(u('uC'), hexVec(p.colorC));
      });
    },
  };
});

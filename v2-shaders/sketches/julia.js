// Direction 5 · iteration. Escape-time fractals: repeat z -> z² + c and count the steps.
shaderSketch({
  id: 'julia',
  name: 'Julia set',
  tag: 'escape-time fractal',
  about: 'Escape-time fractal. Each pixel is a starting number z (a point on a 2D number plane), and the shader repeats z → z² + c until z flies off toward infinity. The count of steps picks the color. A single constant c shapes the whole picture: move the pointer to change it and watch the set tear apart. Mandelbrot mode swaps the roles and dives into a spiral.',
  params: {
    mode: { value: 'Julia', options: ['Julia', 'Mandelbrot'], folder: 'Fractal' },
    iterations: { value: 200, min: 20, max: 600, step: 1, label: 'Max steps', fixed: true, folder: 'Fractal' },
    zoom: { value: 1, min: 0.5, max: 20, step: 0.05, folder: 'Fractal' },
    speed: { value: 0.5, min: 0, max: 3, step: 0.01, folder: 'Fractal' },
    bands: { value: 1.5, min: 0.1, max: 6, step: 0.01, label: 'Color bands', folder: 'Color' },
    glow: { value: 0.6, min: 0, max: 2, step: 0.01, label: 'Inner glow', folder: 'Color' },
    colorA: { value: '#0b1d51', label: 'Color 1', dark: true, folder: 'Color' },
    colorB: { value: '#ff9f1c', label: 'Color 2', folder: 'Color' },
    colorC: { value: '#e71d73', label: 'Color 3', folder: 'Color' },
  },
  frag: `
uniform float uMode, uIterations, uZoom, uBands, uGlow;
uniform vec3 uColorA, uColorB, uColorC;

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec2 z, c;
  if (uMode < 0.5) {
    // Julia: z starts at the pixel. c follows the pointer, or, when it's away, drifts just outside
    // the edge of the Mandelbrot set's main body, where Julia sets are at their most intricate.
    float th = uTime * 0.2;
    vec2 drift = (0.5 * vec2(cos(th), sin(th)) - 0.25 * vec2(cos(2.0 * th), sin(2.0 * th))) * (1.02 + 0.02 * sin(uTime * 0.31));
    vec2 hand = vec2(mix(-1.6, 0.5, uMouse.x), mix(-1.0, 1.0, uMouse.y));
    c = mix(drift, hand, uMouse.z);
    z = uv * 3.2 / uZoom;
  } else {
    // Mandelbrot: c is the pixel and z starts at 0. The view breathes in and out of a spiral.
    float scale = 3.0 / uZoom * pow(0.0004, 0.5 - 0.5 * cos(uTime * 0.12));
    c = vec2(-0.743643887, 0.131825904) + (uv + (uMouse.xy - 0.5) * 0.4) * scale;
    z = vec2(0.0);
  }

  float n = 0.0, trap = 1e9;
  for (int i = 0; i < 600; i++) {
    if (float(i) >= uIterations || dot(z, z) > 256.0) break;
    z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;  // z² + c, with z as a complex number
    trap = min(trap, min(abs(z.x), abs(z.y)));             // orbit trap: z's closest pass to the axes
    n += 1.0;
  }

  vec3 col;
  if (dot(z, z) > 256.0) {
    // Smooth step count: the fractional part removes the hard edges between color bands.
    float sn = n - log2(log2(dot(z, z))) + 4.0;
    col = ramp3(uColorA, uColorB, uColorC, sn * uBands * 0.02 + uTime * 0.05);
    col *= 0.3 + 0.7 * smoothstep(0.0, 12.0, sn);
    col += uColorC * uGlow * 0.25 * exp(-trap * 25.0);
  } else {
    // Never escaped: inside the set. The orbit trap draws glowing stalks here.
    col = uColorA * 0.15 + uColorB * uGlow * exp(-trap * 12.0);
  }
  gl_FragColor = vec4(col, 1.0);
}`,
});
